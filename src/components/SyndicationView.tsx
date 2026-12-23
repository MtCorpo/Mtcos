import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ProductImage } from './ProductImage';
import { formatCurrency, formatPln, formatShortTime, PUB_STATUS_LABELS, tx } from '../lib/i18n';
import { apiUrl } from '../lib/apiBase';
import { hasModulePermission } from '../lib/rbacEngine';
import {
  ALL_CHANNELS,
  calculateChannelPrice,
  calculateSubsidiaryMarginMatrix,
  CANONICAL_PRODUCT_SCHEMA,
  CATEGORY_TAXONOMY_MAP,
  CHANNEL_META,
  compileChannelPayload,
  computeStockAllocations,
  evaluateEligibility,
  getSellableStock,
  OOS_BLOCK_REASON_EN,
  OOS_BLOCK_REASON_PL,
  resolvePricingRule,
} from '../lib/syndicationEngine';
import type {
  ActiveSession,
  CanonicalProduct,
  ChannelId,
  EntityDefinition,
  EntityId,
  EntityScope,
  FieldMappingRule,
  FieldTransformType,
  FxRates,
  Locale,
  MarginPricingRule,
  PublicationStatus,
  RoundingRule,
  StockStrategy,
  StockSyncEvent,
  SyndicationConnector,
} from '../types/mtc';

export type SyndicationSubTab = 'offers' | 'mapping' | 'stock' | 'architecture' | 'connectors';

interface SyndicationViewProps {
  locale: Locale;
  activeSubTab: SyndicationSubTab;
  onChangeSubTab: (tab: SyndicationSubTab) => void;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  products: CanonicalProduct[];
  mappings: FieldMappingRule[];
  pricingRules: Record<ChannelId, MarginPricingRule>;
  connectors: SyndicationConnector[];
  stockEvents: StockSyncEvent[];
  onUpdateChannelStatus: (productId: string, channelId: ChannelId, status: PublicationStatus) => void;
  onSaveProductPricingOverride: (
    productId: string,
    channelId: ChannelId,
    override: Partial<MarginPricingRule>,
    templateMode: 'entity_template' | 'producer_raw',
    titleOverride: string,
  ) => void;
  onAddMappingRule: (rule: Omit<FieldMappingRule, 'id'>) => void;
  onUpdateStockConfig: (productId: string, safetyBuffer: number, strategy: StockStrategy) => void;
  onSimulateStockEvent: (
    productId: string,
    kind: 'sale' | 'restock' | 'conflict' | 'force_oos' | 'sync_all',
    channel: ChannelId,
    qty: number,
  ) => void;
  onSyncAllCatalogStock?: () => void;
  onToggleConnector: (channelId: ChannelId) => void;
  onTestConnector: (channelId: ChannelId) => void;
  onAddProduct: (product: CanonicalProduct) => void;
  fxRates: FxRates;
  onUpdateFxRates: (patch: Partial<Pick<FxRates, 'EUR' | 'USD' | 'GBP'>>) => void;
}

