export type HqProject = 'berry' | 'esse' | 'lyto' | 'proof' | 'other';
export type HqEntryType = 'income' | 'expense';
export type HqEntryStatus = 'paid' | 'partial' | 'unpaid' | 'trial';
export type HqMonetizationStatus =
  | 'not_started'
  | 'in_progress'
  | 'in_review'
  | 'monetized';

export type HqProofStage =
  | 'idea'
  | 'script'
  | 'voce'
  | 'editing'
  | 'copertina'
  | 'programmato'
  | 'pubblicato';

export const PROOF_STAGES: { key: HqProofStage; label: string; color: string }[] = [
  { key: 'idea', label: 'Idea', color: '#71717a' },
  { key: 'script', label: 'Script', color: '#a1a1aa' },
  { key: 'voce', label: 'Voce', color: '#38bdf8' },
  { key: 'editing', label: 'Editing', color: '#a855f7' },
  { key: 'copertina', label: 'Copertina', color: '#f59e0b' },
  { key: 'programmato', label: 'Programmato', color: '#3b82f6' },
  { key: 'pubblicato', label: 'Pubblicato', color: '#10b981' },
];

export interface HqEntry {
  id: string;
  project: HqProject;
  entry_type: HqEntryType;
  title: string;
  period_label: string;
  entry_date: string; // YYYY-MM-DD
  quantity: number;
  unit_price: number;
  amount_due: number;
  amount_paid: number;
  material_cost: number;
  status: HqEntryStatus;
  channel: string;
  receipt_ref: string;
  fiscal_reported: boolean;
  notes: string;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface HqProofMetrics {
  id: number;
  channel_name: string;
  subscribers: number;
  subscribers_goal: number;
  watch_hours: number;
  watch_hours_goal: number;
  shorts_views: number;
  monetization_status: HqMonetizationStatus;
  estimated_rpm: number;
  rpm_low: number;
  rpm_mid: number;
  rpm_high: number;
  yt_connected?: boolean;
  yt_oauth_configured?: boolean;
  yt_channel_id?: string;
  yt_last_sync?: string | null;
  yt_total_views?: number;
  yt_watch_hours_365?: number;
  notes: string;
  updated_at?: string;
}

export interface HqProofVideo {
  video_id: string;
  title: string;
  published_at: string;
  duration_seconds: number;
  thumbnail_url: string;
  views: number;
  engaged_views: number;
  watch_minutes: number;
  updated_at?: string;
}

export interface HqProofScheduleItem {
  id: string;
  episode_number: number;
  title: string;
  target_date: string; // YYYY-MM-DD
  stage: HqProofStage;
  notes: string;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface HqDashboardPayload {
  entries: HqEntry[];
  proof: HqProofMetrics;
  proofVideos: HqProofVideo[];
  proofSchedule: HqProofScheduleItem[];
  storageMode: 'supabase' | 'local';
}

export const PROJECT_META: Record<
  HqProject,
  { label: string; short: string; color: string; bg: string; border: string }
> = {
  berry: {
    label: 'Berry La Voix',
    short: 'Berry',
    color: '#ff3d00',
    bg: 'rgba(255, 61, 0, 0.12)',
    border: 'rgba(255, 61, 0, 0.28)',
  },
  esse: {
    label: 'Esse Magazine',
    short: 'Esse',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.28)',
  },
  lyto: {
    label: 'LYTO 3D',
    short: 'LYTO',
    color: '#a855f7',
    bg: 'rgba(168, 85, 247, 0.12)',
    border: 'rgba(168, 85, 247, 0.28)',
  },
  proof: {
    label: 'PR00F YouTube',
    short: 'PR00F',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.12)',
    border: 'rgba(59, 130, 246, 0.28)',
  },
  other: {
    label: 'Altro / Extra',
    short: 'Altro',
    color: '#a1a1aa',
    bg: 'rgba(161, 161, 170, 0.12)',
    border: 'rgba(161, 161, 170, 0.26)',
  },
};

export const CHANNELS = [
  { value: 'ricevuta', label: 'Ricevuta P.O.' },
  { value: 'bonifico', label: 'Bonifico' },
  { value: 'paypal', label: 'PayPal' },
  { value: 'vinted', label: 'Vinted' },
  { value: 'privato', label: 'Vendita Privata' },
  { value: 'shopify', label: 'Shopify / Sito' },
  { value: 'adsense', label: 'YouTube AdSense' },
  { value: 'sponsor', label: 'Sponsorizzazione' },
  { value: 'carta', label: 'Carta / Abbonamento' },
  { value: 'altro', label: 'Altro' },
];

