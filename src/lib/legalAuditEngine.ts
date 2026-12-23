import type {
  AuditResponseEntry,
  EntityScope,
  GlobalAgentDocument,
  LegalOperatingStage,
  LegalReviewRecord,
  SiteContentRecord,
} from '../types/mtc';

export interface DeterministicAuditInput {
  title: string;
  content: string;
  entityId: EntityScope;
  appId?: string;
  docType?: string;
  isBinding?: boolean;
  legalStage?: LegalOperatingStage;
  operatorResponses?: AuditResponseEntry[];
  siteContents?: SiteContentRecord[];
}

export type PreRegDraftKind = 'nda_strict' | 'preliminary_ndg' | 'loi_protected';

export interface PreRegDraftParams {
  kind: PreRegDraftKind;
  founderName: string;
  founderCity: string;
  founderContact: string;
  counterpartyName: string;
  counterpartyAddressOrId: string;
  projectTitle: string;
  entityLabel: string;
  penaltyPln: number;
  confidentialityYears: number;
  nonCircumventionMonths: number;
  plannedDealValuePln?: number;
  legalStage: LegalOperatingStage;
  customScopeNote?: string;
}

const HARD_BLOCK_PATTERNS: { regex: RegExp; reasonPl: string; scope?: 'all' | 'dillo' | 'med' | 'sport' }[] = [
  {
    regex: /własnoś[cć]\s+(żywego\s+)?zwierz|przeniesienie\s+własności\s+krokodyl|sprzedaż\s+żywego\s+gada/i,
    reasonPl: 'Naruszenie polityki DilloCrocodillo: wykryto zapis sugerujący własność lub sprzedaż żywego zwierzęcia.',
    scope: 'dillo',
  },
  {
    regex: /wypuszczeni[ae]\s+do\s+(natury|środowiska)|nieautoryzowan[ae]\s+reintrodukcj/i,
    reasonPl: 'Uwaga krytyczna CITES: zweryfikuj czy tekst nie dopuszcza nieautoryzowanego wprowadzania gatunku do środowiska (użyj wyraźnego zakazu).',
    scope: 'dillo',
  },
  {
    regex: /gwarancja\s+wyleczenia|leczy\s+chorob|zastępuje\s+lekarza/i,
    reasonPl: 'Niedozwolone oświadczenie medyczne/zdrowotne (EFSA / EU MDR).',
    scope: 'all',
  },
  {
    regex: /przelew\s+automatyczny\s+bez\s+zgody|bezwarunkowe\s+poręczenie\s+holdingu/i,
    reasonPl: 'Naruszenie zasady separacji podmiotów i blokady autoryzacji finansowej MTC OS.',
    scope: 'all',
  },
];

function recalculateWithResponses(
  passedChecks: string[],
  rawWarnings: string[],
  blockers: string[],
  operatorResponses: AuditResponseEntry[] = [],
  legalStage: LegalOperatingStage = 'unregistered_ndg',
): Pick<
  LegalReviewRecord,
  'status' | 'score' | 'summary' | 'passedChecks' | 'warnings' | 'blockers' | 'resolvedWarnings' | 'operatorResponses' | 'legalStageUsed'
> {
  const resolvedSet = new Set<string>();
  const resolvedWarnings: string[] = [];

  for (const r of operatorResponses) {
    if (!r.resolvesTarget) continue;
    if (r.targetKind === 'warning') {
      resolvedSet.add(r.targetItem);
    } else if (r.targetKind === 'general' && r.reasonCode === 'ndg_no_nip_krs') {
      // Automatically resolves formal NIP/KRS warnings under NDG
      for (const w of rawWarnings) {
        if (/nip|krs|regon|separacj|rejestrow/i.test(w)) {
          resolvedSet.add(w);
        }
      }
    }
  }

  const remainingWarnings: string[] = [];
  for (const w of rawWarnings) {
    if (resolvedSet.has(w)) {
      resolvedWarnings.push(w);
    } else {
      remainingWarnings.push(w);
    }
  }

  const extraPassed =
    resolvedWarnings.length > 0
      ? [
          ...passedChecks,
          `Wyjaśnienia operatora (${resolvedWarnings.length} pkt uwzględnionych w trybie ${
            legalStage === 'unregistered_ndg'
              ? 'NDG — działalność nierejestrowana'
              : legalStage === 'jdg_ceidg'
                ? 'JDG CEIDG'
                : '1-os. Sp. z o.o.'
          }).`,
        ]
      : passedChecks;

  const penalty = blockers.length * 35 + remainingWarnings.length * 12;
  const score = Math.max(0, Math.min(100, 100 - penalty));
  const status: LegalReviewRecord['status'] =
    blockers.length > 0 ? 'blocked' : remainingWarnings.length > 0 ? 'warnings' : 'passed';

  const summary =
    status === 'blocked'
      ? `ZABLOKOWANY — wykryto ${blockers.length} krytycznych naruszeń i ${remainingWarnings.length} uwag. Popraw treść przed autoryzacją.`
      : status === 'warnings'
        ? `WARUNKOWO OK — brak blokad krytycznych, ${remainingWarnings.length} otwartych uwag${
            resolvedWarnings.length > 0 ? ` (${resolvedWarnings.length} wyjaśnionych)` : ''
          }.`
        : `ZGODNY — przeszedł ${extraPassed.length} kontroli zgodności MTC MECENAS AI${
            legalStage === 'unregistered_ndg' ? ' (tryb NDG bez wymogu NIP/KRS)' : ''
          }.`;

  return {
    status,
    score,
    summary,
    passedChecks: extraPassed,
    warnings: remainingWarnings,
    blockers,
    resolvedWarnings,
    operatorResponses,
    legalStageUsed: legalStage,
  };
}

