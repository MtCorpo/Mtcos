import { useState } from 'react';
import { ArrowRight, CheckCircle2, MapPin, Plus } from 'lucide-react';
import { ProductImage } from './ProductImage';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import { ALL_CHANNELS, getSellableStock } from '../lib/syndicationEngine';
import type {
  ActiveSession,
  CanonicalProduct,
  CryptoAssetModem,
  EntityDefinition,
  EntityId,
  EntityScope,
  FleetUnit,
  Locale,
  ModuleId,
  OrderRecord,
  SettlementRecord,
  SewingBatch,
  SocialPost,
  TokenDropCampaign,
} from '../types/mtc';

type OpsMode = 'catalog' | 'orders' | 'finance' | 'social' | 'fleet' | 'patterns';

interface OperationsViewProps {
  mode: OpsMode;
  locale: Locale;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  products: CanonicalProduct[];
  orders: OrderRecord[];
  settlements: SettlementRecord[];
  socialPosts: SocialPost[];
  fleet: FleetUnit[];
  sewingBatches: SewingBatch[];
  onOpenInSyndication: (productId: string) => void;
  onAdvanceOrderStatus: (orderId: string) => void;
  onAddSocialPost: (post: Omit<SocialPost, 'id'>) => void;
  onPublishSocialPost: (postId: string) => void;
  onUpdateFleetStatus: (unitId: string, status: FleetUnit['status']) => void;
  onAdvanceSewingBatch: (batchId: string) => void;
  cryptoModems?: CryptoAssetModem[];
  dropCampaigns?: TokenDropCampaign[];
  onNavigateModule?: (moduleId: ModuleId, subTab?: string) => void;
}

const SEWING_STAGES: SewingBatch['stage'][] = [
  'pattern_cad',
  'cutting',
  'sewing',
  'qc_check',
  'ready_for_stock',
];

const SEWING_STAGE_LABELS: Record<SewingBatch['stage'], Record<Locale, string>> = {
  pattern_cad: {
    pl: 'Wykrój CAD',
    en: 'CAD Pattern',
    de: 'CAD-Schnitt',
    fr: 'Patron CAD',
    es: 'Patrón CAD',
    uk: 'Лекало CAD',
  },
  cutting: {
    pl: 'Krojownia',
    en: 'Cutting',
    de: 'Zuschnitt',
    fr: 'Coupe',
    es: 'Corte',
    uk: 'Розкрій',
  },
  sewing: {
    pl: 'Szycie',
    en: 'Sewing',
    de: 'Nähen',
    fr: 'Couture',
    es: 'Costura',
    uk: 'Пошиття',
  },
  qc_check: {
    pl: 'Kontrola jakości',
    en: 'QC Check',
    de: 'Qualitätsprüfung',
    fr: 'Contrôle qualité',
    es: 'Control de calidad',
    uk: 'Контроль якості',
  },
  ready_for_stock: {
    pl: 'Na magazynie',
    en: 'Stocked in WMS',
    de: 'Im WMS-Lager',
    fr: 'En stock WMS',
    es: 'En almacén WMS',
    uk: 'На складі WMS',
  },
};

