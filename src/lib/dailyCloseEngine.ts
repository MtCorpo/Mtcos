import { APP_LEDGER_BOOKS, computeAppBalanceSheet } from './appBalanceEngine';
import { syncChecksumHex } from './crypto';
import type {
  BusinessDocLinkRecord,
  BusinessPlanVerification,
  CryptoAssetModem,
  DailyCloseSnapshot,
  EntityDefinition,
  GlobalAgentDocument,
  InvoiceRecord,
  JurisdictionRuleRecord,
  LedgerEntry,
  TokenDropCampaign,
} from '../types/mtc';

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Deterministic offline/instant baseline verification for a business plan / project link. */
export function runDeterministicBizPlanCheck(
  doc: Pick<BusinessDocLinkRecord, 'title' | 'url' | 'category' | 'excerpt' | 'notes'>,
  checkedBy = 'MTC BIZPLAN AI (Rule Check)',
): BusinessPlanVerification {
  const blob = `${doc.title}\n${doc.excerpt}\n${doc.notes}`.toLowerCase();
  const strengths: string[] = [];
  const gaps: string[] = [];
  let score = 42;

  if (doc.url && /^https?:\/\//i.test(doc.url.trim())) {
    score += 6;
    strengths.push('Aktywny link źródłowy (HTTP/HTTPS / Google Drive).');
  } else {
    gaps.push('Brak poprawnego linku URL do dokumentacji lub folderu źródłowego.');
  }

  if (doc.excerpt.trim().length >= 160) {
    score += 10;
    strengths.push('Wystarczający opis merytoryczny do wstępnej oceny modelu.');
  } else {
    gaps.push('Zbyt krótki opis treści — wczytaj tekst z Google Drive lub uzupełnij streszczenie (min. 160 znaków).');
  }

  if (/(przychod|revenue|marż|margin|subskryp|saas|marketplace|b2b|b2c|prowiz|budżet|kapitał|pln|eur)/i.test(blob)) {
    score += 12;
    strengths.push('Określono model przychodowy / elementy finansowe.');
  } else {
    gaps.push('Brak wyraźnego modelu przychodowego, waluty lub założeń marżowych.');
  }

  if (/(rodo|gdpr|cites|mica|dac8|mdr|gis|efsa|ce |aml|kyc|separac|regulamin|podatk|cit|pit|vat|prawn)/i.test(blob)) {
    score += 12;
    strengths.push('Uwzględniono wymogi prawno-regulacyjne lub podatkowe.');
  } else {
    gaps.push('Brak sekcji zgodności prawnej/podatkowej (RODO, separacja podmiotów, MiCA/CITES/GIS).');
  }

  if (/(harmonogram|q1|q2|q3|q4|kamie|milestone|etap|wdroż|pilota|test|2026|2027|2028)/i.test(blob)) {
    score += 9;
    strengths.push('Wskazano horyzont czasowy, pilotaż lub etapy wdrożenia.');
  } else {
    gaps.push('Dodaj harmonogram 30/60/90 dni i mierzalne kamienie milowe.');
  }

  if (/(klient|partner|zoo|klub|federac|dostawc|rynek|market|odbiorc)/i.test(blob)) {
    score += 9;
    strengths.push('Zdefiniowano grupę docelową, klientów lub partnerów strategicznych.');
  } else {
    gaps.push('Doprecyzuj grupę docelową i kanały pozyskania klientów/partnerów.');
  }

  // Risk penalty for ungrounded medical/return guarantees
  if (/(gwarantowan[yeao] zysk|100% zwrot|pewny zysk|bez ryzyka|gwarancja wyleczenia)/i.test(blob)) {
    score -= 35;
    gaps.push('KRYTYCZNE: wykryto sformułowanie o gwarantowanym zysku lub wyleczeniu — usuń ze względów KNF/UOKiK/MiCA.');
  }

  score = Math.max(0, Math.min(100, score));
  const verdict: BusinessPlanVerification['verdict'] =
    score >= 80 && !gaps.some((g) => g.startsWith('KRYTYCZNE'))
      ? 'ready'
      : score >= 55 && !gaps.some((g) => g.startsWith('KRYTYCZNE'))
        ? 'needs_revision'
        : 'high_risk';

  const summary =
    verdict === 'ready'
      ? `Dokument gotowy do kolejnego etapu (${score}/100). Zalecana finalna weryfikacja przez specjalistę branżowego / MTC MECENAS AI.`
      : verdict === 'needs_revision'
        ? `Dokument wymaga uzupełnień (${score}/100) — znaleziono ${gaps.length} obszar(y) do doprecyzowania przed wdrożeniem.`
        : `Wysokie ryzyko lub istotne braki (${score}/100) — usuń uwagi krytyczne i uzupełnij dane przed realizacją.`;

  return {
    score,
    verdict,
    mode: 'rule_check',
    summary,
    strengths,
    gaps,
    checkedAt: new Date().toISOString(),
    checkedBy,
  };
}

