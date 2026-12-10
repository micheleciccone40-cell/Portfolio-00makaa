'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CornerDownLeft,
  Mic,
  MicOff,
  Sparkles,
  Undo2,
  X,
  AlertTriangle,
  HelpCircle,
} from 'lucide-react';
import {
  CHANNELS,
  HqEntry,
  HqEntryStatus,
  HqProject,
  PROJECT_META,
} from '@/lib/hq/types';
import {
  BotParsedAction,
  ParsedCreateAction,
  parseBotInput,
} from '@/lib/hq/botParser';

interface QuickBotProps {
  entries: HqEntry[];
  yearFilter: string;
  onChanged: () => Promise<void>;
  onToast: (msg: string) => void;
}

interface BotLogItem {
  id: string;
  text: string;
  detail: string;
  createdEntryId?: string;
  tone: 'emerald' | 'red' | 'amber' | 'neutral';
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const EXAMPLE_CHIPS = [
  { label: 'Vendita LYTO', cmd: 'venduta 1 lampada 30€ vinted' },
  { label: 'Spesa scatole', cmd: 'spesi 22€ scatole lyto' },
  { label: 'Entrata extra', cmd: 'entrata extra 80€ montaggio' },
  { label: 'Spesa extra', cmd: 'spesa extra 19,90€ abbonamento adobe' },
  { label: 'Nuovo video Berry', cmd: 'nuovo video berry drake 150€' },
  { label: 'Chiedi bilancio', cmd: 'quanto devo incassare?' },
];

function fmtEur(n: number): string {
  return (
    new Intl.NumberFormat('it-IT', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n) + ' €'
  );
}

export default function QuickBot({
  entries,
  yearFilter,
  onChanged,
  onToast,
}: QuickBotProps) {
  const [input, setInput] = useState('');
  const [overrides, setOverrides] = useState<
    Record<number, Partial<ParsedCreateAction['payload']>>
  >({});
  const [saving, setSaving] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [logs, setLogs] = useState<BotLogItem[]>([]);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  // Reset inline overrides when input text changes
  useEffect(() => {
    setOverrides({});
  }, [input]);

  const rawParsed: BotParsedAction[] = useMemo(() => {
    if (!input.trim()) return [];
    return parseBotInput(input, entries, yearFilter);
  }, [input, entries, yearFilter]);

  // Apply user inline edits on top of parsed create payloads
  const actions: BotParsedAction[] = useMemo(() => {
    return rawParsed.map((act, idx) => {
      if (act.kind !== 'create') return act;
      const ov = overrides[idx];
      if (!ov) return act;
      const merged = { ...act.payload, ...ov };
      if (merged.entry_type === 'expense') {
        merged.status = 'paid';
        merged.amount_paid = merged.amount_due;
        merged.material_cost = 0;
        merged.fiscal_reported = false;
      } else if (ov.amount_due !== undefined && ov.amount_paid === undefined) {
        if (merged.status === 'paid') merged.amount_paid = merged.amount_due;
      }
      if (ov.status === 'paid') merged.amount_paid = merged.amount_due;
      if (ov.status === 'unpaid' || ov.status === 'trial') merged.amount_paid = 0;
      return { ...act, payload: merged };
    });
  }, [rawParsed, overrides]);

  const executableActions = actions.filter((a) => a.kind !== 'query');
  const canExecute =
    executableActions.length > 0 &&
    executableActions.every(
      (a) =>
        a.kind === 'settle' ||
        (a.payload.title.trim().length > 0 &&
          (a.payload.amount_due > 0 || a.payload.status === 'trial'))
    );

  function updateOverride(
    idx: number,
    patch: Partial<ParsedCreateAction['payload']>
  ) {
    setOverrides((prev) => ({
      ...prev,
      [idx]: { ...(prev[idx] || {}), ...patch },
    }));
  }

  function toggleVoice() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'it-IT';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        inputRef.current?.focus();
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function executeAll() {
    if (!canExecute || saving) return;
    setSaving(true);
    const newLogs: BotLogItem[] = [];

    try {
      for (const act of executableActions) {
        if (act.kind === 'create') {
          const res = await fetch('/api/hq/entries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(act.payload),
          });
          if (!res.ok) throw new Error('Errore salvataggio');
          const data = (await res.json()) as { entry?: HqEntry };
          const meta = PROJECT_META[act.payload.project];
          newLogs.push({
            id: crypto.randomUUID(),
            text: `${act.payload.entry_type === 'expense' ? '-' : '+'}${fmtEur(
              act.payload.amount_due
            )} · ${act.payload.title}`,
            detail: `${meta.short} · ${
              act.payload.entry_type === 'expense'
                ? 'Spesa'
                : act.payload.status === 'paid'
                ? 'Incassato'
                : 'Da saldare'
            }`,
            createdEntryId: data.entry?.id,
            tone:
              act.payload.entry_type === 'expense'
                ? 'amber'
                : act.payload.status === 'paid'
                ? 'emerald'
                : 'red',
          });
        } else if (act.kind === 'settle') {
          const nextPaid = Math.min(
            act.entry.amount_due,
            Math.round((act.entry.amount_paid + act.payAmount) * 100) / 100
          );
          const nextStatus: HqEntryStatus =
            nextPaid >= act.entry.amount_due ? 'paid' : 'partial';
          const res = await fetch(`/api/hq/entries/${act.entry.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              amount_paid: nextPaid,
              status: nextStatus,
            }),
          });
          if (!res.ok) throw new Error('Errore saldo');
          newLogs.push({
            id: crypto.randomUUID(),
            text: `Saldato ${act.entry.title} (+${fmtEur(act.payAmount)})`,
            detail: nextStatus === 'paid' ? 'Completamente saldato' : 'Acconto registrato',
            tone: 'emerald',
          });
        }
      }

      setLogs((prev) => [...newLogs, ...prev].slice(0, 5));
      setInput('');
      setOverrides({});
      await onChanged();
      onToast(
        newLogs.length === 1
          ? `Bot: ${newLogs[0].text}`
          : `Bot: ${newLogs.length} movimenti salvati!`
      );
    } catch {
      onToast('Errore durante il salvataggio dal Bot');
    } finally {
      setSaving(false);
    }
  }

  async function undoCreated(log: BotLogItem) {
    if (!log.createdEntryId) return;
    try {
      const res = await fetch(`/api/hq/entries/${log.createdEntryId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Errore');
      setLogs((prev) => prev.filter((l) => l.id !== log.id));
      await onChanged();
      onToast('Movimento annullato');
    } catch {
      onToast('Impossibile annullare il movimento');
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-gradient-to-b from-[#131318] to-[#101014] p-4 shadow-lg shadow-black/25">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-900 text-emerald-400">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold tracking-tight text-zinc-100">
                Assistente Rapido HQ
              </h2>
              <span className="hq-mono rounded-full border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-400">
                Locale · 0 API
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Scrivi o detta entrate, spese, vendite o saldi — li smista da solo nel progetto giusto
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
        >
          <HelpCircle className="h-3 w-3" />
          {showHelp ? 'Chiudi guida' : 'Comandi'}
        </button>
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canExecute) executeAll();
        }}
        className="flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-zinc-950/90 px-3 py-2 focus-within:border-zinc-400 transition"
      >
        <Sparkles className="h-4 w-4 shrink-0 text-zinc-500" />
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder='Es. "venduta 1 lampada 30€ vinted" · "spesi 22€ scatole" · "entrata extra 80€" · "saldato air cocaine"'
          className="w-full bg-transparent text-sm text-zinc-100 placeholder-zinc-600 outline-none"
        />

        {input && (
          <button
            type="button"
            onClick={() => setInput('')}
            title="Pulisci"
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoice}
            title={listening ? 'Ferma dettatura' : 'Detta a voce (IT)'}
            className={`rounded-lg border p-1.5 transition ${
              listening
                ? 'border-red-500/60 bg-red-500/20 text-red-300 animate-pulse'
                : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {listening ? (
              <MicOff className="h-3.5 w-3.5" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        <button
          type="submit"
          disabled={!canExecute || saving}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-35"
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
          {saving
            ? 'Salvo...'
            : executableActions.length > 1
            ? `Salva (${executableActions.length})`
            : 'Inserisci'}
        </button>
      </form>

      {/* Quick Example Chips (only when input is empty) */}
      {!input.trim() && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wider text-zinc-600 mr-1">
            Prova:
          </span>
          {EXAMPLE_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => {
                setInput(chip.cmd);
                inputRef.current?.focus();
              }}
              className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2.5 py-1 text-[11px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {/* Optional mini guide */}
      {showHelp && (
        <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 text-[11px] text-zinc-400 sm:grid-cols-3">
          <div>
            <p className="font-semibold text-zinc-200 mb-1">Entrate &amp; Vendite</p>
            <p className="hq-mono text-zinc-500">vendute 2 lampade 60€ vinted</p>
            <p className="hq-mono text-zinc-500">entrata extra 100€ logo amico</p>
            <p className="hq-mono text-zinc-500">nuovo video berry drake 150€</p>
          </div>
          <div>
            <p className="font-semibold text-zinc-200 mb-1">Spese &amp; Uscite</p>
            <p className="hq-mono text-zinc-500">spesi 24,50€ scatole lyto</p>
            <p className="hq-mono text-zinc-500">abbonamento adobe 24€ ieri</p>
            <p className="hq-mono text-zinc-500">spesa extra 15€ bolli</p>
          </div>
          <div>
            <p className="font-semibold text-zinc-200 mb-1">Saldi, Multi &amp; Domande</p>
            <p className="hq-mono text-zinc-500">saldato air cocaine</p>
            <p className="hq-mono text-zinc-500">lampada 30€; scatole 22€</p>
            <p className="hq-mono text-zinc-500">quanto devo incassare?</p>
          </div>
        </div>
      )}

      {/* Live Parsed Preview */}
      {actions.length > 0 && (
        <div className="mt-3 space-y-2">
          {actions.map((act, idx) => {
            if (act.kind === 'query') {
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-blue-500/30 bg-blue-500/[0.06] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-blue-200">
                      {act.title}
                    </span>
                    <span className="hq-mono text-[10px] text-blue-300/70">
                      Risposta istantanea
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-200">{act.answer}</p>
                  {act.highlights && act.highlights.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {act.highlights.map((h) => (
                        <div
                          key={h.label}
                          className="rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 py-1.5"
                        >
                          <div className="text-[10px] text-zinc-500">{h.label}</div>
                          <div
                            className={`hq-mono text-xs font-bold ${
                              h.tone === 'emerald'
                                ? 'text-emerald-400'
                                : h.tone === 'red'
                                ? 'text-red-400'
                                : h.tone === 'amber'
                                ? 'text-amber-300'
                                : 'text-zinc-100'
                            }`}
                          >
                            {h.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            if (act.kind === 'settle') {
              const meta = PROJECT_META[act.entry.project];
              return (
                <div
                  key={idx}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.07] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                        Salda esistente
                      </span>
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span className="text-xs font-semibold text-zinc-100">
                        {act.entry.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {act.willBeFullyPaid
                        ? `Segna come saldato al 100% (residuo ${fmtEur(act.remainingBefore)} → 0,00 €)`
                        : `Registra acconto di ${fmtEur(act.payAmount)} su ${fmtEur(
                            act.remainingBefore
                          )} residui`}
                    </p>
                  </div>
                  <span className="hq-mono text-sm font-bold text-emerald-400">
                    +{fmtEur(act.payAmount)}
                  </span>
                </div>
              );
            }

            // Create action preview (editable inline!)
            const p = act.payload;
            const meta = PROJECT_META[p.project];
            const isExp = p.entry_type === 'expense';

            return (
              <div
                key={idx}
                className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {/* Type toggle */}
                  <button
                    type="button"
                    onClick={() =>
                      updateOverride(idx, {
                        entry_type: isExp ? 'income' : 'expense',
                      })
                    }
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      isExp
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    }`}
                    title="Clicca per cambiare tra Entrata e Spesa"
                  >
                    {isExp ? '− Spesa' : '+ Entrata'}
                  </button>

                  {/* Project select */}
                  <select
                    value={p.project}
                    onChange={(e) =>
                      updateOverride(idx, { project: e.target.value as HqProject })
                    }
                    style={{
                      borderColor: meta.border,
                      backgroundColor: meta.bg,
                    }}
                    className="rounded-lg border px-2 py-1 text-[11px] font-semibold text-zinc-100 outline-none"
                  >
                    {(Object.keys(PROJECT_META) as HqProject[]).map((k) => (
                      <option key={k} value={k} className="bg-zinc-950 text-zinc-100">
                        {PROJECT_META[k].label}
                      </option>
                    ))}
                  </select>

                  {/* Editable Title */}
                  <input
                    type="text"
                    value={p.title}
                    onChange={(e) => updateOverride(idx, { title: e.target.value })}
                    className="min-w-[160px] flex-1 rounded-lg border border-zinc-800 bg-zinc-900/70 px-2.5 py-1 text-xs font-medium text-zinc-100 outline-none focus:border-zinc-600"
                  />

                  {/* Editable Amount */}
                  <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/70 px-2 py-1">
                    <input
                      type="number"
                      step="0.01"
                      value={p.amount_due || ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        updateOverride(idx, {
                          amount_due: val,
                          unit_price: Math.round((val / p.quantity) * 100) / 100,
                        });
                      }}
                      placeholder="0"
                      className="hq-mono w-20 bg-transparent text-right text-xs font-bold text-zinc-100 outline-none"
                    />
                    <span className="hq-mono text-xs text-zinc-500">€</span>
                  </div>

                  {/* Status toggle (income only) */}
                  {!isExp && (
                    <button
                      type="button"
                      onClick={() =>
                        updateOverride(idx, {
                          status: p.status === 'paid' ? 'unpaid' : 'paid',
                        })
                      }
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                        p.status === 'paid'
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                          : 'border-red-500/35 bg-red-500/10 text-red-300'
                      }`}
                      title="Clicca per alternare Saldato / Da saldare"
                    >
                      {p.status === 'paid'
                        ? 'Saldato'
                        : p.status === 'partial'
                        ? `Parziale (${fmtEur(p.amount_paid)})`
                        : 'Da saldare'}
                    </button>
                  )}
                </div>

                {/* Metadata sub-row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={p.channel}
                      onChange={(e) => updateOverride(idx, { channel: e.target.value })}
                      className="rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-300 outline-none"
                    >
                      {CHANNELS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={p.entry_date}
                      onChange={(e) => updateOverride(idx, { entry_date: e.target.value })}
                      className="hq-mono rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-300 outline-none"
                    />
                    {p.quantity > 1 && (
                      <span className="hq-mono rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-300">
                        Q.tà: {p.quantity} ({fmtEur(p.unit_price)} cad.)
                      </span>
                    )}
                    {p.material_cost > 0 && (
                      <span className="hq-mono rounded-md border border-purple-500/30 bg-purple-500/10 px-1.5 py-0.5 text-[10px] text-purple-300">
                        Costi mat: {fmtEur(p.material_cost)}
                      </span>
                    )}
                    {p.fiscal_reported && (
                      <span className="rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-300">
                        Ricevuta P.O.
                      </span>
                    )}
                  </div>

                  {act.warnings.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <AlertTriangle className="h-3 w-3" />
                      {act.warnings[0]}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Session Mini-History (with instant Undo) */}
      {logs.length > 0 && !input.trim() && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-2.5">
          <span className="text-[10px] uppercase tracking-wider text-zinc-600">
            Appena inseriti:
          </span>
          {logs.slice(0, 3).map((l) => (
            <div
              key={l.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px]"
            >
              <Check
                className={`h-3 w-3 ${
                  l.tone === 'amber'
                    ? 'text-amber-400'
                    : l.tone === 'red'
                    ? 'text-red-400'
                    : 'text-emerald-400'
                }`}
              />
              <span className="text-zinc-200">{l.text}</span>
              <span className="text-zinc-500">· {l.detail}</span>
              {l.createdEntryId && (
                <button
                  type="button"
                  onClick={() => undoCreated(l)}
                  title="Annulla inserimento"
                  className="ml-1 rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-red-300"
                >
                  <Undo2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
