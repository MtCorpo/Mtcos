export type Locale = 'pl' | 'en' | 'de' | 'fr' | 'es' | 'uk';

export type EntityId =
  | 'dillocrocodillo'
  | 'rec-global-eco'
  | 'mikro-kropelka'
  | 'micro-med'
  | 'ghost-drive';

export type EntityScope = 'all' | EntityId;

export type ChannelId = 'olx' | 'allegro' | 'temu' | 'ebay' | 'amazon';

export type ModuleId =
  | 'overview'
  | 'ai-brain'
  | 'entity-hub'
  | 'apps'
  | 'rbac'
  | 'syndication'
  | 'catalog'
  | 'orders'
  | 'finance'
  | 'social'
  | 'fleet'
  | 'patterns'
  | 'reptiles'
  | 'studio'
  | 'accounting'
  | 'global-agents'
  | 'drive-vault'
  | 'crypto-treasury'
  | 'capital-control'
  | 'ai-chat'
  | 'mtc-work'
  | 'git-agent'
  | 'law-supervisor'
  | 'developer-agent';

export type PermissionLevel = 'none' | 'read' | 'write' | 'approve' | 'admin';

export type AccessCodeType = 'temporary' | 'permanent';

export type AccessCodeStatus = 'active' | 'expired' | 'revoked' | 'exhausted';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface EntityDefinition {
  id: EntityId;
  name: string;
  shortCode: string;
  taxId: string;
  sectorEn: string;
  sectorPl: string;
  warehouseCode: string;
  accentHex: string;
  currency: 'PLN' | 'EUR';
  defaultVatPct: number;
  regulated: boolean;
  complianceNoteEn: string;
  complianceNotePl: string;
  monthlyRevenuePln: number;
  activeOrdersCount: number;
  apiNamespace: string;
  /** Expanded business registry metadata (baza działalności) */
  legalForm?: string;
  krsOrCeidg?: string;
  regon?: string;
  pkdCodes?: string[];
  foundingStage?: 'active_scaling' | 'spinoff_forming' | 'rd_grant_ready' | 'expansion_eu';
  headquartersCity?: string;
  websiteUrl?: string;
  evFleetCurrent?: number;
  evFleetTarget?: number;
  fundingTags?: GrantCategory[];
  missionPl?: string;
  missionEn?: string;
}

export interface EntityEndpointBinding {
  id: string;
  entityScope: EntityScope;
  pattern: string;
  methods: HttpMethod[];
  moduleId: ModuleId;
  minLevel: PermissionLevel;
  descriptionEn: string;
  descriptionPl: string;
}

export interface AccessCodeRecord {
  id: string;
  label: string;
  partnerOrHolder: string;
  department?: string;
  roleTemplate: string;
  type: AccessCodeType;
  /** Displayed masked prefix in tables, e.g. MTC-DILLO-TMP-9K4X-**** */
  maskedCode: string;
  /** Stored only for sandbox verification inside this client preview; production persists codeHash only */
  secretCode: string;
  /** Real SHA-256 hex digest computed via Web Crypto API */
  codeHash: string;
  entityScopes: EntityId[];
  allowAllEntities: boolean;
  linkedAppIds: string[];
  modulePermissions: Record<ModuleId, PermissionLevel>;
  endpointBindings: string[];
  allowedMethods: HttpMethod[];
  status: AccessCodeStatus;
  createdAt: string;
  createdBy: string;
  expiresAt: string | null;
  rotationIntervalDays: number | null;
  maxUses: number | null;
  useCount: number;
  lastUsedAt: string | null;
  ipAllowlist: string;
  notes: string;
}

export type AuditOutcome = 'ALLOW' | 'DENY';

export interface AuditLogEvent {
  id: string;
  timestamp: string;
  actorType: 'master_admin' | 'access_code' | 'system_sync';
  actorLabel: string;
  codeId: string | null;
  entityId: EntityScope;
  moduleId: ModuleId;
  endpoint: string;
  method: HttpMethod | 'SYNC';
  action: string;
  permissionChecked: PermissionLevel;
  outcome: AuditOutcome;
  reason: string;
  sessionFingerprint: string;
  prevHash: string;
  eventHash: string;
}

export interface ActiveSession {
  mode: 'master_admin' | 'access_code';
  label: string;
  holder: string;
  codeId: string | null;
  codeType: AccessCodeType | 'root';
  allowedEntities: EntityId[];
  allowAllEntities: boolean;
  linkedAppIds: string[];
  modulePermissions: Record<ModuleId, PermissionLevel>;
  endpointBindings: string[];
  allowedMethods: HttpMethod[];
  expiresAt: string | null;
  startedAt: string;
}

export type AppSourceType = 'ai-studio' | 'webnode' | 'entity-native' | 'partner-api';

export type AppConnectionStatus = 'connected' | 'degraded' | 'pending' | 'paused';

export interface RegisteredApp {
  id: string;
  name: string;
  source: AppSourceType;
  entityId: EntityScope;
  status: AppConnectionStatus;
  endpointUrl: string;
  webhookUrl: string;
  linkedModules: ModuleId[];
  authMethod: 'mtc_access_code' | 'hmac_sha256' | 'oauth_bearer';
  lastSyncAt: string;
  recordsExchanged24h: number;
  autoDetected: boolean;
  descriptionEn: string;
  descriptionPl: string;
  previewPath: string;
  /** Version & ecosystem update status */
  version?: string;
  latestVersion?: string;
  updateStatus?: 'up_to_date' | 'update_available';
  lastCheckedAt?: string;
  webnodeUrl?: string;
  changelogPl?: string;
  changelogEn?: string;
}

export type ProductSourceType = 'in_house' | 'sewing_studio' | 'warehouse' | 'wholesale_partner';

export type RoundingRule = 'dot99' | 'dot90' | 'nearest5' | 'exact';

export type StockStrategy = 'shared_pool' | 'proportional' | 'priority_waterfall';

export type PublicationStatus =
  | 'published'
  | 'pending_approval'
  | 'draft'
  | 'paused'
  | 'blocked'
  | 'sync_error';

export interface MarginPricingRule {
  channelId: ChannelId;
  enabled: boolean;
  targetMarginType: 'percent' | 'fixed';
  targetMarginValue: number;
  channelCommissionPct: number;
  paymentFeePct: number;
  fulfillmentFeeNet: number;
  vatPct: number;
  currency: 'PLN' | 'EUR' | 'USD';
  fxRateToPln: number;
  roundingRule: RoundingRule;
  minFloorPriceGross: number;
}

export interface ChannelListingState {
  channelId: ChannelId;
  status: PublicationStatus;
  externalListingId: string | null;
  allocatedStock: number;
  allocationWeightPct: number;
  priorityRank: number;
  lastSyncedAt: string | null;
  blockReasonEn?: string;
  blockReasonPl?: string;
  titleOverride?: string;
  templateMode: 'entity_template' | 'producer_raw';
}

export interface ProductVariant {
  sku: string;
  label: string;
  attributes: Record<string, string>;
  stockDelta: number;
  ean: string;
}

