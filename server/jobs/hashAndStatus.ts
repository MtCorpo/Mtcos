import crypto from 'crypto';
import { resolveOfferCoordinates } from './geocoder.js';
import type { JobSourceTileConfig, NormalizedJobOffer, RawExternalJobPayload } from './types.js';

export function computeOfferContentHash(payload: {
  externalId: string;
  title: string;
  description: string;
  city: string;
  country: string;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string;
  contractType: string;
  expiresAt: string;
}): string {
  const canonical = JSON.stringify({
    externalId: payload.externalId,
    title: payload.title.trim(),
    description: payload.description.trim(),
    city: payload.city.trim(),
    country: payload.country,
    salaryMin: payload.salaryMin,
    salaryMax: payload.salaryMax,
    currency: payload.currency,
    contractType: payload.contractType.trim(),
    expiresAt: payload.expiresAt,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function deterministicUuidFromKey(key: string): string {
  const hex = crypto.createHash('sha256').update(key).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function reconcileTileOffers(
  tile: JobSourceTileConfig,
  rawOffers: RawExternalJobPayload[],
  existingForTile: NormalizedJobOffer[],
  nowIso: string,
): {
  offers: NormalizedJobOffer[];
  createdCount: number;
  updatedCount: number;
  expiredCount: number;
} {
  const nowMs = new Date(nowIso).getTime();
  const existingMap = new Map(existingForTile.map((o) => [o.externalId, o]));
  const seenExternalIds = new Set<string>();

  let createdCount = 0;
  let updatedCount = 0;
  let expiredCount = 0;

  const result: NormalizedJobOffer[] = [];

  for (const raw of rawOffers) {
    seenExternalIds.add(raw.externalId);
    const coords = resolveOfferCoordinates(raw.lat, raw.lon, raw.city, raw.powiat, raw.country);
    const contentHash = computeOfferContentHash(raw);
    const isExpiredByDate = new Date(raw.expiresAt).getTime() <= nowMs;
    const prev = existingMap.get(raw.externalId);

    let status: NormalizedJobOffer['status'] = 'ACTIVE';
    if (isExpiredByDate) {
      status = 'EXPIRED';
      if (!prev || prev.status !== 'EXPIRED') expiredCount += 1;
    } else if (!prev) {
      status = 'ACTIVE';
      createdCount += 1;
    } else if (prev.contentHash !== contentHash) {
      status = 'UPDATED';
      updatedCount += 1;
    } else {
      status = prev.status === 'EXPIRED' ? 'ACTIVE' : prev.status;
    }

    result.push({
      id: prev?.id ?? deterministicUuidFromKey(`${tile.tileId}:${raw.externalId}`),
      externalId: raw.externalId,
      tileId: tile.tileId,
      sourceType: tile.sourceType,
      sourceName: tile.name,
      title: raw.title,
      description: raw.description,
      employerOrAgency: raw.employerOrAgency,
      country: raw.country,
      city: raw.city,
      powiat: raw.powiat,
      lat: coords.lat,
      lon: coords.lon,
      geocodedAuto: coords.geocodedAuto,
      salaryMin: raw.salaryMin,
      salaryMax: raw.salaryMax,
      currency: raw.currency,
      salaryPeriod: raw.salaryPeriod,
      contractType: raw.contractType,
      status,
      contentHash,
      sourceUrl: raw.sourceUrl,
      expiresAt: raw.expiresAt,
      firstSeenAt: prev?.firstSeenAt ?? nowIso,
      lastSyncedAt: nowIso,
      updatedAt: !prev || prev.contentHash !== contentHash || status === 'EXPIRED' ? nowIso : prev.updatedAt,
    });
  }

  // Mark missing offers that were previously active as EXPIRED instead of deleting history silently
  for (const prev of existingForTile) {
    if (!seenExternalIds.has(prev.externalId)) {
      if (prev.status !== 'EXPIRED') {
        expiredCount += 1;
      }
      result.push({
        ...prev,
        status: 'EXPIRED',
        lastSyncedAt: nowIso,
        updatedAt: prev.status === 'EXPIRED' ? prev.updatedAt : nowIso,
      });
    }
  }

  return {
    offers: result,
    createdCount,
    updatedCount,
    expiredCount,
  };
}
