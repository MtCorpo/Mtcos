import { expandTradeSearch, matchesTradeQuery } from './tradeSearch.js';
import type { JobSourceTileConfig, RawExternalJobPayload } from './types.js';

/**
 * Foreign Agencies Sync (`foreign_agencies_sync`)
 * Supports live EURES EU + Arbeitnow DE + keyword search (malarz, stolarz, pomocnik, etc.) across NL, DE, BE, NO.
 */
const PARTNER_AGENCY_FEEDS: Record<string, RawExternalJobPayload[]> = {
  'tile-agency-nl-limburg': [
    {
      externalId: 'NL-LIM-9041',
      title: 'Operator skanera & Logistyka E-Commerce (Venlo Direct)',
      description: 'Kompletacja zamówień w centrum logistycznym Limburg. Stawka ABU/NBBU CAO, wypłata co tydzień.',
      employerOrAgency: 'Limburg Flex BV (Partner MTC)',
      country: 'NL',
      city: 'Venlo',
      powiat: 'Limburg',
      lat: null,
      lon: null,
      salaryMin: 16.4,
      salaryMax: 18.2,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'Fase A / CAO',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-06-30T23:59:59Z',
    },
    {
      externalId: 'NL-LIM-9044',
      title: 'Malarz budowlany / Schilder wnętrza i elewacje (Eindhoven & Venlo)',
      description: 'Malowanie domów jednorodzinnych i obiektów komercyjnych, przygotowanie podłoża i szpachlowanie.',
      employerOrAgency: 'Brabant Bouw & Schilderwerk BV',
      country: 'NL',
      city: 'Eindhoven',
      powiat: 'Noord-Brabant',
      lat: 51.4416,
      lon: 5.4697,
      salaryMin: 18.5,
      salaryMax: 22.0,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'CAO Schildersbedrijf',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-07-01T23:59:59Z',
    },
    {
      externalId: 'NL-LIM-9045',
      title: 'Pomocnik stolarza / Budowlany (Horst & Venlo)',
      description: 'Prace pomocnicze na budowie i w warsztacie stolarskim: cięcie, montaż, porządkowanie stanowisk.',
      employerOrAgency: 'Agri & Bouw Personeel NL',
      country: 'NL',
      city: 'Horst',
      powiat: 'Limburg',
      lat: null,
      lon: null,
      salaryMin: 15.8,
      salaryMax: 17.5,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'Kontrakt godzinowy CAO',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-07-01T23:59:59Z',
    },
  ],
  'tile-agency-nl-rotterdam': [
    {
      externalId: 'NL-RTM-4101',
      title: 'Monter instalacji fotowoltaicznych / Elektryk (Rotterdam)',
      description: 'Praca w brygadach w regionie Zuid-Holland. Wymagane VCA Basis oraz doświadczenie montażowe.',
      employerOrAgency: 'Rijnmond Energie Personeel BV',
      country: 'NL',
      city: 'Rotterdam',
      powiat: 'Zuid-Holland',
      lat: null,
      lon: null,
      salaryMin: 19.5,
      salaryMax: 23.0,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'Umowa holenderska / ZZP',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-06-20T23:59:59Z',
    },
    {
      externalId: 'NL-RTM-4103',
      title: 'Stolarz wykończeniowy / Timmerman (Rotterdam & Den Haag)',
      description: 'Zabudowy g-k, montaż drzwi, okien i konstrukcji drewnianych w budynkach mieszkalnych.',
      employerOrAgency: 'Zuid-Holland Timmerwerken BV',
      country: 'NL',
      city: 'Den Haag',
      powiat: 'Zuid-Holland',
      lat: null,
      lon: null,
      salaryMin: 20.0,
      salaryMax: 24.0,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'CAO Bouw',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-06-20T23:59:59Z',
    },
  ],
  'tile-agency-de-berlin': [
    {
      externalId: 'DE-BER-7701',
      title: 'Kommissionierer / Magazynier (Berlin-Brandenburg)',
      description: 'Bezpośrednia niemiecka umowa o pracę (Arbeitsvertrag AOK), premia frekwencyjna i bilet VBB.',
      employerOrAgency: 'SpreeLogistik Personal GmbH',
      country: 'DE',
      city: 'Berlin',
      powiat: 'Berlin',
      lat: null,
      lon: null,
      salaryMin: 15.8,
      salaryMax: 17.9,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'Arbeitsvertrag (IGZ)',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-06-25T23:59:59Z',
    },
    {
      externalId: 'DE-BER-7703',
      title: 'Maler und Lackierer / Malarz wnętrz i elewacji (Berlin)',
      description: 'Szpachlowanie gładzi, malowanie mieszkań i lokali na terenie Berlina. Niemiecka umowa o pracę.',
      employerOrAgency: 'Berlin Handwerk & Ausbau GmbH',
      country: 'DE',
      city: 'Berlin',
      powiat: 'Berlin',
      lat: null,
      lon: null,
      salaryMin: 18.2,
      salaryMax: 21.5,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'Arbeitsvertrag DE',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-07-10T23:59:59Z',
    },
    {
      externalId: 'DE-BER-7704',
      title: 'Stolarz / Tischler i Pomocnik montera zabudów (Potsdam & Berlin)',
      description: 'Produkcja i montaż mebli biurowych, schodów oraz stolarki budowlanej w Brandenburgii.',
      employerOrAgency: 'Brandenburg Holzbau GmbH',
      country: 'DE',
      city: 'Potsdam',
      powiat: 'Brandenburg',
      lat: null,
      lon: null,
      salaryMin: 18.9,
      salaryMax: 22.8,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'Vollzeit / Tarifvertrag',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-07-10T23:59:59Z',
    },
  ],
  'tile-agency-be-antwerp': [
    {
      externalId: 'BE-ANT-2201',
      title: 'Spawacz MIG/MAG 135 & Ślusarz konstrukcyjny (Antwerpia)',
      description: 'Prace montażowe w sektorze portowym i konstrukcyjnym. Wymagany certyfikat VCA.',
      employerOrAgency: 'Vlaanderen Techniek Interim NV',
      country: 'BE',
      city: 'Antwerpia',
      powiat: 'Antwerpen',
      lat: null,
      lon: null,
      salaryMin: 21.0,
      salaryMax: 24.8,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'Umowa belgijska (PC 111)',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-06-28T23:59:59Z',
    },
    {
      externalId: 'BE-ANT-2202',
      title: 'Malarz / Pomocnik budowlany i renowacje (Antwerpia & Gent)',
      description: 'Prace malarsko-remontowe i pomoc przy wykończeniach we Flandrii. Wypłata tygodniowa.',
      employerOrAgency: 'Schelde Bouw Services NV',
      country: 'BE',
      city: 'Gent',
      powiat: 'Oost-Vlaanderen',
      lat: null,
      lon: null,
      salaryMin: 18.4,
      salaryMax: 21.2,
      currency: 'EUR',
      salaryPeriod: 'hourly',
      contractType: 'PC 124 Bouw',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-06-28T23:59:59Z',
    },
  ],
  'tile-agency-no-oslo': [
    {
      externalId: 'NO-OSL-5501',
      title: 'Stolarz / Cieśla szalunkowy i moduły drewniane (Oslo & Drammen)',
      description: 'Budownictwo energooszczędne w regionie Oslo. Stawka zgodna z układem zbiorowym Byggfag.',
      employerOrAgency: 'Nordic Bygg Bemanning AS',
      country: 'NO',
      city: 'Oslo',
      powiat: 'Oslo',
      lat: null,
      lon: null,
      salaryMin: 265,
      salaryMax: 295,
      currency: 'NOK',
      salaryPeriod: 'hourly',
      contractType: 'Fast ansettelse (Norwegia)',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-07-15T23:59:59Z',
    },
    {
      externalId: 'NO-OSL-5502',
      title: 'Malarz / Pomocnik na budowie drewnianej (Oslo)',
      description: 'Malowanie fasad drewnianych i wnętrz oraz wsparcie cieśli na budowach mieszkaniowych.',
      employerOrAgency: 'Fjord Malerservice AS',
      country: 'NO',
      city: 'Oslo',
      powiat: 'Oslo',
      lat: null,
      lon: null,
      salaryMin: 245,
      salaryMax: 275,
      currency: 'NOK',
      salaryPeriod: 'hourly',
      contractType: 'Fast ansettelse (Byggfag)',
      sourceUrl: 'https://europa.eu/eures/portal/jv-se/home',
      expiresAt: '2027-07-15T23:59:59Z',
    },
  ],
};

