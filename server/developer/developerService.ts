export type DeveloperPartyType = 'individual_investor' | 'developer_company' | 'mall_operator' | 'community_space';

export type DeveloperDocType = 'b2b_license' | 'loi' | 'offer' | 'buyout';

export type MtcLicenseAppId =
  | 'mk-express'
  | 'micro-med'
  | 'ghost-drive'
  | 'dillocrocodillo'
  | 'mk-ai-sport'
  | 'kropelka-sport'
  | 'rec-global-eco'
  | 'mtc-work'
  | 'wholesale-marketplace';

export interface MtcLicenseAppCatalogItem {
  id: MtcLicenseAppId;
  name: string;
  shortRolePl: string;
  premiseTypesPl: string[];
  usesMkExpress: boolean;
  sharedMarketplace: boolean;
  regulatoryTier: 'open' | 'conditional' | 'strict';
  blockedRegionsNotePl: string;
  defaultMonthlyFeePln: number;
  buyoutReferencePln: number;
}

export const MTC_LICENSE_APPS: MtcLicenseAppCatalogItem[] = [
  {
    id: 'mk-express',
    name: 'MK Express',
    shortRolePl: 'Logistyka lokalna, punkty odbioru/nadania, wsparcie dostaw dla aplikacji sportowych i hubów',
    premiseTypesPl: ['Galeria handlowa', 'Hub w małym mieście', 'Lokal uliczny / park handlowy'],
    usesMkExpress: true,
    sharedMarketplace: true,
    regulatoryTier: 'open',
    blockedRegionsNotePl: 'Brak blokad sektorowych; wymagane lokalne zgłoszenie punktu usługowego / BHP.',
    defaultMonthlyFeePln: 1200,
    buyoutReferencePln: 45000,
  },
  {
    id: 'micro-med',
    name: 'MMT — Micro-Med Therapeutics',
    shortRolePl: 'Strefa edukacji, konsultacji i usług wellness/medycznych w lokalach deweloperskich',
    premiseTypesPl: ['Lokal usługowy (strefa cicha)', 'Galeria handlowa (strefa zdrowia)', 'Hub regionalny'],
    usesMkExpress: true,
    sharedMarketplace: true,
    regulatoryTier: 'strict',
    blockedRegionsNotePl: 'Uwaga: zakaz lub ścisłe koncesje dla produktów konopnych/medycznych poza dozwolonymi jurysdykcjami (sprawdź lokalne prawo przed podpisaniem umowy).',
    defaultMonthlyFeePln: 2200,
    buyoutReferencePln: 95000,
  },
  {
    id: 'ghost-drive',
    name: 'Ghost Drive',
    shortRolePl: 'Obsługa bezpiecznych danych, terminali samoobsługowych i mobilności w hubach MTC',
    premiseTypesPl: ['Hub w małym mieście', 'Biuro / punkt serwisowy w galerii', 'Przestrzeń społeczna'],
    usesMkExpress: false,
    sharedMarketplace: true,
    regulatoryTier: 'conditional',
    blockedRegionsNotePl: 'Wymagana zgodność z RODO / lokalną ochroną danych i przepisami telekomunikacyjnymi.',
    defaultMonthlyFeePln: 1500,
    buyoutReferencePln: 60000,
  },
  {
    id: 'dillocrocodillo',
    name: 'DilloCrocodillo',
    shortRolePl: 'Ekosystem edukacji, przestrzeni społecznych, adopcji cyfrowej i sprzedaży gadżetów',
    premiseTypesPl: ['Miejsce społeczne / edukacyjne', 'Galeria handlowa (wyspa / lokal)', 'Hub w małym mieście'],
    usesMkExpress: true,
    sharedMarketplace: true,
    regulatoryTier: 'open',
    blockedRegionsNotePl: 'Wymagane poszanowanie CITES i przepisów edukacyjnych/konsumenckich danego kraju.',
    defaultMonthlyFeePln: 950,
    buyoutReferencePln: 38000,
  },
  {
    id: 'mk-ai-sport',
    name: 'MK AI Sport',
    shortRolePl: 'Strefy sportu, odbioru sprzętu i wydarzeń lokalnych (z obsługą logistyczną MK Express)',
    premiseTypesPl: ['Galeria handlowa', 'Obiekt / miejsce społeczne', 'Hub w małym mieście'],
    usesMkExpress: true,
    sharedMarketplace: true,
    regulatoryTier: 'open',
    blockedRegionsNotePl: 'Działa globalnie; część funkcji wysyłkowych i odbioru oparta o MK Express.',
    defaultMonthlyFeePln: 900,
    buyoutReferencePln: 32000,
  },
  {
    id: 'kropelka-sport',
    name: 'MTC Kropelka — Global Sport',
    shortRolePl: 'Programy sportowo-społeczne i lokalne punkty obsługi (wsparcie dostaw MK Express)',
    premiseTypesPl: ['Miejsce społeczne', 'Hub w małym mieście', 'Galeria handlowa'],
    usesMkExpress: true,
    sharedMarketplace: true,
    regulatoryTier: 'open',
    blockedRegionsNotePl: 'Działa globalnie; wsparcie lokalnych imprez i przesyłek realizuje MK Express.',
    defaultMonthlyFeePln: 850,
    buyoutReferencePln: 29000,
  },
  {
    id: 'rec-global-eco',
    name: 'Rec-Global-Eco',
    shortRolePl: 'Ekohuby, zbiórka i serwis zrównoważony w małych miastach i parkach handlowych',
    premiseTypesPl: ['Hub w małym mieście', 'Park handlowy / galeria', 'Punkt komunalno-społeczny'],
    usesMkExpress: true,
    sharedMarketplace: true,
    regulatoryTier: 'conditional',
    blockedRegionsNotePl: 'W wybranych krajach wymagane lokalne zezwolenie na zbiórkę/przetwarzanie surowców.',
    defaultMonthlyFeePln: 1300,
    buyoutReferencePln: 48000,
  },
  {
    id: 'mtc-work',
    name: 'MTC Work',
    shortRolePl: 'Lokalne biura obsługi zleceń, usług i pośrednictwa pracy w hubach',
    premiseTypesPl: ['Hub w małym mieście', 'Lokal usługowy w galerii', 'Miejsce społeczne'],
    usesMkExpress: false,
    sharedMarketplace: true,
    regulatoryTier: 'conditional',
    blockedRegionsNotePl: 'Sprawdź lokalne wymogi rejestracji pośrednictwa pracy i umów cywilnoprawnych.',
    defaultMonthlyFeePln: 1100,
    buyoutReferencePln: 40000,
  },
  {
    id: 'wholesale-marketplace',
    name: 'Wspólny Marketplace MTC',
    shortRolePl: 'Centralny kanał sprzedaży i obsługi zamówień łączący wszystkie lokale deweloperskie',
    premiseTypesPl: ['Wszystkie 50 hubów', 'Min. 150 lokali w małych miastach', 'Galerie handlowe'],
    usesMkExpress: true,
    sharedMarketplace: true,
    regulatoryTier: 'open',
    blockedRegionsNotePl: 'Jedna platforma rozliczeniowa MTC OS dla usług lokalnych i krajowych.',
    defaultMonthlyFeePln: 1400,
    buyoutReferencePln: 55000,
  },
];

