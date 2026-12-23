/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertTriangle,
  AppWindow,
  ArrowLeft,
  Bell,
  BookOpen,
  Boxes,
  Brain,
  Building2,
  Cloud,
  Coins,
  Database,
  FolderOpen,
  GitBranch,
  Globe,
  HardHat,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Network,
  Receipt,
  RefreshCw,
  RotateCcw,
  Scale,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrendingUp,
  Undo2,
  Workflow,
  X,
} from 'lucide-react';
import { AccountingHubView, type AccountingTab } from './components/AccountingHubView';
import { AiBrainView } from './components/AiBrainView';
import { AiCommandChatView } from './components/AiCommandChatView';
import { AppAiEditorModal } from './components/AppAiEditorModal';
import {
  CapitalControllerView,
  type CapitalControlTab,
} from './components/CapitalControllerView';
import {
  CryptoTreasuryView,
  resolveModemLedgerEntityId,
  type CryptoTreasuryTab,
} from './components/CryptoTreasuryView';
import { DriveVaultView, type DriveVaultTab } from './components/DriveVaultView';
import { EntityHubView } from './components/EntityHubView';
import { GitAgentView } from './components/GitAgentView';
import { DeveloperAgentView } from './components/DeveloperAgentView';
import { LawSupervisorView } from './components/LawSupervisorView';
import { LoginScreen } from './components/LoginScreen';
import {
  GlobalAgentsNetworkView,
  type GlobalNetworkMainTab,
} from './components/GlobalAgentsNetworkView';
import { MyAppsView } from './components/MyAppsView';
import { MtcWorkView } from './components/MtcWorkView';
import { OperationsView } from './components/OperationsView';
import { OverviewView } from './components/OverviewView';
import { RbacView, type RbacSubTab } from './components/RbacView';
import { ReptileConservationView, type ReptileTab } from './components/ReptileConservationView';
import { SyndicationView, type SyndicationSubTab } from './components/SyndicationView';
import {
  SystemStudioView,
  type ParsedControlScript,
  type StudioSubTab,
} from './components/SystemStudioView';
import {
  INITIAL_CAPITAL_RISKS,
  INITIAL_NDG_CONFIG,
  INITIAL_REAL_CONTRACTS,
  INITIAL_TRANSFORMATION_EVENTS,
  INITIAL_VALUATION_ASSUMPTIONS,
} from './data/capitalControlData';
import {
  INITIAL_BUSINESS_DOCS,
  INITIAL_CRYPTO_MODEMS,
  INITIAL_DRIVE_CONFIG,
  INITIAL_DROP_CAMPAIGNS,
  INITIAL_JURISDICTION_RULES,
} from './data/cryptoDriveData';
import { INITIAL_GLOBAL_NETWORK_STATE } from './data/globalAgentNetworkData';
import {
  calculateDonationBreakdown,
  INITIAL_FEATURE_ACTIVATIONS,
  INITIAL_MTCWORK_ACCOUNTS,
  INITIAL_MTCWORK_DONATIONS,
  INITIAL_MTC_WORK_LISTINGS,
  INITIAL_SOCIAL_CHANNELS,
  MTC_EXPANSION_AGENTS,
  SMS_PREMIUM_ENABLED,
} from './data/mtcWorkData';
import {
  INITIAL_CONTROL_AGENT_STATE,
  INITIAL_LEGAL_ALERTS,
} from './data/lawSupervisorData';
import { syncAppRepoFolders } from './lib/aiClient';
import { apiUrl } from './lib/apiBase';
import {
  INITIAL_FX_RATES,
  INITIAL_INTERCOMPANY,
  INITIAL_INVOICES,
  INITIAL_LEDGER_ENTRIES,
  INITIAL_MANAGED_AGENTS,
  INITIAL_SETTLEMENT_RULES,
} from './data/accountingData';
import {
  INITIAL_ACQUISITION_AGENTS,
  INITIAL_CRYPTO_WALLETS,
  INITIAL_FEATURE_TOGGLES,
  INITIAL_MEDIA_ASSETS,
  INITIAL_SITE_CONTENTS,
  INITIAL_TELEMARKETING_QUEUE,
  INITIAL_WEBNODE_BRIDGES,
} from './data/studioControlData';
import {
  INITIAL_AFFILIATE_CAMPAIGNS,
  INITIAL_CERTIFICATES,
  INITIAL_CLIENT_LEADS,
  INITIAL_CROCODILES,
  INITIAL_GRANTS,
  INITIAL_OUTBOX,
  INITIAL_PARTNERS,
  INITIAL_ZOOS,
} from './data/ecosystemExpansionData';
import {
  ENTITIES,
  INITIAL_ACCESS_CODES,
  INITIAL_APPS,
  INITIAL_AUDIT_LOG,
  INITIAL_CONNECTORS,
  INITIAL_FLEET,
  INITIAL_NOTIFICATIONS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_SETTLEMENTS,
  INITIAL_SEWING_BATCHES,
  INITIAL_SOCIAL_POSTS,
  INITIAL_STOCK_EVENTS,
} from './data/seedData';
import { maskAccessCode, sha256Hex, syncChecksumHex } from './lib/crypto';
import {
  detectInitialLocale,
  formatShortTime,
  LOCALE_STORAGE_KEY,
  MODULE_LABELS,
  SUPPORTED_LOCALES,
  tx,
} from './lib/i18n';
import { isDilloChecklistComplete, mergePartnerRecords } from './lib/partnerDedupe';
import {
  canAccessEntity,
  computeEffectiveCodeStatus,
  createMasterAdminSession,
  createSessionFromCode,
  emptyPermissions,
  hasModulePermission,
} from './lib/rbacEngine';
import {
  ALL_CHANNELS,
  applyCentralInventoryTransition,
  computeStockAllocations,
  DEFAULT_PRICING_RULES,
  evaluateEligibility,
  getSellableStock,
  INITIAL_FIELD_MAPPINGS,
} from './lib/syndicationEngine';
import {
  auth,
  clearDriveAccessToken,
  FIREBASE_PROJECT_ID,
  getDriveAccessToken,
  basicGoogleProvider,
  googleProvider,
  setDriveAccessToken,
} from './lib/firebase';
import {
  appendAuditLogToCloud,
  ensureUserProfile,
  loadCloudWorkspace,
  loadMtcWorkCloudData,
  revokeAccessCodeInCloud,
  rotateAccessCodeInCloud,
  saveAccessCodeToCloud,
  saveMtcWorkAccountToCloud,
  saveMtcWorkDonationToCloud,
  saveMtcWorkListingAsPostingToCloud,
  saveMtcWorkPostingToCloud,
  saveMtcWorkSocialChannelToCloud,
  saveMtcWorkSocialQueueToCloud,
  saveProductToCloud,
  saveRegisteredAppToCloud,
  seedInitialCloudData,
  updateAccessCodeUsageInCloud,
  updateProductStockAtomicInCloud,
  updateRegisteredAppSyncInCloud,
  type CloudWorkspaceSnapshot,
  type MtcWorkCloudSnapshot,
} from './lib/firestoreStore';
import type {
  AccessCodeRecord,
  ActiveSession,
  AffiliateCampaign,
  AiAgentId,
  AiAgentRunLog,
  AuditLogEvent,
  BusinessDocLinkRecord,
  CanonicalProduct,
  CapitalRiskItem,
  ChannelId,
  ClientLead,
  CommandChatThread,
  ControlScriptRun,
  CreatorDonationRecord,
  CrocodileCard,
  CryptoAssetModem,
  CryptoWalletConfig,
  CustomAcquisitionAgent,
  DailyCloseSnapshot,
  DailyValuationSnapshot,
  DilloMemQuotaState,
  DilloMemRecord,
  DilloMemTierId,
  DonationMethod,
  DonationTierPln,
  EntityDefinition,
  EntityId,
  EntityScope,
  EntitySettlementRule,
  FeatureActivationRecord,
  FeatureToggleItem,
  FieldMappingRule,
  FleetUnit,
  FxRates,
  GitChatMessage,
  GlobalAgentId,
  GlobalNetworkState,
  GoogleDriveLinkConfig,
  GrantOpportunity,
  GuardianCertificate,
  HttpMethod,
  IntercompanySettlement,
  InvoiceRecord,
  JurisdictionRuleRecord,
  ControlAgentState,
  LedgerEntry,
  LegalWatchAlert,
  Locale,
  ManagedEntityAgent,
  MarginPricingRule,
  MediaAsset,
  ModuleId,
  MtcExpansionAgent,
  MtcWorkListing,
  MtcWorkListingCategory,
  MtcWorkSocialChannel,
  MtcWorkSocialQueueItem,
  MtcWorkUserBalanceAccount,
  NdgTrackerConfig,
  NormalizedJobOffer,
  NotificationItem,
  OrderRecord,
  OutboxDispatch,
  PartnerRecord,
  PermissionLevel,
  PublicationStatus,
  RealContractRecord,
  RegisteredApp,
  SewingBatch,
  SiteContentRecord,
  SocialPost,
  StockStrategy,
  StockSyncEvent,
  SyndicationConnector,
  TelemarketingTask,
  TokenDropCampaign,
  TransformationEvent,
  ValuationAssumptions,
  WebnodeBridge,
  ZooInstitution,
} from './types/mtc';

const STORAGE_KEY = 'mtc_control_os_state_v1';
const BASELINE_KEY = 'mtc_control_os_baseline_v1';
const BASELINE_V2_KEY = 'mtc_control_os_baseline_v2_pre_global_network';
const BASELINE_V3_KEY = 'mtc_control_os_baseline_v3_pre_sport_mecenas';
const BASELINE_V4_KEY = 'mtc_control_os_baseline_v4_pre_drive_crypto_capital';
const BASELINE_V5_KEY = 'mtc_control_os_baseline_v5_pre_chat_mtcwork';
const BASELINE_V6_KEY = 'mtc_control_os_baseline_v6_pre_mtcwork_aistudio';
const BASELINE_V7_KEY = 'mtc_control_os_baseline_v7_pre_zoo_directory';
const BASELINE_V8_KEY = 'mtc_control_os_baseline_v8_pre_law_supervisor';

const INITIAL_DILLO_MEMES: DilloMemRecord[] = [
  {
    id: 'dmem-seed-1',
    title: 'DilloBot v2077 — Strażnik CITES',
    topCaption: 'WSZCZEP ISO 11784 AKTYWNY',
    bottomCaption: 'SYNCHRONIZACJA HASH SHA-256 W ZOO',
    description: 'Zwycięski projekt społeczności z kategorii Cyberpunk kandydujący do limitowanej serii koszulek MemCollectionWear.',
    category: 'cyberpunk',
    motifVariant: 1,
    accentHex: '#22d3ee',
    authorAlias: 'AnonCroco#7412',
    createdAt: '2026-12-16T14:20:00Z',
    publishedAt: '2026-12-16T14:25:00Z',
    publishedDestinations: ['profile', 'facebook'],
    coOwnershipAccepted: true,
    licenseHash: 'a91f408c112b390d',
    copyrightNotice: 'Współwłasność praw autorskich: DilloCrocodillo / MTC OS + Twórca.',
    candidateForWear: true,
    wearCollectionStatus: 'candidate',
    royaltyPct: 8,
    creatorBadge: 'Twórca MemCollectionWear 2026',
  },
  {
    id: 'dmem-seed-2',
    title: '140 BPM W Strefie Tropikalnej',
    topCaption: '140 BPM W STREFIE TROPIKALNEJ',
    bottomCaption: 'DROP KOLEKCJI MEMCOLLECTIONWEAR',
    description: 'Krokodyl DJ na konsolecie — mem społeczności z kategorii Techno.',
    category: 'techno',
    motifVariant: 2,
    accentHex: '#34d399',
    authorAlias: 'CrocoRave#19',
    createdAt: '2026-12-16T16:10:00Z',
    publishedAt: '2026-12-16T16:12:00Z',
    publishedDestinations: ['profile', 'instagram'],
    coOwnershipAccepted: true,
    licenseHash: 'f0427b19c48a102e',
    copyrightNotice: 'Współwłasność praw autorskich: DilloCrocodillo / MTC OS + Twórca.',
    candidateForWear: false,
    wearCollectionStatus: 'none',
  },
];

function buildInitialDilloQuota(): DilloMemQuotaState {
  return {
    tierId: 'start',
    billingCycle: 'free',
    extraOneTimeCredits: 0,
    publishedTodayCount: 0,
    lastResetDateKey: new Date().toISOString().slice(0, 10),
    screenShieldAccepted: true,
  };
}

function mergeById<T extends { id: string }>(saved: T[] | undefined, seed: T[]): T[] {
  if (!saved) return seed;
  const ids = new Set(saved.map((item) => item.id));
  const missing = seed.filter((item) => !ids.has(item.id));
  return missing.length > 0 ? [...saved, ...missing] : saved;
}

function hydrateZoos(saved: ZooInstitution[] | undefined, seed: ZooInstitution[]): ZooInstitution[] {
  if (!saved) return seed;
  const seedMap = new Map(seed.map((s) => [s.id, s]));
  const updatedSaved = saved.map((item) => {
    const s = seedMap.get(item.id);
    if (!s) return item;
    return {
      ...s,
      ...item,
      connectedToDillo:
        typeof item.connectedToDillo === 'boolean' ? item.connectedToDillo : s.connectedToDillo,
      accreditedBy: item.accreditedBy ?? s.accreditedBy,
      crocodileSpeciesFocus: item.crocodileSpeciesFocus ?? s.crocodileSpeciesFocus,
      notes: item.notes ?? s.notes,
      microchipStandard: item.microchipStandard ?? s.microchipStandard,
      services: item.services ?? s.services,
      websiteUrl: item.websiteUrl ?? s.websiteUrl,
    };
  });
  const savedIds = new Set(updatedSaved.map((z) => z.id));
  const missing = seed.filter((s) => !savedIds.has(s.id));
  return [...updatedSaved, ...missing];
}

function mergeWorkListingsFresh(
  saved: MtcWorkListing[] | undefined,
  seed: MtcWorkListing[],
  promoteNewSeed: boolean,
): MtcWorkListing[] {
  if (!saved) return seed;
  const savedIds = new Set(saved.map((w) => w.id));
  const missing = seed.filter((w) => !savedIds.has(w.id));
  if (!promoteNewSeed) {
    return missing.length > 0 ? [...missing, ...saved] : saved;
  }
  const seedMap = new Map(seed.map((s) => [s.id, s]));
  const updatedSaved = saved.map((w) => (seedMap.has(w.id) ? { ...seedMap.get(w.id)!, ...w } : w));
  return missing.length > 0 ? [...missing, ...updatedSaved] : updatedSaved;
}

interface PersistedState {
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  codes: AccessCodeRecord[];
  products: CanonicalProduct[];
  mappings: FieldMappingRule[];
  connectors: SyndicationConnector[];
  stockEvents: StockSyncEvent[];
  orders: OrderRecord[];
  socialPosts: SocialPost[];
  fleet: FleetUnit[];
  sewingBatches: SewingBatch[];
  auditLog: AuditLogEvent[];
  notifications: NotificationItem[];
  grants: GrantOpportunity[];
  partners: PartnerRecord[];
  campaigns: AffiliateCampaign[];
  leads: ClientLead[];
  outbox: OutboxDispatch[];
  aiRuns: AiAgentRunLog[];
  zoos: ZooInstitution[];
  crocodiles: CrocodileCard[];
  certificates: GuardianCertificate[];
  telemarketingQueue: TelemarketingTask[];
  acquisitionAgents: CustomAcquisitionAgent[];
  managedAgents: ManagedEntityAgent[];
  cryptoWallets: CryptoWalletConfig[];
  siteContents: SiteContentRecord[];
  featureToggles: FeatureToggleItem[];
  mediaAssets: MediaAsset[];
  webnodeBridges: WebnodeBridge[];
  scriptRuns: ControlScriptRun[];
  ledgerEntries: LedgerEntry[];
  invoices: InvoiceRecord[];
  intercompany: IntercompanySettlement[];
  settlementRules: EntitySettlementRule[];
  fxRates: FxRates;
  globalNetwork: GlobalNetworkState;
  driveConfig: GoogleDriveLinkConfig;
  businessDocs: BusinessDocLinkRecord[];
  cryptoModems: CryptoAssetModem[];
  dropCampaigns: TokenDropCampaign[];
  jurisdictions: JurisdictionRuleRecord[];
  dailyCloses: DailyCloseSnapshot[];
  realContracts: RealContractRecord[];
  valuationAssumptions: ValuationAssumptions;
  ndgConfig: NdgTrackerConfig;
  transformationEvents: TransformationEvent[];
  capitalRisks: CapitalRiskItem[];
  valuationSnapshots: DailyValuationSnapshot[];
  commandChatThreads: CommandChatThread[];
  featureActivations: FeatureActivationRecord[];
  expansionAgents: MtcExpansionAgent[];
  workListings: MtcWorkListing[];
  mtcWorkAccounts: MtcWorkUserBalanceAccount[];
  mtcWorkDonations: CreatorDonationRecord[];
  mtcWorkSocialChannels: MtcWorkSocialChannel[];
  mtcWorkSocialQueue: MtcWorkSocialQueueItem[];
  gitChatMessages: GitChatMessage[];
  controlAgent: ControlAgentState;
  legalAlerts: LegalWatchAlert[];
  dilloMemes: DilloMemRecord[];
  dilloQuota: DilloMemQuotaState;
}

function buildFreshState(): PersistedState {
  return {
    entities: ENTITIES,
    apps: INITIAL_APPS,
    codes: INITIAL_ACCESS_CODES,
    products: INITIAL_PRODUCTS,
    mappings: INITIAL_FIELD_MAPPINGS,
    connectors: INITIAL_CONNECTORS,
    stockEvents: INITIAL_STOCK_EVENTS,
    orders: INITIAL_ORDERS,
    socialPosts: INITIAL_SOCIAL_POSTS,
    fleet: INITIAL_FLEET,
    sewingBatches: INITIAL_SEWING_BATCHES,
    auditLog: INITIAL_AUDIT_LOG,
    notifications: INITIAL_NOTIFICATIONS,
    grants: INITIAL_GRANTS,
    partners: INITIAL_PARTNERS,
    campaigns: INITIAL_AFFILIATE_CAMPAIGNS,
    leads: INITIAL_CLIENT_LEADS,
    outbox: INITIAL_OUTBOX,
    aiRuns: [],
    zoos: INITIAL_ZOOS,
    crocodiles: INITIAL_CROCODILES,
    certificates: INITIAL_CERTIFICATES,
    telemarketingQueue: INITIAL_TELEMARKETING_QUEUE,
    acquisitionAgents: INITIAL_ACQUISITION_AGENTS,
    managedAgents: INITIAL_MANAGED_AGENTS,
    cryptoWallets: INITIAL_CRYPTO_WALLETS,
    siteContents: INITIAL_SITE_CONTENTS,
    featureToggles: INITIAL_FEATURE_TOGGLES,
    mediaAssets: INITIAL_MEDIA_ASSETS,
    webnodeBridges: INITIAL_WEBNODE_BRIDGES,
    scriptRuns: [],
    ledgerEntries: INITIAL_LEDGER_ENTRIES,
    invoices: INITIAL_INVOICES,
    intercompany: INITIAL_INTERCOMPANY,
    settlementRules: INITIAL_SETTLEMENT_RULES,
    fxRates: INITIAL_FX_RATES,
    globalNetwork: INITIAL_GLOBAL_NETWORK_STATE,
    driveConfig: INITIAL_DRIVE_CONFIG,
    businessDocs: INITIAL_BUSINESS_DOCS,
    cryptoModems: INITIAL_CRYPTO_MODEMS,
    dropCampaigns: INITIAL_DROP_CAMPAIGNS,
    jurisdictions: INITIAL_JURISDICTION_RULES,
    dailyCloses: [],
    realContracts: INITIAL_REAL_CONTRACTS,
    valuationAssumptions: INITIAL_VALUATION_ASSUMPTIONS,
    ndgConfig: INITIAL_NDG_CONFIG,
    transformationEvents: INITIAL_TRANSFORMATION_EVENTS,
    capitalRisks: INITIAL_CAPITAL_RISKS,
    valuationSnapshots: [],
    commandChatThreads: [],
    featureActivations: INITIAL_FEATURE_ACTIVATIONS,
    expansionAgents: MTC_EXPANSION_AGENTS,
    workListings: INITIAL_MTC_WORK_LISTINGS,
    mtcWorkAccounts: INITIAL_MTCWORK_ACCOUNTS,
    mtcWorkDonations: INITIAL_MTCWORK_DONATIONS,
    mtcWorkSocialChannels: INITIAL_SOCIAL_CHANNELS,
    mtcWorkSocialQueue: [],
    gitChatMessages: [],
    controlAgent: INITIAL_CONTROL_AGENT_STATE,
    legalAlerts: INITIAL_LEGAL_ALERTS,
    dilloMemes: INITIAL_DILLO_MEMES,
    dilloQuota: buildInitialDilloQuota(),
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      // Preserve one-time baseline backups before migrating expanded slices
      if (!localStorage.getItem(BASELINE_KEY)) {
        try {
          localStorage.setItem(BASELINE_KEY, raw);
        } catch {
          // ignore quota error on backup
        }
      }
      if (!localStorage.getItem(BASELINE_V2_KEY)) {
        try {
          localStorage.setItem(BASELINE_V2_KEY, raw);
        } catch {
          // ignore quota error on backup
        }
      }
      if (!localStorage.getItem(BASELINE_V3_KEY)) {
        try {
          localStorage.setItem(BASELINE_V3_KEY, raw);
        } catch {
          // ignore quota error on backup
        }
      }
      if (!localStorage.getItem(BASELINE_V4_KEY)) {
        try {
          localStorage.setItem(BASELINE_V4_KEY, raw);
        } catch {
          // ignore quota error on backup
        }
      }
      if (!localStorage.getItem(BASELINE_V5_KEY)) {
        try {
          localStorage.setItem(BASELINE_V5_KEY, raw);
        } catch {
          // ignore quota error on backup
        }
      }
      if (!localStorage.getItem(BASELINE_V6_KEY)) {
        try {
          localStorage.setItem(BASELINE_V6_KEY, raw);
        } catch {
          // ignore quota error on backup
        }
      }
      const isV7MigrationNeeded = !localStorage.getItem(BASELINE_V7_KEY);
      if (isV7MigrationNeeded) {
        try {
          localStorage.setItem(BASELINE_V7_KEY, raw);
        } catch {
          // ignore quota error on backup
        }
      }
      const isV8MigrationNeeded = !localStorage.getItem(BASELINE_V8_KEY);
      if (isV8MigrationNeeded) {
        try {
          localStorage.setItem(BASELINE_V8_KEY, raw);
        } catch {
          // ignore quota error on backup
        }
      }
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (parsed.products && parsed.codes && parsed.apps && parsed.auditLog) {
        const mergedEntities = ENTITIES.map((seedEnt) => {
          const saved = parsed.entities?.find((e) => e.id === seedEnt.id);
          return saved ? { ...seedEnt, ...saved } : seedEnt;
        });

        const seedAppsById = new Map(INITIAL_APPS.map((a) => [a.id, a]));
        // Remove duplicated legacy app-mtc-work and hydrate mtcwork.ai.studio cleanly
        const hydratedSavedApps = parsed.apps
          .filter((a) => a.id !== 'app-mtc-work')
          .map((a) => {
            const seed = seedAppsById.get(a.id);
            return seed
              ? {
                  ...seed,
                  ...a,
                  version: a.version ?? seed.version,
                  latestVersion: a.latestVersion ?? seed.latestVersion,
                  updateStatus: a.updateStatus ?? seed.updateStatus,
                  webnodeUrl: a.webnodeUrl ?? seed.webnodeUrl,
                  linkedModules: Array.from(
                    new Set([...(a.linkedModules ?? []), ...(seed.linkedModules ?? [])]),
                  ),
                  previewPath:
                    a.id === 'app-mk-ai-sport' || a.id === 'app-kropelka-sport'
                      ? seed.previewPath
                      : (a.previewPath ?? seed.previewPath),
                }
              : {
                  ...a,
                  version: a.version ?? '1.0.0',
                  latestVersion: a.latestVersion ?? a.version ?? '1.0.0',
                  updateStatus: a.updateStatus ?? ('up_to_date' as const),
                };
          });
        const existingAppIds = new Set(hydratedSavedApps.map((a) => a.id));
        const missingSeedApps = INITIAL_APPS.filter((a) => !existingAppIds.has(a.id));
        const mergedApps = [...hydratedSavedApps, ...missingSeedApps];

        const normalizedCodes = parsed.codes.map((c) => ({
          ...c,
          modulePermissions: { ...emptyPermissions(), ...c.modulePermissions },
        }));

        return {
          entities: mergedEntities,
          apps: mergedApps,
          codes: normalizedCodes,
          products: parsed.products,
          mappings: parsed.mappings ?? INITIAL_FIELD_MAPPINGS,
          connectors: parsed.connectors ?? INITIAL_CONNECTORS,
          stockEvents: parsed.stockEvents ?? INITIAL_STOCK_EVENTS,
          orders: parsed.orders ?? INITIAL_ORDERS,
          socialPosts: parsed.socialPosts ?? INITIAL_SOCIAL_POSTS,
          fleet: parsed.fleet ?? INITIAL_FLEET,
          sewingBatches: parsed.sewingBatches ?? INITIAL_SEWING_BATCHES,
          auditLog: parsed.auditLog,
          notifications: parsed.notifications ?? INITIAL_NOTIFICATIONS,
          grants: parsed.grants ?? INITIAL_GRANTS,
          partners: parsed.partners ?? INITIAL_PARTNERS,
          campaigns: parsed.campaigns ?? INITIAL_AFFILIATE_CAMPAIGNS,
          leads: parsed.leads ?? INITIAL_CLIENT_LEADS,
          outbox: parsed.outbox ?? INITIAL_OUTBOX,
          aiRuns: parsed.aiRuns ?? [],
          zoos: hydrateZoos(parsed.zoos, INITIAL_ZOOS),
          crocodiles: parsed.crocodiles ?? INITIAL_CROCODILES,
          certificates: parsed.certificates ?? INITIAL_CERTIFICATES,
          telemarketingQueue: parsed.telemarketingQueue ?? INITIAL_TELEMARKETING_QUEUE,
          acquisitionAgents: parsed.acquisitionAgents ?? INITIAL_ACQUISITION_AGENTS,
          managedAgents: parsed.managedAgents ?? INITIAL_MANAGED_AGENTS,
          cryptoWallets: parsed.cryptoWallets ?? INITIAL_CRYPTO_WALLETS,
          siteContents: parsed.siteContents ?? INITIAL_SITE_CONTENTS,
          featureToggles: parsed.featureToggles ?? INITIAL_FEATURE_TOGGLES,
          mediaAssets: parsed.mediaAssets ?? INITIAL_MEDIA_ASSETS,
          webnodeBridges: parsed.webnodeBridges ?? INITIAL_WEBNODE_BRIDGES,
          scriptRuns: parsed.scriptRuns ?? [],
          ledgerEntries: mergeById(parsed.ledgerEntries, INITIAL_LEDGER_ENTRIES),
          invoices: mergeById(parsed.invoices, INITIAL_INVOICES),
          intercompany: parsed.intercompany ?? INITIAL_INTERCOMPANY,
          settlementRules: parsed.settlementRules ?? INITIAL_SETTLEMENT_RULES,
          fxRates: parsed.fxRates ?? INITIAL_FX_RATES,
          globalNetwork: parsed.globalNetwork
            ? {
                ...INITIAL_GLOBAL_NETWORK_STATE,
                ...parsed.globalNetwork,
                agents: INITIAL_GLOBAL_NETWORK_STATE.agents.map((seedAg) => {
                  const savedAg = parsed.globalNetwork?.agents?.find((a) => a.id === seedAg.id);
                  return savedAg ? { ...seedAg, ...savedAg } : seedAg;
                }),
                partners: mergeById(
                  parsed.globalNetwork.partners,
                  INITIAL_GLOBAL_NETWORK_STATE.partners,
                ),
                tasks: mergeById(parsed.globalNetwork.tasks, INITIAL_GLOBAL_NETWORK_STATE.tasks),
                documents: mergeById(
                  parsed.globalNetwork.documents,
                  INITIAL_GLOBAL_NETWORK_STATE.documents,
                ),
              }
            : INITIAL_GLOBAL_NETWORK_STATE,
          driveConfig: parsed.driveConfig
            ? { ...INITIAL_DRIVE_CONFIG, ...parsed.driveConfig }
            : INITIAL_DRIVE_CONFIG,
          businessDocs: mergeById(parsed.businessDocs, INITIAL_BUSINESS_DOCS),
          cryptoModems: mergeById(parsed.cryptoModems, INITIAL_CRYPTO_MODEMS),
          dropCampaigns: mergeById(parsed.dropCampaigns, INITIAL_DROP_CAMPAIGNS),
          jurisdictions: mergeById(parsed.jurisdictions, INITIAL_JURISDICTION_RULES),
          dailyCloses: parsed.dailyCloses ?? [],
          realContracts: mergeById(parsed.realContracts, INITIAL_REAL_CONTRACTS),
          valuationAssumptions: parsed.valuationAssumptions
            ? { ...INITIAL_VALUATION_ASSUMPTIONS, ...parsed.valuationAssumptions }
            : INITIAL_VALUATION_ASSUMPTIONS,
          ndgConfig: parsed.ndgConfig
            ? {
                ...INITIAL_NDG_CONFIG,
                ...parsed.ndgConfig,
                qualitativeTriggers: mergeById(
                  parsed.ndgConfig.qualitativeTriggers,
                  INITIAL_NDG_CONFIG.qualitativeTriggers,
                ),
              }
            : INITIAL_NDG_CONFIG,
          transformationEvents: mergeById(
            parsed.transformationEvents,
            INITIAL_TRANSFORMATION_EVENTS,
          ),
          capitalRisks: mergeById(parsed.capitalRisks, INITIAL_CAPITAL_RISKS),
          valuationSnapshots: parsed.valuationSnapshots ?? [],
          commandChatThreads: parsed.commandChatThreads ?? [],
          featureActivations: mergeById(
            parsed.featureActivations?.map((f) => {
              const scopeFixed = f.scope === 'app-mtc-work' ? 'app-mtcwork-ai-studio' : f.scope;
              const seedMatch = INITIAL_FEATURE_ACTIVATIONS.find((s) => s.id === f.id);
              return seedMatch && isV7MigrationNeeded
                ? { ...seedMatch, ...f, scope: scopeFixed }
                : { ...f, scope: scopeFixed };
            }),
            INITIAL_FEATURE_ACTIVATIONS,
          ),
          expansionAgents: mergeById(parsed.expansionAgents, MTC_EXPANSION_AGENTS),
          workListings: mergeWorkListingsFresh(
            parsed.workListings,
            INITIAL_MTC_WORK_LISTINGS,
            isV7MigrationNeeded,
          ),
          mtcWorkAccounts: mergeById(parsed.mtcWorkAccounts, INITIAL_MTCWORK_ACCOUNTS),
          mtcWorkDonations: mergeById(parsed.mtcWorkDonations, INITIAL_MTCWORK_DONATIONS),
          mtcWorkSocialChannels: mergeById(parsed.mtcWorkSocialChannels, INITIAL_SOCIAL_CHANNELS),
          mtcWorkSocialQueue: parsed.mtcWorkSocialQueue ?? [],
          gitChatMessages: parsed.gitChatMessages ?? [],
          controlAgent: parsed.controlAgent
            ? {
                ...INITIAL_CONTROL_AGENT_STATE,
                ...parsed.controlAgent,
                active: isV8MigrationNeeded ? true : parsed.controlAgent.active,
                autoUpdateFoldersInRepo: isV8MigrationNeeded
                  ? true
                  : parsed.controlAgent.autoUpdateFoldersInRepo,
                autoDeployRegulamin: isV8MigrationNeeded
                  ? true
                  : parsed.controlAgent.autoDeployRegulamin,
              }
            : INITIAL_CONTROL_AGENT_STATE,
          legalAlerts: mergeById(parsed.legalAlerts, INITIAL_LEGAL_ALERTS),
          dilloMemes: mergeById(parsed.dilloMemes, INITIAL_DILLO_MEMES),
          dilloQuota: (() => {
            const todayKey = new Date().toISOString().slice(0, 10);
            const savedQ = parsed.dilloQuota ?? buildInitialDilloQuota();
            if (savedQ.lastResetDateKey !== todayKey) {
              return { ...savedQ, publishedTodayCount: 0, extraOneTimeCredits: 0, lastResetDateKey: todayKey };
            }
            return savedQ;
          })(),
        };
      }
    }
  } catch {
    // fallback to clean seed state
  }
  return buildFreshState();
}