export interface CanonicalProduct {
  id: string;
  sku: string;
  ean: string;
  entityId: EntityId;
  title: string;
  producerDescription: string;
  entityTemplateDescription: string;
  categoryKey: string;
  categoryLabelEn: string;
  categoryLabelPl: string;
  sourceType: ProductSourceType;
  supplierName: string;
  imageUrl: string | null;
  imageKind?: 'photo' | 'medical_svg';
  baseCostNetPln: number;
  weightKg: number;
  isOversizedPallet: boolean;
  isRegulatedMedical: boolean;
  medicalClass?: string;
  hasCeEn71: boolean;
  condition: 'new' | 'refurbished' | 'recycled_certified';
  totalPhysicalStock: number;
  safetyStockBuffer: number;
  reservedStock: number;
  stockStrategy: StockStrategy;
  stockVersion: number;
  variants: ProductVariant[];
  channelStates: Record<ChannelId, ChannelListingState>;
  pricingOverrides: Partial<Record<ChannelId, Partial<MarginPricingRule>>>;
  updatedAt: string;
}

export type FieldTransformType =
  | 'direct'
  | 'truncate'
  | 'template_merge'
  | 'taxonomy_lookup'
  | 'price_engine'
  | 'stock_allocator'
  | 'variant_flatten'
  | 'variant_matrix'
  | 'image_pipeline'
  | 'compliance_badge';

export interface FieldMappingRule {
  id: string;
  channelId: ChannelId;
  internalPath: string;
  externalPath: string;
  transform: FieldTransformType;
  constraint: string;
  required: boolean;
  sampleRuleNote: string;
}

export interface StockSyncEvent {
  id: string;
  timestamp: string;
  productId: string;
  sku: string;
  entityId: EntityId;
  trigger:
    | 'channel_sale'
    | 'warehouse_restock'
    | 'buffer_change'
    | 'conflict_retry'
    | 'out_of_stock'
    | 'oos_auto_restore';
  sourceChannel: ChannelId | 'wms_core';
  delta: number;
  versionBefore: number;
  versionAfter: number;
  idempotencyKey: string;
  dispatchedChannels: ChannelId[];
  status: 'synced' | 'conflict_resolved' | 'retrying';
  note: string;
}

export interface SyndicationConnector {
  id: ChannelId;
  name: string;
  region: string;
  authType: string;
  apiBaseUrl: string;
  environment: 'production' | 'sandbox';
  connected: boolean;
  defaultCommissionPct: number;
  defaultPaymentFeePct: number;
  rateLimitRpm: number;
  currency: 'PLN' | 'EUR' | 'USD';
  fxRateToPln: number;
  supportsVariants: boolean;
  supportsBulkPallet: boolean;
  allowsMedicalClassII: boolean;
  lastWebhookAt: string;
  webhookStatus: 'healthy' | 'warning' | 'paused';
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  entityId: EntityId;
  channel: ChannelId | 'direct_web';
  customerRef: string;
  sku: string;
  productTitle: string;
  quantity: number;
  grossTotalPln: number;
  channelFeePln: number;
  netPayoutPln: number;
  status: 'new' | 'processing' | 'shipped' | 'delivered' | 'returned';
  createdAt: string;
}

export interface SettlementRecord {
  id: string;
  period: string;
  entityId: EntityId;
  channel: ChannelId | 'direct_web';
  grossSalesPln: number;
  commissionsPln: number;
  fulfillmentPln: number;
  vatPln: number;
  netSettlementPln: number;
  status: 'settled' | 'scheduled' | 'reconciling';
  payoutDate: string;
}

export interface SocialPost {
  id: string;
  entityId: EntityId;
  platform: 'Instagram' | 'TikTok' | 'LinkedIn' | 'Facebook';
  title: string;
  caption: string;
  scheduledAt: string;
  status: 'scheduled' | 'published' | 'draft';
  linkedSku?: string;
}

export interface FleetUnit {
  id: string;
  callsign: string;
  entityId: EntityId;
  vehicleType: string;
  driverRef: string;
  city: string;
  region: string;
  mapX: number;
  mapY: number;
  status: 'en_route' | 'on_site' | 'loading' | 'idle';
  loadTons: number;
  taskLabel: string;
  updatedAt: string;
}

export interface SewingBatch {
  id: string;
  batchCode: string;
  patternRef: string;
  productTitle: string;
  workshopName: string;
  quantity: number;
  completedQty: number;
  fabricLot: string;
  stage: 'pattern_cad' | 'cutting' | 'sewing' | 'qc_check' | 'ready_for_stock';
  dueDate: string;
  assignedCodeId: string | null;
}

export interface NotificationItem {
  id: string;
  timestamp: string;
  entityId: EntityScope;
  severity: 'info' | 'warning' | 'error' | 'success';
  titleEn: string;
  titlePl: string;
  detailEn: string;
  detailPl: string;
  read: boolean;
  targetModule: ModuleId;
}

export type AiAgentId =
  | 'chief'
  | 'grants'
  | 'partners'
  | 'ads'
  | 'ops'
  | 'telemarketing'
  | 'zoo'
  | 'accounting'
  | 'entity_manager';

export type GrantCategory =
  | 'digitalization'
  | 'agriculture'
  | 'new_tech'
  | 'zero_emission'
  | 'ev_fleet'
  | 'entity_formation';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface GrantOpportunity {
  id: string;
  code: string;
  title: string;
  institution: string;
  category: GrantCategory;
  entityScopes: EntityId[];
  maxAmountPln: number;
  fundingIntensityPct: number;
  deadline: string;
  fitScore: number;
  status: 'discovered' | 'drafting' | 'ready_for_chief' | 'submitted' | 'awarded';
  summaryPl: string;
  summaryEn: string;
  sourceUrl?: string;
  draftText?: string;
  updatedAt: string;
}

export type PartnerTrack = 'supply' | 'execution' | 'financial';

export interface PartnerRecord {
  id: string;
  name: string;
  track: PartnerTrack;
  entityScopes: EntityId[];
  country: string;
  specialty: string;
  fitScore: number;
  contactEmail: string;
  status: 'scouted' | 'vetted' | 'in_negotiation' | 'contracted';
  termsNote: string;
  outreachDraft?: string;
  updatedAt: string;
}

export interface AffiliateCampaign {
  id: string;
  entityId: EntityId;
  name: string;
  channel: string;
  commissionPct: number;
  utmCode: string;
  budgetPln: number;
  estimatedRoas: number;
  status: 'draft' | 'active' | 'paused';
  adCopy: string;
  createdAt: string;
}

export interface ClientLead {
  id: string;
  entityId: EntityId;
  companyName: string;
  segment: string;
  estimatedValuePln: number;
  source: string;
  status: 'new' | 'qualified' | 'proposal_sent' | 'won';
  nextStep: string;
  createdAt: string;
}

export type DispatchChannelType =
  | 'grant_institution'
  | 'sewing_studio'
  | 'zoo_digitization'
  | 'partner_rfp'
  | 'client_offer';

export interface OutboxDispatch {
  id: string;
  type: DispatchChannelType;
  entityId: EntityScope;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  body: string;
  preparedByAgent: AiAgentId;
  status: 'draft' | 'awaiting_approval' | 'dispatched';
  trackingCode: string;
  createdAt: string;
  dispatchedAt: string | null;
}

export interface AiAgentRunLog {
  id: string;
  agentId: AiAgentId;
  entityId: EntityScope;
  prompt: string;
  output: string;
  sources: GroundingSource[];
  grounded: boolean;
  model: string;
  timestamp: string;
}