export interface ContractVerificationInput {
  docType: DeveloperDocType;
  partyType: DeveloperPartyType;
  partyName: string;
  country: string;
  city: string;
  venueType: string;
  areaSqm: number;
  selectedApps: MtcLicenseAppId[];
  monthlyFee: number;
  currency: 'PLN' | 'EUR' | 'USD';
  revenueSharePct: number;
  buyoutEnabled: boolean;
  buyoutPrice: number;
  nonFranchiseConfirmed: boolean;
  sharedMarketplaceEnabled: boolean;
  termMonths: number;
}

export interface VerificationCheck {
  id: string;
  labelPl: string;
  passed: boolean;
  severity: 'ok' | 'warn' | 'block';
  detailPl: string;
}

export interface ContractVerificationResult {
  score: number;
  status: 'approved' | 'review' | 'blocked';
  checks: VerificationCheck[];
  draftText: string;
  generatedAt: string;
}

const MMT_STRICT_KEYWORDS = [
  'singapore',
  'singapur',
  'japan',
  'japonia',
  'uae',
  'dubai',
  'dubaj',
  'saudi',
  'arabia',
  'indonesia',
  'indonezja',
  'malaysia',
  'malezja',
  'china',
  'chiny',
  'russia',
  'rosja',
];

const EU_SAFE_KEYWORDS = [
  'polska',
  'poland',
  'niemcy',
  'germany',
  'czechy',
  'czech',
  'słowacja',
  'slovakia',
  'litwa',
  'lithuania',
  'austria',
  'hiszpania',
  'spain',
  'francja',
  'france',
  'włochy',
  'italy',
  'holandia',
  'netherlands',
  'portugalia',
  'portugal',
  'rumunia',
  'romania',
  'węgry',
  'hungary',
  'belgia',
  'belgium',
  'szwecja',
  'sweden',
  'norwegia',
  'norway',
  'uk',
  'wielka brytania',
];

