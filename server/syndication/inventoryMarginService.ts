import fs from 'node:fs';
import path from 'node:path';
import type {
  CanonicalProduct,
  ChannelId,
  EntityId,
  FxRates,
  MarginPricingRule,
  StockStrategy,
  StockSyncEvent,
  SubsidiaryMarginProfile,
} from '../../src/types/mtc.js';
import {
  ALL_CHANNELS,
  DEFAULT_PRICING_RULES,
  SUBSIDIARY_MARGIN_PROFILES,
  applyCentralInventoryTransition,
  calculateChannelPrice,
  evaluateEligibility,
  getSellableStock,
  resolvePricingRule,
} from '../../src/lib/syndicationEngine.js';

export interface CentralSyncBroadcastReceipt {
  id: string;
  timestamp: string;
  productId: string;
  sku: string;
  entityId: EntityId;
  action: 'stock_sync' | 'instant_oos' | 'oos_restore' | 'margin_recalc';
  sellableAfter: number;
  stockVersionAfter: number;
  oosTriggered: boolean;
  oosRestored: boolean;
  pausedChannels: ChannelId[];
  restoredChannels: ChannelId[];
  allocations: Record<ChannelId, number>;
  channelPayloadsDispatched: {
    channelId: ChannelId;
    status: string;
    quantity: number;
    grossPriceChannel: number;
    currency: string;
    effectiveMarginPct: number;
  }[];
  event: StockSyncEvent;
}

const SYNC_LOG_PATH = path.join(process.cwd(), '.mtc-syndication-events.json');
const MAX_SERVER_EVENTS = 80;

type SyncEventListener = (receipt: CentralSyncBroadcastReceipt) => void;
const syncListeners = new Set<SyncEventListener>();

export function subscribeToStockSyncEvents(listener: SyncEventListener): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

export function getStockSyncSubscriberCount(): number {
  return syncListeners.size;
}

function broadcastStockSyncEvent(receipt: CentralSyncBroadcastReceipt): void {
  for (const listener of syncListeners) {
    try {
      listener(receipt);
    } catch {
      // Isolate individual disconnected stream listeners
    }
  }
}

function readServerLog(): CentralSyncBroadcastReceipt[] {
  try {
    if (!fs.existsSync(SYNC_LOG_PATH)) return [];
    const raw = fs.readFileSync(SYNC_LOG_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CentralSyncBroadcastReceipt[]) : [];
  } catch {
    return [];
  }
}