export interface CrocodileExamLog {
  id: string;
  date: string;
  veterinarian: string;
  institution: string;
  weightKg: number;
  lengthCm: number;
  waterTempC: number;
  healthStatus: 'optimal' | 'monitoring' | 'recovery';
  note: string;
  sourceType: 'zoo_vet' | 'telemetry_sensor' | 'institute_audit';
}

export interface ZooInstitution {
  id: string;
  name: string;
  city: string;
  country: string;
  type: 'zoo' | 'sanctuary' | 'research_institute' | 'microchip_clinic' | 'ngo_foundation';
  contactEmail: string;
  revenueSharePct: number;
  agreementStatus: 'connected' | 'application_pending' | 'draft';
  monitoredReptiles: number;
  totalTransferredPln: number;
  apiFeedUrl: string;
  microchipStandard?: string;
  services?: ('chipping' | 'monitoring' | 'sanctuary' | 'cites')[];
  websiteUrl?: string;
  connectedToDillo?: boolean;
  accreditedBy?: string;
  crocodileSpeciesFocus?: string;
  notes?: string;
}

export type CollectibleRarity = 'classic' | 'rare' | 'guardian_elite' | 'genesis';

export interface CrocodileCard {
  id: string;
  cardSerial: string;
  name: string;
  speciesCommonPl: string;
  speciesCommonEn: string;
  scientificName: string;
  citesId: string;
  microchipId: string;
  zooId: string;
  zooName: string;
  habitat: string;
  sex: 'M' | 'F';
  ageYears: number;
  weightKg: number;
  lengthCm: number;
  waterTempC: number;
  healthStatus: 'optimal' | 'monitoring' | 'recovery';
  cardPricePln: number;
  monthlySupportPln: number;
  zooSharePct: number;
  availableSlots: number;
  adoptedCount: number;
  imageUrl?: string;
  accentHex: string;
  cardVersion: number;
  verificationHash: string;
  lastUpdatedAt: string;
  examHistory: CrocodileExamLog[];
  rarityTier?: CollectibleRarity;
  autoGenerated?: boolean;
  editionLabel?: string;
}

export interface GuardianCertificate {
  id: string;
  certificateNo: string;
  crocodileId: string;
  crocodileName: string;
  scientificName: string;
  zooName: string;
  guardianName: string;
  guardianEmail: string;
  supportMode: 'card_purchase' | 'monthly_patron';
  amountPln: number;
  zooSharePct: number;
  zooTransferPln: number;
  issuedAt: string;
  cardVersionSynced: number;
  verificationHash: string;
  transferStatus: 'queued_for_zoo' | 'transferred';
}

/** Outbound telemarketing task strictly locked until explicit human approval */
export interface TelemarketingTask {
  id: string;
  entityId: EntityId;
  contactName: string;
  companyName: string;
  phoneOrHandle: string;
  channel: 'phone' | 'sms' | 'email';
  objective: string;
  script: string;
  consentVerified: boolean;
  requiresApproval: true;
  status: 'awaiting_approval' | 'approved_ready' | 'executed' | 'rejected';
  approvedBy: string | null;
  approvedAt: string | null;
  executedAt: string | null;
  createdAt: string;
}

/** Custom client/partner acquisition agent orchestrated inside MTC OS */
export interface CustomAcquisitionAgent {
  id: string;
  name: string;
  role: 'clients' | 'partners' | 'grants' | 'telemarketing' | 'zoo_outreach';
  entityId: EntityScope;
  status: 'active' | 'paused';
  requiresApproval: boolean;
  targetSummary: string;
  leadsFound: number;
  partnersContacted: number;
  applicationsSent: number;
  lastRunAt: string;
}

/** Crypto wallet configuration for cross-entity settlements */
export interface CryptoWalletConfig {
  id: string;
  entityId: EntityScope;
  label: string;
  provider: 'MetaMask (EVM)' | 'Phantom (Solana)' | 'Ledger Vault' | 'Safe Multisig' | 'Coinbase Commerce';
  network: 'Ethereum' | 'Polygon' | 'Base' | 'Solana' | 'Bitcoin';
  address: string;
  acceptedAssets: string[];
  autoSettlePlnPct: number;
  balanceUsdEq: number;
  enabled: boolean;
  verified: boolean;
  updatedAt: string;
}

/** Clean brand description, site info, privacy policy & terms synchronized to Webnode */
export interface SiteContentRecord {
  id: string;
  entityId: EntityScope;
  brandName: string;
  taglinePl: string;
  taglineEn: string;
  brandDescriptionPl: string;
  brandDescriptionEn: string;
  contactEmail: string;
  contactPhone: string;
  privacyPolicyPl: string;
  termsOfServicePl: string;
  cookiesNoticePl: string;
  version: string;
  updatedAt: string;
  /** Central MTC OS legal publication metadata (synced read-only to connected apps) */
  publishedAt?: string;
  assignedAppIds?: string[];
  separationClausePl?: string;
  liabilityExclusionPl?: string;
  readOnlyExternalLock?: boolean;
}

/** Live feature toggle per ecosystem app */
export interface FeatureToggleItem {
  id: string;
  appId: string;
  appName: string;
  entityId: EntityScope;
  featureKey: string;
  labelPl: string;
  labelEn: string;
  category: 'commerce' | 'ai' | 'crypto' | 'compliance' | 'media' | 'telemetry';
  enabled: boolean;
}

/** Uploaded or managed brand graphic asset */
export interface MediaAsset {
  id: string;
  title: string;
  entityId: EntityScope;
  appId: string;
  slot: 'logo' | 'hero' | 'card' | 'banner' | 'social';
  url: string;
  altText: string;
  brightness: number;
  contrast: number;
  focalPoint: 'center' | 'top' | 'bottom' | 'left' | 'right';
  uploadedAt: string;
}

/** Webnode external portfolio synchronization bridge */
export interface WebnodeBridge {
  id: string;
  appId: string;
  appName: string;
  entityId: EntityScope;
  siteUrl: string;
  syncBrandCopy: boolean;
  syncFeatures: boolean;
  syncLegal: boolean;
  syncMedia: boolean;
  status: 'synced' | 'needs_sync' | 'paused';
  lastSyncedAt: string;
  lastSyncedChecksum: string;
  webhookEndpoint: string;
}

/** Audit entry for executed declarative MTC OS control scripts */
export interface ControlScriptRun {
  id: string;
  timestamp: string;
  actor: string;
  summary: string;
  changesApplied: number;
  status: 'applied' | 'error';
  scriptSnapshot: string;
}

/** Isolated double-entry / register ledger record per entity */
export type LedgerEntryType =
  | 'revenue'
  | 'cost'
  | 'tax_vat'
  | 'receivable'
  | 'payable'
  | 'intercompany'
  | 'conservation_share';

export interface LedgerEntry {
  id: string;
  entryNumber: string;
  entityId: EntityId;
  /** Optional isolated application sub-ledger book (e.g. app-mk-ai-sport, app-kropelka-sport) */
  appId?: string;
  date: string;
  type: LedgerEntryType;
  accountDebit: string;
  accountCredit: string;
  counterparty: string;
  counterpartyNip?: string;
  documentRef: string;
  description: string;
  netPln: number;
  vatRatePct: number;
  vatPln: number;
  grossPln: number;
  currency: 'PLN' | 'EUR' | 'USD' | 'GBP';
  sourceModule: 'manual' | 'orders' | 'reptiles' | 'syndication' | 'csv_import' | 'intercompany';
  sourceRecordId?: string;
  status: 'draft' | 'approved' | 'reconciled' | 'rejected';
  approvedBy: string | null;
  approvedAt: string | null;
  checksum: string;
  createdAt: string;
}