export const DEFAULT_PROOF_METRICS: HqProofMetrics = {
  id: 1,
  channel_name: 'PR00F',
  subscribers: 1000,
  subscribers_goal: 1000,
  watch_hours: 4000,
  watch_hours_goal: 4000,
  shorts_views: 0,
  monetization_status: 'in_review',
  estimated_rpm: 2.75,
  rpm_low: 2.0,
  rpm_mid: 2.75,
  rpm_high: 3.5,
  yt_connected: false,
  yt_oauth_configured: false,
  yt_last_sync: null,
  yt_total_views: 0,
  yt_watch_hours_365: 0,
  notes: 'Soglie raggiunte — in attesa di attivazione monetizzazione AdSense.',
};

export const SEED_PROOF_SCHEDULE: Omit<
  HqProofScheduleItem,
  'id' | 'created_at' | 'updated_at'
>[] = [
  { episode_number: 1, title: 'Chiquita', target_date: '2026-12-12', stage: 'editing', notes: 'Audio voce pronto · 6 asset in cartella', sort_order: 10 },
  { episode_number: 2, title: 'Bardellino', target_date: '2026-12-19', stage: 'script', notes: '6 asset stock pronti', sort_order: 20 },
  { episode_number: 3, title: 'Calvi', target_date: '2026-12-26', stage: 'script', notes: '6 asset stock pronti', sort_order: 30 },
  { episode_number: 4, title: 'Assisi', target_date: '2027-01-02', stage: 'idea', notes: '6 asset stock pronti', sort_order: 40 },
  { episode_number: 5, title: 'HSBC', target_date: '2027-01-09', stage: 'idea', notes: '6 asset stock pronti', sort_order: 50 },
  { episode_number: 6, title: 'Zagaria', target_date: '2027-01-16', stage: 'idea', notes: '6 asset stock pronti', sort_order: 60 },
  { episode_number: 7, title: 'Sindona', target_date: '2027-01-23', stage: 'idea', notes: '6 asset stock pronti', sort_order: 70 },
  { episode_number: 8, title: 'Maniero', target_date: '2027-01-30', stage: 'idea', notes: '6 asset stock pronti', sort_order: 80 },
  { episode_number: 9, title: 'Wirecard', target_date: '2027-02-06', stage: 'idea', notes: '6 asset stock pronti', sort_order: 90 },
  { episode_number: 10, title: 'Di Lauro', target_date: '2027-02-13', stage: 'idea', notes: '6 asset stock pronti', sort_order: 100 },
];