function appendServerLog(receipt: CentralSyncBroadcastReceipt): void {
  try {
    const existing = readServerLog();
    const next = [receipt, ...existing].slice(0, MAX_SERVER_EVENTS);
    fs.writeFileSync(SYNC_LOG_PATH, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // Non-fatal persistence safeguard
  }
}

export function getSubsidiaryProfilesPayload(): {
  profiles: Record<EntityId, SubsidiaryMarginProfile>;
  channels: ChannelId[];
  recentBroadcasts: CentralSyncBroadcastReceipt[];
} {
  return {
    profiles: SUBSIDIARY_MARGIN_PROFILES,
    channels: ALL_CHANNELS,
    recentBroadcasts: readServerLog().slice(0, 20),
  };
}

export function computeSubsidiaryMarginBreakdownServer(params: {
  products?: CanonicalProduct[];
  fxRates?: Partial<FxRates>;
  customProfiles?: Partial<Record<EntityId, Partial<SubsidiaryMarginProfile>>>;
}) {
  const fx: FxRates = {
    PLN: 1,
    EUR: Number(params.fxRates?.EUR ?? 4.28),
    USD: Number(params.fxRates?.USD ?? 3.96),
    GBP: Number(params.fxRates?.GBP ?? 5.02),
    updatedAt: new Date().toISOString(),
  };
  const products = Array.isArray(params.products) ? params.products : [];
  const entityIds: EntityId[] = [
    'dillocrocodillo',
    'rec-global-eco',
    'mikro-kropelka',
    'micro-med',
    'ghost-drive',
  ];

  const bySubsidiary = entityIds.map((entityId) => {
    const profile = {
      ...SUBSIDIARY_MARGIN_PROFILES[entityId],
      ...(params.customProfiles?.[entityId] ?? {}),
    };
    const scoped = products.filter((p) => p.entityId === entityId);
    const channelTotals: Record<
      ChannelId,
      { count: number; avgTargetMarginPct: number; avgEffectiveMarginPct: number; avgNetProfitPln: number }
    > = {
      olx: { count: 0, avgTargetMarginPct: 0, avgEffectiveMarginPct: 0, avgNetProfitPln: 0 },
      allegro: { count: 0, avgTargetMarginPct: 0, avgEffectiveMarginPct: 0, avgNetProfitPln: 0 },
      temu: { count: 0, avgTargetMarginPct: 0, avgEffectiveMarginPct: 0, avgNetProfitPln: 0 },
      ebay: { count: 0, avgTargetMarginPct: 0, avgEffectiveMarginPct: 0, avgNetProfitPln: 0 },
      amazon: { count: 0, avgTargetMarginPct: 0, avgEffectiveMarginPct: 0, avgNetProfitPln: 0 },
    };

    let weightedMarginSum = 0;
    let weightTotal = 0;
    let projectedNetProfitPln = 0;
    let oosCount = 0;

    for (const p of scoped) {
      const sellable = getSellableStock(p);
      if (sellable <= 0) oosCount += 1;

      for (const ch of ALL_CHANNELS) {
        if (!evaluateEligibility(p, ch).allowed) continue;
        const rule: MarginPricingRule = resolvePricingRule(
          p,
          ch,
          DEFAULT_PRICING_RULES,
          params.customProfiles,
        );
        const calc = calculateChannelPrice(p.baseCostNetPln, {
          ...rule,
          fxRateToPln: rule.currency === 'EUR' ? fx.EUR : rule.currency === 'USD' ? fx.USD : 1,
        });
        const bucket = channelTotals[ch];
        bucket.count += 1;
        bucket.avgTargetMarginPct += rule.targetMarginValue;
        bucket.avgEffectiveMarginPct += calc.effectiveMarginPct;
        bucket.avgNetProfitPln += calc.actualNetProfitPln;

        const w = Math.max(1, p.channelStates[ch]?.allocatedStock || sellable);
        if (p.channelStates[ch]?.status === 'published' && sellable > 0) {
          weightedMarginSum += calc.effectiveMarginPct * w;
          weightTotal += w;
          projectedNetProfitPln += calc.actualNetProfitPln * Math.min(sellable, w);
        }
      }
    }

    for (const ch of ALL_CHANNELS) {
      const b = channelTotals[ch];
      if (b.count > 0) {
        b.avgTargetMarginPct = Math.round((b.avgTargetMarginPct / b.count) * 10) / 10;
        b.avgEffectiveMarginPct = Math.round((b.avgEffectiveMarginPct / b.count) * 10) / 10;
        b.avgNetProfitPln = Math.round((b.avgNetProfitPln / b.count) * 100) / 100;
      } else {
        b.avgTargetMarginPct = profile.baseTargetMarginPct + (profile.channelMarginDelta[ch] ?? 0);
      }
    }

    return {
      entityId,
      profile,
      skuCount: scoped.length,
      oosCount,
      weightedAvgMarginPct:
        weightTotal > 0 ? Math.round((weightedMarginSum / weightTotal) * 10) / 10 : profile.baseTargetMarginPct,
      projectedNetProfitPln: Math.round(projectedNetProfitPln * 100) / 100,
      byChannel: channelTotals,
    };
  });

  return {
    fxRates: fx,
    computedAt: new Date().toISOString(),
    bySubsidiary,
  };
}

export function executeCentralStockSyncServer(params: {
  product: CanonicalProduct;
  kind: 'sale' | 'restock' | 'conflict' | 'buffer_change' | 'force_oos' | 'sync_all';
  channel?: ChannelId;
  qty?: number;
  newBuffer?: number;
  newStrategy?: StockStrategy;
  fxRates?: Partial<FxRates>;
  customProfiles?: Partial<Record<EntityId, Partial<SubsidiaryMarginProfile>>>;
}): CentralSyncBroadcastReceipt & { updatedProduct: CanonicalProduct } {
  const transition = applyCentralInventoryTransition(params.product, {
    kind: params.kind,
    channel: params.channel,
    qty: params.qty,
    newBuffer: params.newBuffer,
    newStrategy: params.newStrategy,
  });

  const fx: FxRates = {
    PLN: 1,
    EUR: Number(params.fxRates?.EUR ?? 4.28),
    USD: Number(params.fxRates?.USD ?? 3.96),
    GBP: Number(params.fxRates?.GBP ?? 5.02),
    updatedAt: new Date().toISOString(),
  };

  const channelPayloadsDispatched = ALL_CHANNELS.map((ch) => {
    const rule = resolvePricingRule(
      transition.updatedProduct,
      ch,
      DEFAULT_PRICING_RULES,
      params.customProfiles,
    );
    const calc = calculateChannelPrice(transition.updatedProduct.baseCostNetPln, {
      ...rule,
      fxRateToPln: rule.currency === 'EUR' ? fx.EUR : rule.currency === 'USD' ? fx.USD : 1,
    });
    return {
      channelId: ch,
      status: transition.updatedProduct.channelStates[ch].status,
      quantity: transition.allocations[ch],
      grossPriceChannel: calc.grossInChannelCurrency,
      currency: rule.currency,
      effectiveMarginPct: calc.effectiveMarginPct,
    };
  });

  const receipt: CentralSyncBroadcastReceipt = {
    id: `bc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: transition.event.timestamp,
    productId: transition.updatedProduct.id,
    sku: transition.updatedProduct.sku,
    entityId: transition.updatedProduct.entityId,
    action: transition.oosTriggered
      ? 'instant_oos'
      : transition.oosRestored
        ? 'oos_restore'
        : 'stock_sync',
    sellableAfter: getSellableStock(transition.updatedProduct),
    stockVersionAfter: transition.updatedProduct.stockVersion,
    oosTriggered: transition.oosTriggered,
    oosRestored: transition.oosRestored,
    pausedChannels: transition.pausedChannels,
    restoredChannels: transition.restoredChannels,
    allocations: transition.allocations,
    channelPayloadsDispatched,
    event: transition.event,
  };

  appendServerLog(receipt);
  broadcastStockSyncEvent(receipt);

  return {
    ...receipt,
    updatedProduct: transition.updatedProduct,
  };
}
