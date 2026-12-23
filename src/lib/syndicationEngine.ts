import type {
  CanonicalProduct,
  ChannelId,
  ChannelListingState,
  EntityDefinition,
  EntityId,
  FieldMappingRule,
  FxRates,
  MarginPricingRule,
  RoundingRule,
  StockStrategy,
  StockSyncEvent,
  SubsidiaryMarginChannelBreakdown,
  SubsidiaryMarginProfile,
  SubsidiaryMarginSummary,
} from '../types/mtc';

export const ALL_CHANNELS: ChannelId[] = ['olx', 'allegro', 'temu', 'ebay', 'amazon'];

export const CHANNEL_META: Record<
  ChannelId,
  { name: string; titleMax: number; descMax: number; currency: 'PLN' | 'EUR' | 'USD'; fxToPln: number }
> = {
  olx: { name: 'OLX', titleMax: 70, descMax: 9000, currency: 'PLN', fxToPln: 1 },
  allegro: { name: 'Allegro', titleMax: 75, descMax: 24000, currency: 'PLN', fxToPln: 1 },
  temu: { name: 'Temu', titleMax: 120, descMax: 5000, currency: 'EUR', fxToPln: 4.28 },
  ebay: { name: 'eBay', titleMax: 80, descMax: 32000, currency: 'EUR', fxToPln: 4.28 },
  amazon: { name: 'Amazon', titleMax: 200, descMax: 2000, currency: 'EUR', fxToPln: 4.28 },
};

export const DEFAULT_PRICING_RULES: Record<ChannelId, MarginPricingRule> = {
  olx: {
    channelId: 'olx',
    enabled: true,
    targetMarginType: 'percent',
    targetMarginValue: 28,
    channelCommissionPct: 4.0,
    paymentFeePct: 1.9,
    fulfillmentFeeNet: 12,
    vatPct: 23,
    currency: 'PLN',
    fxRateToPln: 1,
    roundingRule: 'nearest5',
    minFloorPriceGross: 25,
  },
  allegro: {
    channelId: 'allegro',
    enabled: true,
    targetMarginType: 'percent',
    targetMarginValue: 32,
    channelCommissionPct: 11.5,
    paymentFeePct: 1.5,
    fulfillmentFeeNet: 14,
    vatPct: 23,
    currency: 'PLN',
    fxRateToPln: 1,
    roundingRule: 'dot99',
    minFloorPriceGross: 29.99,
  },
  temu: {
    channelId: 'temu',
    enabled: true,
    targetMarginType: 'percent',
    targetMarginValue: 24,
    channelCommissionPct: 8.5,
    paymentFeePct: 2.2,
    fulfillmentFeeNet: 18,
    vatPct: 23,
    currency: 'EUR',
    fxRateToPln: 4.28,
    roundingRule: 'dot99',
    minFloorPriceGross: 45,
  },
  ebay: {
    channelId: 'ebay',
    enabled: true,
    targetMarginType: 'percent',
    targetMarginValue: 30,
    channelCommissionPct: 12.8,
    paymentFeePct: 2.5,
    fulfillmentFeeNet: 24,
    vatPct: 23,
    currency: 'EUR',
    fxRateToPln: 4.28,
    roundingRule: 'dot90',
    minFloorPriceGross: 55,
  },
  amazon: {
    channelId: 'amazon',
    enabled: true,
    targetMarginType: 'percent',
    targetMarginValue: 34,
    channelCommissionPct: 15.0,
    paymentFeePct: 1.8,
    fulfillmentFeeNet: 26,
    vatPct: 23,
    currency: 'EUR',
    fxRateToPln: 4.28,
    roundingRule: 'dot99',
    minFloorPriceGross: 60,
  },
};

export const SUBSIDIARY_MARGIN_PROFILES: Record<EntityId, SubsidiaryMarginProfile> = {
  dillocrocodillo: {
    entityId: 'dillocrocodillo',
    label: 'DilloCrocodillo (Apparel, Toys & MemCollectionWear)',
    baseTargetMarginPct: 36,
    defaultVatPct: 23,
    complianceOverheadPln: 4.5,
    channelMarginDelta: { olx: -4, allegro: 0, temu: -5, ebay: 2, amazon: 4 },
    strategyNoteEn: 'High-margin GOTS/EN-71 apparel & MemCollectionWear drops with ZOO royalty carve-out.',
    strategyNotePl: 'Marża premium na odzieży GOTS / MemCollectionWear oraz pluszakach EN-71 z odpisem ZOO.',
  },
  'rec-global-eco': {
    entityId: 'rec-global-eco',
    label: 'Rec Global Eco (Recycled Aggregates & Pallets)',
    baseTargetMarginPct: 26,
    defaultVatPct: 23,
    complianceOverheadPln: 14.0,
    channelMarginDelta: { olx: -2, allegro: 0, temu: 0, ebay: 2, amazon: 3 },
    strategyNoteEn: 'Volume B2B construction margin absorbing pallet freight & BDO compliance cost.',
    strategyNotePl: 'Marża wolumenowa B2B uwzględniająca koszt paletyzacji oraz sprawozdawczość BDO.',
  },
  'mikro-kropelka': {
    entityId: 'mikro-kropelka',
    label: 'Mikro Kropelka & Sport Hub (Water & Hydration)',
    baseTargetMarginPct: 33,
    defaultVatPct: 23,
    complianceOverheadPln: 5.5,
    channelMarginDelta: { olx: -3, allegro: 1, temu: -4, ebay: 3, amazon: 5 },
    strategyNoteEn: 'Balanced refill & sports nutrition margin covering GIS/EFSA testing & cold-pack seal.',
    strategyNotePl: 'Marża na wkłady i produkty Sport Hub z uwzględnieniem testów GIS/EFSA i pakowania.',
  },
  'micro-med': {
    entityId: 'micro-med',
    label: 'Micro Med Therapeutics (EU MDR Class IIa)',
    baseTargetMarginPct: 42,
    defaultVatPct: 8,
    complianceOverheadPln: 9.0,
    channelMarginDelta: { olx: 0, allegro: 0, temu: 0, ebay: 3, amazon: 5 },
    strategyNoteEn: 'Regulated EU MDR Class IIa device margin with 8% medical VAT and UDI traceability.',
    strategyNotePl: 'Marża wyrobów medycznych EU MDR kl. IIa ze stawką 8% VAT oraz śledzeniem UDI.',
  },
  'ghost-drive': {
    entityId: 'ghost-drive',
    label: 'Ghost Drive (EV Telemetry & OBD-II)',
    baseTargetMarginPct: 38,
    defaultVatPct: 23,
    complianceOverheadPln: 6.5,
    channelMarginDelta: { olx: -4, allegro: 0, temu: -3, ebay: 4, amazon: 6 },
    strategyNoteEn: 'R&D electronics margin covering CE RED RF compliance, ESD shielding & OTA firmware QA.',
    strategyNotePl: 'Marża elektroniki R&D obejmująca certyfikację CE RED, ochronę ESD i testy firmware OTA.',
  },
};

