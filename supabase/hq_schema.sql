-- ============================================================================
-- HQ Dashboard Schema — michelecicc.one/hq
-- Esegui questo script una sola volta nel Supabase SQL Editor.
-- Le tabelle hanno RLS attivo senza policy pubbliche: l'accesso avviene
-- esclusivamente lato server tramite Next.js API Routes + Service Role Key.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Tabella movimenti (Entrate & Spese per Berry, Esse Magazine, LYTO, PR00F, Altro)
create table if not exists public.hq_entries (
  id uuid primary key default gen_random_uuid(),
  project text not null check (project in ('berry', 'esse', 'lyto', 'proof', 'other')),
  entry_type text not null default 'income' check (entry_type in ('income', 'expense')),
  title text not null,
  period_label text,
  entry_date date not null default current_date,
  quantity integer not null default 1,
  unit_price numeric(10, 2) not null default 0,
  amount_due numeric(10, 2) not null default 0,
  amount_paid numeric(10, 2) not null default 0,
  material_cost numeric(10, 2) not null default 0,
  status text not null default 'unpaid' check (status in ('paid', 'partial', 'unpaid', 'trial')),
  channel text not null default 'bonifico',
  receipt_ref text,
  fiscal_reported boolean not null default false,
  notes text,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_hq_entries_project on public.hq_entries (project);
create index if not exists idx_hq_entries_date on public.hq_entries (entry_date asc, sort_order asc);

-- 2. Tabella metriche / milestone canale YouTube PR00F (singola riga id = 1)
create table if not exists public.hq_proof_metrics (
  id integer primary key default 1 check (id = 1),
  channel_name text not null default 'PR00F',
  subscribers integer not null default 1000,
  subscribers_goal integer not null default 1000,
  watch_hours numeric(10, 1) not null default 4000,
  watch_hours_goal numeric(10, 1) not null default 4000,
  shorts_views integer not null default 0,
  monetization_status text not null default 'in_review' check (monetization_status in ('not_started', 'in_progress', 'in_review', 'monetized')),
  estimated_rpm numeric(6, 2) not null default 3.50,
  notes text default 'Soglie raggiunte — in attesa di attivazione monetizzazione AdSense.',
  updated_at timestamptz not null default now()
);

-- Sicurezza: abilita RLS su entrambe le tabelle (nessun accesso pubblico/anon)
alter table public.hq_entries enable row level security;
alter table public.hq_proof_metrics enable row level security;

-- Inserisci riga iniziale PR00F se assente
insert into public.hq_proof_metrics (id)
values (1)
on conflict (id) do nothing;

-- ============================================================================
-- SEED INIZIALE 2026 (Berry La Voix + Esse Magazine)
-- Inserito solo se hq_entries è vuota (puoi eseguirlo anche dal pulsante in /hq)
-- ============================================================================
do $$
begin
  if not exists (select 1 from public.hq_entries limit 1) then
    insert into public.hq_entries (
      project, entry_type, title, period_label, entry_date, quantity, unit_price,
      amount_due, amount_paid, material_cost, status, channel, receipt_ref,
      fiscal_reported, notes, sort_order
    ) values
      ('berry', 'income', 'NLE Choppa', 'Marzo 2026', '2026-03-25', 1, 0, 0, 0, 0, 'trial', 'altro', 'Non retribuito (prova)', false, 'Considerato di prova (accordo 08/04)', 10),
      ('berry', 'income', 'Maes', 'Marzo / Inizio Apr.', '2026-04-08', 1, 125, 125, 100, 0, 'partial', 'ricevuta', 'Ricevuta n° 1 (08/04/26)', true, 'Bonifico SEPA 24/04 · Conguaglio +25€ ritenuta 20% non dovuta (forfettario)', 20),
      ('berry', 'income', '2 video canale', 'Aprile 2026', '2026-05-19', 2, 125, 250, 200, 0, 'partial', 'ricevuta', 'Ricevuta n° 2 (19/05/26)', true, 'Vecchia tariffa 250€/2 video · Conguaglio +50€ ritenuta 20% non dovuta', 30),
      ('berry', 'income', 'Kanye + Death Row', 'Maggio + ant. Giu.', '2026-07-01', 2, 125, 250, 200, 0, 'partial', 'ricevuta', 'Ricevuta n° 3 (01/07/26)', true, 'Vecchia tariffa non retroattiva · Bollo 01/07/26 · Conguaglio +50€ ritenuta', 40),
      ('berry', 'income', 'Lil Baby, DJ Khaled, Werenoi (1/3)', 'Giugno / Luglio', '2026-09-08', 1, 150, 150, 120, 0, 'partial', 'ricevuta', 'Ricevuta n° 4 (08/09/26)', true, 'Nuova tariffa 150€ · Conguaglio +30€ ritenuta 20% non applicabile', 50),
      ('berry', 'income', 'Lil Baby, DJ Khaled, Werenoi (2/3)', 'Giugno / Luglio', '2026-09-08', 2, 150, 300, 300, 0, 'paid', 'paypal', 'PayPal 08/09/26', false, 'Saldati integralmente a 150€/video', 55),
      ('berry', 'income', 'Chief Keef, Quando Rondo (1/2)', 'Settembre 2026', '2026-10-22', 1, 150, 150, 120, 0, 'partial', 'ricevuta', 'Ricevuta n° 5 (22/10/26)', true, 'Nuova tariffa 150€ · Conguaglio +30€ ritenuta 20% non applicabile', 60),
      ('berry', 'income', 'Chief Keef, Quando Rondo (1/2)', 'Settembre 2026', '2026-10-28', 1, 150, 150, 150, 0, 'paid', 'paypal', 'PayPal 28/10/26', false, 'Saldato integralmente a 150€', 65),
      ('berry', 'income', 'Air Cocaine (2° canale)', 'Ottobre 2026', '2026-10-31', 1, 150, 150, 0, 0, 'unpaid', 'bonifico', 'In sospeso dal 27/11', false, 'Messo in pausa in attesa sistemazione ricevute vecchie', 70),
      ('berry', 'income', 'GTA + Ace (canale principale)', 'Novembre 2026', '2026-11-27', 2, 150, 300, 0, 0, 'unpaid', 'bonifico', 'Ciclo dicembre', false, 'Consegnati a novembre (conferma Michela 27/11)', 80),
      ('esse', 'income', 'Sfera (Esse Magazine)', 'Collaborazione Media', '2026-11-15', 1, 200, 200, 0, 0, 'unpaid', 'bonifico', 'Da definire committente', false, '200€ lordi (se paga Berry forfettario: 200€ netti; se Esse SRL: 160€ + 40€ rit. recuperabile)', 90),
      ('esse', 'income', 'Yugi (Esse Magazine)', 'Collaborazione Media', '2026-11-20', 1, 200, 200, 0, 0, 'unpaid', 'bonifico', 'Da definire committente', false, '200€ lordi (se paga Berry forfettario: 200€ netti; se Esse SRL: 160€ + 40€ rit. recuperabile)', 95);
  end if;
end $$;
