import fs from 'fs';
import { fetchForeignAgencyTileOffers } from './foreignAgenciesSync.js';
import { geocodeLocation, haversineKm } from './geocoder.js';
import { reconcileTileOffers } from './hashAndStatus.js';
import { fetchPupCbopTileOffers } from './pupCbopSync.js';
import { matchesTradeQuery } from './tradeSearch.js';
import type {
  JobSourceTileConfig,
  JobSourceType,
  JobSyncLogEntry,
  NormalizedJobOffer,
} from './types.js';

const CACHE_SNAPSHOT_PATH = '/tmp/mtcwork-on-demand-jobs.json';

const INITIAL_JOB_TILES: JobSourceTileConfig[] = [
  {
    tileId: 'tile-pup-mazowsze',
    name: 'CBOP / PUP Mazowsze (Warszawa, Radom, Piaseczno)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. mazowieckie',
    centerLat: 52.2297,
    centerLon: 21.0122,
    coverageRadiusKm: 140,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=14',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-dolnoslaskie',
    name: 'CBOP / PUP Dolny Śląsk (Wrocław, Legnica, Oława)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. dolnośląskie',
    centerLat: 51.1079,
    centerLon: 17.0385,
    coverageRadiusKm: 135,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=02',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-kujawsko-pomorskie',
    name: 'CBOP / PUP Kujawsko-Pomorskie (Bydgoszcz, Toruń)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. kujawsko-pomorskie',
    centerLat: 53.1235,
    centerLon: 18.0084,
    coverageRadiusKm: 120,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=04',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-lubelskie',
    name: 'CBOP / PUP Lubelskie (Lublin, Zamość, Chełm)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. lubelskie',
    centerLat: 51.2465,
    centerLon: 22.5684,
    coverageRadiusKm: 130,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=06',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-lubuskie',
    name: 'CBOP / PUP Lubuskie (Zielona Góra, Gorzów Wlkp.)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. lubuskie',
    centerLat: 51.9356,
    centerLon: 15.5062,
    coverageRadiusKm: 120,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=08',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-lodzkie',
    name: 'CBOP / PUP Łódzkie (Łódź, Piotrków Tryb.)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. łódzkie',
    centerLat: 51.7592,
    centerLon: 19.456,
    coverageRadiusKm: 120,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=10',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-malopolskie',
    name: 'CBOP / PUP Małopolska (Kraków, Tarnów, Nowy Sącz)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. małopolskie',
    centerLat: 50.0647,
    centerLon: 19.945,
    coverageRadiusKm: 125,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=12',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-opolskie',
    name: 'CBOP / PUP Opolskie (Opole, Kędzierzyn-Koźle, Nysa)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. opolskie',
    centerLat: 50.6751,
    centerLon: 17.9213,
    coverageRadiusKm: 100,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=16',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-podkarpackie',
    name: 'CBOP / PUP Podkarpackie (Rzeszów, Przemyśl, Krosno)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. podkarpackie',
    centerLat: 50.0412,
    centerLon: 21.9991,
    coverageRadiusKm: 125,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=18',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-podlaskie',
    name: 'CBOP / PUP Podlaskie (Białystok, Suwałki, Łomża)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. podlaskie',
    centerLat: 53.1325,
    centerLon: 23.1688,
    coverageRadiusKm: 130,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=20',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-pomorskie',
    name: 'CBOP / PUP Pomorze (Gdańsk, Gdynia, Słupsk)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. pomorskie',
    centerLat: 54.352,
    centerLon: 18.6466,
    coverageRadiusKm: 125,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=22',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-slaskie',
    name: 'CBOP / PUP Śląsk (Katowice, Gliwice, Częstochowa)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. śląskie',
    centerLat: 50.2649,
    centerLon: 19.0238,
    coverageRadiusKm: 110,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=24',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-swietokrzyskie',
    name: 'CBOP / PUP Świętokrzyskie (Kielce, Ostrowiec Św.)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. świętokrzyskie',
    centerLat: 50.8661,
    centerLon: 20.6286,
    coverageRadiusKm: 105,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=26',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-warminsko-mazurskie',
    name: 'CBOP / PUP Warmińsko-Mazurskie (Olsztyn, Elbląg, Ełk)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. warmińsko-mazurskie',
    centerLat: 53.7784,
    centerLon: 20.4801,
    coverageRadiusKm: 135,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=28',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-wielkopolskie',
    name: 'CBOP / PUP Wielkopolska (Poznań, Kalisz, Piła)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. wielkopolskie',
    centerLat: 52.4064,
    centerLon: 16.9252,
    coverageRadiusKm: 135,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=30',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-pup-zachodniopomorskie',
    name: 'CBOP / PUP Zachodniopomorskie (Szczecin, Koszalin)',
    sourceType: 'pup_cbop_sync',
    country: 'PL',
    regionLabel: 'Woj. zachodniopomorskie',
    centerLat: 53.4285,
    centerLon: 14.5528,
    coverageRadiusKm: 135,
    endpointUrl: 'https://oferty.praca.gov.pl/portal/api/oferta/wyszukaj?wojewodztwo=32',
    connectorMode: 'live_cbop_api_with_fallback',
    ttlSeconds: 900,
    active: true,
    lastSyncedAt: null,
  },
  // 4 Foreign Markets: NL, DE, BE, NO
  {
    tileId: 'tile-agency-nl-limburg',
    name: 'Agencja NL · Limburg & Brabant (Venlo / Eindhoven)',
    sourceType: 'foreign_agencies_sync',
    country: 'NL',
    regionLabel: 'Holandia · Limburg & Brabant',
    centerLat: 51.3704,
    centerLon: 6.1724,
    coverageRadiusKm: 90,
    endpointUrl: 'https://europa.eu/eures/portal/jv-se/home',
    connectorMode: 'partner_agency_feed',
    ttlSeconds: 600,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-agency-nl-rotterdam',
    name: 'Agencja NL · Zuid-Holland (Rotterdam & Den Haag)',
    sourceType: 'foreign_agencies_sync',
    country: 'NL',
    regionLabel: 'Holandia · Zuid-Holland',
    centerLat: 51.9244,
    centerLon: 4.4777,
    coverageRadiusKm: 80,
    endpointUrl: 'https://europa.eu/eures/portal/jv-se/home',
    connectorMode: 'partner_agency_feed',
    ttlSeconds: 600,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-agency-de-berlin',
    name: 'Agencja DE · Berlin & Brandenburg Staffing',
    sourceType: 'foreign_agencies_sync',
    country: 'DE',
    regionLabel: 'Niemcy · Berlin & Brandenburg',
    centerLat: 52.52,
    centerLon: 13.405,
    coverageRadiusKm: 110,
    endpointUrl: 'https://europa.eu/eures/portal/jv-se/home',
    connectorMode: 'partner_agency_feed',
    ttlSeconds: 600,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-agency-be-antwerp',
    name: 'Agencja BE · Vlaanderen Techniek (Antwerpia & Gent)',
    sourceType: 'foreign_agencies_sync',
    country: 'BE',
    regionLabel: 'Belgia · Flandria',
    centerLat: 51.2194,
    centerLon: 4.4025,
    coverageRadiusKm: 85,
    endpointUrl: 'https://europa.eu/eures/portal/jv-se/home',
    connectorMode: 'partner_agency_feed',
    ttlSeconds: 600,
    active: true,
    lastSyncedAt: null,
  },
  {
    tileId: 'tile-agency-no-oslo',
    name: 'Agencja NO · Nordic Bygg Bemanning (Oslo & Drammen)',
    sourceType: 'foreign_agencies_sync',
    country: 'NO',
    regionLabel: 'Norwegia · Oslo & Viken',
    centerLat: 59.9139,
    centerLon: 10.7522,
    coverageRadiusKm: 100,
    endpointUrl: 'https://europa.eu/eures/portal/jv-se/home',
    connectorMode: 'partner_agency_feed',
    ttlSeconds: 600,
    active: true,
    lastSyncedAt: null,
  },
];

