'use client';

import { useEffect, useState } from 'react';
import { X, Trash2, CheckCircle2 } from 'lucide-react';
import {
  CHANNELS,
  HqEntry,
  HqEntryStatus,
  HqEntryType,
  HqProject,
  PROJECT_META,
} from '@/lib/hq/types';

interface EntryModalProps {
  open: boolean;
  entry: HqEntry | null;
  defaultProject: HqProject;
  defaultType: HqEntryType;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export default function EntryModal({
  open,
  entry,
  defaultProject,
  defaultType,
  onClose,
  onSaved,
}: EntryModalProps) {
  const [project, setProject] = useState<HqProject>(defaultProject);
  const [entryType, setEntryType] = useState<HqEntryType>(defaultType);
  const [title, setTitle] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');
  const [entryDate, setEntryDate] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [amountDue, setAmountDue] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [materialCost, setMaterialCost] = useState('0');
  const [status, setStatus] = useState<HqEntryStatus>('paid');
  const [channel, setChannel] = useState('bonifico');
  const [receiptRef, setReceiptRef] = useState('');
  const [fiscalReported, setFiscalReported] = useState(false);
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);

    if (entry) {
      setProject(entry.project);
      setEntryType(entry.entry_type);
      setTitle(entry.title);
      setPeriodLabel(entry.period_label || '');
      setEntryDate(entry.entry_date || new Date().toISOString().slice(0, 10));
      setQuantity(String(entry.quantity || 1));
      setUnitPrice(String(entry.unit_price ?? 0));
      setAmountDue(String(entry.amount_due ?? 0));
      setAmountPaid(String(entry.amount_paid ?? 0));
      setMaterialCost(String(entry.material_cost ?? 0));
      setStatus(entry.status);
      setChannel(entry.channel || 'bonifico');
      setReceiptRef(entry.receipt_ref || '');
      setFiscalReported(Boolean(entry.fiscal_reported));
      setNotes(entry.notes || '');
    } else {
      const today = new Date().toISOString().slice(0, 10);
      setProject(defaultProject);
      setEntryType(defaultType);
      setTitle('');
      setPeriodLabel('');
      setEntryDate(today);
      setQuantity('1');
      const suggestedUnit =
        defaultType === 'expense'
          ? ''
          : defaultProject === 'berry'
          ? '150'
          : defaultProject === 'esse'
          ? '200'
          : defaultProject === 'lyto'
          ? '30'
          : '';
      setUnitPrice(suggestedUnit);
      setAmountDue(suggestedUnit);
      setAmountPaid(
        defaultType === 'expense' || defaultProject === 'lyto' || defaultProject === 'other'
          ? suggestedUnit
          : '0'
      );
      setMaterialCost(defaultProject === 'lyto' && defaultType === 'income' ? '6' : '0');
      setStatus(
        defaultType === 'expense' || defaultProject === 'lyto' || defaultProject === 'other'
          ? 'paid'
          : 'unpaid'
      );
      setChannel(
        defaultType === 'expense'
          ? 'carta'
          : defaultProject === 'lyto'
          ? 'privato'
          : defaultProject === 'proof'
          ? 'adsense'
          : 'bonifico'
      );
      setReceiptRef('');
      setFiscalReported(false);
      setNotes('');
    }
  }, [open, entry, defaultProject, defaultType]);

  if (!open) return null;

  function syncTotalFromQtyUnit(nextQty: string, nextUnit: string) {
    const q = parseFloat(nextQty) || 0;
    const u = parseFloat(nextUnit) || 0;
    if (q > 0 && u >= 0) {
      const total = Math.round(q * u * 100) / 100;
      setAmountDue(String(total));
      if (status === 'paid' || entryType === 'expense') {
        setAmountPaid(String(total));
      }
    }
  }

  function applyQuickStatus(nextStatus: HqEntryStatus) {
    setStatus(nextStatus);
    const due = parseFloat(amountDue) || 0;
    if (nextStatus === 'paid') {
      setAmountPaid(String(due));
    } else if (nextStatus === 'unpaid' || nextStatus === 'trial') {
      setAmountPaid('0');
    }
  }

  const dueNum = parseFloat(amountDue) || 0;
  const paidNum = parseFloat(amountPaid) || 0;
  const matNum = parseFloat(materialCost) || 0;
  const lytoMargin = dueNum - matNum;
  const lytoMarginPct = dueNum > 0 ? Math.round((lytoMargin / dueNum) * 100) : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Inserisci un titolo.');
      return;
    }

    setSaving(true);
    setError('');

    const payload = {
      project,
      entry_type: entryType,
      title: title.trim(),
      period_label: periodLabel.trim(),
      entry_date: entryDate || new Date().toISOString().slice(0, 10),
      quantity: Math.max(1, parseInt(quantity, 10) || 1),
      unit_price: parseFloat(unitPrice) || 0,
      amount_due: parseFloat(amountDue) || 0,
      amount_paid:
        entryType === 'expense'
          ? parseFloat(amountDue) || 0
          : parseFloat(amountPaid) || 0,
      material_cost:
        entryType === 'income' ? parseFloat(materialCost) || 0 : 0,
      status: entryType === 'expense' ? 'paid' : status,
      channel,
      receipt_ref: receiptRef.trim(),
      fiscal_reported: entryType === 'income' ? fiscalReported : false,
      notes: notes.trim(),
    };

    try {
      const url = entry ? `/api/hq/entries/${entry.id}` : '/api/hq/entries';
      const method = entry ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Errore salvataggio.');
        setSaving(false);
        return;
      }
      await onSaved();
      onClose();
    } catch {
      setError('Errore di rete.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!entry) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/hq/entries/${entry.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error || 'Errore eliminazione.');
        setSaving(false);
        return;
      }
      await onSaved();
      onClose();
    } catch {
      setError('Errore di rete.');
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto hq-scroll rounded-t-2xl sm:rounded-2xl border border-zinc-800 bg-[#111114] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800/80 bg-[#111114]/95 px-5 py-4 backdrop-blur">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              {entry ? 'Modifica movimento' : 'Nuovo movimento'}
            </h2>
            <p className="text-xs text-zinc-500">
              Sincronizzato in tempo reale su tutti i dispositivi
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Type Switch */}
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
            <button
              type="button"
              onClick={() => setEntryType('income')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                entryType === 'income'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              + Entrata / Incasso
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryType('expense');
                setStatus('paid');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                entryType === 'expense'
                  ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              - Spesa / Costo
            </button>
          </div>

          {/* Project Pills */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              Progetto
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(PROJECT_META) as HqProject[]).map((key) => {
                const meta = PROJECT_META[key];
                const active = project === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setProject(key)}
                    style={
                      active
                        ? {
                            backgroundColor: meta.bg,
                            borderColor: meta.border,
                            color: '#fff',
                          }
                        : undefined
                    }
                    className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? ''
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Descrizione / Titolo *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  project === 'lyto'
                    ? 'es. Lampada LYTOLAMP (Vinted / Privato)'
                    : project === 'proof'
                    ? 'es. Abbonamento ElevenLabs / AdSense Dic.'
                    : project === 'other'
                    ? entryType === 'expense'
                      ? 'es. Abbonamento Adobe, scatole, attrezzatura...'
                      : 'es. Lavoretto freelance, rimborso, vendita extra...'
                    : 'es. Nome video o consegna'
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-zinc-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Data
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="hq-mono w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
              />
            </div>
          </div>

          {/* Quantity / Unit / Due / Paid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Q.tà
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  syncTotalFromQtyUnit(e.target.value, unitPrice);
                }}
                className="hq-mono w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Unitario (€)
              </label>
              <input
                type="number"
                step="0.01"
                value={unitPrice}
                onChange={(e) => {
                  setUnitPrice(e.target.value);
                  syncTotalFromQtyUnit(quantity, e.target.value);
                }}
                placeholder="0"
                className="hq-mono w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {entryType === 'expense' ? 'Importo (€)' : 'Dovuto (€)'}
              </label>
              <input
                type="number"
                step="0.01"
                value={amountDue}
                onChange={(e) => {
                  setAmountDue(e.target.value);
                  if (status === 'paid' || entryType === 'expense') {
                    setAmountPaid(e.target.value);
                  }
                }}
                placeholder="0"
                className="hq-mono w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
              />
            </div>
            {entryType === 'income' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Già incassato (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={amountPaid}
                  onChange={(e) => {
                    setAmountPaid(e.target.value);
                    const p = parseFloat(e.target.value) || 0;
                    const d = parseFloat(amountDue) || 0;
                    if (d === 0) setStatus('trial');
                    else if (p >= d) setStatus('paid');
                    else if (p > 0) setStatus('partial');
                    else setStatus('unpaid');
                  }}
                  placeholder="0"
                  className="hq-mono w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
                />
              </div>
            )}
          </div>

          {/* Status Quick Selector (Income only) */}
          {entryType === 'income' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2.5">
              <span className="text-xs text-zinc-400">Stato pagamento</span>
              <div className="flex gap-1.5">
                {(
                  [
                    ['paid', 'Saldato'],
                    ['unpaid', 'Da saldare'],
                    ['partial', 'Parziale'],
                    ['trial', 'Prova'],
                  ] as [HqEntryStatus, string][]
                ).map(([st, label]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => applyQuickStatus(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      status === st
                        ? st === 'paid'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : st === 'unpaid' || st === 'partial'
                          ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                          : 'bg-zinc-700 text-zinc-100'
                        : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* LYTO Material Cost Calculator */}
          {entryType === 'income' && project === 'lyto' && (
            <div className="rounded-xl border border-purple-500/25 bg-purple-500/5 p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex-1 min-w-[160px]">
                  <label className="mb-1 block text-xs font-medium text-purple-300">
                    Costo materiali / LED / spedizione (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={materialCost}
                    onChange={(e) => setMaterialCost(e.target.value)}
                    className="hq-mono w-full rounded-lg border border-purple-500/30 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 outline-none focus:border-purple-400"
                  />
                </div>
                <div className="text-right">
                  <div className="text-[11px] uppercase tracking-wider text-purple-300/70">
                    Margine netto stimato
                  </div>
                  <div className="hq-mono text-base font-bold text-purple-200">
                    {lytoMargin.toFixed(2)} €{' '}
                    <span className="text-xs font-normal text-purple-300/80">
                      ({lytoMarginPct}%)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Channel / Period / Receipt */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Canale / Metodo
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
              >
                {CHANNELS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Periodo (opzionale)
              </label>
              <input
                type="text"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                placeholder="es. Dicembre 2026"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-zinc-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Rif. Ricevuta / Ordine
              </label>
              <input
                type="text"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder="es. Ricevuta n° 6"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-zinc-500"
              />
            </div>
          </div>

          {/* Fiscal Toggle */}
          {entryType === 'income' && (
            <label
              data-clickable="true"
              className="flex items-center gap-2.5 rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3.5 py-2.5 text-xs text-zinc-300"
            >
              <input
                type="checkbox"
                checked={fiscalReported}
                onChange={(e) => setFiscalReported(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-zinc-100"
              />
              <span>
                <strong>Dichiarato in ricevuta P.O.</strong> — conteggia questo
                importo nella soglia fiscale 5.000 €
              </span>
            </label>
          )}

          {/* Notes */}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Note
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Dettagli extra, scadenze, modello lampada..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-zinc-500"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-red-400">{error}</p>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-800/80">
            {entry ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  confirmDelete
                    ? 'bg-red-600 text-white hover:bg-red-500'
                    : 'text-red-400 hover:bg-red-500/10'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmDelete ? 'Conferma elimina' : 'Elimina'}
              </button>
            ) : (
              <div className="hq-mono text-[11px] text-zinc-500">
                {entryType === 'income' && dueNum > paidNum
                  ? `Residuo: +${(dueNum - paidNum).toFixed(2)} €`
                  : ''}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {saving ? 'Salvataggio...' : entry ? 'Salva modifiche' : 'Aggiungi'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