export const OOS_BLOCK_REASON_EN = 'AUTO_OOS_ZERO_SELLABLE';
export const OOS_BLOCK_REASON_PL = 'Auto-pauza OOS: brak dostępnego stanu (sellable = 0)';

export const CATEGORY_TAXONOMY_MAP: Record<string, Record<ChannelId, string>> = {
  apparel_hoodie: {
    olx: 'moda/ubrania-damskie-meskie/bluzy (id: 1456)',
    allegro: 'Odzież, Obuwie, Dodatki > Bluzy (cat: 1455)',
    temu: 'Apparel & Textiles > Hoodies & Sweatshirts (T-2041)',
    ebay: 'Clothing, Shoes & Accessories > Hoodies (155183)',
    amazon: 'FASHION_SWEATSHIRT / BROWSE_NODE_1981314031',
  },
  plush_toy: {
    olx: 'dla-dzieci/zabawki/maskotki (id: 887)',
    allegro: 'Dziecko > Zabawki > Pluszaki (cat: 11858)',
    temu: 'Toys & Games > Stuffed Animals (T-8112)',
    ebay: 'Toys & Hobbies > Stuffed Animals (436)',
    amazon: 'TOY_FIGURE / BROWSE_NODE_166359011',
  },
  eco_construction: {
    olx: 'dom-ogrod/budownictwo/kostka-brukowa (id: 628)',
    allegro: 'Dom i Ogród > Budownictwo > Kostka brukowa (cat: 122142)',
    temu: 'UNSUPPORTED_BULK_PALLET',
    ebay: 'UNSUPPORTED_BULK_PALLET',
    amazon: 'INDUSTRIAL_SUPPLY / RESTRICTED_LTL',
  },
  water_filtration: {
    olx: 'dom-ogrod/wyposazenie-wnetrz/filtry-wody (id: 742)',
    allegro: 'AGD > Drobne > Dzbanki filtrujące (cat: 67419)',
    temu: 'Home & Kitchen > Water Filters & Carafes (T-5519)',
    ebay: 'Home & Garden > Water Purification (20684)',
    amazon: 'WATER_PURIFICATION_UNIT / BROWSE_NODE_3169131',
  },
  medical_class_iia: {
    olx: 'BLOCKED_REGULATED_MEDICAL_PL',
    allegro: 'Zdrowie > Urządzenia medyczne (cat: 122640) [MDR Cert Required]',
    temu: 'BLOCKED_MEDICAL_CLASS_IIA',
    ebay: 'Health & Beauty > Medical Mobility [Restricted] (11778)',
    amazon: 'MEDICAL_DEVICE_EU_MDR [Verified Store Only]',
  },
  auto_telemetry: {
    olx: 'motoryzacja/czesci-samochodowe/elektronika (id: 184)',
    allegro: 'Motoryzacja > Narzędzia > Interfejsy diagnostyczne (cat: 28419)',
    temu: 'Automotive > OBD-II Scanners & HUD (T-9930)',
    ebay: 'eBay Motors > Diagnostic Service Tools (179477)',
    amazon: 'AUTO_ACCESSORY / BROWSE_NODE_15707381',
  },
  sport_protein_snacks: {
    olx: 'sport-hobby/fitness/zdrowa-zywnosc (id: 1921)',
    allegro: 'Supermarket > Zdrowa żywność > Batony i przekąski proteinowe (cat: 318244)',
    temu: 'Sports Nutrition > Protein Bars & Snacks [EU Food Gate]',
    ebay: 'Health & Beauty > Vitamins > Sports Protein Snacks (180960)',
    amazon: 'NUTRITIONAL_BAR / BROWSE_NODE_2826487031',
  },
  sport_supplements: {
    olx: 'sport-hobby/fitness/suplementy (id: 1924) [GIS Required]',
    allegro: 'Zdrowie > Odżywki i suplementy dla sportowców (cat: 121882) [GIS/EFSA]',
    temu: 'RESTRICTED_DIETARY_SUPPLEMENT_EU',
    ebay: 'Health & Beauty > Dietary Supplements > Sports (180959)',
    amazon: 'DIETARY_SUPPLEMENT / BROWSE_NODE_2826485031 [EFSA]',
  },
  sport_isotonic_drinks: {
    olx: 'sport-hobby/fitness/napoje-izotoniczne (id: 1928)',
    allegro: 'Supermarket > Napoje > Napoje izotoniczne i elektrolity (cat: 74046)',
    temu: 'Sports & Outdoors > Hydration Mixes [EU Food Gate]',
    ebay: 'Food & Drink > Non-Alcoholic > Sports & Energy Drinks (38181)',
    amazon: 'SPORTS_DRINK / BROWSE_NODE_358654031',
  },
  sport_mineral_water: {
    olx: 'dom-ogrod/spozywcze/wody-mineralne (id: 1932)',
    allegro: 'Supermarket > Napoje > Wody mineralne i źródlane (cat: 74040)',
    temu: 'UNSUPPORTED_HEAVY_LIQUID_PALLET',
    ebay: 'Food & Drink > Water > Mineral Water (14308)',
    amazon: 'BOTTLED_WATER / BROWSE_NODE_358648031',
  },
  sport_equipment: {
    olx: 'sport-hobby/fitness/sprzet-silowy (id: 769)',
    allegro: 'Sport i turystyka > Siłownia i fitness > Sprzęt treningowy (cat: 110142)',
    temu: 'Sports & Outdoors > Fitness & Training Gear (T-6120)',
    ebay: 'Sporting Goods > Fitness, Running & Yoga Equipment (15273)',
    amazon: 'SPORTING_GOODS / BROWSE_NODE_319545011',
  },
  sport_apparel_accessories: {
    olx: 'sport-hobby/odziez-sportowa-akcesoria (id: 774)',
    allegro: 'Sport i turystyka > Odzież i akcesoria sportowe (cat: 14702)',
    temu: 'Sports & Outdoors > Activewear & Accessories (T-6204)',
    ebay: 'Sporting Goods > Activewear & Sports Accessories (260956)',
    amazon: 'TECHNICAL_SPORT_APPAREL / BROWSE_NODE_1981321031',
  },
};

