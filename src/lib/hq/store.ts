import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import {
  DEFAULT_PROOF_METRICS,
  HqDashboardPayload,
  HqEntry,
  HqProofMetrics,
  SEED_ENTRIES_2026,
} from './types';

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
  if (!raw) return { ...DEFAULT_PROOF_METRICS };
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
    notes: String(raw.notes ?? ''),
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
  proof: HqProofMetrics;
}

async function readLocalStore(): Promise<LocalStoreFile> {
  try {
    const raw = await fs.readFile(LOCAL_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalStoreFile>;
    return {
      entries: (parsed.entries || []).map((e) =>
        normalizeEntry(e as unknown as Record<string, unknown>)
      ),
      proof: normalizeProof(parsed.proof as unknown as Record<string, unknown>),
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
    const [entriesRaw, proofRaw] = await Promise.all([
      supabaseFetch<Record<string, unknown>[]>(
        'hq_entries?select=*&order=entry_date.asc,sort_order.asc,created_at.asc'
      ),
      supabaseFetch<Record<string, unknown>[]>('hq_proof_metrics?select=*&id=eq.1'),
    ]);
    return {
      entries: (entriesRaw || []).map(normalizeEntry),
      proof: normalizeProof(proofRaw?.[0]),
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
    proof: local.proof,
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

export async function updateProofMetrics(
  patch: Partial<HqProofMetrics>
): Promise<HqProofMetrics> {
  const mode = getStorageMode();
  const body = {
    id: 1,
    channel_name: patch.channel_name ?? DEFAULT_PROOF_METRICS.channel_name,
    subscribers: Number(patch.subscribers ?? DEFAULT_PROOF_METRICS.subscribers),
    subscribers_goal: Number(patch.subscribers_goal ?? DEFAULT_PROOF_METRICS.subscribers_goal),
    watch_hours: Number(patch.watch_hours ?? DEFAULT_PROOF_METRICS.watch_hours),
    watch_hours_goal: Number(patch.watch_hours_goal ?? DEFAULT_PROOF_METRICS.watch_hours_goal),
    shorts_views: Number(patch.shorts_views ?? DEFAULT_PROOF_METRICS.shorts_views),
    monetization_status:
      patch.monetization_status ?? DEFAULT_PROOF_METRICS.monetization_status,
    estimated_rpm: Number(patch.estimated_rpm ?? DEFAULT_PROOF_METRICS.estimated_rpm),
    notes: String(patch.notes ?? ''),
    updated_at: new Date().toISOString(),
  };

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
  local.proof = normalizeProof(body as unknown as Record<string, unknown>);
  await writeLocalStore(local);
  return local.proof;
}
