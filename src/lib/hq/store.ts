import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import {
  DEFAULT_PROOF_METRICS,
  HqDashboardPayload,
  HqEntry,
  HqProofMetrics,
  HqProofScheduleItem,
  HqProofVideo,
  SEED_ENTRIES_2026,
  SEED_PROOF_SCHEDULE,
} from './types';
import { getYouTubeClientConfig, isYouTubeOAuthConfigured, YouTubeSyncResult } from './youtube';

function getSupabaseConfig(): { url: string; key: string } | null {
  const rawUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!rawUrl || !key) return null;

  let url = rawUrl.replace(/\/+$/, '');
  try {
    const parsed = new URL(url);
    url = parsed.origin;
  } catch {
    url = url.replace(/\/rest\/v1.*$/i, '').replace(/\/+$/, '');
  }
  return { url, key };
}

export function getStorageMode(): 'supabase' | 'local' {
  return getSupabaseConfig() ? 'supabase' : 'local';
}

function normalizeEntry(raw: Record<string, unknown>): HqEntry {
  return {
    id: String(raw.id ?? crypto.randomUUID()),
    project: (raw.project as HqEntry['project']) || 'berry',
    entry_type: (raw.entry_type as HqEntry['entry_type']) || 'income',
    title: String(raw.title ?? ''),
    period_label: String(raw.period_label ?? ''),
    entry_date: String(raw.entry_date ?? new Date().toISOString().slice(0, 10)),
    quantity: Number(raw.quantity ?? 1),
    unit_price: Number(raw.unit_price ?? 0),
    amount_due: Number(raw.amount_due ?? 0),
    amount_paid: Number(raw.amount_paid ?? 0),
    material_cost: Number(raw.material_cost ?? 0),
    status: (raw.status as HqEntry['status']) || 'unpaid',
    channel: String(raw.channel ?? 'bonifico'),
    receipt_ref: String(raw.receipt_ref ?? ''),
    fiscal_reported: Boolean(raw.fiscal_reported),
    notes: String(raw.notes ?? ''),
    sort_order: Number(raw.sort_order ?? 100),
    created_at: raw.created_at ? String(raw.created_at) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeProof(raw: Record<string, unknown> | undefined): HqProofMetrics {
  const { envRefreshToken } = getYouTubeClientConfig();
  const oauthConfigured = isYouTubeOAuthConfigured();
  if (!raw) {
    return {
      ...DEFAULT_PROOF_METRICS,
      yt_oauth_configured: oauthConfigured,
      yt_connected: Boolean(envRefreshToken),
    };
  }
  const hasStoredToken =
    typeof raw.yt_refresh_token === 'string' && raw.yt_refresh_token.trim().length > 0;

  return {
    id: 1,
    channel_name: String(raw.channel_name ?? DEFAULT_PROOF_METRICS.channel_name),
    subscribers: Number(raw.subscribers ?? DEFAULT_PROOF_METRICS.subscribers),
    subscribers_goal: Number(raw.subscribers_goal ?? DEFAULT_PROOF_METRICS.subscribers_goal),
    watch_hours: Number(raw.watch_hours ?? DEFAULT_PROOF_METRICS.watch_hours),
    watch_hours_goal: Number(raw.watch_hours_goal ?? DEFAULT_PROOF_METRICS.watch_hours_goal),
    shorts_views: Number(raw.shorts_views ?? DEFAULT_PROOF_METRICS.shorts_views),
    monetization_status:
      (raw.monetization_status as HqProofMetrics['monetization_status']) ||
      DEFAULT_PROOF_METRICS.monetization_status,
    estimated_rpm: Number(raw.estimated_rpm ?? DEFAULT_PROOF_METRICS.estimated_rpm),
    rpm_low: Number(raw.rpm_low ?? DEFAULT_PROOF_METRICS.rpm_low),
    rpm_mid: Number(raw.rpm_mid ?? DEFAULT_PROOF_METRICS.rpm_mid),
    rpm_high: Number(raw.rpm_high ?? DEFAULT_PROOF_METRICS.rpm_high),
    yt_oauth_configured: oauthConfigured,
    yt_connected: hasStoredToken || Boolean(envRefreshToken),
    yt_channel_id: raw.yt_channel_id ? String(raw.yt_channel_id) : undefined,
    yt_last_sync: raw.yt_last_sync ? String(raw.yt_last_sync) : null,
    yt_total_views: Number(raw.yt_total_views ?? 0),
    yt_watch_hours_365: Number(raw.yt_watch_hours_365 ?? raw.watch_hours ?? 0),
    notes: String(raw.notes ?? ''),
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeVideo(raw: Record<string, unknown>): HqProofVideo {
  return {
    video_id: String(raw.video_id ?? ''),
    title: String(raw.title ?? ''),
    published_at: String(raw.published_at ?? new Date().toISOString()),
    duration_seconds: Number(raw.duration_seconds ?? 0),
    thumbnail_url: String(raw.thumbnail_url ?? ''),
    views: Number(raw.views ?? 0),
    engaged_views: Number(raw.engaged_views ?? raw.views ?? 0),
    watch_minutes: Number(raw.watch_minutes ?? 0),
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeScheduleItem(raw: Record<string, unknown>): HqProofScheduleItem {
  return {
    id: String(raw.id ?? crypto.randomUUID()),
    episode_number: Number(raw.episode_number ?? 1),
    title: String(raw.title ?? ''),
    target_date: raw.target_date ? String(raw.target_date) : '',
    stage: (raw.stage as HqProofScheduleItem['stage']) || 'idea',
    notes: String(raw.notes ?? ''),
    sort_order: Number(raw.sort_order ?? 100),
    created_at: raw.created_at ? String(raw.created_at) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

// ---------- SUPABASE REST CLIENT ----------

async function supabaseFetch<T>(
  endpoint: string,
  init: RequestInit = {}
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error('Supabase non configurato.');
  }
  const res = await fetch(`${cfg.url}/rest/v1/${endpoint}`, {
    ...init,
    cache: 'no-store',
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase error (${res.status}): ${text}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  const txt = await res.text();
  if (!txt) return undefined as T;
  return JSON.parse(txt) as T;
}

// ---------- LOCAL JSON FALLBACK (DEV ONLY) ----------

const LOCAL_STORE_PATH = path.join(process.cwd(), '.hq-local-data.json');

interface LocalStoreFile {
  entries: HqEntry[];
  proof: HqProofMetrics & { yt_refresh_token?: string };
  proofVideos: HqProofVideo[];
  proofSchedule: HqProofScheduleItem[];
}

async function readLocalStore(): Promise<LocalStoreFile> {
  try {
    const raw = await fs.readFile(LOCAL_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalStoreFile>;
    const proofRaw = parsed.proof as unknown as Record<string, unknown> | undefined;
    return {
      entries: (parsed.entries || []).map((e) =>
        normalizeEntry(e as unknown as Record<string, unknown>)
      ),
      proof: {
        ...normalizeProof(proofRaw),
        yt_refresh_token:
          typeof proofRaw?.yt_refresh_token === 'string'
            ? proofRaw.yt_refresh_token
            : undefined,
      },
      proofVideos: (parsed.proofVideos || []).map((v) =>
        normalizeVideo(v as unknown as Record<string, unknown>)
      ),
      proofSchedule: (parsed.proofSchedule || []).map((s) =>
        normalizeScheduleItem(s as unknown as Record<string, unknown>)
      ),
    };
  } catch {
    const seeded: LocalStoreFile = {
      entries: SEED_ENTRIES_2026.map((item) => ({
        ...item,
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })),
      proof: { ...DEFAULT_PROOF_METRICS },
      proofVideos: [],
      proofSchedule: SEED_PROOF_SCHEDULE.map((item) => ({
        ...item,
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })),
    };
    await writeLocalStore(seeded);
    return seeded;
  }
}

async function writeLocalStore(data: LocalStoreFile): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Configura SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nelle Environment Variables di Vercel per salvare i dati online.'
    );
  }
  await fs.writeFile(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

// ---------- PUBLIC STORE OPERATIONS ----------

export async function getDashboardData(): Promise<HqDashboardPayload> {
  const mode = getStorageMode();
  if (mode === 'supabase') {
    const [entriesRaw, proofRaw, videosRaw, scheduleRaw] = await Promise.all([
      supabaseFetch<Record<string, unknown>[]>(
        'hq_entries?select=*&order=entry_date.asc,sort_order.asc,created_at.asc'
      ),
      supabaseFetch<Record<string, unknown>[]>('hq_proof_metrics?select=*&id=eq.1'),
      supabaseFetch<Record<string, unknown>[]>(
        'hq_proof_videos?select=*&order=published_at.desc'
      ).catch(() => [] as Record<string, unknown>[]),
      supabaseFetch<Record<string, unknown>[]>(
        'hq_proof_schedule?select=*&order=sort_order.asc,target_date.asc'
      ).catch(() => [] as Record<string, unknown>[]),
    ]);
    return {
      entries: (entriesRaw || []).map(normalizeEntry),
      proof: normalizeProof(proofRaw?.[0]),
      proofVideos: (videosRaw || []).map(normalizeVideo),
      proofSchedule: (scheduleRaw || []).map(normalizeScheduleItem),
      storageMode: 'supabase',
    };
  }

  const local = await readLocalStore();
  local.entries.sort((a, b) => {
    if (a.entry_date !== b.entry_date) return a.entry_date.localeCompare(b.entry_date);
    return a.sort_order - b.sort_order;
  });
  return {
    entries: local.entries,
    proof: normalizeProof(local.proof as unknown as Record<string, unknown>),
    proofVideos: local.proofVideos,
    proofSchedule: local.proofSchedule,
    storageMode: 'local',
  };
}

export async function createEntry(
  input: Omit<HqEntry, 'id' | 'created_at' | 'updated_at'>
): Promise<HqEntry> {
  const mode = getStorageMode();
  const payload = {
    project: input.project,
    entry_type: input.entry_type,
    title: input.title.trim(),
    period_label: (input.period_label || '').trim(),
    entry_date: input.entry_date || new Date().toISOString().slice(0, 10),
    quantity: Number(input.quantity) || 1,
    unit_price: Number(input.unit_price) || 0,
    amount_due: Number(input.amount_due) || 0,
    amount_paid: Number(input.amount_paid) || 0,
    material_cost: Number(input.material_cost) || 0,
    status: input.status,
    channel: input.channel || 'bonifico',
    receipt_ref: (input.receipt_ref || '').trim(),
    fiscal_reported: Boolean(input.fiscal_reported),
    notes: (input.notes || '').trim(),
    sort_order: Number(input.sort_order) || 100,
  };

  if (mode === 'supabase') {
    const rows = await supabaseFetch<Record<string, unknown>[]>('hq_entries', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(payload),
    });
    return normalizeEntry(rows[0]);
  }

  const local = await readLocalStore();
  const entry: HqEntry = {
    ...payload,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  local.entries.push(entry);
  await writeLocalStore(local);
  return entry;
}

export async function updateEntry(
  id: string,
  patch: Partial<Omit<HqEntry, 'id' | 'created_at'>>
): Promise<HqEntry> {
  const mode = getStorageMode();
  const updateBody: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  const allowedKeys: (keyof Omit<HqEntry, 'id' | 'created_at' | 'updated_at'>)[] = [
    'project',
    'entry_type',
    'title',
    'period_label',
    'entry_date',
    'quantity',
    'unit_price',
    'amount_due',
    'amount_paid',
    'material_cost',
    'status',
    'channel',
    'receipt_ref',
    'fiscal_reported',
    'notes',
    'sort_order',
  ];

  for (const key of allowedKeys) {
    if (patch[key] !== undefined) {
      updateBody[key] = patch[key];
    }
  }

  if (mode === 'supabase') {
    const rows = await supabaseFetch<Record<string, unknown>[]>(
      `hq_entries?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(updateBody),
      }
    );
    if (!rows || rows.length === 0) {
      throw new Error('Voce non trovata.');
    }
    return normalizeEntry(rows[0]);
  }

  const local = await readLocalStore();
  const idx = local.entries.findIndex((e) => e.id === id);
  if (idx === -1) throw new Error('Voce non trovata.');
  local.entries[idx] = normalizeEntry({
    ...local.entries[idx],
    ...updateBody,
  } as unknown as Record<string, unknown>);
  await writeLocalStore(local);
  return local.entries[idx];
}

export async function deleteEntry(id: string): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'supabase') {
    await supabaseFetch<void>(`hq_entries?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return;
  }

  const local = await readLocalStore();
  local.entries = local.entries.filter((e) => e.id !== id);
  await writeLocalStore(local);
}

export async function seedInitialEntries(): Promise<number> {
  const mode = getStorageMode();
  if (mode === 'supabase') {
    const existing = await supabaseFetch<Record<string, unknown>[]>(
      'hq_entries?select=id&limit=1'
    );
    if (existing && existing.length > 0) return 0;
    const rows = await supabaseFetch<Record<string, unknown>[]>('hq_entries', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(SEED_ENTRIES_2026),
    });
    return rows?.length || 0;
  }

  const local = await readLocalStore();
  if (local.entries.length > 0) return 0;
  local.entries = SEED_ENTRIES_2026.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }));
  await writeLocalStore(local);
  return local.entries.length;
}

// ---------- PR00F METRICS & YOUTUBE SYNC ----------

export async function getStoredYouTubeRefreshToken(): Promise<string> {
  const { envRefreshToken } = getYouTubeClientConfig();
  const mode = getStorageMode();
  if (mode === 'supabase') {
    try {
      const rows = await supabaseFetch<Record<string, unknown>[]>(
        'hq_proof_metrics?select=yt_refresh_token&id=eq.1'
      );
      const dbTok =
        typeof rows?.[0]?.yt_refresh_token === 'string'
          ? rows[0].yt_refresh_token.trim()
          : '';
      if (dbTok) return dbTok;
    } catch {
      // fallback to env var
    }
    return envRefreshToken;
  }

  const local = await readLocalStore();
  return (local.proof.yt_refresh_token || envRefreshToken || '').trim();
}

export async function saveYouTubeRefreshToken(refreshToken: string): Promise<void> {
  const mode = getStorageMode();
  const now = new Date().toISOString();
  if (mode === 'supabase') {
    await supabaseFetch<unknown>('hq_proof_metrics?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({
        id: 1,
        yt_refresh_token: refreshToken,
        updated_at: now,
      }),
    });
    return;
  }

  const local = await readLocalStore();
  local.proof.yt_refresh_token = refreshToken;
  local.proof.updated_at = now;
  await writeLocalStore(local);
}

export async function saveYouTubeSync(result: YouTubeSyncResult): Promise<void> {
  const mode = getStorageMode();
  const now = new Date().toISOString();

  if (mode === 'supabase') {
    await supabaseFetch<unknown>('hq_proof_metrics?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({
        id: 1,
        channel_name: result.channelName,
        subscribers: result.subscribers,
        watch_hours: result.watchHours365,
        yt_watch_hours_365: result.watchHours365,
        yt_channel_id: result.channelId,
        yt_total_views: result.totalChannelViews,
        yt_last_sync: now,
        updated_at: now,
      }),
    });

    if (result.longFormVideos.length > 0) {
      const payload = result.longFormVideos.map((v) => ({
        video_id: v.video_id,
        title: v.title,
        published_at: v.published_at,
        duration_seconds: v.duration_seconds,
        thumbnail_url: v.thumbnail_url,
        views: v.views,
        engaged_views: v.engaged_views,
        watch_minutes: v.watch_minutes,
        updated_at: now,
      }));
      await supabaseFetch<unknown>('hq_proof_videos?on_conflict=video_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify(payload),
      });
    }
    return;
  }

  const local = await readLocalStore();
  local.proof = {
    ...local.proof,
    channel_name: result.channelName,
    subscribers: result.subscribers,
    watch_hours: result.watchHours365,
    yt_watch_hours_365: result.watchHours365,
    yt_channel_id: result.channelId,
    yt_total_views: result.totalChannelViews,
    yt_last_sync: now,
    updated_at: now,
  };
  local.proofVideos = result.longFormVideos.map((v) => ({
    ...v,
    updated_at: now,
  }));
  await writeLocalStore(local);
}