export const INITIAL_FIELD_MAPPINGS: FieldMappingRule[] = [
  // OLX
  { id: 'm-olx-1', channelId: 'olx', internalPath: 'product.title', externalPath: 'advert.title', transform: 'truncate', constraint: 'max 70 chars, no ALL-CAPS', required: true, sampleRuleNote: 'Strip promotional keywords, hard-cap 70 chars' },
  { id: 'm-olx-2', channelId: 'olx', internalPath: 'product.description[mode]', externalPath: 'advert.description', transform: 'template_merge', constraint: 'min 80 / max 9000 chars, plain text', required: true, sampleRuleNote: 'Uses entity template or raw producer spec without HTML' },
  { id: 'm-olx-3', channelId: 'olx', internalPath: 'product.categoryKey', externalPath: 'advert.category_id', transform: 'taxonomy_lookup', constraint: 'OLX PL category integer ID', required: true, sampleRuleNote: 'Blocks regulated Class IIa medical categories' },
  { id: 'm-olx-4', channelId: 'olx', internalPath: 'pricing.grossPln', externalPath: 'advert.price.value', transform: 'price_engine', constraint: 'PLN integer/decimal + negotiable=false', required: true, sampleRuleNote: 'Calculated from base cost + margin + 4.0% OLX fee' },
  { id: 'm-olx-5', channelId: 'olx', internalPath: 'product.variants[]', externalPath: 'advert.attributes[]', transform: 'variant_flatten', constraint: 'Single-SKU flat advert', required: false, sampleRuleNote: 'OLX flattens primary variant size/color into parameters' },
  { id: 'm-olx-6', channelId: 'olx', internalPath: 'stock.allocated[olx]', externalPath: 'advert.stock_qty', transform: 'stock_allocator', constraint: 'integer >= 0 (auto-deactivate on 0)', required: true, sampleRuleNote: 'Deducts safety stock buffer before dispatch' },
  // Allegro
  { id: 'm-alg-1', channelId: 'allegro', internalPath: 'product.title', externalPath: 'name', transform: 'truncate', constraint: 'max 75 chars (UTF-8)', required: true, sampleRuleNote: 'Appends primary entity brand keyword if space allows' },
  { id: 'm-alg-2', channelId: 'allegro', internalPath: 'product.description[mode]', externalPath: 'description.sections[].items[]', transform: 'template_merge', constraint: 'Structured Allegro JSON sections', required: true, sampleRuleNote: 'Wraps heading + text + image blocks cleanly' },
  { id: 'm-alg-3', channelId: 'allegro', internalPath: 'product.categoryKey', externalPath: 'category.id', transform: 'taxonomy_lookup', constraint: 'Allegro leaf category ID', required: true, sampleRuleNote: 'Requires MDR declaration parameter for medical SKUs' },
  { id: 'm-alg-4', channelId: 'allegro', internalPath: 'pricing.grossPln', externalPath: 'sellingMode.price.amount', transform: 'price_engine', constraint: 'string decimal, currency PLN', required: true, sampleRuleNote: 'Rounds to .99 after 11.5% Allegro commission + VAT' },
  { id: 'm-alg-5', channelId: 'allegro', internalPath: 'product.ean', externalPath: 'productSet[0].product.id', transform: 'direct', constraint: 'GTIN/EAN-13 (idType=GTIN)', required: true, sampleRuleNote: 'Links offer to Allegro Product Catalog' },
  { id: 'm-alg-6', channelId: 'allegro', internalPath: 'stock.allocated[allegro]', externalPath: 'stock.available', transform: 'stock_allocator', constraint: 'integer >= 1 to stay ACTIVE', required: true, sampleRuleNote: 'Optimistic lock version synced via /sale/product-offers' },
  // Temu
  { id: 'm-tmu-1', channelId: 'temu', internalPath: 'product.title', externalPath: 'goodsName', transform: 'truncate', constraint: 'max 120 chars', required: true, sampleRuleNote: 'Localized title with key material attribute' },
  { id: 'm-tmu-2', channelId: 'temu', internalPath: 'product.categoryKey', externalPath: 'catId', transform: 'taxonomy_lookup', constraint: 'Temu EU leaf catId', required: true, sampleRuleNote: 'Rejects bulk pallet freight and medical Class IIa' },
  { id: 'm-tmu-3', channelId: 'temu', internalPath: 'pricing.grossChannel', externalPath: 'skuList[].supplierPrice.amount', transform: 'price_engine', constraint: 'EUR cents integer (minor units)', required: true, sampleRuleNote: 'FX converted PLN→EUR with 8.5% channel fee' },
  { id: 'm-tmu-4', channelId: 'temu', internalPath: 'product.variants[]', externalPath: 'skuList[].specIdList', transform: 'variant_matrix', constraint: 'Multi-variant nested SKU matrix', required: true, sampleRuleNote: 'Maps each size/finish variant with separate EAN' },
  { id: 'm-tmu-5', channelId: 'temu', internalPath: 'stock.allocated[temu]', externalPath: 'skuList[].skuStock', transform: 'stock_allocator', constraint: 'integer >= 0', required: true, sampleRuleNote: 'Real-time delta sync within 15s SLA' },
  // eBay
  { id: 'm-eby-1', channelId: 'ebay', internalPath: 'product.title', externalPath: 'product.title', transform: 'truncate', constraint: 'max 80 chars', required: true, sampleRuleNote: 'Inventory API item title' },
  { id: 'm-eby-2', channelId: 'ebay', internalPath: 'product.condition', externalPath: 'condition', transform: 'direct', constraint: 'NEW | SELLER_REFURBISHED', required: true, sampleRuleNote: 'Maps recycled_certified to NEW with eco aspect' },
  { id: 'm-eby-3', channelId: 'ebay', internalPath: 'pricing.grossChannel', externalPath: 'offers[0].pricingSummary.price.value', transform: 'price_engine', constraint: 'EUR string decimal (.90 rule)', required: true, sampleRuleNote: 'Includes 12.8% FVF + 2.5% payment processing' },
  { id: 'm-eby-4', channelId: 'ebay', internalPath: 'product.variants[]', externalPath: 'product.aspects', transform: 'variant_matrix', constraint: 'Key → string[] aspect dictionary', required: true, sampleRuleNote: 'Item specifics required for EU search visibility' },
  { id: 'm-eby-5', channelId: 'ebay', internalPath: 'stock.allocated[ebay]', externalPath: 'availability.shipToLocationAvailability.quantity', transform: 'stock_allocator', constraint: 'integer >= 0', required: true, sampleRuleNote: 'PUT /sell/inventory/v1/inventory_item/{sku}' },
  // Amazon
  { id: 'm-amz-1', channelId: 'amazon', internalPath: 'product.title', externalPath: 'attributes.item_name[0].value', transform: 'truncate', constraint: 'max 200 chars (SP-API)', required: true, sampleRuleNote: 'Format: Brand + Model + Key Spec + Variant' },
  { id: 'm-amz-2', channelId: 'amazon', internalPath: 'product.hasCeEn71', externalPath: 'attributes.safety_warning[]', transform: 'compliance_badge', constraint: 'CE / EN-71 attestation required for toys', required: true, sampleRuleNote: 'Enforces EU GPSR + EN-71 tags automatically' },
  { id: 'm-amz-3', channelId: 'amazon', internalPath: 'pricing.grossChannel', externalPath: 'attributes.purchasable_offer[0].our_price[0].schedule[0].value_with_tax', transform: 'price_engine', constraint: 'EUR decimal (incl. VAT)', required: true, sampleRuleNote: 'Accounts for 15.0% referral fee + FBM fulfillment' },
  { id: 'm-amz-4', channelId: 'amazon', internalPath: 'product.ean', externalPath: 'attributes.externally_assigned_product_identifier[0].value', transform: 'direct', constraint: 'EAN-13 verified GS1 code', required: true, sampleRuleNote: 'Required for Listings Items API v2021-08-01' },
  { id: 'm-amz-5', channelId: 'amazon', internalPath: 'stock.allocated[amazon]', externalPath: 'attributes.fulfillment_availability[0].quantity', transform: 'stock_allocator', constraint: 'integer >= 0 (FBM_EU)', required: true, sampleRuleNote: 'PATCH JSON patch op on inventory delta' },
];

