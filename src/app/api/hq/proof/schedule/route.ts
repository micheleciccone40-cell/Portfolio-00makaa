import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/hq/auth';
import { createScheduleItem, seedProofSchedule } from '@/lib/hq/store';
import type { HqProofScheduleItem } from '@/lib/hq/types';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  try {
    const body = (await req.json()) as Partial<HqProofScheduleItem>;
    if (!body.title || !body.title.trim()) {
      return NextResponse.json(
        { error: 'Inserisci un titolo per il video.' },
        { status: 400, headers: NO_STORE }
      );
    }

    const item = await createScheduleItem({
      episode_number: Number(body.episode_number ?? 1) || 1,
      title: body.title.trim(),
      target_date: body.target_date || '',
      stage: body.stage || 'idea',
      notes: body.notes || '',
      sort_order: Number(body.sort_order ?? 100) || 100,
    });
    return NextResponse.json({ item }, { status: 201, headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore creazione episodio';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}

export async function PUT() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  try {
    const inserted = await seedProofSchedule();
    return NextResponse.json({ inserted }, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore import programmazione';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}
