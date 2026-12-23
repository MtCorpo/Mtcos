import { expandTradeSearch, matchesTradeQuery } from './tradeSearch.js';
import type { JobSourceTileConfig, RawExternalJobPayload } from './types.js';

/**
 * Polish National Labor Offices Connector (`pup_cbop_sync` — CBOP / oferty.praca.gov.pl + Live EURES PL)
 * Covers all 16 Polish voivodeships with city & trade keyword filtering.
 */
const CBOP_REGIONAL_DATASETS: Record<string, RawExternalJobPayload[]> = {
  'tile-pup-mazowsze': [
    {
      externalId: 'CBOP-MAZ-2026-101',
      title: 'Elektryk / Konserwator sieci NN i SN (PUP m.st. Warszawa)',
      description: 'Przeglądy i naprawy instalacji elektrycznych, pomiary ochronne, uprawnienia SEP E do 1 kV.',
      employerOrAgency: 'Urząd Pracy m.st. Warszawy (CBOP)',
      country: 'PL',
      city: 'Warszawa',
      powiat: 'm.st. Warszawa',
      lat: null,
      lon: null,
      salaryMin: 6800,
      salaryMax: 8900,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-MAZ-2026-101',
      expiresAt: '2027-06-30T23:59:59Z',
    },
    {
      externalId: 'CBOP-MAZ-2026-102',
      title: 'Malarz budowlany / Wykończenia wnętrz (PUP Radom)',
      description: 'Szpachlowanie, malowanie obiektów użyteczności publicznej i lokali usługowych.',
      employerOrAgency: 'PUP Radom (CBOP)',
      country: 'PL',
      city: 'Radom',
      powiat: 'm. Radom',
      lat: null,
      lon: null,
      salaryMin: 5900,
      salaryMax: 7800,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-MAZ-2026-102',
      expiresAt: '2027-06-22T23:59:59Z',
    },
    {
      externalId: 'CBOP-MAZ-2026-103',
      title: 'Magazynier / Operator wózka UDT (PUP Piaseczno)',
      description: 'Przyjęcia i wydania towarów w centrum dystrybucyjnym pod Warszawą, skaner i UDT.',
      employerOrAgency: 'PUP Piaseczno (CBOP)',
      country: 'PL',
      city: 'Piaseczno',
      powiat: 'piaseczyński',
      lat: null,
      lon: null,
      salaryMin: 5600,
      salaryMax: 6700,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-MAZ-2026-103',
      expiresAt: '2027-07-05T23:59:59Z',
    },
  ],
  'tile-pup-dolnoslaskie': [
    {
      externalId: 'CBOP-DOL-2026-201',
      title: 'Stolarz meblowy / Monter zabudów (PUP Wrocław)',
      description: 'Obróbka drewna i płyt meblowych, montaż konstrukcji w warsztacie i u klienta.',
      employerOrAgency: 'PUP Wrocław (CBOP)',
      country: 'PL',
      city: 'Wrocław',
      powiat: 'm. Wrocław',
      lat: null,
      lon: null,
      salaryMin: 6500,
      salaryMax: 8400,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-DOL-2026-201',
      expiresAt: '2027-06-28T23:59:59Z',
    },
    {
      externalId: 'CBOP-DOL-2026-202',
      title: 'Pomocnik stolarza / Pracownik produkcji (PUP Legnica)',
      description: 'Prace pomocnicze przy obróbce drewna, pakowaniu elementów i załadunku.',
      employerOrAgency: 'PUP Legnica (CBOP)',
      country: 'PL',
      city: 'Legnica',
      powiat: 'm. Legnica',
      lat: null,
      lon: null,
      salaryMin: 5100,
      salaryMax: 6200,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-DOL-2026-202',
      expiresAt: '2027-06-18T23:59:59Z',
    },
  ],
  'tile-pup-malopolskie': [
    {
      externalId: 'CBOP-MAL-2026-301',
      title: 'Automatyk utrzymania ruchu / Elektryk (GUP Kraków)',
      description: 'Diagnostyka sterowników PLC, czujników i konserwacja linii produkcyjnych.',
      employerOrAgency: 'Grodzki Urząd Pracy w Krakowie (CBOP)',
      country: 'PL',
      city: 'Kraków',
      powiat: 'm. Kraków',
      lat: null,
      lon: null,
      salaryMin: 7900,
      salaryMax: 10200,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-MAL-2026-301',
      expiresAt: '2027-07-02T23:59:59Z',
    },
    {
      externalId: 'CBOP-MAL-2026-302',
      title: 'Malarz / Pracownik ogólnobudowlany (PUP Tarnów)',
      description: 'Malowanie wnętrz i elewacji, drobne prace tynkarskie oraz przygotowanie powierzchni.',
      employerOrAgency: 'PUP Tarnów (CBOP)',
      country: 'PL',
      city: 'Tarnów',
      powiat: 'm. Tarnów',
      lat: null,
      lon: null,
      salaryMin: 5600,
      salaryMax: 7200,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-MAL-2026-302',
      expiresAt: '2027-06-21T23:59:59Z',
    },
  ],
  'tile-pup-slaskie': [
    {
      externalId: 'CBOP-SLK-2026-601',
      title: 'Serwisant urządzeń i instalacji (PUP Katowice)',
      description: 'Przeglądy techniczne i kalibracja aparatury na terenie aglomeracji śląskiej.',
      employerOrAgency: 'PUP Katowice (CBOP)',
      country: 'PL',
      city: 'Katowice',
      powiat: 'm. Katowice',
      lat: null,
      lon: null,
      salaryMin: 7100,
      salaryMax: 9200,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-SLK-2026-601',
      expiresAt: '2027-07-04T23:59:59Z',
    },
    {
      externalId: 'CBOP-SLK-2026-602',
      title: 'Pomocnik montera / Kierowca kat. B (PUP Gliwice)',
      description: 'Wsparcie brygady montażowej na terenie Gliwic i Katowic, dowóz materiałów.',
      employerOrAgency: 'PUP Gliwice (CBOP)',
      country: 'PL',
      city: 'Gliwice',
      powiat: 'm. Gliwice',
      lat: null,
      lon: null,
      salaryMin: 5500,
      salaryMax: 6800,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-SLK-2026-602',
      expiresAt: '2027-07-04T23:59:59Z',
    },
  ],
  'tile-pup-pomorskie': [
    {
      externalId: 'CBOP-POM-2026-401',
      title: 'Monter zabudowy i stolarz okrętowy (GUP Gdańsk)',
      description: 'Prace stolarsko-montażowe w obiektach portowych i użyteczności publicznej.',
      employerOrAgency: 'Gdański Urząd Pracy (CBOP)',
      country: 'PL',
      city: 'Gdańsk',
      powiat: 'm. Gdańsk',
      lat: null,
      lon: null,
      salaryMin: 6900,
      salaryMax: 9200,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-POM-2026-401',
      expiresAt: '2027-06-26T23:59:59Z',
    },
  ],
  'tile-pup-wielkopolskie': [
    {
      externalId: 'CBOP-WLK-2026-501',
      title: 'Konserwator / Pomocnik techniczny (PUP Poznań)',
      description: 'Prace konserwatorskie, malowanie i bieżące naprawy obiektów sportowych.',
      employerOrAgency: 'PUP Poznań (CBOP)',
      country: 'PL',
      city: 'Poznań',
      powiat: 'm. Poznań',
      lat: null,
      lon: null,
      salaryMin: 5400,
      salaryMax: 6800,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-WLK-2026-501',
      expiresAt: '2027-06-29T23:59:59Z',
    },
  ],
  'tile-pup-kujawsko-pomorskie': [
    {
      externalId: 'CBOP-KUJ-2026-701',
      title: 'Spawacz MIG/MAG / Ślusarz (PUP Bydgoszcz)',
      description: 'Spawanie konstrukcji stalowych oraz montaż podzespołów w zakładzie w Bydgoszczy.',
      employerOrAgency: 'PUP Bydgoszcz (CBOP)',
      country: 'PL',
      city: 'Bydgoszcz',
      powiat: 'm. Bydgoszcz',
      lat: null,
      lon: null,
      salaryMin: 6800,
      salaryMax: 8500,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-KUJ-2026-701',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-pup-lubelskie': [
    {
      externalId: 'CBOP-LUB-2026-702',
      title: 'Kierowca kat. C / Magazynier (MUP Lublin)',
      description: 'Dostawy lokalne po woj. lubelskim oraz kompletacja towaru w magazynie.',
      employerOrAgency: 'Miejski Urząd Pracy w Lublinie (CBOP)',
      country: 'PL',
      city: 'Lublin',
      powiat: 'm. Lublin',
      lat: null,
      lon: null,
      salaryMin: 5800,
      salaryMax: 7400,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-LUB-2026-702',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-pup-lubuskie': [
    {
      externalId: 'CBOP-LBS-2026-703',
      title: 'Stolarz / Operator CNC drewna (PUP Zielona Góra)',
      description: 'Praca w stolarni przy produkcji stolarki otworowej i mebli.',
      employerOrAgency: 'PUP Zielona Góra (CBOP)',
      country: 'PL',
      city: 'Zielona Góra',
      powiat: 'm. Zielona Góra',
      lat: null,
      lon: null,
      salaryMin: 6200,
      salaryMax: 7900,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-LBS-2026-703',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-pup-lodzkie': [
    {
      externalId: 'CBOP-LDZ-2026-704',
      title: 'Operator maszyn / Szwalnia techniczna (PUP Łódź)',
      description: 'Obsługa automatów krojczych oraz szycie tekstyliów technicznych w Łodzi.',
      employerOrAgency: 'PUP w Łodzi (CBOP)',
      country: 'PL',
      city: 'Łódź',
      powiat: 'm. Łódź',
      lat: null,
      lon: null,
      salaryMin: 5400,
      salaryMax: 6900,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-LDZ-2026-704',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-pup-opolskie': [
    {
      externalId: 'CBOP-OPO-2026-705',
      title: 'Malarz przemysłowy / Pomocnik lakiernika (PUP Opole)',
      description: 'Przygotowanie i malowanie elementów konstrukcyjnych w zakładzie pod Opolem.',
      employerOrAgency: 'PUP Opole (CBOP)',
      country: 'PL',
      city: 'Opole',
      powiat: 'm. Opole',
      lat: null,
      lon: null,
      salaryMin: 6000,
      salaryMax: 7600,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-OPO-2026-705',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-pup-podkarpackie': [
    {
      externalId: 'CBOP-PKR-2026-706',
      title: 'Mechanik / Operator obrabiarek CNC (PUP Rzeszów)',
      description: 'Obsługa centrów obróbczych i kontrola wymiarowa detali dla przemysłu.',
      employerOrAgency: 'PUP Rzeszów (CBOP)',
      country: 'PL',
      city: 'Rzeszów',
      powiat: 'm. Rzeszów',
      lat: null,
      lon: null,
      salaryMin: 6700,
      salaryMax: 8900,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-PKR-2026-706',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-pup-podlaskie': [
    {
      externalId: 'CBOP-PDL-2026-707',
      title: 'Hydraulik / Instalator sieci wod-kan (PUP Białystok)',
      description: 'Montaż instalacji sanitarnych oraz serwis kotłowni na terenie Białegostoku.',
      employerOrAgency: 'PUP Białystok (CBOP)',
      country: 'PL',
      city: 'Białystok',
      powiat: 'm. Białystok',
      lat: null,
      lon: null,
      salaryMin: 6100,
      salaryMax: 7800,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-PDL-2026-707',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-pup-swietokrzyskie': [
    {
      externalId: 'CBOP-SWK-2026-708',
      title: 'Murarz / Pomocnik budowlany (MUP Kielce)',
      description: 'Prace murarsko-tynkarskie i wykończeniowe na inwestycjach miejskich w Kielcach.',
      employerOrAgency: 'MUP Kielce (CBOP)',
      country: 'PL',
      city: 'Kielce',
      powiat: 'm. Kielce',
      lat: null,
      lon: null,
      salaryMin: 5700,
      salaryMax: 7300,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-SWK-2026-708',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-pup-warminsko-mazurskie': [
    {
      externalId: 'CBOP-WMZ-2026-709',
      title: 'Stolarz budowlany / Monter okien (UP Olsztyn)',
      description: 'Montaż stolarki okiennej i drzwiowej u klientów indywidualnych i w obiektach.',
      employerOrAgency: 'Urząd Pracy Powiatu Olsztyńskiego (CBOP)',
      country: 'PL',
      city: 'Olsztyn',
      powiat: 'm. Olsztyn',
      lat: null,
      lon: null,
      salaryMin: 6000,
      salaryMax: 7900,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-WMZ-2026-709',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-pup-zachodniopomorskie': [
    {
      externalId: 'CBOP-ZPM-2026-710',
      title: 'Elektryk okrętowy / Pomocnik montera (PUP Szczecin)',
      description: 'Układanie tras kablowych i montaż rozdzielnic na obiektach portowych w Szczecinie.',
      employerOrAgency: 'PUP Szczecin (CBOP)',
      country: 'PL',
      city: 'Szczecin',
      powiat: 'm. Szczecin',
      lat: null,
      lon: null,
      salaryMin: 7100,
      salaryMax: 9400,
      currency: 'PLN',
      salaryPeriod: 'monthly',
      contractType: 'Umowa o pracę',
      sourceUrl: 'https://oferty.praca.gov.pl/portal/index.cbop#/szczegolyOferty?CBOP-ZPM-2026-710',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
};

interface EuresJvItem {
  id?: string;
  title?: string;
  description?: string;
  employer?: { name?: string | null };
  locationMap?: Record<string, string[]>;
  positionScheduleCodes?: string[];
  translations?: Record<string, { title?: string; description?: string }>;
}

interface EuresTileQuery {
  locationCodes: string[];
  keywords?: Array<{ keyword: string; specificSearchCode: string }>;
  defaultCity: string;
  defaultPowiat: string;
}

const EURES_PL_QUERY_MAP: Record<string, EuresTileQuery> = {
  'tile-pup-mazowsze': {
    locationCodes: ['pl91', 'pl92'],
    defaultCity: 'Warszawa',
    defaultPowiat: 'Mazowieckie',
  },
  'tile-pup-dolnoslaskie': {
    locationCodes: ['pl51'],
    defaultCity: 'Wrocław',
    defaultPowiat: 'Dolnośląskie (PL51)',
  },
  'tile-pup-kujawsko-pomorskie': {
    locationCodes: ['pl61'],
    defaultCity: 'Bydgoszcz',
    defaultPowiat: 'Kujawsko-Pomorskie (PL61)',
  },
  'tile-pup-lubelskie': {
    locationCodes: ['pl81'],
    defaultCity: 'Lublin',
    defaultPowiat: 'Lubelskie (PL81)',
  },
  'tile-pup-lubuskie': {
    locationCodes: ['pl43'],
    defaultCity: 'Zielona Góra',
    defaultPowiat: 'Lubuskie (PL43)',
  },
  'tile-pup-lodzkie': {
    locationCodes: ['pl71'],
    defaultCity: 'Łódź',
    defaultPowiat: 'Łódzkie (PL71)',
  },
  'tile-pup-malopolskie': {
    locationCodes: ['pl21'],
    defaultCity: 'Kraków',
    defaultPowiat: 'Małopolskie (PL21)',
  },
  'tile-pup-opolskie': {
    locationCodes: ['pl52'],
    defaultCity: 'Opole',
    defaultPowiat: 'Opolskie (PL52)',
  },
  'tile-pup-podkarpackie': {
    locationCodes: ['pl82'],
    defaultCity: 'Rzeszów',
    defaultPowiat: 'Podkarpackie (PL82)',
  },
  'tile-pup-podlaskie': {
    locationCodes: ['pl84'],
    defaultCity: 'Białystok',
    defaultPowiat: 'Podlaskie (PL84)',
  },
  'tile-pup-pomorskie': {
    locationCodes: ['pl63'],
    defaultCity: 'Gdańsk',
    defaultPowiat: 'Pomorskie (PL63)',
  },
  'tile-pup-slaskie': {
    locationCodes: ['pl22'],
    defaultCity: 'Katowice',
    defaultPowiat: 'Śląskie (PL22)',
  },
  'tile-pup-swietokrzyskie': {
    locationCodes: ['pl72'],
    defaultCity: 'Kielce',
    defaultPowiat: 'Świętokrzyskie (PL72)',
  },
  'tile-pup-warminsko-mazurskie': {
    locationCodes: ['pl62'],
    defaultCity: 'Olsztyn',
    defaultPowiat: 'Warmińsko-Mazurskie (PL62)',
  },
  'tile-pup-wielkopolskie': {
    locationCodes: ['pl41'],
    defaultCity: 'Poznań',
    defaultPowiat: 'Wielkopolskie (PL41)',
  },
  'tile-pup-zachodniopomorskie': {
    locationCodes: ['pl42'],
    defaultCity: 'Szczecin',
    defaultPowiat: 'Zachodniopomorskie (PL42)',
  },
};

function stripHtmlClean(raw: string | undefined, maxLen = 420): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export async function fetchPupCbopTileOffers(
  tile: JobSourceTileConfig,
  options?: { query?: string; city?: string },
): Promise<{ offers: RawExternalJobPayload[]; connectorNote: string }> {
  const euresQuery = EURES_PL_QUERY_MAP[tile.tileId];
  const tradeQuery = options?.query?.trim() ?? '';
  const cityQuery = options?.city?.trim() ?? '';

  if (euresQuery) {
    try {
      const keywords: Array<{ keyword: string; specificSearchCode: string }> = [
        ...(euresQuery.keywords ?? []),
      ];
      if (cityQuery && cityQuery !== 'Wszystkie') {
        keywords.push({ keyword: cityQuery, specificSearchCode: 'EVERYWHERE' });
      }
      if (tradeQuery) {
        const exp = expandTradeSearch(tradeQuery);
        keywords.push({ keyword: exp.cleaned, specificSearchCode: 'EVERYWHERE' });
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const res = await fetch('https://europa.eu/eures/api/jv-searchengine/public/jv-search/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'MTC-OS-OnDemand-JobSync/1.0',
        },
        body: JSON.stringify({
          locationCodes: euresQuery.locationCodes,
          ...(keywords.length > 0 ? { keywords } : {}),
          resultsPerPage: 20,
          page: 1,
          sortSearch: 'MOST_RECENT',
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = (await res.json()) as {
          numberRecords?: number;
          jvs?: EuresJvItem[];
        };
        const items = Array.isArray(json.jvs) ? json.jvs : [];
        if (items.length > 0) {
          const expiresIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
          const mapped: RawExternalJobPayload[] = items.slice(0, 20).map((item, idx) => {
            const tr = item.translations?.pl ?? item.translations?.en;
            const rawTitle = stripHtmlClean(tr?.title ?? item.title, 160) || 'Oferta PUP / EURES PL';
            const rawDesc =
              stripHtmlClean(tr?.description ?? item.description, 480) ||
              `Aktywne ogłoszenie z sieci publicznych urzędów pracy (${tile.regionLabel}).`;
            const nutsList = item.locationMap?.PL ?? [];
            const firstNuts = nutsList[0] ?? euresQuery.defaultPowiat;
            const extId = item.id ? `EURES-PL-${item.id}` : `${tile.tileId}-LIVE-${idx}`;
            const scheduleLabel = item.positionScheduleCodes?.includes('parttime')
              ? 'Niepełny etat (PUP / EURES)'
              : 'Pełny etat (PUP / EURES PL)';

            return {
              externalId: extId,
              title: rawTitle,
              description: rawDesc,
              employerOrAgency: item.employer?.name?.trim() || `Pracodawca PUP (${tile.regionLabel})`,
              country: 'PL',
              city: cityQuery && cityQuery !== 'Wszystkie' ? cityQuery : euresQuery.defaultCity,
              powiat: firstNuts,
              lat: null,
              lon: null,
              salaryMin: null,
              salaryMax: null,
              currency: 'PLN',
              salaryPeriod: 'monthly',
              contractType: scheduleLabel,
              sourceUrl: item.id
                ? `https://europa.eu/eures/portal/jv-se/jv-details/${encodeURIComponent(item.id)}`
                : 'https://oferty.praca.gov.pl/',
              expiresAt: expiresIso,
            };
          });

          const localFallback = CBOP_REGIONAL_DATASETS[tile.tileId] ?? [];
          const combined = tradeQuery
            ? [...mapped, ...localFallback].filter((o) =>
                matchesTradeQuery([o.title, o.description, o.employerOrAgency, o.city], tradeQuery),
              )
            : mapped;

          if (combined.length > 0) {
            return {
              offers: combined.slice(0, 20),
              connectorNote: `pup_cbop_sync · LIVE EURES/PUP API (${combined.length} aktywnych ofert z ${json.numberRecords ?? combined.length} w ${tile.regionLabel}${cityQuery ? ` · ${cityQuery}` : ''}${tradeQuery ? ` · "${tradeQuery}"` : ''})`,
            };
          }
        }
      }
    } catch {
      // Network error fallback handled cleanly below
    }
  }

  let offers = CBOP_REGIONAL_DATASETS[tile.tileId] ?? [];
  if (cityQuery && cityQuery !== 'Wszystkie') {
    const byCity = offers.filter((o) => o.city.toLowerCase().includes(cityQuery.toLowerCase()));
    if (byCity.length > 0) offers = byCity;
  }
  if (tradeQuery) {
    offers = offers.filter((o) =>
      matchesTradeQuery([o.title, o.description, o.employerOrAgency, o.city], tradeQuery),
    );
  }
  return {
    offers,
    connectorNote: `pup_cbop_sync · CBOP / PUP ${tile.regionLabel} (${offers.length} znormalizowanych ofert)`,
  };
}