/** Invoice / settlement register item (draft until explicit human RBAC approval) */
export interface InvoiceRecord {
  id: string;
  invoiceNo: string;
  entityId: EntityId;
  /** Optional isolated application sub-ledger book */
  appId?: string;
  direction: 'sales' | 'purchase' | 'proforma';
  counterparty: string;
  counterpartyNip: string;
  issueDate: string;
  dueDate: string;
  netPln: number;
  vatPln: number;
  grossPln: number;
  paymentMethod: 'bank_transfer' | 'card_psp' | 'crypto_usdc' | 'marketplace_payout';
  ksefStatus: 'not_sent_draft' | 'ready_for_ksef' | 'authorized_local';
  status: 'draft' | 'awaiting_approval' | 'approved_unpaid' | 'paid_recorded' | 'overdue';
  approvedBy: string | null;
  approvedAt: string | null;
  notes?: string;
}

/** Intercompany settlement between isolated MTC Grupa entities (never executes real bank transfer) */
export interface IntercompanySettlement {
  id: string;
  refCode: string;
  fromEntityId: EntityId;
  toEntityId: EntityId;
  period: string;
  category: 'shared_logistics' | 'sewing_production' | 'platform_license' | 'ip_royalty' | 'component_supply';
  amountPln: number;
  vatPct: number;
  description: string;
  status: 'draft' | 'awaiting_dual_approval' | 'authorized_ledger' | 'rejected';
  authorizedBy: string | null;
  authorizedAt: string | null;
  createdAt: string;
}

/** Centralized MTC OS commission, margin, and partner revenue-share configuration */
export interface EntitySettlementRule {
  entityId: EntityId;
  platformCommissionPct: number;
  targetGrossMarginPct: number;
  partnerProducerSharePct: number;
  sewingOrLogisticsSharePct: number;
  conservationOrReservePct: number;
  primaryCryptoAsset: 'USDC' | 'USDT' | 'EURC' | 'BTC' | 'ETH';
  settlementCycleDays: number;
  autoReconcileOrders: boolean;
  updatedAt: string;
}

/** Editable FX currency rates against PLN for live marketplace syndication */
export interface FxRates {
  PLN: number;
  EUR: number;
  USD: number;
  GBP: number;
  updatedAt: string;
}

/** Dedicated AI manager assigned to a specific entity or ecosystem application */
export interface ManagedEntityAgent {
  id: string;
  name: string;
  scopeType: 'entity' | 'app';
  entityId: EntityScope;
  appId?: string;
  specialtyPl: string;
  specialtyEn: string;
  scheduleCronLabel: string;
  integrations: string[];
  activeTasks: string[];
  status: 'active' | 'paused';
  requiresHumanApproval: true;
  tasksCompleted7d: number;
  anomaliesFlagged: number;
  lastAuditAt: string;
  lastSummaryPl: string;
}

/** Specialized international AI agents network */
export type GlobalAgentId =
  | 'mtc_central_ai'
  | 'mtc_partner_ai'
  | 'mtc_finance_ai'
  | 'dillo_eco_partner_ai'
  | 'dillo_adoption_ai'
  | 'dillo_development_ai'
  | 'dillo_eco_org_ai'
  | 'dillo_awards_ai'
  | 'dillo_media_ai'
  | 'mtc_mecenas_ai'
  | 'mtc_sponsors_ai'
  | 'mtc_applications_ai'
  | 'mtc_loi_ai'
  | 'sport_testlab_ai'
  | 'sport_nutrition_ai'
  | 'sport_gear_ai'
  | 'sport_funding_ai'
  | 'sport_org_partner_ai'
  | 'mtc_bizplan_ai'
  | 'mtc_crypto_ai'
  | 'mtc_crypto_tax_ai'
  | 'mtc_capital_strategist_ai'
  | 'mtc_global_reg_ai'
  | 'mtc_daily_close_ai'
  | 'mtc_capital_controller_ai'
  | 'mtc_tech_agent'
  | 'mtc_folder_auditor'
  | 'entity_tender_agent'
  | 'mtc_fix_autonomous_agent'
  | 'mtc_crew_vetting_agent'
  | 'mtc_foundation_legal_agent'
  | 'mtc_contract_analyzer_agent'
  | 'mtc_housing_shield_agent'
  | 'mtc_seasonal_anti_rotation_agent'
  | 'mtc_git_agent'
  | 'mtc_law_supervisor_ai';

export type GlobalRegion =
  | 'Global'
  | 'EU / Europe'
  | 'Poland'
  | 'North America'
  | 'Latin America'
  | 'Asia-Pacific'
  | 'Africa & MENA';

export interface GlobalAgentGoal {
  id: string;
  titlePl: string;
  titleEn: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline: string;
  status: 'on_track' | 'at_risk' | 'completed';
}

export interface GlobalAgentSchedule {
  id: string;
  labelPl: string;
  labelEn: string;
  cadence: 'daily' | 'weekly' | 'biweekly' | 'monthly';
  dayTimeLabel: string;
  region: GlobalRegion;
  nextRunDate: string;
  active: boolean;
  autoNotify: boolean;
}

export interface GlobalAgentProfile {
  id: GlobalAgentId;
  codeName: string;
  group: 'mtc_core' | 'sport_hub' | 'crypto_tax' | 'dillo_eco' | 'mtc_work';
  defaultEntityScope: EntityScope;
  /** Optional linked ecosystem applications (e.g. app-mk-ai-sport, app-kropelka-sport) */
  targetAppIds?: string[];
  titlePl: string;
  titleEn: string;
  mandatePl: string;
  mandateEn: string;
  regions: GlobalRegion[];
  citesRequired: boolean;
  requiresAuthorizationForBinding: true;
  status: 'active' | 'paused';
  goals: GlobalAgentGoal[];
  schedules: GlobalAgentSchedule[];
  lastRunAt: string | null;
}

export type GlobalPartnerCategory =
  | 'brand'
  | 'manufacturer'
  | 'sewing_studio'
  | 'distributor'
  | 'agency'
  | 'tech_partner'
  | 'investor'
  | 'fund_grant'
  | 'leasing'
  | 'zoo'
  | 'reserve'
  | 'sanctuary'
  | 'research_institute'
  | 'ngo_foundation'
  | 'sponsor'
  | 'ambassador'
  | 'award_event'
  | 'media_tv'
  | 'photographer'
  | 'test_environment'
  | 'protein_snacks'
  | 'supplements'
  | 'isotonic_drinks'
  | 'mineral_water'
  | 'sport_equipment'
  | 'sport_apparel'
  | 'sport_accessories'
  | 'sport_federation'
  | 'contractor';

export type GlobalPartnerStage =
  | 'scouted'
  | 'verified'
  | 'contacted'
  | 'negotiation'
  | 'awaiting_approval'
  | 'active'
  | 'paused'
  | 'rejected';