export async function updateProofMetrics(
  patch: Partial<HqProofMetrics>
): Promise<HqProofMetrics> {
  const mode = getStorageMode();
  const body: Record<string, unknown> = {
    id: 1,
    updated_at: new Date().toISOString(),
  };

  const fields: (keyof HqProofMetrics)[] = [
    'channel_name',
    'subscribers',
    'subscribers_goal',
    'watch_hours',
    'watch_hours_goal',
    'shorts_views',
    'monetization_status',
    'estimated_rpm',
    'rpm_low',
    'rpm_mid',
    'rpm_high',
    'notes',
  ];

  for (const key of fields) {
    if (patch[key] !== undefined) {
      body[key] = patch[key];
    }
  }

  if (mode === 'supabase') {
    const rows = await supabaseFetch<Record<string, unknown>[]>(
      'hq_proof_metrics?on_conflict=id',
      {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify(body),
      }
    );
    return normalizeProof(rows?.[0]);
  }

  const local = await readLocalStore();
  local.proof = {
    ...local.proof,
    ...normalizeProof({
      ...(local.proof as unknown as Record<string, unknown>),
      ...body,
    }),
  };
  await writeLocalStore(local);
  return normalizeProof(local.proof as unknown as Record<string, unknown>);
}

// ---------- PR00F EDITORIAL SCHEDULE CRUD ----------