interface PersistedJobStore {
  tiles: Record<string, { lastSyncedAt: string | null }>;
  offersByTile: Record<string, NormalizedJobOffer[]>;
  syncLogs: JobSyncLogEntry[];
}

class OnDemandJobService {
  private tiles: JobSourceTileConfig[];
  private offersByTile: Map<string, NormalizedJobOffer[]>;
  private syncLogs: JobSyncLogEntry[];

  constructor() {
    this.tiles = INITIAL_JOB_TILES.map((t) => ({ ...t }));
    this.offersByTile = new Map();
    this.syncLogs = [];
    this.loadSnapshot();
  }

  private loadSnapshot() {
    try {
      if (!fs.existsSync(CACHE_SNAPSHOT_PATH)) return;
      const raw = fs.readFileSync(CACHE_SNAPSHOT_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedJobStore>;
      if (parsed.tiles) {
        this.tiles = this.tiles.map((t) => ({
          ...t,
          lastSyncedAt: parsed.tiles?.[t.tileId]?.lastSyncedAt ?? t.lastSyncedAt,
        }));
      }
      if (parsed.offersByTile) {
        for (const [tileId, offers] of Object.entries(parsed.offersByTile)) {
          if (Array.isArray(offers)) {
            this.offersByTile.set(tileId, offers);
          }
        }
      }
      if (Array.isArray(parsed.syncLogs)) {
        this.syncLogs = parsed.syncLogs.slice(0, 50);
      }
    } catch {
      // Ignore corrupt cache snapshot safely
    }
  }

  private saveSnapshot() {
    try {
      const snapshot: PersistedJobStore = {
        tiles: Object.fromEntries(this.tiles.map((t) => [t.tileId, { lastSyncedAt: t.lastSyncedAt }])),
        offersByTile: Object.fromEntries(this.offersByTile.entries()),
        syncLogs: this.syncLogs.slice(0, 50),
      };
      fs.writeFileSync(CACHE_SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2), 'utf8');
    } catch {
      // Ignore write error cleanly
    }
  }

