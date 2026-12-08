import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/hq/auth';
import { createEntry, seedInitialEntries } from '@/lib/hq/store';
import type { HqEntry } from '@/lib/hq/types';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  try {
    const body = (await req.json()) as Partial<HqEntry>;
    if (!body.title || !body.title.trim()) {
      return NextResponse.json(
        { error: 'Inserisci un titolo per il movimento.' },
        { status: 400, headers: NO_STORE }
      );
    }

    const entryType = body.entry_type === 'expense' ? 'expense' : 'income';
    const quantity = Math.max(1, Number(body.quantity ?? 1) || 1);
    const unitPrice = Number(body.unit_price ?? 0) || 0;
    const amountDue =
      body.amount_due !== undefined
        ? Number(body.amount_due) || 0
        : quantity * unitPrice;
    const amountPaid =
      body.amount_paid !== undefined
        ? Number(body.amount_paid) || 0
        : entryType === 'expense'
        ? amountDue
        : 0;

    let status = body.status;
    if (!status) {
      if (entryType === 'expense') status = 'paid';
      else if (amountDue === 0) status = 'trial';
      else if (amountPaid >= amountDue) status = 'paid';
      else if (amountPaid > 0) status = 'partial';
      else status = 'unpaid';
    }

    const created = await createEntry({
      project: body.project || 'berry',
      entry_type: entryType,
      title: body.title.trim(),
      period_label: body.period_label || '',
      entry_date: body.entry_date || new Date().toISOString().slice(0, 10),
      quantity,
      unit_price: unitPrice,
      amount_due: amountDue,
      amount_paid: amountPaid,
      material_cost: Number(body.material_cost ?? 0) || 0,
      status,
      channel: body.channel || 'bonifico',
      receipt_ref: body.receipt_ref || '',
      fiscal_reported: Boolean(body.fiscal_reported),
      notes: body.notes || '',
      sort_order: Number(body.sort_order ?? 100) || 100,
    });

    return NextResponse.json({ entry: created }, { status: 201, headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore creazione movimento';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}

export async function PUT() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  try {
    const inserted = await seedInitialEntries();
    return NextResponse.json({ inserted }, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore seed dati';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}
