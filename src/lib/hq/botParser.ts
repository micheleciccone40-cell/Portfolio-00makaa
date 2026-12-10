import type {
  HqEntry,
  HqEntryStatus,
  HqEntryType,
  HqProject,
} from './types';

export interface ParsedCreateAction {
  kind: 'create';
  raw: string;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  payload: {
    project: HqProject;
    entry_type: HqEntryType;
    title: string;
    period_label: string;
    entry_date: string;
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
  };
}

export interface ParsedSettleAction {
  kind: 'settle';
  raw: string;
  confidence: 'high' | 'medium';
  entry: HqEntry;
  payAmount: number;
  remainingBefore: number;
  willBeFullyPaid: boolean;
}

export interface ParsedQueryAction {
  kind: 'query';
  raw: string;
  title: string;
  answer: string;
  highlights?: { label: string; value: string; tone?: 'emerald' | 'red' | 'amber' | 'neutral' }[];
}

export type BotParsedAction =
  | ParsedCreateAction
  | ParsedSettleAction
  | ParsedQueryAction;

const ITALIAN_MONTHS: Record<string, number> = {
  gen: 0,
  gennaio: 0,
  feb: 1,
  febbraio: 1,
  mar: 2,
  marzo: 2,
  apr: 3,
  aprile: 3,
  mag: 4,
  maggio: 4,
  giu: 5,
  giugno: 5,
  lug: 6,
  luglio: 6,
  ago: 7,
  agosto: 7,
  set: 8,
  sett: 8,
  settembre: 8,
  ott: 9,
  ottobre: 9,
  nov: 10,
  novembre: 10,
  dic: 11,
  dicembre: 11,
};

const MONTH_LABELS_FULL = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

const NUMBER_WORDS: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  due: 2,
  tre: 3,
  quattro: 4,
  cinque: 5,
  sei: 6,
  sette: 7,
  otto: 8,
  nove: 9,
  dieci: 10,
  undici: 11,
  dodici: 12,
  quindici: 15,
  venti: 20,
};

function fmtIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmtEur(n: number): string {
  return (
    new Intl.NumberFormat('it-IT', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n) + ' €'
  );
}

function normalizeNumberString(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '');
  // 1.250,50 -> 1250.50
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(cleaned)) {
    return parseFloat(cleaned.replace(/\./g, '').replace(',', '.'));
  }
  // 19,90 -> 19.90
  if (cleaned.includes(',')) {
    return parseFloat(cleaned.replace(',', '.'));
  }
  return parseFloat(cleaned);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getRemaining(entry: HqEntry): number {
  if (entry.entry_type === 'expense') return 0;
  return Math.max(0, round2(entry.amount_due - entry.amount_paid));
}

