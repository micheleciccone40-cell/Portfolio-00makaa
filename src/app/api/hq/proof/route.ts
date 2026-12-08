import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/hq/auth';
import { updateProofMetrics } from '@/lib/hq/store';
import type { HqProofMetrics } from '@/lib/hq/types';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function PATCH(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  try {
    const patch = (await req.json()) as Partial<HqProofMetrics>;
    const proof = await updateProofMetrics(patch);
    return NextResponse.json({ proof }, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore aggiornamento PR00F';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}
