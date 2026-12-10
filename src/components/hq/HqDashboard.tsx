'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  LogOut,
  Download,
  Check,
  Pencil,
  TrendingUp,
  AlertCircle,
  Wallet,
  Receipt,
  Sparkles,
  Play,
  Box,
  Clapperboard,
  Search,
  Database,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  ChevronRight,
} from 'lucide-react';
import {
  CHANNELS,
  HqDashboardPayload,
  HqEntry,
  HqEntryType,
  HqProject,
  HqProofMetrics,
  HqProofScheduleItem,
  HqProofVideo,
  PROJECT_META,
} from '@/lib/hq/types';
import EntryModal from './EntryModal';
import ProofTab from './ProofTab';
import QuickBot from './QuickBot';

type TabKey = 'overview' | 'berry' | 'lyto' | 'proof' | 'ledger';

const MONTHS_IT = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
];

const PO_LIMIT_INPS = 5000;
const NO_TAX_AREA = 5500;

function fmtEur(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value) + ' €';
}

function fmtShortEur(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) {
    return (value / 1000).toFixed(1).replace('.', ',') + 'k €';
  }
  return Math.round(value) + ' €';
}

function getChannelLabel(val: string): string {
  return CHANNELS.find((c) => c.value === val)?.label || val;
}

function getRemaining(entry: HqEntry): number {
  if (entry.entry_type === 'expense') return 0;
  return Math.max(0, Math.round((entry.amount_due - entry.amount_paid) * 100) / 100);
}

interface HqDashboardProps {
  initialData: HqDashboardPayload;
}

