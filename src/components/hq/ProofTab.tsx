'use client';

import { useMemo, useState } from 'react';
import {
  RefreshCw,
  Link2,
  Plus,
  Trash2,
  SlidersHorizontal,
  ExternalLink,
  Calendar,
  Sparkles,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import {
  CHANNELS,
  HqEntry,
  HqEntryType,
  HqMonetizationStatus,
  HqProofMetrics,
  HqProofScheduleItem,
  HqProofStage,
  HqProofVideo,
  PROOF_STAGES,
} from '@/lib/hq/types';

function fmtEur(value: number): string {
  return (
    new Intl.NumberFormat('it-IT', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value) + ' €'
  );
}

function fmtRpm(value: number): string {
  return value.toFixed(2).replace('.', ',') + '€';
}

function fmtInt(value: number): string {
  return new Intl.NumberFormat('it-IT').format(Math.round(value));
}

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function fmtDateShort(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });
}

function getChannelLabel(val: string): string {
  return CHANNELS.find((c) => c.value === val)?.label || val;
}

interface ProofTabProps {
  proof: HqProofMetrics;
  videos: HqProofVideo[];
  schedule: HqProofScheduleItem[];
  entries: HqEntry[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onOpenCreateEntry: (type: HqEntryType) => void;
  onOpenEditEntry: (entry: HqEntry) => void;
}

export default function ProofTab({
  proof,
  videos,
  schedule,
  entries,
  onRefresh,
  onToast,
  onOpenCreateEntry,
  onOpenEditEntry,
}: ProofTabProps) {
  const [syncing, setSyncing] = useState(false);
  const [period, setPeriod] = useState<'30d' | '90d' | '2026' | 'all'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'engaged'>('recent');

  // Editable 3 RPMs
  const [editingRpm, setEditingRpm] = useState(false);
  const [rpmLow, setRpmLow] = useState(String(proof.rpm_low ?? 2.0));
  const [rpmMid, setRpmMid] = useState(String(proof.rpm_mid ?? 2.75));
  const [rpmHigh, setRpmHigh] = useState(String(proof.rpm_high ?? 3.5));
  const [savingRpm, setSavingRpm] = useState(false);

  // Schedule inline add/edit
  const [addingEp, setAddingEp] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newStage, setNewStage] = useState<HqProofStage>('idea');
  const [newNotes, setNewNotes] = useState('');
  const [savingEp, setSavingEp] = useState(false);
  const [busyEpId, setBusyEpId] = useState<string | null>(null);

  const activeLow = parseFloat(rpmLow) || proof.rpm_low || 2.0;
  const activeMid = parseFloat(rpmMid) || proof.rpm_mid || 2.75;
  const activeHigh = parseFloat(rpmHigh) || proof.rpm_high || 3.5;