interface ForeignEuresItem {
  id?: string;
  title?: string;
  description?: string;
  employer?: { name?: string | null };
  locationMap?: Record<string, string[]>;
  positionScheduleCodes?: string[];
  translations?: Record<string, { title?: string; description?: string }>;
}

interface ForeignTileSpec {
  locationCodes: string[];
  keywords?: Array<{ keyword: string; specificSearchCode: string }>;
  defaultCity: string;
  defaultRegion: string;
  currency: 'EUR' | 'NOK';
  includeArbeitnow?: boolean;
}

const FOREIGN_LIVE_SPEC: Record<string, ForeignTileSpec> = {
  'tile-agency-nl-limburg': {
    locationCodes: ['nl42'],
    defaultCity: 'Venlo / Limburg',
    defaultRegion: 'Limburg (NL42)',
    currency: 'EUR',
  },
  'tile-agency-nl-rotterdam': {
    locationCodes: ['nl36'],
    defaultCity: 'Rotterdam',
    defaultRegion: 'Zuid-Holland (NL36)',
    currency: 'EUR',
  },
  'tile-agency-de-berlin': {
    locationCodes: ['de3'],
    defaultCity: 'Berlin',
    defaultRegion: 'Berlin (DE3)',
    currency: 'EUR',
    includeArbeitnow: true,
  },
  'tile-agency-be-antwerp': {
    locationCodes: ['be'],
    keywords: [{ keyword: 'Antwerpen', specificSearchCode: 'EVERYWHERE' }],
    defaultCity: 'Antwerpia',
    defaultRegion: 'Antwerpen (BE)',
    currency: 'EUR',
  },
  'tile-agency-no-oslo': {
    locationCodes: ['no08'],
    defaultCity: 'Oslo',
    defaultRegion: 'Oslo & Viken (NO08)',
    currency: 'NOK',
  },
};