/** Merge live Gemini mtc_bizplan_ai text into a BusinessPlanVerification record. */
export function mergeAiBizPlanVerification(
  base: BusinessPlanVerification,
  aiText: string,
  model: string,
  checkedBy: string,
): BusinessPlanVerification {
  let score = base.score;
  let verdict = base.verdict;
  const headerMatch = aiText.match(/SCORE:\s*(\d{1,3})\s*\|\s*VERDICT:\s*(READY|NEEDS_REVISION|HIGH_RISK)/i);
  if (headerMatch) {
    const parsedScore = Number(headerMatch[1]);
    if (Number.isFinite(parsedScore)) {
      score = Math.max(0, Math.min(100, parsedScore));
    }
    const rawVerdict = headerMatch[2].toUpperCase();
    if (rawVerdict === 'READY') verdict = 'ready';
    else if (rawVerdict === 'HIGH_RISK') verdict = 'high_risk';
    else verdict = 'needs_revision';
  }
  const cleanLines = aiText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^SCORE:/i.test(l));
  const summary = cleanLines.slice(0, 2).join(' ').replace(/[*#`]/g, '').slice(0, 260) || base.summary;

  return {
    ...base,
    score,
    verdict,
    mode: 'bizplan_ai',
    summary,
    checkedAt: new Date().toISOString(),
    checkedBy,
    model,
    fullReport: aiText,
  };
}

export interface BuildDailyCloseInput {
  entities: EntityDefinition[];
  ledgerEntries: LedgerEntry[];
  invoices: InvoiceRecord[];
  cryptoModems: CryptoAssetModem[];
  dropCampaigns: TokenDropCampaign[];
  jurisdictions: JurisdictionRuleRecord[];
  globalDocuments: GlobalAgentDocument[];
  businessDocs: BusinessDocLinkRecord[];
  generatedBy: string;
  aiExecutiveSummary?: string;
  aiModel?: string;
  dateKey?: string;
}

/**
 * Generates an immutable SHA-256 checksummed End-of-Day Consolidated Balance,
 * Crypto Modems & Global Legal-Tax Systematics snapshot synchronized across
 * all 5 legal entities and both isolated sport apps (MK AI SPORT / MTC KROPELKA).
 */
export function buildDailyCloseSnapshot(input: BuildDailyCloseInput): DailyCloseSnapshot {
  const now = new Date();
  const dateKey = input.dateKey ?? now.toISOString().slice(0, 10);
  const generatedAt = now.toISOString();

  const activeEntries = input.ledgerEntries.filter((e) => e.status !== 'rejected');
  let totalRev = 0;
  let totalCosts = 0;
  let vatOut = 0;
  let vatIn = 0;

  for (const e of activeEntries) {
    if (e.type === 'revenue' || e.type === 'receivable') {
      totalRev += e.netPln;
      vatOut += e.vatPln;
    } else if (
      e.type === 'cost' ||
      e.type === 'payable' ||
      e.type === 'conservation_share' ||
      e.type === 'intercompany'
    ) {
      totalCosts += e.netPln;
      vatIn += e.vatPln;
    }
  }

  const appSheets = APP_LEDGER_BOOKS.map((book) =>
    computeAppBalanceSheet(book, input.ledgerEntries, input.invoices),
  );
  const balancedAppBooks = appSheets.filter((s) => s.isBalanced).length;
  const totalSportAssetsPln = r2(appSheets.reduce((sum, s) => sum + s.totalAssetsPln, 0));

  const cryptoModemsConfigured = input.cryptoModems.filter((m) => m.status !== 'not_deployed').length;
  const activeDrops = input.dropCampaigns.filter((d) => d.status !== 'cancelled');
  const plannedDropsValuePln = r2(activeDrops.reduce((sum, d) => sum + d.estimatedValuePln, 0));

  const jurisdictionsCompliant = input.jurisdictions.filter((j) => j.status === 'compliant').length;
  const pendingMecenasDocs = input.globalDocuments.filter(
    (d) =>
      d.status === 'draft' ||
      d.status === 'awaiting_approval' ||
      d.legalReview?.status === 'blocked',
  ).length;
  const verifiedBizPlans = input.businessDocs.filter(
    (d) => d.status === 'verified' || d.verification?.verdict === 'ready',
  ).length;

  const entityLines = input.entities.map((ent) => {
    const entEntries = activeEntries.filter((e) => e.entityId === ent.id && !e.appId);
    const rev = r2(
      entEntries
        .filter((e) => e.type === 'revenue' || e.type === 'receivable')
        .reduce((s, e) => s + e.netPln, 0),
    );
    const cost = r2(
      entEntries
        .filter((e) => e.type === 'cost' || e.type === 'payable' || e.type === 'conservation_share')
        .reduce((s, e) => s + e.netPln, 0),
    );
    return `| ${ent.name} (${ent.shortCode}) | ${ent.taxId} | ${entEntries.length} | ${rev.toFixed(2)} PLN | ${cost.toFixed(2)} PLN | ${r2(rev - cost).toFixed(2)} PLN |`;
  });

  const sportLines = appSheets.map(
    (s) =>
      `| ${s.book.name} (${s.book.accountPrefix}) | ${s.entryCount} | ${s.revenueNetPln.toFixed(2)} PLN | ${s.costsNetPln.toFixed(2)} PLN | ${s.totalAssetsPln.toFixed(2)} PLN | ${s.totalLiabilitiesAndEquityPln.toFixed(2)} PLN | ${s.isBalanced ? 'OK (Δ 0.00)' : `BŁĄD (Δ ${s.balanceDeltaPln.toFixed(2)})`} |`,
  );

  const modemLines = input.cryptoModems.map(
    (m) =>
      `| ${m.ticker} | ${m.displayName} | ${m.role === 'primary_token' ? 'Token główny' : 'Memecoin'} | ${m.status} | ${m.targetChain} | ${m.publicContractAddress || '— (przed emisją)'} | ${m.secretEnvRef} |`,
  );

  const jurLines = input.jurisdictions.map(
    (j) =>
      `| ${j.code} | ${j.countryOrBloc} | ${j.authority} | ${j.status} | ${j.accountReadiness} | ${j.lastVerifiedAt} | ${j.nextReviewDate} |`,
  );

  const checksum = syncChecksumHex(
    `${dateKey}|${r2(totalRev)}|${r2(totalCosts)}|${totalSportAssetsPln}|${plannedDropsValuePln}|${jurisdictionsCompliant}|${activeEntries.length}`,
  );

  const markdownReport = [
    `# MTC OS — Dzienny Bilans, Krypto i Systematyka Prawno-Podatkowa (${dateKey})`,
    '',
    `- **Wygenerowano:** ${generatedAt}`,
    `- **Operator / Agent:** ${input.generatedBy}`,
    `- **Suma kontrolna (checksum):** \`${checksum}\``,
    `- **Charakter dokumentu:** Zestawienie operacyjne do archiwizacji w Google Drive i weryfikacji z licencjonowanym księgowym, doradcą podatkowym i radcą prawnym. System nie wykonuje automatycznych przelewów bankowych ani transakcji on-chain.`,
    '',
    '## 1. Podsumowanie skonsolidowane (5 podmiotów + 2 aplikacje sportowe)',
    `- Łączne przychody netto (bez odrzuconych): **${r2(totalRev).toFixed(2)} PLN**`,
    `- Łączne koszty i udziały netto: **${r2(totalCosts).toFixed(2)} PLN**`,
    `- Wynik operacyjny netto: **${r2(totalRev - totalCosts).toFixed(2)} PLN**`,
    `- Saldo VAT (należny − naliczony): **${r2(vatOut - vatIn).toFixed(2)} PLN**`,
    `- Zbilansowane księgi aplikacji (Wn = Ma): **${balancedAppBooks}/${appSheets.length}** (suma aktywów sport: **${totalSportAssetsPln.toFixed(2)} PLN**)`,
    `- Dokumenty w kolejce MTC MECENAS AI: **${pendingMecenasDocs}**`,
    `- Zweryfikowane biznesplany / linki: **${verifiedBizPlans}/${input.businessDocs.length}**`,
    '',
    '## 2. Księgi 5 podmiotów prawnych MTC Grupa',
    '| Podmiot | NIP | Zapisy | Przychody netto | Koszty netto | Wynik netto |',
    '|---|---|---:|---:|---:|---:|',
    ...entityLines,
    '',
    '## 3. Odrębne bilanse aplikacji (podwójny zapis Aktywa = Pasywa)',
    '| Aplikacja | Zapisy | Przychody netto | Koszty netto | Aktywa | Pasywa | Równowaga |',
    '|---|---:|---:|---:|---:|---:|---|',
    ...sportLines,
    '',
    '## 4. Modemy kryptowalutowe ($MTCtoken + 7 memecoinów) — brak kluczy prywatnych',
    `- Skonfigurowane / wdrożone: **${cryptoModemsConfigured}/${input.cryptoModems.length}**`,
    `- Planowane dropy / pule ZOO: **${activeDrops.length}** (szacowana wycena: **${plannedDropsValuePln.toFixed(2)} PLN**)`,
    '',
    '| Ticker | Nazwa | Typ | Status | Sieć docelowa | Kontrakt publiczny | Ref. zmiennej env |',
    '|---|---|---|---|---|---|---|',
    ...modemLines,
    '',
    '## 5. Systematyka prawno-finansowo-podatkowa (Global Watch)',
    `- Jurysdykcje zgodne / aktualne: **${jurisdictionsCompliant}/${input.jurisdictions.length}**`,
    '',
    '| Kod | Jurysdykcja | Organ | Status | Gotowość kont | Ostatni przegląd | Następny |',
    '|---|---|---|---|---|---|---|',
    ...jurLines,
    ...(input.aiExecutiveSummary
      ? [
          '',
          `## 6. Komentarz dzienny AI (${input.aiModel ?? 'MTC DAILY CLOSE AI'})`,
          input.aiExecutiveSummary,
        ]
      : []),
    '',
    '---',
    '_Wygenerowano przez MTC Control OS · Wymaga akceptacji zarządu oraz weryfikacji specjalistów przed wiążącymi zgłoszeniami podatkowymi lub prawnymi._',
  ].join('\n');

  return {
    id: `dclose-${dateKey}-${now.getTime().toString(36)}`,
    dateKey,
    generatedAt,
    generatedBy: input.generatedBy,
    checksum,
    entityCount: input.entities.length,
    appBookCount: appSheets.length,
    balancedAppBooks,
    totalRevenueNetPln: r2(totalRev),
    totalCostsNetPln: r2(totalCosts),
    totalVatNetPln: r2(vatOut - vatIn),
    totalSportAssetsPln,
    cryptoModemsTotal: input.cryptoModems.length,
    cryptoModemsConfigured,
    plannedDropsCount: activeDrops.length,
    plannedDropsValuePln,
    jurisdictionsCompliant,
    jurisdictionsTotal: input.jurisdictions.length,
    pendingMecenasDocs,
    verifiedBizPlans,
    totalBizPlans: input.businessDocs.length,
    aiExecutiveSummary: input.aiExecutiveSummary,
    aiModel: input.aiModel,
    markdownReport,
  };
}