function partyTypeLabelPl(t: DeveloperPartyType): string {
  switch (t) {
    case 'individual_investor':
      return 'Osoba fizyczna / Inwestor prywatny';
    case 'developer_company':
      return 'Firma deweloperska (B2B)';
    case 'mall_operator':
      return 'Operator galerii / parku handlowego';
    case 'community_space':
      return 'Zarządca miejsca społecznego / edukacyjnego';
  }
}

function docTypeLabelPl(t: DeveloperDocType): string {
  switch (t) {
    case 'b2b_license':
      return 'UMOWA LICENCYJNA B2B (NIE-FRANCZYZOWA)';
    case 'loi':
      return 'LIST INTENCYJNY (LOI) — WSPÓŁPRACA DEWELOPERSKA';
    case 'offer':
      return 'OFERTA B2B / OGŁOSZENIE LOKALU DO SIECI HUBÓW MTC';
    case 'buyout':
      return 'POROZUMIENIE OPCJI WYKUPU LICENCJI (BUYOUT B2B)';
  }
}

export function verifyAndDraftContract(input: ContractVerificationInput): ContractVerificationResult {
  const countryLower = input.country.trim().toLowerCase();
  const hasStrictMmtBlock =
    input.selectedApps.includes('micro-med') &&
    MMT_STRICT_KEYWORDS.some((kw) => countryLower.includes(kw));

  const isEuFriendly = EU_SAFE_KEYWORDS.some((kw) => countryLower.includes(kw));
  const selectedCatalog = MTC_LICENSE_APPS.filter((a) => input.selectedApps.includes(a.id));
  const hasSportWithMkExpress =
    (input.selectedApps.includes('mk-ai-sport') || input.selectedApps.includes('kropelka-sport')) &&
    input.selectedApps.includes('mk-express');

  const checks: VerificationCheck[] = [
    {
      id: 'non-franchise',
      labelPl: 'Klauzula czystego modelu B2B (BRAK franczyzy)',
      passed: input.nonFranchiseConfirmed,
      severity: input.nonFranchiseConfirmed ? 'ok' : 'block',
      detailPl: input.nonFranchiseConfirmed
        ? 'Potwierdzono prostą umowę B2B / licencję użytkową bez opłat i reżimu franczyzowego.'
        : 'Wymagane potwierdzenie, że dokument dotyczy umowy B2B bez franczyzy.',
    },
    {
      id: 'party-id',
      labelPl: 'Identyfikacja strony i lokalizacji',
      passed: Boolean(input.partyName.trim() && input.country.trim() && input.city.trim()),
      severity: input.partyName.trim() && input.country.trim() && input.city.trim() ? 'ok' : 'block',
      detailPl:
        input.partyName.trim() && input.country.trim() && input.city.trim()
          ? `${partyTypeLabelPl(input.partyType)}: ${input.partyName} · ${input.city}, ${input.country}.`
          : 'Uzupełnij nazwę strony (inwestor / deweloper), kraj i miasto.',
    },
    {
      id: 'apps-scope',
      labelPl: 'Zakres licencjonowanych aplikacji MTC',
      passed: selectedCatalog.length > 0,
      severity: selectedCatalog.length > 0 ? 'ok' : 'block',
      detailPl:
        selectedCatalog.length > 0
          ? `Wybrano ${selectedCatalog.length} aplikacji: ${selectedCatalog.map((a) => a.name).join(', ')}.`
          : 'Wybierz co najmniej jedną aplikację objętą licencją.',
    },
    {
      id: 'jurisdiction-check',
      labelPl: 'Weryfikacja dopuszczalności licencji w kraju',
      passed: !hasStrictMmtBlock,
      severity: hasStrictMmtBlock ? 'block' : isEuFriendly ? 'ok' : 'warn',
      detailPl: hasStrictMmtBlock
        ? `BLOKADA: Licencja MMT nie może być wdrażana w "${input.country}" z uwagi na restrykcje prawne dla branży medyczno-konopnej. Usuń MMT lub zmień jurysdykcję.`
        : isEuFriendly
          ? `Kraj "${input.country}" wspiera standardowy model B2B MTC (weryfikacja lokalnych koncesji przed uruchomieniem).`
          : `Kraj "${input.country || 'nie podano'}" wymaga indywidualnej weryfikacji przepisów handlowych przed podpisaniem.`,
    },
    {
      id: 'premise-area',
      labelPl: 'Parametry lokalu (galeria / hub / przestrzeń społeczna)',
      passed: input.areaSqm >= 12,
      severity: input.areaSqm >= 12 ? 'ok' : 'warn',
      detailPl:
        input.areaSqm >= 12
          ? `${input.venueType || 'Lokal usługowy'} — ${input.areaSqm} m² spełnia wymóg minimalny hubu / punktu obsługi.`
          : 'Zalecane minimum to 12 m² (wyspa lub mikro-lokal w małym mieście / galerii).',
    },
    {
      id: 'settlements',
      labelPl: 'Model rozliczeń centralnych w MTC OS',
      passed: input.monthlyFee >= 0 && input.revenueSharePct >= 0 && input.revenueSharePct <= 60,
      severity:
        input.monthlyFee >= 0 && input.revenueSharePct >= 0 && input.revenueSharePct <= 60
          ? 'ok'
          : 'warn',
      detailPl: `Opłata stała: ${input.monthlyFee.toLocaleString('pl-PL')} ${input.currency}/mies. · Udział: ${input.revenueSharePct}% · Opcja wykupu: ${input.buyoutEnabled ? `${input.buyoutPrice.toLocaleString('pl-PL')} ${input.currency}` : 'brak'}.`,
    },
    {
      id: 'sport-mkexpress',
      labelPl: 'Integracja aplikacji sportowych z MK Express i Marketplace',
      passed:
        !(
          (input.selectedApps.includes('mk-ai-sport') || input.selectedApps.includes('kropelka-sport')) &&
          !input.selectedApps.includes('mk-express')
        ),
      severity: hasSportWithMkExpress
        ? 'ok'
        : input.selectedApps.includes('mk-ai-sport') || input.selectedApps.includes('kropelka-sport')
          ? 'warn'
          : 'ok',
      detailPl: hasSportWithMkExpress
        ? 'Aplikacje sportowe mają aktywną obsługę logistyczną MK Express oraz wspólny Marketplace.'
        : input.selectedApps.includes('mk-ai-sport') || input.selectedApps.includes('kropelka-sport')
          ? 'Zalecane dołączenie MK Express dla pełnej obsługi przesyłek/odbiorów sportowych w lokalu.'
          : 'Wspólny Marketplace MTC jest gotowy do obsługi usług lokalnych i krajowych.',
    },
  ];

  const hasBlock = checks.some((c) => c.severity === 'block' && !c.passed);
  const okCount = checks.filter((c) => c.passed).length;
  const score = Math.round((okCount / checks.length) * 100);
  const status: ContractVerificationResult['status'] = hasBlock
    ? 'blocked'
    : score >= 85
      ? 'approved'
      : 'review';

  const today = new Date().toLocaleDateString('pl-PL');
  const appsListText = selectedCatalog
    .map((a) => `   - ${a.name}: ${a.shortRolePl}`)
    .join('\n');

  const draftText = `================================================================
${docTypeLabelPl(input.docType)}
Data sporządzenia: ${today} | System rozliczeń: MTC OS (MicroTechCorpo)
================================================================

§ 1. STRONY WSPÓŁPRACY
1. Licencjodawca / Operator ekosystemu: MicroTechCorpo (MTC OS) — system centralnych rozliczeń B2B.
2. Partner / Kontrahent: ${input.partyName || '[DO UZUPEŁNIENIA]'} (${partyTypeLabelPl(input.partyType)}).
3. Lokalizacja i obiekt: ${input.city || '[Miasto]'}, ${input.country || '[Kraj]'} — ${input.venueType || 'Lokal usługowy / Galeria handlowa / Hub'} (${input.areaSqm || 0} m²).

§ 2. CHARAKTER UMOWY (BRAK FRANCZYZY)
Strony jednoznacznie oświadczają, że niniejszy dokument ma charakter prostej umowy B2B / licencji użytkowej i współpracy lokalowej. NIE stanowi umowy franczyzy w rozumieniu przepisów prawa cywilnego i handlowego. Partner zachowuje pełną niezależność operacyjną przy zachowaniu standardu technicznego MTC OS.

§ 3. ZAKRES LICENCJONOWANYCH APLIKACJI I FUNKCJI
${appsListText || '   - [Wybierz aplikacje w formularzu MTCDeveloper Agent]'}

${input.sharedMarketplaceEnabled ? 'Wspólny Marketplace: TAK — lokal uczestniczy w jednym wspólnym Marketplace MTC ze wsparciem usług lokalnych i krajowych (w tym obsługi przesyłek/odbiorów MK Express).' : 'Wspólny Marketplace: NIE — tylko lokalna licencja punktowa.'}

§ 4. ROZLICZENIA W SYSTEMIE MTC OS
1. Okres obowiązywania: ${input.termMonths} miesięcy (z możliwością przedłużenia lub rozliczenia kwartalnego).
2. Wynagrodzenie licencyjne / obsługa lokalna: ${input.monthlyFee.toLocaleString('pl-PL')} ${input.currency} / miesiąc.
3. Udział w przychodach lokalnych (Revenue Share): ${input.revenueSharePct}%.
4. Wszystkie transakcje, raporty i rozliczenia z deweloperami / inwestorami prowadzone są centralnie w MTC OS.
${input.buyoutEnabled ? `5. Opcja Wykupu Licencji (Buyout): Partner posiada prawo wykupu wyłącznej licencji dla wskazanej lokalizacji za kwotę referencyjną ${input.buyoutPrice.toLocaleString('pl-PL')} ${input.currency}.` : '5. Opcja Wykupu Licencji: Brak (możliwość dodania aneksem B2B).'}

§ 5. ZGODNOŚĆ PRAWNA I TERYTORIUM
Wynik wstępnej weryfikacji automatycznej MTCDeveloper Agent: ${score}% (${status === 'approved' ? 'GOTOWE DO PODPISU / NEGOCJACJI' : status === 'blocked' ? 'WYMAGANA KOREKTA BLOKUJĄCA' : 'DO PRZEGLĄDU PRAWNEGO'}).
${hasStrictMmtBlock ? 'UWAGA KRYTYCZNA: Wykryto ograniczenia regulacyjne dla licencji MMT w wybranej jurysdykcji. Dokument nie może być uruchomiony bez korekty zakresu lub zezwoleń.' : 'Przed uruchomieniem działalności strony potwierdzają spełnienie lokalnych przepisów podatkowych, budowlanych i sektorowych (bez naruszania RODO).'}

Dokument roboczy wygenerowany automatycznie przez MTCDeveloper Agent — zaleca się ostateczną weryfikację prawną przed podpisaniem.
================================================================`;

  return {
    score,
    status,
    checks,
    draftText,
    generatedAt: new Date().toISOString(),
  };
}