/** Unified cross-entity partner contact database with deduplication metadata */
export interface GlobalPartnerRecord {
  id: string;
  name: string;
  normalizedKey: string;
  category: GlobalPartnerCategory;
  entityScopes: EntityId[];
  /** Optional assigned ecosystem apps (e.g. MK AI SPORT, MTC KROPELKA – Global Sport) */
  appIds?: string[];
  /** Optional Marketplace catalog taxonomy key */
  marketplaceCategoryKey?: string;
  ownerAgentId: GlobalAgentId;
  contributingAgents: GlobalAgentId[];
  country: string;
  city: string;
  region: GlobalRegion;
  website: string;
  websiteDomain: string;
  contactPerson: string;
  contactEmail: string;
  contactPhone?: string;
  accreditation?: string;
  apiIntegrationStatus: 'none' | 'api_mapped' | 'sandbox' | 'connected';
  apiSpecNote?: string;
  stage: GlobalPartnerStage;
  priority: 'high' | 'medium' | 'low';
  citesVerified: boolean;
  imageRightsCleared: boolean;
  fundingOrValueNote?: string;
  nextFollowUpDate: string;
  deadlineDate?: string;
  notes: string;
  mergedFromIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GlobalAgentTask {
  id: string;
  agentId: GlobalAgentId;
  entityId: EntityScope;
  partnerId?: string;
  title: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  dueDate: string;
  status: 'todo' | 'in_progress' | 'awaiting_approval' | 'done';
  requiresAuthorization: boolean;
  authorizedBy: string | null;
  authorizedAt: string | null;
  createdAt: string;
}

export type GlobalDocumentType =
  | 'application'
  | 'partnership_application'
  | 'loi'
  | 'nda'
  | 'preliminary_agreement'
  | 'contract_draft'
  | 'offer'
  | 'presentation'
  | 'report'
  | 'naming_agreement'
  | 'auction_brief'
  | 'media_license';

/** Operator rebuttal / contextual clarification submitted in response to an MTC MECENAS AI audit */
export interface AuditResponseEntry {
  id: string;
  targetItem: string;
  targetKind: 'general' | 'warning' | 'blocker';
  reasonCode:
    | 'ndg_no_nip_krs'
    | 'pre_registration_stage'
    | 'non_regulated_demo'
    | 'deferred_to_final_contract'
    | 'custom';
  responseText: string;
  respondedBy: string;
  respondedAt: string;
  resolvesTarget: boolean;
  mecenasReply?: string;
}

/** Unified pre-approval legal audit record generated by MTC MECENAS AI */
export interface LegalReviewRecord {
  status: 'passed' | 'warnings' | 'blocked';
  mode: 'rule_check' | 'mecenas_ai';
  checkedAt: string;
  checkedBy: string;
  model?: string;
  legalStageUsed?: LegalOperatingStage;
  score: number;
  summary: string;
  passedChecks: string[];
  warnings: string[];
  blockers: string[];
  resolvedWarnings?: string[];
  operatorResponses?: AuditResponseEntry[];
  fullAiAnalysis?: string;
}

/** Mandatory DilloCrocodillo compliance verification before any binding authorization */
export interface DilloComplianceChecklist {
  citesSpeciesVerified: boolean;
  symbolicAdoptionNotOwnership: boolean;
  noUnauthorizedRelease: boolean;
  animalWelfareFacilityRules: boolean;
  imageRightsAndNamingConsent: boolean;
  citesPermitOrAccreditationRef?: string;
}

export interface GlobalAgentDocument {
  id: string;
  refCode: string;
  agentId: GlobalAgentId;
  entityId: EntityScope;
  /** Optional target application (e.g. app-mk-ai-sport, app-kropelka-sport) */
  appId?: string;
  partnerId?: string;
  partnerName?: string;
  docType: GlobalDocumentType;
  title: string;
  content: string;
  estimatedValuePln?: number;
  deadlineDate?: string;
  isBinding: boolean;
  status: 'draft' | 'awaiting_approval' | 'authorized' | 'rejected' | 'archived';
  citesCompliance?: DilloComplianceChecklist;
  /** Pre-approval legal & regulatory compliance review by MTC MECENAS AI */
  legalReview?: LegalReviewRecord;
  authorizedBy: string | null;
  authorizedAt: string | null;
  outboxDispatchId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GlobalAgentSearchLog {
  id: string;
  agentId: GlobalAgentId;
  entityId: EntityScope;
  region: GlobalRegion;
  taskMode: string;
  prompt: string;
  output: string;
  sources: GroundingSource[];
  grounded: boolean;
  model: string;
  timestamp: string;
}

/** Symbolic naming proposal requiring host zoo/sanctuary written consent */
export interface SymbolicNamingProposal {
  id: string;
  crocodileId: string;
  crocodileNameCurrent: string;
  proposedName: string;
  sponsorOrGuardian: string;
  zooName: string;
  contributionPln: number;
  zooSharePct: number;
  facilityConsentStatus: 'awaiting_facility_consent' | 'approved_by_facility' | 'rejected';
  symbolicDisclaimerConfirmed: boolean;
  noReintroductionConfirmed: boolean;
  submittedAt: string;
  decidedAt: string | null;
  notes: string;
}

/** Compliant charity auction lot (symbolic patronage / digital cards / art — ZERO live animal sales) */
export interface CharityAuctionLot {
  id: string;
  lotCode: string;
  title: string;
  beneficiaryZooName: string;
  speciesRef: string;
  lotType: 'symbolic_patronage' | 'genesis_card' | 'wildlife_art_print' | 'naming_right';
  startingBidPln: number;
  currentBidPln: number;
  conservationSharePct: number;
  endDate: string;
  citesVerified: boolean;
  facilityConsentRef: string;
  status: 'draft' | 'awaiting_approval' | 'authorized_scheduled' | 'closed';
  authorizedBy: string | null;
}

export interface GlobalNetworkState {
  agents: GlobalAgentProfile[];
  partners: GlobalPartnerRecord[];
  tasks: GlobalAgentTask[];
  documents: GlobalAgentDocument[];
  searchLogs: GlobalAgentSearchLog[];
  namingProposals: SymbolicNamingProposal[];
  charityAuctions: CharityAuctionLot[];
  dismissedReminderIds: string[];
}

/* ======================== GOOGLE DRIVE & BUSINESS DOCS VAULT ======================== */

export type BusinessDocSourceType =
  | 'google_drive'
  | 'google_doc'
  | 'google_sheet'
  | 'project_url'
  | 'webnode'
  | 'github'
  | 'pdf_spec';

export type BusinessDocCategory =
  | 'business_plan'
  | 'architecture'
  | 'financial_model'
  | 'legal_compliance'
  | 'tokenomics'
  | 'grant_application'
  | 'partner_deck';

export interface BusinessPlanVerification {
  score: number;
  verdict: 'ready' | 'needs_revision' | 'high_risk';
  mode: 'rule_check' | 'bizplan_ai';
  summary: string;
  strengths: string[];
  gaps: string[];
  checkedAt: string;
  checkedBy: string;
  model?: string;
  fullReport?: string;
}

export interface BusinessDocLinkRecord {
  id: string;
  title: string;
  url: string;
  sourceType: BusinessDocSourceType;
  driveFileId?: string;
  entityId: EntityScope;
  appId?: string;
  category: BusinessDocCategory;
  version: string;
  ownerLabel: string;
  notes: string;
  excerpt: string;
  status: 'draft' | 'in_review' | 'verified' | 'archived';
  verification?: BusinessPlanVerification;
  createdAt: string;
  updatedAt: string;
}

export interface GoogleDriveLinkConfig {
  connectedFolderId: string | null;
  connectedFolderName: string;
  connectedFolderUrl: string;
  lastSyncedAt: string | null;
  autoIncludeInDailyClose: boolean;
}

/* ======================== CRYPTO MODEMS, DROPS & GLOBAL TAX ======================== */

export type CryptoModemStatus =
  | 'not_deployed'
  | 'slot_configured'
  | 'testnet'
  | 'mainnet_ready';

export interface CryptoAssetModem {
  id: string;
  ticker: string;
  displayName: string;
  role: 'primary_token' | 'memecoin';
  orderIndex: number;
  status: CryptoModemStatus;
  entityScope: EntityScope;
  appId?: string;
  accentHex: string;
  plannedTotalSupply: number;
  estimatedUnitPricePln: number;
  targetChain: string;
  launchpadPlatform: string;
  /** Public on-chain contract address (filled AFTER deployment — NEVER private key!) */
  publicContractAddress: string;
  /** Public multisig / treasury address (read-only accounting reference) */
  treasuryPublicWallet: string;
  rpcOrWebhookUrl: string;
  /** Server-side environment variable name referencing future API key (e.g. MTC_TOKEN_API_REF) */
  secretEnvRef: string;
  allocation: {
    treasuryPct: number;
    dropsPct: number;
    zooAndNgoPct: number;
    liquidityPct: number;
    vestingPct: number;
  };
  descriptionPl: string;
  descriptionEn: string;
  updatedAt: string;
}

export type DropBeneficiaryType =
  | 'zoo_foundation'
  | 'eco_ngo'
  | 'dillo_guardians'
  | 'sport_testers'
  | 'marketplace_buyers'
  | 'community';

export interface TokenDropCampaign {
  id: string;
  code: string;
  assetId: string;
  assetTicker: string;
  title: string;
  beneficiaryType: DropBeneficiaryType;
  targetEntityId: EntityScope;
  appId?: string;
  recipientCount: number;
  totalTokens: number;
  estimatedValuePln: number;
  scheduledDate: string;
  jurisdictionScope: string;
  mecenasStatus: 'pending' | 'passed' | 'warnings' | 'blocked';
  taxStatus: 'pending' | 'reviewed';
  status: 'draft' | 'awaiting_approval' | 'scheduled_manual' | 'cancelled';
  authorizedBy: string | null;
  authorizedAt: string | null;
  notes: string;
  createdAt: string;
}

export interface JurisdictionRuleRecord {
  id: string;
  code: string;
  countryOrBloc: string;
  regionLabel: string;
  authority: string;
  cryptoRegime: string;
  taxSummaryPl: string;
  taxSummaryEn: string;
  zooDonationRulePl: string;
  zooDonationRuleEn: string;
  accountOptionPl: string;
  accountOptionEn: string;
  accountReadiness: 'recommended' | 'active_monitoring' | 'restricted';
  status: 'compliant' | 'review_due' | 'update_detected';
  lastVerifiedAt: string;
  nextReviewDate: string;
  referenceNote: string;
  specialistVerifiedBy?: string;
}

export interface DailyCloseSnapshot {
  id: string;
  dateKey: string;
  generatedAt: string;
  generatedBy: string;
  checksum: string;
  entityCount: number;
  appBookCount: number;
  balancedAppBooks: number;
  totalRevenueNetPln: number;
  totalCostsNetPln: number;
  totalVatNetPln: number;
  totalSportAssetsPln: number;
  cryptoModemsTotal: number;
  cryptoModemsConfigured: number;
  plannedDropsCount: number;
  plannedDropsValuePln: number;
  jurisdictionsCompliant: number;
  jurisdictionsTotal: number;
  pendingMecenasDocs: number;
  verifiedBizPlans: number;
  totalBizPlans: number;
  aiExecutiveSummary?: string;
  aiModel?: string;
  exportedDriveFileId?: string;
  exportedDriveName?: string;
  exportedDriveUrl?: string;
  markdownReport: string;
}

/* ======================== CAPITAL CONTROLLER AI (18:30) & NDG -> SP. Z O.O. ======================== */

export type LegalOperatingStage =
  | 'unregistered_ndg'
  | 'jdg_ceidg'
  | 'single_member_sp_zoo';

export type ContractDeploymentStage =
  | 'demo_deployment'
  | 'loi_pipeline'
  | 'signed_contract'
  | 'grant_awarded';

export interface RealContractRecord {
  id: string;
  code: string;
  title: string;
  counterparty: string;
  entityId: EntityScope;
  appId?: string;
  stage: ContractDeploymentStage;
  contractValuePln: number;
  monthlyRecurringPln: number;
  invoicedCurrentPeriodPln: number;
  probabilityPct: number;
  signedDate?: string;
  requiresCompanyRegistration: boolean;
  ndgRevenueCounted: boolean;
  notes: string;
  updatedAt: string;
}

export interface ValuationAssumptions {
  demoModuleBasePln: number;
  aiAgentIpValuePln: number;
  connectedAppBasePln: number;
  arrMultipleConservative: number;
  arrMultipleBase: number;
  arrMultipleOptimistic: number;
  monthlyGrowthAssumptionPct: number;
  dailyValuationTime: string;
  autoRunAt1830: boolean;
}

export interface NdgQualitativeTrigger {
  id: string;
  labelPl: string;
  labelEn: string;
  legalBasis: string;
  triggered: boolean;
  note: string;
}

export interface NdgTrackerConfig {
  currentStage: LegalOperatingStage;
  limitMode: 'monthly_75pct_min_wage' | 'quarterly_statutory';
  statutoryLimitPln: number;
  periodLabel: string;
  manualExternalRevenuePln: number;
  thresholdExceededDate: string | null;
  targetTransformationForm: 'jdg_ceidg' | 'single_member_sp_zoo';
  qualitativeTriggers: NdgQualitativeTrigger[];
  lastReviewedAt: string;
}

export type TransformationPhase = 'ndg_monitoring' | 'ceidg_jdg' | 'sp_zoo_single';

export interface TransformationEvent {
  id: string;
  phase: TransformationPhase;
  titlePl: string;
  titleEn: string;
  descriptionPl: string;
  descriptionEn: string;
  legalBasis: string;
  triggerConditionPl: string;
  status: 'pending' | 'triggered' | 'in_progress' | 'completed';
  targetDate?: string;
  completedAt?: string;
  ownerNote: string;
}

export interface CapitalRiskItem {
  id: string;
  domain:
    | 'market'
    | 'liquidity'
    | 'regulatory_ndg'
    | 'crypto_volatility'
    | 'inter_agent_flow'
    | 'contract_concentration';
  titlePl: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  probabilityPct: number;
  mitigationPl: string;
  status: 'open' | 'monitoring' | 'mitigated';
  updatedAt: string;
}

export interface DailyValuationSnapshot {
  id: string;
  dateKey: string;
  scheduledSlot: string;
  generatedAt: string;
  generatedBy: string;
  triggerType: 'manual' | 'scheduled_1830';
  checksum: string;
  legalStage: LegalOperatingStage;
  ndgRevenuePln: number;
  ndgLimitPln: number;
  ndgUtilizationPct: number;
  ndgQualitativeTriggeredCount: number;
  registrationRequiredNow: boolean;
  pnlRevenueNetPln: number;
  pnlCostsNetPln: number;
  pnlNetResultPln: number;
  pnlMarginPct: number;
  receivablesPln: number;
  payablesPln: number;
  activeAgentsCount: number;
  totalAgentsCount: number;
  openTasksCount: number;
  awaitingAuthTasksCount: number;
  pendingMecenasCount: number;
  interAgentFlowScore: number;
  demoDeploymentsCount: number;
  loiPipelineCount: number;
  signedContractsCount: number;
  signedContractsTotalPln: number;
  signedArrPln: number;
  weightedPipelinePln: number;
  valuationReplacementDemoPln: number;
  valuationContractsPln: number;
  valuationConservativePln: number;
  valuationBasePln: number;
  valuationOptimisticPln: number;
  deltaVsPreviousBasePln: number;
  deltaVsPreviousPct: number;
  projection30dPln: number;
  projection90dPln: number;
  projection12mPln: number;
  openHighRisksCount: number;
  completedProjectsSummary: string[];
  aiCommentary?: string;
  aiModel?: string;
  exportedDriveFileId?: string;
  exportedDriveName?: string;
  exportedDriveUrl?: string;
  markdownReport: string;
}

/* ======================== MTC WORK EXPANSION PACK (9 AGENTS) & GEOLOCATION ======================== */

export interface MtcExpansionAgent {
  id: string;
  code: string;
  name: string;
  entityId: 'MTC_HOLDING' | 'ALL_ENTITIES' | 'MTC_WORK_CREW';
  category: 'INFRA_TECH' | 'TENDER_B2B' | 'SERVICE_MARKETPLACE' | 'EURO_WORK_LEGAL';
  jurisdictions: string[];
  feeModel: string;
  complianceFlag: 'NONE' | 'REQUIRES_KRAZ_BEFORE_LIVE' | 'SEPARATE_ENTITY_LEDGER';
  inputs: string[];
  outputs: string[];
  handoffTo: string[];
  active: boolean;
}

export type MtcWorkListingCategory =
  | 'szukam_pracy'
  | 'dam_prace'
  | 'zlecenie_pracy'
  | 'konserwacja_naprawa';

export interface MtcWorkListing {
  id: string;
  category: MtcWorkListingCategory;
  title: string;
  trade: string;
  description: string;
  city: string;
  country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO' | 'AT';
  lat: number;
  lng: number;
  workAnytimeHours: boolean;
  availabilityLabel: string;
  rateLabel: string;
  currency: 'PLN' | 'EUR';
  microFeeLabel: string;
  assignedAgentCode: string;
  complianceFlag: MtcExpansionAgent['complianceFlag'];
  isDemoSample: boolean;
  requiresFullUpdateBeforeLive: boolean;
  sourceNote: string;
  createdAt: string;
  claimStatus?: 'open' | 'claimed';
  claimedBy?: string;
  claimedAt?: string;
  acceptedEscrowPln?: number;
}

/* ======================== UNLIMITED AI COMMAND CHAT & DEMO-VS-LIVE ACTIVATIONS ======================== */

export interface FeatureActivationRecord {
  id: string;
  labelPl: string;
  labelEn: string;
  scope: string;
  mode: 'demo' | 'live_activated';
  requiresKrazBeforeLive?: boolean;
  requiresFullDataUpdate?: boolean;
  activatedAt: string | null;
  activatedBy: string | null;
  note: string;
}

export interface CommandChatDispatchedAction {
  id: string;
  kind: 'agent_edit' | 'activate_feature' | 'structural_audit';
  targetAgentId?: GlobalAgentId;
  featureId?: string;
  summary: string;
  status: 'proposed' | 'executed';
  createdAt: string;
  executedAt?: string;
}

export interface CommandChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  mode: 'chat' | 'structural_analysis' | 'agent_dispatch';
  targetAgentId?: GlobalAgentId | 'auto';
  model?: string;
  grounded?: boolean;
  sources?: GroundingSource[];
  proposedActions?: CommandChatDispatchedAction[];
}

export interface CommandChatThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: CommandChatMessage[];
}