  async function handleSyncYouTube() {
    setSyncing(true);
    try {
      const res = await fetch('/api/hq/youtube/sync', { method: 'POST' });
      const data = (await res.json()) as {
        syncedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'Errore sincronizzazione YouTube');
        return;
      }
      await onRefresh();
      onToast(`Sincronizzati ${data.syncedCount ?? 0} video Long-Form da YouTube`);
    } catch {
      onToast('Errore di rete durante il sync YouTube');
    } finally {
      setSyncing(false);
    }
  }

  async function handleSaveRpms(e: React.FormEvent) {
    e.preventDefault();
    setSavingRpm(true);
    try {
      const res = await fetch('/api/hq/proof', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rpm_low: parseFloat(rpmLow) || 2.0,
          rpm_mid: parseFloat(rpmMid) || 2.75,
          rpm_high: parseFloat(rpmHigh) || 3.5,
          estimated_rpm: parseFloat(rpmMid) || 2.75,
        }),
      });
      if (!res.ok) throw new Error('Errore');
      await onRefresh();
      setEditingRpm(false);
      onToast('Scenari RPM salvati');
    } catch {
      onToast('Errore salvataggio RPM');
    } finally {
      setSavingRpm(false);
    }
  }

  async function handleStatusChange(nextStatus: HqMonetizationStatus) {
    try {
      const res = await fetch('/api/hq/proof', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monetization_status: nextStatus }),
      });
      if (res.ok) {
        await onRefresh();
        onToast('Stato monetizzazione aggiornato');
      }
    } catch {
      onToast('Errore aggiornamento stato');
    }
  }

  async function handleAddEpisode(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSavingEp(true);
    try {
      const nextNum =
        schedule.length > 0
          ? Math.max(...schedule.map((s) => s.episode_number)) + 1
          : 1;
      const res = await fetch('/api/hq/proof/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          episode_number: nextNum,
          title: newTitle.trim(),
          target_date: newDate,
          stage: newStage,
          notes: newNotes.trim(),
          sort_order: nextNum * 10,
        }),
      });
      if (!res.ok) throw new Error('Errore');
      setNewTitle('');
      setNewDate('');
      setNewStage('idea');
      setNewNotes('');
      setAddingEp(false);
      await onRefresh();
      onToast('Episodio aggiunto alla programmazione');
    } catch {
      onToast('Errore salvataggio episodio');
    } finally {
      setSavingEp(false);
    }
  }

  async function handleStageChange(item: HqProofScheduleItem, stage: HqProofStage) {
    setBusyEpId(item.id);
    try {
      const res = await fetch(`/api/hq/proof/schedule/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage }),
      });
      if (!res.ok) throw new Error('Errore');
      await onRefresh();
    } catch {
      onToast('Errore aggiornamento fase');
    } finally {
      setBusyEpId(null);
    }
  }

  async function handleDeleteEpisode(id: string) {
    setBusyEpId(id);
    try {
      const res = await fetch(`/api/hq/proof/schedule/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Errore');
      await onRefresh();
      onToast('Episodio rimosso');
    } catch {
      onToast('Errore eliminazione');
    } finally {
      setBusyEpId(null);
    }
  }

  async function handleSeedSchedule() {
    setSavingEp(true);
    try {
      const res = await fetch('/api/hq/proof/schedule', { method: 'PUT' });
      if (!res.ok) throw new Error('Errore');
      await onRefresh();
      onToast('10 episodi di PROOF_PROSSIMI_10 importati!');
    } catch {
      onToast('Errore importazione episodi');
    } finally {
      setSavingEp(false);
    }
  }

  // Filter & sort Long-Form videos
  const filteredVideos = useMemo(() => {
    const now = Date.now();
    const list = videos.filter((v) => {
      if (period === 'all') return true;
      if (period === '2026') return (v.published_at || '').startsWith('2026');
      const pubMs = new Date(v.published_at).getTime();
      if (Number.isNaN(pubMs)) return true;
      const days = period === '30d' ? 30 : 90;
      return now - pubMs <= days * 24 * 60 * 60 * 1000;
    });

    return list.slice().sort((a, b) => {
      if (sortBy === 'engaged') return b.engaged_views - a.engaged_views;
      return b.published_at.localeCompare(a.published_at);
    });
  }, [videos, period, sortBy]);

  const videoTotals = useMemo(() => {
    const views = filteredVideos.reduce((s, v) => s + v.views, 0);
    const engaged = filteredVideos.reduce((s, v) => s + v.engaged_views, 0);
    return {
      views,
      engaged,
      ratio: views > 0 ? Math.round((engaged / views) * 100) : 0,
      revLow: (engaged / 1000) * activeLow,
      revMid: (engaged / 1000) * activeMid,
      revHigh: (engaged / 1000) * activeHigh,
    };
  }, [filteredVideos, activeLow, activeMid, activeHigh]);

  const nextUpcoming = useMemo(
    () => schedule.find((s) => s.stage !== 'pubblicato') || null,
    [schedule]
  );

  const watchHours = proof.yt_watch_hours_365 || proof.watch_hours || 0;
  const subPct = Math.min(100, Math.round((proof.subscribers / Math.max(1, proof.subscribers_goal)) * 100));
  const watchPct = Math.min(100, Math.round((watchHours / Math.max(1, proof.watch_hours_goal)) * 100));

  return (
    <div className="space-y-5">
      {/* Header & YouTube Connect / Sync Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
            PR00F — Long-Form Engaged Views &amp; Programmazione
          </h2>
          <p className="hq-mono text-[11px] text-zinc-500 mt-0.5">
            {proof.yt_connected
              ? proof.yt_last_sync
                ? `YouTube API connessa · Ultimo sync: ${new Date(proof.yt_last_sync).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
                : 'YouTube API connessa · Premi Sincronizza per scaricare i video'
              : 'Collega YouTube API per scaricare Views ed Engaged Views reali'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {proof.yt_connected && (
            <button
              type="button"
              onClick={handleSyncYouTube}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Sync in corso...' : 'Sincronizza YouTube'}
            </button>
          )}

          <a
            href="/api/hq/youtube/auth"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-blue-500/50 hover:text-white"
          >
            <Link2 className="h-3.5 w-3.5 text-blue-400" />
            {proof.yt_connected ? 'Rinnova OAuth' : 'Collega YouTube'}
          </a>

          <button
            type="button"
            onClick={() => onOpenCreateEntry('income')}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-emerald-300 hover:border-emerald-500/40"
          >
            <Plus className="h-3.5 w-3.5" />
            Entrata
          </button>

          <button
            type="button"
            onClick={() => onOpenCreateEntry('expense')}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-amber-300 hover:border-amber-500/40"
          >
            <Plus className="h-3.5 w-3.5" />
            Spesa
          </button>
        </div>
      </div>

      {/* Setup Banner if OAuth not yet configured on Vercel */}
      {!proof.yt_oauth_configured && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/[0.06] px-4 py-3 text-xs text-blue-200">
          <strong>Per attivare il sync live con YouTube:</strong> aggiungi{' '}
          <code className="hq-mono">YT_CLIENT_ID</code> e{' '}
          <code className="hq-mono">YT_CLIENT_SECRET</code> nelle Environment Variables di Vercel (le stesse di AutoPost), autorizza il redirect{' '}
          <code className="hq-mono">https://www.michelecicc.one/api/hq/youtube/callback</code> su Google Cloud e poi clicca <strong>Collega YouTube</strong>.
        </div>
      )}

      {/* Compact Top KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* KPI 1: YPP Real Status */}
        <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-zinc-400">Canale YPP</span>
            <select
              value={proof.monetization_status}
              onChange={(e) =>
                handleStatusChange(e.target.value as HqMonetizationStatus)
              }
              className="rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-200 outline-none"
            >
              <option value="in_progress" className="bg-zinc-950">In corso</option>
              <option value="in_review" className="bg-zinc-950">In revisione</option>
              <option value="monetized" className="bg-zinc-950">Monetizzato ✓</option>
            </select>
          </div>
          <div className="mt-2.5 space-y-2">
            <div>
              <div className="flex justify-between hq-mono text-[11px]">
                <span className="text-zinc-400">Iscritti</span>
                <span className="font-semibold text-zinc-100">
                  {fmtInt(proof.subscribers)} / {fmtInt(proof.subscribers_goal)}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full rounded-full bg-zinc-900 overflow-hidden">
                <div style={{ width: `${subPct}%` }} className="h-full bg-blue-500 rounded-full" />
              </div>
            </div>
            <div>
              <div className="flex justify-between hq-mono text-[11px]">
                <span className="text-zinc-400">Ore 365gg</span>
                <span className="font-semibold text-zinc-100">
                  {fmtInt(watchHours)}h / {fmtInt(proof.watch_hours_goal)}h
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full rounded-full bg-zinc-900 overflow-hidden">
                <div style={{ width: `${watchPct}%` }} className="h-full bg-emerald-400 rounded-full" />
              </div>
            </div>
          </div>
        </div>

        {/* KPI 2: Long-Form Views & Engaged Views */}
        <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Engaged Views (Long-Form)</span>
            <span className="hq-mono text-[10px] text-blue-300">
              {filteredVideos.length} video
            </span>
          </div>
          <div className="hq-mono mt-2 text-2xl font-bold text-blue-300">
            {fmtInt(videoTotals.engaged)}
          </div>
          <div className="hq-mono mt-1 text-[11px] text-zinc-500">
            Views totali: {fmtInt(videoTotals.views)}
            {videoTotals.views > 0 ? ` (${videoTotals.ratio}% engaged)` : ''}
          </div>
        </div>

        {/* KPI 3: 3 RPM Revenue Scenarios */}
        <div className="rounded-2xl border border-blue-500/25 bg-blue-500/[0.04] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-blue-200">Stima € (3 RPM)</span>
            <button
              type="button"
              onClick={() => setEditingRpm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:text-white"
            >
              <SlidersHorizontal className="h-2.5 w-2.5" />
              RPM
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 py-1.5 px-1">
              <div className="hq-mono text-[10px] text-zinc-500">
                {fmtRpm(activeLow)}
              </div>
              <div className="hq-mono text-xs font-bold text-zinc-200 mt-0.5">
                {fmtEur(videoTotals.revLow)}
              </div>
            </div>
            <div className="rounded-lg border border-blue-500/40 bg-blue-500/10 py-1.5 px-1">
              <div className="hq-mono text-[10px] text-blue-300">
                {fmtRpm(activeMid)}
              </div>
              <div className="hq-mono text-xs font-bold text-blue-200 mt-0.5">
                {fmtEur(videoTotals.revMid)}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 py-1.5 px-1">
              <div className="hq-mono text-[10px] text-emerald-300">
                {fmtRpm(activeHigh)}
              </div>
              <div className="hq-mono text-xs font-bold text-emerald-200 mt-0.5">
                {fmtEur(videoTotals.revHigh)}
              </div>
            </div>
          </div>
        </div>

        {/* KPI 4: Next Episode */}
        <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Prossima uscita</span>
            <Calendar className="h-3.5 w-3.5 text-zinc-400" />
          </div>
          {nextUpcoming ? (
            <>
              <div className="mt-2 truncate text-base font-bold text-zinc-100">
                #{String(nextUpcoming.episode_number).padStart(2, '0')} {nextUpcoming.title}
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px]">
                <span className="hq-mono text-zinc-400">
                  {fmtDateShort(nextUpcoming.target_date)}
                </span>
                <span className="rounded-md bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-zinc-300">
                  {PROOF_STAGES.find((s) => s.key === nextUpcoming.stage)?.label}
                </span>
              </div>
            </>
          ) : (
            <div className="mt-2 text-xs text-zinc-500">
              Nessun episodio in coda
            </div>
          )}
        </div>
      </div>

      {/* Inline RPM Editor Drawer */}
      {editingRpm && (
        <form
          onSubmit={handleSaveRpms}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-blue-500/30 bg-[#111114] p-4"
        >
          <div>
            <label className="mb-1 block text-[11px] text-zinc-400">
              RPM 1 — Prudente (€)
            </label>
            <input
              type="number"
              step="0.05"
              value={rpmLow}
              onChange={(e) => setRpmLow(e.target.value)}
              className="hq-mono w-28 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-blue-300">
              RPM 2 — Realistico (€)
            </label>
            <input
              type="number"
              step="0.05"
              value={rpmMid}
              onChange={(e) => setRpmMid(e.target.value)}
              className="hq-mono w-28 rounded-lg border border-blue-500/40 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-blue-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-emerald-300">
              RPM 3 — Ottimista (€)
            </label>
            <input
              type="number"
              step="0.05"
              value={rpmHigh}
              onChange={(e) => setRpmHigh(e.target.value)}
              className="hq-mono w-28 rounded-lg border border-emerald-500/40 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-400"
            />
          </div>
          <div className="flex gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setEditingRpm(false)}
              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100"
            >
              Chiudi
            </button>
            <button
              type="submit"
              disabled={savingRpm}
              className="rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50"
            >
              {savingRpm ? 'Salvo...' : 'Salva 3 RPM'}
            </button>
          </div>
        </form>
      )}

      {/* ==================== TABELLA LONG-FORM (COMPACT) ==================== */}
      <div className="rounded-2xl border border-zinc-800/90 bg-[#111114] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Video Long-Form — Engaged Views &amp; Stima Guadagno
            </h3>
            <p className="text-[11px] text-zinc-500">
              Solo video &gt; 3 min · Stime calcolate su <code className="hq-mono">engagedViews / 1.000 × RPM</code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['30d', '30gg'],
                ['90d', '90gg'],
                ['2026', '2026'],
                ['all', 'Tutti'],
              ] as [typeof period, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPeriod(k)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                  period === k
                    ? 'border-zinc-500 bg-zinc-100 text-zinc-950'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'engaged')}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300 outline-none"
            >
              <option value="recent">Più recenti</option>
              <option value="engaged">Più Engaged</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto hq-scroll">
          {filteredVideos.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-zinc-300">
                Nessun video Long-Form ancora sincronizzato
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Clicca <strong>Collega YouTube</strong> o <strong>Sincronizza YouTube</strong> in alto per scaricare tutti i Long-Form di PR00F con Views ed Engaged Views reali.
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] uppercase tracking-wider text-zinc-500">
                  <th className="px-4 py-2.5">Video Long-Form</th>
                  <th className="px-3 py-2.5 text-right">Views</th>
                  <th className="px-3 py-2.5 text-right text-blue-300">Engaged Views</th>
                  <th className="px-3 py-2.5 text-right">RPM {fmtRpm(activeLow)}</th>
                  <th className="px-3 py-2.5 text-right text-blue-300">RPM {fmtRpm(activeMid)}</th>
                  <th className="px-4 py-2.5 text-right text-emerald-300">RPM {fmtRpm(activeHigh)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {filteredVideos.map((v) => {
                  const estLow = (v.engaged_views / 1000) * activeLow;
                  const estMid = (v.engaged_views / 1000) * activeMid;
                  const estHigh = (v.engaged_views / 1000) * activeHigh;
                  return (
                    <tr key={v.video_id} className="hover:bg-zinc-900/50 transition">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          {v.thumbnail_url && (
                            <img
                              src={v.thumbnail_url}
                              alt=""
                              className="h-9 w-16 shrink-0 rounded object-cover border border-zinc-800"
                            />
                          )}
                          <div className="min-w-0">
                            <a
                              href={`https://youtu.be/${v.video_id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-zinc-100 hover:text-blue-300 line-clamp-1"
                            >
                              <span className="truncate max-w-[300px]">{v.title}</span>
                              <ExternalLink className="h-3 w-3 shrink-0 opacity-50" />
                            </a>
                            <div className="hq-mono text-[10px] text-zinc-500 mt-0.5">
                              {fmtDateShort(v.published_at)} {v.published_at.slice(0, 4)} · {fmtDuration(v.duration_seconds)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="hq-mono px-3 py-2.5 text-right text-zinc-400">
                        {fmtInt(v.views)}
                      </td>
                      <td className="hq-mono px-3 py-2.5 text-right font-semibold text-blue-300">
                        {fmtInt(v.engaged_views)}
                      </td>
                      <td className="hq-mono px-3 py-2.5 text-right text-zinc-300">
                        {fmtEur(estLow)}
                      </td>
                      <td className="hq-mono px-3 py-2.5 text-right font-semibold text-blue-200 bg-blue-500/[0.05]">
                        {fmtEur(estMid)}
                      </td>
                      <td className="hq-mono px-4 py-2.5 text-right font-semibold text-emerald-300">
                        {fmtEur(estHigh)}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-zinc-950 font-bold text-white border-t border-zinc-700">
                  <td className="px-4 py-3">
                    TOTALE ({filteredVideos.length} Long-Form)
                  </td>
                  <td className="hq-mono px-3 py-3 text-right text-zinc-300">
                    {fmtInt(videoTotals.views)}
                  </td>
                  <td className="hq-mono px-3 py-3 text-right text-blue-300">
                    {fmtInt(videoTotals.engaged)}
                  </td>
                  <td className="hq-mono px-3 py-3 text-right text-zinc-200">
                    {fmtEur(videoTotals.revLow)}
                  </td>
                  <td className="hq-mono px-3 py-3 text-right text-blue-200 bg-blue-500/10">
                    {fmtEur(videoTotals.revMid)}
                  </td>
                  <td className="hq-mono px-4 py-3 text-right text-emerald-300">
                    {fmtEur(videoTotals.revHigh)}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ==================== PROGRAMMAZIONE VIDEO / PIPELINE ==================== */}
      <div className="rounded-2xl border border-zinc-800/90 bg-[#111114] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Programmazione Video — Pipeline Long-Form ({schedule.length})
            </h3>
            <p className="text-[11px] text-zinc-500">
              Idea → Script → Voce → Editing → Copertina → Programmato → Pubblicato
            </p>
          </div>

          <div className="flex items-center gap-2">
            {schedule.length === 0 && (
              <button
                type="button"
                onClick={handleSeedSchedule}
                disabled={savingEp}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/20"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Importa 10 episodi PROOF
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddingEp((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Episodio
            </button>
          </div>
        </div>

        {/* Inline New Episode Form */}
        {addingEp && (
          <form
            onSubmit={handleAddEpisode}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 border-b border-zinc-800 bg-zinc-950/80 p-4"
          >
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Titolo episodio (es. Caso XYZ)"
              className="sm:col-span-4 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-zinc-500"
            />
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="hq-mono sm:col-span-2 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
            />
            <select
              value={newStage}
              onChange={(e) => setNewStage(e.target.value as HqProofStage)}
              className="sm:col-span-2 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
            >
              {PROOF_STAGES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Note opzionali..."
              className="sm:col-span-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 outline-none"
            />
            <div className="sm:col-span-2 flex gap-1.5 justify-end">
              <button
                type="submit"
                disabled={savingEp || !newTitle.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
              >
                <Check className="h-3.5 w-3.5" />
                Salva
              </button>
              <button
                type="button"
                onClick={() => setAddingEp(false)}
                className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:text-zinc-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-zinc-800/60">
          {schedule.map((ep) => {
            const stageIndex = PROOF_STAGES.findIndex((s) => s.key === ep.stage);
            const stageMeta = PROOF_STAGES[stageIndex] || PROOF_STAGES[0];
            return (
              <div
                key={ep.id}
                className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-zinc-900/40 ${
                  ep.stage === 'pubblicato' ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="hq-mono text-xs font-bold text-zinc-500 w-7 shrink-0">
                    #{String(ep.episode_number).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-100 truncate">
                        {ep.title}
                      </span>
                      <span className="hq-mono text-[11px] text-zinc-400 shrink-0">
                        {fmtDateShort(ep.target_date)}
                      </span>
                    </div>
                    {ep.notes && (
                      <p className="text-[11px] text-zinc-500 truncate max-w-md">
                        {ep.notes}
                      </p>
                    )}
                  </div>
                </div>

                {/* 7-step visual progress bar + stage selector */}
                <div className="flex items-center gap-3">
                  <div className="hidden md:flex items-center gap-1" title={stageMeta.label}>
                    {PROOF_STAGES.map((st, idx) => (
                      <button
                        key={st.key}
                        type="button"
                        disabled={busyEpId === ep.id}
                        onClick={() => handleStageChange(ep, st.key)}
                        title={st.label}
                        style={{
                          backgroundColor:
                            idx <= stageIndex ? stageMeta.color : '#27272a',
                        }}
                        className="h-2 w-4 rounded-sm transition hover:opacity-80"
                      />
                    ))}
                  </div>

                  <select
                    value={ep.stage}
                    disabled={busyEpId === ep.id}
                    onChange={(e) =>
                      handleStageChange(ep, e.target.value as HqProofStage)
                    }
                    style={{
                      borderColor: `${stageMeta.color}66`,
                      color: stageMeta.color,
                    }}
                    className="rounded-lg border bg-zinc-950 px-2.5 py-1 text-xs font-semibold outline-none"
                  >
                    {PROOF_STAGES.map((st) => (
                      <option
                        key={st.key}
                        value={st.key}
                        className="bg-zinc-950 text-zinc-100"
                      >
                        {st.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={busyEpId === ep.id}
                    onClick={() => handleDeleteEpisode(ep.id)}
                    title="Elimina episodio"
                    className="rounded-md p-1 text-zinc-600 hover:bg-red-500/10 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
          {schedule.length === 0 && (
            <div className="p-6 text-center text-xs text-zinc-500">
              Nessun episodio in programmazione. Clicca <strong>Importa 10 episodi PROOF</strong> o <strong>+ Episodio</strong>.
            </div>
          )}
        </div>
      </div>

      {/* ==================== MOVIMENTI ECONOMICI PR00F (AdSense / Spese) ==================== */}
      {entries.length > 0 && (
        <div className="rounded-2xl border border-zinc-800/90 bg-[#111114] overflow-hidden">
          <div className="border-b border-zinc-800 px-4 py-2.5 text-xs font-semibold text-zinc-300">
            Entrate reali AdSense / Sponsor &amp; Spese Canale ({entries.length})
          </div>
          <div className="divide-y divide-zinc-800/60">
            {entries
              .slice()
              .reverse()
              .map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-zinc-900/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="hq-mono text-zinc-500">{e.entry_date}</span>
                    <span className="font-medium text-zinc-100 truncate">
                      {e.title}
                    </span>
                    <span className="text-zinc-500 hidden sm:inline">
                      · {getChannelLabel(e.channel)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`hq-mono font-bold ${
                        e.entry_type === 'expense'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {e.entry_type === 'expense'
                        ? `-${fmtEur(e.amount_due)}`
                        : `+${fmtEur(e.amount_paid)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenEditEntry(e)}
                      className="rounded-md border border-zinc-800 p-1 text-zinc-400 hover:text-zinc-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