const NAV_GROUPS: {
  labelEn: string;
  labelPl: string;
  items: { id: ModuleId; icon: typeof LayoutDashboard }[];
}[] = [
  {
    labelEn: 'Command',
    labelPl: 'Centrum',
    items: [
      { id: 'overview', icon: LayoutDashboard },
      { id: 'ai-chat', icon: MessageSquare },
      { id: 'git-agent', icon: GitBranch },
      { id: 'law-supervisor', icon: Scale },
      { id: 'developer-agent', icon: Building2 },
      { id: 'mtc-work', icon: HardHat },
      { id: 'capital-control', icon: TrendingUp },
      { id: 'global-agents', icon: Network },
      { id: 'ai-brain', icon: Brain },
      { id: 'drive-vault', icon: FolderOpen },
      { id: 'apps', icon: AppWindow },
      { id: 'studio', icon: SlidersHorizontal },
      { id: 'rbac', icon: KeyRound },
      { id: 'syndication', icon: Workflow },
    ],
  },
  {
    labelEn: 'Commerce',
    labelPl: 'Operacje',
    items: [
      { id: 'catalog', icon: Boxes },
      { id: 'orders', icon: ShoppingBag },
      { id: 'accounting', icon: BookOpen },
      { id: 'finance', icon: Receipt },
      { id: 'crypto-treasury', icon: Coins },
      { id: 'social', icon: Megaphone },
    ],
  },
  {
    labelEn: 'Entity Modules',
    labelPl: 'Moduły podmiotów',
    items: [
      { id: 'patterns', icon: Scissors },
      { id: 'reptiles', icon: ShieldCheck },
      { id: 'fleet', icon: MapIcon },
    ],
  },
];

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [locale, setLocale] = useState<Locale>(() => detectInitialLocale());
  const [dark, setDark] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore storage errors
    }
  }, [locale]);

  const initialAutoSyncDoneRef = useRef(false);
  useEffect(() => {
    if (!state.controlAgent.active || !state.controlAgent.autoUpdateFoldersInRepo) return;

    const runAutoSync = () => {
      void syncAppRepoFolders({
        apps: state.apps.map((a) => ({
          id: a.id,
          name: a.name,
          source: a.source,
          entityId: a.entityId,
          status: a.status,
          endpointUrl: a.endpointUrl,
          webhookUrl: a.webhookUrl,
          webnodeUrl: a.webnodeUrl,
          linkedModules: a.linkedModules,
          version: a.version,
          descriptionPl: a.descriptionPl,
          descriptionEn: a.descriptionEn,
        })),
        activatedBy: 'MTC_LAW_SUPERVISOR_AGENT (Auto-Scheduler)',
      })
        .then((res) => {
          setState((prev) => {
            const hasLawNotif = prev.notifications.some(
              (n) => n.id === 'notif-law-supervisor-active',
            );
            const nextNotifs = hasLawNotif
              ? prev.notifications
              : [
                  {
                    id: 'notif-law-supervisor-active',
                    entityId: 'all' as const,
                    severity: 'warning' as const,
                    titleEn: 'Control Agent Active: Laws, Constitutions & App Folders Synced',
                    titlePl: 'Agent Kontrolny Aktywny: Ustawy, Konstytucje & Foldery Aplikacji Wdrożone',
                    detailEn: `${res.syncedCount} app folders under apps/ synced with REGULAMIN.md and monitored against statutes & codes.`,
                    detailPl: `Zsynchronizowano ${res.syncedCount} folderów aplikacji (apps/) wraz z REGULAMIN.md oraz uruchomiono alerty zmian ustaw, uchwał i kodeksów.`,
                    timestamp: new Date().toISOString(),
                    read: false,
                    targetModule: 'law-supervisor' as const,
                  },
                  ...prev.notifications,
                ];
            return {
              ...prev,
              controlAgent: res.controlAgent,
              notifications: nextNotifs,
            };
          });
        })
        .catch(() => {});
    };

    if (!initialAutoSyncDoneRef.current) {
      initialAutoSyncDoneRef.current = true;
      runAutoSync();
    }

    const intervalMs = Math.max(5, state.controlAgent.autoScanIntervalMinutes) * 60 * 1000;
    const timer = window.setInterval(runAutoSync, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    state.controlAgent.active,
    state.controlAgent.autoUpdateFoldersInRepo,
    state.controlAgent.autoScanIntervalMinutes,
    state.apps,
  ]);

  const [session, setSession] = useState<ActiveSession>(() => createMasterAdminSession());
  const [entityScope, setEntityScope] = useState<EntityScope>('all');
  const [activeModule, setActiveModule] = useState<ModuleId>('overview');
  const [activeAiAgent, setActiveAiAgent] = useState<AiAgentId>('chief');
  const [focusedEntityTab, setFocusedEntityTab] = useState<EntityId>('ghost-drive');
  const [focusedSportAppId, setFocusedSportAppId] = useState<
    'app-mk-ai-sport' | 'app-kropelka-sport' | null
  >(null);
  const [rbacSubTab, setRbacSubTab] = useState<RbacSubTab>('codes');
  const [synSubTab, setSynSubTab] = useState<SyndicationSubTab>('offers');
  const [studioSubTab, setStudioSubTab] = useState<StudioSubTab>('media');
  const [globalNetSubTab, setGlobalNetSubTab] = useState<GlobalNetworkMainTab>('overview');
  const [accountingSubTab, setAccountingSubTab] = useState<AccountingTab>('ledgers');
  const [accountingBookFilter, setAccountingBookFilter] = useState<string>('all');
  const [driveVaultSubTab, setDriveVaultSubTab] = useState<DriveVaultTab>('drive');
  const [cryptoTreasurySubTab, setCryptoTreasurySubTab] = useState<CryptoTreasuryTab>('modems');
  const [capitalControlSubTab, setCapitalControlSubTab] =
    useState<CapitalControlTab>('overview_1830');
  const [reptileSubTab, setReptileSubTab] = useState<ReptileTab>('cards');
  const [editingApp, setEditingApp] = useState<
    RegisteredApp | { id: string; name: string; slug: string; webnodeUrl?: string; endpointUrl?: string } | null
  >(null);
  const [navHistory, setNavHistory] = useState<{ moduleId: ModuleId; entityScope: EntityScope }[]>([]);
  const [undoStack, setUndoStack] = useState<{ label: string; snapshot: PersistedState }[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;
  const pushUndoSnapshot = useCallback((label: string) => {
    setUndoStack((prev) => [{ label, snapshot: stateRef.current }, ...prev].slice(0, 12));
  }, []);
  const handleUndo = () => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const [latest, ...rest] = prev;
      setState(latest.snapshot);
      showToast(tx(locale, `Undid: ${latest.label}`, `Cofnięto: ${latest.label}`));
      return rest;
    });
  };
  const [driveAccessToken, setDriveAccessTokenState] = useState<string | null>(() =>
    getDriveAccessToken(),
  );
  const [pricingRules, setPricingRules] =
    useState<Record<ChannelId, MarginPricingRule>>(DEFAULT_PRICING_RULES);

  // Firebase Auth & quota-safe Firestore cloud sync state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [rbacUnlocked, setRbacUnlocked] = useState(false);
  const [cloudSeeded, setCloudSeeded] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const latestAuditHashRef = useRef<string>(
    state.auditLog[0]?.eventHash ?? '00000000000000000000000000000000',
  );

  useEffect(() => {
    latestAuditHashRef.current =
      state.auditLog[0]?.eventHash ?? '00000000000000000000000000000000';
  }, [state.auditLog]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const formatCloudError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (parsed.error) {
        return `${parsed.operationType ?? 'op'} ${parsed.path ?? ''}: ${parsed.error}`.trim();
      }
    } catch {
      // plain string error
    }
    return raw;
  };

  const runCloudTask = useCallback((task: Promise<unknown>) => {
    void task.catch((err: unknown) => {
      setCloudError(formatCloudError(err));
    });
  }, []);

  const mergeCloudSnapshot = useCallback(
    (snapshot: CloudWorkspaceSnapshot, mtcWorkSnap?: MtcWorkCloudSnapshot) => {
      setCloudSeeded(snapshot.seeded);
      setState((prev) => {
        // Preserve locally held plaintext secretCodes when merging hashed-only cloud codes
        const localSecrets = new Map<string, string>();
        INITIAL_ACCESS_CODES.forEach((c) => {
          if (c.secretCode) localSecrets.set(c.id, c.secretCode);
        });
        prev.codes.forEach((c) => {
          if (c.secretCode) localSecrets.set(c.id, c.secretCode);
        });

        const mergedCodesMap = new Map<string, AccessCodeRecord>();
        prev.codes.forEach((c) => mergedCodesMap.set(c.id, c));
        snapshot.accessCodes.forEach((cloudCode) => {
          const existing = mergedCodesMap.get(cloudCode.id);
          mergedCodesMap.set(cloudCode.id, {
            ...cloudCode,
            modulePermissions: { ...emptyPermissions(), ...cloudCode.modulePermissions },
            secretCode: localSecrets.get(cloudCode.id) ?? existing?.secretCode ?? '',
          });
        });

        const mergedAppsMap = new Map<string, RegisteredApp>();
        prev.apps.forEach((a) => mergedAppsMap.set(a.id, a));
        snapshot.registeredApps.forEach((cloudApp) => mergedAppsMap.set(cloudApp.id, cloudApp));

        const mergedProductsMap = new Map<string, CanonicalProduct>();
        prev.products.forEach((p) => mergedProductsMap.set(p.id, p));
        snapshot.products.forEach((cp) => {
          if (!cp.id) return;
          const base =
            mergedProductsMap.get(cp.id) ??
            INITIAL_PRODUCTS.find((ip) => ip.id === cp.id) ??
            INITIAL_PRODUCTS[0];
          if (mergedProductsMap.has(cp.id)) {
            mergedProductsMap.set(cp.id, {
              ...base,
              ...cp,
              channelStates: cp.channelStates ?? base.channelStates,
              pricingOverrides: cp.pricingOverrides ?? base.pricingOverrides,
            });
          } else {
            mergedProductsMap.set(cp.id, {
              ...base,
              ...cp,
              id: cp.id,
              sku: cp.sku ?? base.sku,
              ean: cp.ean ?? base.ean,
              entityId: cp.entityId ?? base.entityId,
              title: cp.title ?? base.title,
              categoryKey: cp.categoryKey ?? base.categoryKey,
              channelStates: cp.channelStates ?? base.channelStates,
              pricingOverrides: cp.pricingOverrides ?? {},
              variants: [],
            });
          }
        });

        const stockMap = new Map<string, StockSyncEvent>();
        prev.stockEvents.forEach((ev) => stockMap.set(ev.id, ev));
        snapshot.stockSyncEvents.forEach((ev) => stockMap.set(ev.id, ev));
        const mergedStock = Array.from(stockMap.values())
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
          .slice(0, 40);

        const auditMap = new Map<string, AuditLogEvent>();
        prev.auditLog.forEach((ev) => auditMap.set(ev.id, ev));
        snapshot.auditLogs.forEach((ev) => auditMap.set(ev.id, ev));
        const mergedAudit = Array.from(auditMap.values())
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
          .slice(0, 200);

        let nextMtcAccounts = prev.mtcWorkAccounts;
        let nextMtcDonations = prev.mtcWorkDonations;
        let nextMtcSocialChannels = prev.mtcWorkSocialChannels;
        let nextMtcSocialQueue = prev.mtcWorkSocialQueue;

        if (mtcWorkSnap) {
          if (mtcWorkSnap.accounts.length > 0) {
            const accMap = new Map(prev.mtcWorkAccounts.map((a) => [a.id, a]));
            mtcWorkSnap.accounts.forEach((a) => accMap.set(a.id, a));
            nextMtcAccounts = Array.from(accMap.values());
          }
          if (mtcWorkSnap.donations.length > 0) {
            const donMap = new Map(prev.mtcWorkDonations.map((d) => [d.id, d]));
            mtcWorkSnap.donations.forEach((d) => donMap.set(d.id, d));
            nextMtcDonations = Array.from(donMap.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt),
            );
          }
          if (mtcWorkSnap.socialChannels.length > 0) {
            const chMap = new Map(prev.mtcWorkSocialChannels.map((c) => [c.id, c]));
            mtcWorkSnap.socialChannels.forEach((c) => chMap.set(c.id, c));
            nextMtcSocialChannels = Array.from(chMap.values());
          }
          if (mtcWorkSnap.socialQueue.length > 0) {
            const qMap = new Map(prev.mtcWorkSocialQueue.map((q) => [q.id, q]));
            mtcWorkSnap.socialQueue.forEach((q) => qMap.set(q.id, q));
            nextMtcSocialQueue = Array.from(qMap.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt),
            );
          }
        }

        return {
          ...prev,
          codes: Array.from(mergedCodesMap.values()),
          apps: Array.from(mergedAppsMap.values()),
          products: Array.from(mergedProductsMap.values()),
          stockEvents: mergedStock,
          auditLog: mergedAudit,
          mtcWorkAccounts: nextMtcAccounts,
          mtcWorkDonations: nextMtcDonations,
          mtcWorkSocialChannels: nextMtcSocialChannels,
          mtcWorkSocialQueue: nextMtcSocialQueue,
        };
      });
    },
    [],
  );

  const syncCloudWorkspace = useCallback(
    async (user: User, notify = false) => {
      if (!user.emailVerified) return;
      setCloudBusy(true);
      setCloudError(null);
      try {
        await ensureUserProfile(user);
        const [snap, mtcWorkSnap] = await Promise.all([
          loadCloudWorkspace(user.uid),
          loadMtcWorkCloudData(user.uid).catch(() => undefined),
        ]);
        mergeCloudSnapshot(snap, mtcWorkSnap);
        if (notify) {
          setToast(
            tx(
              locale,
              `Cloud synced (${snap.accessCodes.length} keys, ${snap.auditLogs.length} audit logs).`,
              `Zsynchronizowano chmurę (${snap.accessCodes.length} kluczy, ${snap.auditLogs.length} logów).`,
            ),
          );
          window.setTimeout(() => setToast(null), 2800);
        }
      } catch (err: unknown) {
        setCloudError(formatCloudError(err));
      } finally {
        setCloudBusy(false);
      }
    },
    [locale, mergeCloudSnapshot],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        void syncCloudWorkspace(user, false);
      } else {
        setCloudSeeded(false);
        clearDriveAccessToken();
        setDriveAccessTokenState(null);
      }
    });
    return () => unsub();
  }, [syncCloudWorkspace]);

  const verifiedUid = firebaseUser?.emailVerified ? firebaseUser.uid : null;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  const handleGoogleSignIn = async (): Promise<string | null> => {
    setCloudError(null);
    setCloudBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const accessToken = oauthCred?.accessToken ?? null;
      if (accessToken) {
        setDriveAccessToken(accessToken);
        setDriveAccessTokenState(accessToken);
      }
      if (cred.user && !cred.user.emailVerified) {
        setCloudError(
          tx(
            locale,
            'Your Google account email must be verified to access cloud Firestore.',
            'Adres e-mail konta Google musi być zweryfikowany, aby używać chmury Firestore.',
          ),
        );
      } else if (cred.user) {
        showToast(
          `${tx(locale, 'Signed in:', 'Zalogowano:')} ${cred.user.email ?? cred.user.displayName ?? 'Google'}${
            accessToken ? ' · Drive OK' : ''
          }`,
        );
      }
      return accessToken;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setCloudError(formatCloudError(err));
      }
      return null;
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSimpleGoogleSignIn = async (): Promise<string | null> => {
    setCloudError(null);
    setCloudBusy(true);
    try {
      const cred = await signInWithPopup(auth, basicGoogleProvider);
      if (cred.user) {
        showToast(
          `${tx(locale, 'Signed in:', 'Zalogowano:')} ${cred.user.email ?? cred.user.displayName ?? 'Google'}`,
        );
      }
      return null;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setCloudError(formatCloudError(err));
      }
      return null;
    } finally {
      setCloudBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setCloudBusy(true);
    setCloudError(null);
    try {
      await signOut(auth);
      clearDriveAccessToken();
      setDriveAccessTokenState(null);
      setCloudSeeded(false);
      setRbacUnlocked(false);
      setSession(createMasterAdminSession());
      showToast(tx(locale, 'Signed out of cloud sync.', 'Wylogowano z synchronizacji chmurowej i Dysku Google.'));
    } catch (err: unknown) {
      setCloudError(formatCloudError(err));
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSeedCloud = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    setCloudBusy(true);
    setCloudError(null);
    try {
      const count = await seedInitialCloudData(
        firebaseUser,
        state.entities,
        state.codes,
        state.apps,
        state.products,
      );
      setCloudSeeded(true);
      showToast(
        count > 0
          ? tx(locale, `Seeded ${count} sample records to Firestore.`, `Zapisano ${count} rekordów startowych w Firestore.`)
          : tx(locale, 'Cloud workspace was already seeded.', 'Baza w chmurze była już zainicjalizowana.'),
      );
    } catch (err: unknown) {
      setCloudError(formatCloudError(err));
    } finally {
      setCloudBusy(false);
    }
  };

  const appendAudit = (entry: Omit<AuditLogEvent, 'id' | 'timestamp' | 'prevHash' | 'eventHash'>) => {
    const id = `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const timestamp = new Date().toISOString();
    const prevHash = latestAuditHashRef.current || '00000000000000000000000000000000';
    const payload = `${prevHash}|${id}|${timestamp}|${entry.endpoint}|${entry.outcome}`;
    const quickHash = syncChecksumHex(payload);
    const newEvent: AuditLogEvent = { ...entry, id, timestamp, prevHash, eventHash: quickHash };
    latestAuditHashRef.current = quickHash;

    setState((prev) => ({ ...prev, auditLog: [newEvent, ...prev.auditLog].slice(0, 200) }));

    const activeUid = verifiedUid;
    void sha256Hex(payload).then((realHash) => {
      latestAuditHashRef.current = realHash;
      setState((latest) => ({
        ...latest,
        auditLog: latest.auditLog.map((e) => (e.id === id ? { ...e, eventHash: realHash } : e)),
      }));
      if (activeUid) {
        runCloudTask(appendAuditLogToCloud(activeUid, { ...newEvent, eventHash: realHash }));
      }
    });
  };

  const handleNavigate = (moduleId: ModuleId, subTab?: string) => {
    if (!hasModulePermission(session, moduleId, 'read')) {
      appendAudit({
        actorType: 'access_code',
        actorLabel: session.label,
        codeId: session.codeId,
        entityId: entityScope,
        moduleId,
        endpoint: `/api/v1/ui/${moduleId}`,
        method: 'GET',
        action: `Blocked navigation attempt to ${moduleId}`,
        permissionChecked: 'read',
        outcome: 'DENY',
        reason: `Active code lacks read rank on module "${moduleId}"`,
        sessionFingerprint: 'fp_browser_session',
      });
      showToast(tx(locale, 'Access denied by active RBAC code.', 'Brak uprawnień dla aktywnego kodu RBAC.'));
      return;
    }
    if (moduleId !== activeModule) {
      setNavHistory((prev) => [{ moduleId: activeModule, entityScope }, ...prev].slice(0, 20));
    }
    setActiveModule(moduleId);
    if (moduleId === 'rbac' && subTab) setRbacSubTab(subTab as RbacSubTab);
    if (moduleId === 'syndication' && subTab) setSynSubTab(subTab as SyndicationSubTab);
    if (moduleId === 'studio' && subTab) setStudioSubTab(subTab as StudioSubTab);
    if (moduleId === 'ai-brain' && subTab) setActiveAiAgent(subTab as AiAgentId);
    if (moduleId === 'global-agents' && subTab) setGlobalNetSubTab(subTab as GlobalNetworkMainTab);
    if (moduleId === 'drive-vault' && subTab) setDriveVaultSubTab(subTab as DriveVaultTab);
    if (moduleId === 'crypto-treasury' && subTab)
      setCryptoTreasurySubTab(subTab as CryptoTreasuryTab);
    if (moduleId === 'capital-control' && subTab)
      setCapitalControlSubTab(subTab as CapitalControlTab);
    if (moduleId === 'reptiles' && subTab) {
      setReptileSubTab((subTab === 'zoos' ? 'zoo_directory' : subTab) as ReptileTab);
    }
    if (moduleId === 'accounting') {
      if (subTab === 'app-mk-ai-sport' || subTab === 'app-kropelka-sport') {
        setAccountingBookFilter(`app:${subTab}`);
        setAccountingSubTab('app_balances');
      } else if (subTab) {
        setAccountingSubTab(subTab as AccountingTab);
      } else {
        setAccountingBookFilter('all');
      }
    }
    setMobileNavOpen(false);
  };

  const handleGoBack = () => {
    setNavHistory((prev) => {
      if (prev.length === 0) return prev;
      const [target, ...rest] = prev;
      if (hasModulePermission(session, target.moduleId, 'read')) {
        setActiveModule(target.moduleId);
      }
      if (target.entityScope === 'all' || canAccessEntity(session, target.entityScope)) {
        setEntityScope(target.entityScope);
      }
      return rest;
    });
  };

  const handlePostModemValuationDraft = (
    modem: CryptoAssetModem,
    amountPln: number,
    note: string,
  ) => {
    const now = new Date().toISOString();
    const targetEntity = resolveModemLedgerEntityId(modem);
    const entCode = state.entities.find((e) => e.id === targetEntity)?.shortCode ?? 'MTC';
    const seq = String(state.ledgerEntries.length + 1).padStart(3, '0');
    const netPln = Math.max(0, Math.round(amountPln * 100) / 100);
    const entry: LedgerEntry = {
      id: `led-cr-${Date.now().toString(36)}`,
      entryNumber: `${entCode}/CR/2026/${seq}`,
      entityId: targetEntity,
      appId: modem.appId,
      date: now.slice(0, 10),
      type: 'receivable',
      counterparty: `Modem ${modem.ticker} (${modem.targetChain})`,
      documentRef: `SLOT-${modem.ticker.replace('$', '')}`,
      description: note,
      netPln,
      vatRatePct: 0,
      vatPln: 0,
      grossPln: netPln,
      currency: 'PLN',
      accountDebit: '029',
      accountCredit: '809',
      sourceModule: 'manual',
      sourceRecordId: modem.id,
      status: 'draft',
      approvedBy: null,
      approvedAt: null,
      checksum: syncChecksumHex(`${targetEntity}|${modem.ticker}|${netPln}|${now}`),
      createdAt: now,
    };
    setState((prev) => ({ ...prev, ledgerEntries: [entry, ...prev.ledgerEntries] }));
    appendAudit({
      actorType: session.mode,
      actorLabel: session.label,
      codeId: session.codeId,
      entityId: targetEntity,
      moduleId: 'accounting',
      endpoint: `/api/v1/accounting/crypto-modems/${modem.id}/draft`,
      method: 'POST',
      action: `Posted pre-launch valuation draft for ${modem.ticker} (${netPln} PLN)`,
      permissionChecked: 'write',
      outcome: 'ALLOW',
      reason: 'Draft memo entry awaiting human approval (zero on-chain execution)',
      sessionFingerprint: 'fp_browser_session',
    });
    showToast(
      tx(
        locale,
        `Draft ledger entry added for ${modem.ticker}.`,
        `Dodano szkic ewidencyjny dla ${modem.ticker} (do zatwierdzenia).`,
      ),
    );
  };

  const handleToggleFeatureActivation = (featureId: string) => {
    const existing = state.featureActivations.find((f) => f.id === featureId);
    if (!existing) return;
    const nextMode = existing.mode === 'demo' ? 'live_activated' : 'demo';
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      featureActivations: prev.featureActivations.map((f) =>
        f.id === featureId
          ? {
              ...f,
              mode: nextMode,
              activatedAt: nextMode === 'live_activated' ? now : null,
              activatedBy: nextMode === 'live_activated' ? session.label : null,
            }
          : f,
      ),
    }));
    appendAudit({
      actorType: session.mode,
      actorLabel: session.label,
      codeId: session.codeId,
      entityId: 'all',
      moduleId: 'ai-chat',
      endpoint: `/api/v1/system/feature-activations/${featureId}`,
      method: 'PATCH',
      action: `Switched "${existing.labelPl}" status → ${nextMode.toUpperCase()}`,
      permissionChecked: 'write',
      outcome: 'ALLOW',
      reason: existing.requiresKrazBeforeLive
        ? 'KRAZ compliance guard acknowledged by operator'
        : 'Operator DEMO vs LIVE activation update',
      sessionFingerprint: 'fp_browser_session',
    });
    showToast(`${existing.labelPl} → ${nextMode === 'live_activated' ? 'LIVE' : 'DEMO'}`);
  };

  const handleDispatchAgentTask = (
    agentId: GlobalAgentId,
    title: string,
    description: string,
    entId: EntityScope,
  ) => {
    const now = new Date().toISOString();
    const taskId = `gtask-cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    setState((prev) => ({
      ...prev,
      globalNetwork: {
        ...prev.globalNetwork,
        tasks: [
          {
            id: taskId,
            agentId,
            entityId: entId,
            title,
            description,
            priority: 'high',
            dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
            status: 'todo',
            requiresAuthorization: false,
            authorizedBy: null,
            authorizedAt: null,
            createdAt: now,
          },
          ...prev.globalNetwork.tasks,
        ],
      },
    }));
    appendAudit({
      actorType: session.mode,
      actorLabel: session.label,
      codeId: session.codeId,
      entityId: entId,
      moduleId: 'ai-chat',
      endpoint: `/api/v1/ai/command-chat/dispatch/${agentId}`,
      method: 'POST',
      action: `Dispatched command task "${title}" to ${agentId}`,
      permissionChecked: 'write',
      outcome: 'ALLOW',
      reason: 'Command Chat / MTC Work direct agent routing',
      sessionFingerprint: 'fp_browser_session',
    });
    showToast(`${tx(locale, 'Dispatched to', 'Przekazano do')}: ${agentId}`);
  };

  const handleRecordMtcWorkTransfer = (payload: {
    fromAccountId: string;
    toAccountId: string;
    amountPln: number;
    note: string;
  }) => {
    const now = new Date().toISOString();
    const amt = Math.round(payload.amountPln * 100) / 100;
    const updatedAccounts: MtcWorkUserBalanceAccount[] = [];
    setState((prev) => ({
      ...prev,
      mtcWorkAccounts: prev.mtcWorkAccounts.map((acc) => {
        if (acc.id === payload.fromAccountId) {
          const next = {
            ...acc,
            availablePln: Math.max(0, Math.round((acc.availablePln - amt) * 100) / 100),
            updatedAt: now,
          };
          updatedAccounts.push(next);
          return next;
        }
        if (acc.id === payload.toAccountId) {
          const next = {
            ...acc,
            availablePln: Math.round((acc.availablePln + amt) * 100) / 100,
            updatedAt: now,
          };
          updatedAccounts.push(next);
          return next;
        }
        return acc;
      }),
    }));
    if (verifiedUid) {
      updatedAccounts.forEach((acc) => runCloudTask(saveMtcWorkAccountToCloud(verifiedUid, acc)));
    }
    appendAudit({
      actorType: session.mode,
      actorLabel: session.label,
      codeId: session.codeId,
      entityId: 'all',
      moduleId: 'mtc-work',
      endpoint: '/api/v1/mtcwork/balances/transfer',
      method: 'POST',
      action: `mtcwork.ai.studio balance settlement ${amt.toFixed(2)} PLN (${payload.note})`,
      permissionChecked: 'write',
      outcome: 'ALLOW',
      reason: 'User balance ledger settlement recorded (DEMO)',
      sessionFingerprint: 'fp_browser_session',
    });
    showToast(
      `${tx(locale, 'Recorded mtcwork.ai.studio settlement:', 'Zaksięgowano przelew bilansowy:')} ${amt.toFixed(2)} PLN`,
    );
  };

  const handleRecordMtcWorkDonation = (payload: {
    method: DonationMethod;
    tierPln: DonationTierPln;
    donorAccountId: string;
    blikCode?: string;
  }) => {
    if (payload.method === 'sms_premium' && !SMS_PREMIUM_ENABLED) {
      showToast(
        tx(
          locale,
          'SMS Premium is temporarily disabled — please use BLIK 5 / 10 / 20 PLN.',
          'System SMS Premium jest tymczasowo wyłączony — użyj darowizny BLIK 5 / 10 / 20 PLN.',
        ),
      );
      return;
    }

    const now = new Date().toISOString();
    const calc = calculateDonationBreakdown(payload.method, payload.tierPln);
    const donor = state.mtcWorkAccounts.find((a) => a.id === payload.donorAccountId);
    const donationsLive =
      state.featureActivations.find((f) => f.id === 'feat-mtcwork-donations')?.mode ===
      'live_activated';

    const refCode =
      payload.method === 'blik'
        ? `BLIK-${donationsLive ? 'LIVE' : 'DEMO'}-${payload.blikCode ?? '000000'}`
        : `SMS-${donationsLive ? 'LIVE' : 'DEMO'}-${calc.smsCommand ?? payload.tierPln}`;

    const record: CreatorDonationRecord = {
      id: `don-${Date.now().toString(36)}`,
      method: payload.method,
      tierPln: payload.tierPln,
      grossPaidPln: calc.grossPaidPln,
      operatorFeePln: calc.operatorFeePln,
      creatorNetPln: calc.creatorNetPln,
      donorLabel: donor?.userName ?? 'Użytkownik (DEMO)',
      referenceCode: refCode,
      smsCommand: calc.smsCommand,
      mode: donationsLive ? 'live_psp' : 'recorded_demo',
      createdAt: now,
    };

    const touchedAccounts: MtcWorkUserBalanceAccount[] = [];
    setState((prev) => ({
      ...prev,
      mtcWorkDonations: [record, ...prev.mtcWorkDonations],
      mtcWorkAccounts: prev.mtcWorkAccounts.map((acc) => {
        if (acc.role === 'creator') {
          const next = {
            ...acc,
            availablePln: Math.round((acc.availablePln + calc.creatorNetPln) * 100) / 100,
            updatedAt: now,
          };
          touchedAccounts.push(next);
          return next;
        }
        if (acc.id === payload.donorAccountId) {
          const next = {
            ...acc,
            donatedPln: Math.round((acc.donatedPln + calc.grossPaidPln) * 100) / 100,
            availablePln:
              payload.method === 'blik'
                ? Math.max(0, Math.round((acc.availablePln - calc.grossPaidPln) * 100) / 100)
                : acc.availablePln,
            updatedAt: now,
          };
          touchedAccounts.push(next);
          return next;
        }
        return acc;
      }),
    }));

    if (verifiedUid) {
      runCloudTask(saveMtcWorkDonationToCloud(verifiedUid, record));
      touchedAccounts.forEach((acc) => runCloudTask(saveMtcWorkAccountToCloud(verifiedUid, acc)));
    }

    appendAudit({
      actorType: session.mode,
      actorLabel: session.label,
      codeId: session.codeId,
      entityId: 'all',
      moduleId: 'mtc-work',
      endpoint: `/api/v1/mtcwork/donations/${payload.method}`,
      method: 'POST',
      action: `Creator donation ${payload.method.toUpperCase()} ${payload.tierPln} PLN (netto twórcy: ${calc.creatorNetPln.toFixed(2)} PLN)`,
      permissionChecked: 'write',
      outcome: 'ALLOW',
      reason: `Creator donation ledger (${refCode})`,
      sessionFingerprint: 'fp_browser_session',
    });
  };

  const handleClaimMtcWorkGig = (payload: {
    listingId: string;
    workerAccountId: string;
    workerName: string;
    escrowPln?: number;
  }) => {
    const now = new Date().toISOString();
    let claimedItem: MtcWorkListing | null = null;
    const touchedAccounts: MtcWorkUserBalanceAccount[] = [];
    const escrow = payload.escrowPln && payload.escrowPln > 0 ? Math.round(payload.escrowPln * 100) / 100 : 0;

    setState((prev) => ({
      ...prev,
      workListings: prev.workListings.map((w) => {
        if (w.id !== payload.listingId) return w;
        const next: MtcWorkListing = {
          ...w,
          claimStatus: 'claimed',
          claimedBy: payload.workerName,
          claimedAt: now,
          acceptedEscrowPln: escrow > 0 ? escrow : w.acceptedEscrowPln,
        };
        claimedItem = next;
        return next;
      }),
      mtcWorkAccounts:
        escrow > 0
          ? prev.mtcWorkAccounts.map((acc) => {
              if (acc.id === payload.workerAccountId) {
                const next = {
                  ...acc,
                  pendingPln: Math.round((acc.pendingPln + escrow) * 100) / 100,
                  updatedAt: now,
                };
                touchedAccounts.push(next);
                return next;
              }
              return acc;
            })
          : prev.mtcWorkAccounts,
    }));

    if (verifiedUid) {
      if (claimedItem) {
        const targetItem = claimedItem as MtcWorkListing;
        void sha256Hex(`${targetItem.id}|${targetItem.title}|claimed|${now}`).then((hash) =>
          runCloudTask(saveMtcWorkListingAsPostingToCloud(verifiedUid, targetItem, hash)),
        );
      }
      touchedAccounts.forEach((acc) => runCloudTask(saveMtcWorkAccountToCloud(verifiedUid, acc)));
    }
    showToast(`Przyjęto zgłoszenie do zlecenia (${payload.workerName}).`);
  };

  const handleSaveMtcWorkSocialChannels = (channels: MtcWorkSocialChannel[]) => {
    setState((prev) => ({ ...prev, mtcWorkSocialChannels: channels }));
    if (verifiedUid) {
      channels.forEach((ch) => runCloudTask(saveMtcWorkSocialChannelToCloud(verifiedUid, ch)));
    }
  };

  const handleMergeMtcWorkSocialQueue = (items: MtcWorkSocialQueueItem[]) => {
    setState((prev) => {
      const map = new Map(prev.mtcWorkSocialQueue.map((q) => [q.id, q]));
      items.forEach((q) => map.set(q.id, q));
      return {
        ...prev,
        mtcWorkSocialQueue: Array.from(map.values())
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 120),
      };
    });
    if (verifiedUid) {
      items.forEach((item) => runCloudTask(saveMtcWorkSocialQueueToCloud(verifiedUid, item)));
    }
  };

  const handleImportFbJobToListings = (job: {
    id: string;
    category: MtcWorkListingCategory;
    title: string;
    trade: string;
    description: string;
    city: string;
    country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
    lat: number;
    lon: number;
    rateLabel: string;
    currency: 'PLN' | 'EUR' | 'NOK';
    sourceGroupName: string;
  }) => {
    const now = new Date().toISOString();
    const mappedCategory: MtcWorkListingCategory =
      job.category === 'szukam_pracy' ||
      job.category === 'dam_prace' ||
      job.category === 'zlecenie_pracy' ||
      job.category === 'konserwacja_naprawa'
        ? job.category
        : 'dam_prace';

    const newListing: MtcWorkListing = {
      id: job.id,
      category: mappedCategory,
      title: job.title,
      trade: job.trade,
      description: job.description,
      city: job.city,
      country: job.country,
      lat: job.lat,
      lng: job.lon,
      workAnytimeHours: true,
      availabilityLabel: 'Import z grupy FB',
      rateLabel: job.rateLabel,
      currency: job.currency === 'NOK' ? 'EUR' : job.currency,
      microFeeLabel: `Import FB: ${job.sourceGroupName}`,
      assignedAgentCode: 'MTCWORK_FB_SYNC',
      complianceFlag: job.country === 'PL' ? 'SEPARATE_ENTITY_LEDGER' : 'REQUIRES_KRAZ_BEFORE_LIVE',
      isDemoSample: true,
      requiresFullUpdateBeforeLive: job.country !== 'PL',
      sourceNote: `Zaimportowano z grupy FB: ${job.sourceGroupName}`,
      createdAt: now,
      claimStatus: 'open',
    };

    setState((prev) => ({
      ...prev,
      workListings: prev.workListings.some((w) => w.id === newListing.id)
        ? prev.workListings
        : [newListing, ...prev.workListings],
    }));

    if (verifiedUid) {
      void sha256Hex(`${newListing.id}|${newListing.title}|${newListing.city}`).then((hash) =>
        runCloudTask(saveMtcWorkListingAsPostingToCloud(verifiedUid, newListing, hash)),
      );
    }
  };

  const handleSaveOfferToFirestore = async (offer: NormalizedJobOffer) => {
    if (!verifiedUid) return;
    await saveMtcWorkPostingToCloud(verifiedUid, {
      id: offer.id,
      sourceChannel:
        offer.sourceType === 'foreign_agencies_sync' ? 'foreign_agency_live' : 'pup_cbop_live',
      category: offer.sourceType === 'foreign_agencies_sync' ? 'foreign_market' : 'pup_office',
      title: offer.title,
      trade: offer.contractType,
      description: offer.description,
      city: offer.city,
      country: offer.country,
      lat: offer.lat,
      lon: offer.lon,
      rateLabel:
        offer.salaryMin !== null
          ? `${offer.salaryMin}${offer.salaryMax ? `–${offer.salaryMax}` : ''} ${offer.currency}`
          : offer.contractType,
      currency: offer.currency,
      sourceUrl: offer.sourceUrl,
      contentHash: offer.contentHash,
      status: offer.status,
      autoPublishFb: true,
      isDemoSample: false,
    });
  };

  const handleSaveListingToFirestore = async (listing: MtcWorkListing) => {
    if (!verifiedUid) return;
    const hash = await sha256Hex(`${listing.id}|${listing.title}|${listing.city}|${listing.rateLabel}`);
    await saveMtcWorkListingAsPostingToCloud(verifiedUid, listing, hash);
  };

  const handleSelectEntity = (scope: EntityScope) => {
    if (!canAccessEntity(session, scope)) {
      appendAudit({
        actorType: 'access_code',
        actorLabel: session.label,
        codeId: session.codeId,
        entityId: scope,
        moduleId: activeModule,
        endpoint: `/api/v1/entities/${scope}`,
        method: 'GET',
        action: `Cross-entity switch denied (${scope})`,
        permissionChecked: 'read',
        outcome: 'DENY',
        reason: `Entity "${scope}" outside allowed scope [${session.allowedEntities.join(', ')}]`,
        sessionFingerprint: 'fp_browser_session',
      });
      showToast(tx(locale, 'Entity isolated — outside code scope.', 'Podmiot poza zakresem aktywnego kodu.'));
      return;
    }
    if (scope !== entityScope) {
      appendAudit({
        actorType: session.mode,
        actorLabel: session.label,
        codeId: session.codeId,
        entityId: scope,
        moduleId: activeModule,
        endpoint: `/api/v1/entities/${scope}/switch`,
        method: 'GET',
        action: `Entity scope switched → ${scope}`,
        permissionChecked: 'read',
        outcome: 'ALLOW',
        reason: 'Entity within active session permissions',
        sessionFingerprint: 'fp_browser_session',
      });
    }
    setEntityScope(scope);
    setFocusedSportAppId(null);
    if (scope !== 'all') {
      setFocusedEntityTab(scope);
    }
  };

  const handleOpenEntityTab = (id: EntityId) => {
    if (!canAccessEntity(session, id)) {
      appendAudit({
        actorType: 'access_code',
        actorLabel: session.label,
        codeId: session.codeId,
        entityId: id,
        moduleId: 'entity-hub',
        endpoint: `/api/v1/entities/${id}`,
        method: 'GET',
        action: `Cross-entity tab denied (${id})`,
        permissionChecked: 'read',
        outcome: 'DENY',
        reason: `Entity "${id}" outside allowed scope [${session.allowedEntities.join(', ')}]`,
        sessionFingerprint: 'fp_browser_session',
      });
      showToast(tx(locale, 'Entity isolated — outside code scope.', 'Podmiot poza zakresem aktywnego kodu.'));
      return;
    }
    appendAudit({
      actorType: session.mode,
      actorLabel: session.label,
      codeId: session.codeId,
      entityId: id,
      moduleId: 'entity-hub',
      endpoint: `/api/v1/entities/${id}`,
      method: 'GET',
      action: `Opened entity workspace (${id})`,
      permissionChecked: 'read',
      outcome: 'ALLOW',
      reason: 'Entity access verified against RBAC scope',
      sessionFingerprint: 'fp_browser_session',
    });
    setNavHistory((prev) => [{ moduleId: activeModule, entityScope }, ...prev].slice(0, 20));
    setFocusedSportAppId(null);
    setFocusedEntityTab(id);
    setEntityScope(id);
    setActiveModule('entity-hub');
    setMobileNavOpen(false);
  };

  const handleOpenSportApp = (appId: 'app-mk-ai-sport' | 'app-kropelka-sport') => {
    if (!canAccessEntity(session, 'mikro-kropelka')) {
      appendAudit({
        actorType: 'access_code',
        actorLabel: session.label,
        codeId: session.codeId,
        entityId: 'mikro-kropelka',
        moduleId: 'entity-hub',
        endpoint: `/api/v1/apps/${appId}`,
        method: 'GET',
        action: `Cross-entity app tab denied (${appId})`,
        permissionChecked: 'read',
        outcome: 'DENY',
        reason: `Parent entity "mikro-kropelka" outside allowed scope [${session.allowedEntities.join(', ')}]`,
        sessionFingerprint: 'fp_browser_session',
      });
      showToast(tx(locale, 'App isolated — outside code scope.', 'Aplikacja poza zakresem aktywnego kodu.'));
      return;
    }
    setFocusedEntityTab('mikro-kropelka');
    setFocusedSportAppId(appId);
    setEntityScope('mikro-kropelka');
    setActiveModule('entity-hub');
    setMobileNavOpen(false);
  };

  const handleSyncApp = (app: RegisteredApp) => {
    const now = new Date().toISOString();
    const nextRecords = app.recordsExchanged24h + 12;
    setState((prev) => ({
      ...prev,
      apps: prev.apps.map((a) =>
        a.id === app.id
          ? { ...a, status: 'connected', lastSyncAt: now, recordsExchanged24h: nextRecords }
          : a,
      ),
    }));
    if (verifiedUid) {
      runCloudTask(updateRegisteredAppSyncInCloud(app.id, now, nextRecords));
    }
    appendAudit({
      actorType: session.mode,
      actorLabel: session.label,
      codeId: session.codeId,
      entityId: app.entityId,
      moduleId: 'apps',
      endpoint: '/api/v1/apps/webhooks/test',
      method: 'POST',
      action: `Verified HMAC webhook handshake for "${app.name}" (+12 records)`,
      permissionChecked: 'write',
      outcome: 'ALLOW',
      reason: 'HTTP 200 OK sync completed',
      sessionFingerprint: 'fp_browser_session',
    });
    showToast(`${app.name}: ${tx(locale, 'Webhook synced', 'Zsynchronizowano webhook')}`);
  };

  const handleUpdateChannelStatus = (
    productId: string,
    channelId: ChannelId,
    nextStatus: PublicationStatus,
  ) => {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return;
    const elig = evaluateEligibility(prod, channelId);
    if (nextStatus === 'published' && !elig.allowed) {
      showToast(locale === 'pl' ? elig.reasonPl : elig.reasonEn);
      return;
    }
    if (nextStatus === 'published' && getSellableStock(prod) <= 0) {
      showToast(
        tx(
          locale,
          `${prod.sku}: Out-Of-Stock (sellable = 0). Restock WMS before publishing to ${channelId.toUpperCase()}.`,
          `${prod.sku}: Brak stanu magazynowego (OOS = 0). Uzupełnij stan przed publikacją w ${channelId.toUpperCase()}.`,
        ),
      );
      return;
    }
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id !== productId
          ? p
          : {
              ...p,
              updatedAt: now,
              channelStates: {
                ...p.channelStates,
                [channelId]: {
                  ...p.channelStates[channelId],
                  status: nextStatus,
                  lastSyncedAt:
                    nextStatus === 'published' ? now : p.channelStates[channelId].lastSyncedAt,
                  externalListingId:
                    nextStatus === 'published' && !p.channelStates[channelId].externalListingId
                      ? `${channelId.toUpperCase()}-${Date.now().toString().slice(-6)}`
                      : p.channelStates[channelId].externalListingId,
                },
              },
            },
      ),
    }));
    appendAudit({
      actorType: session.mode,
      actorLabel: session.label,
      codeId: session.codeId,
      entityId: prod.entityId,
      moduleId: 'syndication',
      endpoint: `/api/v1/syndication/channels/${channelId}/publish`,
      method: 'POST',
      action: `Set ${prod.sku} on ${channelId.toUpperCase()} to ${nextStatus}`,
      permissionChecked: nextStatus === 'published' ? 'approve' : 'write',
      outcome: 'ALLOW',
      reason: `Eligibility gate ${elig.ruleId}`,
      sessionFingerprint: 'fp_browser_session',
    });
    showToast(`${prod.sku} → ${channelId.toUpperCase()}: ${nextStatus}`);
  };

  const handleQueueOutbox = (
    item: Omit<OutboxDispatch, 'id' | 'createdAt' | 'dispatchedAt' | 'trackingCode'>,
  ) => {
    const now = new Date().toISOString();
    const trackingCode = `MTC-OUT-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const record: OutboxDispatch = {
      ...item,
      id: `out-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      trackingCode,
      createdAt: now,
      dispatchedAt: null,
    };
    setState((prev) => ({ ...prev, outbox: [record, ...prev.outbox] }));
    appendAudit({
      actorType: session.mode,
      actorLabel: session.label,
      codeId: session.codeId,
      entityId: item.entityId,
      moduleId: 'ai-brain',
      endpoint: `/api/v1/ai/chief/outbox/${item.type}`,
      method: 'POST',
      action: `Queued dispatch "${item.subject}" → ${item.recipientName} (${trackingCode})`,
      permissionChecked: 'write',
      outcome: 'ALLOW',
      reason: `Prepared by agent "${item.preparedByAgent}"`,
      sessionFingerprint: 'fp_browser_session',
    });
    showToast(
      `${tx(locale, 'Queued in Chief Agent:', 'Dodano do kolejki Agenta Głównego:')} ${trackingCode}`,
    );
  };

  const activateCodeRecord = (found: AccessCodeRecord): { ok: boolean; message: string } => {
    const eff = computeEffectiveCodeStatus(found);
    if (eff !== 'active') {
      appendAudit({
        actorType: 'access_code',
        actorLabel: found.label,
        codeId: found.id,
        entityId: found.allowAllEntities ? 'all' : found.entityScopes[0] ?? 'all',
        moduleId: 'rbac',
        endpoint: '/api/v1/rbac/codes/redeem',
        method: 'POST',
        action: `Blocked login attempt using ${eff} code`,
        permissionChecked: 'read',
        outcome: 'DENY',
        reason: `Code status is "${eff}"`,
        sessionFingerprint: 'fp_browser_session',
      });
      return {
        ok: false,
        message: tx(
          locale,
          `DENY — Code "${found.label}" is ${eff.toUpperCase()}. Attempt logged.`,
          `ODMOWA — Kod „${found.label}” ma status ${eff.toUpperCase()}. Próba zapisana w audycie.`,
        ),
      };
    }

    const nowIso = new Date().toISOString();
    const nextUseCount = found.useCount + 1;
    setState((prev) => ({
      ...prev,
      codes: prev.codes.map((c) =>
        c.id === found.id ? { ...c, useCount: nextUseCount, lastUsedAt: nowIso } : c,
      ),
    }));
    if (verifiedUid) {
      runCloudTask(updateAccessCodeUsageInCloud(found.id, nextUseCount, nowIso));
    }

    const nextSession = createSessionFromCode(found);
    setSession(nextSession);
    const nextEntity: EntityScope = nextSession.allowAllEntities
      ? 'all'
      : nextSession.allowedEntities[0] ?? 'dillocrocodillo';
    setEntityScope(nextEntity);

    if (!hasModulePermission(nextSession, activeModule, 'read')) {
      const firstAllowed = (
        ['patterns', 'fleet', 'syndication', 'finance', 'apps', 'catalog', 'orders', 'overview'] as ModuleId[]
      ).find((m) => hasModulePermission(nextSession, m, 'read'));
      setActiveModule(firstAllowed ?? 'overview');
    }

    appendAudit({
      actorType: 'access_code',
      actorLabel: found.label,
      codeId: found.id,
      entityId: nextEntity,
      moduleId: 'rbac',
      endpoint: '/api/v1/rbac/codes/redeem',
      method: 'POST',
      action: `Unlocked scoped RBAC session for ${found.partnerOrHolder}`,
      permissionChecked: 'read',
      outcome: 'ALLOW',
      reason: `Active ${found.type} code (${nextUseCount}${found.maxUses ? `/${found.maxUses}` : ''} uses)`,
      sessionFingerprint: 'fp_browser_session',
    });

    showToast(`${tx(locale, 'Scoped session active:', 'Aktywna sesja kodu:')} ${found.label}`);
    return {
      ok: true,
      message: tx(
        locale,
        `ALLOW — Session locked to "${found.label}" (${nextSession.allowAllEntities ? 'all entities' : nextSession.allowedEntities.join(', ')}).`,
        `DOSTĘP PRZYZNANY — Sesja ograniczona do „${found.label}”.`,
      ),
    };
  };

  const handleRedeemCodeString = (raw: string): { ok: boolean; message: string } => {
    const cleaned = raw.trim().toUpperCase();
    if (!cleaned) {
      return { ok: false, message: tx(locale, 'Enter an access code first.', 'Wpisz kod dostępu.') };
    }
    const found = state.codes.find(
      (c) => c.secretCode && c.secretCode.toUpperCase() === cleaned,
    );
    if (!found) {
      // Async SHA-256 verification fallback for cloud-synced hash-only codes
      const hasHashOnlyCodes = state.codes.some((c) => !c.secretCode && c.codeHash.length === 64);
      if (hasHashOnlyCodes) {
        void sha256Hex(cleaned).then((digest) => {
          const matchByHash = state.codes.find(
            (c) => !c.secretCode && c.codeHash.toLowerCase() === digest.toLowerCase(),
          );
          if (matchByHash) {
            activateCodeRecord(matchByHash);
          } else {
            appendAudit({
              actorType: 'access_code',
              actorLabel: 'Unknown Presenter',
              codeId: null,
              entityId: 'all',
              moduleId: 'rbac',
              endpoint: '/api/v1/rbac/codes/redeem',
              method: 'POST',
              action: `Rejected unrecognized access code (${cleaned.slice(0, 12)}…)`,
              permissionChecked: 'read',
              outcome: 'DENY',
              reason: 'SHA-256 digest lookup returned no matching key',
              sessionFingerprint: 'fp_browser_session',
            });
          }
        });
        return {
          ok: false,
          message: tx(
            locale,
            'Verifying SHA-256 digest against cloud vault…',
            'Weryfikacja skrótu SHA-256 w bazie chmurowej…',
          ),
        };
      }

      appendAudit({
        actorType: 'access_code',
        actorLabel: 'Unknown Presenter',
        codeId: null,
        entityId: 'all',
        moduleId: 'rbac',
        endpoint: '/api/v1/rbac/codes/redeem',
        method: 'POST',
        action: `Rejected unrecognized access code (${cleaned.slice(0, 12)}…)`,
        permissionChecked: 'read',
        outcome: 'DENY',
        reason: 'SHA-256 digest lookup returned no matching key',
        sessionFingerprint: 'fp_browser_session',
      });
      return { ok: false, message: tx(locale, 'DENY — Invalid access code. Logged to audit trail.', 'ODMOWA — Nieprawidłowy kod dostępu. Zapisano w audycie.') };
    }

    return activateCodeRecord(found);
  };

  const handleExitSandbox = () => {
    appendAudit({
      actorType: 'master_admin',
      actorLabel: 'Master Administrator',
      codeId: session.codeId,
      entityId: 'all',
      moduleId: 'rbac',
      endpoint: '/api/v1/rbac/session/restore-admin',
      method: 'POST',
      action: `Exited scoped sandbox (${session.label}) back to Master Admin`,
      permissionChecked: 'admin',
      outcome: 'ALLOW',
      reason: 'Root admin session restored',
      sessionFingerprint: 'fp_root_console',
    });
    setSession(createMasterAdminSession());
    setEntityScope('all');
    if (!firebaseUser) {
      setRbacUnlocked(false);
      showToast(tx(locale, 'Signed out of RBAC session.', 'Wylogowano z sesji kodu RBAC.'));
      return;
    }
    showToast(tx(locale, 'Master Administrator session restored.', 'Przywrócono pełny dostęp Administratora.'));
  };

  const handleLoginWithCode = async (raw: string): Promise<{ ok: boolean; message: string }> => {
    const cleaned = raw.trim().toUpperCase();
    if (!cleaned) {
      return { ok: false, message: tx(locale, 'Enter an access code first.', 'Wpisz kod dostępu.') };
    }
    const found = state.codes.find(
      (c) => c.secretCode && c.secretCode.toUpperCase() === cleaned,
    );
    if (found) {
      const result = activateCodeRecord(found);
      if (result.ok) setRbacUnlocked(true);
      return result;
    }
    const hasHashOnlyCodes = state.codes.some((c) => !c.secretCode && c.codeHash.length === 64);
    if (hasHashOnlyCodes) {
      const digest = await sha256Hex(cleaned);
      const matchByHash = state.codes.find(
        (c) => !c.secretCode && c.codeHash.toLowerCase() === digest.toLowerCase(),
      );
      if (matchByHash) {
        const result = activateCodeRecord(matchByHash);
        if (result.ok) setRbacUnlocked(true);
        return result;
      }
    }
    appendAudit({
      actorType: 'access_code',
      actorLabel: 'Unknown Presenter',
      codeId: null,
      entityId: 'all',
      moduleId: 'rbac',
      endpoint: '/api/v1/rbac/codes/redeem',
      method: 'POST',
      action: `Rejected unrecognized access code (${cleaned.slice(0, 12)}…)`,
      permissionChecked: 'read',
      outcome: 'DENY',
      reason: 'SHA-256 digest lookup returned no matching key',
      sessionFingerprint: 'fp_browser_session',
    });
    return {
      ok: false,
      message: tx(
        locale,
        'DENY — Invalid access code. Logged to audit trail.',
        'ODMOWA — Nieprawidłowy kod dostępu. Zapisano w audycie.',
      ),
    };
  };

  const handleEnterGuestDemo = () => {
    setSession({
      mode: 'access_code',
      label: tx(locale, 'Guest / Demo Mode', 'Gość / Tryb demo'),
      holder: tx(locale, 'Guest Preview', 'Podgląd gościa'),
      codeId: 'guest-demo',
      codeType: 'temporary',
      allowedEntities: state.entities.map((e) => e.id),
      allowAllEntities: true,
      linkedAppIds: ['*'],
      modulePermissions: {
        ...emptyPermissions(),
        overview: 'read',
        'entity-hub': 'read',
        apps: 'read',
        syndication: 'read',
        catalog: 'read',
        orders: 'read',
        'law-supervisor': 'read',
        'developer-agent': 'read',
        'git-agent': 'read',
      },
      endpointBindings: ['/api/v1/**'],
      allowedMethods: ['GET'],
      expiresAt: null,
      startedAt: new Date().toISOString(),
    });
    setEntityScope('all');
    setRbacUnlocked(true);
    appendAudit({
      actorType: 'access_code',
      actorLabel: 'Guest / Demo',
      codeId: 'guest-demo',
      entityId: 'all',
      moduleId: 'overview',
      endpoint: '/api/v1/auth/guest-demo',
      method: 'POST',
      action: 'Entered read-only Guest / Demo mode from login screen',
      permissionChecked: 'read',
      outcome: 'ALLOW',
      reason: 'User clicked Wejdź jako gość / Tryb demo',
      sessionFingerprint: 'fp_browser_session',
    });
    showToast(tx(locale, 'Entered Guest / Demo mode (read-only).', 'Wejście w tryb gość / demo (podgląd).'));
  };

  const handleResetDemo = () => {
    pushUndoSnapshot(tx(locale, 'Reset demo workspace', 'Reset danych demo'));
    const resetState = buildFreshState();
    localStorage.removeItem(STORAGE_KEY);
    setState(resetState);
    setSession(createMasterAdminSession());
    setEntityScope('all');
    setFocusedEntityTab('ghost-drive');
    setFocusedSportAppId(null);
    setActiveAiAgent('chief');
    showToast(tx(locale, 'Demo workspace reset to initial snapshot.', 'Przywrócono dane początkowe ekosystemu.'));
  };

  const unreadNotifs = state.notifications.filter((n) => !n.read).length;
  const visibleEntities = state.entities.filter((e) =>
    session.allowAllEntities ? true : session.allowedEntities.includes(e.id),
  );
  const sidebarSportApps: {
    id: 'app-mk-ai-sport' | 'app-kropelka-sport';
    name: string;
    code: 'MKS' | 'KGS';
    accentHex: string;
  }[] = visibleEntities.some((e) => e.id === 'mikro-kropelka')
    ? [
        { id: 'app-mk-ai-sport', name: 'MK AI SPORT', code: 'MKS', accentHex: '#2563EB' },
        {
          id: 'app-kropelka-sport',
          name: 'MTC KROPELKA – Global Sport',
          code: 'KGS',
          accentHex: '#0284C7',
        },
      ]
    : [];
  const totalSidebarWorkspaces = visibleEntities.length + sidebarSportApps.length;
  const activeHubEntity =
    state.entities.find((e) => e.id === (entityScope === 'all' ? focusedEntityTab : entityScope)) ??
    visibleEntities[0] ??
    state.entities[0];
  const activeSportAppLabel =
    focusedSportAppId === 'app-mk-ai-sport'
      ? 'MK AI SPORT'
      : focusedSportAppId === 'app-kropelka-sport'
        ? 'MTC KROPELKA – Global Sport'
        : null;
  const currentEntityName =
    activeModule === 'entity-hub' && activeSportAppLabel
      ? activeSportAppLabel
      : activeModule === 'entity-hub'
        ? activeHubEntity.name
        : entityScope === 'all'
          ? tx(locale, 'All 7 Workspaces', 'Wszystkie (7)')
          : activeSportAppLabel ??
            state.entities.find((e) => e.id === entityScope)?.name ??
            entityScope;

  if (!firebaseUser && !rbacUnlocked) {
    return (
      <LoginScreen
        locale={locale}
        onChangeLocale={(next) => setLocale(next)}
        authReady={authReady}
        cloudBusy={cloudBusy}
        cloudError={cloudError}
        onEnterGuestDemo={handleEnterGuestDemo}
        onRedeemCode={handleLoginWithCode}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/45 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col transition-transform duration-200 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand */}
        <div className="h-14 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            MTC Control
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 text-slate-500"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Entity & App Switcher (7 total: 5 Entities + 2 Dedicated Sport Apps) */}
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
          <label
            htmlFor="entity-switcher"
            className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1"
          >
            {tx(
              locale,
              `Entity / App Scope (${totalSidebarWorkspaces})`,
              `Podmiot / Aplikacja (${totalSidebarWorkspaces})`,
            )}
          </label>
          <select
            id="entity-switcher"
            value={focusedSportAppId ? `app:${focusedSportAppId}` : entityScope}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'app:app-mk-ai-sport' || val === 'app:app-kropelka-sport') {
                const appId = val.replace('app:', '') as 'app-mk-ai-sport' | 'app-kropelka-sport';
                if (activeModule === 'accounting') {
                  handleNavigate('accounting', appId);
                  setFocusedSportAppId(appId);
                } else {
                  handleOpenSportApp(appId);
                }
              } else {
                handleSelectEntity(val as EntityScope);
              }
            }}
            className="w-full px-2.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            {session.allowAllEntities && (
              <option value="all">
                {tx(
                  locale,
                  `All ${totalSidebarWorkspaces} (5 Entities + 2 Apps)`,
                  `Wszystkie ${totalSidebarWorkspaces} (5 podmiotów + 2 apki)`,
                )}
              </option>
            )}
            <optgroup label={tx(locale, `Entities (${visibleEntities.length})`, `Podmioty (${visibleEntities.length})`)}>
              {visibleEntities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.name}
                </option>
              ))}
            </optgroup>
            {sidebarSportApps.length > 0 && (
              <optgroup label={tx(locale, `Dedicated Apps (${sidebarSportApps.length})`, `Aplikacje wydzielone (${sidebarSportApps.length})`)}>
                {sidebarSportApps.map((sp) => (
                  <option key={sp.id} value={`app:${sp.id}`}>
                    {sp.name} ({sp.code})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-5" aria-label="Primary">
          {NAV_GROUPS.map((group, groupIdx) => (
            <div key={group.labelEn} className="space-y-5">
              <div className="space-y-0.5">
                <div className="px-2.5 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  {tx(locale, group.labelEn, group.labelPl)}
                </div>
                {group.items.map(({ id, icon: Icon }) => {
                  const allowed = hasModulePermission(session, id, 'read');
                  const active = activeModule === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNavigate(id)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-blue-700 text-white'
                          : allowed
                            ? 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                            : 'text-slate-400 dark:text-slate-600 cursor-not-allowed'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{MODULE_LABELS[id][locale]}</span>
                      </span>
                      {!allowed && <Lock className="w-3 h-3 shrink-0 opacity-70" />}
                    </button>
                  );
                })}
              </div>

              {groupIdx === 0 && (
                <div className="space-y-0.5">
                  <div className="px-2.5 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500 flex items-center justify-between">
                    <span>{tx(locale, 'Entities & Apps', 'Podmioty i aplikacje')}</span>
                    <span className="font-mono tabular-nums">{totalSidebarWorkspaces}</span>
                  </div>
                  {visibleEntities.map((ent) => {
                    const active =
                      activeModule === 'entity-hub' &&
                      !focusedSportAppId &&
                      activeHubEntity.id === ent.id;
                    return (
                      <button
                        key={ent.id}
                        type="button"
                        onClick={() => handleOpenEntityTab(ent.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 truncate">
                          <span
                            className="w-2 h-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: active ? '#ffffff' : ent.accentHex }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{ent.name}</span>
                        </span>
                      </button>
                    );
                  })}
                  {sidebarSportApps.map((sp) => {
                    const active =
                      activeModule === 'entity-hub' && focusedSportAppId === sp.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => handleOpenSportApp(sp.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 truncate">
                          <span
                            className="w-2 h-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: active ? '#ffffff' : sp.accentHex }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{sp.name}</span>
                        </span>
                        <span
                          className={`font-mono text-[10px] shrink-0 ${
                            active ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {sp.code}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer Controls */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs shrink-0">
          {/* Cloud Auth & Firestore Sync */}
          <div className="pb-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
            {!authReady ? (
              <div className="px-1 text-[11px] text-slate-400 dark:text-slate-500">
                {tx(locale, 'Checking cloud auth…', 'Sprawdzanie sesji chmury…')}
              </div>
            ) : firebaseUser ? (
              <>
                <div className="px-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {firebaseUser.displayName ?? tx(locale, 'Cloud Account', 'Konto chmury')}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono mt-0.5">
                    {firebaseUser.email}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {!cloudSeeded && firebaseUser.emailVerified && (
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={() => void handleSeedCloud()}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/70 disabled:opacity-50"
                    >
                      <Database className="w-3 h-3 shrink-0" />
                      {tx(locale, 'Seed cloud', 'Zasil bazę')}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={cloudBusy || !firebaseUser.emailVerified}
                    onClick={() => void syncCloudWorkspace(firebaseUser, true)}
                    className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                    title={tx(locale, 'Refresh from Firestore', 'Odśwież z Firestore')}
                  >
                    <RefreshCw className={`w-3 h-3 ${cloudBusy ? 'animate-spin' : ''}`} />
                    {tx(locale, 'Sync', 'Sync')}
                  </button>
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void handleGoogleSignOut()}
                    className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                    title={tx(locale, 'Sign out', 'Wyloguj')}
                  >
                    <LogOut className="w-3 h-3" />
                    {tx(locale, 'Out', 'Wyjdź')}
                  </button>
                </div>
              </>
            ) : rbacUnlocked ? (
              <button
                type="button"
                onClick={handleExitSandbox}
                className="w-full inline-flex items-center justify-center gap-2 px-2.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                {tx(locale, 'Sign out', 'Wyloguj')}
              </button>
            ) : (
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full inline-flex items-center justify-center gap-2 px-2.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                {tx(locale, 'Sign in with Google', 'Zaloguj przez Google')}
              </button>
            )}
          </div>

          <div className="px-1">
            <div className="font-medium text-slate-900 dark:text-white truncate">{session.label}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {session.mode === 'master_admin'
                ? tx(locale, 'Full root permissions', 'Pełne uprawnienia')
                : `${session.codeType} · ${session.allowedEntities.length} ${tx(locale, 'entity', 'podmiot')}`}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="locale-switcher"
              className="sr-only"
            >
              {tx(locale, 'Language', 'Język interfejsu')}
            </label>
            <div className="relative flex-1 min-w-0 flex items-center">
              <Globe
                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-2 pointer-events-none"
                aria-hidden="true"
              />
              <select
                id="locale-switcher"
                value={locale}
                onChange={(e) => {
                  const nextLoc = e.target.value as Locale;
                  setLocale(nextLoc);
                  appendAudit({
                    actorType: session.mode,
                    actorLabel: session.label,
                    codeId: session.codeId,
                    entityId: entityScope,
                    moduleId: activeModule,
                    endpoint: '/api/v1/settings/locale',
                    method: 'PATCH',
                    action: `Settings change: locale ${locale} → ${nextLoc}`,
                    permissionChecked: 'read',
                    outcome: 'ALLOW',
                    reason: 'Operator updated UI language preference',
                    sessionFingerprint: 'fp_browser_session',
                  });
                }}
                aria-label={tx(locale, 'Language', 'Język interfejsu')}
                className="w-full pl-7 pr-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white cursor-pointer"
              >
                {SUPPORTED_LOCALES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.shortLabel} · {item.nativeName}
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setDark((d) => {
                    const nextDark = !d;
                    appendAudit({
                      actorType: session.mode,
                      actorLabel: session.label,
                      codeId: session.codeId,
                      entityId: entityScope,
                      moduleId: activeModule,
                      endpoint: '/api/v1/settings/theme',
                      method: 'PATCH',
                      action: `Settings change: theme → ${nextDark ? 'dark' : 'light'}`,
                      permissionChecked: 'read',
                      outcome: 'ALLOW',
                      reason: 'Operator toggled interface theme',
                      sessionFingerprint: 'fp_browser_session',
                    });
                    return nextDark;
                  });
                }}
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Toggle color theme"
                title={dark ? 'Light mode' : 'Dark mode'}
              >
                {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleResetDemo}
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Reset demo state"
                title={tx(locale, 'Reset demo snapshot', 'Resetuj dane demo')}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="pt-1 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
            <Sparkles className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate" title="EU AI Act (UE 2024/1689) Art. 50">
              {tx(locale, 'Co-created with AI · Art. 50', 'Tworzone razem z AI · Art. 50')}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Back/Undo + Breadcrumb trail left — compact action right */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 text-xs sm:text-sm">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 dark:text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="inline-flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={navHistory.length === 0}
                onClick={handleGoBack}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                title={tx(locale, 'Go back to previous view', 'Wstecz do poprzedniego widoku')}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tx(locale, 'Back', 'Wstecz')}</span>
              </button>
              <button
                type="button"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                title={
                  undoStack[0]
                    ? `${tx(locale, 'Undo:', 'Cofnij:')} ${undoStack[0].label}`
                    : tx(locale, 'Nothing to undo', 'Brak czynności do cofnięcia')
                }
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tx(locale, 'Undo', 'Cofnij')}</span>
              </button>
            </div>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-slate-500 dark:text-slate-400 truncate">
              <span className="hidden md:inline whitespace-nowrap">MTC OS</span>
              <span className="hidden md:inline" aria-hidden="true">/</span>
              <span className="truncate">{currentEntityName}</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 dark:text-white truncate">
                {MODULE_LABELS[activeModule][locale]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {hasModulePermission(session, 'ai-chat', 'read') && (
              <button
                type="button"
                onClick={() => setChatDrawerOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  chatDrawerOpen || activeModule === 'ai-chat'
                    ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tx(locale, 'AI Chat', 'Czat AI')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">
                  {unreadNotifs}
                </span>
              )}
            </button>

            {session.mode === 'access_code' ? (
              <button
                type="button"
                onClick={handleExitSandbox}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                {tx(locale, 'Exit code', 'Wyjdź z kodu')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('rbac', 'login')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {tx(locale, 'Enter code', 'Wejście kodem')}
              </button>
            )}
          </div>
        </header>

        {/* Top Hosted App Strip: MTC OS + 9 Core Apps (Direct AI Editor & GitHub Hosting Links) */}
        <div className="px-4 sm:px-6 lg:px-8 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 pr-1.5 whitespace-nowrap shrink-0">
            {tx(locale, 'Apps & AI Editor:', 'Aplikacje (Edytor AI):')}
          </span>
          <button
            type="button"
            onClick={() =>
              setEditingApp({
                id: 'app-mtc-webnode',
                name: 'MTC OS Portal',
                slug: 'mtc-webnode',
                webnodeUrl: 'https://www.mtc-grupa.webnode.page',
              })
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 hover:bg-blue-100 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3 h-3" />
            MTC OS
          </button>
          {state.apps.slice(0, 9).map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setEditingApp(a)}
              title={`${tx(locale, 'Open AI Editor for', 'Otwórz Edytor AI dla')} ${a.name}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-700 dark:hover:text-blue-300 whitespace-nowrap shrink-0 transition-colors"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  a.status === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {a.name.replace(' (Webnode)', '').replace(' – Global Sport', ' Sport')}
            </button>
          ))}
        </div>

        {/* Active RBAC Sandbox Scope Strip */}
        {session.mode === 'access_code' && (
          <div className="px-4 sm:px-6 lg:px-8 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold">{tx(locale, 'RBAC Scoped Session:', 'Aktywna sesja kodu:')}</span>{' '}
              {session.label} ({session.holder}) · {session.codeType} ·{' '}
              {session.expiresAt ? `exp ${session.expiresAt.slice(0, 10)}` : 'no TTL'} ·{' '}
              <span className="font-mono">{session.allowedMethods.join('/')}</span>
            </div>
            <button
              type="button"
              onClick={handleExitSandbox}
              className="font-semibold underline whitespace-nowrap"
            >
              {tx(locale, 'Restore Master Admin', 'Przywróć Administratora')}
            </button>
          </div>
        )}

        {/* Cloud Sync / Firestore Error Notice */}
        {cloudError && (
          <div
            role="alert"
            className="px-4 sm:px-6 lg:px-8 py-2.5 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 text-xs text-red-900 dark:text-red-200 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-700 dark:text-red-400" />
              <span className="truncate font-mono">{cloudError}</span>
              {cloudError.toLowerCase().includes('resource-exhausted') && (
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/usage/details`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-sans font-semibold whitespace-nowrap"
                >
                  {tx(locale, 'Open quota details', 'Sprawdź limity')}
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCloudError(null)}
              className="p-0.5 text-red-700 dark:text-red-300 hover:opacity-80"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-[1480px] w-full mx-auto">
          {activeModule === 'overview' && (
            <OverviewView
              locale={locale}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              apps={state.apps}
              codes={state.codes}
              products={state.products}
              orders={state.orders}
              auditLog={state.auditLog}
              ledgerEntries={state.ledgerEntries}
              invoices={state.invoices}
              onSelectEntity={handleSelectEntity}
              onOpenSportApp={handleOpenSportApp}
              onNavigate={handleNavigate}
              onQuickEnterCode={(code) => activateCodeRecord(code)}
              onOpenAiEditor={(appTarget) => setEditingApp(appTarget)}
            />
          )}

          {activeModule === 'ai-brain' && (
            <AiBrainView
              locale={locale}
              activeAgent={activeAiAgent}
              onChangeAgent={setActiveAiAgent}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              products={state.products}
              sewingBatches={state.sewingBatches}
              zoos={state.zoos}
              grants={state.grants}
              partners={state.partners}
              campaigns={state.campaigns}
              leads={state.leads}
              outbox={state.outbox}
              runLogs={state.aiRuns}
              onRecordRun={(log) => {
                setState((prev) => ({ ...prev, aiRuns: [log, ...prev.aiRuns].slice(0, 40) }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: `${session.label} · AI(${log.agentId})`,
                  codeId: session.codeId,
                  entityId: log.entityId,
                  moduleId: 'ai-brain',
                  endpoint: `/api/ai/agent/${log.agentId}`,
                  method: 'POST',
                  action: `Executed AI agent "${log.agentId}" (${log.grounded ? `${log.sources.length} grounded sources` : 'standard'})`,
                  permissionChecked: 'read',
                  outcome: 'ALLOW',
                  reason: `Model ${log.model}`,
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onAddGrant={(grant) => {
                setState((prev) => ({ ...prev, grants: [grant, ...prev.grants] }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: grant.entityScopes[0] ?? 'all',
                  moduleId: 'ai-brain',
                  endpoint: '/api/v1/ai/grants',
                  method: 'POST',
                  action: `Added funding program "${grant.code}" (${grant.institution})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `Category ${grant.category}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Program added:', 'Dodano program:')} ${grant.code}`);
              }}
              onUpdateGrant={(id, patch) => {
                setState((prev) => ({
                  ...prev,
                  grants: prev.grants.map((g) => (g.id === id ? { ...g, ...patch } : g)),
                }));
              }}
              onAddPartner={(partner) => {
                setState((prev) => ({ ...prev, partners: [partner, ...prev.partners] }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: partner.entityScopes[0] ?? 'all',
                  moduleId: 'ai-brain',
                  endpoint: '/api/v1/ai/partners',
                  method: 'POST',
                  action: `Added ${partner.track} partner "${partner.name}"`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `Fit score ${partner.fitScore}%`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Partner added:', 'Dodano partnera:')} ${partner.name}`);
              }}
              onUpdatePartnerStatus={(id, status) => {
                setState((prev) => ({
                  ...prev,
                  partners: prev.partners.map((p) =>
                    p.id === id ? { ...p, status, updatedAt: new Date().toISOString() } : p,
                  ),
                }));
                showToast(`${tx(locale, 'Partner status:', 'Status partnera:')} ${status}`);
              }}
              onAddCampaign={(campaign) => {
                setState((prev) => ({ ...prev, campaigns: [campaign, ...prev.campaigns] }));
                showToast(`${tx(locale, 'Campaign added:', 'Dodano kampanię:')} ${campaign.name}`);
              }}
              onToggleCampaignStatus={(id) => {
                setState((prev) => ({
                  ...prev,
                  campaigns: prev.campaigns.map((c) =>
                    c.id === id
                      ? { ...c, status: c.status === 'active' ? 'paused' : 'active' }
                      : c,
                  ),
                }));
              }}
              onPushCampaignToSocial={(post) => {
                setState((prev) => ({
                  ...prev,
                  socialPosts: [{ ...post, id: `soc-${Date.now().toString(36)}` }, ...prev.socialPosts],
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: post.entityId,
                  moduleId: 'social',
                  endpoint: '/api/v1/social/posts',
                  method: 'POST',
                  action: `Pushed AI partner ad copy to ${post.platform}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Generated by Partner Ads AI agent',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  tx(locale, 'Campaign pushed to Social Media queue.', 'Kreacja wysłana do kolejki Social Media.'),
                );
              }}
              onAddLead={(lead) => {
                setState((prev) => ({ ...prev, leads: [lead, ...prev.leads] }));
                showToast(`${tx(locale, 'Lead added:', 'Dodano leada:')} ${lead.companyName}`);
              }}
              onAdvanceLeadStatus={(id) => {
                const flow: ClientLead['status'][] = ['new', 'qualified', 'proposal_sent', 'won'];
                setState((prev) => ({
                  ...prev,
                  leads: prev.leads.map((l) => {
                    if (l.id !== id) return l;
                    const next = flow[Math.min(flow.length - 1, flow.indexOf(l.status) + 1)];
                    return { ...l, status: next };
                  }),
                }));
                showToast(tx(locale, 'Lead stage updated.', 'Zaktualizowano etap leada.'));
              }}
              onQueueOutbox={handleQueueOutbox}
              onApproveAndDispatchOutbox={(id) => {
                const target = state.outbox.find((o) => o.id === id);
                if (!target) return;
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  outbox: prev.outbox.map((o) =>
                    o.id === id ? { ...o, status: 'dispatched', dispatchedAt: now } : o,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: target.entityId,
                  moduleId: 'ai-brain',
                  endpoint: `/api/v1/ai/chief/outbox/${id}/dispatch`,
                  method: 'POST',
                  action: `Dispatched ${target.trackingCode} (${target.type}) → ${target.recipientName}`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: `Recipient ${target.recipientEmail}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Dispatched:', 'Wysłano:')} ${target.trackingCode}`);
              }}
              onApproveOfferChannel={(productId, channelId) =>
                handleUpdateChannelStatus(productId, channelId, 'published')
              }
              telemarketingQueue={state.telemarketingQueue}
              onAddTelemarketingTask={(task) => {
                const newTask: TelemarketingTask = {
                  ...task,
                  id: `tm-${Date.now().toString(36)}`,
                  requiresApproval: true,
                  status: 'awaiting_approval',
                  approvedBy: null,
                  approvedAt: null,
                  executedAt: null,
                  createdAt: new Date().toISOString(),
                };
                setState((prev) => ({
                  ...prev,
                  telemarketingQueue: [newTask, ...prev.telemarketingQueue],
                }));
                showToast(
                  tx(
                    locale,
                    'Telemarketing draft queued (locked pending approval).',
                    'Szkic telemarketingowy dodany (zablokowany do czasu akceptacji).',
                  ),
                );
              }}
              onToggleTelemarketingConsent={(id) => {
                setState((prev) => ({
                  ...prev,
                  telemarketingQueue: prev.telemarketingQueue.map((t) =>
                    t.id === id ? { ...t, consentVerified: !t.consentVerified } : t,
                  ),
                }));
              }}
              onApproveTelemarketingTask={(id) => {
                const target = state.telemarketingQueue.find((t) => t.id === id);
                if (!target) return;
                if (!target.consentVerified) {
                  showToast(
                    tx(
                      locale,
                      'Verify GDPR/RODO consent before approving.',
                      'Najpierw potwierdź zgodę RODO/UŚUDE przed akceptacją.',
                    ),
                  );
                  return;
                }
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  telemarketingQueue: prev.telemarketingQueue.map((t) =>
                    t.id === id
                      ? { ...t, status: 'approved_ready', approvedBy: session.label, approvedAt: now }
                      : t,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: target.entityId,
                  moduleId: 'ai-brain',
                  endpoint: `/api/v1/ai/telemarketing/${id}/approve`,
                  method: 'PATCH',
                  action: `Approved telemarketing task for ${target.companyName} (${target.channel})`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: 'GDPR/RODO consent verified and approved by operator',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(tx(locale, 'Task approved — ready for manual release.', 'Zadanie zaakceptowane.'));
              }}
              onRejectTelemarketingTask={(id) => {
                setState((prev) => ({
                  ...prev,
                  telemarketingQueue: prev.telemarketingQueue.map((t) =>
                    t.id === id ? { ...t, status: 'rejected' } : t,
                  ),
                }));
                showToast(tx(locale, 'Telemarketing task rejected.', 'Zadanie odrzucone.'));
              }}
              onExecuteTelemarketingTask={(id) => {
                const target = state.telemarketingQueue.find((t) => t.id === id);
                if (!target || target.status !== 'approved_ready' || !target.consentVerified) {
                  appendAudit({
                    actorType: session.mode,
                    actorLabel: session.label,
                    codeId: session.codeId,
                    entityId: target?.entityId ?? 'all',
                    moduleId: 'ai-brain',
                    endpoint: `/api/v1/ai/telemarketing/${id}/execute`,
                    method: 'POST',
                    action: 'Blocked unapproved telemarketing execution',
                    permissionChecked: 'approve',
                    outcome: 'DENY',
                    reason: 'Requires explicit approval and verified RODO consent',
                    sessionFingerprint: 'fp_browser_session',
                  });
                  showToast(
                    tx(
                      locale,
                      'Blocked: explicit approval and RODO consent required.',
                      'Zablokowano: wymagana akceptacja administratora i zgoda RODO.',
                    ),
                  );
                  return;
                }
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  telemarketingQueue: prev.telemarketingQueue.map((t) =>
                    t.id === id ? { ...t, status: 'executed', executedAt: now } : t,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: target.entityId,
                  moduleId: 'ai-brain',
                  endpoint: `/api/v1/ai/telemarketing/${id}/execute`,
                  method: 'POST',
                  action: `Executed approved ${target.channel} outreach → ${target.companyName}`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: `Approved by ${target.approvedBy ?? session.label}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(tx(locale, 'Outreach action logged.', 'Wykonano zatwierdzoną akcję telemarketingową.'));
              }}
              onAddZooInstitution={(zooInput) => {
                const newZoo: ZooInstitution = {
                  ...zooInput,
                  id: `zoo-${Date.now().toString(36)}`,
                  totalTransferredPln: 0,
                };
                setState((prev) => ({ ...prev, zoos: [newZoo, ...prev.zoos] }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'reptiles',
                  endpoint: '/api/v1/entities/dillocrocodillo/zoos',
                  method: 'POST',
                  action: `Registered institution "${newZoo.name}" (${newZoo.type})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `${newZoo.city}, ${newZoo.country}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Institution added:', 'Dodano instytucję:')} ${newZoo.name}`);
              }}
              acquisitionAgents={state.acquisitionAgents}
              onAddAcquisitionAgent={(agentInput) => {
                const created: CustomAcquisitionAgent = {
                  ...agentInput,
                  id: `acq-${Date.now().toString(36)}`,
                  leadsFound: 0,
                  partnersContacted: 0,
                  applicationsSent: 0,
                  lastRunAt: new Date().toISOString(),
                };
                setState((prev) => ({
                  ...prev,
                  acquisitionAgents: [created, ...prev.acquisitionAgents],
                }));
                showToast(`${tx(locale, 'Agent created:', 'Dodano agenta:')} ${created.name}`);
              }}
              onToggleAcquisitionAgent={(id) => {
                setState((prev) => ({
                  ...prev,
                  acquisitionAgents: prev.acquisitionAgents.map((a) =>
                    a.id === id ? { ...a, status: a.status === 'active' ? 'paused' : 'active' } : a,
                  ),
                }));
              }}
              managedAgents={state.managedAgents}
              onToggleManagedAgent={(id) => {
                setState((prev) => ({
                  ...prev,
                  managedAgents: prev.managedAgents.map((m) =>
                    m.id === id ? { ...m, status: m.status === 'active' ? 'paused' : 'active' } : m,
                  ),
                }));
              }}
              onRecordManagedAgentAudit={(id, summary) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  managedAgents: prev.managedAgents.map((m) =>
                    m.id === id
                      ? {
                          ...m,
                          tasksCompleted7d: m.tasksCompleted7d + 1,
                          lastAuditAt: now,
                          lastSummaryPl: summary,
                        }
                      : m,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'all',
                  moduleId: 'ai-brain',
                  endpoint: `/api/v1/ai/managers/${id}/audit`,
                  method: 'POST',
                  action: `Ran AI manager audit (${id})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: summary.slice(0, 120),
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
            />
          )}

          {activeModule === 'entity-hub' && (
            <EntityHubView
              locale={locale}
              session={session}
              entity={activeHubEntity}
              allEntities={visibleEntities}
              focusedSportAppId={focusedSportAppId}
              apps={state.apps}
              products={state.products}
              grants={state.grants}
              partners={state.partners}
              leads={state.leads}
              ledgerEntries={state.ledgerEntries}
              invoices={state.invoices}
              globalAgents={state.globalNetwork.agents}
              globalDocuments={state.globalNetwork.documents}
              globalPartners={state.globalNetwork.partners}
              onSwitchEntityTab={handleOpenEntityTab}
              onSelectSportApp={handleOpenSportApp}
              onUpdateEntityProfile={(id, patch) => {
                setState((prev) => ({
                  ...prev,
                  entities: prev.entities.map((e) => (e.id === id ? { ...e, ...patch } : e)),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: id,
                  moduleId: 'entity-hub',
                  endpoint: `/api/v1/entities/${id}/registry`,
                  method: 'PATCH',
                  action: `Updated business registry metadata for ${id}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `Fields: ${Object.keys(patch).join(', ')}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  tx(locale, 'Business registry updated.', 'Zaktualizowano bazę działalności podmiotu.'),
                );
              }}
              onNavigateModule={handleNavigate}
              onOpenAiAgent={(agentId, entityId) => {
                setActiveAiAgent(agentId);
                if (canAccessEntity(session, entityId)) {
                  setEntityScope(entityId);
                  setFocusedEntityTab(entityId);
                }
                handleNavigate('ai-brain');
              }}
              onSyncApp={handleSyncApp}
            />
          )}

          {activeModule === 'reptiles' && (
            <ReptileConservationView
              locale={locale}
              session={session}
              crocodiles={state.crocodiles}
              zoos={state.zoos}
              certificates={state.certificates}
              activeSubTab={reptileSubTab}
              onLogExamUpdate={(crocodileId, exam) => {
                const target = state.crocodiles.find((c) => c.id === crocodileId);
                if (!target) return;
                const now = new Date().toISOString();
                const nextVersion = target.cardVersion + 1;
                const newExam = { ...exam, id: `ex-${Date.now().toString(36)}` };
                const newHash = syncChecksumHex(
                  `${target.cardSerial}|v${nextVersion}|${exam.weightKg}|${exam.lengthCm}|${exam.waterTempC}|${exam.healthStatus}|${now}`,
                );
                setState((prev) => ({
                  ...prev,
                  crocodiles: prev.crocodiles.map((c) =>
                    c.id !== crocodileId
                      ? c
                      : {
                          ...c,
                          weightKg: exam.weightKg,
                          lengthCm: exam.lengthCm,
                          waterTempC: exam.waterTempC,
                          healthStatus: exam.healthStatus,
                          cardVersion: nextVersion,
                          verificationHash: newHash,
                          lastUpdatedAt: now,
                          examHistory: [newExam, ...c.examHistory],
                        },
                  ),
                  certificates: prev.certificates.map((cert) =>
                    cert.crocodileId === crocodileId
                      ? { ...cert, cardVersionSynced: nextVersion }
                      : cert,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'reptiles',
                  endpoint: `/api/v1/entities/dillocrocodillo/reptiles/${crocodileId}/exams`,
                  method: 'POST',
                  action: `Auto-updated digital card ${target.cardSerial} → v${nextVersion} (${exam.sourceType})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `${exam.weightKg}kg / ${exam.lengthCm}cm / ${exam.waterTempC}°C · linked certificates synced`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  `${target.name} (${target.cardSerial}): ${tx(locale, `Card updated to v${nextVersion}`, `Karta zaktualizowana do v${nextVersion}`)}`,
                );
              }}
              onIssueCertificate={({ crocodileId, guardianName, guardianEmail, supportMode }) => {
                const croc = state.crocodiles.find((c) => c.id === crocodileId);
                if (!croc) return null;
                const now = new Date().toISOString();
                const amountPln =
                  supportMode === 'card_purchase' ? croc.cardPricePln : croc.monthlySupportPln;
                const zooTransferPln = Number(((amountPln * croc.zooSharePct) / 100).toFixed(2));
                const seq = String(state.certificates.length + 1).padStart(4, '0');
                const certificateNo = `DILLO-GUARD-2026-${seq}`;
                const verificationHash = syncChecksumHex(
                  `${certificateNo}|${croc.cardSerial}|${guardianEmail}|${amountPln}|${now}`,
                );
                const newCert: GuardianCertificate = {
                  id: `cert-${Date.now().toString(36)}`,
                  certificateNo,
                  crocodileId: croc.id,
                  crocodileName: croc.name,
                  scientificName: croc.scientificName,
                  zooName: croc.zooName,
                  guardianName,
                  guardianEmail,
                  supportMode,
                  amountPln,
                  zooSharePct: croc.zooSharePct,
                  zooTransferPln,
                  issuedAt: now,
                  cardVersionSynced: croc.cardVersion,
                  verificationHash,
                  transferStatus: 'queued_for_zoo',
                };
                setState((prev) => ({
                  ...prev,
                  certificates: [newCert, ...prev.certificates],
                  crocodiles: prev.crocodiles.map((c) =>
                    c.id === croc.id ? { ...c, adoptedCount: c.adoptedCount + 1 } : c,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'reptiles',
                  endpoint: '/api/v1/entities/dillocrocodillo/certificates',
                  method: 'POST',
                  action: `Issued guardian certificate ${certificateNo} for ${guardianName} (${croc.name})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `Support ${amountPln} PLN · zoo share ${croc.zooSharePct}% (${zooTransferPln} PLN)`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Certificate issued:', 'Wystawiono certyfikat:')} ${certificateNo}`);
                return newCert;
              }}
              onMarkTransferSent={(certificateId) => {
                const cert = state.certificates.find((c) => c.id === certificateId);
                if (!cert || cert.transferStatus === 'transferred') return;
                const croc = state.crocodiles.find((c) => c.id === cert.crocodileId);
                setState((prev) => ({
                  ...prev,
                  certificates: prev.certificates.map((c) =>
                    c.id === certificateId ? { ...c, transferStatus: 'transferred' } : c,
                  ),
                  zoos: prev.zoos.map((z) =>
                    z.id === croc?.zooId || z.name === cert.zooName
                      ? { ...z, totalTransferredPln: z.totalTransferredPln + cert.zooTransferPln }
                      : z,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'reptiles',
                  endpoint: `/api/v1/entities/dillocrocodillo/transfers/${certificateId}`,
                  method: 'PATCH',
                  action: `Transferred ${cert.zooTransferPln} PLN to ${cert.zooName} (${cert.certificateNo})`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: `Conservation revenue share (${cert.zooSharePct}%) settled`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  `${tx(locale, 'Zoo payout recorded:', 'Zaksięgowano przelew dla ZOO:')} ${cert.zooTransferPln} PLN`,
                );
              }}
              onSendZooDigitizationRequest={(zoo) => {
                handleQueueOutbox({
                  type: 'zoo_digitization',
                  entityId: 'dillocrocodillo',
                  recipientName: zoo.name,
                  recipientEmail: zoo.contactEmail,
                  subject:
                    locale === 'pl'
                      ? `Wniosek DilloCrocodillo / MTC Grupa o dostęp do cyfryzacji i monitoringu gadów — ${zoo.name}`
                      : `DilloCrocodillo / MTC Group Request for Reptile Digitization & Monitoring Feed — ${zoo.name}`,
                  body:
                    locale === 'pl'
                      ? `Szanowna Dyrekcjo ${zoo.name} (${zoo.city}),\n\nW imieniu DilloCrocodillo (MicroTechCorpo / MTC Grupa) składamy formalny wniosek o objęcie gadów pozostających pod Państwa opieką programem cyfrowych kart adopcyjnych i monitoringu DilloCrocodillo Reptile Registry.\n\nProponowane warunki współpracy:\n- Podział przychodów: ${zoo.revenueSharePct}% środków z zakupu kart i miesięcznych patronatów przekazywane bezpośrednio do ${zoo.name}.\n- Zakres danych (API/feed ${zoo.apiFeedUrl}): anonimizowane parametry weterynaryjne (waga, długość, temperatura wody, status dobrostanu, nr CITES/mikrochip).\n- Każda aktualizacja badania automatycznie synchronizuje cyfrową kartę krokodyla oraz certyfikaty opiekunów (z weryfikowalnym skrótem SHA-256).\n\nProsimy o wyznaczenie osoby kontaktowej po stronie działu herpetologii.\nZ poważaniem,\nAgent Główny MTC Control / DilloCrocodillo`
                      : `Dear ${zoo.name} Leadership (${zoo.city}),\n\nOn behalf of DilloCrocodillo (MicroTechCorpo / MTC Group), we submit a formal request to integrate reptiles under your supervision into the DilloCrocodillo Reptile Registry.\n\nProposed terms:\n- Revenue share: ${zoo.revenueSharePct}% of every digital card purchase and monthly patronage remitted directly to ${zoo.name}.\n- Telemetry & vet feed (${zoo.apiFeedUrl}): CITES/microchip identifiers, weight, length, water temperature, and wellness status updates.\n- Every logged checkup automatically updates the digital crocodile card and linked SHA-256 guardian certificates.\n\nKind regards,\nChief Agent · MTC Control / DilloCrocodillo`,
                  preparedByAgent: 'chief',
                  status: 'awaiting_approval',
                });
                setActiveAiAgent('chief');
                setActiveModule('ai-brain');
              }}
              onToggleZooConnection={(zooId, nextConnected, nextStatus) => {
                const target = state.zoos.find((z) => z.id === zooId);
                if (!target) return;
                const resolvedStatus =
                  nextStatus ?? (nextConnected ? 'application_pending' : 'draft');
                setState((prev) => ({
                  ...prev,
                  zoos: prev.zoos.map((z) =>
                    z.id === zooId
                      ? {
                          ...z,
                          connectedToDillo: nextConnected,
                          agreementStatus: resolvedStatus,
                        }
                      : z,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'reptiles',
                  endpoint: `/api/v1/entities/dillocrocodillo/zoos/${zooId}/connection`,
                  method: 'PATCH',
                  action: `${nextConnected ? 'Plugged into' : 'Unplugged from'} DilloCrocodillo: ${target.name}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `agreementStatus=${resolvedStatus}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  nextConnected
                    ? `${target.name}: ${tx(locale, 'Plugged into DilloCrocodillo registry', 'Wpięto do rejestru DilloCrocodillo')}`
                    : `${target.name}: ${tx(locale, 'Unplugged from DilloCrocodillo', 'Odpięto z DilloCrocodillo')}`,
                );
              }}
              onAddZooInstitution={(zooInput) => {
                const id = `zoo-${Date.now().toString(36)}`;
                const newZoo: ZooInstitution = {
                  ...zooInput,
                  id,
                  monitoredReptiles: 0,
                  totalTransferredPln: 0,
                };
                setState((prev) => ({
                  ...prev,
                  zoos: [newZoo, ...prev.zoos],
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'reptiles',
                  endpoint: '/api/v1/entities/dillocrocodillo/zoos',
                  method: 'POST',
                  action: `Added central zoo/institute/foundation "${newZoo.name}" (${newZoo.type})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `connectedToDillo=${Boolean(newZoo.connectedToDillo)}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  `${newZoo.name}: ${tx(locale, 'Added to Central MTC OS Zoo Catalog', 'Dodano do katalogu ZOO i Fundacji w MTC OS')}`,
                );
              }}
              onSaveZooAgentDocument={({ zoo, docType, agentId, title, content, queueOutbox }) => {
                const now = new Date().toISOString();
                const docId = `doc-dillo-${Date.now().toString(36)}`;
                const num = String(state.globalNetwork.documents.length + 1).padStart(3, '0');
                const refCode = `DILLO-${new Date().getFullYear()}-${num}`;
                const outboxItem: OutboxDispatch | null = queueOutbox
                  ? {
                      id: `out-${Date.now().toString(36)}`,
                      type: 'zoo_digitization',
                      entityId: 'dillocrocodillo',
                      recipientName: zoo.name,
                      recipientEmail: zoo.contactEmail,
                      subject: title,
                      body: content,
                      preparedByAgent: 'chief',
                      status: 'awaiting_approval',
                      trackingCode: `MTC-DILLO-${Date.now().toString(36).toUpperCase().slice(-5)}`,
                      createdAt: now,
                      dispatchedAt: null,
                    }
                  : null;
                setState((prev) => ({
                  ...prev,
                  outbox: outboxItem ? [outboxItem, ...prev.outbox] : prev.outbox,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    documents: [
                      {
                        id: docId,
                        refCode,
                        agentId,
                        entityId: 'dillocrocodillo',
                        partnerId: zoo.id,
                        partnerName: zoo.name,
                        docType,
                        title,
                        content,
                        isBinding: false,
                        status: 'awaiting_approval',
                        outboxDispatchId: outboxItem?.id,
                        authorizedBy: null,
                        authorizedAt: null,
                        createdAt: now,
                        updatedAt: now,
                      },
                      ...prev.globalNetwork.documents,
                    ],
                  },
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'reptiles',
                  endpoint: '/api/v1/entities/dillocrocodillo/documents/draft',
                  method: 'POST',
                  action: `AI Agent "${agentId}" drafted ${docType} (${refCode}) for ${zoo.name}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: queueOutbox ? 'Saved to Global Network Documents + Chief Outbox' : 'Saved to Global Network Documents',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  `${refCode}: ${tx(locale, 'Draft saved in MTC OS Documents', 'Zapisano pismo / wniosek w Dokumentach MTC OS')}${queueOutbox ? ' + Outbox' : ''}`,
                );
              }}
              onAddCrocodile={(payload) => {
                const zoo = state.zoos.find((z) => z.id === payload.zooId);
                const now = new Date().toISOString();
                const seq = String(state.crocodiles.length + 1).padStart(3, '0');
                const cardSerial = `DILLO-CARD-${seq}`;
                const hash = syncChecksumHex(
                  `${cardSerial}|${payload.microchipId}|${payload.citesId}|v1|${now}`,
                );
                const accentByRarity = {
                  classic: '#15803D',
                  rare: '#0284C7',
                  guardian_elite: '#7C3AED',
                  genesis: '#B45309',
                } as const;
                const newCard: CrocodileCard = {
                  id: `croc-${Date.now().toString(36)}`,
                  cardSerial,
                  name: payload.name,
                  speciesCommonPl: payload.speciesCommonPl,
                  speciesCommonEn: payload.speciesCommonEn,
                  scientificName: payload.scientificName,
                  citesId: payload.citesId,
                  microchipId: payload.microchipId,
                  zooId: payload.zooId,
                  zooName: zoo?.name ?? 'Partner ZOO',
                  habitat: payload.habitat,
                  sex: payload.sex,
                  ageYears: payload.ageYears,
                  weightKg: payload.weightKg,
                  lengthCm: payload.lengthCm,
                  waterTempC: payload.waterTempC,
                  healthStatus: 'optimal',
                  cardPricePln: payload.cardPricePln,
                  monthlySupportPln: payload.monthlySupportPln,
                  zooSharePct: payload.zooSharePct,
                  availableSlots: payload.availableSlots,
                  adoptedCount: 0,
                  accentHex: accentByRarity[payload.rarityTier],
                  cardVersion: 1,
                  verificationHash: hash,
                  lastUpdatedAt: now,
                  rarityTier: payload.rarityTier,
                  autoGenerated: true,
                  editionLabel: `2026 ${payload.rarityTier.replace('_', ' ').toUpperCase()}`,
                  examHistory: [
                    {
                      id: `ex-${Date.now().toString(36)}`,
                      date: now.slice(0, 10),
                      veterinarian: payload.veterinarian,
                      institution: zoo?.name ?? 'Partner ZOO',
                      weightKg: payload.weightKg,
                      lengthCm: payload.lengthCm,
                      waterTempC: payload.waterTempC,
                      healthStatus: 'optimal',
                      note: payload.admissionNote,
                      sourceType: 'zoo_vet',
                    },
                  ],
                };
                setState((prev) => ({
                  ...prev,
                  crocodiles: [newCard, ...prev.crocodiles],
                  zoos: prev.zoos.map((z) =>
                    z.id === payload.zooId
                      ? { ...z, monitoredReptiles: z.monitoredReptiles + 1 }
                      : z,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'reptiles',
                  endpoint: '/api/v1/entities/dillocrocodillo/reptiles',
                  method: 'POST',
                  action: `Auto-generated digital collectible card ${cardSerial} (${newCard.name})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `Chip ${newCard.microchipId} · tier ${payload.rarityTier}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  `${tx(locale, 'Auto-card generated:', 'Wygenerowano kartę:')} ${cardSerial} (${newCard.name})`,
                );
              }}
              onOpenZooAgent={() => {
                setActiveAiAgent('zoo');
                handleNavigate('ai-brain', 'zoo');
              }}
              dilloMemes={state.dilloMemes}
              dilloQuota={state.dilloQuota}
              onSaveDilloMeme={(meme, consumePublishCredit) => {
                const todayKey = new Date().toISOString().slice(0, 10);
                setState((prev) => {
                  const baseQuota =
                    prev.dilloQuota.lastResetDateKey === todayKey
                      ? prev.dilloQuota
                      : { ...prev.dilloQuota, publishedTodayCount: 0, extraOneTimeCredits: 0, lastResetDateKey: todayKey };
                  return {
                    ...prev,
                    dilloMemes: [meme, ...prev.dilloMemes],
                    dilloQuota: consumePublishCredit
                      ? { ...baseQuota, publishedTodayCount: baseQuota.publishedTodayCount + 1 }
                      : baseQuota,
                  };
                });
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'reptiles',
                  endpoint: consumePublishCredit
                    ? '/api/v1/entities/dillocrocodillo/dillomem/publish'
                    : '/api/v1/entities/dillocrocodillo/dillomem/draft',
                  method: 'POST',
                  action: `${consumePublishCredit ? 'Published DilloMem' : 'Saved DilloMem draft'}: "${meme.title}" (${meme.category})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `Co-ownership ${meme.licenseHash.slice(0, 10)} · FLAG_SECURE=${session.mode !== 'master_admin'}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  consumePublishCredit
                    ? `Opublikowano DilloMem "${meme.title}" (${meme.publishedDestinations.join(', ')})`
                    : `Zapisano szkic DilloMem "${meme.title}" (0 z limitu publikacji)`,
                );
              }}
              onUpdateDilloMeme={(memeId, patch) => {
                setState((prev) => ({
                  ...prev,
                  dilloMemes: prev.dilloMemes.map((m) => (m.id === memeId ? { ...m, ...patch } : m)),
                }));
              }}
              onNotifyMemeCreatorSelected={(meme, royaltyPct, badge) => {
                const now = new Date().toISOString();
                const notif: NotificationItem = {
                  id: `notif-mcw-${Date.now().toString(36)}`,
                  timestamp: now,
                  entityId: 'dillocrocodillo',
                  severity: 'success',
                  titleEn: `MemCollectionWear Selection: ${meme.title}`,
                  titlePl: `Nominacja do MemCollectionWear: ${meme.title}`,
                  detailEn: `Creator @${meme.authorAlias} awarded "${badge}" (${royaltyPct}% royalty share). Ready for Marketplace apparel publish.`,
                  detailPl: `Autor @${meme.authorAlias} otrzymał odznakę „${badge}” (${royaltyPct}% tantiem). Projekt zakwalifikowany do kolekcji odzieżowej.`,
                  read: false,
                  targetModule: 'reptiles',
                };
                setState((prev) => ({
                  ...prev,
                  dilloMemes: prev.dilloMemes.map((m) =>
                    m.id === meme.id
                      ? {
                          ...m,
                          candidateForWear: true,
                          wearCollectionStatus: m.wearCollectionStatus === 'published_marketplace' ? 'published_marketplace' : 'candidate',
                          royaltyPct,
                          creatorBadge: badge,
                        }
                      : m,
                  ),
                  notifications: [notif, ...prev.notifications].slice(0, 50),
                }));
                showToast(`Powiadomiono twórcę @${meme.authorAlias} i oznaczono projekt do MemCollectionWear`);
              }}
              onUpgradeDilloQuota={(tierId: DilloMemTierId, billingCycle: '24h' | '30d' | 'free', addCredits?: number) => {
                setState((prev) => ({
                  ...prev,
                  dilloQuota: {
                    ...prev.dilloQuota,
                    tierId,
                    billingCycle,
                    extraOneTimeCredits: prev.dilloQuota.extraOneTimeCredits + (addCredits ?? 0),
                  },
                }));
                showToast(
                  addCredits
                    ? `Dokupiono +${addCredits} publikacji DilloMem (24h)`
                    : `Aktywowano pakiet DilloMem: ${tierId.toUpperCase()} (${billingCycle})`,
                );
              }}
              onPublishWearToMarketplace={(meme, product) => {
                const now = new Date().toISOString();
                const notif: NotificationItem = {
                  id: `notif-mcw-pub-${Date.now().toString(36)}`,
                  timestamp: now,
                  entityId: 'dillocrocodillo',
                  severity: 'success',
                  titleEn: `MemCollectionWear Published: ${product.sku}`,
                  titlePl: `MemCollectionWear w Marketplace: ${product.title}`,
                  detailEn: `Approved meme "${meme.title}" live in Marketplace & Syndication (OLX, Allegro, Temu, eBay, Amazon).`,
                  detailPl: `Zatwierdzony projekt „${meme.title}” opublikowany w Marketplace & Syndykacji (OLX, Allegro, Temu, eBay, Amazon) z separacją danych płatniczych.`,
                  read: false,
                  targetModule: 'syndication',
                };
                setState((prev) => ({
                  ...prev,
                  products: [product, ...prev.products],
                  dilloMemes: prev.dilloMemes.map((m) =>
                    m.id === meme.id
                      ? {
                          ...m,
                          candidateForWear: true,
                          wearCollectionStatus: 'published_marketplace',
                          linkedMarketplaceProductId: product.id,
                        }
                      : m,
                  ),
                  notifications: [notif, ...prev.notifications].slice(0, 50),
                }));
                if (verifiedUid) {
                  runCloudTask(saveProductToCloud(verifiedUid, product));
                }
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'syndication',
                  endpoint: '/api/v1/entities/dillocrocodillo/memcollectionwear/publish',
                  method: 'POST',
                  action: `Admin published MemCollectionWear ${product.sku} from DilloMem "${meme.title}"`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: `Co-ownership ${meme.licenseHash.slice(0, 10)} · Privacy isolated`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`Opublikowano ${product.sku} w Marketplace (OLX, Allegro, Temu, eBay, Amazon)`);
              }}
            />
          )}

          {activeModule === 'apps' && (
            <MyAppsView
              locale={locale}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              apps={state.apps}
              featureToggles={state.featureToggles}
              onNavigateModule={(m, st) => handleNavigate(m, st)}
              onCheckAllUpdates={() => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  apps: prev.apps.map((a) => {
                    const seed = INITIAL_APPS.find((s) => s.id === a.id);
                    const latest = a.latestVersion ?? seed?.latestVersion ?? a.version ?? '1.0.0';
                    const current = a.version ?? '1.0.0';
                    return {
                      ...a,
                      version: current,
                      latestVersion: latest,
                      updateStatus: current !== latest ? 'update_available' : 'up_to_date',
                      lastCheckedAt: now,
                    };
                  }),
                }));
                const avail = state.apps.filter((a) => (a.version ?? '1.0.0') !== (a.latestVersion ?? a.version ?? '1.0.0')).length;
                showToast(
                  avail > 0
                    ? tx(locale, `${avail} app update(s) available.`, `Wykryto ${avail} dostępnych aktualizacji aplikacji.`)
                    : tx(locale, 'All ecosystem apps are up to date.', 'Wszystkie aplikacje ekosystemu są aktualne.'),
                );
              }}
              onUpgradeApp={(appId) => {
                const target = state.apps.find((a) => a.id === appId);
                if (!target) return;
                const nextVer = target.latestVersion ?? target.version ?? '1.0.0';
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  apps: prev.apps.map((a) =>
                    a.id === appId
                      ? { ...a, version: nextVer, updateStatus: 'up_to_date', lastSyncAt: now, lastCheckedAt: now }
                      : a,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: target.entityId,
                  moduleId: 'apps',
                  endpoint: `/api/v1/apps/${appId}/upgrade`,
                  method: 'POST',
                  action: `Upgraded "${target.name}" → v${nextVer}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Manual operator update approval',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${target.name} → v${nextVer}`);
              }}
              onUpgradeAllApps={() => {
                const now = new Date().toISOString();
                let upgraded = 0;
                setState((prev) => ({
                  ...prev,
                  apps: prev.apps.map((a) => {
                    const latest = a.latestVersion ?? a.version ?? '1.0.0';
                    if (a.version !== latest || a.updateStatus === 'update_available') {
                      upgraded += 1;
                      return { ...a, version: latest, updateStatus: 'up_to_date', lastSyncAt: now, lastCheckedAt: now };
                    }
                    return { ...a, lastCheckedAt: now };
                  }),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'all',
                  moduleId: 'apps',
                  endpoint: '/api/v1/apps/upgrade-all',
                  method: 'POST',
                  action: `Batch upgraded ${upgraded} ecosystem apps to latest versions`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Operator confirmed batch upgrade',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  tx(locale, 'All apps updated to latest version.', 'Zaktualizowano wszystkie aplikacje do najnowszej wersji.'),
                );
              }}
              onRegisterApp={(appInput) => {
                const newApp: RegisteredApp = {
                  ...appInput,
                  id: `app-${Date.now().toString(36)}`,
                  lastSyncAt: new Date().toISOString(),
                  recordsExchanged24h: 1,
                };
                const updatedApps = [newApp, ...state.apps];
                setState((prev) => ({ ...prev, apps: [newApp, ...prev.apps] }));
                if (verifiedUid) {
                  runCloudTask(saveRegisteredAppToCloud(verifiedUid, newApp));
                }
                if (state.controlAgent.active && state.controlAgent.autoUpdateFoldersInRepo) {
                  void syncAppRepoFolders({
                    apps: updatedApps,
                    activatedBy: 'MTC_LAW_SUPERVISOR_AGENT (Auto-Sync)',
                  }).then((res) => {
                    setState((prev) => ({ ...prev, controlAgent: res.controlAgent }));
                  }).catch(() => {});
                }
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: newApp.entityId,
                  moduleId: 'apps',
                  endpoint: '/api/v1/apps/registry',
                  method: 'POST',
                  action: `Registered application "${newApp.name}" (${newApp.source})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'App added to My Apps hub',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Registered:', 'Podłączono:')} ${newApp.name}`);
              }}
              onUpdateApp={(id, patch) => {
                setState((prev) => ({
                  ...prev,
                  apps: prev.apps.map((a) => (a.id === id ? { ...a, ...patch } : a)),
                }));
              }}
              onSyncApp={handleSyncApp}
              onAutoDiscover={() => {
                const exists = state.apps.some((a) => a.id === 'app-ai-pricing-lab');
                if (exists) {
                  showToast(tx(locale, 'All ecosystem apps are already registered.', 'Wszystkie wykryte aplikacje są już połączone.'));
                  return;
                }
                const discovered: RegisteredApp = {
                  id: 'app-ai-pricing-lab',
                  name: 'MTC Wholesale Margin Monitor',
                  source: 'ai-studio',
                  entityId: 'all',
                  status: 'connected',
                  endpointUrl: 'https://mtc-hub.internal/apps/margin-monitor/api',
                  webhookUrl: 'https://mtc-os.internal/webhooks/margin-alerts',
                  linkedModules: ['syndication', 'finance'],
                  authMethod: 'mtc_access_code',
                  lastSyncAt: new Date().toISOString(),
                  recordsExchanged24h: 34,
                  autoDetected: true,
                  descriptionEn: 'Auto-detected Google AI Studio utility monitoring supplier price drifts across all entities.',
                  descriptionPl: 'Automatycznie wykryta aplikacja Google AI Studio monitorująca zmiany cen hurtowych.',
                  previewPath: 'syndication',
                };
                setState((prev) => ({ ...prev, apps: [discovered, ...prev.apps] }));
                if (verifiedUid) {
                  runCloudTask(saveRegisteredAppToCloud(verifiedUid, discovered));
                }
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'all',
                  moduleId: 'apps',
                  endpoint: '/api/v1/apps/registry/discover',
                  method: 'POST',
                  action: `Auto-detected and linked "${discovered.name}"`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Workspace discovery scan found 1 new module',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Auto-linked:', 'Wykryto i połączono:')} ${discovered.name}`);
              }}
            />
          )}

          {activeModule === 'rbac' && (
            <RbacView
              locale={locale}
              activeSubTab={rbacSubTab}
              onChangeSubTab={setRbacSubTab}
              session={session}
              entities={state.entities}
              apps={state.apps}
              codes={state.codes}
              auditLog={state.auditLog}
              onCreateCode={(record) => {
                setState((prev) => ({ ...prev, codes: [record, ...prev.codes] }));
                if (verifiedUid) {
                  runCloudTask(saveAccessCodeToCloud(verifiedUid, record));
                }
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: record.id,
                  entityId: record.allowAllEntities ? 'all' : record.entityScopes[0] ?? 'all',
                  moduleId: 'rbac',
                  endpoint: '/api/v1/rbac/codes',
                  method: 'POST',
                  action: `Issued ${record.type} access code "${record.label}" for ${record.partnerOrHolder}`,
                  permissionChecked: 'admin',
                  outcome: 'ALLOW',
                  reason: `${record.endpointBindings.length} endpoints bound; hash stored`,
                  sessionFingerprint: 'fp_root_console',
                });
              }}
              onRevokeCode={(id) => {
                const target = state.codes.find((c) => c.id === id);
                setState((prev) => ({
                  ...prev,
                  codes: prev.codes.map((c) => (c.id === id ? { ...c, status: 'revoked' } : c)),
                }));
                if (verifiedUid) {
                  runCloudTask(revokeAccessCodeInCloud(id));
                }
                if (target) {
                  appendAudit({
                    actorType: session.mode,
                    actorLabel: session.label,
                    codeId: id,
                    entityId: target.allowAllEntities ? 'all' : target.entityScopes[0] ?? 'all',
                    moduleId: 'rbac',
                    endpoint: `/api/v1/rbac/codes/${id}/revoke`,
                    method: 'PATCH',
                    action: `Revoked access code "${target.label}" immediately`,
                    permissionChecked: 'admin',
                    outcome: 'ALLOW',
                    reason: 'Manual administrative revocation',
                    sessionFingerprint: 'fp_root_console',
                  });
                  showToast(`${tx(locale, 'Revoked:', 'Unieważniono:')} ${target.label}`);
                }
              }}
              onRotateCode={(id, newSecret, newHash) => {
                const target = state.codes.find((c) => c.id === id);
                const newMasked = maskAccessCode(newSecret);
                setState((prev) => ({
                  ...prev,
                  codes: prev.codes.map((c) =>
                    c.id === id
                      ? { ...c, secretCode: newSecret, maskedCode: newMasked, codeHash: newHash }
                      : c,
                  ),
                }));
                if (verifiedUid) {
                  runCloudTask(rotateAccessCodeInCloud(id, newMasked, newHash));
                }
                if (target) {
                  appendAudit({
                    actorType: session.mode,
                    actorLabel: session.label,
                    codeId: id,
                    entityId: target.allowAllEntities ? 'all' : target.entityScopes[0] ?? 'all',
                    moduleId: 'rbac',
                    endpoint: `/api/v1/rbac/codes/${id}/rotate`,
                    method: 'POST',
                    action: `Rotated secret digest for "${target.label}"`,
                    permissionChecked: 'admin',
                    outcome: 'ALLOW',
                    reason: 'Old key invalidated; new SHA-256 digest persisted',
                    sessionFingerprint: 'fp_root_console',
                  });
                  showToast(`${tx(locale, 'Key rotated:', 'Zrotowano kod:')} ${target.label}`);
                }
              }}
              onRedeemCodeString={handleRedeemCodeString}
              onExitSandbox={handleExitSandbox}
              onLogPolicyTest={(code, entityId, moduleId, method, endpoint, required, allowed, reason) => {
                appendAudit({
                  actorType: 'access_code',
                  actorLabel: `${code.label} (sim)`,
                  codeId: code.id,
                  entityId,
                  moduleId,
                  endpoint,
                  method: method as HttpMethod,
                  action: `Policy simulator check (${method} ${endpoint})`,
                  permissionChecked: required as PermissionLevel,
                  outcome: allowed ? 'ALLOW' : 'DENY',
                  reason,
                  sessionFingerprint: 'fp_policy_sim',
                });
                showToast(tx(locale, 'Policy check recorded in audit log.', 'Wynik testu zapisano w logu audytu.'));
              }}
            />
          )}

          {activeModule === 'syndication' && (
            <SyndicationView
              locale={locale}
              activeSubTab={synSubTab}
              onChangeSubTab={setSynSubTab}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              products={state.products}
              mappings={state.mappings}
              pricingRules={pricingRules}
              connectors={state.connectors}
              stockEvents={state.stockEvents}
              onUpdateChannelStatus={handleUpdateChannelStatus}
              onSaveProductPricingOverride={(productId, channelId, override, templateMode, titleOverride) => {
                const prod = state.products.find((p) => p.id === productId);
                if (!prod) return;
                setState((prev) => ({
                  ...prev,
                  products: prev.products.map((p) =>
                    p.id !== productId
                      ? p
                      : {
                          ...p,
                          pricingOverrides: { ...p.pricingOverrides, [channelId]: override },
                          channelStates: {
                            ...p.channelStates,
                            [channelId]: {
                              ...p.channelStates[channelId],
                              templateMode,
                              titleOverride,
                            },
                          },
                        },
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: prod.entityId,
                  moduleId: 'syndication',
                  endpoint: `/api/v1/syndication/mappings/${channelId}`,
                  method: 'PATCH',
                  action: `Updated margin pricing & template for ${prod.sku} on ${channelId.toUpperCase()}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `Target margin ${override.targetMarginValue}${override.targetMarginType === 'percent' ? '%' : ' PLN'}`,
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onAddMappingRule={(rule) => {
                setState((prev) => ({
                  ...prev,
                  mappings: [...prev.mappings, { ...rule, id: `map-${Date.now().toString(36)}` }],
                }));
                showToast(tx(locale, 'Mapping rule added.', 'Dodano regułę mapowania.'));
              }}
              onUpdateStockConfig={(productId, safetyBuffer, strategy: StockStrategy) => {
                const prod = state.products.find((p) => p.id === productId);
                if (!prod) return;
                const result = applyCentralInventoryTransition(prod, {
                  kind: 'buffer_change',
                  newBuffer: safetyBuffer,
                  newStrategy: strategy,
                });
                const now = new Date().toISOString();
                const oosAlert: NotificationItem | null = result.oosTriggered
                  ? {
                      id: `notif-oos-${Date.now().toString(36)}`,
                      timestamp: now,
                      entityId: prod.entityId,
                      severity: 'warning',
                      titleEn: `Instant OOS Auto-Pause: ${prod.sku}`,
                      titlePl: `Natychmiastowa blokada OOS: ${prod.sku}`,
                      detailEn: `Sellable stock reached 0 after buffer change; auto-paused ${result.pausedChannels.map((c) => c.toUpperCase()).join(', ') || 'channels'}.`,
                      detailPl: `Dostępny stan spadł do 0 po zmianie bufora; wstrzymano oferty w ${result.pausedChannels.map((c) => c.toUpperCase()).join(', ') || 'kanałach'}.`,
                      read: false,
                      targetModule: 'syndication',
                    }
                  : null;
                setState((prev) => ({
                  ...prev,
                  products: prev.products.map((p) => (p.id === productId ? result.updatedProduct : p)),
                  stockEvents: [result.event, ...prev.stockEvents].slice(0, 40),
                  notifications: oosAlert ? [oosAlert, ...prev.notifications].slice(0, 50) : prev.notifications,
                }));
                if (verifiedUid) {
                  runCloudTask(updateProductStockAtomicInCloud(verifiedUid, result.updatedProduct, result.event));
                }
                void fetch(apiUrl('/api/syndication/sync-stock'), {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    product: prod,
                    kind: 'buffer_change',
                    newBuffer: safetyBuffer,
                    newStrategy: strategy,
                    fxRates: state.fxRates,
                  }),
                }).catch(() => undefined);
                if (result.oosTriggered) {
                  showToast(`${prod.sku}: OOS (0 sellable) — auto-paused ${result.pausedChannels.join(', ') || 'all channels'}`);
                }
              }}
              onSimulateStockEvent={(productId, kind, channel, qty) => {
                const prod = state.products.find((p) => p.id === productId);
                if (!prod) return;
                const result = applyCentralInventoryTransition(prod, {
                  kind,
                  channel,
                  qty,
                });
                const now = new Date().toISOString();
                let oosNotif: NotificationItem | null = null;
                if (result.oosTriggered) {
                  oosNotif = {
                    id: `notif-oos-${Date.now().toString(36)}`,
                    timestamp: now,
                    entityId: prod.entityId,
                    severity: 'warning',
                    titleEn: `INSTANT OOS: ${prod.sku} (0 sellable)`,
                    titlePl: `NATYCHMIASTOWY OOS: ${prod.sku} (stan = 0)`,
                    detailEn: `Auto-paused ${result.pausedChannels.map((c) => c.toUpperCase()).join(', ') || 'all channels'} & synced 0 stock across OLX, Allegro, Temu, eBay, Amazon.`,
                    detailPl: `Natychmiast wstrzymano ${result.pausedChannels.map((c) => c.toUpperCase()).join(', ') || 'oferty'} i wysłano stan 0 do OLX, Allegro, Temu, eBay i Amazon.`,
                    read: false,
                    targetModule: 'syndication',
                  };
                } else if (result.oosRestored) {
                  oosNotif = {
                    id: `notif-rest-${Date.now().toString(36)}`,
                    timestamp: now,
                    entityId: prod.entityId,
                    severity: 'success',
                    titleEn: `OOS Auto-Restored: ${prod.sku}`,
                    titlePl: `Wznowiono po dostawie WMS: ${prod.sku}`,
                    detailEn: `Restored ${result.restoredChannels.map((c) => c.toUpperCase()).join(', ')} back to PUBLISHED (${getSellableStock(result.updatedProduct)} u).`,
                    detailPl: `Automatycznie przywrócono kanały ${result.restoredChannels.map((c) => c.toUpperCase()).join(', ')} (${getSellableStock(result.updatedProduct)} szt.).`,
                    read: false,
                    targetModule: 'syndication',
                  };
                }

                setState((prev) => ({
                  ...prev,
                  products: prev.products.map((p) => (p.id === productId ? result.updatedProduct : p)),
                  stockEvents: [result.event, ...prev.stockEvents].slice(0, 40),
                  notifications: oosNotif ? [oosNotif, ...prev.notifications].slice(0, 50) : prev.notifications,
                }));
                if (verifiedUid) {
                  runCloudTask(updateProductStockAtomicInCloud(verifiedUid, result.updatedProduct, result.event));
                }
                const endpoint = kind === 'force_oos' ? '/api/syndication/trigger-oos' : '/api/syndication/sync-stock';
                void fetch(apiUrl(endpoint), {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    product: prod,
                    kind,
                    channel,
                    qty,
                    fxRates: state.fxRates,
                  }),
                }).catch(() => undefined);

                appendAudit({
                  actorType: 'system_sync',
                  actorLabel: `${session.label} → Central Sync Engine`,
                  codeId: session.codeId,
                  entityId: prod.entityId,
                  moduleId: 'syndication',
                  endpoint: '/api/syndication/sync-stock',
                  method: 'SYNC',
                  action: `${prod.sku} (${result.event.trigger}) v${result.event.versionBefore}→v${result.event.versionAfter} → ${result.event.dispatchedChannels.join(', ') || 'none'}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: result.event.idempotencyKey,
                  sessionFingerprint: 'sys_stock_cas',
                });
                if (result.oosTriggered) {
                  showToast(
                    `${prod.sku}: INSTANT OOS (0) — paused ${result.pausedChannels.map((c) => c.toUpperCase()).join(', ') || 'all channels'}`,
                  );
                } else if (result.oosRestored) {
                  showToast(
                    `${prod.sku}: Restocked & auto-restored ${result.restoredChannels.map((c) => c.toUpperCase()).join(', ')}`,
                  );
                } else {
                  showToast(
                    `${prod.sku}: v${result.event.versionBefore} → v${result.event.versionAfter} (${result.event.delta >= 0 ? `+${result.event.delta}` : result.event.delta})`,
                  );
                }
              }}
              onSyncAllCatalogStock={() => {
                const scoped = state.products.filter((p) =>
                  entityScope === 'all'
                    ? session.allowAllEntities || session.allowedEntities.includes(p.entityId)
                    : p.entityId === entityScope,
                );
                if (scoped.length === 0) return;
                const transitions = scoped.map((p) => ({
                  id: p.id,
                  res: applyCentralInventoryTransition(p, { kind: 'sync_all' }),
                }));
                const byId = new Map(transitions.map((t) => [t.id, t.res.updatedProduct]));
                const newEvents = transitions.map((t) => t.res.event);
                const oosCount = transitions.filter((t) => t.res.oosTriggered).length;
                setState((prev) => ({
                  ...prev,
                  products: prev.products.map((p) => byId.get(p.id) ?? p),
                  stockEvents: [...newEvents, ...prev.stockEvents].slice(0, 40),
                }));
                transitions.forEach((t) => {
                  if (verifiedUid) {
                    runCloudTask(updateProductStockAtomicInCloud(verifiedUid, t.res.updatedProduct, t.res.event));
                  }
                });
                showToast(
                  tx(
                    locale,
                    `Synced ${scoped.length} SKUs across OLX, Allegro, Temu, eBay & Amazon (${oosCount} OOS enforced).`,
                    `Zsynchronizowano ${scoped.length} SKU w OLX, Allegro, Temu, eBay i Amazon (OOS: ${oosCount}).`,
                  ),
                );
              }}
              onToggleConnector={(channelId) => {
                pushUndoSnapshot(`Toggle ${channelId.toUpperCase()} connector`);
                setState((prev) => ({
                  ...prev,
                  connectors: prev.connectors.map((c) =>
                    c.id === channelId
                      ? { ...c, connected: !c.connected, webhookStatus: !c.connected ? 'healthy' : 'paused' }
                      : c,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: entityScope,
                  moduleId: 'syndication',
                  endpoint: `/api/v1/settings/connectors/${channelId}`,
                  method: 'PATCH',
                  action: `Settings change: toggled connector ${channelId.toUpperCase()}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Connector connection state updated in MTC Control',
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onTestConnector={(channelId) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  connectors: prev.connectors.map((c) =>
                    c.id === channelId ? { ...c, lastWebhookAt: now, webhookStatus: 'healthy' } : c,
                  ),
                }));
                showToast(`${channelId.toUpperCase()}: ${tx(locale, 'Connector ping OK', 'Połączenie poprawne')}`);
              }}
              onAddProduct={(newProd) => {
                pushUndoSnapshot(`Add product ${newProd.sku}`);
                setState((prev) => ({ ...prev, products: [newProd, ...prev.products] }));
                if (verifiedUid) {
                  runCloudTask(saveProductToCloud(verifiedUid, newProd));
                }
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: newProd.entityId,
                  moduleId: 'syndication',
                  endpoint: `/api/v1/entities/${newProd.entityId}/catalog`,
                  method: 'POST',
                  action: `Created canonical offer ${newProd.sku} (${newProd.title})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Auto-evaluated eligibility across 5 channels',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Offer queued:', 'Dodano ofertę:')} ${newProd.sku}`);
              }}
              fxRates={state.fxRates}
              onUpdateFxRates={(patch) => {
                pushUndoSnapshot('Update FX rates');
                const nextFx = { ...state.fxRates, ...patch, updatedAt: new Date().toISOString() };
                setState((prev) => ({ ...prev, fxRates: nextFx }));
                setPricingRules((prev) => {
                  const next = { ...prev };
                  ALL_CHANNELS.forEach((ch) => {
                    const r = next[ch];
                    next[ch] = {
                      ...r,
                      fxRateToPln:
                        r.currency === 'EUR' ? nextFx.EUR : r.currency === 'USD' ? nextFx.USD : 1,
                    };
                  });
                  return next;
                });
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: entityScope,
                  moduleId: 'syndication',
                  endpoint: '/api/v1/settings/fx-rates',
                  method: 'PATCH',
                  action: `Settings change: updated FX rates (${Object.keys(patch).join(', ')})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `EUR=${nextFx.EUR} USD=${nextFx.USD} GBP=${nextFx.GBP}`,
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
            />
          )}

          {activeModule === 'studio' && (
            <SystemStudioView
              locale={locale}
              activeSubTab={studioSubTab}
              onChangeSubTab={setStudioSubTab}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              apps={state.apps}
              mediaAssets={state.mediaAssets}
              featureToggles={state.featureToggles}
              webnodeBridges={state.webnodeBridges}
              cryptoWallets={state.cryptoWallets}
              siteContents={state.siteContents}
              scriptRuns={state.scriptRuns}
              onAddMedia={(asset) => {
                const created: MediaAsset = {
                  ...asset,
                  id: `med-${Date.now().toString(36)}`,
                  uploadedAt: new Date().toISOString(),
                };
                setState((prev) => ({
                  ...prev,
                  mediaAssets: [created, ...prev.mediaAssets],
                  webnodeBridges: prev.webnodeBridges.map((b) =>
                    b.appId === asset.appId && b.syncMedia ? { ...b, status: 'needs_sync' } : b,
                  ),
                }));
                showToast(`${tx(locale, 'Asset uploaded:', 'Wgrano grafikę:')} ${created.title}`);
              }}
              onUpdateMedia={(id, patch) => {
                setState((prev) => ({
                  ...prev,
                  mediaAssets: prev.mediaAssets.map((m) => (m.id === id ? { ...m, ...patch } : m)),
                }));
                showToast(tx(locale, 'Asset updated.', 'Zapisano zmiany grafiki.'));
              }}
              onDeleteMedia={(id) => {
                setState((prev) => ({
                  ...prev,
                  mediaAssets: prev.mediaAssets.filter((m) => m.id !== id),
                }));
                showToast(tx(locale, 'Asset removed.', 'Usunięto grafikę.'));
              }}
              onToggleFeature={(id) => {
                const target = state.featureToggles.find((f) => f.id === id);
                if (!target) return;
                setState((prev) => ({
                  ...prev,
                  featureToggles: prev.featureToggles.map((f) =>
                    f.id === id ? { ...f, enabled: !f.enabled } : f,
                  ),
                  webnodeBridges: prev.webnodeBridges.map((b) =>
                    b.appId === target.appId && b.syncFeatures ? { ...b, status: 'needs_sync' } : b,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: target.entityId,
                  moduleId: 'studio',
                  endpoint: `/api/v1/studio/flags/${target.featureKey}`,
                  method: 'PATCH',
                  action: `Toggled ${target.appName} :: ${target.featureKey} → ${!target.enabled ? 'ON' : 'OFF'}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Central MTC OS feature toggle',
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onAddFeatureFlag={(item) => {
                setState((prev) => ({
                  ...prev,
                  featureToggles: [{ ...item, id: `flg-${Date.now().toString(36)}` }, ...prev.featureToggles],
                }));
                showToast(`${tx(locale, 'Feature flag added:', 'Dodano funkcję:')} ${item.featureKey}`);
              }}
              onBulkToggleAppFeatures={(appId, enabled) => {
                setState((prev) => ({
                  ...prev,
                  featureToggles: prev.featureToggles.map((f) =>
                    f.appId === appId ? { ...f, enabled } : f,
                  ),
                }));
                showToast(
                  enabled
                    ? tx(locale, 'All app features enabled.', 'Włączono wszystkie funkcje aplikacji.')
                    : tx(locale, 'All app features disabled.', 'Wyłączono wszystkie funkcje aplikacji.'),
                );
              }}
              onSyncWebnodeBridge={(id) => {
                const now = new Date().toISOString();
                const bridge = state.webnodeBridges.find((b) => b.id === id);
                if (!bridge) return;
                const checksum = syncChecksumHex(`${bridge.id}|${bridge.siteUrl}|${now}`);
                setState((prev) => ({
                  ...prev,
                  webnodeBridges: prev.webnodeBridges.map((b) =>
                    b.id === id ? { ...b, status: 'synced', lastSyncedAt: now, lastSyncedChecksum: checksum } : b,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: bridge.entityId,
                  moduleId: 'studio',
                  endpoint: `/api/v1/studio/webnode/${id}/sync`,
                  method: 'POST',
                  action: `Synced Webnode bridge "${bridge.appName}" (#${checksum.slice(0, 8)})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: bridge.siteUrl,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${bridge.appName}: ${tx(locale, 'Webnode synced', 'Webnode zsynchronizowany')}`);
              }}
              onSyncAllWebnodeBridges={() => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  webnodeBridges: prev.webnodeBridges.map((b) =>
                    b.status === 'paused'
                      ? b
                      : {
                          ...b,
                          status: 'synced',
                          lastSyncedAt: now,
                          lastSyncedChecksum: syncChecksumHex(`${b.id}|${now}`),
                        },
                  ),
                }));
                showToast(tx(locale, 'All Webnode bridges synchronized.', 'Zsynchronizowano wszystkie mosty Webnode.'));
              }}
              onUpdateWebnodeBridge={(id, patch) => {
                setState((prev) => ({
                  ...prev,
                  webnodeBridges: prev.webnodeBridges.map((b) => (b.id === id ? { ...b, ...patch } : b)),
                }));
              }}
              onAddWebnodeBridge={(bridge) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  webnodeBridges: [
                    {
                      ...bridge,
                      id: `wb-${Date.now().toString(36)}`,
                      lastSyncedAt: now,
                      lastSyncedChecksum: syncChecksumHex(`${bridge.siteUrl}|${now}`),
                    },
                    ...prev.webnodeBridges,
                  ],
                }));
                showToast(tx(locale, 'Webnode bridge added.', 'Dodano most Webnode.'));
              }}
              onAddCryptoWallet={(wallet) => {
                setState((prev) => ({
                  ...prev,
                  cryptoWallets: [
                    { ...wallet, id: `wal-${Date.now().toString(36)}`, updatedAt: new Date().toISOString() },
                    ...prev.cryptoWallets,
                  ],
                }));
                showToast(`${tx(locale, 'Wallet connected:', 'Dodano portfel:')} ${wallet.label}`);
              }}
              onToggleCryptoWallet={(id) => {
                setState((prev) => ({
                  ...prev,
                  cryptoWallets: prev.cryptoWallets.map((w) =>
                    w.id === id ? { ...w, enabled: !w.enabled, updatedAt: new Date().toISOString() } : w,
                  ),
                }));
              }}
              onVerifyCryptoWallet={(id) => {
                setState((prev) => ({
                  ...prev,
                  cryptoWallets: prev.cryptoWallets.map((w) =>
                    w.id === id ? { ...w, verified: true, updatedAt: new Date().toISOString() } : w,
                  ),
                }));
                showToast(tx(locale, 'Wallet verified.', 'Portfel zweryfikowany.'));
              }}
              onDeleteCryptoWallet={(id) => {
                setState((prev) => ({
                  ...prev,
                  cryptoWallets: prev.cryptoWallets.filter((w) => w.id !== id),
                }));
                showToast(tx(locale, 'Wallet removed.', 'Usunięto portfel.'));
              }}
              onSaveSiteContent={(id, patch) => {
                const now = new Date().toISOString();
                const target = state.siteContents.find((s) => s.id === id);
                setState((prev) => ({
                  ...prev,
                  siteContents: prev.siteContents.map((s) =>
                    s.id === id ? { ...s, ...patch, updatedAt: now, readOnlyExternalLock: true } : s,
                  ),
                  webnodeBridges: prev.webnodeBridges.map((b) =>
                    target && (target.entityId === 'all' || b.entityId === target.entityId)
                      ? { ...b, status: 'needs_sync' }
                      : b,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: target?.entityId ?? 'all',
                  moduleId: 'studio',
                  endpoint: `/api/v1/studio/legal/${id}`,
                  method: 'PATCH',
                  action: `Published legal/brand v${patch.version ?? target?.version ?? '1.0'} for ${target?.brandName ?? id} (read-only external sync)`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Central MTC OS legal CMS publication',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  tx(locale, 'Legal document saved & queued for Webnode sync.', 'Zapisano regulamin i oznaczono mosty Webnode.'),
                );
              }}
              onApplyControlScript={(parsed: ParsedControlScript, rawScript: string) => {
                const now = new Date().toISOString();
                let applied = 0;
                setState((prev) => {
                  let nextFlags = prev.featureToggles;
                  if (Array.isArray(parsed.featureFlags)) {
                    nextFlags = prev.featureToggles.map((f) => {
                      const match = parsed.featureFlags?.find(
                        (u) => u.appId === f.appId && u.featureKey === f.featureKey,
                      );
                      if (match && f.enabled !== match.enabled) {
                        applied += 1;
                        return { ...f, enabled: match.enabled };
                      }
                      return f;
                    });
                  }
                  let nextSites = prev.siteContents;
                  if (Array.isArray(parsed.brandUpdates)) {
                    nextSites = prev.siteContents.map((s) => {
                      const u = parsed.brandUpdates?.find((b) => b.entityId === s.entityId);
                      if (!u) return s;
                      applied += 1;
                      return {
                        ...s,
                        ...(u.brandName ? { brandName: u.brandName } : {}),
                        ...(u.taglinePl ? { taglinePl: u.taglinePl } : {}),
                        ...(u.taglineEn ? { taglineEn: u.taglineEn } : {}),
                        ...(u.brandDescriptionPl ? { brandDescriptionPl: u.brandDescriptionPl } : {}),
                        ...(u.brandDescriptionEn ? { brandDescriptionEn: u.brandDescriptionEn } : {}),
                        ...(u.privacyPolicyPl ? { privacyPolicyPl: u.privacyPolicyPl } : {}),
                        ...(u.termsOfServicePl ? { termsOfServicePl: u.termsOfServicePl } : {}),
                        updatedAt: now,
                        readOnlyExternalLock: true,
                      };
                    });
                  }
                  let nextMedia = prev.mediaAssets;
                  if (Array.isArray(parsed.mediaUpdates)) {
                    nextMedia = prev.mediaAssets.map((m) => {
                      const u = parsed.mediaUpdates?.find((x) => x.id === m.id);
                      if (!u) return m;
                      applied += 1;
                      return {
                        ...m,
                        ...(u.slot ? { slot: u.slot } : {}),
                        ...(u.appId ? { appId: u.appId } : {}),
                        ...(u.title ? { title: u.title } : {}),
                      };
                    });
                  }
                  let nextBridges = prev.webnodeBridges;
                  if (Array.isArray(parsed.syncWebnodeBridges) && parsed.syncWebnodeBridges.length > 0) {
                    const syncAll = parsed.syncWebnodeBridges.includes('*');
                    nextBridges = prev.webnodeBridges.map((b) => {
                      if (syncAll || parsed.syncWebnodeBridges?.includes(b.id) || parsed.syncWebnodeBridges?.includes(b.appId)) {
                        applied += 1;
                        return {
                          ...b,
                          status: 'synced' as const,
                          lastSyncedAt: now,
                          lastSyncedChecksum: syncChecksumHex(`${b.id}|script|${now}`),
                        };
                      }
                      return b;
                    });
                  }
                  let nextApps = prev.apps;
                  if (parsed.updateAppsToLatest) {
                    nextApps = prev.apps.map((a) => {
                      const latest = a.latestVersion ?? a.version ?? '1.0.0';
                      if (a.version !== latest) {
                        applied += 1;
                        return { ...a, version: latest, updateStatus: 'up_to_date' as const, lastSyncAt: now };
                      }
                      return a;
                    });
                  }
                  const runRec: ControlScriptRun = {
                    id: `scr-${Date.now().toString(36)}`,
                    timestamp: now,
                    actor: session.label,
                    summary: parsed.note || `Zastosowano ${applied} zmian (${parsed.schema})`,
                    changesApplied: applied,
                    status: 'applied',
                    scriptSnapshot: rawScript,
                  };
                  return {
                    ...prev,
                    featureToggles: nextFlags,
                    siteContents: nextSites,
                    mediaAssets: nextMedia,
                    webnodeBridges: nextBridges,
                    apps: nextApps,
                    scriptRuns: [runRec, ...prev.scriptRuns].slice(0, 20),
                  };
                });
                const summary = `Wykonano skrypt ${parsed.schema} (${applied} zmian).`;
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'all',
                  moduleId: 'studio',
                  endpoint: '/api/v1/studio/control-script/apply',
                  method: 'POST',
                  action: summary,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: parsed.note ?? 'Safe declarative JSON control script',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(summary);
                return { applied, summary };
              }}
            />
          )}

          {activeModule === 'accounting' && (
            <AccountingHubView
              key={`acc-${accountingSubTab}-${accountingBookFilter}`}
              locale={locale}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              orders={state.orders}
              certificates={state.certificates}
              ledgerEntries={state.ledgerEntries}
              invoices={state.invoices}
              intercompany={state.intercompany}
              settlementRules={state.settlementRules}
              initialTab={accountingSubTab}
              initialBook={accountingBookFilter === 'all' ? undefined : accountingBookFilter}
              cryptoModems={state.cryptoModems}
              dropCampaigns={state.dropCampaigns}
              onPostModemValuationDraft={handlePostModemValuationDraft}
              onNavigateModule={handleNavigate}
              onAddLedgerEntry={(entry) => {
                const now = new Date().toISOString();
                const entCode =
                  entry.appId === 'app-mk-ai-sport'
                    ? 'MKS'
                    : entry.appId === 'app-kropelka-sport'
                      ? 'KGS'
                      : (state.entities.find((e) => e.id === entry.entityId)?.shortCode ?? 'MTC');
                const seq = String(state.ledgerEntries.length + 1).padStart(3, '0');
                const created: LedgerEntry = {
                  ...entry,
                  id: `led-${Date.now().toString(36)}`,
                  entryNumber: `${entCode}/2026/12/${seq}`,
                  status: 'draft',
                  approvedBy: null,
                  approvedAt: null,
                  checksum: syncChecksumHex(`${entCode}|${entry.documentRef}|${entry.grossPln}|${now}`),
                  createdAt: now,
                };
                setState((prev) => ({
                  ...prev,
                  ledgerEntries: [created, ...prev.ledgerEntries],
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: entry.entityId,
                  moduleId: 'accounting',
                  endpoint: `/api/v1/entities/${entry.entityId}/accounting/ledger`,
                  method: 'POST',
                  action: `Added draft ledger entry ${created.entryNumber} (${entry.grossPln.toFixed(2)} PLN)`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: entry.documentRef,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Draft entry added:', 'Dodano szkic zapisu:')} ${created.entryNumber}`);
              }}
              onApproveLedgerEntry={(id) => {
                const target = state.ledgerEntries.find((l) => l.id === id);
                if (!target) return;
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  ledgerEntries: prev.ledgerEntries.map((l) =>
                    l.id === id
                      ? { ...l, status: 'approved', approvedBy: session.label, approvedAt: now }
                      : l,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: target.entityId,
                  moduleId: 'accounting',
                  endpoint: `/api/v1/entities/${target.entityId}/accounting/ledger/${id}/approve`,
                  method: 'PATCH',
                  action: `Authorized ledger entry ${target.entryNumber} (${target.grossPln.toFixed(2)} PLN)`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: `Human authorization lock confirmed · #${target.checksum.slice(0, 8)}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${tx(locale, 'Entry approved:', 'Zatwierdzono zapis:')} ${target.entryNumber}`);
              }}
              onRejectLedgerEntry={(id) => {
                setState((prev) => ({
                  ...prev,
                  ledgerEntries: prev.ledgerEntries.map((l) =>
                    l.id === id ? { ...l, status: 'rejected' } : l,
                  ),
                }));
                showToast(tx(locale, 'Ledger draft rejected.', 'Odrzucono szkic zapisu.'));
              }}
              onAutoSyncOrdersAndCerts={() => {
                const existing = new Set(
                  state.ledgerEntries.map((l) => l.sourceRecordId).filter(Boolean),
                );
                const now = new Date().toISOString();
                const additions: LedgerEntry[] = [];
                let counter = state.ledgerEntries.length;

                state.orders.forEach((o) => {
                  if (existing.has(o.id)) return;
                  counter += 1;
                  const ent = state.entities.find((e) => e.id === o.entityId);
                  const vatRate = ent?.defaultVatPct ?? 23;
                  const netPln = Number((o.grossTotalPln / (1 + vatRate / 100)).toFixed(2));
                  const vatPln = Number((o.grossTotalPln - netPln).toFixed(2));
                  const code = ent?.shortCode ?? 'MTC';
                  additions.push({
                    id: `led-ord-${o.id}`,
                    entryNumber: `${code}/2026/12/${String(counter).padStart(3, '0')}`,
                    entityId: o.entityId,
                    date: o.createdAt.slice(0, 10),
                    type: 'revenue',
                    accountDebit: `201-${code}`,
                    accountCredit: `701-${code}`,
                    counterparty: `${o.customerRef} (${o.channel.toUpperCase()})`,
                    documentRef: o.orderNumber,
                    description: `Auto-ewidencja zamówienia: ${o.productTitle} × ${o.quantity}`,
                    netPln,
                    vatRatePct: vatRate,
                    vatPln,
                    grossPln: o.grossTotalPln,
                    currency: 'PLN',
                    sourceModule: 'orders',
                    sourceRecordId: o.id,
                    status: 'draft',
                    approvedBy: null,
                    approvedAt: null,
                    checksum: syncChecksumHex(`${o.orderNumber}|${o.grossTotalPln}|${now}`),
                    createdAt: now,
                  });
                });

                state.certificates.forEach((c) => {
                  if (existing.has(c.id)) return;
                  counter += 1;
                  additions.push({
                    id: `led-cert-${c.id}`,
                    entryNumber: `DILLO/2026/12/${String(counter).padStart(3, '0')}`,
                    entityId: 'dillocrocodillo',
                    date: c.issuedAt.slice(0, 10),
                    type: 'conservation_share',
                    accountDebit: '409-DILLO',
                    accountCredit: '249-ZOO',
                    counterparty: `${c.zooName} (${c.guardianName})`,
                    documentRef: c.certificateNo,
                    description: `Udział ZOO ${c.zooSharePct}% z certyfikatu opiekuna (${c.crocodileName})`,
                    netPln: c.zooTransferPln,
                    vatRatePct: 0,
                    vatPln: 0,
                    grossPln: c.zooTransferPln,
                    currency: 'PLN',
                    sourceModule: 'reptiles',
                    sourceRecordId: c.id,
                    status: 'draft',
                    approvedBy: null,
                    approvedAt: null,
                    checksum: syncChecksumHex(`${c.certificateNo}|${c.zooTransferPln}|${now}`),
                    createdAt: now,
                  });
                });

                if (additions.length > 0) {
                  setState((prev) => ({
                    ...prev,
                    ledgerEntries: [...additions, ...prev.ledgerEntries],
                  }));
                  appendAudit({
                    actorType: 'system_sync',
                    actorLabel: `${session.label} → Accounting AI`,
                    codeId: session.codeId,
                    entityId: 'all',
                    moduleId: 'accounting',
                    endpoint: '/api/v1/accounting/auto-register',
                    method: 'SYNC',
                    action: `Auto-registered ${additions.length} draft entries from orders & reptile certificates`,
                    permissionChecked: 'write',
                    outcome: 'ALLOW',
                    reason: 'Draft status only — awaiting human authorization',
                    sessionFingerprint: 'sys_accounting_sync',
                  });
                }
                return additions.length;
              }}
              onImportCsvEntries={(entries) => {
                const now = new Date().toISOString();
                let seq = state.ledgerEntries.length;
                const created: LedgerEntry[] = entries.map((e, i) => {
                  seq += 1;
                  const code =
                    state.entities.find((x) => x.id === e.entityId)?.shortCode ?? 'MTC';
                  return {
                    ...e,
                    id: `led-csv-${Date.now().toString(36)}-${i}`,
                    entryNumber: `${code}/CSV/${String(seq).padStart(3, '0')}`,
                    status: 'draft',
                    approvedBy: null,
                    approvedAt: null,
                    checksum: syncChecksumHex(`${e.documentRef}|${e.grossPln}|${i}|${now}`),
                    createdAt: now,
                  };
                });
                setState((prev) => ({
                  ...prev,
                  ledgerEntries: [...created, ...prev.ledgerEntries],
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'all',
                  moduleId: 'accounting',
                  endpoint: '/api/v1/accounting/import-csv',
                  method: 'POST',
                  action: `Imported ${created.length} draft ledger rows from CSV spreadsheet`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Validated CSV import (drafts awaiting authorization)',
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onAddInvoice={(inv) => {
                const created: InvoiceRecord = {
                  ...inv,
                  id: `inv-${Date.now().toString(36)}`,
                  ksefStatus: 'not_sent_draft',
                  status: 'awaiting_approval',
                  approvedBy: null,
                  approvedAt: null,
                };
                setState((prev) => ({ ...prev, invoices: [created, ...prev.invoices] }));
                showToast(`${tx(locale, 'Draft invoice added:', 'Dodano szkic faktury:')} ${created.invoiceNo}`);
              }}
              onApproveInvoice={(id) => {
                const inv = state.invoices.find((i) => i.id === id);
                if (!inv) return;
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  invoices: prev.invoices.map((i) =>
                    i.id === id
                      ? {
                          ...i,
                          status: 'approved_unpaid',
                          ksefStatus: 'ready_for_ksef',
                          approvedBy: session.label,
                          approvedAt: now,
                        }
                      : i,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: inv.entityId,
                  moduleId: 'accounting',
                  endpoint: `/api/v1/entities/${inv.entityId}/accounting/invoices/${id}/approve`,
                  method: 'PATCH',
                  action: `Authorized invoice draft ${inv.invoiceNo} (${inv.grossPln.toFixed(2)} PLN — local register only)`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: 'No automatic bank transfer or external tax emission executed',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${inv.invoiceNo}: ${tx(locale, 'authorized (unpaid)', 'zatwierdzono szkic')}`);
              }}
              onMarkInvoicePaidRecorded={(id) => {
                const inv = state.invoices.find((i) => i.id === id);
                if (!inv) return;
                setState((prev) => ({
                  ...prev,
                  invoices: prev.invoices.map((i) =>
                    i.id === id ? { ...i, status: 'paid_recorded', ksefStatus: 'authorized_local' } : i,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: inv.entityId,
                  moduleId: 'accounting',
                  endpoint: `/api/v1/entities/${inv.entityId}/accounting/invoices/${id}/paid`,
                  method: 'PATCH',
                  action: `Recorded manual payment settlement for ${inv.invoiceNo}`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: 'Register confirmation only',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${inv.invoiceNo}: ${tx(locale, 'payment recorded', 'oznaczono jako opłaconą')}`);
              }}
              onAddIntercompany={(item) => {
                const seq = String(state.intercompany.length + 1).padStart(2, '0');
                const created: IntercompanySettlement = {
                  ...item,
                  id: `ic-${Date.now().toString(36)}`,
                  refCode: `IC/2026/12/${seq}`,
                  status: 'awaiting_dual_approval',
                  authorizedBy: null,
                  authorizedAt: null,
                  createdAt: new Date().toISOString(),
                };
                setState((prev) => ({ ...prev, intercompany: [created, ...prev.intercompany] }));
                showToast(`${tx(locale, 'Queued:', 'Dodano rozliczenie:')} ${created.refCode}`);
              }}
              onAuthorizeIntercompany={(id) => {
                const target = state.intercompany.find((x) => x.id === id);
                if (!target) return;
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  intercompany: prev.intercompany.map((x) =>
                    x.id === id
                      ? { ...x, status: 'authorized_ledger', authorizedBy: session.label, authorizedAt: now }
                      : x,
                  ),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: target.fromEntityId,
                  moduleId: 'accounting',
                  endpoint: `/api/v1/accounting/intercompany/${id}/authorize`,
                  method: 'PATCH',
                  action: `Authorized intercompany ${target.refCode}: ${target.fromEntityId} → ${target.toEntityId} (${target.amountPln.toFixed(2)} PLN)`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: 'Ledger authorization only (no real bank transfer)',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${target.refCode}: ${tx(locale, 'authorized in ledger', 'zatwierdzone w księgach')}`);
              }}
              onUpdateSettlementRule={(entityId, patch) => {
                setState((prev) => ({
                  ...prev,
                  settlementRules: prev.settlementRules.map((r) =>
                    r.entityId === entityId
                      ? { ...r, ...patch, updatedAt: new Date().toISOString() }
                      : r,
                  ),
                }));
              }}
            />
          )}

          {activeModule === 'global-agents' && (
            <GlobalAgentsNetworkView
              key={`gn-${globalNetSubTab}`}
              locale={locale}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              apps={state.apps}
              siteContents={state.siteContents}
              ledgerEntries={state.ledgerEntries}
              invoices={state.invoices}
              network={state.globalNetwork}
              legacyPartners={state.partners}
              grants={state.grants}
              zoos={state.zoos}
              crocodiles={state.crocodiles}
              legalStage={state.ndgConfig.currentStage}
              initialTab={globalNetSubTab}
              onOpenAppLedger={(appId) => handleNavigate('accounting', appId)}
              onToggleAgentStatus={(agentId) => {
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    agents: prev.globalNetwork.agents.map((a) =>
                      a.id === agentId
                        ? { ...a, status: a.status === 'active' ? 'paused' : 'active' }
                        : a,
                    ),
                  },
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: agentId.startsWith('dillo_') ? 'dillocrocodillo' : 'all',
                  moduleId: 'global-agents',
                  endpoint: `/api/v1/global-agents/${agentId}/status`,
                  method: 'PATCH',
                  action: `Toggled international AI agent status (${agentId})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Agent lifecycle toggle',
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onAddGoal={(agentId, goal) => {
                const id = `goal_${Date.now().toString(36)}`;
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    agents: prev.globalNetwork.agents.map((a) =>
                      a.id === agentId ? { ...a, goals: [...a.goals, { ...goal, id }] } : a,
                    ),
                  },
                }));
                showToast(tx(locale, 'Goal added.', 'Cel został dodany.'));
              }}
              onUpdateGoalProgress={(agentId, goalId, currentValue) => {
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    agents: prev.globalNetwork.agents.map((a) =>
                      a.id === agentId
                        ? {
                            ...a,
                            goals: a.goals.map((g) =>
                              g.id === goalId
                                ? {
                                    ...g,
                                    currentValue,
                                    status: currentValue >= g.targetValue ? 'completed' : 'on_track',
                                  }
                                : g,
                            ),
                          }
                        : a,
                    ),
                  },
                }));
              }}
              onAddSchedule={(agentId, schedule) => {
                const id = `sched_${Date.now().toString(36)}`;
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    agents: prev.globalNetwork.agents.map((a) =>
                      a.id === agentId ? { ...a, schedules: [...a.schedules, { ...schedule, id }] } : a,
                    ),
                  },
                }));
                showToast(tx(locale, 'Schedule added.', 'Harmonogram został dodany.'));
              }}
              onToggleSchedule={(agentId, scheduleId) => {
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    agents: prev.globalNetwork.agents.map((a) =>
                      a.id === agentId
                        ? {
                            ...a,
                            schedules: a.schedules.map((s) =>
                              s.id === scheduleId ? { ...s, active: !s.active } : s,
                            ),
                          }
                        : a,
                    ),
                  },
                }));
              }}
              onRecordSearchLog={(log) => {
                const id = `glog_${Date.now().toString(36)}`;
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    searchLogs: [{ ...log, id }, ...prev.globalNetwork.searchLogs].slice(0, 80),
                    agents: prev.globalNetwork.agents.map((a) =>
                      a.id === log.agentId ? { ...a, lastRunAt: log.timestamp } : a,
                    ),
                  },
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: log.entityId,
                  moduleId: 'global-agents',
                  endpoint: `/api/ai/agent/${log.agentId}`,
                  method: 'POST',
                  action: `Executed ${log.agentId} (${log.region}, ${log.taskMode}${log.grounded ? ', Google Search' : ''})`,
                  permissionChecked: 'read',
                  outcome: 'ALLOW',
                  reason: `Live Gemini run (${log.sources.length} sources)`,
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onAddPartner={(partner) => {
                const now = new Date().toISOString();
                const id = `gp_${Date.now().toString(36)}`;
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    partners: [{ ...partner, id, createdAt: now, updatedAt: now }, ...prev.globalNetwork.partners],
                  },
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: partner.entityScopes.length === 1 ? partner.entityScopes[0] : 'all',
                  moduleId: 'global-agents',
                  endpoint: '/api/v1/global-agents/partners',
                  method: 'POST',
                  action: `Added partner "${partner.name}" (${partner.country}) via ${partner.ownerAgentId}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `Deduplicated entry; entities: ${partner.entityScopes.join(', ')}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${partner.name}: ${tx(locale, 'added to shared registry', 'dodano do wspólnej bazy')}`);
              }}
              onUpdatePartner={(id, patch) => {
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    partners: prev.globalNetwork.partners.map((p) =>
                      p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p,
                    ),
                  },
                }));
              }}
              onMergePartners={(primaryId, payload) => {
                const primary = state.globalNetwork.partners.find((p) => p.id === primaryId);
                if (!primary) return;
                if (payload.kind === 'existing') {
                  const dup = state.globalNetwork.partners.find((p) => p.id === payload.duplicateId);
                  if (!dup) return;
                  const merged = mergePartnerRecords(primary, dup);
                  setState((prev) => ({
                    ...prev,
                    globalNetwork: {
                      ...prev.globalNetwork,
                      partners: prev.globalNetwork.partners
                        .filter((p) => p.id !== dup.id)
                        .map((p) => (p.id === primary.id ? merged : p)),
                    },
                  }));
                  appendAudit({
                    actorType: session.mode,
                    actorLabel: session.label,
                    codeId: session.codeId,
                    entityId: 'all',
                    moduleId: 'global-agents',
                    endpoint: `/api/v1/global-agents/partners/${primary.id}/merge`,
                    method: 'PATCH',
                    action: `Merged duplicate partner "${dup.name}" into "${primary.name}"`,
                    permissionChecked: 'write',
                    outcome: 'ALLOW',
                    reason: `Combined entityScopes: ${merged.entityScopes.join(', ')}`,
                    sessionFingerprint: 'fp_browser_session',
                  });
                  showToast(tx(locale, 'Partner records merged cleanly.', 'Duplikaty partnerów zostały scalone.'));
                } else {
                  const merged = mergePartnerRecords(primary, payload.data);
                  setState((prev) => ({
                    ...prev,
                    globalNetwork: {
                      ...prev.globalNetwork,
                      partners: prev.globalNetwork.partners.map((p) =>
                        p.id === primary.id ? merged : p,
                      ),
                    },
                  }));
                  appendAudit({
                    actorType: session.mode,
                    actorLabel: session.label,
                    codeId: session.codeId,
                    entityId: 'all',
                    moduleId: 'global-agents',
                    endpoint: `/api/v1/global-agents/partners/${primary.id}/merge`,
                    method: 'PATCH',
                    action: `Prevented duplicate — merged new data into "${primary.name}"`,
                    permissionChecked: 'write',
                    outcome: 'ALLOW',
                    reason: `Entities now: ${merged.entityScopes.join(', ')}`,
                    sessionFingerprint: 'fp_browser_session',
                  });
                  showToast(`${primary.name}: ${tx(locale, 'updated & merged', 'zaktualizowano i scalono')}`);
                }
              }}
              onAddTask={(task) => {
                const id = `gt_${Date.now().toString(36)}`;
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    tasks: [
                      {
                        ...task,
                        id,
                        authorizedBy: null,
                        authorizedAt: null,
                        createdAt: new Date().toISOString(),
                      },
                      ...prev.globalNetwork.tasks,
                    ],
                  },
                }));
                showToast(tx(locale, 'Task created.', 'Zadanie zostało dodane.'));
              }}
              onUpdateTaskStatus={(id, status, authorized) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    tasks: prev.globalNetwork.tasks.map((t) =>
                      t.id === id
                        ? {
                            ...t,
                            status,
                            authorizedBy: authorized ? session.label : t.authorizedBy,
                            authorizedAt: authorized ? now : t.authorizedAt,
                          }
                        : t,
                    ),
                  },
                }));
              }}
              onAddDocument={(docInput) => {
                const now = new Date().toISOString();
                const id = `gdoc_${Date.now().toString(36)}`;
                const prefix =
                  docInput.appId === 'app-mk-ai-sport'
                    ? 'MKS'
                    : docInput.appId === 'app-kropelka-sport'
                      ? 'KGS'
                      : docInput.agentId.startsWith('dillo_')
                        ? 'DILLO'
                        : 'MTC';
                const num = String(state.globalNetwork.documents.length + 1).padStart(3, '0');
                const refCode = `${prefix}-${new Date().getFullYear()}-${num}`;
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    documents: [
                      {
                        ...docInput,
                        id,
                        refCode,
                        authorizedBy: null,
                        authorizedAt: null,
                        createdAt: now,
                        updatedAt: now,
                      },
                      ...prev.globalNetwork.documents,
                    ],
                  },
                }));
                showToast(`${refCode}: ${tx(locale, 'draft saved', 'zapisano szkic dokumentu')}`);
              }}
              onUpdateDocumentChecklist={(id, checklist) => {
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    documents: prev.globalNetwork.documents.map((d) =>
                      d.id === id
                        ? { ...d, citesCompliance: checklist, updatedAt: new Date().toISOString() }
                        : d,
                    ),
                  },
                }));
              }}
              onSaveLegalReview={(docId, review) => {
                const doc = state.globalNetwork.documents.find((d) => d.id === docId);
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    documents: prev.globalNetwork.documents.map((d) =>
                      d.id === docId
                        ? { ...d, legalReview: review, updatedAt: new Date().toISOString() }
                        : d,
                    ),
                  },
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: doc?.entityId ?? 'all',
                  moduleId: 'global-agents',
                  endpoint: `/api/v1/global-agents/documents/${docId}/legal-review`,
                  method: 'POST',
                  action: `MTC MECENAS AI review on ${doc?.refCode ?? docId}: ${review.status.toUpperCase()} (${review.score}/100)`,
                  permissionChecked: 'read',
                  outcome: review.status === 'blocked' ? 'DENY' : 'ALLOW',
                  reason: review.summary.slice(0, 180),
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  `${doc?.refCode ?? docId}: ${tx(locale, 'Mecenas verdict', 'Werdykt Mecenasa')} — ${review.status.toUpperCase()} (${review.score}/100)`,
                );
              }}
              onSetDocumentStatus={(id, status) => {
                const doc = state.globalNetwork.documents.find((d) => d.id === id);
                if (!doc) return;
                if (status === 'authorized') {
                  if (!hasModulePermission(session, 'global-agents', 'approve')) {
                    showToast(tx(locale, 'Requires approve RBAC permission.', 'Brak uprawnienia Akceptacja (RBAC).'));
                    return;
                  }
                  if (doc.legalReview?.status === 'blocked') {
                    appendAudit({
                      actorType: session.mode,
                      actorLabel: session.label,
                      codeId: session.codeId,
                      entityId: doc.entityId,
                      moduleId: 'global-agents',
                      endpoint: `/api/v1/global-agents/documents/${id}/authorized`,
                      method: 'PATCH',
                      action: `Blocked authorization of ${doc.refCode} by MTC MECENAS AI gate`,
                      permissionChecked: 'approve',
                      outcome: 'DENY',
                      reason: `Legal review status is BLOCKED (${doc.legalReview.blockers.length} blocker(s), ${doc.legalReview.warnings.length} warning(s))`,
                      sessionFingerprint: 'fp_browser_session',
                    });
                    showToast(
                      tx(
                        locale,
                        'Blocked by MTC MECENAS AI — resolve critical legal findings before authorization.',
                        'Zablokowane przez MTC MECENAS AI — usuń krytyczne uwagi prawne przed zatwierdzeniem.',
                      ),
                    );
                    return;
                  }
                  const isDillo = doc.entityId === 'dillocrocodillo' || doc.agentId.startsWith('dillo_');
                  if (isDillo && doc.isBinding && !isDilloChecklistComplete(doc.citesCompliance)) {
                    showToast(tx(locale, 'Complete all 5 CITES / Dillo compliance checks first.', 'Wymagane zaznaczenie wszystkich 5 punktów CITES / Dillo.'));
                    return;
                  }
                }
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    documents: prev.globalNetwork.documents.map((d) =>
                      d.id === id
                        ? {
                            ...d,
                            status,
                            authorizedBy: status === 'authorized' ? session.label : d.authorizedBy,
                            authorizedAt: status === 'authorized' ? now : d.authorizedAt,
                            updatedAt: now,
                          }
                        : d,
                    ),
                  },
                }));
                if (status === 'authorized' || status === 'rejected') {
                  appendAudit({
                    actorType: session.mode,
                    actorLabel: session.label,
                    codeId: session.codeId,
                    entityId: doc.entityId,
                    moduleId: 'global-agents',
                    endpoint: `/api/v1/global-agents/documents/${id}/${status}`,
                    method: 'PATCH',
                    action: `${status === 'authorized' ? 'Authorized' : 'Rejected'} ${doc.refCode}: ${doc.title}`,
                    permissionChecked: 'approve',
                    outcome: 'ALLOW',
                    reason: doc.isBinding
                      ? 'Human authorization confirmed (no auto external dispatch)'
                      : 'Non-binding document status update',
                    sessionFingerprint: 'fp_browser_session',
                  });
                }
                showToast(`${doc.refCode}: ${status}`);
              }}
              onPushDocumentToOutbox={(doc, channelType, recipientEmail) => {
                const outboxId = `out_${Date.now().toString(36)}`;
                const trackingCode = `MTC-OUT-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
                setState((prev) => ({
                  ...prev,
                  outbox: [
                    {
                      id: outboxId,
                      type: channelType,
                      entityId: doc.entityId,
                      recipientName: doc.partnerName || 'Partner zewnętrzny',
                      recipientEmail,
                      subject: `[${doc.refCode}] ${doc.title}`,
                      body: doc.content,
                      preparedByAgent: 'chief',
                      status: 'awaiting_approval',
                      trackingCode,
                      createdAt: new Date().toISOString(),
                      dispatchedAt: null,
                    },
                    ...prev.outbox,
                  ],
                  globalNetwork: {
                    ...prev.globalNetwork,
                    documents: prev.globalNetwork.documents.map((d) =>
                      d.id === doc.id ? { ...d, outboxDispatchId: outboxId } : d,
                    ),
                  },
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: doc.entityId,
                  moduleId: 'global-agents',
                  endpoint: '/api/v1/outbox/queue',
                  method: 'POST',
                  action: `Queued authorized document ${doc.refCode} to Chief Agent Outbox (${trackingCode})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Staged for manual dispatch confirmation',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${doc.refCode} → Outbox (${trackingCode})`);
              }}
              onAddNamingProposal={(prop) => {
                const id = `np_${Date.now().toString(36)}`;
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    namingProposals: [
                      {
                        ...prop,
                        id,
                        facilityConsentStatus: 'awaiting_facility_consent',
                        submittedAt: new Date().toISOString(),
                        decidedAt: null,
                      },
                      ...prev.globalNetwork.namingProposals,
                    ],
                  },
                }));
                showToast(tx(locale, 'Symbolic naming proposal submitted for facility consent.', 'Propozycja imienia oczekuje na zgodę placówki.'));
              }}
              onUpdateNamingConsent={(id, facilityConsentStatus) => {
                const target = state.globalNetwork.namingProposals.find((n) => n.id === id);
                if (!target) return;
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    namingProposals: prev.globalNetwork.namingProposals.map((n) =>
                      n.id === id
                        ? { ...n, facilityConsentStatus, decidedAt: new Date().toISOString() }
                        : n,
                    ),
                  },
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'global-agents',
                  endpoint: `/api/v1/dillo/naming/${id}`,
                  method: 'PATCH',
                  action: `Recorded facility naming consent (${facilityConsentStatus}) for "${target.proposedName}"`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: 'Symbolic naming — no animal ownership transferred',
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onAddCharityAuction={(lot) => {
                const id = `auc_${Date.now().toString(36)}`;
                const lotCode = `DILLO-AUC-${String(state.globalNetwork.charityAuctions.length + 1).padStart(2, '0')}`;
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    charityAuctions: [
                      {
                        ...lot,
                        id,
                        lotCode,
                        currentBidPln: lot.startingBidPln,
                        authorizedBy: null,
                      },
                      ...prev.globalNetwork.charityAuctions,
                    ],
                  },
                }));
                showToast(`${lotCode}: ${tx(locale, 'charity auction draft created', 'dodano szkic aukcji')}`);
              }}
              onUpdateAuctionStatus={(id, status) => {
                const lot = state.globalNetwork.charityAuctions.find((a) => a.id === id);
                if (!lot) return;
                if (status === 'authorized_scheduled' && lot.facilityConsentRef.startsWith('PENDING')) {
                  showToast(tx(locale, 'Facility written consent reference required.', 'Wymagany numer pisemnej zgody placówki.'));
                  return;
                }
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    charityAuctions: prev.globalNetwork.charityAuctions.map((a) =>
                      a.id === id
                        ? { ...a, status, authorizedBy: status === 'authorized_scheduled' ? session.label : a.authorizedBy }
                        : a,
                    ),
                  },
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'global-agents',
                  endpoint: `/api/v1/dillo/auctions/${id}`,
                  method: 'PATCH',
                  action: `Updated charity auction ${lot.lotCode} → ${status}`,
                  permissionChecked: 'approve',
                  outcome: 'ALLOW',
                  reason: `CITES verified; consent ref: ${lot.facilityConsentRef}`,
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${lot.lotCode}: ${status}`);
              }}
              onDismissReminder={(reminderId) => {
                setState((prev) => ({
                  ...prev,
                  globalNetwork: {
                    ...prev.globalNetwork,
                    dismissedReminderIds: Array.from(
                      new Set([...prev.globalNetwork.dismissedReminderIds, reminderId]),
                    ),
                  },
                }));
              }}
              onSyncRemindersToNotifications={(count, summaryPl, summaryEn) => {
                setState((prev) => ({
                  ...prev,
                  notifications: [
                    {
                      id: `not_gn_${Date.now().toString(36)}`,
                      timestamp: new Date().toISOString(),
                      severity: count > 0 ? 'warning' : 'info',
                      entityId: 'all',
                      titleEn: `Deadline Monitor (${count} urgent)`,
                      titlePl: `Monitor terminów (${count} pilnych)`,
                      detailEn: summaryEn,
                      detailPl: summaryPl,
                      read: false,
                      targetModule: 'global-agents',
                    },
                    ...prev.notifications,
                  ],
                }));
                showToast(tx(locale, 'Reminders pushed to MTC OS notifications.', 'Przypomnienia dodano do powiadomień MTC OS.'));
              }}
              onNavigateModule={(m, st) => handleNavigate(m, st)}
            />
          )}

          {activeModule === 'drive-vault' && (
            <DriveVaultView
              key={`drv-${driveVaultSubTab}`}
              locale={locale}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              apps={state.apps}
              driveConfig={state.driveConfig}
              businessDocs={state.businessDocs}
              latestDailyClose={state.dailyCloses[0] ?? null}
              driveAccessToken={driveAccessToken}
              googleEmail={firebaseUser?.email ?? null}
              onConnectGoogleDrive={handleGoogleSignIn}
              onUpdateDriveConfig={(patch) =>
                setState((prev) => ({
                  ...prev,
                  driveConfig: { ...prev.driveConfig, ...patch },
                }))
              }
              onAddBusinessDoc={(doc) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  businessDocs: [
                    { ...doc, id: `bdoc-${Date.now().toString(36)}`, createdAt: now, updatedAt: now },
                    ...prev.businessDocs,
                  ],
                }));
                showToast(tx(locale, 'Document/link added.', 'Dodano dokument / link projektu.'));
              }}
              onUpdateBusinessDoc={(id, patch) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  businessDocs: prev.businessDocs.map((d) =>
                    d.id === id ? { ...d, ...patch, updatedAt: now } : d,
                  ),
                }));
              }}
              onDeleteBusinessDoc={(id) => {
                setState((prev) => ({
                  ...prev,
                  businessDocs: prev.businessDocs.filter((d) => d.id !== id),
                }));
                showToast(tx(locale, 'Entry removed.', 'Usunięto wpis z rejestru.'));
              }}
              onSaveVerification={(docId, verification) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  businessDocs: prev.businessDocs.map((d) =>
                    d.id === docId ? { ...d, verification, updatedAt: now } : d,
                  ),
                }));
              }}
              onLogDriveAction={(action, reason) =>
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: entityScope,
                  moduleId: 'drive-vault',
                  endpoint: '/api/v1/google-drive',
                  method: 'POST',
                  action,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason,
                  sessionFingerprint: 'fp_browser_session',
                })
              }
              onNavigateModule={handleNavigate}
              initialTab={driveVaultSubTab}
            />
          )}

          {activeModule === 'crypto-treasury' && (
            <CryptoTreasuryView
              key={`cry-${cryptoTreasurySubTab}`}
              locale={locale}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              ledgerEntries={state.ledgerEntries}
              invoices={state.invoices}
              globalDocuments={state.globalNetwork.documents}
              businessDocs={state.businessDocs}
              cryptoModems={state.cryptoModems}
              dropCampaigns={state.dropCampaigns}
              jurisdictions={state.jurisdictions}
              dailyCloses={state.dailyCloses}
              driveConfig={state.driveConfig}
              driveAccessToken={driveAccessToken}
              onUpdateModem={(id, patch) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  cryptoModems: prev.cryptoModems.map((m) =>
                    m.id === id ? { ...m, ...patch, updatedAt: now } : m,
                  ),
                }));
                showToast(tx(locale, 'Modem updated.', 'Zaktualizowano modem krypto.'));
              }}
              onAddDropCampaign={(drop) => {
                const now = new Date().toISOString();
                const seq = String(state.dropCampaigns.length + 1).padStart(3, '0');
                setState((prev) => ({
                  ...prev,
                  dropCampaigns: [
                    {
                      ...drop,
                      id: `drp-${Date.now().toString(36)}`,
                      code: `DROP-2026-${seq}`,
                      authorizedBy: null,
                      authorizedAt: null,
                      createdAt: now,
                    },
                    ...prev.dropCampaigns,
                  ],
                }));
                showToast(tx(locale, 'Drop campaign drafted.', 'Dodano szkic kampanii dropu.'));
              }}
              onUpdateDropCampaign={(id, patch) => {
                setState((prev) => ({
                  ...prev,
                  dropCampaigns: prev.dropCampaigns.map((d) =>
                    d.id === id ? { ...d, ...patch } : d,
                  ),
                }));
              }}
              onAuthorizeDropCampaign={(id) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  dropCampaigns: prev.dropCampaigns.map((d) =>
                    d.id === id
                      ? {
                          ...d,
                          status: 'scheduled_manual',
                          authorizedBy: session.label,
                          authorizedAt: now,
                        }
                      : d,
                  ),
                }));
                showToast(tx(locale, 'Drop authorized (manual schedule).', 'Zatwierdzono drop (harmonogram ręczny).'));
              }}
              onUpdateJurisdiction={(id, patch) => {
                setState((prev) => ({
                  ...prev,
                  jurisdictions: prev.jurisdictions.map((j) =>
                    j.id === id ? { ...j, ...patch } : j,
                  ),
                }));
              }}
              onMarkAllJurisdictionsVerifiedToday={() => {
                const today = new Date().toISOString().slice(0, 10);
                setState((prev) => ({
                  ...prev,
                  jurisdictions: prev.jurisdictions.map((j) => ({
                    ...j,
                    lastVerifiedAt: today,
                    status: j.status === 'review_due' ? 'compliant' : j.status,
                  })),
                }));
                showToast(tx(locale, 'All 8 jurisdictions verified.', 'Potwierdzono dzienny przegląd 8 jurysdykcji.'));
              }}
              onSaveDailyClose={(snapshot) => {
                setState((prev) => ({
                  ...prev,
                  dailyCloses: [snapshot, ...prev.dailyCloses].slice(0, 90),
                }));
              }}
              onMarkDailyCloseExported={(closeId, fileId, fileName, fileUrl) => {
                setState((prev) => ({
                  ...prev,
                  dailyCloses: prev.dailyCloses.map((c) =>
                    c.id === closeId
                      ? {
                          ...c,
                          exportedDriveFileId: fileId,
                          exportedDriveName: fileName,
                          exportedDriveUrl: fileUrl,
                        }
                      : c,
                  ),
                }));
              }}
              onPostModemValuationDraft={handlePostModemValuationDraft}
              onNavigateModule={handleNavigate}
              initialTab={cryptoTreasurySubTab}
            />
          )}

          {activeModule === 'capital-control' && (
            <CapitalControllerView
              key={`cap-${capitalControlSubTab}`}
              locale={locale}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              apps={state.apps}
              ledgerEntries={state.ledgerEntries}
              invoices={state.invoices}
              globalNetwork={state.globalNetwork}
              managedAgents={state.managedAgents}
              telemarketingQueue={state.telemarketingQueue}
              cryptoModems={state.cryptoModems}
              dropCampaigns={state.dropCampaigns}
              contracts={state.realContracts}
              assumptions={state.valuationAssumptions}
              ndgConfig={state.ndgConfig}
              transformationEvents={state.transformationEvents}
              risks={state.capitalRisks}
              valuationSnapshots={state.valuationSnapshots}
              driveConfig={state.driveConfig}
              driveAccessToken={driveAccessToken}
              onAddContract={(contract) => {
                const now = new Date().toISOString();
                const prefix =
                  contract.stage === 'signed_contract'
                    ? 'CTR'
                    : contract.stage === 'grant_awarded'
                      ? 'GRT'
                      : contract.stage === 'loi_pipeline'
                        ? 'LOI'
                        : 'DEMO';
                const seq = String(state.realContracts.length + 1).padStart(2, '0');
                setState((prev) => ({
                  ...prev,
                  realContracts: [
                    {
                      ...contract,
                      id: `ctr-${Date.now().toString(36)}`,
                      code: `${prefix}-2026-${seq}`,
                      updatedAt: now,
                    },
                    ...prev.realContracts,
                  ],
                }));
                showToast(tx(locale, 'Contract / deployment saved.', 'Zapisano kontrakt / wdrożenie.'));
              }}
              onUpdateContract={(id, patch) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  realContracts: prev.realContracts.map((c) =>
                    c.id === id ? { ...c, ...patch, updatedAt: now } : c,
                  ),
                }));
              }}
              onDeleteContract={(id) => {
                setState((prev) => ({
                  ...prev,
                  realContracts: prev.realContracts.filter((c) => c.id !== id),
                }));
              }}
              onUpdateAssumptions={(patch) => {
                setState((prev) => ({
                  ...prev,
                  valuationAssumptions: { ...prev.valuationAssumptions, ...patch },
                }));
              }}
              onUpdateNdgConfig={(patch) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  ndgConfig: { ...prev.ndgConfig, ...patch, lastReviewedAt: now },
                }));
              }}
              onToggleNdgTrigger={(triggerId) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  ndgConfig: {
                    ...prev.ndgConfig,
                    lastReviewedAt: now,
                    qualitativeTriggers: prev.ndgConfig.qualitativeTriggers.map((q) =>
                      q.id === triggerId ? { ...q, triggered: !q.triggered } : q,
                    ),
                  },
                }));
              }}
              onAddTransformationEvent={(ev) => {
                setState((prev) => ({
                  ...prev,
                  transformationEvents: [
                    ...prev.transformationEvents,
                    { ...ev, id: `tr-${Date.now().toString(36)}` },
                  ],
                }));
              }}
              onUpdateTransformationEvent={(id, patch) => {
                setState((prev) => ({
                  ...prev,
                  transformationEvents: prev.transformationEvents.map((e) =>
                    e.id === id ? { ...e, ...patch } : e,
                  ),
                }));
              }}
              onAddRisk={(risk) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  capitalRisks: [
                    { ...risk, id: `rsk-${Date.now().toString(36)}`, updatedAt: now },
                    ...prev.capitalRisks,
                  ],
                }));
              }}
              onUpdateRisk={(id, patch) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  capitalRisks: prev.capitalRisks.map((r) =>
                    r.id === id ? { ...r, ...patch, updatedAt: now } : r,
                  ),
                }));
              }}
              onSaveValuationSnapshot={(snapshot) => {
                setState((prev) => ({
                  ...prev,
                  valuationSnapshots: [snapshot, ...prev.valuationSnapshots].slice(0, 120),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'all',
                  moduleId: 'capital-control',
                  endpoint: '/api/v1/capital/valuation-1830',
                  method: 'POST',
                  action: `Saved ${snapshot.scheduledSlot} valuation snapshot (${snapshot.dateKey}, base ${snapshot.valuationBasePln} PLN, NDG ${snapshot.ndgUtilizationPct}%)`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: `Trigger: ${snapshot.triggerType} · checksum ${snapshot.checksum}`,
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onMarkValuationExported={(snapshotId, fileId, fileName, fileUrl) => {
                setState((prev) => ({
                  ...prev,
                  valuationSnapshots: prev.valuationSnapshots.map((s) =>
                    s.id === snapshotId
                      ? {
                          ...s,
                          exportedDriveFileId: fileId,
                          exportedDriveName: fileName,
                          exportedDriveUrl: fileUrl,
                        }
                      : s,
                  ),
                }));
              }}
              onNavigateModule={handleNavigate}
              initialTab={capitalControlSubTab}
            />
          )}

          {activeModule === 'ai-chat' && (
            <AiCommandChatView
              locale={locale}
              session={session}
              entities={state.entities}
              apps={state.apps}
              globalNetwork={state.globalNetwork}
              managedAgents={state.managedAgents}
              cryptoModems={state.cryptoModems}
              featureActivations={state.featureActivations}
              ndgConfig={state.ndgConfig}
              realContracts={state.realContracts}
              valuationAssumptions={state.valuationAssumptions}
              threads={state.commandChatThreads}
              onSaveThreads={(commandChatThreads) =>
                setState((prev) => ({ ...prev, commandChatThreads }))
              }
              onToggleFeatureActivation={handleToggleFeatureActivation}
              onDispatchAgentTask={handleDispatchAgentTask}
              onNavigateModule={handleNavigate}
            />
          )}

          {activeModule === 'mtc-work' && (
            <MtcWorkView
              locale={locale}
              session={session}
              verifiedUid={verifiedUid}
              workListings={state.workListings}
              accounts={state.mtcWorkAccounts}
              donations={state.mtcWorkDonations}
              featureActivations={state.featureActivations}
              socialChannels={state.mtcWorkSocialChannels}
              socialQueue={state.mtcWorkSocialQueue}
              onAddWorkListing={(listing) => {
                const now = new Date().toISOString();
                const created: MtcWorkListing = {
                  ...listing,
                  id: `mw-${Date.now().toString(36)}`,
                  createdAt: now,
                };
                setState((prev) => ({
                  ...prev,
                  workListings: [created, ...prev.workListings],
                }));
                if (verifiedUid) {
                  void sha256Hex(`${created.id}|${created.title}|${created.city}`).then((hash) =>
                    runCloudTask(saveMtcWorkListingAsPostingToCloud(verifiedUid, created, hash)),
                  );
                }
              }}
              onClaimWorkListing={handleClaimMtcWorkGig}
              onRecordBalanceTransfer={handleRecordMtcWorkTransfer}
              onRecordDonation={handleRecordMtcWorkDonation}
              onSaveSocialChannels={handleSaveMtcWorkSocialChannels}
              onMergeSocialQueue={handleMergeMtcWorkSocialQueue}
              onImportFbJobToListings={handleImportFbJobToListings}
              onSaveOfferToFirestore={handleSaveOfferToFirestore}
              onSaveListingToFirestore={handleSaveListingToFirestore}
            />
          )}

          {activeModule === 'git-agent' && (
            <GitAgentView
              locale={locale}
              session={session}
              messages={state.gitChatMessages}
              onSaveMessages={(gitChatMessages) =>
                setState((prev) => ({ ...prev, gitChatMessages }))
              }
              onLogGitAudit={(action, reason, outcome) => {
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: entityScope,
                  moduleId: 'git-agent',
                  endpoint: '/api/git/execute',
                  method: 'POST',
                  action,
                  permissionChecked: 'write',
                  outcome,
                  reason,
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
            />
          )}

          {activeModule === 'law-supervisor' && (
            <LawSupervisorView
              locale={locale}
              session={session}
              apps={state.apps}
              controlAgent={state.controlAgent}
              alerts={state.legalAlerts}
              onUpdateControlAgent={(controlAgent) =>
                setState((prev) => ({ ...prev, controlAgent }))
              }
              onUpdateAlerts={(legalAlerts) =>
                setState((prev) => ({ ...prev, legalAlerts }))
              }
              onNotifyToast={(msg) => {
                setToast(msg);
                window.setTimeout(() => setToast(null), 2600);
              }}
              onLogComplianceAudit={(action, reason, outcome) => {
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: entityScope,
                  moduleId: 'law-supervisor',
                  endpoint: '/api/compliance/sync-folders',
                  method: 'POST',
                  action,
                  permissionChecked: 'write',
                  outcome,
                  reason,
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
            />
          )}

          {firebaseUser && !firebaseUser.emailVerified && (
            <div className="mb-4 p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                {tx(
                  locale,
                  'Verify your email address to enable Firestore cloud sync.',
                  'Potwierdź swój adres e-mail, aby włączyć synchronizację z chmurą Firestore.',
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  void sendEmailVerification(firebaseUser)
                    .then(() =>
                      showToast(
                        tx(locale, 'Verification email sent.', 'Wysłano link weryfikacyjny na e-mail.'),
                      ),
                    )
                    .catch(() =>
                      showToast(
                        tx(locale, 'Could not resend email right now.', 'Nie udało się wysłać linku teraz.'),
                      ),
                    );
                }}
                className="px-2.5 py-1 rounded bg-amber-700 text-white hover:bg-amber-800 font-medium cursor-pointer"
              >
                {tx(locale, 'Resend link', 'Wyślij ponownie')}
              </button>
            </div>
          )}

          {activeModule === 'developer-agent' && (
            <DeveloperAgentView
              locale={locale}
              session={session}
              onLogAudit={(action, reason, outcome) => {
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: entityScope,
                  moduleId: 'developer-agent',
                  endpoint: '/api/developer/verify-contract',
                  method: 'POST',
                  action,
                  permissionChecked: 'write',
                  outcome,
                  reason,
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
            />
          )}

          {(activeModule === 'catalog' ||
            activeModule === 'orders' ||
            activeModule === 'finance' ||
            activeModule === 'social' ||
            activeModule === 'fleet' ||
            activeModule === 'patterns') && (
            <OperationsView
              mode={activeModule}
              locale={locale}
              session={session}
              entityScope={entityScope}
              entities={state.entities}
              products={state.products}
              orders={state.orders}
              settlements={INITIAL_SETTLEMENTS}
              socialPosts={state.socialPosts}
              fleet={state.fleet}
              sewingBatches={state.sewingBatches}
              cryptoModems={state.cryptoModems}
              dropCampaigns={state.dropCampaigns}
              onNavigateModule={handleNavigate}
              onOpenInSyndication={() => handleNavigate('syndication', 'mapping')}
              onAdvanceOrderStatus={(orderId) => {
                const flow: OrderRecord['status'][] = ['new', 'processing', 'shipped', 'delivered'];
                const targetOrder = state.orders.find((o) => o.id === orderId);
                if (!targetOrder) return;
                const nextStatus = flow[Math.min(flow.length - 1, flow.indexOf(targetOrder.status) + 1)];
                pushUndoSnapshot(`Advance order ${targetOrder.orderNumber}`);

                let syncedProd: CanonicalProduct | null = null;
                let syncEvent: StockSyncEvent | null = null;
                const matchingProduct =
                  targetOrder.status === 'new' && nextStatus === 'processing'
                    ? state.products.find((p) => p.entityId === targetOrder.entityId && getSellableStock(p) > 0)
                    : undefined;

                const syncChannel: ChannelId | undefined =
                  targetOrder.channel === 'direct_web' ? undefined : targetOrder.channel;

                if (matchingProduct) {
                  const transition = applyCentralInventoryTransition(matchingProduct, {
                    kind: 'sale',
                    channel: syncChannel,
                    qty: 1,
                  });
                  syncedProd = transition.updatedProduct;
                  syncEvent = transition.event;
                  void fetch(apiUrl('/api/syndication/sync-stock'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      product: matchingProduct,
                      kind: 'sale',
                      channel: syncChannel,
                      qty: 1,
                      fxRates: state.fxRates,
                    }),
                  }).catch(() => undefined);
                }

                setState((prev) => ({
                  ...prev,
                  orders: prev.orders.map((o) =>
                    o.id === orderId ? { ...o, status: nextStatus } : o,
                  ),
                  products: syncedProd
                    ? prev.products.map((p) => (p.id === syncedProd!.id ? syncedProd! : p))
                    : prev.products,
                  stockEvents: syncEvent ? [syncEvent, ...prev.stockEvents].slice(0, 40) : prev.stockEvents,
                }));

                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: targetOrder.entityId,
                  moduleId: 'orders',
                  endpoint: `/api/v1/orders/${targetOrder.orderNumber}`,
                  method: 'PATCH',
                  action: `Order ${targetOrder.orderNumber}: ${targetOrder.status} → ${nextStatus}${syncedProd ? ` (auto-synced ${syncedProd.sku} across 5 channels)` : ''}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: syncedProd ? 'Transaction triggered real-time 5-channel stock sync' : 'Order fulfillment stage updated',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(
                  syncedProd
                    ? tx(
                        locale,
                        `Order updated & ${syncedProd.sku} synced live across 5 channels.`,
                        `Zamówienie zaktualizowane + stan ${syncedProd.sku} zsynchronizowany w 5 kanałach.`,
                      )
                    : tx(locale, 'Order fulfillment stage updated.', 'Zaktualizowano status zamówienia.'),
                );
              }}
              onAddSocialPost={(post) => {
                setState((prev) => ({
                  ...prev,
                  socialPosts: [{ ...post, id: `soc-${Date.now().toString(36)}` }, ...prev.socialPosts],
                }));
                showToast(tx(locale, 'Social post scheduled.', 'Zaplanowano publikację.'));
              }}
              onPublishSocialPost={(postId) => {
                setState((prev) => ({
                  ...prev,
                  socialPosts: prev.socialPosts.map((p) =>
                    p.id === postId ? { ...p, status: 'published' } : p,
                  ),
                }));
                showToast(tx(locale, 'Social post published.', 'Opublikowano post.'));
              }}
              onUpdateFleetStatus={(unitId, status) => {
                const now = new Date().toISOString();
                setState((prev) => ({
                  ...prev,
                  fleet: prev.fleet.map((u) => (u.id === unitId ? { ...u, status, updatedAt: now } : u)),
                }));
                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'rec-global-eco',
                  moduleId: 'fleet',
                  endpoint: `/api/v1/entities/rec-global-eco/fleet/${unitId}`,
                  method: 'PATCH',
                  action: `Updated fleet unit ${unitId} status → ${status}`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason: 'Rec Global Eco dispatch update',
                  sessionFingerprint: 'fp_browser_session',
                });
              }}
              onAdvanceSewingBatch={(batchId) => {
                const stages: SewingBatch['stage'][] = [
                  'pattern_cad',
                  'cutting',
                  'sewing',
                  'qc_check',
                  'ready_for_stock',
                ];
                const batch = state.sewingBatches.find((b) => b.id === batchId);
                if (!batch) return;
                const nextIdx = Math.min(stages.length - 1, stages.indexOf(batch.stage) + 1);
                const nextStage = stages[nextIdx];
                const nextCompleted =
                  nextStage === 'ready_for_stock'
                    ? batch.quantity
                    : Math.min(batch.quantity, Math.round(batch.quantity * ((nextIdx + 0.3) / 4.5)));

                setState((prev) => ({
                  ...prev,
                  sewingBatches: prev.sewingBatches.map((b) =>
                    b.id === batchId ? { ...b, stage: nextStage, completedQty: nextCompleted } : b,
                  ),
                  products:
                    nextStage === 'ready_for_stock'
                      ? prev.products.map((p) =>
                          p.entityId === 'dillocrocodillo' &&
                          batch.patternRef.includes(p.sku.split('-')[1] ?? '')
                            ? {
                                ...p,
                                totalPhysicalStock: p.totalPhysicalStock + batch.quantity,
                                stockVersion: p.stockVersion + 1,
                              }
                            : p,
                        )
                      : prev.products,
                }));

                appendAudit({
                  actorType: session.mode,
                  actorLabel: session.label,
                  codeId: session.codeId,
                  entityId: 'dillocrocodillo',
                  moduleId: 'patterns',
                  endpoint: `/api/v1/entities/dillocrocodillo/sewing-batches/${batchId}`,
                  method: 'PATCH',
                  action: `Advanced ${batch.batchCode} → ${nextStage} (${nextCompleted}/${batch.quantity})`,
                  permissionChecked: 'write',
                  outcome: 'ALLOW',
                  reason:
                    nextStage === 'ready_for_stock'
                      ? `Released +${batch.quantity} units to WMS-LODZ-01`
                      : 'Sewing stage progression',
                  sessionFingerprint: 'fp_browser_session',
                });
                showToast(`${batch.batchCode} → ${nextStage}`);
              }}
            />
          )}
        </main>
      </div>

      {/* Quick Slide-Over AI Command Chat Drawer */}
      {chatDrawerOpen && activeModule !== 'ai-chat' && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/35"
          onClick={() => setChatDrawerOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <AiCommandChatView
              isDrawer
              onCloseDrawer={() => setChatDrawerOpen(false)}
              locale={locale}
              session={session}
              entities={state.entities}
              apps={state.apps}
              globalNetwork={state.globalNetwork}
              managedAgents={state.managedAgents}
              cryptoModems={state.cryptoModems}
              featureActivations={state.featureActivations}
              ndgConfig={state.ndgConfig}
              realContracts={state.realContracts}
              valuationAssumptions={state.valuationAssumptions}
              threads={state.commandChatThreads}
              onSaveThreads={(commandChatThreads) =>
                setState((prev) => ({ ...prev, commandChatThreads }))
              }
              onToggleFeatureActivation={handleToggleFeatureActivation}
              onDispatchAgentTask={handleDispatchAgentTask}
              onNavigateModule={handleNavigate}
            />
          </div>
        </div>
      )}

      {/* AI Hosted Page Editor Modal (Direct repo apps/<slug>/ edits & GitHub commit) */}
      <AppAiEditorModal
        open={editingApp !== null}
        locale={locale}
        app={editingApp}
        apps={state.apps}
        onClose={() => setEditingApp(null)}
        onOpenAiChat={() => setChatDrawerOpen(true)}
        onLogAudit={(action, reason, outcome) =>
          appendAudit({
            actorType: session.mode,
            actorLabel: session.label,
            codeId: session.codeId,
            entityId: entityScope,
            moduleId: 'law-supervisor',
            endpoint: '/api/compliance/ai-edit-page',
            method: 'PATCH',
            action,
            permissionChecked: 'write',
            outcome,
            reason,
            sessionFingerprint: 'fp_browser_session',
          })
        }
        onNotifyToast={showToast}
      />

      {/* Notifications Drawer */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35" onClick={() => setNotifOpen(false)}>
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full overflow-y-auto flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 h-14 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Ecosystem Notifications', 'Powiadomienia ekosystemu')}
              </h2>
              <div className="flex items-center gap-3">
                {unreadNotifs > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        notifications: prev.notifications.map((n) => ({ ...n, read: true })),
                      }))
                    }
                    className="text-xs text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    {tx(locale, 'Mark read', 'Przeczytane')}
                  </button>
                )}
                <button type="button" onClick={() => setNotifOpen(false)} className="text-slate-500">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {state.notifications
                .filter(
                  (n) =>
                    session.allowAllEntities ||
                    n.entityId === 'all' ||
                    session.allowedEntities.includes(n.entityId),
                )
                .map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setState((prev) => ({
                        ...prev,
                        notifications: prev.notifications.map((x) =>
                          x.id === n.id ? { ...x, read: true } : x,
                        ),
                      }));
                      handleNavigate(n.targetModule);
                      setNotifOpen(false);
                    }}
                    className={`w-full text-left px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      !n.read ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span
                        className={`font-medium uppercase ${
                          n.severity === 'error'
                            ? 'text-red-700 dark:text-red-400'
                            : n.severity === 'warning'
                              ? 'text-amber-700 dark:text-amber-400'
                              : n.severity === 'success'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-blue-700 dark:text-blue-400'
                        }`}
                      >
                        {n.severity} · {n.entityId}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {formatShortTime(n.timestamp).slice(11, 16)}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white mt-1">
                      {locale === 'pl' ? n.titlePl : n.titleEn}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {locale === 'pl' ? n.detailPl : n.detailEn}
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Subtle Transient Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-md border border-slate-700 dark:border-slate-200"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