export function runDeterministicLegalCheck(input: DeterministicAuditInput): LegalReviewRecord {
  const legalStage: LegalOperatingStage = input.legalStage ?? 'unregistered_ndg';
  const isNdg = legalStage === 'unregistered_ndg';
  const fullText = `${input.title}\n${input.content}`;
  const lower = fullText.toLowerCase();
  const isDillo = input.entityId === 'dillocrocodillo' || /dillo|krokodyl|cites|zoo|sanktuarium/i.test(fullText);
  const isMed = input.entityId === 'micro-med' || /mdr|cannabis|medyczn/i.test(fullText);
  const isSport =
    input.appId === 'app-mk-ai-sport' ||
    input.appId === 'app-kropelka-sport' ||
    /mk ai sport|mtc kropelka|global sport|izotonik|protein|odżywk|suplement/i.test(fullText);
  const isPreRegProtective =
    input.docType === 'nda' ||
    input.docType === 'preliminary_agreement' ||
    input.docType === 'loi' ||
    /poufnoś|nda|przedumow|przedwstępn|list intencyjny/i.test(lower);
  const isLoiOrContract =
    isPreRegProtective ||
    input.docType === 'contract_draft' ||
    input.docType === 'partnership_application' ||
    Boolean(input.isBinding);

  const passedChecks: string[] = [];
  const warnings: string[] = [];
  const blockers: string[] = [];

  // 1. Hard-block risky clauses (never bypassable by operator responses)
  for (const pat of HARD_BLOCK_PATTERNS) {
    if (pat.scope === 'dillo' && !isDillo) continue;
    if (pat.scope === 'med' && !isMed) continue;
    if (pat.scope === 'sport' && !isSport) continue;
    const match = fullText.match(pat.regex);
    if (match && match.index !== undefined) {
      const ctx = fullText.slice(Math.max(0, match.index - 45), match.index + match[0].length).toLowerCase();
      const isNegated = /(zakaz|nie\s+przenosi|nie\s+stanowi|brak\s+prawa|wyłącza|bez\s+obrotu|zero\s+)/i.test(ctx);
      if (!isNegated) {
        blockers.push(pat.reasonPl);
      }
    }
  }

  // 2. Minimum content length
  if (input.content.trim().length < 80) {
    blockers.push('Treść dokumentu jest zbyt krótka (< 80 znaków) do rzetelnej weryfikacji prawnej.');
  } else {
    passedChecks.push('Kompletność minimalna treści dokumentu.');
  }

  // 3. Legal identification / Entity separation (NDG-aware!)
  if (isNdg) {
    const hasNdgMarker =
      /nierejestrowan|art\.\s*5|osoba\s+fizyczn|warunek\s+zawieszając|przed\s+rejestracj|ceidg|sp\.\s*z\s*o\.o\.|separacj|wyłączenie\s+odpowiedzialności/i.test(
        lower,
      );
    if (hasNdgMarker) {
      passedChecks.push(
        'Tryb NDG (art. 5 Prawo przedsiębiorców): brak NIP/KRS jest w pełni legalny na etapie przed-rejestracyjnym — wykryto właściwe oznaczenie osoby fizycznej / warunku zawieszającego.',
      );
    } else if (isLoiOrContract) {
      warnings.push(
        'Tryb NDG (brak wymogu NIP/KRS): dopisz oznaczenie, że strona działa jako osoba fizyczna w ramach działalności nierejestrowanej (art. 5 Prawo przedsiębiorców) z zastrzeżeniem rejestracji JDG/Sp. z o.o. po przekroczeniu progu.',
      );
    }
    // Check if document mentions invoicing VAT or regulated activity without condition precedent
    if (
      /(faktur[aęy]\s+vat|vat-ue|koncesj|bdo|emisj[aęi]\s+publiczn)/i.test(lower) &&
      !/(warunek\s+zawieszając|po\s+rejestracji|przed\s+rozpoczęciem|do\s+czasu\s+wpisu)/i.test(lower)
    ) {
      warnings.push(
        'Tryb NDG: dokument wspomina o VAT-UE / działalności regulowanej / emisji — dodaj warunek zawieszający, że realizacja nastąpi dopiero po rejestracji JDG lub 1-os. Sp. z o.o.',
      );
    }
  } else {
    if (/separacj|odrębna\s+księga|odrębny\s+podmiot|nip|krs|wyłączenie\s+odpowiedzialności/i.test(lower)) {
      passedChecks.push('Obecna klauzula separacji podmiotów lub identyfikacji rejestrowej (NIP/KRS).');
    } else if (isLoiOrContract) {
      warnings.push('Brak jawnej klauzuli separacji prawno-księgowej podmiotu i wyłączenia odpowiedzialności bilansowej MTC OS.');
    }
  }

  // 3b. Confidentiality & penalty check for NDA / preliminary agreements
  if (input.docType === 'nda' || input.docType === 'preliminary_agreement') {
    if (/poufnoś|tajemnic|nda/i.test(lower)) {
      passedChecks.push('Zawiera klauzulę poufności (ochrona know-how, kodu i projektów).');
    } else {
      warnings.push('Dokument przed-rejestracyjny: brak wyraźnej definicji Informacji Poufnych i okresu poufności.');
    }
    if (/kar[aęy]\s+umown|art\.\s*483|odszkodowani/i.test(lower)) {
      passedChecks.push('Zawiera zabezpieczenie finansowe (kara umowna — art. 483 KC / odszkodowanie uzupełniające).');
    } else {
      warnings.push('Zalecane dodanie kary umownej (art. 483 KC) i prawa do odszkodowania uzupełniającego (art. 484 § 1 KC) za naruszenie poufności lub obejście projektu.');
    }
  }

  // 4. Draft / human authorization guardrail
  if (/projekt|szkic|do\s+autoryzacji|niewiążący|non-binding|wymaga\s+autoryzacji|pisemnej\s+zgody|do\s+weryfikacji/i.test(lower)) {
    passedChecks.push('Oznaczenie statusu projektu / wymogu autoryzacji przed związaniem stron.');
  } else if (isLoiOrContract) {
    warnings.push('Zalecane dopisanie klauzuli, że dokument staje się wiążący dopiero po autoryzacji i podpisie uprawnionego reprezentanta.');
  }

  // 5. RODO / GDPR check when personal/beta/marketing data appears
  if (/tester|beta|uczestnik|dane\s+osobowe|telemetri|kontakt|e-mail|sponsor|ambasador/i.test(lower)) {
    if (/rodo|gdpr|polityk[aęi]\s+prywatności|zgod[aey]\s+na\s+przetwarzanie/i.test(lower)) {
      passedChecks.push('Wykryto odniesienie do RODO / Polityki Prywatności.');
    } else {
      warnings.push('Dokument obejmuje dane uczestników/kontaktów — dodaj odwołanie do centralnej Polityki Prywatności (RODO) z MTC OS.');
    }
  }

  // 6. DilloCrocodillo CITES compliance
  if (isDillo) {
    if (/cites/i.test(lower)) {
      passedChecks.push('Odniesienie do konwencji CITES (ochrona gatunków).');
    } else {
      warnings.push('DilloCrocodillo: dopisz wymóg zgodności z konwencją CITES (Załącznik I/II).');
    }
    if (/symboliczn/i.test(lower) && /(nie\s+przenosi|brak\s+własności|nie\s+stanowi\s+własności)/i.test(lower)) {
      passedChecks.push('Wyraźna klauzula adopcji symbolicznej (brak przeniesienia własności zwierzęcia).');
    } else if (/adopcj|patronat|imi[eę]/i.test(lower)) {
      warnings.push('DilloCrocodillo: dodaj jednoznaczny zapis, że adopcja ma charakter wyłącznie symboliczny i nie daje prawa własności zwierzęcia.');
    }
  }

  // 7. Sport apps GIS / EFSA / non-medical compliance
  if (isSport) {
    if (/suplement|odżywk|protein|izotonik|elektrolit|woda\s+mineraln/i.test(lower)) {
      if (/gis|efsa|haccp|iso\s*22000|informed-sport|wada/i.test(lower)) {
        passedChecks.push('Zgodność żywnościowa/suplementacyjna (GIS / EFSA / HACCP / anty-doping).');
      } else {
        warnings.push('Sport Hub (żywność/suplementy): dodaj wymóg zgłoszenia GIS, zgodności EFSA, HACCP oraz weryfikacji antydopingowej.');
      }
    }
    if (/test|pilot|klub|akademia|nawodnieni/i.test(lower)) {
      if (/dobrowoln|zgoda\s+klubu|regulamin|informacyjn|nie\s+stanowi\s+porady\s+medycznej/i.test(lower)) {
        passedChecks.push('Zastrzeżenie regulaminowe i zgoda podmiotu testowego.');
      } else {
        warnings.push('Pilotaż / MK AI SPORT: dodaj klauzulę, że plany nawodnienia mają charakter informacyjno-sportowy (nie medyczny).');
      }
    }
  }

  // 8. Micro Med EU MDR IIa
  if (isMed) {
    if (/mdr|klasy\s*iia|class\s*iia|wyrób\s+medyczny/i.test(lower)) {
      passedChecks.push('Odniesienie do reżimu EU MDR klasy IIa.');
    } else {
      warnings.push('Micro Med: dodaj wymóg dokumentacji zgodności EU MDR 2017/745 (klasa IIa).');
    }
  }

  // 9. Cross-reference with central MTC OS Legal CMS version if available
  const matchingCms = input.siteContents?.find((s) => s.entityId === input.entityId) ?? input.siteContents?.[0];
  if (matchingCms) {
    passedChecks.push(`Powiązano z centralnym regulaminem MTC OS (${matchingCms.brandName}, v${matchingCms.version}).`);
  }

  const calc = recalculateWithResponses(
    passedChecks,
    warnings,
    blockers,
    input.operatorResponses ?? [],
    legalStage,
  );

  return {
    ...calc,
    mode: 'rule_check',
    checkedAt: new Date().toISOString(),
    checkedBy: `MTC MECENAS AI (${isNdg ? 'Audyt NDG' : 'Audyt regułowy'})`,
  };
}