function normalizeSearch(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractDate(
  text: string,
  now: Date
): { date: string; matchedSpan?: string } {
  const lower = text.toLowerCase();

  const altroIeri = lower.match(/\b(l['’]?altro\s+ieri|altro\s+ieri)\b/);
  if (altroIeri) {
    const d = new Date(now);
    d.setDate(d.getDate() - 2);
    return { date: fmtIsoDate(d), matchedSpan: altroIeri[0] };
  }

  const ieri = lower.match(/\bieri\b/);
  if (ieri) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return { date: fmtIsoDate(d), matchedSpan: ieri[0] };
  }

  const oggi = lower.match(/\boggi\b/);
  if (oggi) {
    return { date: fmtIsoDate(now), matchedSpan: oggi[0] };
  }

  // dd/mm/yyyy or dd/mm/yy or dd/mm
  const slashMatch = lower.match(
    /\b(?:del\s+|il\s+)?(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/
  );
  if (slashMatch) {
    const day = parseInt(slashMatch[1], 10);
    const month = parseInt(slashMatch[2], 10);
    let year = now.getFullYear();
    if (slashMatch[3]) {
      const yNum = parseInt(slashMatch[3], 10);
      year = yNum < 100 ? 2000 + yNum : yNum;
    }
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const d = new Date(year, month - 1, day);
      return { date: fmtIsoDate(d), matchedSpan: slashMatch[0] };
    }
  }

  // "12 dicembre" or "5 nov 2026"
  const monthNamesPattern = Object.keys(ITALIAN_MONTHS).join('|');
  const namedDate = lower.match(
    new RegExp(
      `\\b(?:del\\s+|il\\s+)?(\\d{1,2})\\s+(${monthNamesPattern})(?:\\s+(\\d{4}))?\\b`
    )
  );
  if (namedDate) {
    const day = parseInt(namedDate[1], 10);
    const monthIdx = ITALIAN_MONTHS[namedDate[2]];
    const year = namedDate[3] ? parseInt(namedDate[3], 10) : now.getFullYear();
    if (day >= 1 && day <= 31 && monthIdx !== undefined) {
      const d = new Date(year, monthIdx, day);
      return { date: fmtIsoDate(d), matchedSpan: namedDate[0] };
    }
  }

  return { date: fmtIsoDate(now) };
}

function detectQuery(
  raw: string,
  entries: HqEntry[],
  yearFilter: string
): ParsedQueryAction | null {
  const norm = normalizeSearch(raw);
  const isQuestion =
    raw.trim().endsWith('?') ||
    /^(quanto|quanti|quante|quale|quali|come|mostra|dimmi|riepilogo|bilancio|totale|stato|saldo|margine|soglia)\b/.test(
      norm
    );

  if (!isQuestion) return null;

  const scoped =
    yearFilter === 'all'
      ? entries
      : entries.filter((e) => (e.entry_date || '').startsWith(yearFilter));

  const incomeEntries = scoped.filter((e) => e.entry_type === 'income');
  const expenseEntries = scoped.filter((e) => e.entry_type === 'expense');

  const totalDue = incomeEntries.reduce((s, e) => s + e.amount_due, 0);
  const totalPaid = incomeEntries.reduce((s, e) => s + e.amount_paid, 0);
  const totalRem = incomeEntries.reduce((s, e) => s + getRemaining(e), 0);
  const totalDirectExp = expenseEntries.reduce((s, e) => s + e.amount_due, 0);
  const totalMat = incomeEntries.reduce((s, e) => s + e.material_cost, 0);
  const totalCosts = totalDirectExp + totalMat;
  const netCash = totalPaid - totalCosts;
  const fiscalTotal = incomeEntries
    .filter((e) => e.fiscal_reported)
    .reduce((s, e) => s + e.amount_due, 0);

  // Query: Da incassare / crediti
  if (
    /\b(incassare|saldare|devono|crediti|aperti|mancano|berry|esse)\b/.test(norm) &&
    !/\b(spes|cost|uscit|lyto|soglia|fiscale|5000)/.test(norm)
  ) {
    const unpaid = incomeEntries.filter((e) => getRemaining(e) > 0);
    const berryRem = unpaid
      .filter((e) => e.project === 'berry')
      .reduce((s, e) => s + getRemaining(e), 0);
    const esseRem = unpaid
      .filter((e) => e.project === 'esse')
      .reduce((s, e) => s + getRemaining(e), 0);
    const otherRem = totalRem - berryRem - esseRem;

    const highlights: ParsedQueryAction['highlights'] = [
      { label: 'Totale da incassare', value: `+${fmtEur(totalRem)}`, tone: 'red' },
      { label: 'Voci aperte', value: String(unpaid.length), tone: 'neutral' },
    ];
    if (berryRem > 0) highlights.push({ label: 'Berry', value: `+${fmtEur(berryRem)}`, tone: 'red' });
    if (esseRem > 0) highlights.push({ label: 'Esse', value: `+${fmtEur(esseRem)}`, tone: 'amber' });
    if (otherRem > 0) highlights.push({ label: 'Altri', value: `+${fmtEur(otherRem)}`, tone: 'neutral' });

    return {
      kind: 'query',
      raw,
      title: 'Crediti aperti da incassare',
      answer:
        unpaid.length > 0
          ? `Hai ${unpaid.length} voci ancora aperte per un totale di +${fmtEur(totalRem)}.`
          : 'Non hai nessuna voce aperta da incassare in questo periodo.',
      highlights,
    };
  }

  // Query: Spese / Uscite / Costi
  if (/\b(spes|uscit|cost)/.test(norm)) {
    const extraExp = expenseEntries
      .filter((e) => e.project === 'other')
      .reduce((s, e) => s + e.amount_due, 0);
    return {
      kind: 'query',
      raw,
      title: `Riepilogo spese (${yearFilter === 'all' ? 'Tutti' : yearFilter})`,
      answer: `Totale costi registrati: ${fmtEur(totalCosts)} (${expenseEntries.length} spese dirette + costi materiali).`,
      highlights: [
        { label: 'Costi totali', value: fmtEur(totalCosts), tone: 'amber' },
        { label: 'Spese dirette', value: fmtEur(totalDirectExp), tone: 'neutral' },
        { label: 'Materiali LYTO', value: fmtEur(totalMat), tone: 'neutral' },
        { label: 'Spese Extra', value: fmtEur(extraExp), tone: 'neutral' },
      ],
    };
  }

  // Query: LYTO
  if (/\b(lyto|lampad)/.test(norm)) {
    const lytoInc = incomeEntries.filter((e) => e.project === 'lyto');
    const lytoExp = expenseEntries.filter((e) => e.project === 'lyto');
    const rev = lytoInc.reduce((s, e) => s + e.amount_due, 0);
    const pcs = lytoInc.reduce((s, e) => s + e.quantity, 0);
    const costs =
      lytoInc.reduce((s, e) => s + e.material_cost, 0) +
      lytoExp.reduce((s, e) => s + e.amount_due, 0);
    const margin = rev - costs;
    return {
      kind: 'query',
      raw,
      title: 'Riepilogo LYTO 3D',
      answer: `${pcs} lampade registrate su /hq con margine netto di ${fmtEur(margin)}.`,
      highlights: [
        { label: 'Ricavi LYTO', value: fmtEur(rev), tone: 'emerald' },
        { label: 'Costi & Materiali', value: fmtEur(costs), tone: 'amber' },
        { label: 'Margine netto', value: fmtEur(margin), tone: margin >= 0 ? 'emerald' : 'red' },
      ],
    };
  }

  // Query: Soglia fiscale / 5000
  if (/\b(soglia|fiscale|5000|inps|ricevut|\bpo\b)/.test(norm)) {
    const left = Math.max(0, 5000 - fiscalTotal);
    return {
      kind: 'query',
      raw,
      title: 'Monitoraggio Soglia P.O. (5.000 €)',
      answer: `Hai dichiarato ${fmtEur(fiscalTotal)} in ricevute P.O. Ti restano ${fmtEur(left)} prima della Gestione Separata INPS.`,
      highlights: [
        { label: 'Dichiarato P.O.', value: fmtEur(fiscalTotal), tone: 'neutral' },
        { label: 'Margine residuo', value: fmtEur(left), tone: left < 800 ? 'red' : 'emerald' },
      ],
    };
  }

  // Default Query: Bilancio generale
  return {
    kind: 'query',
    raw,
    title: `Bilancio ${yearFilter === 'all' ? 'globale' : yearFilter}`,
    answer: `Incassato reale ${fmtEur(totalPaid)}, costi ${fmtEur(totalCosts)}, utile netto in cassa ${fmtEur(netCash)}.`,
    highlights: [
      { label: 'Incassato', value: fmtEur(totalPaid), tone: 'emerald' },
      { label: 'Da incassare', value: `+${fmtEur(totalRem)}`, tone: 'red' },
      { label: 'Costi', value: fmtEur(totalCosts), tone: 'amber' },
      { label: 'Utile netto', value: fmtEur(netCash), tone: netCash >= 0 ? 'emerald' : 'red' },
      { label: 'Pattuito', value: fmtEur(totalDue), tone: 'neutral' },
    ],
  };
}

function detectSettleAction(
  raw: string,
  entries: HqEntry[]
): ParsedSettleAction | null {
  const norm = normalizeSearch(raw);

  // Must express settling an existing item, NOT creating a new sale/expense
  const hasSettleVerb =
    /\b(salda|saldato|saldati|saldata|pagato|pagati|incassato|incassati|arrivato|ricevuto)\b/.test(
      norm
    );
  const looksLikeNewItem =
    /\b(nuovo|nuova|vendut|lampad|spes|uscit|compr|acquist|abbonament|extra|altro)\b/.test(
      norm
    );

  if (!hasSettleVerb || looksLikeNewItem) return null;

  const unpaid = entries.filter(
    (e) => e.entry_type === 'income' && getRemaining(e) > 0
  );
  if (unpaid.length === 0) return null;

  const stopWords = new Set([
    'salda',
    'saldato',
    'saldati',
    'saldata',
    'pagato',
    'pagati',
    'incassato',
    'incassati',
    'arrivato',
    'ricevuto',
    'mi',
    'ha',
    'hanno',
    'il',
    'la',
    'lo',
    'i',
    'gli',
    'le',
    'video',
    'di',
    'da',
    'su',
    'per',
    'con',
    'bonifico',
    'paypal',
    'euro',
    'eur',
    'berry',
    'esse',
    'magazine',
  ]);

  const inputTokens = norm
    .split(' ')
    .filter((t) => t.length >= 3 && !stopWords.has(t) && !/^\d+$/.test(t));

  if (inputTokens.length === 0) return null;

  let bestEntry: HqEntry | null = null;
  let bestScore = 0;

  for (const e of unpaid) {
    const titleNorm = normalizeSearch(`${e.title} ${e.receipt_ref}`);
    const titleTokens = titleNorm.split(' ').filter((t) => t.length >= 2);
    let score = 0;

    for (const tok of inputTokens) {
      if (titleNorm.includes(tok)) {
        score += tok.length >= 5 ? 3 : 2;
      } else if (
        titleTokens.some((tt) => tt.startsWith(tok) || tok.startsWith(tt))
      ) {
        score += 1.5;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestEntry = e;
    }
  }

  if (!bestEntry || bestScore < 2) return null;

  const rem = getRemaining(bestEntry);

  // Check if user specified an explicit partial amount like "pagati 100€ su gta"
  const amtMatch = raw.match(/(?:€\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro|eur)?/i);
  let payAmount = rem;
  if (amtMatch) {
    const parsedNum = normalizeNumberString(amtMatch[1]);
    if (parsedNum > 0 && parsedNum < rem) {
      payAmount = round2(parsedNum);
    }
  }

  return {
    kind: 'settle',
    raw,
    confidence: bestScore >= 3 ? 'high' : 'medium',
    entry: bestEntry,
    payAmount,
    remainingBefore: rem,
    willBeFullyPaid: payAmount >= rem,
  };
}

function parseSingleCreate(raw: string, now: Date): ParsedCreateAction {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  const warnings: string[] = [];

  // 1. Extract date first so date digits don't get confused with euros
  const { date: entryDate, matchedSpan: dateSpan } = extractDate(trimmed, now);
  let workText = trimmed;
  if (dateSpan) {
    workText = workText.replace(
      new RegExp(dateSpan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
      ' '
    );
  }
  const workLower = workText.toLowerCase();

  // 2. Detect Entry Type (income vs expense)
  const expenseScoreRules: [RegExp, number][] = [
    [/^\s*-\s*\d/, 5],
    [/\b(spes[aeio]|uscit[aeo]|costo|costi|compr[a-z]+|acquist[a-z]+)\b/i, 4],
    [
      /\b(abbonament[oi]|bollo|marche\s+da\s+bollo|scatol[ae]|bobin[ae]|filament[oi]|pla|pluriball|imballagg[io]+|spedizion[ei]|tass[ae]|commission[ei]\s+(?:vinted|paypal|stripe)|hosting|dominio|benzina|cibo|cena|pranzo|caff[eè])\b/i,
      3,
    ],
    [
      /\b(adobe|premiere|after\s*effects|eleven\s*labs|elevenlabs|chatgpt|claude|canva|capcut|amazon|alibaba|scatolaperfetta|bambu|shopify\s+piano|vercel|supabase|midjourney|epidemic|artlist)\b/i,
      3,
    ],
    [/\bpagat[oaie]\s+(?:per|su|a\s+amazon|abbonamento|scatole|bobina|bollo)\b/i, 3],
  ];

  const incomeScoreRules: [RegExp, number][] = [
    [/^\s*\+\s*\d/, 5],
    [/\b(entrat[aeo]|incass[a-z]+|vendut[oaie]|vendit[ae]|guadagn[a-z]+|ricevut[oaie]|ricav[oi])\b/i, 4],
    [/\b(mi\s+ha\s+pagato|mi\s+hanno\s+pagato|bonifico\s+da|rimborso|lavoretto|consulenz[ae]|adsense|sponsor\w*|nuov[oi]\s+video|video\s+(?:berry|esse)|consegnat[oi])\b/i, 3],
    [/\b(lampad[ae]|litofani[ae])\b/i, 1.5],
  ];

  let expScore = 0;
  let incScore = 0;
  for (const [rx, w] of expenseScoreRules) {
    if (rx.test(workLower)) expScore += w;
  }
  for (const [rx, w] of incomeScoreRules) {
    if (rx.test(workLower)) incScore += w;
  }

  // Note: "lampade" + "scatole" -> scatole is expense (exp 3 vs inc 1.5 -> expense!)
  // "venduta lampada" -> inc 4 + 1.5 = 5.5 -> income!
  const entryType: HqEntryType = expScore > incScore ? 'expense' : 'income';

  // 3. Detect Project
  let project: HqProject = 'other';
  if (/\b(esse\s*magazine|essemagazine|\besse\b)\b/i.test(workLower)) {
    project = 'esse';
  } else if (/\b(berry|lavoix|la\s+voix|michela|lazaro|2°\s*canale|secondo\s+canale)\b/i.test(workLower)) {
    project = 'berry';
  } else if (
    /\b(lyto|lytoprint|lampad[ae]|litofani[ae]|stampa\s*3d|filament[oi]|bobin[ae]|pla|scatol[ae]|pluriball|imballagg[io]+|scatolaperfetta|led|bambu|nozzle|ugell[oi]|vinted)\b/i.test(
      workLower
    )
  ) {
    project = 'lyto';
  } else if (
    /\b(pr00f|proof|youtube|\byt\b|adsense|eleven\s*labs|elevenlabs|chiquita|bardellino|calvi|pannunzi|true\s*crime|voce\s+ai)\b/i.test(
      workLower
    )
  ) {
    project = 'proof';
  } else if (
    /\b(extra|altro|personale|generale|varie|freelance|amico|logo|sito|adobe|premiere|canva|capcut|chatgpt|claude|amazon|attrezzatura|rimborso)\b/i.test(
      workLower
    )
  ) {
    project = 'other';
  } else if (/\bvideo\b/i.test(workLower) && entryType === 'income') {
    project = 'berry';
  }

  // 4. Detect Channel & Fiscal Reported
  let channel =
    entryType === 'expense'
      ? 'carta'
      : project === 'lyto'
      ? 'privato'
      : project === 'proof'
      ? 'adsense'
      : 'bonifico';
  let fiscalReported = false;

  if (/\b(paypal|pp)\b/i.test(workLower)) {
    channel = 'paypal';
  } else if (/\bvinted\b/i.test(workLower)) {
    channel = 'vinted';
  } else if (/\b(ricevuta|p\.?\s*o\.?|prestazione\s+occasionale)\b/i.test(workLower)) {
    channel = 'ricevuta';
    fiscalReported = entryType === 'income';
  } else if (/\b(bonifico|sepa|banca)\b/i.test(workLower)) {
    channel = 'bonifico';
  } else if (/\b(lytoprint|sito|shopify|stripe)\b/i.test(workLower)) {
    channel = 'shopify';
  } else if (/\b(adsense|youtube)\b/i.test(workLower)) {
    channel = 'adsense';
  } else if (/\b(sponsor\w*|adv)\b/i.test(workLower)) {
    channel = 'sponsor';
  } else if (/\b(contanti|cash|a\s+mano|privato|privata|amico)\b/i.test(workLower)) {
    channel = 'privato';
  } else if (/\b(carta|revolut|postepay|amazon|alibaba|abbonamento)\b/i.test(workLower)) {
    channel = 'carta';
  }

  // 5. Extract inline material cost if explicitly provided (e.g. "costo 6€", "materiali 8€")
  let explicitMaterialCost: number | null = null;
  let cleanedForAmounts = workText;
  const matMatch = cleanedForAmounts.match(
    /\b(?:costo|costi|material[ei]|spedizione)\s*(?:di\s*)?(?:€\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro|eur)?/i
  );
  if (matMatch && entryType === 'income') {
    explicitMaterialCost = normalizeNumberString(matMatch[1]);
    cleanedForAmounts = cleanedForAmounts.replace(matMatch[0], ' ');
  }

  // 6. Extract Quantity & Amounts
  let quantity = 1;
  let unitPrice = 0;
  let amountDue = 0;
  let explicitPaid: number | null = null;

  // Partial payment pattern: "pagati 120€" / "acconto 50€"
  const partialMatch = cleanedForAmounts.match(
    /\b(?:acconto|gi[aà]\s+pagat[oi]|pagat[oi]\s+solo)\s*(?:di\s*)?(?:€\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro|eur)?/i
  );
  if (partialMatch && entryType === 'income') {
    explicitPaid = normalizeNumberString(partialMatch[1]);
    cleanedForAmounts = cleanedForAmounts.replace(partialMatch[0], ' ');
  }

  // Pattern A: "2 x 30€" or "2x150"
  const multMatch = cleanedForAmounts.match(
    /\b(\d{1,3})\s*[x×]\s*(?:€\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro|eur)?/i
  );
  if (multMatch) {
    quantity = Math.max(1, parseInt(multMatch[1], 10));
    unitPrice = normalizeNumberString(multMatch[2]);
    amountDue = round2(quantity * unitPrice);
    cleanedForAmounts = cleanedForAmounts.replace(multMatch[0], ' ');
  } else {
    // Check quantity tied to countable nouns (e.g. "2 lampade", "due lampade", "3 video", "25 scatole", "2 bobine")
    const qtyWordRegex = new RegExp(
      `\\b(\\d{1,3}|${Object.keys(NUMBER_WORDS).join('|')})\\s+(lampad[ae]|video|pz|pezz[io]|scatol[ae]|bobin[ae]|litofani[ae]|ordin[ei]|client[ei])\\b`,
      'i'
    );
    const qtyMatch = cleanedForAmounts.match(qtyWordRegex);
    let qtySpanIndex = -1;
    let qtySpanEnd = -1;
    if (qtyMatch && qtyMatch.index !== undefined) {
      const rawQ = qtyMatch[1].toLowerCase();
      quantity = NUMBER_WORDS[rawQ] ?? (parseInt(rawQ, 10) || 1);
      qtySpanIndex = qtyMatch.index;
      qtySpanEnd = qtyMatch.index + qtyMatch[1].length;
    }

    // Pattern B: "a 30€" / "da 150€" / "cad 30€" / "ciascuno 200€" (unit price!)
    const unitMatch = cleanedForAmounts.match(
      /\b(?:a|da|cad\.?|cadaun[oa]|ciascun[oa]|l['’]un[oa])\s*(?:€\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro|eur)?/i
    );
    if (unitMatch && quantity > 1) {
      unitPrice = normalizeNumberString(unitMatch[1]);
      amountDue = round2(quantity * unitPrice);
      cleanedForAmounts = cleanedForAmounts.replace(unitMatch[0], ' ');
    } else {
      // Find currency-tagged number first: "30€", "€30", "24,50 euro", "-19,90"
      const currencyMatch =
        cleanedForAmounts.match(
          /(?:^|\s)[+\-]?\s*€\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/
        ) ||
        cleanedForAmounts.match(
          /(?:^|\s)[+\-]?\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|euro|eur)\b/i
        );

      if (currencyMatch) {
        amountDue = round2(normalizeNumberString(currencyMatch[1]));
        unitPrice = round2(amountDue / quantity);
        cleanedForAmounts = cleanedForAmounts.replace(currencyMatch[0], ' ');
      } else {
        // Fallback: standalone number that isn't the quantity already matched before a noun or a year (2024-2030)
        const allNums = Array.from(
          cleanedForAmounts.matchAll(
            /(?:^|\s)[+\-]?(\d+(?:[.,]\d{1,2})?)(?=\s|$|[^a-zA-Z0-9°])/g
          )
        );
        const candidates = allNums
          .map((m) => {
            const fullIdx = m.index ?? 0;
            const numOffset = m[0].indexOf(m[1]);
            const numStart = fullIdx + (numOffset >= 0 ? numOffset : 0);
            const numEnd = numStart + m[1].length;
            return {
              full: m[0],
              val: normalizeNumberString(m[1]),
              idx: fullIdx,
              numStart,
              numEnd,
            };
          })
          .filter((c) => {
            if (isNaN(c.val) || c.val <= 0) return false;
            if (c.val >= 2024 && c.val <= 2030 && Number.isInteger(c.val)) return false;
            // Exclude the exact quantity token before a countable noun (e.g., "1 lampada", "2 video")
            if (qtySpanIndex >= 0 && c.numStart >= qtySpanIndex && c.numEnd <= qtySpanEnd) {
              return false;
            }
            return true;
          });

        if (candidates.length > 0) {
          const picked = candidates[candidates.length - 1];
          amountDue = round2(picked.val);
          unitPrice = round2(amountDue / quantity);
          cleanedForAmounts =
            cleanedForAmounts.slice(0, picked.idx) +
            ' ' +
            cleanedForAmounts.slice(picked.idx + picked.full.length);
        }
      }
    }
  }

  // Smart fallback prices if user didn't write an amount
  if (amountDue === 0) {
    if (entryType === 'income' && project === 'lyto' && /\blampad[ae]\b/i.test(workLower)) {
      unitPrice = 30;
      amountDue = round2(30 * quantity);
      warnings.push('Prezzo non indicato: stimato 30 €/lampada (modifica se diverso)');
    } else if (entryType === 'income' && project === 'berry') {
      unitPrice = 150;
      amountDue = round2(150 * quantity);
      warnings.push('Importo non indicato: applicata tariffa Berry 150 €/video');
    } else if (entryType === 'income' && project === 'esse') {
      unitPrice = 200;
      amountDue = round2(200 * quantity);
      warnings.push('Importo non indicato: applicata tariffa Esse 200 €/video');
    } else {
      warnings.push('Importo non rilevato: inseriscilo prima di salvare');
    }
  }

  // 7. Determine Status & Amount Paid
  let status: HqEntryStatus;
  let amountPaid: number;

  if (entryType === 'expense') {
    status = 'paid';
    amountPaid = amountDue;
  } else if (explicitPaid !== null) {
    amountPaid = Math.min(amountDue, explicitPaid);
    status = amountPaid >= amountDue ? 'paid' : amountPaid > 0 ? 'partial' : 'unpaid';
  } else if (/\b(prova|gratis|omaggio|trial)\b/i.test(workLower)) {
    status = 'trial';
    amountDue = 0;
    unitPrice = 0;
    amountPaid = 0;
  } else if (
    /\b(da\s+saldare|da\s+pagare|in\s+sospeso|in\s+attesa|non\s+pagat[oaie]|non\s+saldat[oaie]|da\s+incassare|consegnat[oaie]|nuov[oi]\s+video)\b/i.test(
      workLower
    )
  ) {
    status = 'unpaid';
    amountPaid = 0;
  } else if (
    /\b(saldat[oaie]|pagat[oaie]|incassat[oaie]|ricevut[oaie]|vendut[oaie]|vendit[ae]|gi[aà]\s+pagat[oaie]|arrivato)\b/i.test(
      workLower
    )
  ) {
    status = 'paid';
    amountPaid = amountDue;
  } else if (project === 'berry' || project === 'esse') {
    // Berry / Esse videos default to unpaid unless explicitly stated as paid/incassato
    status = 'unpaid';
    amountPaid = 0;
  } else {
    status = 'paid';
    amountPaid = amountDue;
  }

  // 8. Material cost for LYTO income
  const materialCost =
    entryType === 'income'
      ? explicitMaterialCost !== null
        ? explicitMaterialCost
        : project === 'lyto' && /\blampad[ae]\b/i.test(workLower)
        ? round2(6 * quantity)
        : 0
      : 0;

  // 9. Build a clean, readable Title
  let title = cleanedForAmounts
    .replace(
      /\b(ho|aggiungi|segna|registra|inserisci|metti|nuovo|nuova|entrata|entrate|uscita|uscite|spesa|spese|speso|spesi|incasso|incassato|incassati|vendita|venduto|venduta|vendute|venduti|comprato|comprati|comprate|acquistato|acquisto|da\s+saldare|da\s+pagare|in\s+sospeso|in\s+attesa|non\s+pagato|gi[aà]\s+pagato|saldato|saldati|pagato|pagati|con\s+bonifico|su\s+paypal|su\s+vinted|con\s+carta|in\s+contanti|bonifico|paypal|vinted|ricevuta\s*p\.?o\.?|ricevuta|carta|contanti|cash|privato|privata|extra|altro)\b/gi,
      ' '
    )
    .replace(/^\s*(?:di|per|da|su|a|il|la|lo|i|gli|le|un|una|uno|del|della|dei|delle)\b/i, ' ')
    .replace(/\s+(?:di|per|da|su|a|con|in)\s*$/i, ' ')
    .replace(/[+\-€]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title || title.length < 2) {
    if (entryType === 'expense') {
      title =
        project === 'lyto'
          ? 'Spesa LYTO 3D'
          : project === 'proof'
          ? 'Spesa PR00F'
          : project === 'berry'
          ? 'Spesa Berry'
          : 'Spesa Extra';
    } else {
      title =
        project === 'lyto'
          ? quantity > 1
            ? `${quantity} Lampade LYTO`
            : 'Lampada LYTO'
          : project === 'berry'
          ? quantity > 1
            ? `${quantity} Video Berry`
            : 'Video Berry'
          : project === 'esse'
          ? quantity > 1
            ? `${quantity} Video Esse Magazine`
            : 'Video Esse Magazine'
          : project === 'proof'
          ? 'Incasso PR00F YouTube'
          : 'Entrata Extra';
    }
  } else {
    title = title.charAt(0).toUpperCase() + title.slice(1);
  }

  // Period label from parsed date
  const dt = new Date(entryDate + 'T12:00:00');
  const periodLabel = !isNaN(dt.getTime())
    ? `${MONTH_LABELS_FULL[dt.getMonth()]} ${dt.getFullYear()}`
    : '';

  const confidence: 'high' | 'medium' | 'low' =
    amountDue > 0 && warnings.length === 0
      ? 'high'
      : amountDue > 0
      ? 'medium'
      : 'low';

  return {
    kind: 'create',
    raw: trimmed,
    confidence,
    warnings,
    payload: {
      project,
      entry_type: entryType,
      title,
      period_label: periodLabel,
      entry_date: entryDate,
      quantity,
      unit_price: unitPrice,
      amount_due: amountDue,
      amount_paid: amountPaid,
      material_cost: materialCost,
      status,
      channel,
      receipt_ref: channel === 'paypal' ? 'PayPal' : '',
      fiscal_reported: fiscalReported,
      notes: '',
    },
  };
}

/**
 * Deterministic local parser — zero AI API calls.
 * Supports single or multi-line / semicolon-separated Italian commands,
 * settling existing unpaid items, and quick balance queries.
 */
export function parseBotInput(
  input: string,
  entries: HqEntry[],
  yearFilter: string = '2026',
  now: Date = new Date()
): BotParsedAction[] {
  const cleaned = input.trim();
  if (!cleaned) return [];

  // Split by newlines or semicolons for batch entry
  const segments = cleaned
    .split(/[\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return segments.map((seg) => {
    const query = detectQuery(seg, entries, yearFilter);
    if (query) return query;

    const settle = detectSettleAction(seg, entries);
    if (settle) return settle;

    return parseSingleCreate(seg, now);
  });
}
