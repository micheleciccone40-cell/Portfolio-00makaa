import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/hq/auth';
import { deleteEntry, updateEntry } from '@/lib/hq/store';
import type { HqEntry } from '@/lib/hq/types';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  try {
    const { id } = await context.params;
    const patch = (await req.json()) as Partial<HqEntry>;
    const updated = await updateEntry(id, patch);
    return NextResponse.json({ entry: updated }, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore aggiornamento';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  try {
    const { id } = await context.params;
    await deleteEntry(id);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore eliminazione';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}