export interface ExpansionRegionCheck {
  id: string;
  regionPl: string;
  countriesPl: string;
  presenceStatus: 'active_target' | 'white_space' | 'restricted';
  allowedApps: string[];
  restrictedApps: string[];
  recommendedHubGoal: string;
  notePl: string;
}

export function scanGlobalExpansionCoverage(existingCities: string[]): {
  checkedAt: string;
  coveredCitiesCount: number;
  totalTargetHubs: number;
  totalTargetPremises: number;
  regions: ExpansionRegionCheck[];
} {
  const normalizedCities = existingCities.map((c) => c.trim().toLowerCase()).filter(Boolean);
  const hasPoland = normalizedCities.some((c) =>
    ['warszawa', 'kraków', 'wrocław', 'gdańsk', 'poznań', 'łódź', 'radom', 'kielce', 'lublin', 'katowice', 'rzeszów'].some(
      (pl) => c.includes(pl),
    ),
  );

  const regions: ExpansionRegionCheck[] = [
    {
      id: 'pl-small-towns',
      regionPl: 'Polska — małe miasta & galerie regionalne',
      countriesPl: 'Polska (powiaty 15–120 tys. mieszk.)',
      presenceStatus: hasPoland ? 'active_target' : 'white_space',
      allowedApps: ['MK Express', 'DilloCrocodillo', 'MK AI Sport', 'Kropelka Sport', 'Ghost Drive', 'MTC Work', 'Rec-Global-Eco', 'Wspólny Marketplace'],
      restrictedApps: ['MMT (wymaga weryfikacji produktów/koncesji przed sprzedażą)'],
      recommendedHubGoal: '50 hubów / min. 150 lokali obsługi (parki handlowe i miejsca społeczne)',
      notePl: 'Najniższy próg wejścia dla umów B2B z deweloperami lokalnymi (bez franczyzy). Wspólny lokal obsługuje sport + MK Express + Marketplace.',
    },
    {
      id: 'eu-cee',
      regionPl: 'Europa Środkowo-Wschodnia (CEE)',
      countriesPl: 'Czechy, Słowacja, Litwa, Rumunia, Węgry',
      presenceStatus: 'white_space',
      allowedApps: ['MK Express', 'MK AI Sport', 'Kropelka Sport', 'DilloCrocodillo', 'Ghost Drive', 'Wspólny Marketplace'],
      restrictedApps: ['MMT (odrębne przepisy krajowe)', 'Rec-Global-Eco (lokalne zezwolenia odpadowe)'],
      recommendedHubGoal: '10 hubów pilotażowych w galeriach przygranicznych',
      notePl: 'Biała plama — idealna na listy intencyjne (LOI) z operatorami parków handlowych.',
    },
    {
      id: 'eu-west',
      regionPl: 'Europa Zachodnia',
      countriesPl: 'Niemcy, Austria, Holandia, Hiszpania, Portugalia',
      presenceStatus: 'white_space',
      allowedApps: ['MK Express', 'Ghost Drive', 'MK AI Sport', 'Kropelka Sport', 'DilloCrocodillo', 'Wspólny Marketplace'],
      restrictedApps: ['MTC Work (lokalne rejestry pośrednictwa)', 'MMT (ścisłe wymogi medyczne UE)'],
      recommendedHubGoal: '8 hubów partnerskich B2B + inwestorzy indywidualni',
      notePl: 'Wyższe czynsze w galeriach — rekomendowana opcja wykupu licencji (Buyout) lub współdzielony lokal.',
    },
    {
      id: 'uk-nordics',
      regionPl: 'Wielka Brytania & Skandynawia',
      countriesPl: 'UK, Szwecja, Norwegia',
      presenceStatus: 'white_space',
      allowedApps: ['MK AI Sport', 'Kropelka Sport', 'DilloCrocodillo', 'Ghost Drive', 'Wspólny Marketplace'],
      restrictedApps: ['MK Express (odprawy celne UK)', 'MMT (wysoki próg koncesyjny)'],
      recommendedHubGoal: '4 punkty B2B w centrach społecznych i sportowych',
      notePl: 'Wysoki popyt na moduły sportowe i edukacyjne DilloCrocodillo.',
    },
    {
      id: 'strict-markets',
      regionPl: 'Rynki o ścisłych ograniczeniach licencyjnych',
      countriesPl: 'Singapur, Japonia, ZEA, Malezja, Chiny',
      presenceStatus: 'restricted',
      allowedApps: ['Oprogramowanie B2B (wybrane moduły cyfrowe bez towarów regulowanych)'],
      restrictedApps: ['MMT (BLOKADA dla produktów konopnych/medycznych)', 'MTC Work (zakaz bez lokalnej licencji)'],
      recommendedHubGoal: 'Wstrzymać otwarcia fizyczne MMT — tylko weryfikacja prawna online',
      notePl: 'Automatyczna blokada umów MMT chroni MTC OS i inwestorów przed naruszeniami lokalnego prawa.',
    },
  ];

  return {
    checkedAt: new Date().toISOString(),
    coveredCitiesCount: normalizedCities.length,
    totalTargetHubs: 50,
    totalTargetPremises: 150,
    regions,
  };
}