/* ======================== MTCWORK.AI.STUDIO (BALANCE, DONATIONS & ON-DEMAND SYNC) ======================== */

export type DonationMethod = 'blik' | 'sms_premium';
export type DonationTierPln = 5 | 10 | 20;

export interface MtcWorkUserBalanceAccount {
  id: string;
  userName: string;
  role: 'employer' | 'worker' | 'creator';
  city: string;
  availablePln: number;
  pendingPln: number;
  donatedPln: number;
  updatedAt: string;
}

export interface CreatorDonationRecord {
  id: string;
  method: DonationMethod;
  tierPln: DonationTierPln;
  grossPaidPln: number;
  operatorFeePln: number;
  creatorNetPln: number;
  donorLabel: string;
  referenceCode: string;
  smsCommand?: string;
  mode: 'recorded_demo' | 'live_psp';
  createdAt: string;
}

export type JobSourceType = 'foreign_agencies_sync' | 'pup_cbop_sync';
export type JobOfferStatus = 'ACTIVE' | 'UPDATED' | 'EXPIRED';

export interface JobSourceTile {
  tileId: string;
  name: string;
  sourceType: JobSourceType;
  country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
  regionLabel: string;
  centerLat: number;
  centerLon: number;
  coverageRadiusKm: number;
  endpointUrl: string;
  connectorMode: string;
  ttlSeconds: number;
  lastSyncedAt: string | null;
  cacheFresh: boolean;
  cachedCount: number;
  active: boolean;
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

export type SocialChannelPlatform =
  | 'facebook_profile'
  | 'facebook_master_group'
  | 'facebook_group'
  | 'instagram';

export type SocialChannelOrigin =
  | 'system_hub'
  | 'foreign_agencies_tab'
  | 'pup_office_tab'
  | 'user_submitted';

export type SocialTargetAppTab = 'foreign_agencies' | 'pup_offices' | 'user_postings' | 'all';

export interface MtcWorkSocialChannel {
  id: string;
  platform: SocialChannelPlatform;
  origin: SocialChannelOrigin;
  name: string;
  handleOrSlug: string;
  url: string;
  countryScope: 'PL' | 'NL' | 'DE' | 'BE' | 'NO' | 'EU' | 'GLOBAL';
  targetAppTab: SocialTargetAppTab;
  bidirectionalSync: boolean;
  autoPublishDaily: boolean;
  dailyTimeSlot: string;
  dailyQuota: number;
  status: 'awaiting_link' | 'linked_ready' | 'auto_active' | 'paused';
  lastPublishedAt: string | null;
  notes: string;
  updatedAt: string;
}

export type SocialQueueStatus =
  | 'queued'
  | 'dispatched_webhook'
  | 'ready_manual_copy'
  | 'published'
  | 'skipped';

export interface MtcWorkSocialQueueItem {
  id: string;
  direction: 'outbound_publish' | 'inbound_import';
  sourcePostingId: string;
  targetChannelId: string;
  targetPlatform: SocialChannelPlatform;
  targetTab: SocialTargetAppTab;
  headline: string;
  captionText: string;
  targetUrl: string;
  scheduledDateKey: string;
  scheduledTime: string;
  status: SocialQueueStatus;
  deliveryNote: string;
  createdAt: string;
  updatedAt: string;
}

export type GitAgentActionKind =
  | 'init_repo'
  | 'stage_all'
  | 'stage_files'
  | 'unstage_all'
  | 'commit'
  | 'create_branch'
  | 'switch_branch'
  | 'set_remote'
  | 'diff_stat'
  | 'scan_secrets'
  | 'configure_github_hosting'
  | 'connect_mtcjodgn_repo'
  | 'deploy_hosting_all_apps';

export interface GitHubReadinessAudit {
  defaultOwner: string;
  defaultRepo: string;
  hasPagesWorkflow: boolean;
  pagesDynamicBase: boolean;
  pagesHasSpaFallback: boolean;
  pagesPassesApiBase: boolean;
  hasApiBaseHelper: boolean;
  hasDockerfile: boolean;
  hasDockerignore: boolean;
  hasDeploymentGuide: boolean;
  hasEnvExample: boolean;
  totalAppFolders: number;
  appsWithHostingBundle: number;
  score: number;
}

export interface GitHubRepoSummary {
  name: string;
  fullName: string;
  htmlUrl: string;
  pagesUrl: string;
  defaultBranch: string;
  hasPages: boolean;
  isPrivate: boolean;
  updatedAt: string;
  description: string | null;
}

export interface GitFileEntry {
  path: string;
  statusCode: string;
  area: 'staged' | 'unstaged' | 'untracked';
}

export interface GitCommitEntry {
  hash: string;
  shortHash: string;
  subject: string;
  author: string;
  date: string;
}

export interface GitRemoteEntry {
  name: string;
  url: string;
  kind: 'fetch' | 'push';
}

export interface GitIgnoreAudit {
  exists: boolean;
  protectsEnv: boolean;
  protectsNodeModules: boolean;
  protectsDist: boolean;
  exposedSensitiveFiles: string[];
}

export interface GitWorkspaceStatus {
  initialized: boolean;
  workspaceDir: string;
  branch: string | null;
  branches: string[];
  staged: GitFileEntry[];
  unstaged: GitFileEntry[];
  untracked: GitFileEntry[];
  totalChangedCount: number;
  commits: GitCommitEntry[];
  remotes: GitRemoteEntry[];
  diffStatSummary: string;
  gitignoreAudit: GitIgnoreAudit;
  githubReadiness: GitHubReadinessAudit;
  workspaceFileCount: number;
  topDirectories: string[];
  checkedAt: string;
}

export interface GitProposedAction {
  id: string;
  action: GitAgentActionKind;
  param: string;
  label: string;
  status: 'suggested' | 'executed' | 'failed';
  resultNote?: string;
}

export interface GitChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: string;
  actions?: GitProposedAction[];
  createdAt: string;
}