  private isTileCacheFresh(tile: JobSourceTileConfig, nowMs = Date.now()): boolean {
    if (!tile.lastSyncedAt) return false;
    const syncedMs = Date.parse(tile.lastSyncedAt);
    if (!Number.isFinite(syncedMs)) return false;
    return nowMs - syncedMs < tile.ttlSeconds * 1000;
  }

  private toPublicTile(tile: JobSourceTileConfig) {
    const cachedOffers = this.offersByTile.get(tile.tileId) ?? [];
    return {
      ...tile,
      cacheFresh: this.isTileCacheFresh(tile),
      cachedCount: cachedOffers.filter((o) => o.status !== 'EXPIRED').length,
    };
  }

  getTilesMetadata() {
    return this.tiles.map((t) => this.toPublicTile(t));
  }

  getRecentSyncLogs(limit = 20): JobSyncLogEntry[] {
    return this.syncLogs.slice(0, Math.max(1, Math.min(50, limit)));
  }

  resolveCity(query: string, country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO' = 'PL') {
    return geocodeLocation(query, undefined, country);
  }

  private async runConnectorForTile(
    tile: JobSourceTileConfig,
    triggerType: JobSyncLogEntry['triggerType'],
    options?: { query?: string; city?: string },
  ): Promise<{ offers: NormalizedJobOffer[]; syncLog: JobSyncLogEntry }> {
    const t0 = Date.now();
    const nowIso = new Date().toISOString();
    const hasSearchFilter = Boolean(options?.query?.trim() || (options?.city && options.city !== 'Wszystkie'));

    const { offers: rawOffers, connectorNote } =
      tile.sourceType === 'foreign_agencies_sync'
        ? await fetchForeignAgencyTileOffers(tile, options)
        : await fetchPupCbopTileOffers(tile, options);

    const existing = hasSearchFilter ? [] : (this.offersByTile.get(tile.tileId) ?? []);
    const reconciled = reconcileTileOffers(tile, rawOffers, existing, nowIso);

    if (!hasSearchFilter) {
      tile.lastSyncedAt = nowIso;
      this.offersByTile.set(tile.tileId, reconciled.offers);
    }

    const syncLog: JobSyncLogEntry = {
      id: `sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      triggerType,
      tileId: tile.tileId,
      queryLat: null,
      queryLon: null,
      radiusKm: null,
      cacheHit: false,
      fetchedCount: rawOffers.length,
      createdCount: reconciled.createdCount,
      updatedCount: reconciled.updatedCount,
      expiredCount: reconciled.expiredCount,
      durationMs: Math.max(1, Date.now() - t0),
      connectorNote,
      executedAt: nowIso,
    };

    this.syncLogs = [syncLog, ...this.syncLogs].slice(0, 50);
    this.saveSnapshot();

    return { offers: reconciled.offers, syncLog };
  }

  /**
   * TRIGGER 1: Tile Click (`onTileClick(tileId)`) with optional live keyword `query` & `city`.
   */
  async onTileClick(
    tileId: string,
    options?: {
      forceRefresh?: boolean;
      includeExpired?: boolean;
      triggerType?: 'tile_click' | 'tile_refresh';
      query?: string;
      city?: string;
    },
  ) {
    const tile = this.tiles.find((t) => t.tileId === tileId);
    if (!tile) {
      return null;
    }

    const queryText = options?.query?.trim() ?? '';
    const cityText = options?.city?.trim() ?? '';
    const hasCustomQuery = Boolean(queryText || (cityText && cityText !== 'Wszystkie'));
    const forceRefresh = Boolean(options?.forceRefresh) || hasCustomQuery;
    const includeExpired = Boolean(options?.includeExpired);
    const triggerType = options?.triggerType ?? (forceRefresh ? 'tile_refresh' : 'tile_click');
    const t0 = Date.now();

    let offers: NormalizedJobOffer[];
    let cacheHit = false;
    let syncLog: JobSyncLogEntry;

    if (!forceRefresh && this.isTileCacheFresh(tile) && this.offersByTile.has(tile.tileId)) {
      cacheHit = true;
      const nowMs = Date.now();
      offers = (this.offersByTile.get(tile.tileId) ?? []).map((o) =>
        new Date(o.expiresAt).getTime() <= nowMs ? { ...o, status: 'EXPIRED' } : o,
      );
      this.offersByTile.set(tile.tileId, offers);
      syncLog = {
        id: `sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        triggerType,
        tileId: tile.tileId,
        queryLat: null,
        queryLon: null,
        radiusKm: null,
        cacheHit: true,
        fetchedCount: offers.length,
        createdCount: 0,
        updatedCount: 0,
        expiredCount: 0,
        durationMs: Math.max(1, Date.now() - t0),
        connectorNote: `TTL cache hit (${tile.ttlSeconds}s) dla kafelka ${tile.tileId}`,
        executedAt: new Date().toISOString(),
      };
      this.syncLogs = [syncLog, ...this.syncLogs].slice(0, 50);
      this.saveSnapshot();
    } else {
      const synced = await this.runConnectorForTile(tile, triggerType, {
        query: queryText,
        city: cityText,
      });
      offers = synced.offers;
      syncLog = synced.syncLog;
    }