export default function HqDashboard({ initialData }: HqDashboardProps) {
  const [entries, setEntries] = useState<HqEntry[]>(initialData.entries);
  const [proof, setProof] = useState<HqProofMetrics>(initialData.proof);
  const [proofVideos, setProofVideos] = useState<HqProofVideo[]>(
    initialData.proofVideos || []
  );
  const [proofSchedule, setProofSchedule] = useState<HqProofScheduleItem[]>(
    initialData.proofSchedule || []
  );
  const [storageMode, setStorageMode] = useState<'supabase' | 'local'>(
    initialData.storageMode
  );

  const [tab, setTab] = useState<TabKey>('overview');
  const [yearFilter, setYearFilter] = useState<string>('2026');
  const [berryFilter, setBerryFilter] = useState<'all' | 'berry' | 'esse' | 'due'>('all');

  // Ledger filters
  const [searchQuery, setSearchQuery] = useState('');
  const [ledgerProject, setLedgerProject] = useState<HqProject | 'all'>('all');
  const [ledgerType, setLedgerType] = useState<HqEntryType | 'all'>('all');
  const [ledgerStatus, setLedgerStatus] = useState<'all' | 'due' | 'paid'>('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<HqEntry | null>(null);
  const [modalProject, setModalProject] = useState<HqProject>('berry');
  const [modalType, setModalType] = useState<HqEntryType>('income');

  // UI feedback
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [extraCardView, setExtraCardView] = useState<'extra' | 'expenses'>('extra');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (t === 'proof' || t === 'berry' || t === 'lyto' || t === 'ledger') {
      setTab(t);
    }
    const ytOk = params.get('yt');
    const ytErr = params.get('yt_err');
    if (ytOk === 'ok') {
      showToast('YouTube PR00F collegato e sincronizzato!');
      window.history.replaceState({}, '', '/hq');
    } else if (ytErr) {
      showToast(`Errore OAuth YouTube: ${ytErr}`);
      window.history.replaceState({}, '', '/hq');
    }
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }

  async function refreshData() {
    setRefreshing(true);
    try {
      const res = await fetch('/api/hq/data', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.reload();
        return;
      }
      if (!res.ok) throw new Error('Errore caricamento');
      const data = (await res.json()) as HqDashboardPayload;
      setEntries(data.entries);
      setProof(data.proof);
      setProofVideos(data.proofVideos || []);
      setProofSchedule(data.proofSchedule || []);
      setStorageMode(data.storageMode);
    } catch {
      showToast('Errore nel caricamento dati');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleQuickMarkPaid(entry: HqEntry) {
    setBusyId(entry.id);
    try {
      const res = await fetch(`/api/hq/entries/${entry.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount_paid: entry.amount_due,
          status: 'paid',
        }),
      });
      if (!res.ok) throw new Error('Errore');
      await refreshData();
      showToast(`Saldato: ${entry.title}`);
    } catch {
      showToast('Impossibile aggiornare il movimento');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSeed2026() {
    setRefreshing(true);
    try {
      const res = await fetch('/api/hq/entries', { method: 'PUT' });
      if (!res.ok) throw new Error('Errore');
      await refreshData();
      showToast('Storico 2026 Berry + Esse importato!');
    } catch {
      showToast('Errore durante il caricamento storico');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/hq/auth', { method: 'DELETE' });
    window.location.reload();
  }

  function openCreateModal(proj?: HqProject, type: HqEntryType = 'income') {
    const inferredProject: HqProject =
      proj ||
      (tab === 'lyto'
        ? 'lyto'
        : tab === 'proof'
        ? 'proof'
        : 'berry');
    setEditingEntry(null);
    setModalProject(inferredProject);
    setModalType(type);
    setModalOpen(true);
  }

  function openEditModal(entry: HqEntry) {
    setEditingEntry(entry);
    setModalProject(entry.project);
    setModalType(entry.entry_type);
    setModalOpen(true);
  }

  // Available years
  const availableYears = useMemo(() => {
    const yrs = new Set<string>(['2026']);
    for (const e of entries) {
      if (e.entry_date && e.entry_date.length >= 4) {
        yrs.add(e.entry_date.slice(0, 4));
      }
    }
    return Array.from(yrs).sort().reverse();
  }, [entries]);

  // Filtered by year
  const yearEntries = useMemo(() => {
    if (yearFilter === 'all') return entries;
    return entries.filter((e) => (e.entry_date || '').startsWith(yearFilter));
  }, [entries, yearFilter]);

  // Global metrics
  const stats = useMemo(() => {
    let totalDue = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let totalExpenses = 0;
    let totalMaterialCost = 0;
    let fiscalReportedTotal = 0;

    const byProject: Record<
      HqProject,
      { due: number; paid: number; remaining: number; costs: number; count: number }
    > = {
      berry: { due: 0, paid: 0, remaining: 0, costs: 0, count: 0 },
      esse: { due: 0, paid: 0, remaining: 0, costs: 0, count: 0 },
      lyto: { due: 0, paid: 0, remaining: 0, costs: 0, count: 0 },
      proof: { due: 0, paid: 0, remaining: 0, costs: 0, count: 0 },
      other: { due: 0, paid: 0, remaining: 0, costs: 0, count: 0 },
    };

    const monthly = Array.from({ length: 12 }, (_, idx) => ({
      month: idx,
      label: MONTHS_IT[idx],
      paid: 0,
      remaining: 0,
      costs: 0,
    }));

    for (const e of yearEntries) {
      const mIdx = Math.max(0, Math.min(11, parseInt(e.entry_date.slice(5, 7), 10) - 1 || 0));
      const bucket = byProject[e.project];

      if (e.entry_type === 'expense') {
        totalExpenses += e.amount_due;
        bucket.costs += e.amount_due;
        monthly[mIdx].costs += e.amount_due;
      } else {
        const rem = getRemaining(e);
        totalDue += e.amount_due;
        totalPaid += e.amount_paid;
        totalRemaining += rem;
        totalMaterialCost += e.material_cost;
        if (e.fiscal_reported) {
          fiscalReportedTotal += e.amount_due;
        }
        bucket.due += e.amount_due;
        bucket.paid += e.amount_paid;
        bucket.remaining += rem;
        bucket.costs += e.material_cost;
        if (e.status !== 'trial') bucket.count += e.quantity;

        monthly[mIdx].paid += e.amount_paid;
        monthly[mIdx].remaining += rem;
        monthly[mIdx].costs += e.material_cost;
      }
    }

    const totalCosts = totalExpenses + totalMaterialCost;
    const netProfitCash = totalPaid - totalCosts;
    const netProfitProjected = totalDue - totalCosts;

    return {
      totalDue,
      totalPaid,
      totalRemaining,
      totalExpenses,
      totalMaterialCost,
      totalCosts,
      netProfitCash,
      netProfitProjected,
      fiscalReportedTotal,
      byProject,
      monthly,
    };
  }, [yearEntries]);

  const extraEntries = useMemo(
    () =>
      yearEntries
        .filter((e) => e.project === 'other')
        .slice()
        .sort((a, b) => (b.entry_date || '').localeCompare(a.entry_date || '')),
    [yearEntries]
  );

  const allExpenses = useMemo(
    () =>
      yearEntries
        .filter((e) => e.entry_type === 'expense')
        .slice()
        .sort((a, b) => (b.entry_date || '').localeCompare(a.entry_date || '')),
    [yearEntries]
  );

  const recentEntries = useMemo(
    () =>
      yearEntries
        .slice()
        .sort((a, b) => {
          const d = (b.entry_date || '').localeCompare(a.entry_date || '');
          if (d !== 0) return d;
          return (b.created_at || '').localeCompare(a.created_at || '');
        })
        .slice(0, 7),
    [yearEntries]
  );

  const unpaidItems = useMemo(
    () =>
      yearEntries.filter(
        (e) => e.entry_type === 'income' && getRemaining(e) > 0
      ),
    [yearEntries]
  );

  // Berry + Esse partitioned datasets
  const berryIncome = useMemo(
    () => yearEntries.filter((e) => e.project === 'berry' && e.entry_type === 'income'),
    [yearEntries]
  );
  const esseIncome = useMemo(
    () => yearEntries.filter((e) => e.project === 'esse' && e.entry_type === 'income'),
    [yearEntries]
  );

  const berryConsuntivati = useMemo(
    () => berryIncome.filter((e) => e.status === 'paid' || e.status === 'partial' || e.status === 'trial'),
    [berryIncome]
  );
  const berryNuovi = useMemo(
    () => berryIncome.filter((e) => e.status === 'unpaid'),
    [berryIncome]
  );

  // LYTO datasets
  const lytoEntries = useMemo(
    () => yearEntries.filter((e) => e.project === 'lyto'),
    [yearEntries]
  );
  const lytoStats = useMemo(() => {
    const sales = lytoEntries.filter((e) => e.entry_type === 'income');
    const expenses = lytoEntries.filter((e) => e.entry_type === 'expense');
    const revenue = sales.reduce((s, e) => s + e.amount_due, 0);
    const paid = sales.reduce((s, e) => s + e.amount_paid, 0);
    const matCosts = sales.reduce((s, e) => s + e.material_cost, 0);
    const directExp = expenses.reduce((s, e) => s + e.amount_due, 0);
    const totalCosts = matCosts + directExp;
    const netMargin = revenue - totalCosts;
    const marginPct = revenue > 0 ? Math.round((netMargin / revenue) * 100) : 0;
    const pieces = sales.reduce((s, e) => s + e.quantity, 0);

    const byChannel: Record<string, { count: number; revenue: number }> = {};
    for (const s of sales) {
      const ch = s.channel || 'altro';
      if (!byChannel[ch]) byChannel[ch] = { count: 0, revenue: 0 };
      byChannel[ch].count += s.quantity;
      byChannel[ch].revenue += s.amount_due;
    }

    return { revenue, paid, totalCosts, netMargin, marginPct, pieces, byChannel };
  }, [lytoEntries]);

  // PR00F entries
  const proofEntries = useMemo(
    () => yearEntries.filter((e) => e.project === 'proof'),
    [yearEntries]
  );

  // Ledger filtered entries
  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearEntries
      .filter((e) => {
        if (ledgerProject !== 'all' && e.project !== ledgerProject) return false;
        if (ledgerType !== 'all' && e.entry_type !== ledgerType) return false;
        if (ledgerStatus === 'due' && (e.entry_type === 'expense' || getRemaining(e) <= 0)) return false;
        if (ledgerStatus === 'paid' && (e.entry_type === 'income' && getRemaining(e) > 0)) return false;
        if (q) {
          const hay = `${e.title} ${e.period_label} ${e.receipt_ref} ${e.notes} ${e.channel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice()
      .reverse();
  }, [yearEntries, ledgerProject, ledgerType, ledgerStatus, searchQuery]);

  function exportCsv() {
    const headers = [
      'Data',
      'Progetto',
      'Tipo',
      'Titolo',
      'Periodo',
      'Qta',
      'Unitario',
      'Dovuto',
      'Pagato',
      'Residuo',
      'CostoMateriali',
      'Stato',
      'Canale',
      'RifRicevuta',
      'InRicevutaFiscale',
      'Note',
    ];
    const rows = yearEntries.map((e) => [
      e.entry_date,
      PROJECT_META[e.project].label,
      e.entry_type === 'expense' ? 'Spesa' : 'Entrata',
      e.title,
      e.period_label,
      e.quantity,
      e.unit_price,
      e.amount_due,
      e.amount_paid,
      getRemaining(e),
      e.material_cost,
      e.status,
      e.channel,
      e.receipt_ref,
      e.fiscal_reported ? 'SI' : 'NO',
      e.notes,
    ]);
    const csv = [headers, ...rows]
      .map((r) =>
        r
          .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
          .join(';')
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HQ_Michele_${yearFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const maxMonthlyVal = Math.max(
    100,
    ...stats.monthly.map((m) => Math.max(m.paid + m.remaining, m.costs))
  );

  const fiscalPct = Math.min(100, (stats.fiscalReportedTotal / PO_LIMIT_INPS) * 100);

  const sumRows = (list: HqEntry[]) => ({
    qty: list.reduce((s, e) => s + (e.status === 'trial' ? 0 : e.quantity), 0),
    due: list.reduce((s, e) => s + e.amount_due, 0),
    paid: list.reduce((s, e) => s + e.amount_paid, 0),
    rem: list.reduce((s, e) => s + getRemaining(e), 0),
  });

  const berryConsSum = sumRows(berryConsuntivati);
  const berryNuoviSum = sumRows(berryNuovi);
  const berryAllSum = sumRows(berryIncome);
  const esseAllSum = sumRows(esseIncome);
  const berryEsseGrand = {
    qty: berryAllSum.qty + esseAllSum.qty,
    due: berryAllSum.due + esseAllSum.due,
    paid: berryAllSum.paid + esseAllSum.paid,
    rem: berryAllSum.rem + esseAllSum.rem,
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 font-bold text-xs tracking-wider text-zinc-100">
              HQ
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
                  Michele Ciccone
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                    storageMode === 'supabase'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  <Database className="h-2.5 w-2.5" />
                  {storageMode === 'supabase' ? 'Supabase' : 'Locale'}
                </span>
              </div>
              <p className="hq-mono text-[10px] text-zinc-500">
                Berry · Esse · LYTO · PR00F
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="hq-mono rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-zinc-600"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
              <option value="all">Tutti</option>
            </select>

            <button
              type="button"
              onClick={refreshData}
              title="Aggiorna"
              className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-400 hover:text-zinc-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={exportCsv}
              title="Esporta CSV"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>

            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuovo
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Esci"
              className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-400 hover:border-red-500/40 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto hq-scroll px-4 sm:px-6">
          {(
            [
              { key: 'overview', label: 'Overview', icon: TrendingUp },
              {
                key: 'berry',
                label: 'Berry & Esse',
                icon: Clapperboard,
                badge:
                  berryEsseGrand.rem > 0 ? fmtShortEur(berryEsseGrand.rem) : undefined,
              },
              { key: 'lyto', label: 'LYTO 3D', icon: Box },
              { key: 'proof', label: 'PR00F', icon: Play },
              { key: 'ledger', label: 'Movimenti', icon: Receipt },
            ] as {
              key: TabKey;
              label: string;
              icon: typeof TrendingUp;
              badge?: string;
            }[]
          ).map(({ key, label, icon: Icon, badge }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`relative flex shrink-0 items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium transition ${
                  active
                    ? 'text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {badge && (
                  <span className="hq-mono rounded-full bg-red-500/20 border border-red-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
                    {badge}
                  </span>
                )}
                {active && (
                  <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-zinc-100" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {/* Empty DB Prompt */}
        {entries.length === 0 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-[#111114] p-5">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Database vuoto — vuoi importare lo storico 2026?
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Carica in 1 clic tutti i video Berry La Voix + Esse Magazine (ricevute, PayPal, conguaglio 185€ e crediti aperti).
              </p>
            </div>
            <button
              type="button"
              onClick={handleSeed2026}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Importa storico 2026
            </button>
          </div>
        )}

        {/* ==================== OVERVIEW TAB ==================== */}
        {tab === 'overview' && (
          <div className="space-y-5">
            {/* 1. Smart Local QuickBot (0 AI APIs) */}
            <QuickBot
              entries={entries}
              yearFilter={yearFilter}
              onChanged={refreshData}
              onToast={showToast}
            />

            {/* 2. 4 Clean KPI Cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Incassato reale</span>
                  <Wallet className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="hq-mono mt-2 text-xl sm:text-2xl font-bold text-zinc-100">
                  {fmtEur(stats.totalPaid)}
                </div>
                <div className="hq-mono mt-1 text-[11px] text-zinc-500">
                  su {fmtEur(stats.totalDue)} pattuiti
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Spese &amp; Costi</span>
                  <ArrowDownRight className="h-4 w-4 text-amber-400" />
                </div>
                <div className="hq-mono mt-2 text-xl sm:text-2xl font-bold text-zinc-100">
                  {fmtEur(stats.totalCosts)}
                </div>
                <div className="hq-mono mt-1 text-[11px] text-zinc-500">
                  {fmtShortEur(stats.totalExpenses)} dirette · {fmtShortEur(stats.totalMaterialCost)} mat.
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Utile netto cassa</span>
                  <ArrowUpRight className="h-4 w-4 text-emerald-400" />
                </div>
                <div
                  className={`hq-mono mt-2 text-xl sm:text-2xl font-bold ${
                    stats.netProfitCash >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {fmtEur(stats.netProfitCash)}
                </div>
                <div className="hq-mono mt-1 text-[11px] text-zinc-500">
                  A saldo: {fmtEur(stats.netProfitProjected)}
                </div>
              </div>

              <div
                className={`rounded-2xl border p-4 ${
                  stats.totalRemaining > 0
                    ? 'border-red-500/35 bg-red-500/[0.06]'
                    : 'border-zinc-800/80 bg-[#111114]'
                }`}
              >
                <div
                  className={`flex items-center justify-between text-xs ${
                    stats.totalRemaining > 0 ? 'text-red-300' : 'text-zinc-400'
                  }`}
                >
                  <span>Da incassare</span>
                  <AlertCircle
                    className={`h-4 w-4 ${
                      stats.totalRemaining > 0 ? 'text-red-400' : 'text-zinc-500'
                    }`}
                  />
                </div>
                <div
                  className={`hq-mono mt-2 text-xl sm:text-2xl font-bold ${
                    stats.totalRemaining > 0 ? 'text-red-400' : 'text-zinc-300'
                  }`}
                >
                  {stats.totalRemaining > 0 ? `+${fmtEur(stats.totalRemaining)}` : '0,00 €'}
                </div>
                <div
                  className={`hq-mono mt-1 text-[11px] ${
                    stats.totalRemaining > 0 ? 'text-red-300/70' : 'text-zinc-500'
                  }`}
                >
                  {unpaidItems.length} voci aperte
                </div>
              </div>
            </div>

            {/* 3. Main Structured Grid: Left (Chart + Projects Table) | Right (Extra Income/Expenses + Fiscal Bar) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* LEFT 8 COLS */}
              <div className="space-y-4 lg:col-span-8">
                {/* Monthly Bar Chart */}
                <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-100">
                        Andamento mensile ({yearFilter === 'all' ? 'Tutti gli anni' : yearFilter})
                      </h2>
                      <p className="text-[11px] text-zinc-500">
                        Passa su un mese per i dettagli esatti
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm bg-emerald-400" />
                        Incassato
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm bg-red-500" />
                        Aperto
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm bg-amber-400/80" />
                        Spese
                      </span>
                    </div>
                  </div>

                  {/* Tooltip strip */}
                  <div className="mb-3 flex h-7 items-center justify-between rounded-lg border border-zinc-800/70 bg-zinc-950/70 px-3 text-xs">
                    {hoveredMonth !== null ? (
                      <>
                        <span className="font-semibold text-zinc-200">
                          {stats.monthly[hoveredMonth].label}{' '}
                          {yearFilter === 'all' ? '' : yearFilter}
                        </span>
                        <div className="hq-mono flex items-center gap-3 sm:gap-4 text-[11px]">
                          <span className="text-emerald-400">
                            +{fmtEur(stats.monthly[hoveredMonth].paid)}
                          </span>
                          {stats.monthly[hoveredMonth].remaining > 0 && (
                            <span className="text-red-400">
                              Aperto: {fmtEur(stats.monthly[hoveredMonth].remaining)}
                            </span>
                          )}
                          {stats.monthly[hoveredMonth].costs > 0 && (
                            <span className="text-amber-300">
                              −{fmtEur(stats.monthly[hoveredMonth].costs)}
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <span className="text-[11px] text-zinc-500">
                        Picco mensile: {fmtEur(maxMonthlyVal)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-12 items-end gap-1.5 sm:gap-2 h-36 pt-1">
                    {stats.monthly.map((m) => {
                      const paidH = Math.round((m.paid / maxMonthlyVal) * 100);
                      const remH = Math.round((m.remaining / maxMonthlyVal) * 100);
                      const costH = Math.round((m.costs / maxMonthlyVal) * 100);
                      const isHover = hoveredMonth === m.month;

                      return (
                        <button
                          key={m.month}
                          type="button"
                          onMouseEnter={() => setHoveredMonth(m.month)}
                          onMouseLeave={() => setHoveredMonth(null)}
                          onClick={() =>
                            setHoveredMonth((prev) => (prev === m.month ? null : m.month))
                          }
                          className={`group flex h-full flex-col items-center justify-end gap-1 rounded-lg py-1 transition ${
                            isHover ? 'bg-zinc-800/40' : ''
                          }`}
                        >
                          <div className="flex w-full flex-1 items-end justify-center gap-0.5 px-1">
                            <div className="flex h-full w-3.5 sm:w-4 flex-col justify-end overflow-hidden rounded-t bg-zinc-900/80">
                              {remH > 0 && (
                                <div
                                  style={{ height: `${Math.max(4, remH)}%` }}
                                  className="w-full bg-red-500 transition-all"
                                />
                              )}
                              {paidH > 0 && (
                                <div
                                  style={{ height: `${Math.max(4, paidH)}%` }}
                                  className="w-full bg-emerald-400 transition-all"
                                />
                              )}
                            </div>
                            {costH > 0 && (
                              <div
                                style={{ height: `${Math.max(5, costH)}%` }}
                                className="w-1.5 rounded-t bg-amber-400/80"
                              />
                            )}
                          </div>
                          <span className="hq-mono text-[10px] text-zinc-500 group-hover:text-zinc-200">
                            {m.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Clean 5-Project Breakdown Table (includes Extra!) */}
                <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3 sm:px-5">
                    <h2 className="text-sm font-semibold text-zinc-100">
                      Riepilogo per progetto
                    </h2>
                    <span className="text-[11px] text-zinc-500">
                      Clicca una riga per aprire la sezione
                    </span>
                  </div>
                  <div className="overflow-x-auto hq-scroll">
                    <table className="w-full min-w-[540px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-zinc-800/60 bg-zinc-950/60 text-[10px] uppercase tracking-wider text-zinc-500">
                          <th className="px-4 py-2.5 sm:px-5">Progetto</th>
                          <th className="px-3 py-2.5 text-right">Incassato</th>
                          <th className="px-3 py-2.5 text-right">Da incassare</th>
                          <th className="px-3 py-2.5 text-right">Spese / Costi</th>
                          <th className="px-4 py-2.5 text-right sm:px-5">Netto cassa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/50">
                        {(
                          [
                            { key: 'berry', targetTab: 'berry' as TabKey },
                            { key: 'esse', targetTab: 'berry' as TabKey },
                            { key: 'lyto', targetTab: 'lyto' as TabKey },
                            { key: 'proof', targetTab: 'proof' as TabKey },
                            { key: 'other', targetTab: 'ledger' as TabKey },
                          ] as { key: HqProject; targetTab: TabKey }[]
                        ).map(({ key, targetTab }) => {
                          const meta = PROJECT_META[key];
                          const p = stats.byProject[key];
                          const net = p.paid - p.costs;
                          return (
                            <tr
                              key={key}
                              onClick={() => {
                                if (key === 'other') {
                                  setLedgerProject('other');
                                  setTab('ledger');
                                } else {
                                  setTab(targetTab);
                                }
                              }}
                              role="button"
                              className="group transition hover:bg-zinc-900/60"
                            >
                              <td className="px-4 py-2.5 sm:px-5">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: meta.color }}
                                  />
                                  <span className="font-medium text-zinc-100 group-hover:text-white">
                                    {meta.label}
                                  </span>
                                  <ChevronRight className="h-3 w-3 text-zinc-600 opacity-0 transition group-hover:opacity-100" />
                                </div>
                              </td>
                              <td className="hq-mono px-3 py-2.5 text-right text-zinc-200">
                                {fmtEur(p.paid)}
                              </td>
                              <td
                                className={`hq-mono px-3 py-2.5 text-right font-semibold ${
                                  p.remaining > 0 ? 'text-red-400' : 'text-zinc-600'
                                }`}
                              >
                                {p.remaining > 0 ? `+${fmtEur(p.remaining)}` : '—'}
                              </td>
                              <td
                                className={`hq-mono px-3 py-2.5 text-right ${
                                  p.costs > 0 ? 'text-amber-300' : 'text-zinc-600'
                                }`}
                              >
                                {p.costs > 0 ? `−${fmtEur(p.costs)}` : '—'}
                              </td>
                              <td
                                className={`hq-mono px-4 py-2.5 text-right font-semibold sm:px-5 ${
                                  net > 0
                                    ? 'text-emerald-400'
                                    : net < 0
                                    ? 'text-amber-400'
                                    : 'text-zinc-500'
                                }`}
                              >
                                {fmtEur(net)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* RIGHT 4 COLS */}
              <div className="space-y-4 lg:col-span-4">
                {/* Entrate & Spese Extra Panel */}
                <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold text-zinc-100">
                          Entrate &amp; Spese Extra
                        </h2>
                        <p className="text-[11px] text-zinc-500">
                          Gestione rapida movimenti extra e uscite
                        </p>
                      </div>
                    </div>

                    {/* Direct Quick Action Buttons */}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openCreateModal('other', 'income')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Entrata Extra
                      </button>
                      <button
                        type="button"
                        onClick={() => openCreateModal('other', 'expense')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20"
                      >
                        <Minus className="h-3.5 w-3.5" />
                        Spesa Extra
                      </button>
                    </div>

                    {/* Extra mini totals */}
                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-zinc-800/70 bg-zinc-950/70 p-2.5">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                          Extra incassate
                        </div>
                        <div className="hq-mono mt-0.5 text-sm font-bold text-emerald-400">
                          +{fmtEur(stats.byProject.other.paid)}
                        </div>
                      </div>
                      <div className="border-l border-zinc-800/80 pl-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                          Spese Extra
                        </div>
                        <div className="hq-mono mt-0.5 text-sm font-bold text-amber-300">
                          −{fmtEur(stats.byProject.other.costs)}
                        </div>
                      </div>
                    </div>

                    {/* Toggle Extra vs All Expenses */}
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                        <button
                          type="button"
                          onClick={() => setExtraCardView('extra')}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                            extraCardView === 'extra'
                              ? 'bg-zinc-800 text-zinc-100'
                              : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          Solo Extra ({extraEntries.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setExtraCardView('expenses')}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                            extraCardView === 'expenses'
                              ? 'bg-zinc-800 text-zinc-100'
                              : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          Tutte le spese ({allExpenses.length})
                        </button>
                      </div>
                    </div>

                    {/* Compact List */}
                    <div className="mt-2.5 divide-y divide-zinc-800/60 max-h-48 overflow-y-auto hq-scroll">
                      {(extraCardView === 'extra' ? extraEntries : allExpenses)
                        .slice(0, 6)
                        .map((item) => {
                          const isExp = item.entry_type === 'expense';
                          return (
                            <div
                              key={item.id}
                              onClick={() => openEditModal(item)}
                              role="button"
                              className="flex items-center justify-between gap-2 py-2 text-xs hover:bg-zinc-900/50 rounded-md px-1 transition"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium text-zinc-200">
                                  {item.title}
                                </div>
                                <div className="hq-mono text-[10px] text-zinc-500">
                                  {item.entry_date} · {PROJECT_META[item.project].short}
                                </div>
                              </div>
                              <span
                                className={`hq-mono shrink-0 font-semibold ${
                                  isExp ? 'text-amber-300' : 'text-emerald-400'
                                }`}
                              >
                                {isExp ? '−' : '+'}
                                {fmtEur(item.amount_due)}
                              </span>
                            </div>
                          );
                        })}

                      {(extraCardView === 'extra' ? extraEntries : allExpenses).length ===
                        0 && (
                        <div className="py-6 text-center text-[11px] text-zinc-500">
                          {extraCardView === 'extra'
                            ? 'Nessuna entrata o spesa extra registrata.'
                            : 'Nessuna spesa registrata nel periodo.'}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Compact Monitoraggio Fiscale 5.000€ */}
                <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-100">
                        Soglia Fiscale P.O.
                      </h2>
                      <p className="text-[11px] text-zinc-500">
                        Franchigia INPS (5.000 €) · No-tax {fmtShortEur(NO_TAX_AREA)}
                      </p>
                    </div>
                    <span className="hq-mono rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-300">
                      {fiscalPct.toFixed(1)}%
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="hq-mono text-base font-bold text-zinc-100">
                        {fmtEur(stats.fiscalReportedTotal)}
                      </span>
                      <span className="hq-mono text-[11px] text-emerald-400">
                        Restano {fmtEur(Math.max(0, PO_LIMIT_INPS - stats.fiscalReportedTotal))}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full border border-zinc-800 bg-zinc-900">
                      <div
                        style={{ width: `${fiscalPct}%` }}
                        className={`h-full rounded-full transition-all ${
                          fiscalPct >= 85
                            ? 'bg-red-500'
                            : fiscalPct >= 60
                            ? 'bg-amber-400'
                            : 'bg-zinc-200'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Bottom Action & Recent Activity Grid */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Da Saldare Ora */}
              <div
                className={`rounded-2xl border bg-[#111114] overflow-hidden ${
                  unpaidItems.length > 0 ? 'border-red-500/25' : 'border-zinc-800/80'
                }`}
              >
                <div
                  className={`flex items-center justify-between border-b px-4 py-3 sm:px-5 ${
                    unpaidItems.length > 0
                      ? 'border-red-500/20 bg-red-500/[0.06]'
                      : 'border-zinc-800/80'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        unpaidItems.length > 0
                          ? 'bg-red-500 animate-pulse'
                          : 'bg-emerald-500'
                      }`}
                    />
                    <h2
                      className={`text-sm font-semibold ${
                        unpaidItems.length > 0 ? 'text-red-200' : 'text-zinc-200'
                      }`}
                    >
                      Da saldare ora ({unpaidItems.length})
                    </h2>
                  </div>
                  <span
                    className={`hq-mono text-sm font-bold ${
                      unpaidItems.length > 0 ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {unpaidItems.length > 0 ? `+${fmtEur(stats.totalRemaining)}` : 'Tutto saldato'}
                  </span>
                </div>

                {unpaidItems.length > 0 ? (
                  <div className="divide-y divide-zinc-800/60 max-h-80 overflow-y-auto hq-scroll">
                    {unpaidItems.map((item) => {
                      const rem = getRemaining(item);
                      const meta = PROJECT_META[item.project];
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2.5 px-4 py-2.5 hover:bg-zinc-900/50 sm:px-5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: meta.color }}
                              />
                              <span className="truncate text-xs font-medium text-zinc-100">
                                {item.title}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                              {meta.short} · {item.period_label || item.entry_date}
                              {item.status === 'partial'
                                ? ` · Pagati ${fmtShortEur(item.amount_paid)}`
                                : ''}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="hq-mono text-xs font-bold text-red-400">
                              +{fmtEur(rem)}
                            </span>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleQuickMarkPaid(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
                            >
                              <Check className="h-3 w-3" />
                              Salda
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="rounded-lg border border-zinc-800 p-1 text-zinc-400 hover:text-zinc-100"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="px-5 py-8 text-center text-xs text-zinc-500">
                    Nessun credito aperto in sospeso.
                  </div>
                )}
              </div>

              {/* Ultimi Movimenti (All Projects + Extra) */}
              <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] overflow-hidden">
                <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3 sm:px-5">
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Ultimi movimenti
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerProject('all');
                      setTab('ledger');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-100"
                  >
                    Vedi tutti
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>

                <div className="divide-y divide-zinc-800/60 max-h-80 overflow-y-auto hq-scroll">
                  {recentEntries.map((item) => {
                    const meta = PROJECT_META[item.project];
                    const isExp = item.entry_type === 'expense';
                    const rem = getRemaining(item);
                    return (
                      <div
                        key={item.id}
                        onClick={() => openEditModal(item)}
                        role="button"
                        className="flex items-center justify-between gap-2.5 px-4 py-2.5 hover:bg-zinc-900/50 transition sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: meta.color }}
                            />
                            <span className="truncate text-xs font-medium text-zinc-100">
                              {item.title}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                            <span className="hq-mono">{item.entry_date}</span> · {meta.short} ·{' '}
                            {getChannelLabel(item.channel)}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <div
                            className={`hq-mono text-xs font-semibold ${
                              isExp
                                ? 'text-amber-300'
                                : rem > 0
                                ? 'text-red-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {isExp ? '−' : '+'}
                            {fmtEur(item.amount_due)}
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            {isExp
                              ? 'Spesa'
                              : rem > 0
                              ? `Aperto ${fmtShortEur(rem)}`
                              : 'Incassato'}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {recentEntries.length === 0 && (
                    <div className="px-5 py-8 text-center text-xs text-zinc-500">
                      Nessun movimento registrato. Usa l’Assistente Rapido sopra per iniziare.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== BERRY & ESSE TAB ==================== */}
        {tab === 'berry' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'Vista completa (Cronologica)'],
                    ['berry', 'Solo Berry'],
                    ['esse', 'Solo Esse Magazine'],
                    ['due', 'Solo da saldare'],
                  ] as [typeof berryFilter, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setBerryFilter(k)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      berryFilter === k
                        ? 'border-zinc-500 bg-zinc-100 text-zinc-950'
                        : 'border-zinc-800 bg-[#111114] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openCreateModal('berry', 'income')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-800"
                >
                  <Plus className="h-3.5 w-3.5 text-[#ff3d00]" />
                  Video Berry
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal('esse', 'income')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-800"
                >
                  <Plus className="h-3.5 w-3.5 text-amber-400" />
                  Video Esse
                </button>
              </div>
            </div>

            {/* Linear Chronological Table */}
            <div className="overflow-x-auto hq-scroll rounded-2xl border border-zinc-800/90 bg-[#111114]">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] uppercase tracking-wider text-zinc-500">
                    <th className="px-4 py-3">Periodo</th>
                    <th className="px-4 py-3">Video</th>
                    <th className="px-3 py-3 text-center">N°</th>
                    <th className="px-4 py-3">Modalità / Rif.</th>
                    <th className="px-3 py-3 text-right">Dovuto</th>
                    <th className="px-3 py-3 text-right">Pagato</th>
                    <th className="px-3 py-3 text-right">Da saldare</th>
                    <th className="px-4 py-3 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {/* BERRY SECTION */}
                  {berryFilter !== 'esse' && (
                    <>
                      {(berryFilter === 'due'
                        ? berryIncome.filter((e) => getRemaining(e) > 0)
                        : berryConsuntivati
                      ).map((e) => {
                        const rem = getRemaining(e);
                        const isUnpaidFull = e.status === 'unpaid';
                        return (
                          <tr
                            key={e.id}
                            className={`transition hover:bg-zinc-900/60 ${
                              isUnpaidFull
                                ? 'bg-red-500/[0.06]'
                                : e.status === 'trial'
                                ? 'text-zinc-500'
                                : ''
                            }`}
                          >
                            <td className="px-4 py-2.5 text-zinc-400 whitespace-nowrap">
                              {e.period_label || e.entry_date}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-zinc-100">{e.title}</div>
                              {e.notes && (
                                <div className="text-[11px] text-zinc-500 truncate max-w-[260px]">
                                  {e.notes}
                                </div>
                              )}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-center text-zinc-400">
                              {e.quantity}
                            </td>
                            <td className="px-4 py-2.5 text-zinc-300">
                              {e.receipt_ref || getChannelLabel(e.channel)}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-right text-zinc-200">
                              {fmtEur(e.amount_due)}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-right text-zinc-400">
                              {fmtEur(e.amount_paid)}
                            </td>
                            <td
                              className={`hq-mono px-3 py-2.5 text-right font-bold ${
                                rem > 0 ? 'text-red-400 bg-red-500/10' : 'text-emerald-400/80'
                              }`}
                            >
                              {rem > 0 ? `+${fmtEur(rem)}` : '0,00 €'}
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {rem > 0 && (
                                  <button
                                    type="button"
                                    disabled={busyId === e.id}
                                    onClick={() => handleQuickMarkPaid(e)}
                                    className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                                  >
                                    Salda
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditModal(e)}
                                  className="rounded-md border border-zinc-800 p-1 text-zinc-400 hover:text-zinc-100"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                      {/* Subtotale Consuntivati */}
                      {berryFilter !== 'due' && (
                        <tr className="bg-zinc-900/70 font-semibold text-zinc-200">
                          <td colSpan={2} className="px-4 py-2.5">
                            SUBTOTALE GIÀ CONSUNTIVATI (Conguaglio ritenute 20%)
                          </td>
                          <td className="hq-mono px-3 py-2.5 text-center">{berryConsSum.qty}</td>
                          <td className="px-4 py-2.5 text-zinc-400">Ricevute + PayPal</td>
                          <td className="hq-mono px-3 py-2.5 text-right">
                            {fmtEur(berryConsSum.due)}
                          </td>
                          <td className="hq-mono px-3 py-2.5 text-right">
                            {fmtEur(berryConsSum.paid)}
                          </td>
                          <td
                            className={`hq-mono px-3 py-2.5 text-right font-bold ${
                              berryConsSum.rem > 0
                                ? 'bg-red-500/20 text-red-300'
                                : 'text-emerald-400'
                            }`}
                          >
                            {berryConsSum.rem > 0 ? `+${fmtEur(berryConsSum.rem)}` : '0,00 €'}
                          </td>
                          <td />
                        </tr>
                      )}

                      {/* Nuovi Video Berry da saldare */}
                      {berryFilter !== 'due' &&
                        berryNuovi.map((e) => {
                          const rem = getRemaining(e);
                          return (
                            <tr
                              key={e.id}
                              className="bg-red-500/[0.07] hover:bg-red-500/[0.11] transition"
                            >
                              <td className="px-4 py-2.5 font-medium text-red-200 whitespace-nowrap">
                                {e.period_label || e.entry_date}
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="font-semibold text-red-100">{e.title}</div>
                                {e.notes && (
                                  <div className="text-[11px] text-red-300/70 truncate max-w-[260px]">
                                    {e.notes}
                                  </div>
                                )}
                              </td>
                              <td className="hq-mono px-3 py-2.5 text-center text-red-200">
                                {e.quantity}
                              </td>
                              <td className="px-4 py-2.5 text-red-200/90">
                                DA SALDARE · {e.receipt_ref || getChannelLabel(e.channel)}
                              </td>
                              <td className="hq-mono px-3 py-2.5 text-right text-red-100">
                                {fmtEur(e.amount_due)}
                              </td>
                              <td className="hq-mono px-3 py-2.5 text-right text-red-300/60">
                                {fmtEur(e.amount_paid)}
                              </td>
                              <td className="hq-mono px-3 py-2.5 text-right font-bold bg-red-500/15 text-red-300">
                                +{fmtEur(rem)}
                              </td>
                              <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busyId === e.id}
                                    onClick={() => handleQuickMarkPaid(e)}
                                    className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                                  >
                                    Salda
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(e)}
                                    className="rounded-md border border-red-500/30 p-1 text-red-200 hover:text-white"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                      {berryFilter !== 'due' && (
                        <>
                          <tr className="bg-zinc-900/70 font-semibold text-zinc-200">
                            <td colSpan={2} className="px-4 py-2.5">
                              SUBTOTALE NUOVI VIDEO BERRY
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-center">{berryNuoviSum.qty}</td>
                            <td className="px-4 py-2.5 text-zinc-400">Solo canali Berry</td>
                            <td className="hq-mono px-3 py-2.5 text-right">
                              {fmtEur(berryNuoviSum.due)}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-right">
                              {fmtEur(berryNuoviSum.paid)}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-right font-bold bg-red-500/20 text-red-300">
                              +{fmtEur(berryNuoviSum.rem)}
                            </td>
                            <td />
                          </tr>
                          <tr className="bg-zinc-800/70 font-bold text-white">
                            <td colSpan={2} className="px-4 py-3">
                              TOTALE CANALI BERRY LA VOIX
                            </td>
                            <td className="hq-mono px-3 py-3 text-center">{berryAllSum.qty}</td>
                            <td className="px-4 py-3 text-zinc-300">
                              Consuntivati + Nuovi video
                            </td>
                            <td className="hq-mono px-3 py-3 text-right">
                              {fmtEur(berryAllSum.due)}
                            </td>
                            <td className="hq-mono px-3 py-3 text-right">
                              {fmtEur(berryAllSum.paid)}
                            </td>
                            <td className="hq-mono px-3 py-3 text-right font-bold bg-red-600/80 text-white">
                              {berryAllSum.rem > 0 ? `+${fmtEur(berryAllSum.rem)}` : '0,00 €'}
                            </td>
                            <td />
                          </tr>
                        </>
                      )}
                    </>
                  )}

                  {/* ESSE MAGAZINE SEPARATE SECTION */}
                  {berryFilter !== 'berry' && (
                    <>
                      <tr className="bg-amber-500/10 border-t-2 border-zinc-700">
                        <td
                          colSpan={8}
                          className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-amber-300"
                        >
                          Collaborazione Esse Magazine (sezione separata dai canali Berry)
                        </td>
                      </tr>
                      {(berryFilter === 'due'
                        ? esseIncome.filter((e) => getRemaining(e) > 0)
                        : esseIncome
                      ).map((e) => {
                        const rem = getRemaining(e);
                        return (
                          <tr
                            key={e.id}
                            className={`transition ${
                              rem > 0
                                ? 'bg-red-500/[0.07] hover:bg-red-500/[0.11]'
                                : 'hover:bg-zinc-900/60'
                            }`}
                          >
                            <td className="px-4 py-2.5 text-amber-200/90 whitespace-nowrap">
                              {e.period_label || 'Esse Magazine'}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-zinc-100">{e.title}</div>
                              {e.notes && (
                                <div className="text-[11px] text-zinc-400 truncate max-w-[260px]">
                                  {e.notes}
                                </div>
                              )}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-center text-zinc-300">
                              {e.quantity}
                            </td>
                            <td className="px-4 py-2.5 text-zinc-300">
                              {rem > 0 ? 'DA SALDARE · ' : ''}
                              {e.receipt_ref || getChannelLabel(e.channel)}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-right text-zinc-100">
                              {fmtEur(e.amount_due)}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-right text-zinc-400">
                              {fmtEur(e.amount_paid)}
                            </td>
                            <td
                              className={`hq-mono px-3 py-2.5 text-right font-bold ${
                                rem > 0 ? 'bg-red-500/15 text-red-300' : 'text-emerald-400'
                              }`}
                            >
                              {rem > 0 ? `+${fmtEur(rem)}` : '0,00 €'}
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {rem > 0 && (
                                  <button
                                    type="button"
                                    disabled={busyId === e.id}
                                    onClick={() => handleQuickMarkPaid(e)}
                                    className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                                  >
                                    Salda
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditModal(e)}
                                  className="rounded-md border border-zinc-800 p-1 text-zinc-400 hover:text-zinc-100"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-zinc-900/80 font-semibold text-zinc-100">
                        <td colSpan={2} className="px-4 py-2.5">
                          SUBTOTALE ESSE MAGAZINE
                        </td>
                        <td className="hq-mono px-3 py-2.5 text-center">{esseAllSum.qty}</td>
                        <td className="px-4 py-2.5 text-zinc-400">Progetto esterno</td>
                        <td className="hq-mono px-3 py-2.5 text-right">
                          {fmtEur(esseAllSum.due)}
                        </td>
                        <td className="hq-mono px-3 py-2.5 text-right">
                          {fmtEur(esseAllSum.paid)}
                        </td>
                        <td
                          className={`hq-mono px-3 py-2.5 text-right font-bold ${
                            esseAllSum.rem > 0
                              ? 'bg-red-500/20 text-red-300'
                              : 'text-emerald-400'
                          }`}
                        >
                          {esseAllSum.rem > 0 ? `+${fmtEur(esseAllSum.rem)}` : '0,00 €'}
                        </td>
                        <td />
                      </tr>
                    </>
                  )}

                  {/* GRAND TOTAL BERRY + ESSE */}
                  {berryFilter === 'all' && (
                    <tr className="bg-zinc-950 font-bold text-white border-t-2 border-zinc-700">
                      <td colSpan={2} className="px-4 py-3.5 text-sm">
                        TOTALE COMPLESSIVO (Berry + Esse)
                      </td>
                      <td className="hq-mono px-3 py-3.5 text-center">
                        {berryEsseGrand.qty}
                      </td>
                      <td className="px-4 py-3.5 text-zinc-400">
                        Berry ({fmtShortEur(berryAllSum.rem)}) + Esse ({fmtShortEur(esseAllSum.rem)})
                      </td>
                      <td className="hq-mono px-3 py-3.5 text-right">
                        {fmtEur(berryEsseGrand.due)}
                      </td>
                      <td className="hq-mono px-3 py-3.5 text-right">
                        {fmtEur(berryEsseGrand.paid)}
                      </td>
                      <td className="hq-mono px-3 py-3.5 text-right text-sm font-extrabold bg-red-600 text-white">
                        {berryEsseGrand.rem > 0
                          ? `+${fmtEur(berryEsseGrand.rem)}`
                          : '0,00 €'}
                      </td>
                      <td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== LYTO 3D TAB ==================== */}
        {tab === 'lyto' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-purple-500" />
                  LYTO — Brand Lampade 3D &amp; Stampe Custom
                </h2>
                <p className="text-xs text-zinc-500">
                  Vendite Vinted, vendite private, Shopify e controllo margine netto sui materiali
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openCreateModal('lyto', 'income')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-purple-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Vendita LYTO
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal('lyto', 'expense')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  <Plus className="h-3.5 w-3.5 text-amber-400" />
                  Spesa Materiali
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
                <div className="text-xs text-zinc-400">Ricavi LYTO</div>
                <div className="hq-mono mt-2 text-2xl font-bold text-zinc-100">
                  {fmtEur(lytoStats.revenue)}
                </div>
                <div className="hq-mono mt-1 text-[11px] text-zinc-500">
                  Incassato: {fmtEur(lytoStats.paid)}
                </div>
              </div>
              <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
                <div className="text-xs text-zinc-400">Costi (PLA, LED, spese)</div>
                <div className="hq-mono mt-2 text-2xl font-bold text-amber-300">
                  {fmtEur(lytoStats.totalCosts)}
                </div>
                <div className="hq-mono mt-1 text-[11px] text-zinc-500">
                  Materiali + spese fisse
                </div>
              </div>
              <div className="rounded-2xl border border-purple-500/30 bg-purple-500/[0.06] p-4">
                <div className="text-xs text-purple-300">Margine netto</div>
                <div className="hq-mono mt-2 text-2xl font-bold text-purple-200">
                  {fmtEur(lytoStats.netMargin)}
                </div>
                <div className="hq-mono mt-1 text-[11px] text-purple-300/70">
                  Marginalità media: {lytoStats.marginPct}%
                </div>
              </div>
              <div className="rounded-2xl border border-zinc-800/80 bg-[#111114] p-4">
                <div className="text-xs text-zinc-400">Pezzi venduti</div>
                <div className="hq-mono mt-2 text-2xl font-bold text-zinc-100">
                  {lytoStats.pieces}
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] text-zinc-400">
                  {Object.keys(lytoStats.byChannel).length === 0 ? (
                    <span>Vinted · Privato · Shopify</span>
                  ) : (
                    Object.entries(lytoStats.byChannel).map(([ch, info]) => (
                      <span
                        key={ch}
                        className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-300"
                      >
                        {getChannelLabel(ch)}: {info.count}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto hq-scroll rounded-2xl border border-zinc-800/90 bg-[#111114]">
              {lytoEntries.length === 0 ? (
                <div className="p-10 text-center">
                  <Box className="mx-auto h-8 w-8 text-purple-400/60" />
                  <p className="mt-3 text-sm font-medium text-zinc-200">
                    Nessun movimento LYTO ancora registrato
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Aggiungi le tue vendite su Vinted o in privato (o dimmele in chat e le inserisco io!).
                  </p>
                  <button
                    type="button"
                    onClick={() => openCreateModal('lyto', 'income')}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Registra prima vendita LYTO
                  </button>
                </div>
              ) : (
                <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] uppercase tracking-wider text-zinc-500">
                      <th className="px-4 py-3">Data</th>
                      <th className="px-4 py-3">Modello / Spesa</th>
                      <th className="px-3 py-3">Canale</th>
                      <th className="px-3 py-3 text-center">Q.tà</th>
                      <th className="px-3 py-3 text-right">Importo</th>
                      <th className="px-3 py-3 text-right">Costi mat.</th>
                      <th className="px-3 py-3 text-right">Margine</th>
                      <th className="px-4 py-3 text-right">Azioni</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {lytoEntries
                      .slice()
                      .reverse()
                      .map((e) => {
                        const isExp = e.entry_type === 'expense';
                        const margin = isExp ? -e.amount_due : e.amount_due - e.material_cost;
                        const rem = getRemaining(e);
                        return (
                          <tr
                            key={e.id}
                            className={`hover:bg-zinc-900/50 ${
                              rem > 0 ? 'bg-red-500/[0.06]' : ''
                            }`}
                          >
                            <td className="hq-mono px-4 py-2.5 text-zinc-400">
                              {e.entry_date}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-zinc-100">{e.title}</div>
                              {e.notes && (
                                <div className="text-[11px] text-zinc-500">{e.notes}</div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-zinc-300">
                              {getChannelLabel(e.channel)}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-center text-zinc-400">
                              {e.quantity}
                            </td>
                            <td
                              className={`hq-mono px-3 py-2.5 text-right font-medium ${
                                isExp ? 'text-amber-300' : 'text-zinc-100'
                              }`}
                            >
                              {isExp ? `-${fmtEur(e.amount_due)}` : fmtEur(e.amount_due)}
                            </td>
                            <td className="hq-mono px-3 py-2.5 text-right text-zinc-500">
                              {isExp ? '—' : fmtEur(e.material_cost)}
                            </td>
                            <td
                              className={`hq-mono px-3 py-2.5 text-right font-bold ${
                                margin >= 0 ? 'text-purple-300' : 'text-amber-400'
                              }`}
                            >
                              {margin >= 0 ? `+${fmtEur(margin)}` : fmtEur(margin)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {rem > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickMarkPaid(e)}
                                    className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300"
                                  >
                                    Salda
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditModal(e)}
                                  className="rounded-md border border-zinc-800 p-1 text-zinc-400 hover:text-zinc-100"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* ==================== PR00F YOUTUBE TAB ==================== */}
        {tab === 'proof' && (
          <ProofTab
            proof={proof}
            videos={proofVideos}
            schedule={proofSchedule}
            entries={proofEntries}
            onRefresh={refreshData}
            onToast={showToast}
            onOpenCreateEntry={(type) => openCreateModal('proof', type)}
            onOpenEditEntry={openEditModal}
          />
        )}

        {/* ==================== FULL LEDGER TAB ==================== */}
        {tab === 'ledger' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca titolo, ricevuta, canale, note..."
                  className="w-full rounded-xl border border-zinc-800 bg-[#111114] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-600"
                />
              </div>

              <select
                value={ledgerProject}
                onChange={(e) => setLedgerProject(e.target.value as HqProject | 'all')}
                className="rounded-xl border border-zinc-800 bg-[#111114] px-3 py-2 text-xs text-zinc-200 outline-none"
              >
                <option value="all">Tutti i progetti</option>
                {(Object.keys(PROJECT_META) as HqProject[]).map((k) => (
                  <option key={k} value={k}>
                    {PROJECT_META[k].label}
                  </option>
                ))}
              </select>

              <select
                value={ledgerType}
                onChange={(e) => setLedgerType(e.target.value as HqEntryType | 'all')}
                className="rounded-xl border border-zinc-800 bg-[#111114] px-3 py-2 text-xs text-zinc-200 outline-none"
              >
                <option value="all">Entrate &amp; Spese</option>
                <option value="income">Solo Entrate</option>
                <option value="expense">Solo Spese</option>
              </select>

              <select
                value={ledgerStatus}
                onChange={(e) =>
                  setLedgerStatus(e.target.value as 'all' | 'due' | 'paid')
                }
                className="rounded-xl border border-zinc-800 bg-[#111114] px-3 py-2 text-xs text-zinc-200 outline-none"
              >
                <option value="all">Tutti gli stati</option>
                <option value="due">Solo da saldare</option>
                <option value="paid">Solo saldati</option>
              </select>
            </div>

            <div className="overflow-x-auto hq-scroll rounded-2xl border border-zinc-800/90 bg-[#111114]">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] uppercase tracking-wider text-zinc-500">
                    <th className="px-4 py-3">Data</th>
                    <th className="px-3 py-3">Progetto</th>
                    <th className="px-4 py-3">Descrizione</th>
                    <th className="px-3 py-3">Canale</th>
                    <th className="px-3 py-3 text-right">Dovuto</th>
                    <th className="px-3 py-3 text-right">Pagato</th>
                    <th className="px-3 py-3 text-right">Residuo</th>
                    <th className="px-4 py-3 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {filteredLedger.map((e) => {
                    const meta = PROJECT_META[e.project];
                    const rem = getRemaining(e);
                    const isExp = e.entry_type === 'expense';
                    return (
                      <tr
                        key={e.id}
                        className={`hover:bg-zinc-900/50 ${
                          rem > 0 ? 'bg-red-500/[0.05]' : ''
                        }`}
                      >
                        <td className="hq-mono px-4 py-2.5 text-zinc-400 whitespace-nowrap">
                          {e.entry_date}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: meta.bg,
                              borderColor: meta.border,
                              color: '#f4f4f5',
                            }}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: meta.color }}
                            />
                            {meta.short}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-zinc-100">
                            {isExp ? '− ' : ''}
                            {e.title}
                          </div>
                          {e.receipt_ref && (
                            <div className="text-[11px] text-zinc-500">
                              {e.receipt_ref}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-zinc-400">
                          {getChannelLabel(e.channel)}
                        </td>
                        <td
                          className={`hq-mono px-3 py-2.5 text-right ${
                            isExp ? 'text-amber-300' : 'text-zinc-200'
                          }`}
                        >
                          {isExp ? `-${fmtEur(e.amount_due)}` : fmtEur(e.amount_due)}
                        </td>
                        <td className="hq-mono px-3 py-2.5 text-right text-zinc-400">
                          {isExp ? '—' : fmtEur(e.amount_paid)}
                        </td>
                        <td
                          className={`hq-mono px-3 py-2.5 text-right font-bold ${
                            rem > 0 ? 'text-red-400' : 'text-zinc-600'
                          }`}
                        >
                          {rem > 0 ? `+${fmtEur(rem)}` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {rem > 0 && (
                              <button
                                type="button"
                                onClick={() => handleQuickMarkPaid(e)}
                                className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300"
                              >
                                Salda
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(e)}
                              className="rounded-md border border-zinc-800 p-1 text-zinc-400 hover:text-zinc-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredLedger.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-8 text-center text-zinc-500"
                      >
                        Nessun movimento trovato con questi filtri.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Modal Add / Edit */}
      <EntryModal
        open={modalOpen}
        entry={editingEntry}
        defaultProject={modalProject}
        defaultType={modalType}
        onClose={() => setModalOpen(false)}
        onSaved={async () => {
          await refreshData();
          showToast(editingEntry ? 'Movimento aggiornato' : 'Movimento salvato');
        }}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-zinc-700 bg-zinc-900/95 px-4 py-2.5 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