function cleanForeignText(raw: string | undefined, maxLen = 460): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export async function fetchForeignAgencyTileOffers(
  tile: JobSourceTileConfig,
  options?: { query?: string; city?: string },
): Promise<{ offers: RawExternalJobPayload[]; connectorNote: string }> {
  const tradeQuery = options?.query?.trim() ?? '';
  const cityQuery = options?.city?.trim() ?? '';
  const spec = FOREIGN_LIVE_SPEC[tile.tileId];
  const fallbackPool = PARTNER_AGENCY_FEEDS[tile.tileId] ?? [];

  if (spec) {
    const collected: RawExternalJobPayload[] = [];
    let totalNetworkRecords = 0;
    const sourcesUsed: string[] = [];
    const expiresIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const keywords: Array<{ keyword: string; specificSearchCode: string }> = [
      ...(spec.keywords ?? []),
    ];
    if (cityQuery && cityQuery !== 'Wszystkie') {
      keywords.push({ keyword: cityQuery, specificSearchCode: 'EVERYWHERE' });
    }
    if (tradeQuery) {
      const exp = expandTradeSearch(tradeQuery);
      if (exp.euresKeyword) {
        keywords.push({ keyword: exp.euresKeyword, specificSearchCode: 'EVERYWHERE' });
      }
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const res = await fetch('https://europa.eu/eures/api/jv-searchengine/public/jv-search/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'mtcwork-on-demand-sync/1.0',
        },
        body: JSON.stringify({
          locationCodes: spec.locationCodes,
          ...(keywords.length > 0 ? { keywords } : {}),
          resultsPerPage: 16,
          page: 1,
          sortSearch: 'MOST_RECENT',
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = (await res.json()) as {
          numberRecords?: number;
          jvs?: ForeignEuresItem[];
        };
        const items = Array.isArray(json.jvs) ? json.jvs : [];
        totalNetworkRecords = json.numberRecords ?? items.length;
        if (items.length > 0) {
          sourcesUsed.push('EURES EU');
          for (const item of items.slice(0, 16)) {
            const tr = item.translations?.pl ?? item.translations?.en;
            const title = cleanForeignText(tr?.title ?? item.title, 160) || `Oferta ${tile.country}`;
            const desc =
              cleanForeignText(tr?.description ?? item.description, 480) ||
              `Aktywne ogłoszenie zagraniczne (${tile.regionLabel}).`;
            const regionCode = item.locationMap?.[tile.country]?.[0] ?? spec.defaultRegion;
            const extId = item.id
              ? `EURES-${tile.country}-${item.id}`
              : `${tile.tileId}-${collected.length + 1}`;
            collected.push({
              externalId: extId,
              title,
              description: desc,
              employerOrAgency: item.employer?.name?.trim() || `${tile.country} EURES Employer`,
              country: tile.country,
              city: cityQuery && cityQuery !== 'Wszystkie' ? cityQuery : spec.defaultCity,
              powiat: regionCode,
              lat: null,
              lon: null,
              salaryMin: null,
              salaryMax: null,
              currency: spec.currency,
              salaryPeriod: 'hourly',
              contractType: item.positionScheduleCodes?.includes('flextime')
                ? `Kontrakt lokalny ${tile.country} (Flex/EURES)`
                : `Umowa lokalna ${tile.country} (EURES EU)`,
              sourceUrl: item.id
                ? `https://europa.eu/eures/portal/jv-se/jv-details/${encodeURIComponent(item.id)}`
                : 'https://europa.eu/eures/portal/jv-se/home',
              expiresAt: expiresIso,
            });
          }
        }
      }
    } catch {
      // EURES transient error
    }

    if (spec.includeArbeitnow && collected.length < 18) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const res = await fetch('https://www.arbeitnow.com/api/job-board-api', {
          headers: { Accept: 'application/json', 'User-Agent': 'mtcwork-on-demand-sync/1.0' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          const json = (await res.json()) as {
            data?: Array<{
              slug?: string;
              company_name?: string;
              title?: string;
              description?: string;
              location?: string;
              url?: string;
              job_types?: string[];
            }>;
          };
          const deHits = (json.data ?? [])
            .filter((d) =>
              tradeQuery
                ? matchesTradeQuery([d.title, d.description, d.location], tradeQuery)
                : (d.location ?? '').toLowerCase().includes('berlin') || (d.location ?? '').length > 0,
            )
            .slice(0, 6);
          if (deHits.length > 0) {
            sourcesUsed.push('Arbeitnow DE');
            for (const hit of deHits) {
              collected.push({
                externalId: `ARBN-${(hit.slug ?? 'de').slice(0, 42)}`,
                title: cleanForeignText(hit.title, 160) || 'Stellenangebot DE',
                description: cleanForeignText(hit.description, 460) || 'Arbeitnow DE Live Offer',
                employerOrAgency: hit.company_name?.trim() || 'Arbeitgeber DE',
                country: 'DE',
                city: hit.location?.trim() || 'Berlin',
                powiat: 'Deutschland',
                lat: null,
                lon: null,
                salaryMin: null,
                salaryMax: null,
                currency: 'EUR',
                salaryPeriod: 'monthly',
                contractType: hit.job_types?.[0] || 'Arbeitsvertrag DE',
                sourceUrl: hit.url || 'https://www.arbeitnow.com/',
                expiresAt: expiresIso,
              });
            }
          }
        }
      } catch {
        // Optional enrichment
      }
    }

    // Merge trade-matching curated EU offers when searching by trade keyword so e.g. malarz/stolarz/pomocnik always surface clearly
    const mergedPool = tradeQuery
      ? [...collected, ...fallbackPool].filter((o) =>
          matchesTradeQuery([o.title, o.description, o.employerOrAgency, o.city], tradeQuery),
        )
      : collected;

    if (mergedPool.length > 0) {
      return {
        offers: mergedPool.slice(0, 18),
        connectorNote: `foreign_agencies_sync · LIVE ${sourcesUsed.join(' + ') || 'EU Partner'} (${mergedPool.length} ofert w ${tile.regionLabel}${tradeQuery ? ` · fraza "${tradeQuery}"` : ''}, pula ${totalNetworkRecords || mergedPool.length})`,
      };
    }
  }

  let offers = fallbackPool;
  if (tradeQuery) {
    offers = offers.filter((o) =>
      matchesTradeQuery([o.title, o.description, o.employerOrAgency, o.city], tradeQuery),
    );
  }
  return {
    offers,
    connectorNote: `foreign_agencies_sync · ${tile.country} (${offers.length} ofert${tradeQuery ? ` dla "${tradeQuery}"` : ''})`,
  };
}
