import { isAuthConfigured, isAuthenticated } from '@/lib/hq/auth';
import { getDashboardData } from '@/lib/hq/store';
import HqDashboard from '@/components/hq/HqDashboard';
import LoginGate from '@/components/hq/LoginGate';

export const dynamic = 'force-dynamic';

export default async function HqPage() {
  const authed = await isAuthenticated();

  if (!authed) {
    return <LoginGate authConfigured={isAuthConfigured()} />;
  }

  try {
    const initialData = await getDashboardData();
    return <HqDashboard initialData={initialData} />;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Errore connessione database';
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09090b] p-6 text-zinc-200">
        <div className="max-w-md rounded-2xl border border-red-500/30 bg-[#111114] p-6">
          <h1 className="text-base font-semibold text-red-300">
            Errore connessione Supabase
          </h1>
          <p className="mt-2 text-xs text-zinc-400 leading-relaxed">
            {message}
          </p>
          <p className="mt-3 text-xs text-zinc-500">
            Assicurati di aver eseguito <code className="hq-mono">supabase/hq_schema.sql</code> nel SQL Editor di Supabase e impostato <code className="hq-mono">SUPABASE_URL</code> e <code className="hq-mono">SUPABASE_SERVICE_ROLE_KEY</code>.
          </p>
        </div>
      </div>
    );
  }
}