/* ======================== LAW SUPERVISOR, CONSTITUTIONS, GLOBAL CODES & APP REPO FOLDERS ======================== */

export type LawAlertSeverity = 'critical' | 'high' | 'medium' | 'info';
export type LawAlertStatus = 'active_alert' | 'reviewing' | 'applied_to_repos' | 'archived';
export type LawInstrumentType =
  | 'ustawa'
  | 'rozporzadzenie_ue'
  | 'uchwala'
  | 'kodeks_globalny'
  | 'konstytucja'
  | 'wytyczne_urzedu';

export interface LegalWatchAlert {
  id: string;
  code: string;
  instrumentType: LawInstrumentType;
  jurisdiction: string;
  titlePl: string;
  titleEn: string;
  legalBasis: string;
  constitutionalAndCodeRef: string;
  summaryPl: string;
  requiredRegulaminChangePl: string;
  affectedAppIds: string[];
  severity: LawAlertSeverity;
  status: LawAlertStatus;
  effectiveDate: string;
  detectedAt: string;
  appliedAt?: string;
}

export interface ConstitutionalCheckItem {
  id: string;
  framework: 'konstytucja_rp' | 'karta_ue_traktaty' | 'kodeksy_globalne' | 'ustawy_szczegolowe';
  articleRef: string;
  labelPl: string;
  passed: boolean;
  notePl: string;
}