export function OperationsView({
  mode,
  locale,
  session,
  entityScope,
  entities,
  products,
  orders,
  settlements,
  socialPosts,
  fleet,
  sewingBatches,
  onOpenInSyndication,
  onAdvanceOrderStatus,
  onAddSocialPost,
  onPublishSocialPost,
  onUpdateFleetStatus,
  onAdvanceSewingBatch,
  cryptoModems = [],
  dropCampaigns = [],
  onNavigateModule,
}: OperationsViewProps) {
  const [selectedUnitId, setSelectedUnitId] = useState<string>(fleet[0]?.id ?? '');
  const [postTitle, setPostTitle] = useState('');
  const [postCaption, setPostCaption] = useState('');
  const [postPlatform, setPostPlatform] = useState<SocialPost['platform']>('Instagram');
  const [postEntity, setPostEntity] = useState<EntityId>(
    entityScope === 'all' ? session.allowedEntities[0] ?? 'dillocrocodillo' : entityScope,
  );

  const inScope = (entityId: EntityId) =>
    entityScope === 'all'
      ? session.allowAllEntities || session.allowedEntities.includes(entityId)
      : entityId === entityScope;

  const entityName = (id: EntityId) => entities.find((e) => e.id === id)?.name ?? id;

  /* 1. CATALOG */
  if (mode === 'catalog') {
    const scoped = products.filter((p) => inScope(p.entityId));
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Entity Product Catalog', 'Katalog produktów')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {tx(
              locale,
              'Isolated canonical SKU records feeding direct Webnode stores and the external Marketplace syndication engine.',
              'Odseparowane rekordy SKU zasilające sklepy Webnode oraz silnik syndykacji Marketplace.',
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {scoped.map((prod) => {
            const publishedCount = ALL_CHANNELS.filter(
              (c) => prod.channelStates[c].status === 'published',
            ).length;
            const blockedCount = ALL_CHANNELS.filter(
              (c) => prod.channelStates[c].status === 'blocked',
            ).length;
            const sellable = getSellableStock(prod);
            return (
              <article
                key={prod.id}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden border-b border-slate-200 dark:border-slate-800">
                  <ProductImage product={prod} />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span>{entityName(prod.entityId)}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono">{prod.sku}</span>
                    </div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                      {prod.title}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {prod.entityTemplateDescription}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatPln(prod.baseCostNetPln)} · {sellable} u ·{' '}
                      <span className="text-emerald-700 dark:text-emerald-400">{publishedCount} live</span>
                      {blockedCount > 0 && (
                        <span className="text-red-700 dark:text-red-400"> · {blockedCount} blk</span>
                      )}
                    </div>
                    {hasModulePermission(session, 'syndication', 'read') && (
                      <button
                        type="button"
                        onClick={() => onOpenInSyndication(prod.id)}
                        className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                      >
                        {tx(locale, 'Syndicate', 'Syndykuj')}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  /* 2. ORDERS */
  if (mode === 'orders') {
    const scoped = orders.filter((o) => inScope(o.entityId));
    const canWrite = hasModulePermission(session, 'orders', 'write');
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Unified Orders & Fulfillment', 'Zamówienia i realizacja')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {tx(locale, 'Synchronized orders from OLX, Allegro, Temu, eBay, Amazon, and direct entity stores.', 'Zsynchronizowane zamówienia ze wszystkich podpiętych kanałów sprzedaży i sklepów podmiotowych.')}
          </p>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-2.5 px-5 font-medium">Order / Date</th>
                  <th className="py-2.5 px-4 font-medium">Entity · Channel</th>
                  <th className="py-2.5 px-4 font-medium">Item / Customer</th>
                  <th className="py-2.5 px-4 font-medium text-right">Gross</th>
                  <th className="py-2.5 px-4 font-medium text-right">Fee</th>
                  <th className="py-2.5 px-4 font-medium text-right">Net Payout</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {scoped.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-5 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">{o.orderNumber}</div>
                      <div className="text-slate-400 tabular-nums">{formatShortTime(o.createdAt)}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {entityName(o.entityId)} · <span className="uppercase font-mono">{o.channel}</span>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {o.quantity}× {o.productTitle}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{o.sku}</span> · {o.customerRef}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {formatPln(o.grossTotalPln)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      −{formatPln(o.channelFeePln)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {formatPln(o.netPayoutPln)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          o.status === 'delivered'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : o.status === 'new'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-blue-700 dark:text-blue-400'
                        }
                      >
                        {o.status}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      {o.status !== 'delivered' && o.status !== 'returned' ? (
                        <button
                          type="button"
                          disabled={!canWrite}
                          onClick={() => onAdvanceOrderStatus(o.id)}
                          className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-40"
                        >
                          {tx(locale, 'Advance stage', 'Następny etap')}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {cryptoModems.length > 0 && (
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(
                    locale,
                    'Crypto Modems & Funds ($MTCtoken + 7 Memecoins)',
                    'Modemy krypto i fundusze ($MTCtoken + 7 memecoinów)',
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    locale,
                    'Ready slots for future contract addresses & ZOO/foundation drop pools (no private keys stored).',
                    'Gotowe modemy rozliczeniowe pod przyszłe emisje i pule dropów ZOO/fundacji (bez kluczy prywatnych).',
                  )}
                </p>
              </div>
              {onNavigateModule && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigateModule('crypto-treasury', 'modems')}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Konfiguruj modemy
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('crypto-treasury', 'drops')}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Dropy ZOO ({dropCampaigns.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('capital-control', 'overview_1830')}
                    className="px-2.5 py-1.5 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                  >
                    Agent Kapitałowy 18:30
                  </button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-5 font-medium">Ticker</th>
                    <th className="py-2.5 px-4 font-medium">Projekt / Podmiot</th>
                    <th className="py-2.5 px-4 font-medium">Sieć docelowa</th>
                    <th className="py-2.5 px-4 font-medium text-right">Pula ZOO / Eko</th>
                    <th className="py-2.5 px-4 font-medium text-right">Skarbiec</th>
                    <th className="py-2.5 px-4 font-medium">Env ref</th>
                    <th className="py-2.5 px-5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {cryptoModems.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-5 font-mono font-semibold text-slate-900 dark:text-white">
                        {m.ticker}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                        {m.displayName} ·{' '}
                        <span className="text-slate-400">
                          {m.entityScope === 'all' ? 'MicroTechCorpo' : entityName(m.entityScope)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{m.targetChain}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {m.allocation.zooAndNgoPct}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {m.allocation.treasuryPct}%
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">
                        {m.secretEnvRef || '—'}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {m.status === 'not_deployed' ? 'Przed emisją' : m.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* 3. FINANCE / SETTLEMENTS */
  if (mode === 'finance') {
    const scoped = settlements.filter((s) => inScope(s.entityId));
    const totals = scoped.reduce(
      (acc, r) => ({
        gross: acc.gross + r.grossSalesPln,
        comm: acc.comm + r.commissionsPln,
        vat: acc.vat + r.vatPln,
        net: acc.net + r.netSettlementPln,
      }),
      { gross: 0, comm: 0, vat: 0, net: 0 },
    );

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Separated Entity Settlements', 'Rozliczenia i prowizje podmiotów')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {tx(locale, 'Strict entity-level accounting of marketplace commissions, fulfillment costs, VAT, and net payouts.', 'Oddzielne księgi rozliczeniowe prowizji kanałów, logistyki, VAT i wypłat netto dla każdego podmiotu.')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-4">
            <div className="text-xs text-slate-500">Gross Channel Sales</div>
            <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">{formatPln(totals.gross)}</div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Marketplace Commissions</div>
            <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">−{formatPln(totals.comm)}</div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">VAT Provision (8% / 23%)</div>
            <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">−{formatPln(totals.vat)}</div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Net Settlement Payout</div>
            <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formatPln(totals.net)}</div>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-2.5 px-5 font-medium">Period</th>
                  <th className="py-2.5 px-4 font-medium">Entity (NIP)</th>
                  <th className="py-2.5 px-4 font-medium">Channel</th>
                  <th className="py-2.5 px-4 font-medium text-right">Gross</th>
                  <th className="py-2.5 px-4 font-medium text-right">Commission</th>
                  <th className="py-2.5 px-4 font-medium text-right">Fulfillment</th>
                  <th className="py-2.5 px-4 font-medium text-right">VAT</th>
                  <th className="py-2.5 px-4 font-medium text-right">Net Payout</th>
                  <th className="py-2.5 px-5 font-medium text-right">Status / Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                {scoped.map((r) => {
                  const ent = entities.find((e) => e.id === r.entityId);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5 text-slate-900 dark:text-white">{r.period}</td>
                      <td className="py-3 px-4 font-sans">
                        <span className="font-medium text-slate-900 dark:text-white">{ent?.name}</span>
                        <span className="text-slate-400 font-mono"> · {ent?.taxId}</span>
                      </td>
                      <td className="py-3 px-4 uppercase text-slate-600 dark:text-slate-300">{r.channel}</td>
                      <td className="py-3 px-4 text-right">{formatPln(r.grossSalesPln)}</td>
                      <td className="py-3 px-4 text-right text-slate-500">−{formatPln(r.commissionsPln)}</td>
                      <td className="py-3 px-4 text-right text-slate-500">−{formatPln(r.fulfillmentPln)}</td>
                      <td className="py-3 px-4 text-right text-slate-500">−{formatPln(r.vatPln)}</td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white">{formatPln(r.netSettlementPln)}</td>
                      <td className="py-3 px-5 text-right font-sans">
                        <span
                          className={
                            r.status === 'settled'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : r.status === 'reconciling'
                                ? 'text-amber-700 dark:text-amber-400 font-medium'
                                : 'text-blue-700 dark:text-blue-400 font-medium'
                          }
                        >
                          {r.status}
                        </span>
                        <span className="font-mono text-slate-400"> · {r.payoutDate}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  /* 4. SOCIAL MEDIA */
  if (mode === 'social') {
    const scoped = socialPosts.filter((p) => inScope(p.entityId));
    const canWrite = hasModulePermission(session, 'social', 'write');
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Entity Social Media Scheduler', 'Obsługa Social Media podmiotów')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {tx(locale, 'Separate brand voice, campaign calendars, and linked Marketplace SKUs per entity.', 'Oddzielne kalendarze publikacji i podpięte SKU dla każdego podmiotu grupy.')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
            {scoped.map((post) => (
              <div key={post.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{entityName(post.entityId)}</span>
                    {' · '}
                    <span>{post.platform}</span>
                    {post.linkedSku && (
                      <>
                        {' · '}
                        <span className="font-mono">{post.linkedSku}</span>
                      </>
                    )}
                    {' · '}
                    <span className="font-mono tabular-nums">{formatShortTime(post.scheduledAt)}</span>
                  </div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{post.title}</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{post.caption}</p>
                </div>
                <div className="flex sm:flex-col items-end gap-2 shrink-0 text-xs">
                  <span
                    className={
                      post.status === 'published'
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : post.status === 'scheduled'
                          ? 'text-blue-700 dark:text-blue-400 font-medium'
                          : 'text-slate-500 font-medium'
                    }
                  >
                    {post.status}
                  </span>
                  {post.status !== 'published' && canWrite && (
                    <button
                      type="button"
                      onClick={() => onPublishSocialPost(post.id)}
                      className="text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      {tx(locale, 'Publish now', 'Opublikuj')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!canWrite || !postTitle.trim()) return;
              onAddSocialPost({
                entityId: postEntity,
                platform: postPlatform,
                title: postTitle.trim(),
                caption: postCaption.trim() || postTitle.trim(),
                scheduledAt: new Date(Date.now() + 86400 * 1000).toISOString(),
                status: 'scheduled',
              });
              setPostTitle('');
              setPostCaption('');
            }}
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-3 text-xs"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tx(locale, 'Schedule Post', 'Zaplanuj publikację')}
            </h2>
            <div>
              <label className="block text-slate-500 mb-1">Entity</label>
              <select
                value={postEntity}
                onChange={(e) => setPostEntity(e.target.value as EntityId)}
                className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {entities
                  .filter((e) => session.allowAllEntities || session.allowedEntities.includes(e.id))
                  .map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Platform</label>
              <select
                value={postPlatform}
                onChange={(e) => setPostPlatform(e.target.value as SocialPost['platform'])}
                className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option>Instagram</option>
                <option>TikTok</option>
                <option>LinkedIn</option>
                <option>Facebook</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Headline</label>
              <input
                required
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="Campaign title"
                className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Caption</label>
              <textarea
                rows={3}
                value={postCaption}
                onChange={(e) => setPostCaption(e.target.value)}
                placeholder="Post copy…"
                className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={!canWrite}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Add to queue', 'Dodaj do kolejki')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  /* 5. FLEET & LIVE MAP (Rec Global Eco) */
  if (mode === 'fleet') {
    const canWrite = hasModulePermission(session, 'fleet', 'write');
    const activeUnit = fleet.find((u) => u.id === selectedUnitId) ?? fleet[0];
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Rec Global Eco — Live Fleet & Site Map', 'Rec Global Eco — Flota i mapa live')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {tx(locale, 'Real-time dispatch board for HDS cranes, aggregate tippers, and mobile screening units across Poland.', 'Tablica dyspozycji dźwigów HDS, wywrotek i mobilnych przesiewaczy kruszyw.')}
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
          {/* Interactive Operational Poland Map SVG */}
          <section className="xl:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-900 dark:text-white">Operational Corridor (PL)</span>
              <span className="font-mono tabular-nums">{fleet.length} active units</span>
            </div>

            <svg viewBox="0 0 100 100" className="w-full max-h-[340px]" role="img" aria-label="Poland fleet operational map">
              {/* Subtle reference grid */}
              {[20, 40, 60, 80].map((g) => (
                <g key={g}>
                  <line x1={g} y1="6" x2={g} y2="94" className="stroke-slate-100 dark:stroke-slate-800" strokeWidth="0.4" />
                  <line x1="6" y1={g} x2="94" y2={g} className="stroke-slate-100 dark:stroke-slate-800" strokeWidth="0.4" />
                </g>
              ))}
              {/* Clean geometric Poland contour */}
              <polygon
                points="22,18 42,11 66,14 84,22 88,45 83,68 72,86 52,85 36,75 18,62 15,38"
                className="fill-slate-100 dark:fill-slate-800/80 stroke-slate-300 dark:stroke-slate-600"
                strokeWidth="0.9"
              />
              {/* Route lines from Katowice hub */}
              {fleet.map((u) => (
                <line
                  key={`rt-${u.id}`}
                  x1="52"
                  y1="74"
                  x2={u.mapX}
                  y2={u.mapY}
                  className="stroke-slate-300 dark:stroke-slate-600"
                  strokeWidth="0.5"
                  strokeDasharray="1.5 1.5"
                />
              ))}
              {/* Unit markers */}
              {fleet.map((u) => {
                const selected = u.id === activeUnit?.id;
                return (
                  <g
                    key={u.id}
                    onClick={() => setSelectedUnitId(u.id)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={u.mapX}
                      cy={u.mapY}
                      r={selected ? 3.8 : 2.5}
                      className={
                        selected
                          ? 'fill-blue-700 dark:fill-blue-400'
                          : u.status === 'idle'
                            ? 'fill-slate-400'
                            : 'fill-teal-700 dark:fill-teal-400'
                      }
                    />
                    <text
                      x={u.mapX + 4}
                      y={u.mapY + 1}
                      fontSize="3.2"
                      className="fill-slate-800 dark:fill-slate-200 font-mono"
                    >
                      {u.callsign.replace('RGE-', '')}
                    </text>
                  </g>
                );
              })}
            </svg>

            {activeUnit && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                    {activeUnit.callsign} · {activeUnit.city}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums">{activeUnit.loadTons.toFixed(1)} t</span>
                </div>
                <div className="text-slate-600 dark:text-slate-400">{activeUnit.taskLabel}</div>
              </div>
            )}
          </section>

          {/* Fleet dispatch table */}
          <section className="xl:col-span-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-4 font-medium">Unit / Vehicle</th>
                    <th className="py-2.5 px-3 font-medium">Location</th>
                    <th className="py-2.5 px-3 font-medium">Assignment</th>
                    <th className="py-2.5 px-3 font-medium text-right">Load</th>
                    <th className="py-2.5 px-4 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {fleet.map((u) => (
                    <tr
                      key={u.id}
                      onClick={() => setSelectedUnitId(u.id)}
                      className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                        activeUnit?.id === u.id ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900 dark:text-white">{u.callsign}</div>
                        <div className="text-slate-500">{u.vehicleType} · {u.driverRef}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        <div>{u.city}</div>
                        <div className="text-slate-400">{u.region}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{u.taskLabel}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {u.loadTons.toFixed(1)} t
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <select
                          disabled={!canWrite}
                          value={u.status}
                          onChange={(e) => onUpdateFleetStatus(u.id, e.target.value as FleetUnit['status'])}
                          className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 disabled:opacity-60"
                        >
                          <option value="en_route">En route</option>
                          <option value="on_site">On site</option>
                          <option value="loading">Loading</option>
                          <option value="idle">Idle</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    );
  }

  /* 6. PATTERNS & SEWING STUDIO (DilloCrocodillo) */
  const canWritePatterns = hasModulePermission(session, 'patterns', 'write');
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          {tx(locale, 'DilloCrocodillo — Patterns & Sewing Studio', 'DilloCrocodillo — Wzory CAD i szwalnia')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {tx(
            locale,
            'Automated handoff from CAD pattern lots through partner sewing workshops. Advancing QC Check pushes finished units directly into WMS stock.',
            'Automatyzacja wykrojów CAD i partii szwalniczych. Zamknięcie kontroli jakości automatycznie zasila stany magazynowe WMS.',
          )}
        </p>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                <th className="py-2.5 px-5 font-medium">Batch / CAD Pattern</th>
                <th className="py-2.5 px-4 font-medium">Product & Fabric Lot</th>
                <th className="py-2.5 px-4 font-medium">Workshop / RBAC Key</th>
                <th className="py-2.5 px-4 font-medium text-right">Progress</th>
                <th className="py-2.5 px-4 font-medium">Stage</th>
                <th className="py-2.5 px-5 font-medium text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {sewingBatches.map((b) => {
                const idx = SEWING_STAGES.indexOf(b.stage);
                const done = b.stage === 'ready_for_stock';
                const pct = Math.round((b.completedQty / Math.max(1, b.quantity)) * 100);
                return (
                  <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-5 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">{b.batchCode}</div>
                      <div className="text-slate-400">{b.patternRef}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="font-medium text-slate-900 dark:text-white">{b.productTitle}</div>
                      <div className="font-mono text-slate-500">{b.fabricLot} · due {b.dueDate}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <div>{b.workshopName}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {b.assignedCodeId ? `key: ${b.assignedCodeId}` : 'internal'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {b.completedQty} / {b.quantity} ({pct}%)
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          done
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : b.stage === 'qc_check'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-blue-700 dark:text-blue-400'
                        }
                      >
                        {idx + 1}/5 · {SEWING_STAGE_LABELS[b.stage][locale]}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {done ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {tx(locale, 'Synced', 'Na stanie')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canWritePatterns}
                          onClick={() => onAdvanceSewingBatch(b.id)}
                          className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-40"
                        >
                          {b.stage === 'qc_check'
                            ? tx(locale, 'Release to WMS', 'Przekaż do WMS')
                            : tx(locale, 'Advance stage', 'Kolejny etap')}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
