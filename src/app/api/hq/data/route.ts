import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/hq/auth';
import { getDashboardData } from '@/lib/hq/store';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  try {
    const data = await getDashboardData();
    return NextResponse.json(data, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore caricamento dati';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}