export function applyRounding(value: number, rule: RoundingRule): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  switch (rule) {
    case 'dot99':
      return Math.max(0.99, Math.ceil(value) - 0.01);
    case 'dot90':
      return Math.max(0.9, Math.ceil(value) - 0.1);
    case 'nearest5':
      return Math.ceil(value / 5) * 5;
    case 'exact':
    default:
      return Math.round(value * 100) / 100;
  }
}

export interface PriceCalculationResult {
  rule: MarginPricingRule;
  baseCostNetPln: number;
  fulfillmentFeeNetPln: number;
  targetProfitNetPln: number;
  breakEvenGrossPln: number;
  rawNetPln: number;
  grossPln: number;
  grossInChannelCurrency: number;
  channelCommissionPln: number;
  paymentFeePln: number;
  vatAmountPln: number;
  actualNetProfitPln: number;
  effectiveMarginPct: number;
  floorTriggered: boolean;
  health: 'healthy' | 'thin' | 'loss';
}

export function resolvePricingRule(
  product: CanonicalProduct,
  channelId: ChannelId,
  globalRules: Record<ChannelId, MarginPricingRule>,
  customSubsidiaryProfiles?: Partial<Record<EntityId, Partial<SubsidiaryMarginProfile>>>,
): MarginPricingRule {
  const baseRule = globalRules[channelId];
  const baseProfile = SUBSIDIARY_MARGIN_PROFILES[product.entityId];
  const overrideProfile = customSubsidiaryProfiles?.[product.entityId];
  const profile: SubsidiaryMarginProfile = {
    ...baseProfile,
    ...overrideProfile,
    channelMarginDelta: {
      ...baseProfile.channelMarginDelta,
      ...(overrideProfile?.channelMarginDelta ?? {}),
    },
  };

  const subsidiaryTargetMargin = Math.max(
    8,
    profile.baseTargetMarginPct + (profile.channelMarginDelta[channelId] ?? 0),
  );
  const subsidiaryVat = product.isRegulatedMedical ? 8 : profile.defaultVatPct;
  const subsidiaryFulfillment = Math.round(
    (baseRule.fulfillmentFeeNet + profile.complianceOverheadPln) * 100,
  ) / 100;

  return {
    ...baseRule,
    targetMarginValue: subsidiaryTargetMargin,
    vatPct: subsidiaryVat,
    fulfillmentFeeNet: subsidiaryFulfillment,
    ...(product.pricingOverrides[channelId] ?? {}),
    channelId,
  };
}