export function SyndicationView({
  locale,
  activeSubTab,
  onChangeSubTab,
  session,
  entityScope,
  entities,
  products,
  mappings,
  pricingRules,
  connectors,
  stockEvents,
  onUpdateChannelStatus,
  onSaveProductPricingOverride,
  onAddMappingRule,
  onUpdateStockConfig,
  onSimulateStockEvent,
  onSyncAllCatalogStock,
  onToggleConnector,
  onTestConnector,
  onAddProduct,
  fxRates,
  onUpdateFxRates,
}: SyndicationViewProps) {
  const canWrite = hasModulePermission(session, 'syndication', 'write');
  const canApprove = hasModulePermission(session, 'syndication', 'approve');

  const scopedProducts = useMemo(
    () =>
      products.filter((p) =>
        entityScope === 'all'
          ? session.allowAllEntities || session.allowedEntities.includes(p.entityId)
          : p.entityId === entityScope,
      ),
    [products, entityScope, session],
  );

  const visibleEntities = useMemo(
    () =>
      entities.filter((e) =>
        entityScope === 'all'
          ? session.allowAllEntities || session.allowedEntities.includes(e.id)
          : e.id === entityScope,
      ),
    [entities, entityScope, session],
  );

  const subsidiaryMarginMatrix = useMemo(
    () => calculateSubsidiaryMarginMatrix(scopedProducts, visibleEntities, pricingRules, fxRates),
    [scopedProducts, visibleEntities, pricingRules, fxRates],
  );

  const oosProductsCount = useMemo(
    () => scopedProducts.filter((p) => getSellableStock(p) <= 0).length,
    [scopedProducts],
  );

  const totalSellableAcrossScope = useMemo(
    () => scopedProducts.reduce((sum, p) => sum + getSellableStock(p), 0),
    [scopedProducts],
  );

  const [selectedProdId, setSelectedProdId] = useState<string>(scopedProducts[0]?.id ?? products[0]?.id ?? '');
  const [selectedChannel, setSelectedChannel] = useState<ChannelId>('allegro');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAddOffer, setShowAddOffer] = useState(false);

  // Real-time SSE broadcast feed state for 5-channel synchronization
  const [sseConnected, setSseConnected] = useState(false);
  const [liveBroadcasts, setLiveBroadcasts] = useState<
    {
      id: string;
      timestamp: string;
      sku: string;
      action: string;
      sellableAfter: number;
      oosTriggered: boolean;
      oosRestored: boolean;
      channelCount: number;
    }[]
  >([]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    let source: EventSource | null = null;
    try {
      source = new EventSource(apiUrl('/api/syndication/events/stream'));
      source.onopen = () => setSseConnected(true);
      source.onerror = () => setSseConnected(false);
      source.addEventListener('init', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent<string>).data) as {
            recentBroadcasts?: {
              id: string;
              timestamp: string;
              sku: string;
              action: string;
              sellableAfter: number;
              oosTriggered: boolean;
              oosRestored: boolean;
              channelPayloadsDispatched?: unknown[];
            }[];
          };
          setSseConnected(true);
          if (Array.isArray(data.recentBroadcasts)) {
            setLiveBroadcasts(
              data.recentBroadcasts.slice(0, 6).map((b) => ({
                id: b.id,
                timestamp: b.timestamp,
                sku: b.sku,
                action: b.action,
                sellableAfter: b.sellableAfter,
                oosTriggered: b.oosTriggered,
                oosRestored: b.oosRestored,
                channelCount: b.channelPayloadsDispatched?.length ?? 5,
              })),
            );
          }
        } catch {
          // ignore malformed SSE payload
        }
      });
      source.addEventListener('stock_sync', (ev) => {
        try {
          const b = JSON.parse((ev as MessageEvent<string>).data) as {
            id: string;
            timestamp: string;
            sku: string;
            action: string;
            sellableAfter: number;
            oosTriggered: boolean;
            oosRestored: boolean;
            channelPayloadsDispatched?: unknown[];
          };
          setLiveBroadcasts((prev) => [
            {
              id: b.id,
              timestamp: b.timestamp,
              sku: b.sku,
              action: b.action,
              sellableAfter: b.sellableAfter,
              oosTriggered: b.oosTriggered,
              oosRestored: b.oosRestored,
              channelCount: b.channelPayloadsDispatched?.length ?? 5,
            },
            ...prev.filter((item) => item.id !== b.id),
          ].slice(0, 8));
        } catch {
          // ignore malformed SSE payload
        }
      });
    } catch {
      setSseConnected(false);
    }
    return () => {
      source?.close();
    };
  }, []);

  const activeProduct =
    scopedProducts.find((p) => p.id === selectedProdId) ?? scopedProducts[0] ?? null;

  // Interactive pricing simulator local draft
  const baseResolved = activeProduct
    ? resolvePricingRule(activeProduct, selectedChannel, pricingRules)
    : pricingRules[selectedChannel];

  const [draftMarginType, setDraftMarginType] = useState<'percent' | 'fixed'>(baseResolved.targetMarginType);
  const [draftMarginVal, setDraftMarginVal] = useState<number>(baseResolved.targetMarginValue);
  const [draftCommPct, setDraftCommPct] = useState<number>(baseResolved.channelCommissionPct);
  const [draftPayPct, setDraftPayPct] = useState<number>(baseResolved.paymentFeePct);
  const [draftFulfill, setDraftFulfill] = useState<number>(baseResolved.fulfillmentFeeNet);
  const [draftVat, setDraftVat] = useState<number>(baseResolved.vatPct);
  const [draftRounding, setDraftRounding] = useState<RoundingRule>(baseResolved.roundingRule);
  const [draftTemplateMode, setDraftTemplateMode] = useState<'entity_template' | 'producer_raw'>(
    activeProduct?.channelStates[selectedChannel].templateMode ?? 'entity_template',
  );
  const [draftTitleOverride, setDraftTitleOverride] = useState<string>(
    activeProduct?.channelStates[selectedChannel].titleOverride ?? '',
  );
  const [savedNotice, setSavedNotice] = useState(false);

  // Sync draft when switching product/channel
  const selectProductAndChannel = (prodId: string, ch: ChannelId) => {
    setSelectedProdId(prodId);
    setSelectedChannel(ch);
    const p = products.find((x) => x.id === prodId);
    if (p) {
      const r = resolvePricingRule(p, ch, pricingRules);
      setDraftMarginType(r.targetMarginType);
      setDraftMarginVal(r.targetMarginValue);
      setDraftCommPct(r.channelCommissionPct);
      setDraftPayPct(r.paymentFeePct);
      setDraftFulfill(r.fulfillmentFeeNet);
      setDraftVat(r.vatPct);
      setDraftRounding(r.roundingRule);
      setDraftTemplateMode(p.channelStates[ch].templateMode);
      setDraftTitleOverride(p.channelStates[ch].titleOverride ?? '');
    }
    setSavedNotice(false);
  };

  // Custom mapping rule inputs
  const [mapInternal, setMapInternal] = useState('');
  const [mapExternal, setMapExternal] = useState('');
  const [mapTransform, setMapTransform] = useState<FieldTransformType>('direct');
  const [mapConstraint, setMapConstraint] = useState('string');

  // Stock simulator controls
  const [simChannel, setSimChannel] = useState<ChannelId>('allegro');

  // Add offer modal inputs
  const [offerTitle, setOfferTitle] = useState('');
  const [offerSku, setOfferSku] = useState('');
  const [offerEntity, setOfferEntity] = useState<EntityId>(
    entityScope === 'all' ? session.allowedEntities[0] ?? 'dillocrocodillo' : entityScope,
  );
  const [offerCategory, setOfferCategory] = useState('apparel_hoodie');
  const [offerCost, setOfferCost] = useState(85);
  const [offerStock, setOfferStock] = useState(60);
  const [offerPallet, setOfferPallet] = useState(false);
  const [offerMedical, setOfferMedical] = useState(false);

  const liveRule: MarginPricingRule = {
    ...baseResolved,
    channelId: selectedChannel,
    targetMarginType: draftMarginType,
    targetMarginValue: draftMarginVal,
    channelCommissionPct: draftCommPct,
    paymentFeePct: draftPayPct,
    fulfillmentFeeNet: draftFulfill,
    vatPct: draftVat,
    roundingRule: draftRounding,
  };

  const livePrice = activeProduct
    ? calculateChannelPrice(activeProduct.baseCostNetPln, liveRule)
    : null;

  const liveEligibility = activeProduct
    ? evaluateEligibility(activeProduct, selectedChannel)
    : null;

  const compiledPayload = useMemo(() => {
    if (!activeProduct) return {};
    const patchedProduct: CanonicalProduct = {
      ...activeProduct,
      pricingOverrides: {
        ...activeProduct.pricingOverrides,
        [selectedChannel]: liveRule,
      },
      channelStates: {
        ...activeProduct.channelStates,
        [selectedChannel]: {
          ...activeProduct.channelStates[selectedChannel],
          templateMode: draftTemplateMode,
          titleOverride: draftTitleOverride,
        },
      },
    };
    return compileChannelPayload(patchedProduct, selectedChannel, pricingRules);
  }, [activeProduct, selectedChannel, liveRule, draftTemplateMode, draftTitleOverride, pricingRules]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleCreateOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerTitle.trim() || !offerSku.trim() || !canWrite) return;
    const skuClean = offerSku.trim().toUpperCase();
    const isMed = offerMedical || offerEntity === 'micro-med' || offerCategory === 'medical_class_iia';
    const isPal = offerPallet || offerCategory === 'eco_construction';

    const makeState = (ch: ChannelId) => {
      const blockedMed = isMed && (ch === 'olx' || ch === 'temu');
      const blockedPal = isPal && (ch === 'temu' || ch === 'ebay' || ch === 'amazon');
      return {
        channelId: ch,
        status: (blockedMed || blockedPal ? 'blocked' : 'pending_approval') as PublicationStatus,
        externalListingId: null,
        allocatedStock: 0,
        allocationWeightPct: ch === 'allegro' ? 40 : ch === 'amazon' ? 25 : 12,
        priorityRank: ch === 'allegro' ? 1 : ch === 'amazon' ? 2 : 3,
        lastSyncedAt: null,
        blockReasonEn: blockedMed
          ? 'Regulated EU MDR medical device prohibited on channel.'
          : blockedPal
            ? 'Heavy pallet freight exceeds parcel limit.'
            : undefined,
        blockReasonPl: blockedMed
          ? 'Regulowany wyrób medyczny MDR zablokowany w kanale.'
          : blockedPal
            ? 'Towar paletowy przekracza limit paczkowy.'
            : undefined,
        templateMode: 'entity_template' as const,
      };
    };

    const newProd: CanonicalProduct = {
      id: `prod-${Date.now().toString(36)}`,
      sku: skuClean,
      ean: `590${String(Date.now()).slice(-10)}`,
      entityId: offerEntity,
      title: offerTitle.trim(),
      producerDescription: `${offerTitle.trim()} — manufacturer technical datasheet synced into MTC canonical catalog.`,
      entityTemplateDescription: `${offerTitle.trim()} — official MTC Grupa entity listing verified for multi-channel dispatch.`,
      categoryKey: offerCategory,
      categoryLabelEn: offerCategory.replace(/_/g, ' '),
      categoryLabelPl: offerCategory.replace(/_/g, ' '),
      sourceType: 'warehouse',
      supplierName: entities.find((x) => x.id === offerEntity)?.name ?? 'MTC Partner',
      imageUrl: null,
      imageKind: isMed ? 'medical_svg' : 'photo',
      baseCostNetPln: Math.max(1, offerCost),
      weightKg: isPal ? 950 : 0.6,
      isOversizedPallet: isPal,
      isRegulatedMedical: isMed,
      medicalClass: isMed ? 'EU MDR Class IIa' : undefined,
      hasCeEn71: true,
      condition: 'new',
      totalPhysicalStock: Math.max(0, offerStock),
      safetyStockBuffer: Math.min(5, Math.floor(offerStock * 0.1)),
      reservedStock: 0,
      stockStrategy: 'proportional',
      stockVersion: 1,
      variants: [
        { sku: `${skuClean}-STD`, label: 'Standard', attributes: { Variant: 'Standard' }, stockDelta: offerStock, ean: `590${String(Date.now() + 1).slice(-10)}` },
      ],
      channelStates: {
        olx: makeState('olx'),
        allegro: makeState('allegro'),
        temu: makeState('temu'),
        ebay: makeState('ebay'),
        amazon: makeState('amazon'),
      },
      pricingOverrides: isMed ? { allegro: { vatPct: 8 }, amazon: { vatPct: 8 }, ebay: { vatPct: 8 } } : {},
      updatedAt: new Date().toISOString(),
    };
    onAddProduct(newProd);
    setSelectedProdId(newProd.id);
    setOfferTitle('');
    setOfferSku('');
    setShowAddOffer(false);
  };

  const tabs: ({ id: SyndicationSubTab } & Record<Locale, string>)[] = [
    {
      id: 'offers',
      pl: 'Oferty i kolejka',
      en: 'Offers & Queue',
      de: 'Angebote & Queue',
      fr: 'Offres & file',
      es: 'Ofertas y cola',
      uk: 'Пропозиції та черга',
    },
    {
      id: 'mapping',
      pl: 'Mapowanie i marże',
      en: 'Mapping & Pricing',
      de: 'Mapping & Preise',
      fr: 'Mappage & prix',
      es: 'Mapeo y precios',
      uk: 'Мапінг і ціни',
    },
    {
      id: 'stock',
      pl: 'Synchronizacja stanów',
      en: 'Live Stock Sync',
      de: 'Bestands-Sync',
      fr: 'Sync stocks',
      es: 'Sync de stock',
      uk: 'Синхронізація складу',
    },
    {
      id: 'architecture',
      pl: 'Architektura techniczna',
      en: 'Technical Architecture',
      de: 'Architektur',
      fr: 'Architecture',
      es: 'Arquitectura',
      uk: 'Архітектура',
    },
    {
      id: 'connectors',
      pl: 'Konektory (5)',
      en: 'Connectors (5)',
      de: 'Connectoren (5)',
      fr: 'Connecteurs (5)',
      es: 'Conectores (5)',
      uk: 'Конектори (5)',
    },
  ];

  const scopedStockEvents = stockEvents.filter((ev) =>
    entityScope === 'all'
      ? session.allowAllEntities || session.allowedEntities.includes(ev.entityId)
      : ev.entityId === entityScope,
  );

  const TITLE_MAX_LEN: Record<ChannelId, number> = {
    olx: 70,
    allegro: 75,
    temu: 120,
    ebay: 80,
    amazon: 200,
  };

  const preSendQueue = useMemo(() => {
    const items: {
      product: CanonicalProduct;
      channel: ChannelId;
      status: PublicationStatus;
      priceFormatted: string;
      errors: string[];
    }[] = [];
    for (const p of scopedProducts) {
      const sellable = getSellableStock(p);
      for (const ch of ALL_CHANNELS) {
        const st = p.channelStates[ch];
        if (st.status !== 'pending_approval' && st.status !== 'draft' && st.status !== 'sync_error') continue;
        const rule = resolvePricingRule(p, ch, pricingRules);
        const calc = calculateChannelPrice(p.baseCostNetPln, {
          ...rule,
          fxRateToPln:
            rule.currency === 'EUR' ? fxRates.EUR : rule.currency === 'USD' ? fxRates.USD : 1,
        });
        const elig = evaluateEligibility(p, ch);
        const title = (st.titleOverride || p.title).trim();
        const errors: string[] = [];
        if (!elig.allowed) errors.push(locale === 'pl' ? elig.reasonPl ?? 'Zablokowane' : elig.reasonEn ?? 'Blocked');
        if (title.length < 5 || title.length > TITLE_MAX_LEN[ch]) {
          errors.push(`Tytuł ${title.length}/${TITLE_MAX_LEN[ch]} znaków`);
        }
        if (!p.ean || p.ean.replace(/\D/g, '').length < 8) errors.push('Nieprawidłowy EAN');
        if (sellable <= 0) errors.push('Brak stanu (stock = 0)');
        if (calc.grossPln < rule.minFloorPriceGross) errors.push('Cena poniżej progu min.');
        if (calc.health === 'loss') errors.push('Ujemna marża po prowizjach');
        if (!CATEGORY_TAXONOMY_MAP[p.categoryKey]?.[ch]) errors.push('Brak mapowania kategorii');
        if (!p.imageUrl && p.imageKind !== 'medical_svg') errors.push('Brak zdjęcia oferty');

        items.push({
          product: p,
          channel: ch,
          status: st.status,
          priceFormatted: formatCurrency(calc.grossInChannelCurrency, rule.currency),
          errors,
        });
      }
    }
    return items;
  }, [scopedProducts, pricingRules, fxRates, locale]);

  const validQueueItems = preSendQueue.filter((item) => item.errors.length === 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Marketplace Syndication Engine', 'Silnik syndykacji Marketplace')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {scopedProducts.length} SKU · OLX · Allegro · Temu · eBay · Amazon ·{' '}
            {preSendQueue.length} {tx(locale, 'queued for validation', 'w kolejce walidacji')}
          </p>
        </div>

        <button
          type="button"
          disabled={!canWrite}
          onClick={() => setShowAddOffer(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          {tx(locale, 'Add canonical offer', 'Dodaj ofertę do syndykacji')}
        </button>
      </div>

      {/* Live FX currency bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {tx(locale, 'Auto FX Conversion (to PLN):', 'Kursy walut (przeliczanie ofert do PLN):')}
        </span>
        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
          {(['EUR', 'USD', 'GBP'] as const).map((ccy) => (
            <label key={ccy} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span>1 {ccy} =</span>
              <input
                type="number"
                step="0.01"
                min={0.5}
                max={20}
                disabled={!canWrite}
                value={fxRates[ccy]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val > 0.1) {
                    onUpdateFxRates({ [ccy]: Number(val.toFixed(4)) });
                  }
                }}
                className="w-20 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50"
              />
              <span className="text-slate-400">PLN</span>
            </label>
          ))}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeSubTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeSubTab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t[locale]}
          </button>
        ))}
      </div>

      {/* TAB 1: OFFERS & APPROVAL QUEUE */}
      {activeSubTab === 'offers' && (
        <div className="space-y-5">
          {preSendQueue.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/40">
                <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                  {tx(locale, 'Pre-Send Publication Validation Queue', 'Kolejka publikacji i walidacja błędów przed wysyłką API')}{' '}
                  <span className="font-mono font-normal text-slate-500">
                    ({validQueueItems.length}/{preSendQueue.length} {tx(locale, 'ready', 'poprawnych')})
                  </span>
                </div>
                {canApprove && validQueueItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      validQueueItems.forEach((item) => {
                        onUpdateChannelStatus(item.product.id, item.channel, 'published');
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {tx(locale, 'Publish all valid', 'Publikuj wszystkie poprawne')} ({validQueueItems.length})
                  </button>
                )}
              </div>
              <div className="overflow-x-auto max-h-64">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2 px-4 font-medium">SKU / {tx(locale, 'Offer', 'Oferta')}</th>
                      <th className="py-2 px-3 font-medium">{tx(locale, 'Channel', 'Kanał')}</th>
                      <th className="py-2 px-3 font-medium text-right">{tx(locale, 'FX Price', 'Cena FX')}</th>
                      <th className="py-2 px-3 font-medium">{tx(locale, 'Validation checks', 'Wynik walidacji')}</th>
                      <th className="py-2 px-4 font-medium text-right">{tx(locale, 'Action', 'Akcja')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {preSendQueue.map((item) => (
                      <tr key={`${item.product.id}-${item.channel}`}>
                        <td className="py-2 px-4 whitespace-nowrap">
                          <span className="font-mono font-medium text-slate-900 dark:text-white">{item.product.sku}</span>{' '}
                          <span className="text-slate-500 truncate max-w-[200px] inline-block align-bottom">
                            {item.product.title}
                          </span>
                        </td>
                        <td className="py-2 px-3 uppercase font-mono text-[11px] text-slate-700 dark:text-slate-300">
                          {CHANNEL_META[item.channel].name}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                          {item.priceFormatted}
                        </td>
                        <td className="py-2 px-3">
                          {item.errors.length === 0 ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                              <Check className="w-3 h-3" />
                              OK — {tx(locale, 'ready for API dispatch', 'gotowa do wysyłki')}
                            </span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              {item.errors.join(' · ')}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-4 text-right whitespace-nowrap">
                          {item.errors.length === 0 ? (
                            <button
                              type="button"
                              disabled={!canApprove}
                              onClick={() => onUpdateChannelStatus(item.product.id, item.channel, 'published')}
                              className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline disabled:opacity-40"
                            >
                              {tx(locale, 'Send', 'Wyślij')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                selectProductAndChannel(item.product.id, item.channel);
                                onChangeSubTab('mapping');
                              }}
                              className="text-blue-700 dark:text-blue-400 font-medium hover:underline"
                            >
                              {tx(locale, 'Fix mapping', 'Popraw')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-2.5 px-5 font-medium">{tx(locale, 'Product & Entity', 'Produkt i podmiot')}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Cost / Sellable', 'Koszt / Stan')}</th>
                  {ALL_CHANNELS.map((ch) => (
                    <th key={ch} className="py-2.5 px-3 font-medium text-center uppercase">
                      {CHANNEL_META[ch].name}
                    </th>
                  ))}
                  <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Mapper', 'Mapowanie')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {scopedProducts.map((prod) => {
                  const ent = entities.find((e) => e.id === prod.entityId);
                  const sellable = getSellableStock(prod);
                  const allocs = computeStockAllocations(prod);

                  return (
                    <tr key={prod.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 align-top">
                      <td className="py-3.5 px-5 min-w-[280px] max-w-sm">
                        <div className="flex items-start gap-3">
                          <div className="w-14 h-11 rounded overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                            <ProductImage product={prod} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-white text-sm leading-snug line-clamp-2">
                              {prod.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                              {prod.sku} · {ent?.shortCode} · v{prod.stockVersion}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <div className="text-slate-900 dark:text-slate-100">{formatPln(prod.baseCostNetPln)}</div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {sellable} / {prod.totalPhysicalStock} u
                        </div>
                      </td>
                      {ALL_CHANNELS.map((ch) => {
                        const st = prod.channelStates[ch];
                        const elig = evaluateEligibility(prod, ch);
                        const rule = resolvePricingRule(prod, ch, pricingRules);
                        const price = calculateChannelPrice(prod.baseCostNetPln, rule);
                        const statusColor =
                          st.status === 'published'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : st.status === 'pending_approval'
                              ? 'text-amber-700 dark:text-amber-400'
                              : st.status === 'blocked'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-slate-500 dark:text-slate-400';

                        return (
                          <td key={ch} className="py-3.5 px-2.5 text-center text-xs whitespace-nowrap">
                            <div className={`font-medium ${statusColor}`}>
                              {PUB_STATUS_LABELS[st.status][locale]}
                            </div>
                            {elig.allowed ? (
                              <>
                                <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 tabular-nums mt-0.5">
                                  {formatCurrency(price.grossInChannelCurrency, rule.currency)}
                                </div>
                                <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                                  {allocs[ch]} u · {price.effectiveMarginPct}%
                                </div>
                                <div className="mt-1.5 flex items-center justify-center gap-1.5">
                                  {st.status !== 'published' ? (
                                    <button
                                      type="button"
                                      disabled={!canApprove}
                                      onClick={() => onUpdateChannelStatus(prod.id, ch, 'published')}
                                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-35"
                                      title={tx(locale, 'Approve & publish', 'Akceptuj i publikuj')}
                                    >
                                      <Play className="w-2.5 h-2.5" />
                                      {st.status === 'pending_approval'
                                        ? tx(locale, 'Approve', 'Akceptuj')
                                        : tx(locale, 'Publish', 'Publikuj')}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canWrite}
                                      onClick={() => onUpdateChannelStatus(prod.id, ch, 'paused')}
                                      className="inline-flex items-center gap-0.5 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-35"
                                    >
                                      <Pause className="w-2.5 h-2.5" />
                                      {tx(locale, 'Pause', 'Pauza')}
                                    </button>
                                  )}
                                </div>
                              </>
                            ) : (
                              <div
                                className="text-[10px] text-red-700/80 dark:text-red-400/80 max-w-[100px] mx-auto truncate mt-0.5"
                                title={locale === 'pl' ? elig.reasonPl : elig.reasonEn}
                              >
                                {elig.ruleId}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            selectProductAndChannel(prod.id, 'allegro');
                            onChangeSubTab('mapping');
                          }}
                          className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          {tx(locale, 'Map & price', 'Mapuj / cena')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE FIELD MAPPING & MARGIN PRICING ENGINE */}
      {activeSubTab === 'mapping' && activeProduct && livePrice && liveEligibility && (
        <div className="space-y-6">
          {/* Per-Subsidiary Automated Profit Margin Matrix */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/40">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(
                    locale,
                    'Automated Per-Subsidiary Profit Margin Engine',
                    'Automatyczny silnik marży per spółka zależna (Subsidiary Matrix)',
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    locale,
                    'Calculates individual net margins, compliance overhead (MDR / BDO / EN-71 / GIS / CE RED), VAT & channel FX across all 5 marketplaces.',
                    'Automatyczne wyliczanie indywidualnych marż netto, kosztów zgodności, VAT i kursów FX osobno dla każdej spółki.',
                  )}
                </p>
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                FX EUR={fxRates.EUR} · USD={fxRates.USD}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5 font-medium">{tx(locale, 'Subsidiary', 'Spółka zależna')}</th>
                    <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Target / Overhead / VAT', 'Cel / Koszt op. / VAT')}</th>
                    <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Weighted Net Margin', 'Śr. marża netto')}</th>
                    <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Projected Net Profit', 'Prognozowany zysk')}</th>
                    {ALL_CHANNELS.map((ch) => (
                      <th key={ch} className="py-2.5 px-2.5 font-medium text-right uppercase">
                        {CHANNEL_META[ch].name}
                      </th>
                    ))}
                    <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Stock / OOS', 'Stan / OOS')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  {subsidiaryMarginMatrix.map((row) => (
                    <tr
                      key={row.entityId}
                      onClick={() => {
                        const firstSku = scopedProducts.find((p) => p.entityId === row.entityId);
                        if (firstSku) selectProductAndChannel(firstSku.id, selectedChannel);
                      }}
                      className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                        activeProduct.entityId === row.entityId ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <td className="py-2.5 px-5 font-sans">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {row.entityName}{' '}
                          <span className="font-mono text-[10px] text-slate-400">({row.shortCode})</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                          {locale === 'pl' ? row.profile.strategyNotePl : row.profile.strategyNoteEn}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {row.profile.baseTargetMarginPct}% · +{row.profile.complianceOverheadPln.toFixed(2)} PLN ·{' '}
                        {row.profile.defaultVatPct}% VAT
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.weightedAvgMarginPct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatPln(row.projectedNetProfitPln)}
                      </td>
                      {ALL_CHANNELS.map((ch) => {
                        const b = row.byChannel[ch];
                        return (
                          <td key={ch} className="py-2.5 px-2.5 text-right text-[11px] whitespace-nowrap">
                            {b.activeCount > 0 ? (
                              <span
                                className={
                                  b.avgEffectiveMarginPct >= 20
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : b.avgEffectiveMarginPct > 0
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-red-700 dark:text-red-400'
                                }
                              >
                                {b.avgEffectiveMarginPct.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <span className="text-slate-700 dark:text-slate-200">{row.totalSellableUnits} u</span>{' '}
                        {row.oosSkuCount > 0 ? (
                          <span className="ml-1 text-[10px] font-semibold text-red-700 dark:text-red-400">
                            · {row.oosSkuCount} OOS
                          </span>
                        ) : (
                          <span className="ml-1 text-[10px] text-emerald-700 dark:text-emerald-400">· OK</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Selector bar */}
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  {tx(locale, 'Source Canonical Product', 'Produkt źródłowy (Marketplace)')}
                </label>
                <select
                  value={activeProduct.id}
                  onChange={(e) => selectProductAndChannel(e.target.value, selectedChannel)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {scopedProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.title.slice(0, 48)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  {tx(locale, 'Target External Channel', 'Docelowy kanał sprzedaży')}
                </label>
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                  {ALL_CHANNELS.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => selectProductAndChannel(activeProduct.id, ch)}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                        selectedChannel === ch
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {CHANNEL_META[ch].name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="text-xs flex items-center gap-2">
              {liveEligibility.allowed ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  {liveEligibility.ruleId} · {tx(locale, 'Channel eligible', 'Dopuszczono')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-medium">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  {liveEligibility.ruleId} · {locale === 'pl' ? liveEligibility.reasonPl : liveEligibility.reasonEn}
                </span>
              )}
            </div>
          </div>

          {/* Pricing Calculator + Live JSON Payload */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Automated Pricing & Margin Simulator */}
            <section className="xl:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {tx(locale, 'Automated Margin & Pricing Rule', 'Kalkulator ceny i reguł marży')} — {CHANNEL_META[selectedChannel].name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tx(locale, 'Base cost:', 'Koszt zakupu netto:')}{' '}
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {formatPln(activeProduct.baseCostNetPln)}
                    </span>{' '}
                    · FX: <span className="font-mono">1 {liveRule.currency} = {liveRule.fxRateToPln} PLN</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() => {
                    onSaveProductPricingOverride(
                      activeProduct.id,
                      selectedChannel,
                      liveRule,
                      draftTemplateMode,
                      draftTitleOverride,
                    );
                    setSavedNotice(true);
                    setTimeout(() => setSavedNotice(false), 2000);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  {savedNotice ? tx(locale, 'Saved', 'Zapisano') : tx(locale, 'Save rule', 'Zapisz regułę')}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Margin mode', 'Tryb marży')}
                  </label>
                  <select
                    value={draftMarginType}
                    onChange={(e) => setDraftMarginType(e.target.value as 'percent' | 'fixed')}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="percent">% Markup on cost</option>
                    <option value="fixed">Fixed PLN net</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Target margin', 'Docelowa marża')} ({draftMarginType === 'percent' ? '%' : 'PLN'})
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={draftMarginVal}
                    onChange={(e) => setDraftMarginVal(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Channel fee (%)', 'Prowizja kanału (%)')}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={draftCommPct}
                    onChange={(e) => setDraftCommPct(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Payment fee (%)', 'Opłata płatn. (%)')}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={draftPayPct}
                    onChange={(e) => setDraftPayPct(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Fulfillment (PLN)', 'Logistyka netto (PLN)')}
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={draftFulfill}
                    onChange={(e) => setDraftFulfill(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">VAT (%)</label>
                  <select
                    value={draftVat}
                    onChange={(e) => setDraftVat(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value={23}>23% (PL standard)</option>
                    <option value={8}>8% (PL medical)</option>
                    <option value={19}>19% (DE standard)</option>
                    <option value={0}>0% (Intra-EU B2B)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Rounding rule', 'Zaokrąglenie')}
                  </label>
                  <select
                    value={draftRounding}
                    onChange={(e) => setDraftRounding(e.target.value as RoundingRule)}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="dot99">.99 psychological</option>
                    <option value="dot90">.90 European</option>
                    <option value="nearest5">Nearest 5</option>
                    <option value="exact">Exact 0.01</option>
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Description source', 'Źródło opisu')}
                  </label>
                  <div className="flex gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                    {(['entity_template', 'producer_raw'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setDraftTemplateMode(mode)}
                        className={`flex-1 py-1 text-xs rounded font-medium ${
                          draftTemplateMode === mode
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {mode === 'entity_template'
                          ? tx(locale, 'Entity template', 'Szablon podmiotu')
                          : tx(locale, 'Producer raw', 'Opis producenta')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="col-span-2 sm:col-span-3">
                  <div className="flex justify-between text-slate-500 dark:text-slate-400 mb-1">
                    <label>{tx(locale, 'Optional channel title override', 'Opcjonalny tytuł dla kanału')}</label>
                    <span className="font-mono tabular-nums">
                      {(draftTitleOverride || activeProduct.title).length} / {CHANNEL_META[selectedChannel].titleMax}
                    </span>
                  </div>
                  <input
                    value={draftTitleOverride}
                    onChange={(e) => setDraftTitleOverride(e.target.value)}
                    placeholder={activeProduct.title}
                    className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Computed Price Breakdown */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tx(locale, 'Published Price', 'Cena publikacji')}
                  </div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatCurrency(livePrice.grossInChannelCurrency, liveRule.currency)}
                  </div>
                  {liveRule.currency !== 'PLN' && (
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                      ≈ {formatPln(livePrice.grossPln)}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tx(locale, 'Net Profit / Unit', 'Zysk netto / szt.')}
                  </div>
                  <div
                    className={`text-lg font-semibold font-mono tabular-nums ${
                      livePrice.health === 'healthy'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : livePrice.health === 'thin'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {formatPln(livePrice.actualNetProfitPln)}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {livePrice.effectiveMarginPct}% {tx(locale, 'eff. margin', 'marży')}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tx(locale, 'Channel + Pay Fees', 'Prowizje łączne')}
                  </div>
                  <div className="text-sm font-medium font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-1">
                    {formatPln(livePrice.channelCommissionPln + livePrice.paymentFeePln)}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    VAT: {formatPln(livePrice.vatAmountPln)}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tx(locale, 'Break-Even Gross', 'Próg rentowności')}
                  </div>
                  <div className="text-sm font-medium font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-1">
                    {formatPln(livePrice.breakEvenGrossPln)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {livePrice.floorTriggered ? 'Floor price enforced' : 'Above floor'}
                  </div>
                </div>
              </div>

              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                Taxonomy: {CATEGORY_TAXONOMY_MAP[activeProduct.categoryKey]?.[selectedChannel] ?? 'UNMAPPED'}
              </div>
            </section>

            {/* Live Compiled Channel Payload */}
            <section className="xl:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tx(locale, 'Compiled External REST Payload', 'Wygenerowany payload REST')} — {CHANNEL_META[selectedChannel].name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {connectors.find((c) => c.id === selectedChannel)?.apiBaseUrl}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('payload', JSON.stringify(compiledPayload, null, 2))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 whitespace-nowrap"
                >
                  {copiedKey === 'payload' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'payload' ? tx(locale, 'Copied', 'Skopiowano') : tx(locale, 'Copy JSON', 'Kopiuj JSON')}
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono bg-slate-950 text-slate-100 overflow-x-auto max-h-[430px] leading-relaxed">
                {JSON.stringify(compiledPayload, null, 2)}
              </pre>
            </section>
          </div>

          {/* Field Mapping Rules Table */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Internal → External Field Mapping Matrix', 'Macierz mapowania pól')} ({CHANNEL_META[selectedChannel].name})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(locale, 'Deterministic transformation pipeline mapping canonical Marketplace schema into channel-specific keys.', 'Deterministyczny potok transformacji mapujący pola wewnętrzne na schemat kanału zewnętrznego.')}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-5 font-medium">Internal Canonical Path</th>
                    <th className="py-2.5 px-3 font-medium">Transform</th>
                    <th className="py-2.5 px-3 font-medium">External Channel Path</th>
                    <th className="py-2.5 px-3 font-medium">Schema Constraint</th>
                    <th className="py-2.5 px-5 font-medium">Rule Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {mappings
                    .filter((m) => m.channelId === selectedChannel)
                    .map((rule) => (
                      <tr key={rule.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {rule.internalPath}
                          {rule.required ? ' *' : ''}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-blue-700 dark:text-blue-400 whitespace-nowrap">
                          {rule.transform}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {rule.externalPath}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {rule.constraint}
                        </td>
                        <td className="py-2.5 px-5 text-slate-500 dark:text-slate-400">
                          {rule.sampleRuleNote}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {canWrite && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!mapInternal.trim() || !mapExternal.trim()) return;
                  onAddMappingRule({
                    channelId: selectedChannel,
                    internalPath: mapInternal.trim(),
                    externalPath: mapExternal.trim(),
                    transform: mapTransform,
                    constraint: mapConstraint.trim() || 'custom rule',
                    required: false,
                    sampleRuleNote: 'Custom mapping rule added in console',
                  });
                  setMapInternal('');
                  setMapExternal('');
                }}
                className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs"
              >
                <input
                  value={mapInternal}
                  onChange={(e) => setMapInternal(e.target.value)}
                  placeholder="product.weightKg"
                  className="px-2.5 py-1.5 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <select
                  value={mapTransform}
                  onChange={(e) => setMapTransform(e.target.value as FieldTransformType)}
                  className="px-2.5 py-1.5 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  <option value="direct">direct</option>
                  <option value="truncate">truncate</option>
                  <option value="template_merge">template_merge</option>
                  <option value="taxonomy_lookup">taxonomy_lookup</option>
                  <option value="price_engine">price_engine</option>
                  <option value="compliance_badge">compliance_badge</option>
                </select>
                <input
                  value={mapExternal}
                  onChange={(e) => setMapExternal(e.target.value)}
                  placeholder="delivery.packageWeight"
                  className="px-2.5 py-1.5 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <input
                  value={mapConstraint}
                  onChange={(e) => setMapConstraint(e.target.value)}
                  placeholder="decimal kg"
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 font-medium rounded bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:opacity-90"
                >
                  + {tx(locale, 'Add rule', 'Dodaj regułę')}
                </button>
              </form>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: LIVE STOCK SYNCHRONIZATION */}
      {activeSubTab === 'stock' && (
        <div className="space-y-6">
          {/* Instant OOS Watch & Bulk Channel Reconcile Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-4">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(locale, 'Sellable Central Pool', 'Dostępna pula centralna')}
              </div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {totalSellableAcrossScope} u
              </div>
            </div>
            <div className="p-4">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(locale, 'Instant OOS SKUs (Auto-Paused)', 'Brak stanu — OOS Auto-Pauza')}
              </div>
              <div
                className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
                  oosProductsCount > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {oosProductsCount} / {scopedProducts.length} SKU
              </div>
            </div>
            <div className="p-4">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(locale, 'Synced Channels', 'Kanały synchronizacji')}
              </div>
              <div className="text-sm font-mono font-semibold text-slate-800 dark:text-slate-200 mt-1.5">
                OLX · Allegro · Temu · eBay · Amazon
              </div>
            </div>
            <div className="p-4 flex items-center justify-end">
              <button
                type="button"
                disabled={!canWrite || scopedProducts.length === 0}
                onClick={() => {
                  if (onSyncAllCatalogStock) {
                    onSyncAllCatalogStock();
                  } else if (scopedProducts[0]) {
                    onSimulateStockEvent(scopedProducts[0].id, 'sync_all', simChannel, 0);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {tx(locale, 'Sync all 5 channels now', 'Synchronizuj 5 kanałów')}
              </button>
            </div>
          </div>

          {/* Real-Time Server-Sent Events (SSE) 5-Channel Push Stream */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-4 py-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    sseConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                <span className="font-semibold text-slate-900 dark:text-white">
                  {sseConnected
                    ? tx(
                        locale,
                        'Real-Time Stock Sync Stream (SSE) · Active',
                        'Strumień synchronizacji na żywo (SSE) · Aktywny',
                      )
                    : tx(
                        locale,
                        'Real-Time Stream Reconnecting…',
                        'Łączenie ze strumieniem na żywo…',
                      )}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  OLX · Allegro · Temu · eBay · Amazon
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {liveBroadcasts.length} {tx(locale, 'recent pushes', 'ostatnich rozgłoszeń')}
              </span>
            </div>
            {liveBroadcasts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {liveBroadcasts.slice(0, 4).map((b) => (
                  <div
                    key={b.id}
                    className={`px-2.5 py-1 rounded border text-[11px] font-mono tabular-nums ${
                      b.oosTriggered
                        ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                        : b.oosRestored
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {b.sku} · {b.action} · {b.sellableAfter}u → {b.channelCount} ch · {formatShortTime(b.timestamp)}
                  </div>
                ))}
              </div>
            )}
          </div>

          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Central Inventory Pools & Instant OOS Guard', 'Centralne pule stanów i natychmiastowa blokada OOS')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sellable = Physical − Safety Buffer − Reserved. Dropping to 0 immediately pauses active listings across OLX, Allegro, Temu, eBay &amp; Amazon; WMS restock auto-restores them.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">{tx(locale, 'Sim channel:', 'Kanał symulacji:')}</span>
                <select
                  value={simChannel}
                  onChange={(e) => setSimChannel(e.target.value as ChannelId)}
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {ALL_CHANNELS.map((c) => (
                    <option key={c} value={c}>{CHANNEL_META[c].name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-5 font-medium">SKU / Entity / CAS</th>
                    <th className="py-2.5 px-3 font-medium text-right">Physical</th>
                    <th className="py-2.5 px-3 font-medium text-right">Buffer</th>
                    <th className="py-2.5 px-3 font-medium text-right">Reserved</th>
                    <th className="py-2.5 px-3 font-medium text-right">Sellable</th>
                    <th className="py-2.5 px-3 font-medium">Strategy</th>
                    <th className="py-2.5 px-3 font-medium">OLX / ALG / TMU / EBY / AMZ</th>
                    <th className="py-2.5 px-5 font-medium text-right">Sync / OOS Triggers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  {scopedProducts.map((p) => {
                    const sellable = getSellableStock(p);
                    const alloc = computeStockAllocations(p);
                    const ent = entities.find((e) => e.id === p.entityId);
                    const hasAutoOosPause = ALL_CHANNELS.some(
                      (c) =>
                        p.channelStates[c].status === 'paused' &&
                        (p.channelStates[c].blockReasonEn === OOS_BLOCK_REASON_EN ||
                          p.channelStates[c].blockReasonPl === OOS_BLOCK_REASON_PL),
                    );
                    const isOos = sellable <= 0;

                    return (
                      <tr
                        key={p.id}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          isOos ? 'bg-red-50/35 dark:bg-red-950/15' : ''
                        }`}
                      >
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">{p.sku}</span>
                            {isOos && (
                              <span className="font-sans text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300">
                                OOS
                              </span>
                            )}
                            {hasAutoOosPause && (
                              <span className="font-sans text-[10px] font-medium text-red-700 dark:text-red-400">
                                AUTO-PAUSED
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {ent?.shortCode ?? p.entityId} · lock v{p.stockVersion}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right text-slate-800 dark:text-slate-200">
                          {p.totalPhysicalStock}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <input
                            type="number"
                            min={0}
                            max={p.totalPhysicalStock}
                            disabled={!canWrite}
                            value={p.safetyStockBuffer}
                            onChange={(e) =>
                              onUpdateStockConfig(p.id, Math.max(0, Number(e.target.value)), p.stockStrategy)
                            }
                            className="w-14 text-right px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </td>
                        <td className="py-3 px-3 text-right text-slate-500">{p.reservedStock}</td>
                        <td
                          className={`py-3 px-3 text-right font-semibold ${
                            isOos ? 'text-red-700 dark:text-red-400' : 'text-blue-700 dark:text-blue-400'
                          }`}
                        >
                          {sellable}
                        </td>
                        <td className="py-3 px-3 font-sans">
                          <select
                            disabled={!canWrite}
                            value={p.stockStrategy}
                            onChange={(e) =>
                              onUpdateStockConfig(p.id, p.safetyStockBuffer, e.target.value as StockStrategy)
                            }
                            className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                          >
                            <option value="shared_pool">Shared pool</option>
                            <option value="proportional">Proportional</option>
                            <option value="priority_waterfall">Priority waterfall</option>
                          </select>
                        </td>
                        <td className="py-3 px-3 text-[11px] whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            {ALL_CHANNELS.map((c, idx) => {
                              const pausedOos = p.channelStates[c].blockReasonEn === OOS_BLOCK_REASON_EN;
                              return (
                                <span key={c}>
                                  <span
                                    className={
                                      pausedOos
                                        ? 'text-red-700 dark:text-red-400 font-semibold'
                                        : p.channelStates[c].status === 'published'
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-slate-400'
                                    }
                                    title={`${CHANNEL_META[c].name}: ${p.channelStates[c].status}`}
                                  >
                                    {alloc[c]}
                                  </span>
                                  {idx < ALL_CHANNELS.length - 1 ? <span className="text-slate-400"> / </span> : null}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-3 px-5 text-right font-sans whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!canWrite || sellable <= 0}
                              onClick={() => onSimulateStockEvent(p.id, 'sale', simChannel, 2)}
                              className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                            >
                              −2 Sale
                            </button>
                            <button
                              type="button"
                              disabled={!canWrite}
                              onClick={() => onSimulateStockEvent(p.id, 'restock', simChannel, 10)}
                              className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                            >
                              +10 WMS
                            </button>
                            <button
                              type="button"
                              disabled={!canWrite || sellable <= 0}
                              onClick={() => onSimulateStockEvent(p.id, 'conflict', simChannel, 1)}
                              className="px-2 py-1 text-[11px] font-medium rounded border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-35"
                              title="Simulate concurrent race condition with CAS retry"
                            >
                              CAS test
                            </button>
                            <button
                              type="button"
                              disabled={!canWrite || sellable <= 0}
                              onClick={() => onSimulateStockEvent(p.id, 'force_oos', simChannel, 0)}
                              className="px-2 py-1 text-[11px] font-medium rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-35"
                              title="Trigger instant Out-Of-Stock (0 sellable) & pause all active listings"
                            >
                              Force OOS
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Outbound Stock Sync Webhook Stream */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Outbound Delta & Instant OOS Dispatch Stream', 'Dziennik synchronizacji delta, CAS i zdarzeń OOS')}
              </h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {scopedStockEvents.map((ev) => (
                <div key={ev.id} className="px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 font-mono">
                      <span className="font-semibold text-slate-900 dark:text-white">{ev.sku}</span>
                      {ev.trigger === 'out_of_stock' && (
                        <span className="font-sans text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300">
                          INSTANT OOS
                        </span>
                      )}
                      {ev.trigger === 'oos_auto_restore' && (
                        <span className="font-sans text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                          AUTO-RESTORED
                        </span>
                      )}
                      <span
                        className={
                          ev.delta < 0
                            ? 'text-red-700 dark:text-red-400 font-semibold'
                            : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        }
                      >
                        {ev.delta > 0 ? `+${ev.delta}` : ev.delta}
                      </span>
                      <span className="text-slate-500">v{ev.versionBefore} → v{ev.versionAfter}</span>
                      <span className="text-slate-400">· src: {ev.sourceChannel}</span>
                      <span className="text-slate-400">
                        · fan-out: {ev.dispatchedChannels.map((c) => c.toUpperCase()).join(', ') || 'none'}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">{ev.note}</div>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div
                      className={
                        ev.trigger === 'out_of_stock'
                          ? 'text-red-700 dark:text-red-400 font-medium'
                          : ev.status === 'conflict_resolved'
                            ? 'text-amber-700 dark:text-amber-400 font-medium'
                            : 'text-emerald-700 dark:text-emerald-400 font-medium'
                      }
                    >
                      {ev.trigger === 'out_of_stock' ? 'oos_paused' : ev.status}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {ev.idempotencyKey} · {formatShortTime(ev.timestamp)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: TECHNICAL ARCHITECTURE SPECIFICATION */}
      {activeSubTab === 'architecture' && (
        <div className="space-y-6">
          {/* Layered System Architecture SVG */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Centralized Syndication Pipeline Architecture', 'Architektura centralnego silnika syndykacji')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tx(
                  locale,
                  'Event-driven hub-and-spoke topology isolating entity catalogs while automating field transforms, margin pricing, and bidirectional inventory webhooks.',
                  'Topologia hub-and-spoke zapewniająca separację podmiotów, deterministyczne mapowanie pól, wycenę marżową i dwukierunkowe webhooki stanów.',
                )}
              </p>
            </div>

            <div className="overflow-x-auto pb-2">
              <svg viewBox="0 0 1120 295" className="w-full min-w-[820px] h-auto" role="img" aria-label="Syndication Engine Architecture Diagram">
                <defs>
                  <marker id="mtcArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" className="fill-slate-400 dark:fill-slate-500" />
                  </marker>
                </defs>

                {/* Col 1: Ingestion */}
                <rect x="16" y="24" width="165" height="175" rx="6" className="fill-slate-50 dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="30" y="48" className="fill-slate-900 dark:fill-slate-100" fontSize="11" fontWeight="700">1. Ingestion Layer</text>
                <text x="30" y="72" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• Sewing Studio BOM</text>
                <text x="30" y="94" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• Entity WMS Pools</text>
                <text x="30" y="116" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• Wholesale XML/CSV</text>
                <text x="30" y="138" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• Webnode Storefronts</text>
                <text x="30" y="160" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• AI Studio Apps</text>

                <line x1="181" y1="112" x2="216" y2="112" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.4" markerEnd="url(#mtcArrow)" />

                {/* Col 2: Canonical PIM */}
                <rect x="220" y="24" width="170" height="175" rx="6" className="fill-white dark:fill-slate-900 stroke-blue-700 dark:stroke-blue-500" strokeWidth="1.5" />
                <text x="234" y="48" className="fill-blue-700 dark:fill-blue-400" fontSize="11" fontWeight="700">2. Canonical PIM Store</text>
                <text x="234" y="72" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9.5">entityId partition</text>
                <text x="234" y="92" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9.5">SKU / EAN-13 / JSON</text>
                <text x="234" y="112" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9.5">baseCostNetPln</text>
                <text x="234" y="132" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9.5">variants[] matrix</text>
                <text x="234" y="152" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9.5">stockVersion (CAS)</text>
                <text x="234" y="176" className="fill-slate-400 font-mono" fontSize="8.5">RBAC isolated by tenant</text>

                <line x1="390" y1="112" x2="425" y2="112" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.4" markerEnd="url(#mtcArrow)" />

                {/* Col 3: Policy & Transform */}
                <rect x="429" y="24" width="205" height="80" rx="6" className="fill-slate-50 dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="443" y="47" className="fill-slate-900 dark:fill-slate-100" fontSize="11" fontWeight="700">3a. Compliance &amp; Eligibility</text>
                <text x="443" y="67" className="fill-red-700 dark:fill-red-400 font-mono" fontSize="9">MDR IIa · CE EN-71 · Pallet</text>
                <text x="443" y="85" className="fill-slate-500 font-mono" fontSize="8.5">Hard-block prohibited pairs</text>

                <rect x="429" y="119" width="205" height="80" rx="6" className="fill-slate-50 dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="443" y="142" className="fill-slate-900 dark:fill-slate-100" fontSize="11" fontWeight="700">3b. Mapper &amp; Margin Engine</text>
                <text x="443" y="162" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9">Taxonomy · Truncate · FX</text>
                <text x="443" y="180" className="fill-slate-500 font-mono" fontSize="8.5">Cost+Margin / (1−Fee) × VAT</text>

                <line x1="634" y1="64" x2="670" y2="104" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.3" markerEnd="url(#mtcArrow)" />
                <line x1="634" y1="159" x2="670" y2="120" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.3" markerEnd="url(#mtcArrow)" />

                {/* Col 4: Queue & Allocator */}
                <rect x="674" y="24" width="175" height="175" rx="6" className="fill-slate-50 dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="688" y="48" className="fill-slate-900 dark:fill-slate-100" fontSize="11" fontWeight="700">4. Queue &amp; Allocator</text>
                <text x="688" y="72" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• Approval Gate</text>
                <text x="688" y="94" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• Safety Stock Guard</text>
                <text x="688" y="116" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• Idempotency Key</text>
                <text x="688" y="138" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• Rate-Limit Bucket</text>
                <text x="688" y="160" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9.5">• Retry + DLQ</text>

                <line x1="849" y1="112" x2="884" y2="112" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.4" markerEnd="url(#mtcArrow)" />

                {/* Col 5: Channel Adapters */}
                <rect x="888" y="24" width="216" height="175" rx="6" className="fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="902" y="48" className="fill-slate-900 dark:fill-slate-100" fontSize="11" fontWeight="700">5. External Adapters</text>
                <text x="902" y="74" className="fill-slate-700 dark:fill-slate-300 font-mono" fontSize="9.5">OLX Partner API (PLN)</text>
                <text x="902" y="97" className="fill-slate-700 dark:fill-slate-300 font-mono" fontSize="9.5">Allegro REST API (PLN)</text>
                <text x="902" y="120" className="fill-slate-700 dark:fill-slate-300 font-mono" fontSize="9.5">Temu EU Seller API (EUR)</text>
                <text x="902" y="143" className="fill-slate-700 dark:fill-slate-300 font-mono" fontSize="9.5">eBay Inventory API (EUR)</text>
                <text x="902" y="166" className="fill-slate-700 dark:fill-slate-300 font-mono" fontSize="9.5">Amazon SP-API (EUR)</text>

                {/* Bottom Return Bus: Bidirectional Webhook & Order Sync */}
                <rect x="220" y="232" width="884" height="44" rx="6" className="fill-slate-100 dark:fill-slate-800/80 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="238" y="258" className="fill-slate-800 dark:fill-slate-200 font-mono" fontSize="10">
                  6. Bidirectional Event Bus: Order Webhooks → Atomic Stock Decrement (CAS stockVersion + 1) → Fan-Out Delta PATCH (SLA &lt; 15s) → Immutable Audit Log
                </text>
                <line x1="996" y1="199" x2="996" y2="230" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.3" markerEnd="url(#mtcArrow)" />
                <line x1="305" y1="232" x2="305" y2="201" className="stroke-blue-700 dark:stroke-blue-400" strokeWidth="1.4" markerEnd="url(#mtcArrow)" />
              </svg>
            </div>
          </section>

          {/* 3 Architectural Pillars Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                01. Schema Mapping Contract
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Every internal offer is normalized once into <span className="font-mono">MtcCanonicalProduct</span>. Channel adapters stay stateless: they execute ordered transforms (<span className="font-mono">truncate</span>, <span className="font-mono">taxonomy_lookup</span>, <span className="font-mono">variant_flatten</span> for OLX vs. <span className="font-mono">variant_matrix</span> for Temu/eBay/Amazon).
              </p>
            </div>
            <div className="p-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                02. Automated Margin Formula
              </h3>
              <p className="text-xs font-mono bg-slate-50 dark:bg-slate-950 p-2.5 rounded border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200">
                P_net = (Cost + Fulfill + Margin) / (1 − Comm% − Pay%)
                <br />
                P_gross = round(P_net × (1 + VAT%) / FX)
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Protects net profit across differing commission structures (4% OLX → 15% Amazon) with entity-specific VAT (8% medical vs. 23% standard) and minimum floor guards.
              </p>
            </div>
            <div className="p-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                03. Live Stock Concurrency
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Uses Compare-And-Swap (<span className="font-mono">stockVersion</span>) + idempotency keys (<span className="font-mono">idem_{'{ch}_{extId}_vN'}</span>) to eliminate double-decrements from duplicate webhooks. Failed channel pushes retry with exponential backoff before entering DLQ.
              </p>
            </div>
          </div>

          {/* Canonical Schema JSON */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                MtcCanonicalProduct JSON Schema (Draft-07)
              </h3>
              <button
                type="button"
                onClick={() => copyText('canon-schema', CANONICAL_PRODUCT_SCHEMA)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700"
              >
                {copiedKey === 'canon-schema' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {tx(locale, 'Copy', 'Kopiuj')}
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono bg-slate-950 text-slate-100 overflow-x-auto leading-relaxed">
              {CANONICAL_PRODUCT_SCHEMA}
            </pre>
          </section>
        </div>
      )}

      {/* TAB 5: CONNECTORS */}
      {activeSubTab === 'connectors' && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-2.5 px-5 font-medium">{tx(locale, 'Connector', 'Konektor')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Auth & Env', 'Autoryzacja / Tryb')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Default Fee', 'Domyślna prowizja')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Rate Limit', 'Limit RPM')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Capabilities', 'Reguły kanału')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Status', 'Status')}</th>
                  <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {connectors.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-5">
                      <div className="font-medium text-slate-900 dark:text-white">{c.name}</div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{c.apiBaseUrl}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <div>{c.authType}</div>
                      <div className="font-mono text-slate-500">{c.environment} · {c.currency}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {c.defaultCommissionPct}% + {c.defaultPaymentFeePct}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {c.rateLimitRpm.toLocaleString()} rpm
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {c.supportsVariants ? 'Variants' : 'Flat SKU'} ·{' '}
                      {c.supportsBulkPallet ? 'Pallet OK' : 'Parcel only'} ·{' '}
                      {c.allowsMedicalClassII ? 'MDR Gate' : 'No MDR IIa'}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          !c.connected
                            ? 'text-slate-500 font-medium'
                            : c.webhookStatus === 'warning'
                              ? 'text-amber-700 dark:text-amber-400 font-medium'
                              : 'text-emerald-700 dark:text-emerald-400 font-medium'
                        }
                      >
                        {!c.connected
                          ? tx(locale, 'Paused', 'Wstrzymany')
                          : c.webhookStatus === 'warning'
                            ? tx(locale, 'Sandbox warning', 'Sandbox')
                            : tx(locale, 'Connected', 'Aktywny')}
                      </span>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {formatShortTime(c.lastWebhookAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap text-xs">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          disabled={!canWrite}
                          onClick={() => onTestConnector(c.id)}
                          className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 disabled:opacity-40"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {tx(locale, 'Test', 'Test')}
                        </button>
                        <button
                          type="button"
                          disabled={!canWrite}
                          onClick={() => onToggleConnector(c.id)}
                          className="font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-40"
                        >
                          {c.connected ? tx(locale, 'Disable', 'Wyłącz') : tx(locale, 'Enable', 'Włącz')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {tx(
                locale,
                'External API secrets and OAuth client tokens are configured exclusively via server-side environment variables — never stored in browser inputs.',
                'Sekrety API oraz tokeny OAuth kanałów zewnętrznych należy konfigurować wyłącznie po stronie serwera (zmienne środowiskowe).',
              )}
            </span>
          </div>
        </div>
      )}

      {/* ADD CANONICAL OFFER MODAL */}
      {showAddOffer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45" role="dialog" aria-modal="true">
          <form
            onSubmit={handleCreateOffer}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Add Offer to Syndication Engine', 'Dodaj ofertę do syndykacji')}
              </h2>
              <button type="button" onClick={() => setShowAddOffer(false)} className="text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx(locale, 'Product title', 'Tytuł oferty')}
                </label>
                <input
                  required
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  placeholder="e.g. DilloCrocodillo Organic Canvas Tote — Ecru"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">SKU</label>
                <input
                  required
                  value={offerSku}
                  onChange={(e) => setOfferSku(e.target.value)}
                  placeholder="DILLO-TB-009"
                  className="w-full px-3 py-2 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx(locale, 'Entity', 'Podmiot')}
                </label>
                <select
                  value={offerEntity}
                  onChange={(e) => setOfferEntity(e.target.value as EntityId)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {entities
                    .filter((e) => session.allowAllEntities || session.allowedEntities.includes(e.id))
                    .map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx(locale, 'Category key', 'Kategoria')}
                </label>
                <select
                  value={offerCategory}
                  onChange={(e) => setOfferCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="apparel_hoodie">Apparel / Hoodies & Tees</option>
                  <option value="plush_toy">Toys / Plush (CE EN-71)</option>
                  <option value="eco_construction">Construction / Pallet</option>
                  <option value="water_filtration">Home / Water Filtration</option>
                  <option value="medical_class_iia">Medical / MDR Class IIa</option>
                  <option value="auto_telemetry">Automotive / Telemetry</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Cost PLN</label>
                  <input
                    type="number"
                    min={1}
                    value={offerCost}
                    onChange={(e) => setOfferCost(Number(e.target.value))}
                    className="w-full px-2.5 py-2 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Stock</label>
                  <input
                    type="number"
                    min={0}
                    value={offerStock}
                    onChange={(e) => setOfferStock(Number(e.target.value))}
                    className="w-full px-2.5 py-2 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <input type="checkbox" checked={offerPallet} onChange={(e) => setOfferPallet(e.target.checked)} />
                  Oversized pallet freight (auto-blocks Temu/eBay/Amazon)
                </label>
                <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <input type="checkbox" checked={offerMedical} onChange={(e) => setOfferMedical(e.target.checked)} />
                  Regulated MDR Class IIa (auto-blocks OLX/Temu)
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setShowAddOffer(false)} className="px-4 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700">
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800">
                {tx(locale, 'Queue for syndication', 'Dodaj do kolejki')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
