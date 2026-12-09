-- ============================================================================
-- HQ Dashboard v2 — PR00F Live YouTube Analytics & Programmazione Video
-- Esegui questo script UNA SOLA VOLTA nel Supabase SQL Editor.
-- NON tocca i dati esistenti di hq_entries!
-- ============================================================================

-- 1. Estendi hq_proof_metrics con i 3 RPM editabili e stato sync YouTube
alter table public.hq_proof_metrics
  add column if not exists rpm_low numeric(6, 2) not null default 2.00,
  add column if not exists rpm_mid numeric(6, 2) not null default 2.75,
  add column if not exists rpm_high numeric(6, 2) not null default 3.50,
  add column if not exists yt_refresh_token text,
  add column if not exists yt_channel_id text,
  add column if not exists yt_last_sync timestamptz,
  add column if not exists yt_total_views bigint not null default 0,
  add column if not exists yt_watch_hours_365 numeric(10, 1) not null default 0;

-- Aggiorna i 3 scenari RPM realistici (True Crime ITA: 2,00€ / 2,75€ / 3,50€)
update public.hq_proof_metrics
set rpm_low = 2.00, rpm_mid = 2.75, rpm_high = 3.50, estimated_rpm = 2.75
where id = 1;

-- 2. Tabella video Long-Form PR00F sincronizzati da YouTube API (cache)
create table if not exists public.hq_proof_videos (
  video_id text primary key,
  title text not null,
  published_at timestamptz not null,
  duration_seconds integer not null default 0,
  thumbnail_url text,
  views integer not null default 0,
  engaged_views integer not null default 0,
  watch_minutes numeric(12, 1) not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_hq_proof_videos_pub on public.hq_proof_videos (published_at desc);

-- 3. Tabella programmazione editoriale PR00F (Pipeline episodi)
create table if not exists public.hq_proof_schedule (
  id uuid primary key default gen_random_uuid(),
  episode_number integer not null default 1,
  title text not null,
  target_date date,
  stage text not null default 'idea' check (
    stage in ('idea', 'script', 'voce', 'editing', 'copertina', 'programmato', 'pubblicato')
  ),
  notes text,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_hq_proof_schedule_sort on public.hq_proof_schedule (sort_order asc, target_date asc);

-- RLS stretto: zero accesso pubblico (solo server Next.js con service_role)
alter table public.hq_proof_videos enable row level security;
alter table public.hq_proof_schedule enable row level security;

-- 4. Seed dei 10 episodi di PROOF_PROSSIMI_10 (solo se tabella vuota)
do $$
begin
  if not exists (select 1 from public.hq_proof_schedule limit 1) then
    insert into public.hq_proof_schedule (episode_number, title, target_date, stage, notes, sort_order) values
      (1,  'Chiquita',   '2026-12-12', 'editing', 'Audio voce già pronto (chiquita.wav) · 6 asset in cartella', 10),
      (2,  'Bardellino', '2026-12-19', 'script',  '6 asset stock pronti in PROOF_PROSSIMI_10', 20),
      (3,  'Calvi',      '2026-12-26', 'script',  '6 asset stock pronti in PROOF_PROSSIMI_10', 30),
      (4,  'Assisi',     '2027-01-02', 'idea',    '6 asset stock pronti in PROOF_PROSSIMI_10', 40),
      (5,  'HSBC',       '2027-01-09', 'idea',    '6 asset stock pronti in PROOF_PROSSIMI_10', 50),
      (6,  'Zagaria',    '2027-01-16', 'idea',    '6 asset stock pronti in PROOF_PROSSIMI_10', 60),
      (7,  'Sindona',    '2027-01-23', 'idea',    '6 asset stock pronti in PROOF_PROSSIMI_10', 70),
      (8,  'Maniero',    '2027-01-30', 'idea',    '6 asset stock pronti in PROOF_PROSSIMI_10', 80),
      (9,  'Wirecard',   '2027-02-06', 'idea',    '6 asset stock pronti in PROOF_PROSSIMI_10', 90),
      (10, 'Di Lauro',   '2027-02-13', 'idea',    '6 asset stock pronti in PROOF_PROSSIMI_10', 100);
  end if;
end $$;