export const SEED_ENTRIES_2026: Omit<HqEntry, 'id' | 'created_at' | 'updated_at'>[] = [
  {
    project: 'berry',
    entry_type: 'income',
    title: 'NLE Choppa',
    period_label: 'Marzo 2026',
    entry_date: '2026-03-25',
    quantity: 1,
    unit_price: 0,
    amount_due: 0,
    amount_paid: 0,
    material_cost: 0,
    status: 'trial',
    channel: 'altro',
    receipt_ref: 'Non retribuito (prova)',
    fiscal_reported: false,
    notes: 'Considerato di prova (accordo 08/04)',
    sort_order: 10,
  },
  {
    project: 'berry',
    entry_type: 'income',
    title: 'Maes',
    period_label: 'Marzo / Inizio Apr.',
    entry_date: '2026-04-08',
    quantity: 1,
    unit_price: 125,
    amount_due: 125,
    amount_paid: 100,
    material_cost: 0,
    status: 'partial',
    channel: 'ricevuta',
    receipt_ref: 'Ricevuta n° 1 (08/04/26)',
    fiscal_reported: true,
    notes: 'Bonifico SEPA 24/04 · Conguaglio +25€ ritenuta 20% non dovuta (forfettario)',
    sort_order: 20,
  },
  {
    project: 'berry',
    entry_type: 'income',
    title: '2 video canale',
    period_label: 'Aprile 2026',
    entry_date: '2026-05-19',
    quantity: 2,
    unit_price: 125,
    amount_due: 250,
    amount_paid: 200,
    material_cost: 0,
    status: 'partial',
    channel: 'ricevuta',
    receipt_ref: 'Ricevuta n° 2 (19/05/26)',
    fiscal_reported: true,
    notes: 'Vecchia tariffa 250€/2 video · Conguaglio +50€ ritenuta 20% non dovuta',
    sort_order: 30,
  },
  {
    project: 'berry',
    entry_type: 'income',
    title: 'Kanye + Death Row',
    period_label: 'Maggio + ant. Giu.',
    entry_date: '2026-07-01',
    quantity: 2,
    unit_price: 125,
    amount_due: 250,
    amount_paid: 200,
    material_cost: 0,
    status: 'partial',
    channel: 'ricevuta',
    receipt_ref: 'Ricevuta n° 3 (01/07/26)',
    fiscal_reported: true,
    notes: 'Vecchia tariffa non retroattiva · Bollo 01/07/26 · Conguaglio +50€ ritenuta',
    sort_order: 40,
  },
  {
    project: 'berry',
    entry_type: 'income',
    title: 'Lil Baby, DJ Khaled, Werenoi (1/3)',
    period_label: 'Giugno / Luglio',
    entry_date: '2026-09-08',
    quantity: 1,
    unit_price: 150,
    amount_due: 150,
    amount_paid: 120,
    material_cost: 0,
    status: 'partial',
    channel: 'ricevuta',
    receipt_ref: 'Ricevuta n° 4 (08/09/26)',
    fiscal_reported: true,
    notes: 'Nuova tariffa 150€ · Conguaglio +30€ ritenuta 20% non applicabile',
    sort_order: 50,
  },
  {
    project: 'berry',
    entry_type: 'income',
    title: 'Lil Baby, DJ Khaled, Werenoi (2/3)',
    period_label: 'Giugno / Luglio',
    entry_date: '2026-09-08',
    quantity: 2,
    unit_price: 150,
    amount_due: 300,
    amount_paid: 300,
    material_cost: 0,
    status: 'paid',
    channel: 'paypal',
    receipt_ref: 'PayPal 08/09/26',
    fiscal_reported: false,
    notes: 'Saldati integralmente a 150€/video',
    sort_order: 55,
  },
  {
    project: 'berry',
    entry_type: 'income',
    title: 'Chief Keef, Quando Rondo (1/2)',
    period_label: 'Settembre 2026',
    entry_date: '2026-10-22',
    quantity: 1,
    unit_price: 150,
    amount_due: 150,
    amount_paid: 120,
    material_cost: 0,
    status: 'partial',
    channel: 'ricevuta',
    receipt_ref: 'Ricevuta n° 5 (22/10/26)',
    fiscal_reported: true,
    notes: 'Nuova tariffa 150€ · Conguaglio +30€ ritenuta 20% non applicabile',
    sort_order: 60,
  },
  {
    project: 'berry',
    entry_type: 'income',
    title: 'Chief Keef, Quando Rondo (1/2)',
    period_label: 'Settembre 2026',
    entry_date: '2026-10-28',
    quantity: 1,
    unit_price: 150,
    amount_due: 150,
    amount_paid: 150,
    material_cost: 0,
    status: 'paid',
    channel: 'paypal',
    receipt_ref: 'PayPal 28/10/26',
    fiscal_reported: false,
    notes: 'Saldato integralmente a 150€',
    sort_order: 65,
  },
  {
    project: 'berry',
    entry_type: 'income',
    title: 'Air Cocaine (2° canale)',
    period_label: 'Ottobre 2026',
    entry_date: '2026-10-31',
    quantity: 1,
    unit_price: 150,
    amount_due: 150,
    amount_paid: 0,
    material_cost: 0,
    status: 'unpaid',
    channel: 'bonifico',
    receipt_ref: 'In sospeso dal 27/11',
    fiscal_reported: false,
    notes: 'Messo in pausa in attesa sistemazione ricevute vecchie',
    sort_order: 70,
  },
  {
    project: 'berry',
    entry_type: 'income',
    title: 'GTA + Ace (canale principale)',
    period_label: 'Novembre 2026',
    entry_date: '2026-11-27',
    quantity: 2,
    unit_price: 150,
    amount_due: 300,
    amount_paid: 0,
    material_cost: 0,
    status: 'unpaid',
    channel: 'bonifico',
    receipt_ref: 'Ciclo dicembre',
    fiscal_reported: false,
    notes: 'Consegnati a novembre (conferma Michela 27/11)',
    sort_order: 80,
  },
  {
    project: 'esse',
    entry_type: 'income',
    title: 'Sfera (Esse Magazine)',
    period_label: 'Collaborazione Media',
    entry_date: '2026-11-15',
    quantity: 1,
    unit_price: 200,
    amount_due: 200,
    amount_paid: 0,
    material_cost: 0,
    status: 'unpaid',
    channel: 'bonifico',
    receipt_ref: 'Da definire committente',
    fiscal_reported: false,
    notes: '200€ lordi (se paga Berry forfettario: 200€ netti; se Esse SRL: 160€ + 40€ rit. recuperabile)',
    sort_order: 90,
  },
  {
    project: 'esse',
    entry_type: 'income',
    title: 'Yugi (Esse Magazine)',
    period_label: 'Collaborazione Media',
    entry_date: '2026-11-20',
    quantity: 1,
    unit_price: 200,
    amount_due: 200,
    amount_paid: 0,
    material_cost: 0,
    status: 'unpaid',
    channel: 'bonifico',
    receipt_ref: 'Da definire committente',
    fiscal_reported: false,
    notes: '200€ lordi (se paga Berry forfettario: 200€ netti; se Esse SRL: 160€ + 40€ rit. recuperabile)',
    sort_order: 95,
  },
];
