export type JobSourceType = 'foreign_agencies_sync' | 'pup_cbop_sync';
export type JobOfferStatus = 'ACTIVE' | 'UPDATED' | 'EXPIRED';

export interface JobSourceTileConfig {
  tileId: string;
  name: string;
  sourceType: JobSourceType;
  country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
  regionLabel: string;
  centerLat: number;
  centerLon: number;
  coverageRadiusKm: number;
  endpointUrl: string;
  connectorMode: 'live_cbop_api_with_fallback' | 'partner_agency_feed';
  ttlSeconds: number;
  active: boolean;
  lastSyncedAt: string | null;
}

export interface RawExternalJobPayload {
  externalId: string;
  title: string;
  description: string;
  employerOrAgency: string;
  country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
  city: string;
  powiat?: string;
  lat?: number | null;
  lon?: number | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: 'PLN' | 'EUR' | 'NOK';
  salaryPeriod: 'hourly' | 'monthly' | 'project';
  contractType: string;
  sourceUrl: string;
  expiresAt: string;
}

export interface NormalizedJobOffer {
  id: string;
  externalId: string;
  tileId: string;
  sourceType: JobSourceType;
  sourceName: string;
  title: string;
  description: string;
  employerOrAgency: string;
  country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
  city: string;
  powiat?: string;
  lat: number;
  lon: number;
  geocodedAuto: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: 'PLN' | 'EUR' | 'NOK';
  salaryPeriod: 'hourly' | 'monthly' | 'project';
  contractType: string;
  status: JobOfferStatus;
  contentHash: string;
  sourceUrl: string;
  expiresAt: string;
  firstSeenAt: string;
  lastSyncedAt: string;
  updatedAt: string;
  distanceKm?: number;
}

export interface JobSyncLogEntry {
  id: string;
  triggerType: 'tile_click' | 'tile_refresh' | 'geo_query';
  tileId: string | null;
  queryLat: number | null;
  queryLon: number | null;
  radiusKm: number | null;
  cacheHit: boolean;
  fetchedCount: number;
  createdCount: number;
  updatedCount: number;
  expiredCount: number;
  durationMs: number;
  connectorNote: string;
  executedAt: string;
}