export interface AppRepoFolderRecord {
  appId: string;
  appName: string;
  slug: string;
  entityId: EntityScope;
  folderPath: string;
  files: string[];
  regulaminVersion: string;
  complianceScore: number;
  constitutionalChecks: ConstitutionalCheckItem[];
  regulaminMarkdown: string;
  checksumSha256: string;
  autoSyncEnabled: boolean;
  lastSyncedAt: string;
  gitTrackedState: 'uninitialized' | 'untracked' | 'modified' | 'clean_committed';
}

export interface ControlAgentState {
  agentId: 'mtc_law_supervisor_ai';
  active: boolean;
  autoUpdateFoldersInRepo: boolean;
  autoDeployRegulamin: boolean;
  autoScanIntervalMinutes: number;
  activatedAt: string;
  activatedBy: string;
  lastScanAt: string | null;
  lastRepoSyncAt: string | null;
  totalFoldersSynced: number;
  totalRegulaminyDeployed: number;
  constitutionalFrameworks: string[];
  lastSyncSummary: string;
}

/* ======================== CENTRALIZED INVENTORY & SUBSIDIARY MARGIN ENGINE ======================== */

export interface SubsidiaryMarginProfile {
  entityId: EntityId;
  label: string;
  baseTargetMarginPct: number;
  defaultVatPct: number;
  complianceOverheadPln: number;
  channelMarginDelta: Record<ChannelId, number>;
  strategyNoteEn: string;
  strategyNotePl: string;
}

export interface SubsidiaryMarginChannelBreakdown {
  channelId: ChannelId;
  activeCount: number;
  avgTargetMarginPct: number;
  avgEffectiveMarginPct: number;
  avgNetProfitPln: number;
}

export interface SubsidiaryMarginSummary {
  entityId: EntityId;
  entityName: string;
  shortCode: string;
  profile: SubsidiaryMarginProfile;
  skuCount: number;
  oosSkuCount: number;
  totalSellableUnits: number;
  inventoryCostValuePln: number;
  projectedNetProfitPln: number;
  weightedAvgMarginPct: number;
  byChannel: Record<ChannelId, SubsidiaryMarginChannelBreakdown>;
}

/* ======================== DILLOCROCODILLO: GENERATOR DILLOMEM & MEMCOLLECTIONWEAR ======================== */

export type DilloMemCategory = 'milosc' | 'cyberpunk' | 'techno' | 'losowy';

export type DilloMemTierId =
  | 'start'
  | 'croco_plus'
  | 'croco_pro'
  | 'croco_unlimited'
  | 'topup_5'
  | 'admin';

export type WearGarmentType = 'tshirt' | 'hoodie' | 'cap' | 'accessory';

export interface DilloMemRecord {
  id: string;
  title: string;
  topCaption: string;
  bottomCaption: string;
  description: string;
  category: DilloMemCategory;
  motifVariant: number;
  accentHex: string;
  authorAlias: string;
  createdAt: string;
  publishedAt: string | null;
  publishedDestinations: ('profile' | 'facebook' | 'instagram' | 'tiktok')[];
  coOwnershipAccepted: boolean;
  licenseHash: string;
  copyrightNotice: string;
  candidateForWear: boolean;
  wearCollectionStatus: 'none' | 'candidate' | 'approved' | 'published_marketplace';
  garmentType?: WearGarmentType;
  royaltyPct?: number;
  creatorBadge?: string;
  linkedMarketplaceProductId?: string;
}

export interface DilloMemQuotaState {
  tierId: DilloMemTierId;
  billingCycle: 'free' | '24h' | '30d' | 'system';
  extraOneTimeCredits: number;
  publishedTodayCount: number;
  lastResetDateKey: string;
  screenShieldAccepted: boolean;
}