/**
 * Attaches an operator audit response to an existing LegalReviewRecord and deterministically
 * recalculates warnings/score (hard safety blockers remain strictly un-bypassable).
 */
export function applyAuditResponseToReview(
  existing: LegalReviewRecord,
  response: Omit<AuditResponseEntry, 'id' | 'respondedAt'>,
  legalStage: LegalOperatingStage = existing.legalStageUsed ?? 'unregistered_ndg',
): LegalReviewRecord {
  const entry: AuditResponseEntry = {
    ...response,
    id: `ares-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    respondedAt: new Date().toISOString(),
    // Never allow bypassing critical hard legal blockers via warning toggle alone
    resolvesTarget: response.targetKind === 'blocker' ? false : response.resolvesTarget,
  };

  const allResponses = [...(existing.operatorResponses ?? []), entry];
  const combinedWarnings = Array.from(
    new Set([...(existing.warnings ?? []), ...(existing.resolvedWarnings ?? [])]),
  );
  // Strip any previous auto-added explanation line to avoid duplicates
  const basePassed = (existing.passedChecks ?? []).filter(
    (p) => !p.startsWith('Wyjaśnienia operatora ('),
  );

  const calc = recalculateWithResponses(
    basePassed,
    combinedWarnings,
    existing.blockers ?? [],
    allResponses,
    legalStage,
  );

  return {
    ...existing,
    ...calc,
    checkedAt: new Date().toISOString(),
  };
}

export function mergeAiMecenasReview(
  baseCheck: LegalReviewRecord,
  aiText: string,
  model: string,
  checkedBy = 'MTC MECENAS AI (Gemini)',
): LegalReviewRecord {
  const firstLine = (aiText.split(/\r?\n/)[0] ?? '').toUpperCase();
  let aiStatus: LegalReviewRecord['status'] = baseCheck.status;
  if (firstLine.includes('BLOCKED')) aiStatus = 'blocked';
  else if (firstLine.includes('WARNINGS')) aiStatus = baseCheck.status === 'blocked' ? 'blocked' : 'warnings';
  else if (firstLine.includes('PASSED')) aiStatus = baseCheck.status === 'blocked' ? 'blocked' : baseCheck.warnings.length > 0 ? 'warnings' : 'passed';

  const score =
    aiStatus === 'blocked'
      ? Math.min(baseCheck.score, 40)
      : aiStatus === 'warnings'
        ? Math.min(Math.max(baseCheck.score, 62), 88)
        : Math.max(baseCheck.score, 92);

  return {
    ...baseCheck,
    status: aiStatus,
    mode: 'mecenas_ai',
    checkedAt: new Date().toISOString(),
    checkedBy,
    model,
    score,
    summary:
      aiStatus === 'blocked'
        ? 'Mecenas AI: WYMAGA POPRAWEK KRYTYCZNYCH przed zatwierdzeniem wniosku/umowy.'
        : aiStatus === 'warnings'
          ? 'Mecenas AI: Zgodność warunkowa — sprawdź zalecane klauzule i zastrzeżenia poniżej.'
          : 'Mecenas AI: Dokument zgodny ze standardami MTC OS — gotowy do autoryzacji zarządu.',
    fullAiAnalysis: aiText,
  };
}

export function buildMecenasContextForDoc(
  doc: GlobalAgentDocument,
  siteContents: SiteContentRecord[],
  legalStage: LegalOperatingStage = 'unregistered_ndg',
): string {
  const cms =
    siteContents.find((s) => s.entityId === doc.entityId) ??
    siteContents.find((s) => s.entityId === 'all');
  const stageText =
    legalStage === 'unregistered_ndg'
      ? 'UNREGISTERED ACTIVITY (DZIAŁALNOŚĆ NIEREJESTROWANA — art. 5 ustawy Prawo przedsiębiorców; brak NIP/REGON/KRS jest LEGALNY na etapie przed-rejestracyjnym!)'
      : legalStage === 'jdg_ceidg'
        ? 'REGISTERED JDG (CEIDG)'
        : 'SINGLE-MEMBER SP. Z O.O. (KRS)';

  const responses = doc.legalReview?.operatorResponses ?? [];
  const responsesBlock =
    responses.length > 0
      ? [
          'ODPOWIEDZI I WYJAŚNIENIA OPERATORA NA POPRZEDNI AUDYT:',
          ...responses.map(
            (r, i) =>
              `${i + 1}. [${r.reasonCode}] do "${r.targetItem}": ${r.responseText} (${r.respondedBy}, ${r.respondedAt.slice(0, 10)})`,
          ),
        ].join('\n')
      : '';

  const lines = [
    `Active Legal Stage: ${stageText}`,
    `Document Ref: ${doc.refCode}`,
    `Type: ${doc.docType} (binding=${doc.isBinding})`,
    `Entity scope: ${doc.entityId}`,
    doc.appId ? `Target App: ${doc.appId}` : '',
    doc.partnerName ? `Counterparty: ${doc.partnerName}` : '',
    doc.estimatedValuePln ? `Estimated Value: ${doc.estimatedValuePln} PLN` : '',
    doc.deadlineDate ? `Deadline: ${doc.deadlineDate}` : '',
    cms
      ? `Central Legal CMS (${cms.brandName} v${cms.version}): Separation Clause = "${cms.separationClausePl ?? 'Odrębność prawna i bilansowa podmiotów.'}" | Liability Exclusion = "${cms.liabilityExclusionPl ?? 'Brak odpowiedzialności bilansowej platformy za umowy z partnerami.'}"`
      : '',
    responsesBlock,
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Generates deterministic, structured Polish legal drafts for pre-registration stage (NDG)
 * with strict confidentiality, non-circumvention, IP retention, condition precedent, and
 * contractual penalties (art. 483-484 KC). Always marked DRAFT pending licensed counsel review.
 */
export function generatePreRegistrationLegalDraft(params: PreRegDraftParams): {
  title: string;
  docType: GlobalAgentDocument['docType'];
  isBinding: boolean;
  content: string;
} {
  const today = new Date().toISOString().slice(0, 10);
  const penaltyFmt = `${Math.max(1000, Math.round(params.penaltyPln)).toLocaleString('pl-PL')} PLN`;
  const dealFmt =
    params.plannedDealValuePln && params.plannedDealValuePln > 0
      ? `${Math.round(params.plannedDealValuePln).toLocaleString('pl-PL')} PLN`
      : 'do ustalenia w umowie przyrzeczonej';

  const founderIdent =
    params.legalStage === 'unregistered_ndg'
      ? `**${params.founderName || '[Imię i Nazwisko Twórcy]'}**, osoba fizyczna zamieszkała/działająca w miejscowości **${params.founderCity || '[Miasto]'}**, kontakt: ${params.founderContact || '[e-mail / telefon]'}, PESEL: [uzupełnić w egzemplarzu do podpisu], działająca legalnie na etapie rozwojowym w ramach **działalności nierejestrowanej** zgodnie z art. 5 ustawy z dnia 6 marca 2018 r. – Prawo przedsiębiorców (brak obowiązku posiadania NIP/REGON/KRS do czasu osiągnięcia progu ustawowego lub wejścia w działalność regulowaną), twórca projektu/platformy **${params.entityLabel}**`
      : params.legalStage === 'jdg_ceidg'
        ? `**${params.founderName || '[Nazwa JDG]'}**, przedsiębiorca wpisany do CEIDG, ${params.founderCity || '[Miasto]'}, NIP: [uzupełnić], kontakt: ${params.founderContact || '[e-mail]'}`
        : `**${params.founderName || '[Nazwa Sp. z o.o.]'}** z siedzibą w ${params.founderCity || '[Miasto]'}, KRS: [uzupełnić], NIP: [uzupełnić], kontakt: ${params.founderContact || '[e-mail]'}`;

  const cpIdent = `**${params.counterpartyName || '[Nazwa Partnera / Kontrahenta]'}**, ${params.counterpartyAddressOrId || '[adres / KRS / NIP lub dane osoby fizycznej]'}`;

  const legalDisclaimer =
    '> **PROJEKT ROBOCZY (SZKIC DO AUTORYZACJI I WERYFIKACJI PRAWNEJ)** — Niniejszy dokument został wygenerowany przez MTC MECENAS AI jako projekt do przeglądu. Staje się wiążący wyłącznie po weryfikacji przez licencjonowanego radcę prawnego/adwokata oraz pisemnym lub kwalifikowanym elektronicznym podpisie obu Stron. Uwaga do kar umownych: zgodnie z art. 484 § 2 KC sąd może miarkować karę umowną rażąco wygórowaną — kwotę należy dostosować proporcjonalnie do skali projektu i wartości ujawnianego know-how.';

  const customScope = params.customScopeNote?.trim()
    ? `\n- Dodatkowy zakres wskazany przez Strony: ${params.customScopeNote.trim()}`
    : '';

  if (params.kind === 'nda_strict') {
    return {
      title: `NDA / NCNDA (Poufność i zakaz obejścia) — ${params.projectTitle} × ${params.counterpartyName}`,
      docType: 'nda',
      isBinding: true,
      content: [
        legalDisclaimer,
        '',
        `# UMOWA O ZACHOWANIU POUFNOŚCI (NDA) I ZAKAZIE OBEJŚCIA (NCNDA)`,
        `**Miejscowość i data:** ${params.founderCity || '[Miasto]'}, ${today}`,
        '',
        '## § 1. Strony Umowy',
        `1. **Strona Ujawniająca (Twórca):** ${founderIdent}, zwana dalej **„Ujawniającym”**.`,
        `2. **Strona Otrzymująca:** ${cpIdent}, zwana dalej **„Otrzymującym”**.`,
        '',
        '## § 2. Przedmiot i definicja Informacji Poufnych',
        `1. Umowa dotyczy ochrony informacji ujawnianych w związku z rozmowami, weryfikacją, demonstracją i potencjalną współpracą przy projekcie **„${params.projectTitle}”** (obszar: ${params.entityLabel}).`,
        '2. **Informacjami Poufnymi** są wszelkie dane techniczne, biznesowe, finansowe, prawne i organizacyjne przekazane w dowolnej formie (ustnej, pisemnej, elektronicznej, podczas prezentacji demo, w plikach Google Drive), w szczególności:',
        '   - kod źródłowy, architektura systemu MTC OS, algorytmy, konfiguracje i prompty agentów AI,',
        '   - biznesplany, modele finansowe, strategie podatkowe, tokenomia przed-emisyjna ($MTCtoken i memecoiny),',
        '   - bazy partnerów, szwalni, producentów, ogrodów zoologicznych, fundacji, klubów sportowych i inwestorów,',
        `   - wzory graficzne, prototypy, harmonogramy wdrożeń oraz warunki handlowe.${customScope}`,
        '',
        '## § 3. Zobowiązania Otrzymującego i zakaz obejścia (Non-Circumvention)',
        `1. Otrzymujący zobowiązuje się zachować Informacje Poufne w ścisłej tajemnicy przez okres **${params.confidentialityYears} lat** od dnia ich ujawnienia (a w odniesieniu do tajemnicy przedsiębiorstwa — bezterminowo, dopóki zachowuje ona wartość gospodarczą).`,
        '2. Zakazuje się kopiowania, udostępniania osobom trzecim bez uprzedniej pisemnej zgody Ujawniającego, inżynierii wstecznej (reverse engineering), trenowania zewnętrznych modeli AI na materiałach Ujawniającego oraz tworzenia rozwiązań konkurencyjnych na bazie ujawnionego know-how.',
        `3. **Zakaz obejścia (Non-Circumvention):** Przez okres **${params.nonCircumventionMonths} miesięcy** od zawarcia Umowy Otrzymujący zobowiązuje się nie nawiązywać z pominięciem Ujawniającego bezpośrednich relacji handlowych, inwestycyjnych ani grantowych z podmiotami/kontaktami ujawnionymi mu przez Ujawniającego w ramach projektu.`,
        '',
        '## § 4. Wyłączność praw własności intelektualnej (IP)',
        '1. Niniejsza Umowa **nie przenosi** żadnych praw autorskich, licencji, znaków towarowych ani udziałów w projekcie na Otrzymującego.',
        '2. Na pierwsze pisemne żądanie Ujawniającego Otrzymujący w terminie 5 dni roboczych zwróci lub trwale usunie wszystkie kopie Informacji Poufnych i złoży pisemne oświadczenie o ich usunięciu.',
        '',
        '## § 5. Rygorystyczne zabezpieczenia finansowe — kara umowna (art. 483–484 KC)',
        `1. Za **każdy odrębny przypadek naruszenia** obowiązku zachowania poufności, zakazu kopiowania lub zakazu obejścia (§ 3) Otrzymujący zapłaci Ujawniającemu karę umowną w wysokości **${penaltyFmt}** w terminie 14 dni od doręczenia pisemnego wezwania do zapłaty (art. 483 § 1 Kodeksu cywilnego).`,
        '2. Kary umowne za odrębne naruszenia podlegają sumowaniu. Zapłata kary umownej nie zwalnia Otrzymującego z dalszego przestrzegania poufności ani z obowiązku usunięcia skutków naruszenia.',
        '3. **Odszkodowanie uzupełniające:** Ujawniający jest uprawniony do dochodzenia odszkodowania przewyższającego wysokość zastrzeżonej kary umownej na zasadach ogólnych (art. 484 § 1 KC), w tym utraconych korzyści i wartości utraconego know-how.',
        '4. Otrzymujący ponosi pełną odpowiedzialność za działania swoich pracowników, współpracowników, podwykonawców i doradców jak za działania własne (art. 474 KC).',
        '',
        '## § 6. Separacja, status przed-rejestracyjny (NDG) i cesja na spółkę',
        '1. Otrzymujący przyjmuje do wiadomości i akceptuje, że na dzień podpisania niniejszej Umowy Ujawniający działa na etapie rozwojowym (działalność nierejestrowana — art. 5 Prawo przedsiębiorców) bez nadanego numeru KRS/NIP dla podmiotu docelowego, co nie ogranicza ważności ani wykonalności niniejszej Umowy.',
        '2. Ujawniający zastrzega sobie prawo do jednostronnej cesji praw z niniejszej Umowy na nowo utworzoną JDG lub jednoosobową spółkę z o.o. założoną przez Ujawniającego (za pisemnym powiadomieniem Otrzymującego).',
        '3. Wyłącza się odpowiedzialność bilansową platformy demonstracyjnej za niezawarte jeszcze umowy komercyjne.',
        '',
        '## § 7. RODO i postanowienia końcowe',
        '1. Strony przetwarzają dane osobowe reprezentantów wyłącznie w celu zawarcia, wykonania i dochodzenia roszczeń z niniejszej Umowy, zgodnie z RODO (rozp. UE 2016/679) oraz centralną Polityką Prywatności MTC OS.',
        '2. Umowa podlega prawu polskiemu. Wszelkie zmiany wymagają formy pisemnej pod rygorem nieważności. Spory rozstrzyga sąd właściwy dla miejsca zamieszkania/siedziby Ujawniającego.',
        '',
        '---',
        '**Podpis Ujawniającego (po weryfikacji prawnej):** ______________________  ',
        '**Podpis Otrzymującego (po weryfikacji prawnej):** ______________________',
      ].join('\n'),
    };
  }

  if (params.kind === 'preliminary_ndg') {
    return {
      title: `Przedumowa warunkowa (NDG → JDG/Sp. z o.o.) — ${params.projectTitle} × ${params.counterpartyName}`,
      docType: 'preliminary_agreement',
      isBinding: true,
      content: [
        legalDisclaimer,
        '',
        `# UMOWA PRZEDWSTĘPNA WARUNKOWA (PRZEDUMOWA — art. 389 KC)`,
        `**Miejscowość i data:** ${params.founderCity || '[Miasto]'}, ${today}`,
        '',
        '## § 1. Strony i status prawny etapu przed-rejestracyjnego',
        `1. **Twórca / Inicjator Projektu:** ${founderIdent}.`,
        `2. **Partner:** ${cpIdent}.`,
        '3. Strony zgodnie oświadczają, że niniejsza przedumowa służy **zabezpieczeniu projektu, praw IP, poufności oraz gotowości biznesowej** przed formalną rejestracją działalności gospodarczej / jednoosobowej spółki z o.o., aby uniknąć nieuzasadnionych kosztów stałych i ryzyka regulacyjnego przed potwierdzeniem współpracy.',
        '',
        '## § 2. Cel i istotne postanowienia umowy przyrzeczonej',
        `1. Przedmiot planowanej współpracy: **${params.projectTitle}** (obszar: ${params.entityLabel}).`,
        `2. Szacowana wartość / budżet planowanej umowy przyrzeczonej: **${dealFmt}**.${customScope}`,
        '3. Strony zobowiązują się zawrzeć umowę przyrzeczoną w terminie **30 dni** od dnia spełnienia się warunku zawieszającego określonego w § 3.',
        '',
        '## § 3. Warunek zawieszający (brak naruszenia przepisów NDG)',
        '1. Rozpoczęcie odpłatnej realizacji, wystawianie faktur VAT oraz wykonywanie ewentualnych czynności regulowanych (np. koncesje, BDO, VAT-UE, dystrybucja kryptoaktywów zgodnie z MiCA) nastąpi **wyłącznie po spełnieniu warunku zawieszającego**:',
        '   a) rejestracji przez Twórcę jednoosobowej działalności gospodarczej (CEIDG) lub jednoosobowej spółki z o.o. (KRS) i przekazaniu danych rejestrowych (NIP/KRS/rachunek),',
        '   b) pozytywnej weryfikacji wymogów sektorowych (m.in. RODO, CITES/GIS/MDR jeżeli dotyczy).',
        '2. **Do momentu spełnienia warunku zawieszającego niniejsza przedumowa nie generuje przychodu należnego, nie przenosi praw IP ani nie zobowiązuje do wystawienia faktury VAT.**',
        '3. Strony zgadzają się na wstąpienie nowo utworzonej przez Twórcę JDG lub 1-os. Sp. z o.o. w prawa i obowiązki Twórcy z chwilą wpisu do właściwego rejestru (cesja automatyczna za pisemnym powiadomieniem).',
        '',
        '## § 4. Ochrona IP, ścisła poufność i zakaz obejścia',
        `1. Wszelkie informacje udostępnione w toku rozmów i testów demo objęte są ścisłą poufnością przez **${params.confidentialityYears} lat**.`,
        `2. Partner zobowiązuje się przez **${params.nonCircumventionMonths} miesięcy** nie realizować tożsamego projektu z pominięciem Twórcy przy wykorzystaniu udostępnionej dokumentacji, kodu, koncepcji lub listy kontaktów.`,
        '3. Wszelkie prawa autorskie do platformy MTC OS, kodu, agentów AI, nazw i grafik pozostają wyłącznie przy Twórcy.',
        '',
        '## § 5. Zabezpieczenia finansowe i kary umowne (art. 483–484 KC)',
        `1. W przypadku naruszenia poufności, nieuprawnionego wykorzystania IP lub obejścia Twórcy (§ 4), Partner zapłaci karę umowną w wysokości **${penaltyFmt}** za każde naruszenie (art. 483 KC) z prawem dochodzenia odszkodowania uzupełniającego (art. 484 § 1 KC).`,
        '2. W przypadku nieuzasadnionej odmowy zawarcia umowy przyrzeczonej po poniesieniu przez Twórcę uzgodnionych pisemnie kosztów rejestracji spółki/wdrożenia, strona uchylająca się zwraca udokumentowane koszty przygotowania (ujemny interes umowny — art. 390 § 1 KC).',
        '3. **Ograniczenie odpowiedzialności bilansowej:** Każda ze Stron odpowiada wyłącznie we własnym zakresie; brak solidarnej odpowiedzialności innych projektów ekosystemu MTC Grupa.',
        '',
        '## § 6. RODO i prawo właściwe',
        '1. Dane osobowe przetwarzane są zgodnie z RODO i centralną Polityką Prywatności MTC OS.',
        '2. W sprawach nieuregulowanych stosuje się Kodeks cywilny (art. 389–390, 483–484 KC). Zmiany wymagają formy pisemnej pod rygorem nieważności.',
        '',
        '---',
        '**Podpis Twórcy (NDG — projekt do weryfikacji):** ______________________  ',
        '**Podpis Partnera:** ______________________',
      ].join('\n'),
    };
  }

  // loi_protected
  return {
    title: `LOI (List intencyjny z wiążącym NDA i karą ${penaltyFmt}) — ${params.projectTitle} × ${params.counterpartyName}`,
    docType: 'loi',
    isBinding: false,
    content: [
      legalDisclaimer,
      '',
      `# LIST INTENCYJNY (LETTER OF INTENT — LOI) Z WIĄŻĄCĄ KLAUZULĄ POUFNOŚCI`,
      `**Miejscowość i data:** ${params.founderCity || '[Miasto]'}, ${today}`,
      '',
      '## 1. Strony',
      `- **Inicjator / Twórca (etap rozwojowy):** ${founderIdent}.`,
      `- **Partner:** ${cpIdent}.`,
      '',
      '## 2. Intencja współpracy (część NIEWIĄŻĄCA handlowo)',
      `1. Strony wyrażają wolę podjęcia rozmów i ewentualnego pilotażu w zakresie projektu **„${params.projectTitle}”** (${params.entityLabel}).`,
      `2. Orientacyjna skala planowanej współpracy: **${dealFmt}**.${customScope}`,
      '3. Okres negocjacji i weryfikacji demonstracyjnej: **60 dni** od daty podpisania LOI.',
      '4. Niniejszy punkt ma charakter **niewiążący (non-binding)** i nie rodzi zobowiązań do zakupu, sprzedaży, zapłaty wynagrodzenia ani powstania przychodu w rozumieniu przepisów podatkowych i ustawy o VAT. Docelowa umowa handlowa zostanie zawarta po ewentualnej rejestracji JDG lub 1-os. Sp. z o.o. (warunek zawieszający).',
      '',
      '## 3. Klauzule BEZWZGLĘDNIE WIĄŻĄCE (Poufność, IP, Non-Circumvention)',
      'Niezależnie od niewiążącego charakteru pkt 2, następujące postanowienia są **prawnie wiążące** z chwilą podpisania:',
      `1. **Poufność (${params.confidentialityYears} lat):** Partner zobowiązuje się nie ujawniać ani nie wykorzystywać poza celem negocjacji żadnych materiałów, kodu, prezentacji demo, biznesplanów ani danych finansowych Twórcy.`,
      `2. **Zakaz obejścia (${params.nonCircumventionMonths} mies.):** Partner nie skontaktuje się z pominięciem Twórcy z podmiotami (kluby, ZOO, producenci, inwestorzy, fundusze) wskazanymi w toku negocjacji.`,
      '3. **Własność IP:** Całość praw autorskich i know-how pozostaje wyłącznie przy Twórcy.',
      `4. **Kara umowna (art. 483 KC):** Za każde naruszenie pkt 3.1–3.3 Partner zapłaci karę umowną w wysokości **${penaltyFmt}** w terminie 14 dni od wezwania, z zastrzeżeniem prawa do odszkodowania uzupełniającego przewyższającego karę umowną (art. 484 § 1 KC).`,
      '5. **Status NDG i separacja:** Brak numeru NIP/KRS Twórcy na etapie negocjacji wynika z legalnego prowadzenia projektu jako działalność nierejestrowana (art. 5 Prawo przedsiębiorców). Prawa z pkt 3 mogą zostać przeniesione na spółkę założoną przez Twórcę.',
      '6. **RODO:** Przetwarzanie danych kontaktowych odbywa się zgodnie z RODO oraz Polityką Prywatności MTC OS.',
      '7. **Prawo właściwe:** Prawo polskie, sąd właściwy dla Twórcy.',
      '',
      '---',
      '**Podpis Twórcy (projekt do autoryzacji):** ______________________  ',
      '**Podpis Partnera:** ______________________',
    ].join('\n'),
  };
}
