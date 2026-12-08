'use client';

import { useState } from 'react';
import { Eye, EyeOff, Lock, ArrowRight, ShieldAlert } from 'lucide-react';

interface LoginGateProps {
  authConfigured: boolean;
}

export default function LoginGate({ authConfigured }: LoginGateProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim() || loading) return;

    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/hq/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { authenticated?: boolean; error?: string };
      if (!res.ok || !data.authenticated) {
        setError(data.error || 'Accesso negato.');
        setLoading(false);
        return;
      }
      window.location.reload();
    } catch {
      setError('Errore di rete. Riprova.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-[#09090b] text-zinc-100">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/80 shadow-inner">
            <Lock className="h-5 w-5 text-zinc-200" />
          </div>
          <p className="hq-mono text-[11px] uppercase tracking-[0.22em] text-zinc-500">
            michelecicc.one / hq
          </p>
          <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-zinc-100">
            Area Riservata
          </h1>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-zinc-800/90 bg-[#111114] p-6 shadow-2xl shadow-black/50"
        >
          {!authConfigured && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Configura <code className="hq-mono">HQ_PASSWORD</code> nelle
                Environment Variables di Vercel per abilitare l’accesso online.
              </span>
            </div>
          )}

          <label
            htmlFor="hq-password"
            className="block text-xs font-medium text-zinc-400 mb-2"
          >
            Password di accesso
          </label>
          <div className="relative">
            <input
              id="hq-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Inserisci password..."
              autoFocus
              autoComplete="current-password"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 pr-10 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-zinc-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label="Mostra o nascondi password"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-500 hover:text-zinc-200"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          {error && (
            <p className="mt-3 text-xs font-medium text-red-400">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading || !password.trim()}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-40"
          >
            {loading ? 'Verifica in corso...' : 'Entra in HQ'}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <p className="mt-5 text-center hq-mono text-[11px] text-zinc-600">
          Sessione salvata per 30 giorni · Cookie HttpOnly
        </p>
      </div>
    </div>
  );
}