export async function createScheduleItem(
  input: Omit<HqProofScheduleItem, 'id' | 'created_at' | 'updated_at'>
): Promise<HqProofScheduleItem> {
  const mode = getStorageMode();
  const payload = {
    episode_number: Number(input.episode_number) || 1,
    title: input.title.trim(),
    target_date: input.target_date || null,
    stage: input.stage || 'idea',
    notes: (input.notes || '').trim(),
    sort_order: Number(input.sort_order) || 100,
  };

  if (mode === 'supabase') {
    const rows = await supabaseFetch<Record<string, unknown>[]>('hq_proof_schedule', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(payload),
    });
    return normalizeScheduleItem(rows[0]);
  }

  const local = await readLocalStore();
  const item: HqProofScheduleItem = {
    ...payload,
    target_date: payload.target_date || '',
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  local.proofSchedule.push(item);
  await writeLocalStore(local);
  return item;
}

export async function updateScheduleItem(
  id: string,
  patch: Partial<Omit<HqProofScheduleItem, 'id' | 'created_at'>>
): Promise<HqProofScheduleItem> {
  const mode = getStorageMode();
  const updateBody: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.episode_number !== undefined) updateBody.episode_number = Number(patch.episode_number);
  if (patch.title !== undefined) updateBody.title = patch.title.trim();
  if (patch.target_date !== undefined) updateBody.target_date = patch.target_date || null;
  if (patch.stage !== undefined) updateBody.stage = patch.stage;
  if (patch.notes !== undefined) updateBody.notes = patch.notes.trim();
  if (patch.sort_order !== undefined) updateBody.sort_order = Number(patch.sort_order);

  if (mode === 'supabase') {
    const rows = await supabaseFetch<Record<string, unknown>[]>(
      `hq_proof_schedule?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(updateBody),
      }
    );
    if (!rows || rows.length === 0) throw new Error('Episodio non trovato.');
    return normalizeScheduleItem(rows[0]);
  }

  const local = await readLocalStore();
  const idx = local.proofSchedule.findIndex((s) => s.id === id);
  if (idx === -1) throw new Error('Episodio non trovato.');
  local.proofSchedule[idx] = normalizeScheduleItem({
    ...local.proofSchedule[idx],
    ...updateBody,
  } as unknown as Record<string, unknown>);
  await writeLocalStore(local);
  return local.proofSchedule[idx];
}

export async function deleteScheduleItem(id: string): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'supabase') {
    await supabaseFetch<void>(`hq_proof_schedule?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return;
  }

  const local = await readLocalStore();
  local.proofSchedule = local.proofSchedule.filter((s) => s.id !== id);
  await writeLocalStore(local);
}

export async function seedProofSchedule(): Promise<number> {
  const mode = getStorageMode();
  if (mode === 'supabase') {
    const existing = await supabaseFetch<Record<string, unknown>[]>(
      'hq_proof_schedule?select=id&limit=1'
    );
    if (existing && existing.length > 0) return 0;
    const rows = await supabaseFetch<Record<string, unknown>[]>('hq_proof_schedule', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(SEED_PROOF_SCHEDULE),
    });
    return rows?.length || 0;
  }

  const local = await readLocalStore();
  if (local.proofSchedule.length > 0) return 0;
  local.proofSchedule = SEED_PROOF_SCHEDULE.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }));
  await writeLocalStore(local);
  return local.proofSchedule.length;
}