    const visibleOffers = offers
      .filter((o) => includeExpired || o.status !== 'EXPIRED')
      .filter((o) => (!queryText ? true : matchesTradeQuery([o.title, o.description, o.employerOrAgency, o.city], queryText)))
      .map((o) => ({
        ...o,
        distanceKm: haversineKm(tile.centerLat, tile.centerLon, o.lat, o.lon),
      }));

    return {
      tile: this.toPublicTile(tile),
      cacheHit,
      totalOffers: visibleOffers.length,
      offers: visibleOffers,
      syncLog,
    };
  }

  /**
   * Country-scoped search across NL / DE / BE / NO tiles with keyword query (malarz, stolarz, pomocnik...).
   */
  async searchForeignByCountry(params: {
    country: 'NL' | 'DE' | 'BE' | 'NO';
    query?: string;
    city?: string;
    forceRefresh?: boolean;
  }) {
    const countryTiles = this.tiles.filter(
      (t) => t.sourceType === 'foreign_agencies_sync' && t.country === params.country && t.active,
    );
    const allOffers: NormalizedJobOffer[] = [];
    const seenIds = new Set<string>();
    const logs: JobSyncLogEntry[] = [];

    for (const tile of countryTiles) {
      const res = await this.onTileClick(tile.tileId, {
        forceRefresh: params.forceRefresh,
        query: params.query,
        city: params.city,
      });
      if (res) {
        logs.push(res.syncLog);
        for (const o of res.offers) {
          if (!seenIds.has(o.externalId)) {
            seenIds.add(o.externalId);
            allOffers.push(o);
          }
        }
      }
    }

    const filteredCity = params.city?.trim().toLowerCase();
    const finalOffers =
      filteredCity && filteredCity !== 'wszystkie'
        ? allOffers.filter(
            (o) =>
              o.city.toLowerCase().includes(filteredCity) ||
              (o.powiat ?? '').toLowerCase().includes(filteredCity),
          )
        : allOffers;

    return {
      country: params.country,
      tiles: countryTiles.map((t) => this.toPublicTile(t)),
      totalOffers: finalOffers.length,
      offers: finalOffers,
      connectorNote: logs[0]?.connectorNote ?? `foreign_agencies_sync (${params.country})`,
    };
  }

  /**
   * TRIGGER 2: Geolocation Search (`lat`, `lon`, `radiusKm`)
   */
  async queryNearbyJobs(params: {
    lat: number;
    lon: number;
    radiusKm: number;
    sourceType?: JobSourceType;
    forceRefresh?: boolean;
    includeExpired?: boolean;
    query?: string;
  }) {
    const t0 = Date.now();
    const {
      lat,
      lon,
      radiusKm,
      sourceType,
      forceRefresh = false,
      includeExpired = false,
      query: searchQuery,
    } = params;

    const matchingTiles = this.tiles.filter((tile) => {
      if (!tile.active) return false;
      if (sourceType && tile.sourceType !== sourceType) return false;
      const centerDistKm = haversineKm(lat, lon, tile.centerLat, tile.centerLon);
      return centerDistKm <= radiusKm + tile.coverageRadiusKm;
    });

    const syncedTileIds: string[] = [];
    const cacheHitTileIds: string[] = [];

    for (const tile of matchingTiles) {
      if (!forceRefresh && this.isTileCacheFresh(tile) && this.offersByTile.has(tile.tileId)) {
        cacheHitTileIds.push(tile.tileId);
      } else {
        await this.runConnectorForTile(tile, 'geo_query', { query: searchQuery });
        syncedTileIds.push(tile.tileId);
      }
    }

    const nowMs = Date.now();
    const matchedOffers: NormalizedJobOffer[] = [];

    for (const tile of matchingTiles) {
      const tileOffers = this.offersByTile.get(tile.tileId) ?? [];
      for (const offer of tileOffers) {
        const effectiveStatus =
          new Date(offer.expiresAt).getTime() <= nowMs ? 'EXPIRED' : offer.status;
        if (!includeExpired && effectiveStatus === 'EXPIRED') continue;
        if (searchQuery && !matchesTradeQuery([offer.title, offer.description, offer.city], searchQuery)) {
          continue;
        }
        const dist = haversineKm(lat, lon, offer.lat, offer.lon);
        if (dist <= radiusKm) {
          matchedOffers.push({
            ...offer,
            status: effectiveStatus,
            distanceKm: dist,
          });
        }
      }
    }

    matchedOffers.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

    const syncLog: JobSyncLogEntry = {
      id: `geo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      triggerType: 'geo_query',
      tileId: matchingTiles.map((t) => t.tileId).join(', ') || null,
      queryLat: lat,
      queryLon: lon,
      radiusKm,
      cacheHit: syncedTileIds.length === 0 && cacheHitTileIds.length > 0,
      fetchedCount: matchedOffers.length,
      createdCount: 0,
      updatedCount: 0,
      expiredCount: 0,
      durationMs: Math.max(1, Date.now() - t0),
      connectorNote: `Geo (${lat.toFixed(3)}, ${lon.toFixed(3)}) r=${radiusKm}km · ${matchingTiles.length} kafelków (${syncedTileIds.length} odświeżonych, ${cacheHitTileIds.length} z cache)`,
      executedAt: new Date().toISOString(),
    };

    this.syncLogs = [syncLog, ...this.syncLogs].slice(0, 50);
    this.saveSnapshot();

    return {
      center: { lat, lon },
      radiusKm,
      matchedTiles: matchingTiles.map((t) => this.toPublicTile(t)),
      syncedTileIds,
      cacheHitTileIds,
      totalOffers: matchedOffers.length,
      offers: matchedOffers,
      syncLog,
    };
  }
}

export const onDemandJobService = new OnDemandJobService();