export function calculateChannelPrice(
  baseCostNetPln: number,
  rule: MarginPricingRule,
): PriceCalculationResult {
  const feeRatio = (rule.channelCommissionPct + rule.paymentFeePct) / 100;
  const safeDenominator = Math.max(0.15, 1 - feeRatio);
  const costPoolNet = baseCostNetPln + rule.fulfillmentFeeNet;

  const targetProfitNetPln =
    rule.targetMarginType === 'percent'
      ? costPoolNet * (rule.targetMarginValue / 100)
      : rule.targetMarginValue;

  const rawNetPln = (costPoolNet + targetProfitNetPln) / safeDenominator;
  const rawGrossPln = rawNetPln * (1 + rule.vatPct / 100);
  const breakEvenGrossPln = (costPoolNet / safeDenominator) * (1 + rule.vatPct / 100);

  let grossPln: number;
  let grossInChannelCurrency: number;

  if (rule.currency === 'PLN') {
    grossPln = applyRounding(rawGrossPln, rule.roundingRule);
    grossInChannelCurrency = grossPln;
  } else {
    const rawForeign = rawGrossPln / rule.fxRateToPln;
    grossInChannelCurrency = applyRounding(rawForeign, rule.roundingRule);
    grossPln = Math.round(grossInChannelCurrency * rule.fxRateToPln * 100) / 100;
  }

  let floorTriggered = false;
  if (grossPln < rule.minFloorPriceGross) {
    floorTriggered = true;
    grossPln = rule.minFloorPriceGross;
    grossInChannelCurrency =
      rule.currency === 'PLN'
        ? grossPln
        : Math.round((grossPln / rule.fxRateToPln) * 100) / 100;
  }

  const netFromGrossPln = grossPln / (1 + rule.vatPct / 100);
  const vatAmountPln = grossPln - netFromGrossPln;
  const channelCommissionPln = grossPln * (rule.channelCommissionPct / 100);
  const paymentFeePln = grossPln * (rule.paymentFeePct / 100);
  const actualNetProfitPln = netFromGrossPln - costPoolNet - (channelCommissionPln + paymentFeePln) / (1 + rule.vatPct / 100);
  const effectiveMarginPct = netFromGrossPln > 0 ? (actualNetProfitPln / netFromGrossPln) * 100 : 0;

  let health: 'healthy' | 'thin' | 'loss' = 'healthy';
  if (actualNetProfitPln <= 0) health = 'loss';
  else if (effectiveMarginPct < 14) health = 'thin';

  return {
    rule,
    baseCostNetPln,
    fulfillmentFeeNetPln: rule.fulfillmentFeeNet,
    targetProfitNetPln: Math.round(targetProfitNetPln * 100) / 100,
    breakEvenGrossPln: Math.round(breakEvenGrossPln * 100) / 100,
    rawNetPln: Math.round(rawNetPln * 100) / 100,
    grossPln: Math.round(grossPln * 100) / 100,
    grossInChannelCurrency: Math.round(grossInChannelCurrency * 100) / 100,
    channelCommissionPln: Math.round(channelCommissionPln * 100) / 100,
    paymentFeePln: Math.round(paymentFeePln * 100) / 100,
    vatAmountPln: Math.round(vatAmountPln * 100) / 100,
    actualNetProfitPln: Math.round(actualNetProfitPln * 100) / 100,
    effectiveMarginPct: Math.round(effectiveMarginPct * 10) / 10,
    floorTriggered,
    health,
  };
}

export interface EligibilityResult {
  allowed: boolean;
  ruleId: string;
  reasonEn: string;
  reasonPl: string;
}

export function evaluateEligibility(
  product: CanonicalProduct,
  channelId: ChannelId,
): EligibilityResult {
  if (product.isRegulatedMedical && (channelId === 'olx' || channelId === 'temu')) {
    return {
      allowed: false,
      ruleId: 'COMP-MDR-001',
      reasonEn: `Regulated ${product.medicalClass ?? 'Class IIa'} medical devices are prohibited on ${CHANNEL_META[channelId].name} consumer marketplace.`,
      reasonPl: `Regulowane wyroby medyczne ${product.medicalClass ?? 'klasy IIa'} są niedozwolone w kanale ${CHANNEL_META[channelId].name}.`,
    };
  }
  if (product.isOversizedPallet && (channelId === 'temu' || channelId === 'ebay' || channelId === 'amazon')) {
    return {
      allowed: false,
      ruleId: 'LOG-PALLET-002',
      reasonEn: `Heavy pallet cargo (${product.weightKg} kg) exceeds parcel carrier limits for ${CHANNEL_META[channelId].name}. Route via OLX / Allegro Freight.`,
      reasonPl: `Towar paletowy (${product.weightKg} kg) przekracza limity paczkowe ${CHANNEL_META[channelId].name}. Użyj OLX lub Allegro Kurier Paletowy.`,
    };
  }
  if (product.categoryKey === 'plush_toy' && !product.hasCeEn71 && channelId === 'amazon') {
    return {
      allowed: false,
      ruleId: 'SAFE-EN71-003',
      reasonEn: 'Missing CE EN-71 toy safety attestation required by Amazon EU GPSR gate.',
      reasonPl: 'Brak certyfikatu bezpieczeństwa CE EN-71 wymaganego przez Amazon EU.',
    };
  }
  return {
    allowed: true,
    ruleId: 'PASS-OK',
    reasonEn: 'Eligible for automated syndication.',
    reasonPl: 'Dopuszczono do automatycznej syndykacji.',
  };
}

export function getSellableStock(product: CanonicalProduct): number {
  return Math.max(0, product.totalPhysicalStock - product.safetyStockBuffer - product.reservedStock);
}

export function computeStockAllocations(
  product: CanonicalProduct,
  strategyOverride?: StockStrategy,
): Record<ChannelId, number> {
  const strategy = strategyOverride ?? product.stockStrategy;
  const sellable = getSellableStock(product);
  const result: Record<ChannelId, number> = {
    olx: 0,
    allegro: 0,
    temu: 0,
    ebay: 0,
    amazon: 0,
  };

  const eligibleChannels = ALL_CHANNELS.filter((ch) => {
    const st = product.channelStates[ch].status;
    return evaluateEligibility(product, ch).allowed && st !== 'blocked' && st !== 'paused';
  });

  if (sellable <= 0 || eligibleChannels.length === 0) return result;

  if (strategy === 'shared_pool') {
    for (const ch of eligibleChannels) {
      result[ch] = sellable;
    }
    return result;
  }

  if (strategy === 'proportional') {
    const totalWeight = eligibleChannels.reduce(
      (sum, ch) => sum + Math.max(1, product.channelStates[ch].allocationWeightPct),
      0,
    );
    let assigned = 0;
    eligibleChannels.forEach((ch, idx) => {
      const weight = Math.max(1, product.channelStates[ch].allocationWeightPct);
      const qty =
        idx === eligibleChannels.length - 1
          ? Math.max(0, sellable - assigned)
          : Math.floor((sellable * weight) / totalWeight);
      result[ch] = qty;
      assigned += qty;
    });
    return result;
  }

  // priority_waterfall
  const sorted = [...eligibleChannels].sort(
    (a, b) => product.channelStates[a].priorityRank - product.channelStates[b].priorityRank,
  );
  let remaining = sellable;
  const capPerTier = Math.max(5, Math.ceil(sellable * 0.45));
  sorted.forEach((ch, idx) => {
    if (remaining <= 0) {
      result[ch] = 0;
      return;
    }
    const take = idx === sorted.length - 1 ? remaining : Math.min(remaining, capPerTier);
    result[ch] = take;
    remaining -= take;
  });
  return result;
}

export interface InventorySyncTransitionInput {
  kind: 'sale' | 'restock' | 'conflict' | 'buffer_change' | 'force_oos' | 'sync_all';
  channel?: ChannelId;
  qty?: number;
  newBuffer?: number;
  newStrategy?: StockStrategy;
}

export interface InventorySyncTransitionResult {
  updatedProduct: CanonicalProduct;
  event: StockSyncEvent;
  oosTriggered: boolean;
  oosRestored: boolean;
  pausedChannels: ChannelId[];
  restoredChannels: ChannelId[];
  allocations: Record<ChannelId, number>;
}

export function applyCentralInventoryTransition(
  product: CanonicalProduct,
  input: InventorySyncTransitionInput,
): InventorySyncTransitionResult {
  const now = new Date().toISOString();
  const sourceChannel: ChannelId = input.channel ?? 'allegro';
  const sellableBefore = getSellableStock(product);
  const vBefore = product.stockVersion;
  const vAfter = vBefore + 1;

  let nextPhysical = product.totalPhysicalStock;
  let nextBuffer =
    typeof input.newBuffer === 'number'
      ? Math.max(0, Math.min(product.totalPhysicalStock, Math.round(input.newBuffer)))
      : product.safetyStockBuffer;
  const nextStrategy = input.newStrategy ?? product.stockStrategy;

  if (input.kind === 'sale' || input.kind === 'conflict') {
    const qty = Math.max(1, input.qty ?? 1);
    nextPhysical = Math.max(0, product.totalPhysicalStock - qty);
  } else if (input.kind === 'restock') {
    const qty = Math.max(1, input.qty ?? 10);
    nextPhysical = product.totalPhysicalStock + qty;
  } else if (input.kind === 'force_oos') {
    // Clamp physical stock down to buffer + reserved so sellable becomes 0 immediately
    nextPhysical = Math.max(0, nextBuffer + product.reservedStock);
  }

  const delta = nextPhysical - product.totalPhysicalStock;

  const workingProd: CanonicalProduct = {
    ...product,
    totalPhysicalStock: nextPhysical,
    safetyStockBuffer: nextBuffer,
    stockStrategy: nextStrategy,
    stockVersion: vAfter,
    updatedAt: now,
  };

  const sellableAfter = getSellableStock(workingProd);
  const pausedChannels: ChannelId[] = [];
  const restoredChannels: ChannelId[] = [];
  const nextChannelStates: Record<ChannelId, ChannelListingState> = {
    ...workingProd.channelStates,
  };

  if (sellableAfter <= 0) {
    // Instant OOS handling: pause all eligible published listings and zero allocations across OLX/Allegro/Temu/eBay/Amazon
    for (const ch of ALL_CHANNELS) {
      const st = nextChannelStates[ch];
      const elig = evaluateEligibility(workingProd, ch);
      if (elig.allowed && st.status === 'published') {
        pausedChannels.push(ch);
        nextChannelStates[ch] = {
          ...st,
          status: 'paused',
          allocatedStock: 0,
          lastSyncedAt: now,
          blockReasonEn: OOS_BLOCK_REASON_EN,
          blockReasonPl: OOS_BLOCK_REASON_PL,
        };
      } else {
        nextChannelStates[ch] = {
          ...st,
          allocatedStock: 0,
        };
      }
    }
  } else if (sellableBefore <= 0 && sellableAfter > 0) {
    // Auto-restore channels that were auto-paused by OOS guard
    for (const ch of ALL_CHANNELS) {
      const st = nextChannelStates[ch];
      if (
        st.status === 'paused' &&
        (st.blockReasonEn === OOS_BLOCK_REASON_EN || st.blockReasonPl === OOS_BLOCK_REASON_PL)
      ) {
        restoredChannels.push(ch);
        nextChannelStates[ch] = {
          ...st,
          status: 'published',
          lastSyncedAt: now,
          blockReasonEn: undefined,
          blockReasonPl: undefined,
        };
      }
    }
  }

  const preAllocProd: CanonicalProduct = {
    ...workingProd,
    channelStates: nextChannelStates,
  };
  const allocations = computeStockAllocations(preAllocProd, nextStrategy);

  for (const ch of ALL_CHANNELS) {
    nextChannelStates[ch] = {
      ...nextChannelStates[ch],
      allocatedStock: allocations[ch],
      lastSyncedAt:
        nextChannelStates[ch].status === 'published' || pausedChannels.includes(ch)
          ? now
          : nextChannelStates[ch].lastSyncedAt,
    };
  }

  const updatedProduct: CanonicalProduct = {
    ...preAllocProd,
    channelStates: nextChannelStates,
  };

  const dispatchedChannels = ALL_CHANNELS.filter((ch) => {
    const elig = evaluateEligibility(updatedProduct, ch);
    if (!elig.allowed) return false;
    if (pausedChannels.includes(ch) || restoredChannels.includes(ch)) return true;
    return updatedProduct.channelStates[ch].status === 'published';
  });

  const oosTriggered = sellableAfter <= 0 && (sellableBefore > 0 || input.kind === 'force_oos' || pausedChannels.length > 0);
  const oosRestored = restoredChannels.length > 0;

  let trigger: StockSyncEvent['trigger'] = 'channel_sale';
  let note = `Channel event on ${sourceChannel.toUpperCase()} (${product.totalPhysicalStock} → ${nextPhysical}; sellable: ${sellableAfter}).`;

  if (oosTriggered) {
    trigger = 'out_of_stock';
    note =
      pausedChannels.length > 0
        ? `INSTANT OOS TRIGGERED (sellable = 0): Auto-paused & zeroed ${pausedChannels.map((c) => c.toUpperCase()).join(', ')} to prevent overselling.`
        : `INSTANT OOS GUARD (sellable = 0): Zero allocation locked across all 5 marketplace channels.`;
  } else if (oosRestored) {
    trigger = 'oos_auto_restore';
    note = `WMS restock (+${Math.max(0, delta)}): Auto-restored ${restoredChannels.map((c) => c.toUpperCase()).join(', ')} back to PUBLISHED (${sellableAfter} sellable).`;
  } else if (input.kind === 'restock') {
    trigger = 'warehouse_restock';
    note = `WMS restock (+${delta}): Rebalanced ${dispatchedChannels.map((c) => `${c.toUpperCase()}=${allocations[c]}`).join(', ')}.`;
  } else if (input.kind === 'conflict') {
    trigger = 'conflict_retry';
    note = `Concurrent webhook race resolved via CAS lock v${vBefore}→v${vAfter} (sellable: ${sellableAfter}).`;
  } else if (input.kind === 'buffer_change') {
    trigger = 'buffer_change';
    note = `Safety buffer (${nextBuffer}) / strategy (${nextStrategy}) updated; synced ${dispatchedChannels.length} channels.`;
  } else if (input.kind === 'sync_all') {
    trigger = 'warehouse_restock';
    note = `Full 5-channel inventory & margin reconcile pushed (v${vAfter}; sellable: ${sellableAfter}).`;
  }

  const event: StockSyncEvent = {
    id: `syn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: now,
    productId: product.id,
    sku: product.sku,
    entityId: product.entityId,
    trigger,
    sourceChannel:
      input.kind === 'restock' || input.kind === 'buffer_change' || input.kind === 'sync_all'
        ? 'wms_core'
        : sourceChannel,
    delta,
    versionBefore: vBefore,
    versionAfter: vAfter,
    idempotencyKey: `idem_${input.kind}_${product.sku.toLowerCase()}_v${vAfter}`,
    dispatchedChannels:
      dispatchedChannels.length > 0 ? dispatchedChannels : ALL_CHANNELS.filter((c) => evaluateEligibility(updatedProduct, c).allowed),
    status: input.kind === 'conflict' ? 'conflict_resolved' : 'synced',
    note,
  };

  return {
    updatedProduct,
    event,
    oosTriggered,
    oosRestored,
    pausedChannels,
    restoredChannels,
    allocations,
  };
}

export function calculateSubsidiaryMarginMatrix(
  products: CanonicalProduct[],
  entities: EntityDefinition[],
  globalRules: Record<ChannelId, MarginPricingRule>,
  fxRates?: FxRates,
  customProfiles?: Partial<Record<EntityId, Partial<SubsidiaryMarginProfile>>>,
): SubsidiaryMarginSummary[] {
  return entities.map((entity) => {
    const entityProducts = products.filter((p) => p.entityId === entity.id);
    const baseProfile = SUBSIDIARY_MARGIN_PROFILES[entity.id];
    const overrideProfile = customProfiles?.[entity.id];
    const profile: SubsidiaryMarginProfile = {
      ...baseProfile,
      ...overrideProfile,
      channelMarginDelta: {
        ...baseProfile.channelMarginDelta,
        ...(overrideProfile?.channelMarginDelta ?? {}),
      },
    };

    const byChannel = {} as Record<ChannelId, SubsidiaryMarginChannelBreakdown>;
    let sumWeightedMargin = 0;
    let sumWeightUnits = 0;
    let projectedNetProfitPln = 0;
    let totalSellableUnits = 0;
    let inventoryCostValuePln = 0;
    let oosSkuCount = 0;

    entityProducts.forEach((p) => {
      const sellable = getSellableStock(p);
      totalSellableUnits += sellable;
      inventoryCostValuePln += p.baseCostNetPln * Math.max(0, p.totalPhysicalStock);
      if (sellable <= 0) oosSkuCount += 1;
    });

    ALL_CHANNELS.forEach((ch) => {
      let activeCount = 0;
      let targetSum = 0;
      let effSum = 0;
      let profitSum = 0;

      entityProducts.forEach((p) => {
        if (!evaluateEligibility(p, ch).allowed) return;
        const rawRule = resolvePricingRule(p, ch, globalRules, customProfiles);
        const fx =
          fxRates && rawRule.currency === 'EUR'
            ? fxRates.EUR
            : fxRates && rawRule.currency === 'USD'
              ? fxRates.USD
              : rawRule.fxRateToPln;
        const calc = calculateChannelPrice(p.baseCostNetPln, { ...rawRule, fxRateToPln: fx });
        activeCount += 1;
        targetSum += rawRule.targetMarginValue;
        effSum += calc.effectiveMarginPct;
        profitSum += calc.actualNetProfitPln;

        const sellable = getSellableStock(p);
        const allocUnits = Math.max(0, p.channelStates[ch].allocatedStock);
        const weight = p.channelStates[ch].status === 'published' ? Math.max(1, allocUnits || sellable) : 0;
        if (weight > 0) {
          sumWeightedMargin += calc.effectiveMarginPct * weight;
          sumWeightUnits += weight;
          projectedNetProfitPln += calc.actualNetProfitPln * Math.min(sellable, Math.max(1, allocUnits));
        }
      });

      byChannel[ch] = {
        channelId: ch,
        activeCount,
        avgTargetMarginPct: activeCount > 0 ? Math.round((targetSum / activeCount) * 10) / 10 : profile.baseTargetMarginPct + (profile.channelMarginDelta[ch] ?? 0),
        avgEffectiveMarginPct: activeCount > 0 ? Math.round((effSum / activeCount) * 10) / 10 : 0,
        avgNetProfitPln: activeCount > 0 ? Math.round((profitSum / activeCount) * 100) / 100 : 0,
      };
    });

    // If no published units yet, fallback to average across eligible product-channels
    if (sumWeightUnits === 0 && entityProducts.length > 0) {
      const channelAvgs = ALL_CHANNELS.map((c) => byChannel[c].avgEffectiveMarginPct).filter((v) => v > 0);
      const avgFallback = channelAvgs.length > 0 ? channelAvgs.reduce((a, b) => a + b, 0) / channelAvgs.length : profile.baseTargetMarginPct;
      sumWeightedMargin = avgFallback;
      sumWeightUnits = 1;
    }

    return {
      entityId: entity.id,
      entityName: entity.name,
      shortCode: entity.shortCode,
      profile,
      skuCount: entityProducts.length,
      oosSkuCount,
      totalSellableUnits,
      inventoryCostValuePln: Math.round(inventoryCostValuePln * 100) / 100,
      projectedNetProfitPln: Math.round(projectedNetProfitPln * 100) / 100,
      weightedAvgMarginPct: sumWeightUnits > 0 ? Math.round((sumWeightedMargin / sumWeightUnits) * 10) / 10 : profile.baseTargetMarginPct,
      byChannel,
    };
  });
}

export function compileChannelPayload(
  product: CanonicalProduct,
  channelId: ChannelId,
  globalRules: Record<ChannelId, MarginPricingRule>,
): Record<string, unknown> {
  const meta = CHANNEL_META[channelId];
  const state = product.channelStates[channelId];
  const rule = resolvePricingRule(product, channelId, globalRules);
  const price = calculateChannelPrice(product.baseCostNetPln, rule);
  const allocations = computeStockAllocations(product);
  const stockQty = allocations[channelId];
  const rawTitle = state.titleOverride?.trim() || product.title;
  const title = rawTitle.length > meta.titleMax ? `${rawTitle.slice(0, meta.titleMax - 1).trim()}…` : rawTitle;
  const description =
    state.templateMode === 'producer_raw'
      ? product.producerDescription
      : product.entityTemplateDescription;
  const categoryMapped =
    CATEGORY_TAXONOMY_MAP[product.categoryKey]?.[channelId] ?? 'GENERAL_UNMAPPED';
  const eligibility = evaluateEligibility(product, channelId);

  const syncMeta = {
    mtcEntity: product.entityId,
    mtcSku: product.sku,
    stockVersion: product.stockVersion,
    eligibilityGate: eligibility.allowed ? 'PASS' : `BLOCKED (${eligibility.ruleId})`,
  };

  switch (channelId) {
    case 'olx':
      return {
        _meta: syncMeta,
        advert: {
          title,
          description: description.slice(0, meta.descMax),
          category_id: categoryMapped,
          advertiser_type: 'business',
          external_id: product.sku,
          price: {
            value: price.grossPln,
            currency: 'PLN',
            negotiable: false,
            budget: false,
          },
          stock_qty: stockQty,
          attributes: [
            { code: 'state', value: product.condition === 'new' ? 'new' : 'used' },
            ...(product.variants[0]
              ? Object.entries(product.variants[0].attributes).map(([code, value]) => ({
                  code: code.toLowerCase(),
                  value,
                }))
              : []),
          ],
          delivery: product.isOversizedPallet ? 'local_pickup_or_pallet' : 'olx_packet',
        },
      };

    case 'allegro':
      return {
        _meta: syncMeta,
        name: title,
        external: { id: product.sku },
        category: { id: categoryMapped },
        productSet: [
          {
            product: {
              id: product.ean,
              idType: 'GTIN',
            },
          },
        ],
        sellingMode: {
          format: 'BUY_NOW',
          price: {
            amount: price.grossPln.toFixed(2),
            currency: 'PLN',
          },
        },
        stock: {
          available: stockQty,
          unit: 'UNIT',
        },
        taxSettings: {
          rates: [{ rate: String(rule.vatPct), countryCode: 'PL' }],
        },
        description: {
          sections: [
            {
              items: [
                { type: 'TEXT', content: `<h2>${title}</h2><p>${description}</p>` },
              ],
            },
          ],
        },
        publication: {
          status: eligibility.allowed && stockQty > 0 ? 'ACTIVE' : 'INACTIVE',
        },
      };

    case 'temu':
      return {
        _meta: syncMeta,
        goodsName: title,
        outGoodsSn: product.sku,
        catId: categoryMapped,
        goodsDesc: description.slice(0, meta.descMax),
        skuList: product.variants.map((v) => ({
          outSkuSn: v.sku,
          extCode: v.ean,
          specs: v.attributes,
          supplierPrice: {
            amount: Math.round(price.grossInChannelCurrency * 100),
            currency: 'EUR',
          },
          skuStock: Math.max(0, Math.floor(stockQty / Math.max(1, product.variants.length))),
        })),
      };

    case 'ebay':
      return {
        _meta: syncMeta,
        sku: product.sku,
        locale: 'en_DE',
        condition: product.condition === 'refurbished' ? 'SELLER_REFURBISHED' : 'NEW',
        product: {
          title,
          description: description.slice(0, meta.descMax),
          ean: [product.ean],
          aspects: product.variants.reduce<Record<string, string[]>>((acc, v) => {
            Object.entries(v.attributes).forEach(([k, val]) => {
              if (!acc[k]) acc[k] = [];
              if (!acc[k].includes(val)) acc[k].push(val);
            });
            return acc;
          }, {}),
        },
        availability: {
          shipToLocationAvailability: { quantity: stockQty },
        },
        offers: [
          {
            marketplaceId: 'EBAY_DE',
            categoryId: categoryMapped,
            pricingSummary: {
              price: {
                value: price.grossInChannelCurrency.toFixed(2),
                currency: 'EUR',
              },
            },
          },
        ],
      };

    case 'amazon':
      return {
        _meta: syncMeta,
        productType: categoryMapped,
        requirements: 'LISTING',
        sku: product.sku,
        attributes: {
          item_name: [{ value: title, language_tag: 'en_GB' }],
          product_description: [{ value: description.slice(0, meta.descMax), language_tag: 'en_GB' }],
          externally_assigned_product_identifier: [{ type: 'ean', value: product.ean }],
          safety_compliance: [
            {
              ce_marked: product.hasCeEn71 || !product.isRegulatedMedical,
              eu_gpsr_entity: product.entityId,
            },
          ],
          purchasable_offer: [
            {
              currency: 'EUR',
              our_price: [{ schedule: [{ value_with_tax: price.grossInChannelCurrency }] }],
            },
          ],
          fulfillment_availability: [
            {
              fulfillment_channel_code: 'DEFAULT',
              quantity: stockQty,
            },
          ],
        },
      };
  }
}

export const CANONICAL_PRODUCT_SCHEMA = `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "$id": "https://mtc-os.internal/schemas/canonical-product.v1.json",
  "title": "MtcCanonicalProduct",
  "type": "object",
  "required": [
    "id", "sku", "ean", "entityId", "title", "categoryKey",
    "baseCostNetPln", "totalPhysicalStock", "safetyStockBuffer",
    "reservedStock", "stockStrategy", "stockVersion"
  ],
  "properties": {
    "id": { "type": "string" },
    "sku": { "type": "string", "pattern": "^[A-Z0-9\\\\-]{4,32}$" },
    "ean": { "type": "string", "pattern": "^[0-9]{13}$" },
    "entityId": { "enum": ["dillocrocodillo", "rec-global-eco", "mikro-kropelka", "micro-med", "ghost-drive"] },
    "sourceType": { "enum": ["in_house", "sewing_studio", "warehouse", "wholesale_partner"] },
    "baseCostNetPln": { "type": "number", "minimum": 0.01 },
    "totalPhysicalStock": { "type": "integer", "minimum": 0 },
    "safetyStockBuffer": { "type": "integer", "minimum": 0 },
    "reservedStock": { "type": "integer", "minimum": 0 },
    "stockStrategy": { "enum": ["shared_pool", "proportional", "priority_waterfall"] },
    "stockVersion": { "type": "integer", "minimum": 1, "description": "Optimistic concurrency lock version" },
    "compliance": {
      "type": "object",
      "properties": {
        "isRegulatedMedical": { "type": "boolean" },
        "isOversizedPallet": { "type": "boolean" },
        "hasCeEn71": { "type": "boolean" }
      }
    }
  }
}`;
