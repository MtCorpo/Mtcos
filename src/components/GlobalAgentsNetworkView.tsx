import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Coins,
  Copy,
  Download,
  Droplets,
  Dumbbell,
  ExternalLink,
  FileSearch,
  FileSignature,
  FileText,
  Flag,
  FlaskConical,
  Gavel,
  GitMerge,
  Globe,
  Handshake,
  HeartHandshake,
  History,
  Landmark,
  Leaf,
  Loader2,
  Lock,
  MessageSquare,
  Network,
  Pause,
  Play,
  Plus,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { GLOBAL_AGENT_PRESETS } from '../data/globalAgentNetworkData';
import { APP_LEDGER_BOOKS, computeAppBalanceSheet } from '../lib/appBalanceEngine';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import {
  applyAuditResponseToReview,
  buildMecenasContextForDoc,
  generatePreRegistrationLegalDraft,
  mergeAiMecenasReview,
  runDeterministicLegalCheck,
  type PreRegDraftKind,
} from '../lib/legalAuditEngine';
import {
  buildDeadlineReminders,
  extractDomain,
  findPartnerDuplicates,
  isDilloChecklistComplete,
  normalizeOrgKey,
  scanRegistryDuplicates,
} from '../lib/partnerDedupe';
import { hasModulePermission } from '../lib/rbacEngine';
import { apiUrl } from '../lib/apiBase';
import type {
  ActiveSession,
  AuditResponseEntry,
  CharityAuctionLot,
  CrocodileCard,
  DilloComplianceChecklist,
  DispatchChannelType,
  EntityDefinition,
  EntityId,
  EntityScope,
  GlobalAgentDocument,
  GlobalAgentGoal,
  GlobalAgentId,
  GlobalAgentSchedule,
  GlobalAgentSearchLog,
  GlobalAgentTask,
  GlobalDocumentType,
  GlobalNetworkState,
  GlobalPartnerCategory,
  GlobalPartnerRecord,
  GlobalPartnerStage,
  GlobalRegion,
  GrantOpportunity,
  GroundingSource,
  InvoiceRecord,
  LedgerEntry,
  LegalOperatingStage,
  LegalReviewRecord,
  Locale,
  ModuleId,
  PartnerRecord,
  RegisteredApp,
  SiteContentRecord,
  SymbolicNamingProposal,
  ZooInstitution,
} from '../types/mtc';

export type GlobalNetworkMainTab =
  | 'overview'
  | 'sport-hub'
  | 'mecenas'
  | 'agent'
  | 'partners'
  | 'deadlines'
  | 'documents'
  | 'dillo-adoption';

type AgentInnerTab = 'console' | 'goals' | 'contacts' | 'tasks' | 'documents' | 'history' | 'report';

interface GlobalAgentsNetworkViewProps {
  locale: Locale;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  siteContents: SiteContentRecord[];
  ledgerEntries: LedgerEntry[];
  invoices: InvoiceRecord[];
  network: GlobalNetworkState;
  legacyPartners: PartnerRecord[];
  grants: GrantOpportunity[];
  zoos: ZooInstitution[];
  crocodiles: CrocodileCard[];
  legalStage?: LegalOperatingStage;
  initialTab?: GlobalNetworkMainTab;
  onToggleAgentStatus: (agentId: GlobalAgentId) => void;
  onAddGoal: (agentId: GlobalAgentId, goal: Omit<GlobalAgentGoal, 'id'>) => void;
  onUpdateGoalProgress: (agentId: GlobalAgentId, goalId: string, currentValue: number) => void;
  onAddSchedule: (agentId: GlobalAgentId, schedule: Omit<GlobalAgentSchedule, 'id'>) => void;
  onToggleSchedule: (agentId: GlobalAgentId, scheduleId: string) => void;
  onRecordSearchLog: (log: Omit<GlobalAgentSearchLog, 'id'>) => void;
  onAddPartner: (partner: Omit<GlobalPartnerRecord, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdatePartner: (id: string, patch: Partial<GlobalPartnerRecord>) => void;
  onMergePartners: (
    primaryId: string,
    duplicateOrPayload:
      | { kind: 'existing'; duplicateId: string }
      | { kind: 'incoming'; data: Partial<GlobalPartnerRecord> & { ownerAgentId: GlobalAgentId; entityScopes: EntityId[] } },
  ) => void;
  onAddTask: (task: Omit<GlobalAgentTask, 'id' | 'createdAt' | 'authorizedBy' | 'authorizedAt'>) => void;
  onUpdateTaskStatus: (id: string, status: GlobalAgentTask['status'], authorized?: boolean) => void;
  onAddDocument: (
    doc: Omit<GlobalAgentDocument, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'authorizedBy' | 'authorizedAt'>,
  ) => void;
  onUpdateDocumentChecklist: (id: string, checklist: DilloComplianceChecklist) => void;
  onSaveLegalReview: (docId: string, review: LegalReviewRecord) => void;
  onSetDocumentStatus: (id: string, status: GlobalAgentDocument['status']) => void;
  onPushDocumentToOutbox: (doc: GlobalAgentDocument, channelType: DispatchChannelType, recipientEmail: string) => void;
  onAddNamingProposal: (prop: Omit<SymbolicNamingProposal, 'id' | 'submittedAt' | 'decidedAt' | 'facilityConsentStatus'>) => void;
  onUpdateNamingConsent: (id: string, status: SymbolicNamingProposal['facilityConsentStatus']) => void;
  onAddCharityAuction: (lot: Omit<CharityAuctionLot, 'id' | 'lotCode' | 'authorizedBy' | 'currentBidPln'>) => void;
  onUpdateAuctionStatus: (id: string, status: CharityAuctionLot['status']) => void;
  onDismissReminder: (reminderId: string) => void;
  onSyncRemindersToNotifications: (count: number, summaryPl: string, summaryEn: string) => void;
  onOpenAppLedger: (appId: 'app-mk-ai-sport' | 'app-kropelka-sport') => void;
  onNavigateModule: (moduleId: ModuleId, subTab?: string) => void;
}

const REGIONS: GlobalRegion[] = [
  'Global',
  'EU / Europe',
  'Poland',
  'North America',
  'Latin America',
  'Asia-Pacific',
  'Africa & MENA',
];

const CATEGORY_LABELS: Record<GlobalPartnerCategory, { pl: string; en: string }> = {
  brand: { pl: 'Marka światowa', en: 'Global Brand' },
  manufacturer: { pl: 'Producent', en: 'Manufacturer' },
  sewing_studio: { pl: 'Szwalnia', en: 'Sewing Studio' },
  distributor: { pl: 'Dystrybutor', en: 'Distributor' },
  agency: { pl: 'Agencja', en: 'Agency' },
  tech_partner: { pl: 'Partner tech / API', en: 'Tech Partner' },
  investor: { pl: 'Inwestor / VC', en: 'Investor / VC' },
  fund_grant: { pl: 'Fundusz / Grant', en: 'Fund / Grant' },
  leasing: { pl: 'Leasing / Finansowanie', en: 'Leasing / Finance' },
  zoo: { pl: 'Ogród ZOO', en: 'Zoo' },
  reserve: { pl: 'Rezerwat', en: 'Reserve' },
  sanctuary: { pl: 'Sanktuarium krokodyli', en: 'Crocodile Sanctuary' },
  research_institute: { pl: 'Instytut naukowy', en: 'Research Institute' },
  ngo_foundation: { pl: 'Fundacja / NGO eko', en: 'Eco Foundation / NGO' },
  sponsor: { pl: 'Sponsor ESG', en: 'ESG Sponsor' },
  ambassador: { pl: 'Ambasador', en: 'Ambassador' },
  award_event: { pl: 'Konkurs / Nagroda', en: 'Award / Event' },
  media_tv: { pl: 'TV / Portal / Prasa', en: 'TV / Portal / Press' },
  photographer: { pl: 'Fotograf przyrody', en: 'Wildlife Photographer' },
  test_environment: { pl: 'Środowisko testowe / klub', en: 'Test Lab / Club' },
  protein_snacks: { pl: 'Przekąski proteinowe', en: 'Protein Snacks' },
  supplements: { pl: 'Odżywki i suplementy', en: 'Supplements' },
  isotonic_drinks: { pl: 'Napoje izotoniczne', en: 'Isotonic Drinks' },
  mineral_water: { pl: 'Woda mineralna (rozlewnia)', en: 'Mineral Water' },
  sport_equipment: { pl: 'Sprzęt sportowy', en: 'Sports Equipment' },
  sport_apparel: { pl: 'Odzież sportowa', en: 'Sportswear' },
  sport_accessories: { pl: 'Akcesoria sportowe', en: 'Sport Accessories' },
  sport_federation: { pl: 'Federacja / liga / OSiR', en: 'Federation / League' },
  contractor: { pl: 'Kontrahent ramowy B2B', en: 'B2B Contractor' },
};

const STAGE_LABELS: Record<GlobalPartnerStage, { pl: string; en: string; tone: string }> = {
  scouted: { pl: 'Wyszukany', en: 'Scouted', tone: 'text-slate-600 dark:text-slate-400' },
  verified: { pl: 'Zweryfikowany', en: 'Verified', tone: 'text-blue-700 dark:text-blue-400' },
  contacted: { pl: 'Po kontakcie', en: 'Contacted', tone: 'text-indigo-700 dark:text-indigo-400' },
  negotiation: { pl: 'Negocjacje', en: 'Negotiation', tone: 'text-amber-700 dark:text-amber-400' },
  awaiting_approval: { pl: 'Do autoryzacji', en: 'Awaiting Auth', tone: 'text-amber-700 dark:text-amber-300 font-medium' },
  active: { pl: 'Aktywny partner', en: 'Active Partner', tone: 'text-emerald-700 dark:text-emerald-400 font-medium' },
  paused: { pl: 'Wstrzymany', en: 'Paused', tone: 'text-slate-500 dark:text-slate-500' },
  rejected: { pl: 'Odrzucony', en: 'Rejected', tone: 'text-red-700 dark:text-red-400' },
};

const DOC_TYPE_LABELS: Record<GlobalDocumentType, { pl: string; en: string }> = {
  application: { pl: 'Wniosek oficjalny', en: 'Official Application' },
  partnership_application: { pl: 'Wniosek partnerski', en: 'Partnership Application' },
  loi: { pl: 'Pismo intencyjne (LOI)', en: 'Letter of Intent (LOI)' },
  nda: { pl: 'Umowa poufności (NDA / NCNDA)', en: 'NDA / NCNDA' },
  preliminary_agreement: { pl: 'Przedumowa warunkowa (NDG)', en: 'Conditional Preliminary Agreement' },
  contract_draft: { pl: 'Projekt umowy', en: 'Contract Draft' },
  offer: { pl: 'Oferta partnerska', en: 'Partner Offer' },
  presentation: { pl: 'Prezentacja / Deck', en: 'Presentation / Deck' },
  report: { pl: 'Raport analityczny', en: 'Analytical Report' },
  naming_agreement: { pl: 'Zgoda na nadanie imienia', en: 'Naming Agreement' },
  auction_brief: { pl: 'Regulamin aukcji', en: 'Auction Brief' },
  media_license: { pl: 'Licencja wizerunku', en: 'Media License' },
};

const AUDIT_RESPONSE_TEMPLATES: {
  code: AuditResponseEntry['reasonCode'];
  labelPl: string;
  labelEn: string;
  textPl: string;
  textEn: string;
}[] = [
  {
    code: 'ndg_no_nip_krs',
    labelPl: 'Brak NIP/KRS — działamy jako NDG (art. 5)',
    labelEn: 'No NIP/KRS — NDG unregistered stage',
    textPl:
      'Działamy legalnie jako osoba fizyczna w ramach działalności nierejestrowanej (NDG — art. 5 ustawy Prawo przedsiębiorców), dlatego na tym etapie rozwojowym nie mamy obowiązku posiadania numeru NIP, REGON ani KRS. Rejestracja JDG (CEIDG) lub jednoosobowej Sp. z o.o. nastąpi przed przekroczeniem progu ustawowego lub wejściem w działalność regulowaną.',
    textEn:
      'Operating legally as a natural person under Polish unregistered business activity (NDG, Art. 5 Entrepreneurs Law). No NIP/REGON/KRS is required at this pre-registration development stage.',
  },
  {
    code: 'pre_registration_stage',
    labelPl: 'Etap przed-rejestracyjny (warunek zawieszający)',
    labelEn: 'Pre-registration stage (condition precedent)',
    textPl:
      'Dokument dotyczy etapu przed-rejestracyjnego (rozmowy, demonstracja platformy i zabezpieczenie IP/NDA). Odpłatna realizacja, fakturowanie i ewentualne czynności regulowane są objęte warunkiem zawieszającym wpisu do CEIDG lub KRS.',
    textEn:
      'Pre-registration discovery & IP protection stage. Paid execution and invoicing are subject to a condition precedent of registering JDG or Sp. z o.o.',
  },
  {
    code: 'non_regulated_demo',
    labelPl: 'Zakres demo / brak fakturowania VAT',
    labelEn: 'Demo scope / no VAT invoicing yet',
    textPl:
      'Na bieżącym etapie jest to pilotaż demonstracyjny bez generowania przychodu należnego, bez wystawiania faktur VAT i bez emisji publicznej tokenów/kryptoaktywów.',
    textEn:
      'Current scope is a non-commercial demo/pilot without accrued revenue, VAT invoicing, or public crypto asset issuance.',
  },
  {
    code: 'deferred_to_final_contract',
    labelPl: 'Uzupełnienie w umowie przyrzeczonej',
    labelEn: 'Deferred to final agreement',
    textPl:
      'Docelowe dane rejestrowe (NIP/KRS), rachunek firmowy oraz szczegółowe klauzule wykonawcze zostaną wpisane w umowie przyrzeczonej po zakończeniu etapu weryfikacji i rejestracji podmiotu.',
    textEn:
      'Final registry details (NIP/KRS), bank account, and operational annexes will be populated in the definitive agreement after entity registration.',
  },
  {
    code: 'custom',
    labelPl: 'Własne wyjaśnienie do audytu',
    labelEn: 'Custom audit response',
    textPl: '',
    textEn: '',
  },
];

function downloadMarkdownFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getAgentIcon(id: GlobalAgentId) {
  switch (id) {
    case 'mtc_central_ai':
      return Network;
    case 'mtc_partner_ai':
      return Building2;
    case 'mtc_finance_ai':
      return Landmark;
    case 'mtc_mecenas_ai':
      return Scale;
    case 'mtc_sponsors_ai':
      return Handshake;
    case 'mtc_applications_ai':
      return ClipboardCheck;
    case 'mtc_loi_ai':
      return FileSignature;
    case 'sport_testlab_ai':
      return FlaskConical;
    case 'sport_nutrition_ai':
      return Droplets;
    case 'sport_gear_ai':
      return Dumbbell;
    case 'sport_funding_ai':
      return Trophy;
    case 'sport_org_partner_ai':
      return Flag;
    case 'dillo_eco_partner_ai':
      return Globe;
    case 'dillo_adoption_ai':
      return HeartHandshake;
    case 'dillo_development_ai':
      return TrendingUp;
    case 'dillo_eco_org_ai':
      return Leaf;
    case 'dillo_awards_ai':
      return Award;
    case 'dillo_media_ai':
      return Camera;
    case 'mtc_bizplan_ai':
      return FileSearch;
    case 'mtc_crypto_ai':
      return Coins;
    case 'mtc_crypto_tax_ai':
      return Scale;
    case 'mtc_capital_strategist_ai':
      return Landmark;
    case 'mtc_global_reg_ai':
      return ShieldCheck;
    case 'mtc_daily_close_ai':
      return CalendarClock;
    case 'mtc_capital_controller_ai':
      return Activity;
    case 'mtc_tech_agent':
    case 'mtc_folder_auditor':
    case 'entity_tender_agent':
      return GitMerge;
    case 'mtc_fix_autonomous_agent':
    case 'mtc_crew_vetting_agent':
      return Wrench;
    case 'mtc_foundation_legal_agent':
    case 'mtc_contract_analyzer_agent':
      return Scale;
    case 'mtc_housing_shield_agent':
    case 'mtc_seasonal_anti_rotation_agent':
      return Building2;
    default:
      return Network;
  }
}

function defaultCitesChecklist(): DilloComplianceChecklist {
  return {
    citesSpeciesVerified: false,
    symbolicAdoptionNotOwnership: false,
    noUnauthorizedRelease: false,
    animalWelfareFacilityRules: false,
    imageRightsAndNamingConsent: false,
    citesPermitOrAccreditationRef: '',
  };
}

function downloadTextFile(filename: string, content: string, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function GlobalAgentsNetworkView({
  locale,
  session,
  entityScope,
  entities,
  apps,
  siteContents,
  ledgerEntries,
  invoices,
  network,
  legacyPartners,
  grants,
  zoos,
  crocodiles,
  legalStage = 'unregistered_ndg',
  initialTab = 'overview',
  onToggleAgentStatus,
  onAddGoal,
  onUpdateGoalProgress,
  onAddSchedule,
  onToggleSchedule,
  onRecordSearchLog,
  onAddPartner,
  onUpdatePartner,
  onMergePartners,
  onAddTask,
  onUpdateTaskStatus,
  onAddDocument,
  onUpdateDocumentChecklist,
  onSaveLegalReview,
  onSetDocumentStatus,
  onPushDocumentToOutbox,
  onAddNamingProposal,
  onUpdateNamingConsent,
  onAddCharityAuction,
  onUpdateAuctionStatus,
  onDismissReminder,
  onSyncRemindersToNotifications,
  onOpenAppLedger,
  onNavigateModule,
}: GlobalAgentsNetworkViewProps) {
  const canWrite = hasModulePermission(session, 'global-agents', 'write');
  const canApprove = hasModulePermission(session, 'global-agents', 'approve');

  const [mainTab, setMainTab] = useState<GlobalNetworkMainTab>(initialTab);
  const [selectedAgentId, setSelectedAgentId] = useState<GlobalAgentId>('mtc_central_ai');
  const [agentInnerTab, setAgentInnerTab] = useState<AgentInnerTab>('console');

  // AI console state
  const [prompt, setPrompt] = useState('');
  const [region, setRegion] = useState<GlobalRegion>('EU / Europe');
  const [targetEntity, setTargetEntity] = useState<EntityScope>(entityScope);
  const [targetAppId, setTargetAppId] = useState<string>('');
  const [taskMode, setTaskMode] = useState<'research' | 'application' | 'offer' | 'presentation' | 'report'>('research');
  const [useSearchGrounding, setUseSearchGrounding] = useState(true);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // MTC MECENAS AI legal audit state
  const [mecenasBusyDocId, setMecenasBusyDocId] = useState<string | null>(null);
  const [mecenasError, setMecenasError] = useState<string | null>(null);
  const [adhocTitle, setAdhocTitle] = useState('');
  const [adhocEntity, setAdhocEntity] = useState<EntityScope>('mikro-kropelka');
  const [adhocAppId, setAdhocAppId] = useState<string>('app-mk-ai-sport');
  const [adhocDocType, setAdhocDocType] = useState<GlobalDocumentType>('partnership_application');
  const [adhocContent, setAdhocContent] = useState('');
  const [adhocReview, setAdhocReview] = useState<LegalReviewRecord | null>(null);
  const [adhocBusy, setAdhocBusy] = useState(false);
  const [adhocError, setAdhocError] = useState<string | null>(null);

  // Operator audit rebuttal state (per queued document)
  const [replyingDocId, setReplyingDocId] = useState<string | null>(null);
  const [replyTargetKey, setReplyTargetKey] = useState<string>('general');
  const [replyReasonCode, setReplyReasonCode] = useState<AuditResponseEntry['reasonCode']>('ndg_no_nip_krs');
  const [replyText, setReplyText] = useState<string>(AUDIT_RESPONSE_TEMPLATES[0].textPl);
  const [replyResolves, setReplyResolves] = useState<boolean>(true);
  const [replyBusyAi, setReplyBusyAi] = useState<boolean>(false);

  // Operator audit rebuttal state (ad-hoc review)
  const [adhocReplyOpen, setAdhocReplyOpen] = useState<boolean>(false);
  const [adhocReplyTargetKey, setAdhocReplyTargetKey] = useState<string>('general');
  const [adhocReplyReasonCode, setAdhocReplyReasonCode] = useState<AuditResponseEntry['reasonCode']>('ndg_no_nip_krs');
  const [adhocReplyText, setAdhocReplyText] = useState<string>(AUDIT_RESPONSE_TEMPLATES[0].textPl);
  const [adhocReplyResolves, setAdhocReplyResolves] = useState<boolean>(true);
  const [adhocReplyBusyAi, setAdhocReplyBusyAi] = useState<boolean>(false);

  // Pre-registration NDG legal document generator (NDA / Przedumowa / LOI)
  const [preRegKind, setPreRegKind] = useState<PreRegDraftKind>('nda_strict');
  const [preRegFounderName, setPreRegFounderName] = useState<string>('');
  const [preRegFounderCity, setPreRegFounderCity] = useState<string>('Warszawa');
  const [preRegFounderContact, setPreRegFounderContact] = useState<string>('');
  const [preRegCounterpartyName, setPreRegCounterpartyName] = useState<string>('');
  const [preRegCounterpartyId, setPreRegCounterpartyId] = useState<string>('');
  const [preRegProjectTitle, setPreRegProjectTitle] = useState<string>('Platforma cyfrowa MTC OS');
  const [preRegEntity, setPreRegEntity] = useState<EntityScope>('all');
  const [preRegPenaltyPln, setPreRegPenaltyPln] = useState<number>(100000);
  const [preRegConfYears, setPreRegConfYears] = useState<number>(5);
  const [preRegNonCircMonths, setPreRegNonCircMonths] = useState<number>(24);
  const [preRegPlannedValuePln, setPreRegPlannedValuePln] = useState<string>('');
  const [preRegCustomScope, setPreRegCustomScope] = useState<string>('');
  const [preRegDraft, setPreRegDraft] = useState<{
    title: string;
    docType: GlobalDocumentType;
    isBinding: boolean;
    content: string;
  } | null>(null);
  const [preRegSavedNotice, setPreRegSavedNotice] = useState<string | null>(null);
  const [preRegAiBusy, setPreRegAiBusy] = useState<boolean>(false);
  const [preRegAiError, setPreRegAiError] = useState<string | null>(null);

  // Filters for shared partner database
  const [partnerQuery, setPartnerQuery] = useState('');
  const [partnerEntityFilter, setPartnerEntityFilter] = useState<EntityScope>('all');
  const [partnerAgentFilter, setPartnerAgentFilter] = useState<GlobalAgentId | 'all'>('all');
  const [partnerStageFilter, setPartnerStageFilter] = useState<GlobalPartnerStage | 'all'>('all');
  const [showAddPartner, setShowAddPartner] = useState(false);
  const [newPartner, setNewPartner] = useState<{
    name: string;
    category: GlobalPartnerCategory;
    entityScopes: EntityId[];
    ownerAgentId: GlobalAgentId;
    country: string;
    city: string;
    region: GlobalRegion;
    website: string;
    contactPerson: string;
    contactEmail: string;
    contactPhone: string;
    accreditation: string;
    apiIntegrationStatus: GlobalPartnerRecord['apiIntegrationStatus'];
    priority: GlobalPartnerRecord['priority'];
    citesVerified: boolean;
    imageRightsCleared: boolean;
    fundingOrValueNote: string;
    nextFollowUpDate: string;
    deadlineDate: string;
    notes: string;
  }>({
    name: '',
    category: 'brand',
    entityScopes: ['dillocrocodillo'],
    ownerAgentId: 'mtc_partner_ai',
    country: 'Poland',
    city: '',
    region: 'EU / Europe',
    website: '',
    contactPerson: '',
    contactEmail: '',
    contactPhone: '',
    accreditation: '',
    apiIntegrationStatus: 'none',
    priority: 'medium',
    citesVerified: false,
    imageRightsCleared: false,
    fundingOrValueNote: '',
    nextFollowUpDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    deadlineDate: '',
    notes: '',
  });

  // Goal & Schedule quick forms
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('10');
  const [goalUnit, setGoalUnit] = useState('partn.');
  const [goalDeadline, setGoalDeadline] = useState('2027-03-31');

  const [schedLabel, setSchedLabel] = useState('');
  const [schedCadence, setSchedCadence] = useState<GlobalAgentSchedule['cadence']>('weekly');
  const [schedDayTime, setSchedDayTime] = useState('Wt 09:00 CET');
  const [schedNextDate, setSchedNextDate] = useState(
    new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
  );

  // Task quick form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDue, setTaskDue] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [taskPriority, setTaskPriority] = useState<GlobalAgentTask['priority']>('medium');
  const [taskRequiresAuth, setTaskRequiresAuth] = useState(false);

  // Authorization lock state (human-in-the-loop gate)
  const [authLockConfirmed, setAuthLockConfirmed] = useState(false);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [showNewDoc, setShowNewDoc] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] = useState<GlobalDocumentType>('application');
  const [newDocPartnerName, setNewDocPartnerName] = useState('');
  const [newDocValuePln, setNewDocValuePln] = useState('');
  const [newDocDeadline, setNewDocDeadline] = useState('2027-01-31');
  const [newDocAppId, setNewDocAppId] = useState<string>('');
  const [newDocBinding, setNewDocBinding] = useState(true);
  const [newDocContent, setNewDocContent] = useState('');

  // Deadline filter
  const [deadlineFilter, setDeadlineFilter] = useState<'all' | 'overdue' | 'urgent_7d' | 'upcoming_30d'>('all');

  // Dillo Naming & Auction forms
  const [namingCrocId, setNamingCrocId] = useState(crocodiles[0]?.id ?? 'croc-01');
  const [namingProposed, setNamingProposed] = useState('');
  const [namingSponsor, setNamingSponsor] = useState('');
  const [namingAmount, setNamingAmount] = useState('1500');
  const [namingDisclaimerOk, setNamingDisclaimerOk] = useState(false);
  const [namingNoReleaseOk, setNamingNoReleaseOk] = useState(false);

  const [aucTitle, setAucTitle] = useState('');
  const [aucZoo, setAucZoo] = useState(zoos[0]?.name ?? 'Ogród Zoologiczny we Wrocławiu');
  const [aucSpecies, setAucSpecies] = useState('Crocodylus niloticus (CITES II)');
  const [aucType, setAucType] = useState<CharityAuctionLot['lotType']>('genesis_card');
  const [aucStartBid, setAucStartBid] = useState('600');
  const [aucSharePct, setAucSharePct] = useState('70');
  const [aucEndDate, setAucEndDate] = useState('2027-01-30');
  const [aucConsentRef, setAucConsentRef] = useState('');

  const selectedAgent =
    network.agents.find((a) => a.id === selectedAgentId) ?? network.agents[0];

  const entityNameById = useMemo(() => {
    const map = new Map<string, string>();
    entities.forEach((e) => map.set(e.id, e.name));
    return map;
  }, [entities]);

  const visibleEntities = useMemo(
    () =>
      entities.filter((e) =>
        session.allowAllEntities ? true : session.allowedEntities.includes(e.id),
      ),
    [entities, session],
  );

  // Deduplication checks
  const liveCandidateDuplicates = useMemo(() => {
    if (!showAddPartner || (!newPartner.name.trim() && !newPartner.contactEmail.trim() && !newPartner.website.trim())) {
      return [];
    }
    return findPartnerDuplicates(
      {
        name: newPartner.name,
        contactEmail: newPartner.contactEmail,
        website: newPartner.website,
      },
      network.partners,
      legacyPartners,
      zoos,
    );
  }, [showAddPartner, newPartner.name, newPartner.contactEmail, newPartner.website, network.partners, legacyPartners, zoos]);

  const registryDuplicatePairs = useMemo(
    () => scanRegistryDuplicates(network.partners),
    [network.partners],
  );

  const crossRegistryOverlaps = useMemo(() => {
    let count = 0;
    for (const p of network.partners) {
      const m = findPartnerDuplicates(
        { name: p.name, contactEmail: p.contactEmail, website: p.website, excludeId: p.id },
        [],
        legacyPartners,
        zoos,
      );
      if (m.length > 0) count += 1;
    }
    return count;
  }, [network.partners, legacyPartners, zoos]);

  // Scoped partners for the shared database
  const filteredPartners = useMemo(() => {
    const q = partnerQuery.trim().toLowerCase();
    return network.partners.filter((p) => {
      // Respect session entity isolation
      if (!session.allowAllEntities && !p.entityScopes.some((eid) => session.allowedEntities.includes(eid))) {
        return false;
      }
      if (entityScope !== 'all' && !p.entityScopes.includes(entityScope)) return false;
      if (partnerEntityFilter !== 'all' && !p.entityScopes.includes(partnerEntityFilter)) return false;
      if (partnerAgentFilter !== 'all' && p.ownerAgentId !== partnerAgentFilter && !p.contributingAgents.includes(partnerAgentFilter)) {
        return false;
      }
      if (partnerStageFilter !== 'all' && p.stage !== partnerStageFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.contactEmail.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q) ||
        (p.accreditation ?? '').toLowerCase().includes(q)
      );
    });
  }, [network.partners, session, entityScope, partnerEntityFilter, partnerAgentFilter, partnerStageFilter, partnerQuery]);

  // Deadlines & automatic reminders
  const allReminders = useMemo(
    () =>
      buildDeadlineReminders({
        agents: network.agents,
        partners: network.partners,
        tasks: network.tasks,
        grants,
        auctions: network.charityAuctions,
        dismissedIds: network.dismissedReminderIds,
      }).filter((r) =>
        entityScope === 'all' ? true : r.entityId === 'all' || r.entityId === entityScope,
      ),
    [network.agents, network.partners, network.tasks, grants, network.charityAuctions, network.dismissedReminderIds, entityScope],
  );

  const overdueCount = allReminders.filter((r) => r.urgency === 'overdue').length;
  const urgentCount = allReminders.filter((r) => r.urgency === 'urgent_7d').length;

  const visibleReminders = useMemo(
    () =>
      deadlineFilter === 'all'
        ? allReminders
        : allReminders.filter((r) => r.urgency === deadlineFilter),
    [allReminders, deadlineFilter],
  );

  // Scoped metrics
  const pendingAuthDocs = network.documents.filter((d) => d.status === 'awaiting_approval').length;
  const activeAgentsCount = network.agents.filter((a) => a.status === 'active').length;

  // Per-agent slices
  const agentPartners = useMemo(
    () =>
      network.partners.filter(
        (p) => p.ownerAgentId === selectedAgent.id || p.contributingAgents.includes(selectedAgent.id),
      ),
    [network.partners, selectedAgent.id],
  );
  const agentTasks = useMemo(
    () => network.tasks.filter((t) => t.agentId === selectedAgent.id),
    [network.tasks, selectedAgent.id],
  );
  const agentDocs = useMemo(
    () => network.documents.filter((d) => d.agentId === selectedAgent.id),
    [network.documents, selectedAgent.id],
  );
  const agentLogs = useMemo(
    () => network.searchLogs.filter((l) => l.agentId === selectedAgent.id),
    [network.searchLogs, selectedAgent.id],
  );
  const latestAgentLog = agentLogs[0] ?? null;

  const appNameById = useMemo(() => {
    const map = new Map<string, string>();
    apps.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [apps]);

  const sportBalanceSheets = useMemo(
    () => APP_LEDGER_BOOKS.map((book) => computeAppBalanceSheet(book, ledgerEntries, invoices)),
    [ledgerEntries, invoices],
  );

  const openAgentWorkspace = (agentId: GlobalAgentId, tab: AgentInnerTab = 'console', appIdPreset?: string) => {
    const ag = network.agents.find((a) => a.id === agentId);
    setSelectedAgentId(agentId);
    setAgentInnerTab(tab);
    setMainTab('agent');
    setAiError(null);
    if (ag) {
      setTargetEntity(ag.defaultEntityScope);
      setRegion(ag.regions[0] ?? 'Global');
      setTargetAppId(appIdPreset ?? (ag.group === 'sport_hub' ? 'app-mk-ai-sport' : ''));
    }
  };

  const handleRuleAuditDoc = (doc: GlobalAgentDocument) => {
    const review = runDeterministicLegalCheck({
      title: doc.title,
      content: doc.content,
      entityId: doc.entityId,
      appId: doc.appId,
      docType: doc.docType,
      isBinding: doc.isBinding,
      legalStage,
      operatorResponses: doc.legalReview?.operatorResponses,
      siteContents,
    });
    onSaveLegalReview(doc.id, review);
  };

  const handleAiMecenasAuditDoc = async (doc: GlobalAgentDocument) => {
    setMecenasBusyDocId(doc.id);
    setMecenasError(null);
    const base = runDeterministicLegalCheck({
      title: doc.title,
      content: doc.content,
      entityId: doc.entityId,
      appId: doc.appId,
      docType: doc.docType,
      isBinding: doc.isBinding,
      legalStage,
      operatorResponses: doc.legalReview?.operatorResponses,
      siteContents,
    });
    try {
      const ctx = buildMecenasContextForDoc(doc, siteContents, legalStage);
      const res = await fetch(apiUrl('/api/ai/agent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'mtc_mecenas_ai',
          prompt: `Przeprowadź audyt zgodności prawno-regulaminowej przed autoryzacją następującego dokumentu, uwzględniając aktywny etap prawny (${legalStage === 'unregistered_ndg' ? 'NDG — działalność nierejestrowana, brak wymogu NIP/KRS' : legalStage}) oraz ewentualne odpowiedzi operatora z kontekstu.\nZacznij odpowiedź od dokładnej linii: VERDICT: PASSED lub VERDICT: WARNINGS lub VERDICT: BLOCKED.\nWskaż: 1) Zgodność z separacją podmiotów / NDG i centralnym regulaminem MTC OS, 2) RODO / GIS / EFSA / CITES / EU MDR (stosownie do zakresu), 3) Ryzyka krytyczne, 4) Konkretne brakujące klauzule do dopisania.\n\nTYTUŁ: ${doc.title}\nTREŚĆ:\n${doc.content}`,
          locale,
          entityContext: ctx,
          useSearchGrounding: false,
          taskMode: 'report',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; text?: string; model?: string; error?: string };
      if (!res.ok || !data.ok || !data.text) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      const merged = mergeAiMecenasReview(base, data.text, data.model ?? 'gemini-4-hydrogen');
      onSaveLegalReview(doc.id, merged);
      setExpandedDocId(doc.id);
    } catch (err: unknown) {
      onSaveLegalReview(doc.id, base);
      setMecenasError(err instanceof Error ? err.message : 'Błąd połączenia z MTC MECENAS AI (zapisano audyt regułowy).');
    } finally {
      setMecenasBusyDocId(null);
    }
  };

  const resolveReplyTarget = (
    review: LegalReviewRecord,
    targetKey: string,
  ): { targetKind: AuditResponseEntry['targetKind']; targetItem: string } => {
    if (targetKey.startsWith('w:')) {
      const idx = Number(targetKey.slice(2));
      const item = review.warnings[idx];
      if (item) return { targetKind: 'warning', targetItem: item };
    }
    if (targetKey.startsWith('b:')) {
      const idx = Number(targetKey.slice(2));
      const item = review.blockers[idx];
      if (item) return { targetKind: 'blocker', targetItem: item };
    }
    return {
      targetKind: 'general',
      targetItem: locale === 'pl' ? 'Ogólne stanowisko do audytu' : 'General audit clarification',
    };
  };

  const handleOpenDocReply = (doc: GlobalAgentDocument, preselectKey = 'general') => {
    const isSame = replyingDocId === doc.id && preselectKey === replyTargetKey && preselectKey === 'general';
    if (isSame) {
      setReplyingDocId(null);
      return;
    }
    setReplyingDocId(doc.id);
    setExpandedDocId(doc.id);
    setReplyTargetKey(preselectKey);
    const tpl = AUDIT_RESPONSE_TEMPLATES[0];
    setReplyReasonCode(tpl.code);
    setReplyText(locale === 'pl' ? tpl.textPl : tpl.textEn);
    setReplyResolves(!preselectKey.startsWith('b:'));
    setMecenasError(null);
  };

  const handleSubmitDocAuditReply = async (doc: GlobalAgentDocument, withAiReaudit: boolean) => {
    if (!replyText.trim()) return;
    const currentReview =
      doc.legalReview ??
      runDeterministicLegalCheck({
        title: doc.title,
        content: doc.content,
        entityId: doc.entityId,
        appId: doc.appId,
        docType: doc.docType,
        isBinding: doc.isBinding,
        legalStage,
        siteContents,
      });

    const { targetKind, targetItem } = resolveReplyTarget(currentReview, replyTargetKey);
    const updated = applyAuditResponseToReview(
      currentReview,
      {
        targetItem,
        targetKind,
        reasonCode: replyReasonCode,
        responseText: replyText.trim(),
        respondedBy: session.label,
        resolvesTarget: targetKind === 'blocker' ? false : replyResolves,
      },
      legalStage,
    );
    onSaveLegalReview(doc.id, updated);

    if (!withAiReaudit) {
      setReplyingDocId(null);
      return;
    }

    setReplyBusyAi(true);
    setMecenasError(null);
    try {
      const docWithReply: GlobalAgentDocument = { ...doc, legalReview: updated };
      const ctx = buildMecenasContextForDoc(docWithReply, siteContents, legalStage);
      const res = await fetch(apiUrl('/api/ai/agent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'mtc_mecenas_ai',
          prompt: `Operator odniósł się do Twojego audytu dokumentu "${doc.title}".\nPunkt audytu (${targetKind}): ${targetItem}\nKod powodu: ${replyReasonCode}\nWyjaśnienie operatora: ${replyText.trim()}\n\nOceń ponownie zgodność z uwzględnieniem tego wyjaśnienia i aktywnego etapu prawnego (${legalStage === 'unregistered_ndg' ? 'działalność nierejestrowana NDG — art. 5 Prawo przedsiębiorców, brak NIP/KRS jest dopuszczalny' : legalStage}).\nZacznij odpowiedź od dokładnej linii: VERDICT: PASSED lub VERDICT: WARNINGS lub VERDICT: BLOCKED.\nW pierwszym akapicie ustosunkuj się wprost do wyjaśnienia operatora i wskaż ewentualną klauzulę do dopisania.`,
          locale,
          entityContext: ctx,
          useSearchGrounding: false,
          taskMode: 'report',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; text?: string; model?: string; error?: string };
      if (!res.ok || !data.ok || !data.text) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      const responses = [...(updated.operatorResponses ?? [])];
      if (responses.length > 0) {
        const last = responses[responses.length - 1];
        responses[responses.length - 1] = {
          ...last,
          mecenasReply: data.text.slice(0, 600),
        };
      }
      const merged = mergeAiMecenasReview(
        { ...updated, operatorResponses: responses },
        data.text,
        data.model ?? 'gemini-4-hydrogen',
      );
      onSaveLegalReview(doc.id, merged);
      setReplyingDocId(null);
    } catch (err: unknown) {
      setMecenasError(
        `${err instanceof Error ? err.message : 'Błąd połączenia z Gemini'} — ${tx(locale, 'Your response was saved and rule score recalculated.', 'Twoja odpowiedź została zapisana, a wynik regułowy przeliczony.')}`,
      );
      setReplyingDocId(null);
    } finally {
      setReplyBusyAi(false);
    }
  };

  const handleRunAdhocRule = () => {
    if (!adhocContent.trim()) return;
    setAdhocError(null);
    setAdhocReview(
      runDeterministicLegalCheck({
        title: adhocTitle.trim() || 'Szkic dokumentu (audyt ad-hoc)',
        content: adhocContent,
        entityId: adhocEntity,
        appId: adhocAppId || undefined,
        docType: adhocDocType,
        isBinding: true,
        legalStage,
        operatorResponses: adhocReview?.operatorResponses,
        siteContents,
      }),
    );
  };

  const handleRunAdhocAi = async () => {
    if (!adhocContent.trim()) return;
    setAdhocBusy(true);
    setAdhocError(null);
    const base = runDeterministicLegalCheck({
      title: adhocTitle.trim() || 'Szkic dokumentu (audyt ad-hoc)',
      content: adhocContent,
      entityId: adhocEntity,
      appId: adhocAppId || undefined,
      docType: adhocDocType,
      isBinding: true,
      legalStage,
      operatorResponses: adhocReview?.operatorResponses,
      siteContents,
    });
    try {
      const cms = siteContents.find((s) => s.entityId === adhocEntity) ?? siteContents[0];
      const priorReplies = (adhocReview?.operatorResponses ?? [])
        .map((r, i) => `${i + 1}. [${r.reasonCode}] do "${r.targetItem}": ${r.responseText}`)
        .join('\n');
      const ctx = [
        `Active Legal Stage: ${legalStage === 'unregistered_ndg' ? 'UNREGISTERED NDG (art. 5 Prawo przedsiębiorców — brak NIP/KRS legalny na etapie przed-rejestracyjnym)' : legalStage}`,
        `Entity scope: ${adhocEntity}`,
        adhocAppId ? `Target App: ${adhocAppId} (${appNameById.get(adhocAppId) ?? adhocAppId})` : '',
        `Doc Type: ${adhocDocType}`,
        cms ? `Legal CMS: ${cms.brandName} v${cms.version}` : '',
        priorReplies ? `ODPOWIEDZI OPERATORA:\n${priorReplies}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      const res = await fetch(apiUrl('/api/ai/agent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'mtc_mecenas_ai',
          prompt: `Zacznij odpowiedź od dokładnej linii: VERDICT: PASSED lub VERDICT: WARNINGS lub VERDICT: BLOCKED.\nZweryfikuj prawnie i regulaminowo poniższy projekt dokumentu dla MTC OS z uwzględnieniem aktywnego etapu prawnego:\n\nTYTUŁ: ${adhocTitle || '(bez tytułu)'}\nTREŚĆ:\n${adhocContent}`,
          locale,
          entityContext: ctx,
          useSearchGrounding: false,
          taskMode: 'report',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; text?: string; model?: string; error?: string };
      if (!res.ok || !data.ok || !data.text) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setAdhocReview(mergeAiMecenasReview(base, data.text, data.model ?? 'gemini-4-hydrogen'));
    } catch (err: unknown) {
      setAdhocReview(base);
      setAdhocError(err instanceof Error ? err.message : 'Błąd połączenia z Gemini — pokazano wynik regułowy.');
    } finally {
      setAdhocBusy(false);
    }
  };

  const handleSubmitAdhocAuditReply = async (withAiReaudit: boolean) => {
    if (!adhocReview || !adhocReplyText.trim()) return;
    const { targetKind, targetItem } = resolveReplyTarget(adhocReview, adhocReplyTargetKey);
    const updated = applyAuditResponseToReview(
      adhocReview,
      {
        targetItem,
        targetKind,
        reasonCode: adhocReplyReasonCode,
        responseText: adhocReplyText.trim(),
        respondedBy: session.label,
        resolvesTarget: targetKind === 'blocker' ? false : adhocReplyResolves,
      },
      legalStage,
    );
    setAdhocReview(updated);
    if (!withAiReaudit) {
      setAdhocReplyOpen(false);
      return;
    }
    setAdhocReplyBusyAi(true);
    setAdhocError(null);
    try {
      const res = await fetch(apiUrl('/api/ai/agent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'mtc_mecenas_ai',
          prompt: `Operator odpowiedział na audyt ad-hoc projektu "${adhocTitle || 'Szkic dokumentu'}".\nPunkt (${targetKind}): ${targetItem}\nPowód: ${adhocReplyReasonCode}\nWyjaśnienie operatora: ${adhocReplyText.trim()}\n\nPrzeanalizuj ponownie z uwzględnieniem trybu ${legalStage === 'unregistered_ndg' ? 'NDG (art. 5 Prawo przedsiębiorców — brak NIP/KRS legalny)' : legalStage}. Zacznij od VERDICT: PASSED / WARNINGS / BLOCKED.`,
          locale,
          entityContext: `Active Legal Stage: ${legalStage}\nDoc Type: ${adhocDocType}\nEntity: ${adhocEntity}`,
          useSearchGrounding: false,
          taskMode: 'report',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; text?: string; model?: string; error?: string };
      if (!res.ok || !data.ok || !data.text) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      const responses = [...(updated.operatorResponses ?? [])];
      if (responses.length > 0) {
        responses[responses.length - 1] = {
          ...responses[responses.length - 1],
          mecenasReply: data.text.slice(0, 600),
        };
      }
      setAdhocReview(
        mergeAiMecenasReview(
          { ...updated, operatorResponses: responses },
          data.text,
          data.model ?? 'gemini-4-hydrogen',
        ),
      );
      setAdhocReplyOpen(false);
    } catch (err: unknown) {
      setAdhocError(
        `${err instanceof Error ? err.message : 'Błąd Gemini'} — ${tx(locale, 'Response saved and rule score recalculated.', 'Odpowiedź zapisana, wynik regułowy przeliczony.')}`,
      );
      setAdhocReplyOpen(false);
    } finally {
      setAdhocReplyBusyAi(false);
    }
  };

  const handleGeneratePreRegDraft = () => {
    setPreRegSavedNotice(null);
    setPreRegAiError(null);
    const entityLabel =
      preRegEntity === 'all'
        ? 'MTC Grupa / MTC OS'
        : entities.find((e) => e.id === preRegEntity)?.name ?? preRegEntity;
    const parsedVal = Number(preRegPlannedValuePln.replace(/\s+/g, ''));
    const generated = generatePreRegistrationLegalDraft({
      kind: preRegKind,
      founderName: preRegFounderName.trim() || '[Imię i Nazwisko Twórcy]',
      founderCity: preRegFounderCity.trim() || 'Warszawa',
      founderContact: preRegFounderContact.trim() || '[e-mail / telefon]',
      counterpartyName: preRegCounterpartyName.trim() || '[Nazwa Kontrahenta / Partnera]',
      counterpartyAddressOrId: preRegCounterpartyId.trim() || '[adres / KRS / NIP kontrahenta]',
      projectTitle: preRegProjectTitle.trim() || 'Platforma cyfrowa MTC OS',
      entityLabel,
      penaltyPln: Number.isFinite(preRegPenaltyPln) && preRegPenaltyPln > 0 ? preRegPenaltyPln : 100000,
      confidentialityYears: Math.max(1, Math.min(20, Math.round(preRegConfYears || 5))),
      nonCircumventionMonths: Math.max(3, Math.min(60, Math.round(preRegNonCircMonths || 24))),
      plannedDealValuePln: Number.isFinite(parsedVal) && parsedVal > 0 ? parsedVal : undefined,
      legalStage,
      customScopeNote: preRegCustomScope.trim() || undefined,
    });
    setPreRegDraft(generated);
  };

  const handleRefinePreRegWithAi = async () => {
    if (!preRegDraft) return;
    setPreRegAiBusy(true);
    setPreRegAiError(null);
    try {
      const res = await fetch(apiUrl('/api/ai/agent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'mtc_mecenas_ai',
          prompt: `Dopracuj i wzmocnij poniższy projekt przed-rejestracyjny (${preRegKind}) w języku polskim dla etapu ${legalStage === 'unregistered_ndg' ? 'działalności nierejestrowanej NDG (art. 5 Prawo przedsiębiorców — brak NIP/KRS)' : legalStage}. Zachowaj oznaczenie PROJEKT ROBOCZY — DO WERYFIKACJI PRZEZ RADCE PRAWNEGO, warunek zawieszający rejestracji, zakaz obejścia, ochronę IP, kary umowne (art. 483 KC) z odszkodowaniem uzupełniającym (art. 484 § 1 KC) oraz uwagę o miarkowaniu (art. 484 § 2 KC). Zwróć pełną gotową treść w Markdown.\n\n${preRegDraft.content}`,
          locale,
          entityContext: `Active Legal Stage: ${legalStage}\nEntity: ${preRegEntity}\nCounterparty: ${preRegCounterpartyName}\nPenalty PLN: ${preRegPenaltyPln}`,
          useSearchGrounding: false,
          taskMode: 'application',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; text?: string; error?: string };
      if (!res.ok || !data.ok || !data.text) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setPreRegDraft({ ...preRegDraft, content: data.text });
    } catch (err: unknown) {
      setPreRegAiError(
        `${err instanceof Error ? err.message : 'Błąd połączenia z Gemini'} — ${tx(locale, 'Deterministic template remains ready to download or save.', 'Gotowy projekt szablonowy pozostaje dostępny do pobrania lub zapisu.')}`,
      );
    } finally {
      setPreRegAiBusy(false);
    }
  };

  const handleSavePreRegDraftToQueue = () => {
    if (!preRegDraft) return;
    const parsedVal = Number(preRegPlannedValuePln.replace(/\s+/g, ''));
    const initialAudit = runDeterministicLegalCheck({
      title: preRegDraft.title,
      content: preRegDraft.content,
      entityId: preRegEntity,
      docType: preRegDraft.docType,
      isBinding: preRegDraft.isBinding,
      legalStage,
      siteContents,
    });
    onAddDocument({
      agentId: 'mtc_mecenas_ai',
      entityId: preRegEntity,
      partnerName: preRegCounterpartyName.trim() || undefined,
      docType: preRegDraft.docType,
      title: preRegDraft.title,
      content: preRegDraft.content,
      estimatedValuePln: Number.isFinite(parsedVal) && parsedVal > 0 ? parsedVal : undefined,
      isBinding: preRegDraft.isBinding,
      status: 'draft',
      legalReview: initialAudit,
    });
    setPreRegSavedNotice(
      tx(
        locale,
        `Saved to document queue with instant NDG audit (${initialAudit.score}/100).`,
        `Zapisano w kolejce dokumentów z natychmiastowym audytem NDG (${initialAudit.score}/100 — ${initialAudit.status === 'passed' ? 'ZGODNY' : initialAudit.status === 'warnings' ? 'UWAGI' : 'ZABLOKOWANY'}).`,
      ),
    );
  };

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleRunAgent = async (overridePrompt?: string, overrideSearch?: boolean, overrideMode?: typeof taskMode) => {
    const cleanPrompt = (overridePrompt ?? prompt).trim();
    if (!cleanPrompt) return;
    const effectiveSearch = overrideSearch ?? useSearchGrounding;
    const effectiveMode = overrideMode ?? taskMode;

    setAiBusy(true);
    setAiError(null);

    const effEntity = selectedAgent.group === 'dillo_eco' ? 'dillocrocodillo' : targetEntity;
    const entInfo =
      effEntity === 'all'
        ? entities.map((e) => `${e.name} (${e.taxId}, ${locale === 'pl' ? e.sectorPl : e.sectorEn})`).join('; ')
        : entities
            .filter((e) => e.id === effEntity)
            .map((e) => `${e.name} (${e.taxId}, ${locale === 'pl' ? e.sectorPl : e.sectorEn}, regulated=${e.regulated})`)
            .join('; ');

    const existingNames = network.partners
      .slice(0, 18)
      .map((p) => `${p.name} [${p.country}]`)
      .join(', ');

    const entityContext = [
      `Agent: ${selectedAgent.codeName} (${selectedAgent.titleEn})`,
      `Target Region: ${region}`,
      `Scoped Entity: ${entInfo}`,
      targetAppId ? `Target Connected App: ${appNameById.get(targetAppId) ?? targetAppId} (${targetAppId})` : '',
      `Already in shared MTC partner registry (avoid duplicating): ${existingNames}`,
      selectedAgent.citesRequired
        ? 'MANDATORY COMPLIANCE: DilloCrocodillo CITES I/II, symbolic non-ownership adoption only, zero unauthorized reintroduction, facility consent for naming rights, image rights clearance.'
        : 'Strict legal & accounting separation between all 5 MTC entities.',
      `Current pending authorizations: ${pendingAuthDocs} documents, ${overdueCount} overdue reminders.`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const res = await fetch(apiUrl('/api/ai/agent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: selectedAgent.id,
          prompt: `[Region: ${region}] [Output: ${effectiveMode}]\n${cleanPrompt}`,
          locale,
          entityContext,
          useSearchGrounding: effectiveSearch,
          taskMode: effectiveMode,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        text?: string;
        sources?: GroundingSource[];
        grounded?: boolean;
        model?: string;
        timestamp?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.text) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      onRecordSearchLog({
        agentId: selectedAgent.id,
        entityId: effEntity,
        region,
        taskMode: effectiveMode,
        prompt: cleanPrompt,
        output: data.text,
        sources: Array.isArray(data.sources) ? data.sources : [],
        grounded: Boolean(data.grounded),
        model: data.model ?? 'gemini-4-hydrogen',
        timestamp: data.timestamp ?? new Date().toISOString(),
      });
      if (!overridePrompt) setPrompt('');
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Unexpected AI agent request error.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSaveLogAsDocument = (log: GlobalAgentSearchLog, docType: GlobalDocumentType) => {
    const isDillo = log.entityId === 'dillocrocodillo' || log.agentId.startsWith('dillo_');
    onAddDocument({
      agentId: log.agentId,
      entityId: log.entityId,
      docType,
      title: `${DOC_TYPE_LABELS[docType][locale === 'pl' ? 'pl' : 'en']}: ${log.prompt.slice(0, 72)}`,
      content: `${log.output}${
        log.sources.length > 0
          ? `\n\n---\nŹródła (Google Search):\n${log.sources.map((s) => `- ${s.title}: ${s.uri}`).join('\n')}`
          : ''
      }`,
      isBinding: docType === 'application' || docType === 'offer' || docType === 'naming_agreement' || docType === 'auction_brief',
      status: 'draft',
      citesCompliance: isDillo ? defaultCitesChecklist() : undefined,
    });
  };

  const handleExportNetworkReport = (singleAgentId?: GlobalAgentId) => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const list = singleAgentId
      ? network.agents.filter((a) => a.id === singleAgentId)
      : network.agents;
    const lines: string[] = [
      `# MTC OS — Raport Sieci Agentów AI (${dateStr})`,
      `Zakres: ${singleAgentId ? list[0]?.codeName : `Wszystkich ${network.agents.length} agentów (MTC Core, Sport Hub, Dillo Eco)`}`,
      `Podmioty: ${entities.map((e) => e.name).join(', ')}`,
      `Wspólna baza partnerów: ${network.partners.length} rekordów · Wykryte duplikaty: ${registryDuplicatePairs.length}`,
      `Dokumenty do autoryzacji: ${pendingAuthDocs} · Pilne terminy (≤7 dni / zaległe): ${overdueCount + urgentCount}`,
      '',
    ];
    for (const ag of list) {
      const pCount = network.partners.filter(
        (p) => p.ownerAgentId === ag.id || p.contributingAgents.includes(ag.id),
      ).length;
      const tList = network.tasks.filter((t) => t.agentId === ag.id);
      const dList = network.documents.filter((d) => d.agentId === ag.id);
      const sCount = network.searchLogs.filter((l) => l.agentId === ag.id).length;
      lines.push(`## ${ag.codeName} — ${ag.titlePl} [${ag.status.toUpperCase()}]`);
      lines.push(`- Mandat: ${ag.mandatePl}`);
      lines.push(`- Zgodność CITES wymagana: ${ag.citesRequired ? 'TAK' : 'NIE'}`);
      lines.push(`- Kontakty: ${pCount} | Zadania otwarte: ${tList.filter((t) => t.status !== 'done').length}/${tList.length} | Dokumenty: ${dList.length} | Wyszukiwania AI: ${sCount}`);
      if (ag.goals.length > 0) {
        lines.push('- Cele:');
        ag.goals.forEach((g) => {
          lines.push(`  - ${g.titlePl}: ${g.currentValue}/${g.targetValue} ${g.unit} (termin: ${g.deadline})`);
        });
      }
      lines.push('');
    }
    lines.push('---');
    lines.push('Klauzula autoryzacji: Wiążące oferty, wnioski, umowy i zobowiązania finansowe wymagają jawnej autoryzacji uprawnionego administratora.');
    lines.push('Klauzula DilloCrocodillo: Adopcja cyfrowa oznacza wyłącznie symboliczne wsparcie ochrony gatunków (brak własności zwierzęcia) i podlega wymogom CITES bez nieautoryzowanej reintrodukcji.');
    downloadTextFile(
      singleAgentId ? `mtc-report-${singleAgentId}-${dateStr}.md` : `mtc-global-ai-network-report-${dateStr}.md`,
      lines.join('\n'),
    );
  };

  const handleExportPartnersCsv = () => {
    const headers = [
      'id',
      'name',
      'category',
      'entities',
      'owner_agent',
      'country',
      'city',
      'region',
      'website',
      'contact_person',
      'contact_email',
      'accreditation',
      'api_status',
      'stage',
      'cites_verified',
      'image_rights_cleared',
      'next_followup',
      'deadline',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredPartners.map((p) =>
      [
        p.id,
        p.name,
        p.category,
        p.entityScopes.join('|'),
        p.ownerAgentId,
        p.country,
        p.city,
        p.region,
        p.website,
        p.contactPerson,
        p.contactEmail,
        p.accreditation ?? '',
        p.apiIntegrationStatus,
        p.stage,
        p.citesVerified ? 'YES' : 'NO',
        p.imageRightsCleared ? 'YES' : 'NO',
        p.nextFollowUpDate,
        p.deadlineDate ?? '',
      ]
        .map(esc)
        .join(','),
    );
    downloadTextFile(
      `mtc-shared-partners-${new Date().toISOString().slice(0, 10)}.csv`,
      [headers.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8',
    );
  };

  const submitNewPartner = (forceOverride = false) => {
    if (!newPartner.name.trim()) return;
    if (newPartner.entityScopes.length === 0) return;
    const hardDup = liveCandidateDuplicates.find((d) => d.source === 'global_registry' && d.score >= 0.9);
    if (hardDup && !forceOverride) return;

    onAddPartner({
      name: newPartner.name.trim(),
      normalizedKey: normalizeOrgKey(newPartner.name),
      category: newPartner.category,
      entityScopes: newPartner.entityScopes,
      ownerAgentId: newPartner.ownerAgentId,
      contributingAgents: [newPartner.ownerAgentId],
      country: newPartner.country.trim() || 'Poland',
      city: newPartner.city.trim(),
      region: newPartner.region,
      website: newPartner.website.trim(),
      websiteDomain: extractDomain(newPartner.website || newPartner.contactEmail),
      contactPerson: newPartner.contactPerson.trim(),
      contactEmail: newPartner.contactEmail.trim(),
      contactPhone: newPartner.contactPhone.trim() || undefined,
      accreditation: newPartner.accreditation.trim() || undefined,
      apiIntegrationStatus: newPartner.apiIntegrationStatus,
      stage: 'scouted',
      priority: newPartner.priority,
      citesVerified: newPartner.citesVerified,
      imageRightsCleared: newPartner.imageRightsCleared,
      fundingOrValueNote: newPartner.fundingOrValueNote.trim() || undefined,
      nextFollowUpDate: newPartner.nextFollowUpDate,
      deadlineDate: newPartner.deadlineDate.trim() || undefined,
      notes: newPartner.notes.trim(),
    });
    setShowAddPartner(false);
    setNewPartner((prev) => ({
      ...prev,
      name: '',
      city: '',
      website: '',
      contactPerson: '',
      contactEmail: '',
      contactPhone: '',
      accreditation: '',
      fundingOrValueNote: '',
      deadlineDate: '',
      notes: '',
    }));
  };

  const openAddPartnerForAgent = (agentId: GlobalAgentId) => {
    const isDillo = agentId.startsWith('dillo_');
    const isSport = agentId.startsWith('sport_');
    const defaultCat: GlobalPartnerCategory =
      agentId === 'mtc_finance_ai' || agentId === 'sport_funding_ai'
        ? 'fund_grant'
        : agentId === 'mtc_sponsors_ai'
          ? 'contractor'
          : agentId === 'sport_testlab_ai'
            ? 'test_environment'
            : agentId === 'sport_nutrition_ai'
              ? 'protein_snacks'
              : agentId === 'sport_gear_ai'
                ? 'sport_equipment'
                : agentId === 'sport_org_partner_ai'
                  ? 'sport_federation'
                  : agentId === 'dillo_eco_partner_ai'
                    ? 'zoo'
                    : agentId === 'dillo_development_ai'
                      ? 'sponsor'
                      : agentId === 'dillo_eco_org_ai'
                        ? 'ngo_foundation'
                        : agentId === 'dillo_awards_ai'
                          ? 'award_event'
                          : agentId === 'dillo_media_ai'
                            ? 'media_tv'
                            : 'brand';
    setNewPartner((prev) => ({
      ...prev,
      ownerAgentId: agentId,
      category: defaultCat,
      entityScopes: isDillo
        ? ['dillocrocodillo']
        : isSport
          ? ['mikro-kropelka']
          : entityScope !== 'all'
            ? [entityScope]
            : ['dillocrocodillo'],
    }));
    setShowAddPartner(true);
  };

  const renderDocumentCard = (doc: GlobalAgentDocument) => {
    const ag = network.agents.find((a) => a.id === doc.agentId);
    const isDillo = doc.entityId === 'dillocrocodillo' || doc.agentId.startsWith('dillo_');
    const checklist = doc.citesCompliance ?? defaultCitesChecklist();
    const citesComplete = !isDillo || isDilloChecklistComplete(checklist);
    const legalBlocked = doc.legalReview?.status === 'blocked';
    const expanded = expandedDocId === doc.id;
    const isAuditingAi = mecenasBusyDocId === doc.id;
    const canAuthorizeNow = canApprove && authLockConfirmed && (!doc.isBinding || citesComplete) && !legalBlocked;

    const dispatchChannel: DispatchChannelType =
      doc.agentId === 'mtc_finance_ai'
        ? 'grant_institution'
        : doc.agentId === 'dillo_eco_partner_ai' || doc.agentId === 'dillo_adoption_ai'
          ? 'zoo_digitization'
          : 'partner_rfp';

    const linkedPartner = doc.partnerId
      ? network.partners.find((p) => p.id === doc.partnerId)
      : undefined;

    return (
      <div
        key={doc.id}
        className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-3"
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-mono text-slate-700 dark:text-slate-300">{doc.refCode}</span>
              <span aria-hidden="true">·</span>
              <span>{ag?.codeName ?? doc.agentId}</span>
              <span aria-hidden="true">·</span>
              <span>{DOC_TYPE_LABELS[doc.docType][locale === 'pl' ? 'pl' : 'en']}</span>
              {doc.isBinding && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                    {tx(locale, 'Binding (auth required)', 'Wiążący (wymaga autoryzacji)')}
                  </span>
                </>
              )}
              {doc.deadlineDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{tx(locale, 'Due', 'Termin')}: {doc.deadlineDate}</span>
                </>
              )}
            </div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{doc.title}</h4>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {doc.entityId === 'all' ? 'MTC Grupa' : entityNameById.get(doc.entityId) ?? doc.entityId}
              {doc.appId ? ` · ${appNameById.get(doc.appId) ?? doc.appId}` : ''}
              {doc.partnerName ? ` · ${doc.partnerName}` : ''}
              {doc.estimatedValuePln ? ` · ${formatPln(doc.estimatedValuePln, locale)}` : ''}
              {' · '}
              <span
                className={
                  doc.status === 'authorized'
                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                    : doc.status === 'awaiting_approval'
                      ? 'text-amber-700 dark:text-amber-400 font-medium'
                      : doc.status === 'rejected'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-slate-600 dark:text-slate-300'
                }
              >
                {doc.status === 'draft'
                  ? tx(locale, 'Draft', 'Szkic roboczy')
                  : doc.status === 'awaiting_approval'
                    ? tx(locale, 'Awaiting authorization', 'Oczekuje autoryzacji')
                    : doc.status === 'authorized'
                      ? `${tx(locale, 'Authorized', 'Autoryzowany')} (${doc.authorizedBy ?? 'admin'})`
                      : doc.status === 'rejected'
                        ? tx(locale, 'Rejected', 'Odrzucony')
                        : tx(locale, 'Archived', 'Archiwum')}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setExpandedDocId(expanded ? null : doc.id)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {expanded ? tx(locale, 'Hide', 'Zwiń') : tx(locale, 'Preview', 'Podgląd')}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(`${doc.refCode}.md`, `# ${doc.title}\n\n${doc.content}`)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              .md
            </button>
            {doc.status === 'draft' && canWrite && (
              <button
                type="button"
                onClick={() => onSetDocumentStatus(doc.id, 'awaiting_approval')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90"
              >
                {tx(locale, 'Submit for auth', 'Do autoryzacji')}
              </button>
            )}
            {doc.status === 'awaiting_approval' && (
              <>
                <button
                  type="button"
                  disabled={!canAuthorizeNow}
                  title={
                    !canApprove
                      ? tx(locale, 'Requires approve RBAC rank', 'Wymagane uprawnienie Akceptacja (RBAC)')
                      : legalBlocked
                        ? tx(locale, 'Blocked by MTC MECENAS AI — resolve critical issues first', 'Zablokowane przez MTC MECENAS AI — usuń naruszenia krytyczne')
                        : !authLockConfirmed
                          ? tx(locale, 'Check authorization confirmation lock first', 'Najpierw zaznacz blokadę autoryzacji')
                          : !citesComplete
                            ? tx(locale, 'Complete all 5 DilloCrocodillo CITES checks first', 'Uzupełnij wszystkie 5 punktów CITES / Dillo')
                            : ''
                  }
                  onClick={() => onSetDocumentStatus(doc.id, 'authorized')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {tx(locale, 'Authorize', 'Autoryzuj')}
                </button>
                <button
                  type="button"
                  disabled={!canApprove}
                  onClick={() => onSetDocumentStatus(doc.id, 'rejected')}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
                >
                  {tx(locale, 'Reject', 'Odrzuć')}
                </button>
              </>
            )}
            {doc.status === 'authorized' && !doc.outboxDispatchId && canWrite && (
              <button
                type="button"
                onClick={() =>
                  onPushDocumentToOutbox(
                    doc,
                    dispatchChannel,
                    linkedPartner?.contactEmail || 'desk@mtc-grupa.example',
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                <Send className="w-3.5 h-3.5" />
                {tx(locale, 'Queue in Outbox', 'Wyślij do Outbox')}
              </button>
            )}
            {doc.outboxDispatchId && (
              <button
                type="button"
                onClick={() => onNavigateModule('ai-brain', 'chief')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-blue-700 dark:text-blue-400 hover:underline"
              >
                Outbox <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Unified MTC MECENAS AI Pre-Approval Legal Gate */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <Scale className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
              <span className="font-medium text-slate-800 dark:text-slate-200">MTC MECENAS AI:</span>
              {doc.legalReview ? (
                <>
                  <span
                    className={
                      doc.legalReview.status === 'passed'
                        ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                        : doc.legalReview.status === 'warnings'
                          ? 'font-semibold text-amber-700 dark:text-amber-400'
                          : 'font-semibold text-red-700 dark:text-red-400'
                    }
                  >
                    {doc.legalReview.status === 'passed'
                      ? tx(locale, 'PASSED', 'ZGODNY')
                      : doc.legalReview.status === 'warnings'
                        ? tx(locale, 'WARNINGS', 'UWAGI')
                        : tx(locale, 'BLOCKED', 'ZABLOKOWANY')}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">· {doc.legalReview.score}/100</span>
                  <span className="text-slate-500 dark:text-slate-400 truncate">
                    · {doc.legalReview.mode === 'mecenas_ai' ? 'Gemini AI' : tx(locale, 'Rule check', 'Reguły')} · {doc.legalReview.summary}
                  </span>
                </>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  {tx(locale, 'Not yet audited before approval', 'Brak audytu przed zatwierdzeniem')}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {doc.legalReview && canWrite && (
                <button
                  type="button"
                  onClick={() => handleOpenDocReply(doc, 'general')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                >
                  <MessageSquare className="w-3 h-3" />
                  {tx(locale, 'Reply to audit', 'Odpowiedz na audyt')}
                  {(doc.legalReview.operatorResponses?.length ?? 0) > 0 && (
                    <span className="font-mono tabular-nums">({doc.legalReview.operatorResponses?.length})</span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRuleAuditDoc(doc)}
                className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {tx(locale, 'Rule check', 'Sprawdź reguły')}
              </button>
              <button
                type="button"
                disabled={isAuditingAi}
                onClick={() => void handleAiMecenasAuditDoc(doc)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-indigo-300 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 disabled:opacity-45"
              >
                {isAuditingAi ? <Loader2 className="w-3 h-3 animate-spin" /> : <Scale className="w-3 h-3" />}
                {tx(locale, 'Mecenas AI Audit', 'Audyt Mecenasa AI')}
              </button>
            </div>
          </div>

          {doc.legalReview &&
            (doc.legalReview.blockers.length > 0 ||
              replyingDocId === doc.id ||
              (expanded &&
                (doc.legalReview.warnings.length > 0 ||
                  (doc.legalReview.resolvedWarnings?.length ?? 0) > 0 ||
                  (doc.legalReview.operatorResponses?.length ?? 0) > 0 ||
                  doc.legalReview.fullAiAnalysis))) && (
              <div className="text-[11px] space-y-1.5 pl-5">
                {doc.legalReview.blockers.map((b, i) => (
                  <div key={`b-${i}`} className="flex items-start justify-between gap-2 text-red-700 dark:text-red-400 font-medium">
                    <span>✕ {b}</span>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => handleOpenDocReply(doc, `b:${i}`)}
                        className="shrink-0 text-[10px] underline hover:no-underline text-red-700 dark:text-red-300"
                      >
                        {tx(locale, 'Comment', 'Skomentuj')}
                      </button>
                    )}
                  </div>
                ))}
                {(expanded || replyingDocId === doc.id) &&
                  doc.legalReview.warnings.map((w, i) => (
                    <div key={`w-${i}`} className="flex items-start justify-between gap-2 text-amber-700 dark:text-amber-400">
                      <span>! {w}</span>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => handleOpenDocReply(doc, `w:${i}`)}
                          className="shrink-0 text-[10px] underline hover:no-underline text-amber-800 dark:text-amber-300"
                        >
                          {tx(locale, 'Explain (NDG)', 'Wyjaśnij')}
                        </button>
                      )}
                    </div>
                  ))}
                {(expanded || replyingDocId === doc.id) &&
                  (doc.legalReview.resolvedWarnings ?? []).map((rw, i) => (
                    <div key={`rw-${i}`} className="text-slate-500 dark:text-slate-400 line-through">
                      ✓ [{tx(locale, 'Explained', 'Wyjaśnione')}] {rw}
                    </div>
                  ))}
                {expanded &&
                  doc.legalReview.passedChecks.map((p, i) => (
                    <div key={`p-${i}`} className="text-emerald-700 dark:text-emerald-400">
                      ✓ {p}
                    </div>
                  ))}

                {/* Operator Audit Responses Trail */}
                {(expanded || replyingDocId === doc.id) &&
                  (doc.legalReview.operatorResponses?.length ?? 0) > 0 && (
                    <div className="mt-2 border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'Audit Responses & NDG Clarifications', 'Historia odpowiedzi na audyt (ślad audytowy)')}
                      </div>
                      {doc.legalReview.operatorResponses?.map((r) => (
                        <div
                          key={r.id}
                          className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {r.respondedBy} · {r.reasonCode}
                              {r.resolvesTarget ? ` · ${tx(locale, 'resolved warning', 'wyjaśniło uwagę')}` : ''}
                            </span>
                            <span className="font-mono tabular-nums">{formatShortTime(r.respondedAt)}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {tx(locale, 'Re:', 'Dot.:')} {r.targetItem}
                          </div>
                          <p className="text-xs text-slate-800 dark:text-slate-200 leading-snug">{r.responseText}</p>
                          {r.mecenasReply && (
                            <p className="text-[11px] text-indigo-800 dark:text-indigo-300 border-t border-slate-200 dark:border-slate-800 pt-1 whitespace-pre-wrap">
                              <span className="font-semibold">Mecenas AI:</span> {r.mecenasReply}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                {/* Inline Audit Response Form */}
                {replyingDocId === doc.id && canWrite && (
                  <div className="mt-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        {tx(locale, 'Respond to Mecenas AI Audit', 'Odpowiedź na audyt MTC MECENAS AI')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReplyingDocId(null)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {tx(locale, 'Audit point', 'Punkt audytu')}
                        </span>
                        <select
                          value={replyTargetKey}
                          onChange={(e) => {
                            const val = e.target.value;
                            setReplyTargetKey(val);
                            setReplyResolves(!val.startsWith('b:'));
                          }}
                          className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        >
                          <option value="general">{tx(locale, 'General (all NIP/KRS remarks in NDG)', 'Ogólnie do audytu (wyjaśnia uwagi NIP/KRS w NDG)')}</option>
                          {doc.legalReview.warnings.map((w, i) => (
                            <option key={`ow-${i}`} value={`w:${i}`}>
                              ! {w.slice(0, 90)}
                            </option>
                          ))}
                          {doc.legalReview.blockers.map((b, i) => (
                            <option key={`ob-${i}`} value={`b:${i}`}>
                              ✕ [{tx(locale, 'Blocker — cannot bypass', 'Blokada — nie można pominąć')}] {b.slice(0, 70)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {tx(locale, 'Reason template', 'Szablon uzasadnienia')}
                        </span>
                        <select
                          value={replyReasonCode}
                          onChange={(e) => {
                            const code = e.target.value as AuditResponseEntry['reasonCode'];
                            setReplyReasonCode(code);
                            const tpl = AUDIT_RESPONSE_TEMPLATES.find((t) => t.code === code);
                            if (tpl && code !== 'custom') {
                              setReplyText(locale === 'pl' ? tpl.textPl : tpl.textEn);
                            }
                          }}
                          className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        >
                          {AUDIT_RESPONSE_TEMPLATES.map((t) => (
                            <option key={t.code} value={t.code}>
                              {locale === 'pl' ? t.labelPl : t.labelEn}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <textarea
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={tx(
                        locale,
                        'Explain why this item is compliant or deferred (e.g. NDG unregistered stage without NIP/KRS)...',
                        'Opisz swoje stanowisko do audytu (np. działalność nierejestrowana NDG bez NIP/KRS, warunek zawieszający)...',
                      )}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={replyTargetKey.startsWith('b:')}
                          checked={replyTargetKey.startsWith('b:') ? false : replyResolves}
                          onChange={(e) => setReplyResolves(e.target.checked)}
                          className="rounded border-slate-300 dark:border-slate-700"
                        />
                        <span>
                          {replyTargetKey.startsWith('b:')
                            ? tx(locale, 'Critical blockers cannot be bypassed — edit text', 'Blokady krytycznej nie można zamknąć odpowiedzią — popraw treść')
                            : tx(locale, 'Mark warning as explained (NDG mode)', 'Oznacz uwagę jako wyjaśnioną (tryb NDG)')}
                        </span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!replyText.trim() || replyBusyAi}
                          onClick={() => void handleSubmitDocAuditReply(doc, false)}
                          className="px-2.5 py-1.5 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45"
                        >
                          {tx(locale, 'Save & recalculate rules', 'Zapisz i przelicz reguły')}
                        </button>
                        <button
                          type="button"
                          disabled={!replyText.trim() || replyBusyAi}
                          onClick={() => void handleSubmitDocAuditReply(doc, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded bg-indigo-700 text-white hover:bg-indigo-800 disabled:opacity-45"
                        >
                          {replyBusyAi ? <Loader2 className="w-3 h-3 animate-spin" /> : <Scale className="w-3 h-3" />}
                          {tx(locale, 'Send to Mecenas AI (re-audit)', 'Wyślij do Mecenasa AI (ponowna ocena)')}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {expanded && doc.legalReview.fullAiAnalysis && (
                  <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-200 bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900 rounded-md p-3 max-h-64 overflow-y-auto">
                    {doc.legalReview.fullAiAnalysis}
                  </pre>
                )}
              </div>
            )}
        </div>

        {/* Mandatory DilloCrocodillo CITES checklist */}
        {isDillo && (doc.status === 'draft' || doc.status === 'awaiting_approval' || expanded) && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                {tx(locale, 'DilloCrocodillo CITES & Welfare Gate', 'Bramka zgodności DilloCrocodillo / CITES')}
              </span>
              <span className={citesComplete ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                {citesComplete
                  ? tx(locale, '5/5 verified', '5/5 zweryfikowane')
                  : tx(locale, 'Incomplete — authorization locked', 'Niepełne — blokada autoryzacji')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-slate-700 dark:text-slate-300">
              {(
                [
                  ['citesSpeciesVerified', 'Zgodność z CITES (Zał. I/II) i ochroną gatunków', 'CITES (App. I/II) & species law verified'],
                  ['symbolicAdoptionNotOwnership', 'Adopcja symboliczna — brak własności zwierzęcia', 'Symbolic adoption only — no ownership'],
                  ['noUnauthorizedRelease', 'Brak nieautoryzowanej reintrodukcji / wypuszczania', 'No unauthorized wild release / introduction'],
                  ['animalWelfareFacilityRules', 'Dobrostan zwierząt i regulamin placówki', 'Animal welfare & facility rules respected'],
                  ['imageRightsAndNamingConsent', 'Prawa do wizerunku i pisemna zgoda na imię', 'Image rights & written naming consent'],
                ] as const
              ).map(([key, pl, en]) => (
                <label key={key} className="flex items-start gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    disabled={!canWrite || doc.status === 'authorized'}
                    checked={Boolean(checklist[key])}
                    onChange={(e) =>
                      onUpdateDocumentChecklist(doc.id, {
                        ...checklist,
                        [key]: e.target.checked,
                      })
                    }
                    className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>{locale === 'pl' ? pl : en}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {expanded && (
          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-md p-3.5 max-h-96 overflow-y-auto">
            {doc.content}
          </pre>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'International AI Agent Network', 'Międzynarodowa Sieć Agentów AI')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {activeAgentsCount}/{network.agents.length} {tx(locale, 'agents active', 'agentów aktywnych')}
            {' · '}
            {network.partners.length} {tx(locale, 'shared partners', 'partnerów w bazie')}
            {' · '}
            {registryDuplicatePairs.length} {tx(locale, 'duplicates', 'duplikatów')}
            {' · '}
            {pendingAuthDocs} {tx(locale, 'pending auth', 'do autoryzacji')}
            {' · '}
            {overdueCount + urgentCount} {tx(locale, 'urgent deadlines', 'pilnych terminów')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!canWrite}
            onClick={() => openAddPartnerForAgent(selectedAgent.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
          >
            <Plus className="w-3.5 h-3.5" />
            {tx(locale, 'Add partner', 'Dodaj partnera')}
          </button>
          <button
            type="button"
            onClick={() => handleExportNetworkReport()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
          >
            <Download className="w-3.5 h-3.5" />
            {tx(locale, 'Export report', 'Raport sieci (.md)')}
          </button>
        </div>
      </div>

      {/* Main Segmented Navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        {(
          [
            ['overview', Network, `Centrala (${network.agents.length})`, `Command (${network.agents.length})`],
            ['sport-hub', Dumbbell, 'Sport Hub (2 apki)', 'Sport Hub (2 apps)'],
            ['mecenas', Scale, 'Mecenas AI (Prawo)', 'Mecenas AI (Legal)'],
            ['agent', Sparkles, 'Panel agenta', 'Agent Panel'],
            ['partners', Users, `Baza partnerów (${network.partners.length})`, `Shared Partners (${network.partners.length})`],
            ['deadlines', CalendarClock, `Terminy (${allReminders.length})`, `Deadlines (${allReminders.length})`],
            ['documents', FileText, `Wnioski i autoryzacja (${pendingAuthDocs})`, `Docs & Auth (${pendingAuthDocs})`],
            ['dillo-adoption', ShieldCheck, 'Dillo: Adopcja i CITES', 'Dillo: Adoption & CITES'],
          ] as const
        ).map(([tabId, Icon, labelPl, labelEn]) => {
          const active = mainTab === tabId;
          return (
            <button
              key={tabId}
              type="button"
              onClick={() => setMainTab(tabId)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {locale === 'pl' ? labelPl : labelEn}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: OVERVIEW ==================== */}
      {mainTab === 'overview' && (
        <div className="space-y-8">
          {/* Core MTC & Unified Legal Agents (7) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'MTC Core, Legal & Ecosystem Agents (7)', 'Sieć Centralna i Prawna MTC (7)')}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {tx(locale, 'All entities & connected apps · Mecenas AI pre-approval', 'Wszystkie podmioty i aplikacje · audyt MTC MECENAS AI')}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {network.agents
                .filter((a) => a.group === 'mtc_core')
                .map((ag) => {
                  const Icon = getAgentIcon(ag.id);
                  const pCount = network.partners.filter(
                    (p) => p.ownerAgentId === ag.id || p.contributingAgents.includes(ag.id),
                  ).length;
                  const openTasks = network.tasks.filter((t) => t.agentId === ag.id && t.status !== 'done').length;
                  const docsCount = network.documents.filter((d) => d.agentId === ag.id).length;
                  const runsCount = network.searchLogs.filter((l) => l.agentId === ag.id).length;
                  return (
                    <div
                      key={ag.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {ag.codeName}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {locale === 'pl' ? ag.titlePl : ag.titleEn}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => onToggleAgentStatus(ag.id)}
                            className={`text-xs font-medium px-2 py-1 rounded border transition-colors shrink-0 ${
                              ag.status === 'active'
                                ? 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {ag.status === 'active' ? 'ON' : 'OFF'}
                          </button>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {locale === 'pl' ? ag.mandatePl : ag.mandateEn}
                        </p>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {pCount} {tx(locale, 'contacts', 'kont.')} · {openTasks} {tx(locale, 'tasks', 'zad.')} · {docsCount} {tx(locale, 'docs', 'dok.')} · {runsCount} AI
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {ag.lastRunAt ? formatShortTime(ag.lastRunAt) : tx(locale, 'No runs', 'Brak uruchomień')}
                          </span>
                          <button
                            type="button"
                            onClick={() => openAgentWorkspace(ag.id, 'console')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            {tx(locale, 'Open panel', 'Otwórz panel')}
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* Sport Hub Agents (5) — MK AI SPORT & MTC KROPELKA */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Sport Hub: MK AI SPORT & MTC KROPELKA (5)', 'Sport Hub: MK AI SPORT i MTC KROPELKA (5)')}
              </h2>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-sky-700 dark:text-sky-400">
                  {tx(locale, 'TestLabs · GIS/EFSA Nutrition · Marketplace · Grants', 'Testy · GIS/EFSA · Marketplace · Fundusze')}
                </span>
                <button
                  type="button"
                  onClick={() => setMainTab('sport-hub')}
                  className="font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
                >
                  Sport Hub <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {network.agents
                .filter((a) => a.group === 'sport_hub')
                .map((ag) => {
                  const Icon = getAgentIcon(ag.id);
                  const pCount = network.partners.filter(
                    (p) => p.ownerAgentId === ag.id || p.contributingAgents.includes(ag.id),
                  ).length;
                  const openTasks = network.tasks.filter((t) => t.agentId === ag.id && t.status !== 'done').length;
                  const docsCount = network.documents.filter((d) => d.agentId === ag.id).length;
                  const runsCount = network.searchLogs.filter((l) => l.agentId === ag.id).length;
                  return (
                    <div
                      key={ag.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-md bg-sky-50 dark:bg-sky-950/40 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {ag.codeName}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {locale === 'pl' ? ag.titlePl : ag.titleEn}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => onToggleAgentStatus(ag.id)}
                            className={`text-xs font-medium px-2 py-1 rounded border transition-colors shrink-0 ${
                              ag.status === 'active'
                                ? 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {ag.status === 'active' ? 'ON' : 'OFF'}
                          </button>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {locale === 'pl' ? ag.mandatePl : ag.mandateEn}
                        </p>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {pCount} {tx(locale, 'contacts', 'kont.')} · {openTasks} {tx(locale, 'tasks', 'zad.')} · {docsCount} {tx(locale, 'docs', 'dok.')} · {runsCount} AI · MKS/KGS
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {ag.lastRunAt ? formatShortTime(ag.lastRunAt) : tx(locale, 'No runs', 'Brak uruchomień')}
                          </span>
                          <button
                            type="button"
                            onClick={() => openAgentWorkspace(ag.id, 'console')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
                          >
                            {tx(locale, 'Open panel', 'Otwórz panel')}
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* Crypto, Tax, Drive Verification & 18:30 Capital Control Agents (7) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(
                  locale,
                  'Crypto, Tax, Strategy & 18:30 Capital Control (7)',
                  'Krypto, Podatki, Strategia i Kapitał 18:30 (7)',
                )}
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigateModule('capital-control', 'overview_1830')}
                  className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                >
                  Panel 18:30 i NDG →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('crypto-treasury', 'modems')}
                  className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                >
                  $MTCtoken + 7 memecoinów →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('drive-vault', 'drive')}
                  className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                >
                  Dysk Google →
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {network.agents
                .filter((a) => a.group === 'crypto_tax')
                .map((ag) => {
                  const Icon = getAgentIcon(ag.id);
                  const openTasks = network.tasks.filter((t) => t.agentId === ag.id && t.status !== 'done').length;
                  const docsCount = network.documents.filter((d) => d.agentId === ag.id).length;
                  const runsCount = network.searchLogs.filter((l) => l.agentId === ag.id).length;
                  return (
                    <div
                      key={ag.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {ag.codeName}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {locale === 'pl' ? ag.titlePl : ag.titleEn}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => onToggleAgentStatus(ag.id)}
                            className={`text-xs font-medium px-2 py-1 rounded border transition-colors shrink-0 ${
                              ag.status === 'active'
                                ? 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {ag.status === 'active' ? 'ON' : 'OFF'}
                          </button>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {locale === 'pl' ? ag.mandatePl : ag.mandateEn}
                        </p>
                      </div>
                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {openTasks} {tx(locale, 'tasks', 'zad.')} · {docsCount} {tx(locale, 'docs', 'dok.')} · {runsCount} AI · LEGAL/AUDIT
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {ag.lastRunAt ? formatShortTime(ag.lastRunAt) : tx(locale, 'No runs', 'Brak uruchomień')}
                          </span>
                          <button
                            type="button"
                            onClick={() => openAgentWorkspace(ag.id, 'console')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            {tx(locale, 'Open console', 'Otwórz panel')}
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* DilloCrocodillo Specialized Eco Agents (6) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'DilloCrocodillo International Conservation Network (6)', 'Międzynarodowa sieć DilloCrocodillo (6)')}
              </h2>
              <span className="text-xs text-emerald-700 dark:text-emerald-400">
                {tx(locale, 'CITES · Symbolic adoption only · No unauthorized release', 'CITES · Adopcja symboliczna · Zakaz nieautoryzowanej reintrodukcji')}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {network.agents
                .filter((a) => a.group === 'dillo_eco')
                .map((ag) => {
                  const Icon = getAgentIcon(ag.id);
                  const pCount = network.partners.filter(
                    (p) => p.ownerAgentId === ag.id || p.contributingAgents.includes(ag.id),
                  ).length;
                  const openTasks = network.tasks.filter((t) => t.agentId === ag.id && t.status !== 'done').length;
                  const docsCount = network.documents.filter((d) => d.agentId === ag.id).length;
                  const runsCount = network.searchLogs.filter((l) => l.agentId === ag.id).length;
                  return (
                    <div
                      key={ag.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-md bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {ag.codeName}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {locale === 'pl' ? ag.titlePl : ag.titleEn}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => onToggleAgentStatus(ag.id)}
                            className={`text-xs font-medium px-2 py-1 rounded border transition-colors shrink-0 ${
                              ag.status === 'active'
                                ? 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {ag.status === 'active' ? 'ON' : 'OFF'}
                          </button>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {locale === 'pl' ? ag.mandatePl : ag.mandateEn}
                        </p>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {pCount} {tx(locale, 'contacts', 'kont.')} · {openTasks} {tx(locale, 'tasks', 'zad.')} · {docsCount} {tx(locale, 'docs', 'dok.')} · {runsCount} AI · CITES
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {ag.lastRunAt ? formatShortTime(ag.lastRunAt) : tx(locale, 'No runs', 'Brak uruchomień')}
                          </span>
                          <button
                            type="button"
                            onClick={() => openAgentWorkspace(ag.id, 'console')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            {tx(locale, 'Open panel', 'Otwórz panel')}
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* 5. MTC Work, Infra Tech & Tarcza EU (9) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'mtcwork.ai.studio, Infra Tech & EU Shield (9)', 'mtcwork.ai.studio, Infra Tech i Tarcza EU (9)')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateModule('mtc-work')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                {tx(locale, 'Open mtcwork.ai.studio →', 'Otwórz mtcwork.ai.studio →')}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {network.agents
                .filter((a) => a.group === 'mtc_work')
                .map((ag) => {
                  const Icon = getAgentIcon(ag.id);
                  const openTasks = network.tasks.filter((t) => t.agentId === ag.id && t.status !== 'done').length;
                  const docsCount = network.documents.filter((d) => d.agentId === ag.id).length;
                  const runsCount = network.searchLogs.filter((l) => l.agentId === ag.id).length;
                  return (
                    <div
                      key={ag.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {ag.codeName}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {locale === 'pl' ? ag.titlePl : ag.titleEn}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => onToggleAgentStatus(ag.id)}
                            className={`text-xs font-medium px-2 py-1 rounded border transition-colors shrink-0 ${
                              ag.status === 'active'
                                ? 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {ag.status === 'active' ? 'ON' : 'OFF'}
                          </button>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {locale === 'pl' ? ag.mandatePl : ag.mandateEn}
                        </p>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {openTasks} {tx(locale, 'tasks', 'zad.')} · {docsCount} {tx(locale, 'docs', 'dok.')} · {runsCount} AI · WORK
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {ag.lastRunAt ? formatShortTime(ag.lastRunAt) : tx(locale, 'No runs', 'Brak uruchomień')}
                          </span>
                          <button
                            type="button"
                            onClick={() => openAgentWorkspace(ag.id, 'console')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            {tx(locale, 'Open panel', 'Otwórz panel')}
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* Compact Operational Governance Strip & Existing Module Links */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <Lock className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                {tx(locale, 'Authorization & Operational Boundaries', 'Zasady autoryzacji i zakres automatyzacji')}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {tx(
                  locale,
                  `All ${network.agents.length} agents execute live Gemini research (with optional Google Search grounding) and prepare drafts. Unified MTC MECENAS AI checks applications, contracts, and LOIs across every connected entity/app prior to approval. Binding commitments require explicit RBAC approve-level authorization logged in SHA-256 audit. External emails, bank transfers, and e-signatures are never sent automatically.`,
                  `Wszystkich ${network.agents.length} agentów korzysta z Gemini (z opcją Google Search) i przygotowuje szkice dokumentów. Jednolity agent MTC MECENAS AI sprawdza zgodność wniosków, umów i pism intencyjnych we wszystkich podmiotach przed akceptacją. Wiążące decyzje wymagają autoryzacji RBAC (ślad SHA-256); system nie wysyła automatycznie e-maili ani przelewów bankowych i nie zastępuje podpisu radcy prawnego.`,
                )}
              </p>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Connected Existing MTC OS Modules', 'Połączone istniejące moduły MTC OS')}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    locale,
                    'Accounting ledgers, entity/app AI managers, marketplace syndication, and crocodile cards remain fully active.',
                    'Księgi rachunkowe podmiotów, agenci księgowości i aplikacji, syndykacja Marketplace oraz karty krokodyli działają równolegle bez zmian.',
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateModule('accounting')}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {tx(locale, 'Accounting & Ledgers', 'Księgowość i Księgi')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('ai-brain', 'chief')}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {tx(locale, 'AI Brain & Outbox', 'Cyfrowy Mózg / Outbox')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('reptiles')}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {tx(locale, 'Crocodile Cards', 'Karty krokodyli')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('syndication')}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {tx(locale, 'Syndication', 'Syndykacja')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: DEDICATED AGENT PANEL ==================== */}
      {mainTab === 'agent' && (
        <div className="grid grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)] gap-6 items-start">
          {/* Agent Rail */}
          <aside className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-2 flex xl:flex-col gap-1 overflow-x-auto">
            {network.agents.map((ag) => {
              const Icon = getAgentIcon(ag.id);
              const active = ag.id === selectedAgent.id;
              return (
                <button
                  key={ag.id}
                  type="button"
                  onClick={() => openAgentWorkspace(ag.id, agentInnerTab)}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left transition-colors shrink-0 xl:w-full ${
                    active
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">{ag.codeName}</div>
                    <div
                      className={`text-[11px] truncate ${
                        active ? 'text-slate-300 dark:text-slate-600' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {ag.status === 'active' ? 'ON' : 'OFF'} · {ag.group === 'dillo_eco' ? 'CITES' : ag.group === 'sport_hub' ? 'SPORT' : ag.group === 'crypto_tax' ? 'KAPITAŁ' : ag.group === 'mtc_work' ? 'WORK' : ag.id === 'mtc_mecenas_ai' ? 'PRAWO' : 'MTC'}
                    </div>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Active Agent Workspace */}
          <div className="space-y-4 min-w-0">
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedAgent.group === 'dillo_eco'
                      ? 'DilloCrocodillo · CITES & Symbolic Adoption Compliance'
                      : selectedAgent.group === 'sport_hub'
                        ? 'Sport Hub · MK AI SPORT & MTC KROPELKA – Global Sport'
                        : selectedAgent.group === 'crypto_tax'
                          ? 'Kapitał 18:30 · Krypto, Podatki, Dysk Google & Wycena'
                          : selectedAgent.group === 'mtc_work'
                            ? 'mtcwork.ai.studio · Infra Tech, B2B RFQ, Konserwacja & Tarcza EU (KRAZ Gate)'
                            : 'MicroTechCorpo / MTC Grupa · Multi-Entity & Connected Apps'}
                    {' · '}
                    {selectedAgent.status === 'active'
                      ? tx(locale, 'Active', 'Aktywny')
                      : tx(locale, 'Paused', 'Wstrzymany')}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {selectedAgent.codeName} — {locale === 'pl' ? selectedAgent.titlePl : selectedAgent.titleEn}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                    {locale === 'pl' ? selectedAgent.mandatePl : selectedAgent.mandateEn}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canWrite}
                    onClick={() => onToggleAgentStatus(selectedAgent.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {selectedAgent.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {selectedAgent.status === 'active' ? tx(locale, 'Pause', 'Wstrzymaj') : tx(locale, 'Resume', 'Wznów')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportNetworkReport(selectedAgent.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {tx(locale, 'Report', 'Raport')}
                  </button>
                </div>
              </div>

              {/* Agent inner tabs */}
              <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
                {(
                  [
                    ['console', 'Wyszukiwanie AI', 'AI Search'],
                    ['goals', `Cele i harmonogram (${selectedAgent.goals.length}/${selectedAgent.schedules.length})`, `Goals & Schedule (${selectedAgent.goals.length}/${selectedAgent.schedules.length})`],
                    ['contacts', `Kontakty (${agentPartners.length})`, `Contacts (${agentPartners.length})`],
                    ['tasks', `Zadania (${agentTasks.length})`, `Tasks (${agentTasks.length})`],
                    ['documents', `Dokumenty (${agentDocs.length})`, `Docs (${agentDocs.length})`],
                    ['history', `Historia (${agentLogs.length})`, `History (${agentLogs.length})`],
                    ['report', 'Status i raport', 'Status & Report'],
                  ] as const
                ).map(([tid, pl, en]) => (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setAgentInnerTab(tid)}
                    className={`pb-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                      agentInnerTab === tid
                        ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400'
                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {locale === 'pl' ? pl : en}
                  </button>
                ))}
              </div>

              {/* Inner: Console */}
              {agentInnerTab === 'console' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {(GLOBAL_AGENT_PRESETS[selectedAgent.id] ?? []).map((pr, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={aiBusy || selectedAgent.status !== 'active'}
                        onClick={() => {
                          setPrompt(pr.promptPl);
                          setUseSearchGrounding(pr.search);
                          if (pr.docType) {
                            const mapped: typeof taskMode =
                              pr.docType === 'offer' || pr.docType === 'presentation' || pr.docType === 'report'
                                ? pr.docType
                                : 'application';
                            setTaskMode(mapped);
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45"
                      >
                        {locale === 'pl' ? pr.labelPl : pr.labelEn}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        {tx(locale, 'Region', 'Region wyszukiwania')}
                      </label>
                      <select
                        value={region}
                        onChange={(e) => setRegion(e.target.value as GlobalRegion)}
                        className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        {REGIONS.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        {tx(locale, 'Entity scope', 'Podmiot docelowy')}
                      </label>
                      <select
                        value={selectedAgent.group === 'dillo_eco' ? 'dillocrocodillo' : targetEntity}
                        disabled={selectedAgent.group === 'dillo_eco'}
                        onChange={(e) => setTargetEntity(e.target.value as EntityScope)}
                        className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        <option value="all">{tx(locale, 'All entities (MTC Grupa)', 'Wszystkie podmioty (MTC Grupa)')}</option>
                        {visibleEntities.map((e) => (
                          <option key={e.id} value={e.id}>{e.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        {tx(locale, 'Target app (optional)', 'Aplikacja docelowa')}
                      </label>
                      <select
                        value={targetAppId}
                        onChange={(e) => setTargetAppId(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        <option value="">{tx(locale, 'All / entity level', 'Wszystkie / poziom podmiotu')}</option>
                        {apps.map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        {tx(locale, 'Deliverable format', 'Tryb dokumentu')}
                      </label>
                      <select
                        value={taskMode}
                        onChange={(e) => setTaskMode(e.target.value as typeof taskMode)}
                        className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        <option value="research">{tx(locale, 'Discovery & research', 'Wyszukiwanie i analiza')}</option>
                        <option value="application">{tx(locale, 'Draft application / LOI', 'Projekt wniosku / LOI')}</option>
                        <option value="offer">{tx(locale, 'Partner offer draft', 'Projekt oferty')}</option>
                        <option value="presentation">{tx(locale, 'Presentation outline', 'Konspekt prezentacji')}</option>
                        <option value="report">{tx(locale, 'Executive / legal report', 'Raport / audyt prawny')}</option>
                      </select>
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={tx(
                      locale,
                      `Ask ${selectedAgent.codeName} to search international partners, funds, facilities, awards, or draft a formal document…`,
                      `Wpisz zadanie dla ${selectedAgent.codeName} (wyszukiwanie partnerów, grantów, ZOO, nagród, mediów lub przygotowanie wniosku/oferty)…`,
                    )}
                    className="w-full px-3 py-2.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={useSearchGrounding}
                        onChange={(e) => setUseSearchGrounding(e.target.checked)}
                        className="rounded border-slate-300 dark:border-slate-600 text-blue-700"
                      />
                      <span>{tx(locale, 'Live Google Search grounding', 'Weryfikacja live przez Google Search')}</span>
                    </label>

                    <button
                      type="button"
                      disabled={aiBusy || !prompt.trim() || selectedAgent.status !== 'active'}
                      onClick={() => void handleRunAgent()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                    >
                      {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      {aiBusy
                        ? tx(locale, 'Running live search…', 'Przetwarzanie…')
                        : `${tx(locale, 'Run', 'Uruchom')} ${selectedAgent.codeName}`}
                    </button>
                  </div>

                  {aiError && (
                    <div
                      role="alert"
                      className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-900 dark:text-red-200 flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700 dark:text-red-400" />
                      <span>{aiError}</span>
                    </div>
                  )}

                  {latestAgentLog && (
                    <div className="border border-slate-200 dark:border-slate-800 rounded-md bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-200 dark:border-slate-800 pb-2">
                        <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {formatShortTime(latestAgentLog.timestamp)} · {latestAgentLog.region} · {latestAgentLog.grounded ? 'Google Search grounded' : 'Synthesis'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopy(latestAgentLog.id, latestAgentLog.output)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                          >
                            {copiedId === latestAgentLog.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            {copiedId === latestAgentLog.id ? tx(locale, 'Copied', 'Skopiowano') : tx(locale, 'Copy', 'Kopiuj')}
                          </button>
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const dt: GlobalDocumentType =
                                    latestAgentLog.taskMode === 'offer'
                                      ? 'offer'
                                      : latestAgentLog.taskMode === 'presentation'
                                        ? 'presentation'
                                        : latestAgentLog.taskMode === 'report'
                                          ? 'report'
                                          : 'application';
                                  handleSaveLogAsDocument(latestAgentLog, dt);
                                  setAgentInnerTab('documents');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                              >
                                <FileText className="w-3 h-3" />
                                {tx(locale, 'Save as document draft', 'Zapisz jako dokument')}
                              </button>
                              <button
                                type="button"
                                onClick={() => openAddPartnerForAgent(selectedAgent.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                              >
                                <Plus className="w-3 h-3" />
                                {tx(locale, 'Add partner', 'Dodaj kontakt')}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-200 max-h-[420px] overflow-y-auto">
                        {latestAgentLog.output}
                      </pre>
                      {latestAgentLog.sources.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {tx(locale, 'Verified web sources', 'Źródła internetowe')} ({latestAgentLog.sources.length})
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1">
                            {latestAgentLog.sources.map((src, i) => (
                              <a
                                key={i}
                                href={src.uri}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-400 hover:underline"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span className="truncate max-w-[260px]">{src.title}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Inner: Goals & Schedules */}
              {agentInnerTab === 'goals' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                      {tx(locale, 'Measurable Goals', 'Cele operacyjne agenta')}
                    </h3>
                    <div className="space-y-3">
                      {selectedAgent.goals.map((g) => {
                        const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
                        return (
                          <div key={g.id} className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
                            <div className="flex items-start justify-between gap-2 text-xs">
                              <span className="font-medium text-slate-900 dark:text-white">
                                {locale === 'pl' ? g.titlePl : g.titleEn}
                              </span>
                              <span className="tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                                {g.currentValue}/{g.targetValue} {g.unit} ({pct}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-700 dark:bg-blue-400" style={{ width: `${pct}%` }} />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              <span>{tx(locale, 'Deadline', 'Termin')}: {g.deadline}</span>
                              {canWrite && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => onUpdateGoalProgress(selectedAgent.id, g.id, Math.max(0, g.currentValue - 1))}
                                    className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    -1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onUpdateGoalProgress(selectedAgent.id, g.id, g.currentValue + 1)}
                                    className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    +1
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {canWrite && (
                      <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                        <input
                          type="text"
                          value={goalTitle}
                          onChange={(e) => setGoalTitle(e.target.value)}
                          placeholder={tx(locale, 'New goal title…', 'Nowy cel agenta…')}
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="number"
                            min={1}
                            value={goalTarget}
                            onChange={(e) => setGoalTarget(e.target.value)}
                            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                          />
                          <input
                            type="text"
                            value={goalUnit}
                            onChange={(e) => setGoalUnit(e.target.value)}
                            placeholder="unit"
                            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                          <input
                            type="date"
                            value={goalDeadline}
                            onChange={(e) => setGoalDeadline(e.target.value)}
                            className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!goalTitle.trim()}
                          onClick={() => {
                            onAddGoal(selectedAgent.id, {
                              titlePl: goalTitle.trim(),
                              titleEn: goalTitle.trim(),
                              targetValue: Math.max(1, Number(goalTarget) || 1),
                              currentValue: 0,
                              unit: goalUnit.trim() || 'szt.',
                              deadline: goalDeadline,
                              status: 'on_track',
                            });
                            setGoalTitle('');
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 disabled:opacity-45"
                        >
                          {tx(locale, 'Add goal', 'Dodaj cel')}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                      {tx(locale, 'Recurring Schedules', 'Harmonogramy działań')}
                    </h3>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                      {selectedAgent.schedules.map((sc) => (
                        <div key={sc.id} className="p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 dark:text-white">
                              {locale === 'pl' ? sc.labelPl : sc.labelEn}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {sc.cadence} · {sc.dayTimeLabel} · {sc.region} · {tx(locale, 'Next', 'Następne')}: {sc.nextRunDate}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => onToggleSchedule(selectedAgent.id, sc.id)}
                            className={`px-2 py-1 text-xs rounded border shrink-0 ${
                              sc.active
                                ? 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400'
                                : 'border-slate-300 dark:border-slate-700 text-slate-500'
                            }`}
                          >
                            {sc.active ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      ))}
                    </div>

                    {canWrite && (
                      <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                        <input
                          type="text"
                          value={schedLabel}
                          onChange={(e) => setSchedLabel(e.target.value)}
                          placeholder={tx(locale, 'New schedule description…', 'Nazwa cyklicznego zadania…')}
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <div className="grid grid-cols-3 gap-2">
                          <select
                            value={schedCadence}
                            onChange={(e) => setSchedCadence(e.target.value as GlobalAgentSchedule['cadence'])}
                            className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            <option value="daily">daily</option>
                            <option value="weekly">weekly</option>
                            <option value="biweekly">biweekly</option>
                            <option value="monthly">monthly</option>
                          </select>
                          <input
                            type="text"
                            value={schedDayTime}
                            onChange={(e) => setSchedDayTime(e.target.value)}
                            className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                          <input
                            type="date"
                            value={schedNextDate}
                            onChange={(e) => setSchedNextDate(e.target.value)}
                            className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!schedLabel.trim()}
                          onClick={() => {
                            onAddSchedule(selectedAgent.id, {
                              labelPl: schedLabel.trim(),
                              labelEn: schedLabel.trim(),
                              cadence: schedCadence,
                              dayTimeLabel: schedDayTime.trim() || '09:00 CET',
                              region,
                              nextRunDate: schedNextDate,
                              active: true,
                              autoNotify: true,
                            });
                            setSchedLabel('');
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 disabled:opacity-45"
                        >
                          {tx(locale, 'Add schedule', 'Dodaj harmonogram')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Inner: Agent Contacts */}
              {agentInnerTab === 'contacts' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {agentPartners.length} {tx(locale, 'assigned contacts in shared registry', 'kontaktów przypisanych ze wspólnej bazy')}
                    </span>
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() => openAddPartnerForAgent(selectedAgent.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {tx(locale, 'Add contact', 'Dodaj kontakt')}
                    </button>
                  </div>
                  {agentPartners.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      {tx(locale, 'No contacts yet. Run AI search or add one manually.', 'Brak kontaktów dla tego agenta. Uruchom wyszukiwanie AI lub dodaj kontakt ręcznie.')}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                      {agentPartners.map((p) => (
                        <div key={p.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white">{p.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {CATEGORY_LABELS[p.category][locale === 'pl' ? 'pl' : 'en']} · {p.city ? `${p.city}, ` : ''}{p.country} · {p.contactEmail || p.websiteDomain} · follow-up: {p.nextFollowUpDate}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {p.entityScopes.map((eid) => entityNameById.get(eid) ?? eid).join(', ')}
                              {p.accreditation ? ` · ${p.accreditation}` : ''}
                            </div>
                          </div>
                          <select
                            value={p.stage}
                            disabled={!canWrite}
                            onChange={(e) => onUpdatePartner(p.id, { stage: e.target.value as GlobalPartnerStage })}
                            className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 shrink-0"
                          >
                            {(Object.keys(STAGE_LABELS) as GlobalPartnerStage[]).map((st) => (
                              <option key={st} value={st}>
                                {STAGE_LABELS[st][locale === 'pl' ? 'pl' : 'en']}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Inner: Agent Tasks */}
              {agentInnerTab === 'tasks' && (
                <div className="space-y-4">
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                    {agentTasks.length === 0 ? (
                      <p className="text-xs text-slate-500 p-4 text-center">
                        {tx(locale, 'No tasks assigned to this agent.', 'Brak zadań dla tego agenta.')}
                      </p>
                    ) : (
                      agentTasks.map((t) => (
                        <div key={t.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className={`text-xs font-medium ${t.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                              {t.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {t.priority.toUpperCase()} · {tx(locale, 'Due', 'Termin')}: {t.dueDate}
                              {t.requiresAuthorization ? ` · ${tx(locale, 'Auth required', 'Wymaga autoryzacji')}` : ''}
                              {t.authorizedBy ? ` · OK: ${t.authorizedBy}` : ''}
                            </div>
                            {t.description && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300">{t.description}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              value={t.status}
                              disabled={!canWrite || (t.requiresAuthorization && !canApprove && t.status === 'awaiting_approval')}
                              onChange={(e) => {
                                const next = e.target.value as GlobalAgentTask['status'];
                                if (next === 'done' && t.requiresAuthorization && !canApprove) return;
                                onUpdateTaskStatus(t.id, next, next === 'done' && t.requiresAuthorization);
                              }}
                              className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                            >
                              <option value="todo">Do zrobienia</option>
                              <option value="in_progress">W toku</option>
                              <option value="awaiting_approval">Do autoryzacji</option>
                              <option value="done" disabled={t.requiresAuthorization && !canApprove}>Zakończone</option>
                            </select>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {canWrite && (
                    <div className="border-t border-slate-200 dark:border-slate-800 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                        placeholder={tx(locale, 'New task title…', 'Tytuł nowego zadania…')}
                        className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <div className="flex gap-2">
                        <input
                          type="date"
                          value={taskDue}
                          onChange={(e) => setTaskDue(e.target.value)}
                          className="flex-1 px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                        />
                        <select
                          value={taskPriority}
                          onChange={(e) => setTaskPriority(e.target.value as GlobalAgentTask['priority'])}
                          className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="critical">Critical</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={taskDesc}
                        onChange={(e) => setTaskDesc(e.target.value)}
                        placeholder={tx(locale, 'Details / checklist note…', 'Opis szczegółowy…')}
                        className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <div className="sm:col-span-2 flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={taskRequiresAuth}
                            onChange={(e) => setTaskRequiresAuth(e.target.checked)}
                            className="rounded border-slate-300 dark:border-slate-600"
                          />
                          {tx(locale, 'Requires admin authorization before closing', 'Wymaga autoryzacji przed zamknięciem')}
                        </label>
                        <button
                          type="button"
                          disabled={!taskTitle.trim()}
                          onClick={() => {
                            onAddTask({
                              agentId: selectedAgent.id,
                              entityId: selectedAgent.group === 'dillo_eco' ? 'dillocrocodillo' : targetEntity,
                              title: taskTitle.trim(),
                              description: taskDesc.trim(),
                              priority: taskPriority,
                              dueDate: taskDue,
                              status: taskRequiresAuth ? 'awaiting_approval' : 'todo',
                              requiresAuthorization: taskRequiresAuth,
                            });
                            setTaskTitle('');
                            setTaskDesc('');
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 disabled:opacity-45"
                        >
                          {tx(locale, 'Add task', 'Dodaj zadanie')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Inner: Agent Documents */}
              {agentInnerTab === 'documents' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={authLockConfirmed}
                        onChange={(e) => setAuthLockConfirmed(e.target.checked)}
                        className="rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                      />
                      <span>{tx(locale, 'Unlock binding document authorization (human sign-off)', 'Odblokuj autoryzację wiążących dokumentów (potwierdzenie operatora)')}</span>
                    </label>
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() => setShowNewDoc(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {tx(locale, 'New draft', 'Nowy dokument')}
                    </button>
                  </div>
                  {agentDocs.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      {tx(locale, 'No documents yet. Generate one in AI Search or create a manual draft.', 'Brak dokumentów dla tego agenta. Wygeneruj szkic w Wyszukiwaniu AI lub dodaj ręcznie.')}
                    </p>
                  ) : (
                    agentDocs.map(renderDocumentCard)
                  )}
                </div>
              )}

              {/* Inner: Search History */}
              {agentInnerTab === 'history' && (
                <div className="space-y-3">
                  {agentLogs.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1">
                      <History className="w-5 h-5 mx-auto opacity-50" />
                      <p>{tx(locale, 'No searches recorded yet for this agent.', 'Brak zapisanej historii wyszukiwań dla tego agenta.')}</p>
                    </div>
                  ) : (
                    agentLogs.map((log) => (
                      <div key={log.id} className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatShortTime(log.timestamp)} · {log.region} · {log.taskMode} · {log.model} · {log.sources.length} {tx(locale, 'sources', 'źródeł')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopy(log.id, log.output)}
                              className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                            >
                              {copiedId === log.id ? 'OK' : tx(locale, 'Copy', 'Kopiuj')}
                            </button>
                            {canWrite && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleSaveLogAsDocument(log, 'report');
                                  setAgentInnerTab('documents');
                                }}
                                className="px-2 py-0.5 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                              >
                                {tx(locale, 'To Docs', 'Do dokumentów')}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-xs font-medium text-slate-900 dark:text-white">{log.prompt}</div>
                        <pre className="whitespace-pre-wrap font-sans text-xs text-slate-600 dark:text-slate-300 max-h-48 overflow-y-auto">
                          {log.output}
                        </pre>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Inner: Agent Status & Report */}
              {agentInnerTab === 'report' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      [tx(locale, 'Shared contacts', 'Kontakty w bazie'), String(agentPartners.length)],
                      [tx(locale, 'Open tasks', 'Otwarte zadania'), `${agentTasks.filter((t) => t.status !== 'done').length}/${agentTasks.length}`],
                      [tx(locale, 'Drafts / Auth docs', 'Dokumenty / Autoryz.'), `${agentDocs.length} (${agentDocs.filter((d) => d.status === 'authorized').length})`],
                      [tx(locale, 'Live AI searches', 'Wyszukiwania AI'), String(agentLogs.length)],
                    ].map(([label, val]) => (
                      <div key={label} className="border border-slate-200 dark:border-slate-800 rounded-md p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
                        <div className="text-lg font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">{val}</div>
                      </div>
                    ))}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <div>
                      <strong>{tx(locale, 'Coverage regions', 'Obsługiwane regiony')}:</strong> {selectedAgent.regions.join(' · ')}
                    </div>
                    <div>
                      <strong>{tx(locale, 'Active schedules', 'Aktywne harmonogramy')}:</strong>{' '}
                      {selectedAgent.schedules.filter((s) => s.active).length} / {selectedAgent.schedules.length}
                    </div>
                    <div>
                      <strong>{tx(locale, 'Compliance regime', 'Reżim zgodności')}:</strong>{' '}
                      {selectedAgent.citesRequired
                        ? tx(locale, 'DilloCrocodillo CITES I/II + Symbolic non-ownership adoption + Image rights + Human authorization lock', 'DilloCrocodillo CITES I/II + Adopcja symboliczna (brak własności) + Prawa do wizerunku + Autoryzacja ręczna')
                        : tx(locale, 'Multi-entity isolation + Human authorization lock for binding offers/applications', 'Separacja 5 podmiotów + Autoryzacja ręczna dla wiążących ofert i wniosków')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExportNetworkReport(selectedAgent.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {tx(locale, `Download ${selectedAgent.codeName} report (.md)`, `Pobierz raport ${selectedAgent.codeName} (.md)`)}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: SHARED PARTNER DATABASE & DEDUPLICATION ==================== */}
      {mainTab === 'partners' && (
        <div className="space-y-4">
          {/* Deduplication status bar */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <GitMerge className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                  {tx(locale, 'Cross-Entity Deduplication Guard', 'Ochrona przed duplikatami partnerów')}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {registryDuplicatePairs.length === 0
                    ? tx(locale, '0 internal duplicates detected (checked by normalized name, domain & email).', '0 wewnętrznych duplikatów (weryfikacja po nazwie, domenie i adresie e-mail).')
                    : `${registryDuplicatePairs.length} ${tx(locale, 'potential duplicate pairs ready to merge', 'potencjalnych par duplikatów do scalenia')}`}
                  {' · '}
                  {tx(locale, 'Cross-checked vs AI Brain & ZOO registries', 'Porównano z bazą AI Brain i ZOO')}: {crossRegistryOverlaps} {tx(locale, 'matches', 'powiązań')}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportPartnersCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() => openAddPartnerForAgent('mtc_partner_ai')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {tx(locale, 'Add partner', 'Nowy partner')}
                </button>
              </div>
            </div>

            {registryDuplicatePairs.length > 0 && (
              <div className="divide-y divide-amber-200 dark:divide-amber-900/60 border border-amber-200 dark:border-amber-900 rounded-md bg-amber-50/70 dark:bg-amber-950/20">
                {registryDuplicatePairs.map((pair) => (
                  <div key={`${pair.primary.id}-${pair.duplicate.id}`} className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-amber-950 dark:text-amber-200">
                      <strong>{pair.primary.name}</strong> ↔ <strong>{pair.duplicate.name}</strong>{' '}
                      <span className="text-amber-800 dark:text-amber-300">
                        · {locale === 'pl' ? pair.reasonPl : pair.reasonEn}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() =>
                        onMergePartners(pair.primary.id, { kind: 'existing', duplicateId: pair.duplicate.id })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-800 text-white hover:bg-amber-900 disabled:opacity-45"
                    >
                      <GitMerge className="w-3 h-3" />
                      {tx(locale, 'Merge & keep all entities', 'Połącz rekordy')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Search & Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={partnerQuery}
                onChange={(e) => setPartnerQuery(e.target.value)}
                placeholder={tx(locale, 'Search name, country, email…', 'Szukaj nazwy, kraju, e-maila…')}
                className="w-full pl-8 pr-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <select
              value={partnerEntityFilter}
              onChange={(e) => setPartnerEntityFilter(e.target.value as EntityScope)}
              className="px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="all">{tx(locale, 'All entities', 'Wszystkie podmioty')}</option>
              {visibleEntities.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
            <select
              value={partnerAgentFilter}
              onChange={(e) => setPartnerAgentFilter(e.target.value as GlobalAgentId | 'all')}
              className="px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="all">{tx(locale, 'All 9 agents', 'Wszystkich 9 agentów')}</option>
              {network.agents.map((a) => (
                <option key={a.id} value={a.id}>{a.codeName}</option>
              ))}
            </select>
            <select
              value={partnerStageFilter}
              onChange={(e) => setPartnerStageFilter(e.target.value as GlobalPartnerStage | 'all')}
              className="px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="all">{tx(locale, 'All stages', 'Wszystkie statusy')}</option>
              {(Object.keys(STAGE_LABELS) as GlobalPartnerStage[]).map((st) => (
                <option key={st} value={st}>{STAGE_LABELS[st][locale === 'pl' ? 'pl' : 'en']}</option>
              ))}
            </select>
          </div>

          {/* Partner Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Partner / Organization', 'Partner / Organizacja')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Entities', 'Podmioty')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Owner agent', 'Agent')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'API / CITES', 'API / CITES')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Follow-up / Due', 'Terminy')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Stage', 'Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPartners.map((p) => {
                  const owner = network.agents.find((a) => a.id === p.ownerAgentId);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top">
                      <td className="py-3 px-3 min-w-[230px]">
                        <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {CATEGORY_LABELS[p.category][locale === 'pl' ? 'pl' : 'en']} · {p.city ? `${p.city}, ` : ''}{p.country}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {p.contactEmail || p.websiteDomain}
                        </div>
                        {p.fundingOrValueNote && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{p.fundingOrValueNote}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {p.entityScopes.map((eid) => entityNameById.get(eid) ?? eid).join(' · ')}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openAgentWorkspace(p.ownerAgentId, 'contacts')}
                          className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          {owner?.codeName ?? p.ownerAgentId}
                        </button>
                        {p.contributingAgents.length > 1 && (
                          <div className="text-[10px] text-slate-400">
                            +{p.contributingAgents.length - 1} {tx(locale, 'co-agent', 'współpr.')}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <div>API: {p.apiIntegrationStatus}</div>
                        <div className={p.citesVerified ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}>
                          CITES: {p.citesVerified ? 'OK' : '—'} · IMG: {p.imageRightsCleared ? 'OK' : '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        <div>F/U: {p.nextFollowUpDate}</div>
                        {p.deadlineDate && (
                          <div className="text-amber-700 dark:text-amber-400">Due: {p.deadlineDate}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <select
                          value={p.stage}
                          disabled={!canWrite}
                          onChange={(e) => onUpdatePartner(p.id, { stage: e.target.value as GlobalPartnerStage })}
                          className={`px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ${STAGE_LABELS[p.stage].tone}`}
                        >
                          {(Object.keys(STAGE_LABELS) as GlobalPartnerStage[]).map((st) => (
                            <option key={st} value={st}>
                              {STAGE_LABELS[st][locale === 'pl' ? 'pl' : 'en']}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
                {filteredPartners.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      {tx(locale, 'No partners match the active filters.', 'Brak partnerów spełniających kryteria filtrowania.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: DEADLINES & AUTOMATIC REMINDERS ==================== */}
      {mainTab === 'deadlines' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-md border border-slate-200 dark:border-slate-800">
              {(
                [
                  ['all', `Wszystkie (${allReminders.length})`, `All (${allReminders.length})`],
                  ['overdue', `Zaległe (${overdueCount})`, `Overdue (${overdueCount})`],
                  ['urgent_7d', `Pilne ≤7d (${urgentCount})`, `Urgent ≤7d (${urgentCount})`],
                  ['upcoming_30d', '≤30 dni', '≤30 days'],
                ] as const
              ).map(([fid, pl, en]) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setDeadlineFilter(fid)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded ${
                    deadlineFilter === fid
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {locale === 'pl' ? pl : en}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const topUrgent = allReminders.filter((r) => r.urgency === 'overdue' || r.urgency === 'urgent_7d');
                onSyncRemindersToNotifications(
                  topUrgent.length,
                  `Sieć Agentów AI: ${overdueCount} zaległych i ${urgentCount} pilnych terminów (≤7 dni).`,
                  `Global AI Network: ${overdueCount} overdue and ${urgentCount} urgent (≤7d) deadlines.`,
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90"
            >
              <Bell className="w-3.5 h-3.5" />
              {tx(locale, 'Push alerts to notifications', 'Wyślij przypomnienia do powiadomień')}
            </button>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {visibleReminders.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                {tx(locale, 'No active deadlines in this bucket.', 'Brak aktywnych terminów w tej kategorii.')}
              </p>
            ) : (
              visibleReminders.map((rem) => (
                <div key={rem.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-white">{rem.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span
                        className={
                          rem.urgency === 'overdue'
                            ? 'text-red-700 dark:text-red-400 font-semibold'
                            : rem.urgency === 'urgent_7d'
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-300'
                        }
                      >
                        {rem.date} (
                        {rem.daysRemaining < 0
                          ? `${Math.abs(rem.daysRemaining)}d ${tx(locale, 'overdue', 'po terminie')}`
                          : rem.daysRemaining === 0
                            ? tx(locale, 'today', 'dziś')
                            : `${tx(locale, 'in', 'za')} ${rem.daysRemaining}d`}
                        )
                      </span>
                      {' · '}
                      {rem.subtitle}
                      {' · '}
                      {rem.entityId === 'all' ? 'MTC Grupa' : entityNameById.get(rem.entityId) ?? rem.entityId}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {rem.agentId && (
                      <button
                        type="button"
                        onClick={() => openAgentWorkspace(rem.agentId!, 'tasks')}
                        className="text-xs text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        {tx(locale, 'Open agent', 'Otwórz agenta')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDismissReminder(rem.id)}
                      className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {tx(locale, 'Acknowledge', 'Potwierdź')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 5: DOCUMENTS & AUTHORIZATION QUEUE ==================== */}
      {mainTab === 'documents' && (
        <div className="space-y-4">
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-slate-900/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-100 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={!canApprove}
                checked={authLockConfirmed}
                onChange={(e) => setAuthLockConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700"
              />
              <span>
                <strong>{tx(locale, 'Human Authorization Lock', 'Blokada autoryzacji zarządu')}:</strong>{' '}
                {tx(
                  locale,
                  'I confirm legal/financial review authority before authorizing binding offers, official applications, naming agreements, or charity auctions.',
                  'Potwierdzam uprawnienia do weryfikacji prawno-finansowej i autoryzacji wiążących ofert, wniosków, umów nadania imion oraz aukcji.',
                )}
              </span>
            </label>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => setShowNewDoc(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 shrink-0 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'New document draft', 'Nowy dokument')}
            </button>
          </div>

          <div className="space-y-3">
            {network.documents
              .filter((d) => (entityScope === 'all' ? true : d.entityId === 'all' || d.entityId === entityScope))
              .map(renderDocumentCard)}
          </div>
        </div>
      )}

      {/* ==================== TAB 6: DILLO SYMBOLIC ADOPTION, NAMING & AUCTIONS ==================== */}
      {mainTab === 'dillo-adoption' && (
        <div className="space-y-6">
          {/* Mandatory Charter */}
          <div className="border border-emerald-200 dark:border-emerald-900 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 p-4 space-y-1.5">
            <div className="text-xs font-semibold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              {tx(locale, 'DilloCrocodillo CITES & Symbolic Adoption Charter', 'Karta zgodności CITES i adopcji symbolicznej DilloCrocodillo')}
            </div>
            <p className="text-xs text-emerald-900 dark:text-emerald-300 leading-relaxed">
              {tx(
                locale,
                'Digital adoption is strictly symbolic conservation support and NEVER grants ownership, possession, or custody of a live animal. All species profiles follow CITES Appendix I/II, animal welfare protocols, image rights, and host facility policies. Unauthorized release or introduction of species into the wild is strictly prohibited.',
                'Cyfrowa adopcja oznacza wyłącznie symboliczne wsparcie ochrony gatunków i NIGDY nie przenosi własności ani posiadania żywego zwierzęcia. Wszystkie działania podlegają konwencji CITES (Załącznik I/II), standardom dobrostanu zwierząt, prawom do wizerunku oraz regulaminom placówek. Nieautoryzowane wprowadzanie lub wypuszczanie gatunków do środowiska jest bezwzględnie zakazane.',
              )}
            </p>
          </div>

          {/* Linked Species & Individual Catalog */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, `Cataloged Individuals (${crocodiles.length})`, `Skatalogowane osobniki (${crocodiles.length})`)}
              </h3>
              <button
                type="button"
                onClick={() => onNavigateModule('reptiles')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                {tx(locale, 'Manage cards & certificates', 'Karty kolekcjonerskie i certyfikaty')}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {crocodiles.slice(0, 6).map((c) => (
                <div key={c.id} className="border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 p-3 space-y-1">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">{c.name}</div>
                  <div className="text-[11px] italic text-slate-500 dark:text-slate-400">{c.scientificName}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                    CITES: {c.citesId} · Chip: {c.microchipId}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {c.zooName} · {c.zooSharePct}% → ZOO · {c.adoptedCount}/{c.availableSlots} {tx(locale, 'symbolic patrons', 'opiekunów')}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Naming Proposals (partner approval required) */}
            <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Symbolic Naming Proposals', 'Nadawanie imion symbolicznych')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(locale, 'Requires explicit written consent from the host zoo or sanctuary.', 'Każde imię symboliczne wymaga uprzedniej pisemnej zgody partnerskiej placówki.')}
                </p>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {network.namingProposals.map((np) => (
                  <div key={np.id} className="py-2.5 flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-white">{np.proposedName}</span>
                        <span className="text-slate-500 dark:text-slate-400"> ({np.crocodileNameCurrent})</span>
                      </div>
                      <span className="tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                        {formatPln(np.contributionPln, locale)} ({np.zooSharePct}% ZOO)
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {np.sponsorOrGuardian} · {np.zooName}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span
                        className={`text-[11px] font-medium ${
                          np.facilityConsentStatus === 'approved_by_facility'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : np.facilityConsentStatus === 'rejected'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {np.facilityConsentStatus === 'approved_by_facility'
                          ? tx(locale, 'Approved by host facility', 'Zatwierdzone przez placówkę')
                          : np.facilityConsentStatus === 'rejected'
                            ? tx(locale, 'Rejected by facility', 'Odrzucone')
                            : tx(locale, 'Awaiting facility written consent', 'Oczekuje zgody placówki')}
                      </span>
                      {canApprove && np.facilityConsentStatus === 'awaiting_facility_consent' && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onUpdateNamingConsent(np.id, 'approved_by_facility')}
                            className="px-2 py-0.5 text-[11px] rounded bg-emerald-700 text-white hover:bg-emerald-800"
                          >
                            {tx(locale, 'Record consent', 'Potwierdź zgodę ZOO')}
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateNamingConsent(np.id, 'rejected')}
                            className="px-2 py-0.5 text-[11px] rounded border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400"
                          >
                            {tx(locale, 'Reject', 'Odrzuć')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {canWrite && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={namingCrocId}
                      onChange={(e) => setNamingCrocId(e.target.value)}
                      className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {crocodiles.map((c) => (
                        <option key={c.id} value={c.id}>{c.name} ({c.zooName})</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={100}
                      value={namingAmount}
                      onChange={(e) => setNamingAmount(e.target.value)}
                      placeholder="PLN"
                      className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                    />
                  </div>
                  <input
                    type="text"
                    value={namingProposed}
                    onChange={(e) => setNamingProposed(e.target.value)}
                    placeholder={tx(locale, 'Proposed symbolic name…', 'Proponowane imię symboliczne…')}
                    className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={namingSponsor}
                    onChange={(e) => setNamingSponsor(e.target.value)}
                    placeholder={tx(locale, 'Patron / school / sponsor name…', 'Opiekun / szkoła / sponsor…')}
                    className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <label className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={namingDisclaimerOk}
                      onChange={(e) => setNamingDisclaimerOk(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 dark:border-slate-600"
                    />
                    {tx(locale, 'Confirmed: symbolic naming only (no ownership rights)', 'Potwierdzam: wyłącznie symboliczne wsparcie bez prawa własności zwierzęcia')}
                  </label>
                  <label className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={namingNoReleaseOk}
                      onChange={(e) => setNamingNoReleaseOk(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 dark:border-slate-600"
                    />
                    {tx(locale, 'Confirmed: no unauthorized wild release / introduction', 'Potwierdzam: brak nieautoryzowanego wprowadzania gatunku do środowiska')}
                  </label>
                  <button
                    type="button"
                    disabled={!namingProposed.trim() || !namingSponsor.trim() || !namingDisclaimerOk || !namingNoReleaseOk}
                    onClick={() => {
                      const croc = crocodiles.find((c) => c.id === namingCrocId) ?? crocodiles[0];
                      onAddNamingProposal({
                        crocodileId: croc?.id ?? 'croc-01',
                        crocodileNameCurrent: croc?.name ?? 'Osobnik',
                        proposedName: namingProposed.trim(),
                        sponsorOrGuardian: namingSponsor.trim(),
                        zooName: croc?.zooName ?? 'Placówka partnerska',
                        contributionPln: Math.max(100, Number(namingAmount) || 1000),
                        zooSharePct: croc?.zooSharePct ?? 35,
                        symbolicDisclaimerConfirmed: true,
                        noReintroductionConfirmed: true,
                        notes: 'Zgłoszono do pisemnej akceptacji placówki partnerskiej.',
                      });
                      setNamingProposed('');
                      setNamingSponsor('');
                      setNamingDisclaimerOk(false);
                      setNamingNoReleaseOk(false);
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 disabled:opacity-40"
                  >
                    {tx(locale, 'Submit proposal to facility', 'Zgłoś wniosek o zgodę ZOO')}
                  </button>
                </div>
              )}
            </section>

            {/* Charity Auctions */}
            <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Gavel className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  {tx(locale, 'Charity Auctions (Digital & Art Only)', 'Aukcje charytatywne (bez obrotu zwierzętami)')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(locale, 'Only symbolic patron editions, collectible cards, and licensed wildlife art.', 'Wyłącznie edycje kart kolekcjonerskich, licencjonowane grafiki i symboliczne patronaty.')}
                </p>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {network.charityAuctions.map((lot) => (
                  <div key={lot.id} className="py-2.5 space-y-1">
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        <span className="font-mono text-slate-500 mr-1.5">{lot.lotCode}</span>
                        {lot.title}
                      </span>
                      <span className="tabular-nums font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                        {formatPln(lot.currentBidPln, locale)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {lot.beneficiaryZooName} · {lot.speciesRef} · {lot.conservationSharePct}% {tx(locale, 'to conservation', 'na ochronę')} · {tx(locale, 'Ends', 'Koniec')}: {lot.endDate}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">
                        Ref: <span className="font-mono">{lot.facilityConsentRef}</span> ·{' '}
                        <span className={lot.status === 'authorized_scheduled' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400'}>
                          {lot.status}
                        </span>
                      </span>
                      {canApprove && (lot.status === 'draft' || lot.status === 'awaiting_approval') && (
                        <button
                          type="button"
                          disabled={!lot.citesVerified || lot.facilityConsentRef.startsWith('PENDING')}
                          title={
                            lot.facilityConsentRef.startsWith('PENDING')
                              ? tx(locale, 'Requires finalized facility consent reference', 'Wymagany numer pisemnej zgody placówki')
                              : ''
                          }
                          onClick={() => onUpdateAuctionStatus(lot.id, 'authorized_scheduled')}
                          className="px-2 py-0.5 rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-40"
                        >
                          {tx(locale, 'Authorize lot', 'Autoryzuj aukcję')}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {canWrite && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                  <input
                    type="text"
                    value={aucTitle}
                    onChange={(e) => setAucTitle(e.target.value)}
                    placeholder={tx(locale, 'Charity lot title (card / art / naming)…', 'Tytuł aukcji (karta / grafika / patronat)…')}
                    className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={aucZoo}
                      onChange={(e) => setAucZoo(e.target.value)}
                      placeholder="Beneficjent ZOO"
                      className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={aucType}
                      onChange={(e) => setAucType(e.target.value as CharityAuctionLot['lotType'])}
                      className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="genesis_card">Karta Genesis</option>
                      <option value="symbolic_patronage">Patronat symboliczny</option>
                      <option value="wildlife_art_print">Grafika / Art Print</option>
                      <option value="naming_right">Prawo do imienia (zgoda ZOO)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={100}
                      value={aucStartBid}
                      onChange={(e) => setAucStartBid(e.target.value)}
                      placeholder="Start PLN"
                      className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                    />
                    <input
                      type="number"
                      min={30}
                      max={100}
                      value={aucSharePct}
                      onChange={(e) => setAucSharePct(e.target.value)}
                      placeholder="% na ZOO"
                      className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                    />
                    <input
                      type="date"
                      value={aucEndDate}
                      onChange={(e) => setAucEndDate(e.target.value)}
                      className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={aucSpecies}
                      onChange={(e) => setAucSpecies(e.target.value)}
                      placeholder={tx(locale, 'Species & CITES App.', 'Gatunek i zał. CITES')}
                      className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={aucConsentRef}
                      onChange={(e) => setAucConsentRef(e.target.value)}
                      placeholder={tx(locale, 'Facility consent ref (blank = PENDING)', 'Nr zgody placówki (puste = PENDING)')}
                      className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!aucTitle.trim()}
                    onClick={() => {
                      onAddCharityAuction({
                        title: aucTitle.trim(),
                        beneficiaryZooName: aucZoo.trim() || 'Placówka partnerska',
                        speciesRef: aucSpecies.trim() || 'Crocodylia (CITES)',
                        lotType: aucType,
                        startingBidPln: Math.max(100, Number(aucStartBid) || 500),
                        conservationSharePct: Math.min(100, Math.max(30, Number(aucSharePct) || 70)),
                        endDate: aucEndDate,
                        citesVerified: true,
                        facilityConsentRef: aucConsentRef.trim() || 'PENDING-WRITTEN-CONSENT',
                        status: 'awaiting_approval',
                      });
                      setAucTitle('');
                      setAucConsentRef('');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 disabled:opacity-40"
                  >
                    {tx(locale, 'Create charity lot draft', 'Dodaj szkic aukcji')}
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 7: SPORT HUB (MK AI SPORT & MTC KROPELKA) ==================== */}
      {mainTab === 'sport-hub' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Sport Hub — MK AI SPORT & MTC KROPELKA – Global Sport', 'Sport Hub — MK AI SPORT i MTC KROPELKA – Global Sport')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tx(
                  locale,
                  'First-class connected apps from My Apps with dedicated AI agents, 6 Marketplace taxonomies, and isolated double-entry ledgers.',
                  'Podłączone aplikacje z „Moje aplikacje” — dedykowani agenci AI, 6 kategorii katalogu Marketplace oraz odrębne księgi z bilansem automatycznym.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openAgentWorkspace('mtc_applications_ai', 'console', 'app-mk-ai-sport')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {tx(locale, 'Partnership App AI', 'Wniosek partnerski AI')}
              </button>
              <button
                type="button"
                onClick={() => openAgentWorkspace('mtc_loi_ai', 'console', 'app-kropelka-sport')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {tx(locale, 'Draft LOI AI', 'Pismo intencyjne (LOI)')}
              </button>
              <button
                type="button"
                onClick={() => setMainTab('mecenas')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90"
              >
                <Scale className="w-3.5 h-3.5" />
                Mecenas AI
              </button>
            </div>
          </div>

          {/* 2 Side-by-Side Connected Sport App Cards with Live Balance Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {sportBalanceSheets.map((snap) => {
              const regApp = apps.find((a) => a.id === snap.book.appId);
              const linkedPartners = network.partners.filter((p) => p.appIds?.includes(snap.book.appId));
              const linkedDocs = network.documents.filter((d) => d.appId === snap.book.appId);
              return (
                <section
                  key={snap.book.appId}
                  className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {snap.book.shortCode} · v{regApp?.version ?? '1.0.0'} · {tx(locale, 'Connected', 'Połączona')}
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                          {snap.book.name}
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-medium tabular-nums ${
                          snap.isBalanced
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {snap.isBalanced ? 'Wn = Ma OK' : `Δ ${snap.balanceDeltaPln.toFixed(2)}`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {locale === 'pl' ? snap.book.marketplaceFocusPl : snap.book.marketplaceFocusEn}
                    </p>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      {regApp?.webnodeUrl ?? snap.book.webnodeUrl}
                    </div>
                  </div>

                  {/* Live Automated Balance Mini-Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-md divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 text-xs">
                    <div className="p-2.5">
                      <div className="text-[10px] text-slate-500">{tx(locale, 'Assets / Eq.', 'Aktywa = Pasywa')}</div>
                      <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {formatPln(snap.totalAssetsPln, locale)}
                      </div>
                    </div>
                    <div className="p-2.5">
                      <div className="text-[10px] text-slate-500">{tx(locale, 'Revenue net', 'Przychód netto')}</div>
                      <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {formatPln(snap.revenueNetPln, locale)}
                      </div>
                    </div>
                    <div className="p-2.5">
                      <div className="text-[10px] text-slate-500">{tx(locale, 'Net result', 'Wynik netto')}</div>
                      <div className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                        {formatPln(snap.operatingResultNetPln, locale)}
                      </div>
                    </div>
                    <div className="p-2.5">
                      <div className="text-[10px] text-slate-500">{tx(locale, 'VAT net', 'Saldo VAT')}</div>
                      <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {formatPln(snap.vatNetDuePln, locale)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {linkedPartners.length} {tx(locale, 'partners', 'partnerów')} · {linkedDocs.length} {tx(locale, 'docs', 'dok.')} · {snap.entryCount} {tx(locale, 'ledger rows', 'zapisów')}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAppLedger(snap.book.appId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        {tx(locale, 'Open isolated ledger & balance', 'Księga i bilans')}
                      </button>
                      <button
                        type="button"
                        onClick={() => openAgentWorkspace('sport_testlab_ai', 'console', snap.book.appId)}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {tx(locale, 'Scout beta labs', 'Szukaj testów')}
                      </button>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          {/* 6 Sport Marketplace Taxonomy Matrix */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Marketplace Sport Catalog Categories (Syndication-Mapped)', 'Kategorie katalogu Marketplace Sport (zmapowane do syndykacji)')}
              </h3>
              <button
                type="button"
                onClick={() => onNavigateModule('syndication', 'mapping')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                {tx(locale, 'Open Syndication', 'Otwórz syndykację')} <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 divide-slate-200 dark:divide-slate-800">
              {(
                [
                  ['sport_protein_snacks', 'Przekąski proteinowe', 'Protein Snacks', 'sport_nutrition_ai', 'GIS / HACCP / EFSA'],
                  ['sport_supplements', 'Odżywki i suplementy', 'Supplements', 'sport_nutrition_ai', 'GIS / EFSA / WADA'],
                  ['sport_isotonic_drinks', 'Napoje izotoniczne', 'Isotonic Drinks', 'sport_nutrition_ai', 'IFS Food / HACCP'],
                  ['sport_mineral_water', 'Wody mineralne', 'Mineral Water', 'sport_nutrition_ai', 'PZH / HACCP'],
                  ['sport_equipment', 'Sprzęt sportowy', 'Sports Equipment', 'sport_gear_ai', 'EN ISO 20957 / CE'],
                  ['sport_apparel_accessories', 'Odzież i akcesoria sportowe', 'Apparel & Accessories', 'sport_gear_ai', 'OEKO-TEX / BPA-Free'],
                ] as const
              ).map(([catKey, pl, en, agentId, std]) => {
                const count = network.partners.filter((p) => p.marketplaceCategoryKey === catKey).length;
                return (
                  <div key={catKey} className="p-4 border-b border-r border-slate-100 dark:border-slate-800/80 flex flex-col justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-mono text-slate-400">{catKey} · {std}</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                        {locale === 'pl' ? pl : en}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-slate-500 tabular-nums">
                        {count} {tx(locale, 'suppliers in DB', 'dostawców w bazie')}
                      </span>
                      <button
                        type="button"
                        onClick={() => openAgentWorkspace(agentId, 'console')}
                        className="font-medium text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-0.5"
                      >
                        {tx(locale, 'Scout', 'Szukaj')} <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 1-Click Sport Agents Launch Strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            {network.agents
              .filter((a) => a.group === 'sport_hub')
              .map((ag) => {
                const Icon = getAgentIcon(ag.id);
                return (
                  <button
                    key={ag.id}
                    type="button"
                    onClick={() => openAgentWorkspace(ag.id, 'console')}
                    className="text-left border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400 dark:hover:border-sky-600 rounded-lg p-3.5 space-y-1.5 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">{ag.codeName}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {locale === 'pl' ? ag.titlePl : ag.titleEn}
                    </p>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* ==================== TAB 8: UNIFIED MTC MECENAS AI (LEGAL & COMPLIANCE) ==================== */}
      {mainTab === 'mecenas' && (
        <div className="space-y-6">
          {(() => {
            const passed = network.documents.filter((d) => d.legalReview?.status === 'passed').length;
            const warnings = network.documents.filter((d) => d.legalReview?.status === 'warnings').length;
            const blocked = network.documents.filter((d) => d.legalReview?.status === 'blocked').length;
            const unreviewed = network.documents.filter((d) => !d.legalReview).length;
            return (
              <>
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
                      <Scale className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                      MTC MECENAS AI — {tx(locale, 'Unified Legal Counsel & Pre-Approval Gate', 'Jednolity Agent Prawny i Regulaminy (Wszystkie Podmioty)')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {passed} {tx(locale, 'passed', 'zgodnych')} · {warnings} {tx(locale, 'warnings', 'uwag')} · {blocked} {tx(locale, 'blocked', 'zablokowanych')} · {unreviewed} {tx(locale, 'unreviewed', 'bez audytu')} · {tx(locale, 'Supports review — does not replace licensed counsel signature.', 'Wspiera kontrolę zgodności — nie zastępuje podpisu radcy prawnego.')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => network.documents.forEach((doc) => handleRuleAuditDoc(doc))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {tx(locale, `Rule-check all (${network.documents.length})`, `Audyt regułowy wszystkich (${network.documents.length})`)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateModule('studio', 'legal')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {tx(locale, 'Central Legal CMS', 'Centralny edytor regulaminów')} <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {mecenasError && (
                  <div className="p-3 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
                    {mecenasError}
                  </div>
                )}

                {/* Active Legal Operating Stage Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs">
                  <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-700 dark:text-slate-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {tx(locale, 'Active legal stage:', 'Tryb prawny audytu:')}
                    </span>
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      {legalStage === 'unregistered_ndg'
                        ? tx(locale, 'Unregistered Activity (NDG — no NIP/KRS required)', 'Działalność nierejestrowana (NDG — brak wymogu NIP/REGON/KRS)')
                        : legalStage === 'jdg_ceidg'
                          ? 'JDG (CEIDG)'
                          : tx(locale, 'Single-member Sp. z o.o. (KRS)', 'Jednoosobowa Sp. z o.o. (KRS)')}
                    </span>
                    {legalStage === 'unregistered_ndg' && (
                      <span className="text-slate-500 dark:text-slate-400">
                        · {tx(locale, 'Art. 5 Entrepreneurs Law', 'art. 5 Prawo przedsiębiorców')}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('capital-control', 'ndg_transform')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline"
                  >
                    {tx(locale, 'NDG → Sp. z o.o. Tracker', 'Próg NDG i przekształcenie')}
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>

                {/* Pre-Registration Legal Document Generator (NDG: NDA / Preliminary Agreement / LOI) */}
                <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
                        <FileSignature className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                        {tx(locale, 'Pre-Registration Legal Generator (NDG)', 'Generator dokumentów przed-rejestracyjnych (NDG): NDA · Przedumowa · LOI')}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {tx(
                          locale,
                          'Drafts strict confidentiality, non-circumvention, IP retention, condition precedent, and contractual penalties (Art. 483–484 KC) without requiring NIP/KRS.',
                          'Tworzy projekty robocze bez wymogu NIP/KRS: ścisła poufność, zakaz obejścia, ochrona IP, warunek zawieszający rejestracji oraz kary umowne (art. 483–484 KC).',
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-xs">
                      {(
                        [
                          ['nda_strict', 'NDA / NCNDA', 'NDA / NCNDA'],
                          ['preliminary_ndg', 'Przedumowa (art. 389 KC)', 'Preliminary (Art. 389)'],
                          ['loi_protected', 'LOI + wiążące NDA', 'LOI + binding NDA'],
                        ] as const
                      ).map(([k, pl, en]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => {
                            setPreRegKind(k);
                            setPreRegSavedNotice(null);
                          }}
                          className={`px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors ${
                            preRegKind === k
                              ? 'border-indigo-700 bg-indigo-700 text-white'
                              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {locale === 'pl' ? pl : en}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'Founder / Creator (no NIP req.)', 'Twórca / osoba fizyczna (bez NIP)')}
                      </span>
                      <input
                        type="text"
                        value={preRegFounderName}
                        onChange={(e) => setPreRegFounderName(e.target.value)}
                        placeholder={tx(locale, 'Full name…', 'Imię i nazwisko…')}
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'City', 'Miejscowość')}
                      </span>
                      <input
                        type="text"
                        value={preRegFounderCity}
                        onChange={(e) => setPreRegFounderCity(e.target.value)}
                        placeholder="Warszawa"
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'Contact (e-mail / phone)', 'Kontakt (e-mail / tel.)')}
                      </span>
                      <input
                        type="text"
                        value={preRegFounderContact}
                        onChange={(e) => setPreRegFounderContact(e.target.value)}
                        placeholder="kontakt@domena.pl"
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'Ecosystem entity', 'Podmiot / obszar')}
                      </span>
                      <select
                        value={preRegEntity}
                        onChange={(e) => setPreRegEntity(e.target.value as EntityScope)}
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        <option value="all">{tx(locale, 'All (MTC Grupa / MTC OS)', 'Cały ekosystem MTC Grupa / OS')}</option>
                        {visibleEntities.map((e) => (
                          <option key={e.id} value={e.id}>{e.name}</option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'Counterparty / Partner', 'Kontrahent / Partner')}
                      </span>
                      <input
                        type="text"
                        value={preRegCounterpartyName}
                        onChange={(e) => setPreRegCounterpartyName(e.target.value)}
                        placeholder={tx(locale, 'Company or person name…', 'Nazwa firmy / inwestora / ZOO…')}
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'Counterparty ID / address', 'Dane / adres / KRS kontrahenta')}
                      </span>
                      <input
                        type="text"
                        value={preRegCounterpartyId}
                        onChange={(e) => setPreRegCounterpartyId(e.target.value)}
                        placeholder="ul. …, NIP/KRS…"
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'Protected project title', 'Nazwa chronionego projektu')}
                      </span>
                      <input
                        type="text"
                        value={preRegProjectTitle}
                        onChange={(e) => setPreRegProjectTitle(e.target.value)}
                        placeholder="Platforma cyfrowa MTC OS"
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'Planned deal value (PLN, opt.)', 'Planowana wartość (PLN, opcj.)')}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={preRegPlannedValuePln}
                        onChange={(e) => setPreRegPlannedValuePln(e.target.value)}
                        placeholder="np. 150000"
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs items-end">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {tx(locale, 'Contractual penalty (PLN)', 'Kara umowna (art. 483 KC, PLN)')}
                        </span>
                        <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums">
                          {[25000, 50000, 100000, 250000].map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => setPreRegPenaltyPln(v)}
                              className={`px-1 py-0.5 rounded border ${
                                preRegPenaltyPln === v
                                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 font-semibold'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {v / 1000}k
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="number"
                        min={1000}
                        step={5000}
                        value={preRegPenaltyPln}
                        onChange={(e) => setPreRegPenaltyPln(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {tx(locale, 'NDA (years)', 'Poufność (lata)')}
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={preRegConfYears}
                          onChange={(e) => setPreRegConfYears(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {tx(locale, 'Non-circ. (mo.)', 'Zakaz obejścia (mies.)')}
                        </span>
                        <input
                          type="number"
                          min={3}
                          max={60}
                          value={preRegNonCircMonths}
                          onChange={(e) => setPreRegNonCircMonths(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                        />
                      </label>
                    </div>
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {tx(locale, 'Extra scope / note (optional)', 'Dodatkowy zakres / uwagi (opcj.)')}
                      </span>
                      <input
                        type="text"
                        value={preRegCustomScope}
                        onChange={(e) => setPreRegCustomScope(e.target.value)}
                        placeholder={tx(locale, 'e.g. demo access, tokenomics…', 'np. dostęp do demo, szwalnie, tokenomia…')}
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {tx(
                        locale,
                        'Working draft — always verify with a licensed Polish attorney before signing (Art. 484 § 2 KC penalty proportionality).',
                        'PROJEKT ROBOCZY — przed podpisem skonsultuj z radcą prawnym / adwokatem (sąd może miarkować rażąco wygórowaną karę — art. 484 § 2 KC).',
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={handleGeneratePreRegDraft}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100"
                    >
                      <FileSignature className="w-3.5 h-3.5" />
                      {tx(locale, 'Generate draft (instant)', 'Generuj projekt (instant)')}
                    </button>
                  </div>

                  {preRegDraft && (
                    <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {preRegDraft.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy('prereg-draft', preRegDraft.content)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            {copiedId === 'prereg-draft' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            {tx(locale, 'Copy', 'Kopiuj')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadMarkdownFile(
                                `${preRegKind}-${new Date().toISOString().slice(0, 10)}.md`,
                                preRegDraft.content,
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <Download className="w-3 h-3" />
                            .md
                          </button>
                          <button
                            type="button"
                            disabled={preRegAiBusy}
                            onClick={() => void handleRefinePreRegWithAi()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-indigo-300 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 disabled:opacity-45"
                          >
                            {preRegAiBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                            {tx(locale, 'Refine with Mecenas AI', 'Dostosuj z Mecenasem AI')}
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={handleSavePreRegDraftToQueue}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800"
                            >
                              <Plus className="w-3 h-3" />
                              {tx(locale, 'Save to queue + NDG audit', 'Zapisz do kolejki + audyt NDG')}
                            </button>
                          )}
                        </div>
                      </div>
                      {preRegSavedNotice && (
                        <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                          ✓ {preRegSavedNotice}
                        </div>
                      )}
                      {preRegAiError && (
                        <div className="text-xs text-amber-700 dark:text-amber-400">
                          {preRegAiError}
                        </div>
                      )}
                      <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md p-3.5 max-h-80 overflow-y-auto">
                        {preRegDraft.content}
                      </pre>
                    </div>
                  )}
                </section>

                {/* Ad-hoc Legal Text Analyzer */}
                <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tx(locale, 'Ad-hoc Contract / Application / LOI Compliance Check', 'Szybka analiza dowolnego wniosku, umowy, LOI lub regulaminu')}
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tx(locale, 'Separacja podmiotów · RODO · GIS/EFSA · CITES · EU MDR IIa', 'Separacja podmiotów · RODO · GIS/EFSA · CITES · EU MDR IIa')}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                    <input
                      type="text"
                      value={adhocTitle}
                      onChange={(e) => setAdhocTitle(e.target.value)}
                      placeholder={tx(locale, 'Document title…', 'Tytuł wniosku / umowy…')}
                      className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={adhocEntity}
                      onChange={(e) => setAdhocEntity(e.target.value as EntityScope)}
                      className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="all">{tx(locale, 'All entities (MTC Grupa)', 'Wszystkie podmioty')}</option>
                      {visibleEntities.map((e) => (
                        <option key={e.id} value={e.id}>{e.name}</option>
                      ))}
                    </select>
                    <select
                      value={adhocAppId}
                      onChange={(e) => setAdhocAppId(e.target.value)}
                      className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="">{tx(locale, 'No specific app', 'Bez wybranej apki')}</option>
                      {apps.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                    <select
                      value={adhocDocType}
                      onChange={(e) => setAdhocDocType(e.target.value as GlobalDocumentType)}
                      className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {(Object.keys(DOC_TYPE_LABELS) as GlobalDocumentType[]).map((k) => (
                        <option key={k} value={k}>{DOC_TYPE_LABELS[k][locale === 'pl' ? 'pl' : 'en']}</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={4}
                    value={adhocContent}
                    onChange={(e) => setAdhocContent(e.target.value)}
                    placeholder={tx(
                      locale,
                      'Paste draft contract, partnership application, LOI, or regulation text for compliance analysis…',
                      'Wklej treść projektu umowy, wniosku partnerskiego, pisma intencyjnego (LOI) lub klauzuli regulaminu do analizy zgodności…',
                    )}
                    className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={!adhocContent.trim()}
                      onClick={handleRunAdhocRule}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                    >
                      {tx(locale, 'Instant rule check', 'Szybki audyt regułowy')}
                    </button>
                    <button
                      type="button"
                      disabled={adhocBusy || !adhocContent.trim()}
                      onClick={() => void handleRunAdhocAi()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-indigo-700 text-white hover:bg-indigo-800 disabled:opacity-45"
                    >
                      {adhocBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scale className="w-3.5 h-3.5" />}
                      {tx(locale, 'Analyze with Mecenas AI', 'Analizuj z Mecenas AI (Gemini)')}
                    </button>
                  </div>

                  {adhocError && <p className="text-xs text-amber-700 dark:text-amber-400">{adhocError}</p>}

                  {adhocReview && (
                    <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 font-medium">
                          <span
                            className={
                              adhocReview.status === 'passed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : adhocReview.status === 'warnings'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-red-700 dark:text-red-400'
                            }
                          >
                            {adhocReview.status.toUpperCase()} · <span className="font-mono tabular-nums">{adhocReview.score}/100</span>
                          </span>
                          <span className="text-slate-500">· {adhocReview.summary}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAdhocReplyOpen((v) => !v)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                        >
                          <MessageSquare className="w-3 h-3" />
                          {tx(locale, 'Reply to audit', 'Odpowiedz na audyt')}
                        </button>
                      </div>
                      {adhocReview.blockers.map((b, i) => (
                        <div key={`ab-${i}`} className="text-red-700 dark:text-red-400 font-medium">✕ {b}</div>
                      ))}
                      {adhocReview.warnings.map((w, i) => (
                        <div key={`aw-${i}`} className="flex items-start justify-between gap-2 text-amber-700 dark:text-amber-400">
                          <span>! {w}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setAdhocReplyTargetKey(`w:${i}`);
                              setAdhocReplyResolves(true);
                              setAdhocReplyOpen(true);
                            }}
                            className="shrink-0 text-[10px] underline hover:no-underline text-amber-800 dark:text-amber-300"
                          >
                            {tx(locale, 'Explain', 'Wyjaśnij')}
                          </button>
                        </div>
                      ))}
                      {(adhocReview.resolvedWarnings ?? []).map((rw, i) => (
                        <div key={`arw-${i}`} className="text-slate-500 dark:text-slate-400 line-through">
                          ✓ [{tx(locale, 'Explained', 'Wyjaśnione')}] {rw}
                        </div>
                      ))}
                      {adhocReview.passedChecks.map((p, i) => (
                        <div key={`ap-${i}`} className="text-emerald-700 dark:text-emerald-400">✓ {p}</div>
                      ))}

                      {(adhocReview.operatorResponses?.length ?? 0) > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {adhocReview.operatorResponses?.map((r) => (
                            <div
                              key={r.id}
                              className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 text-[11px] space-y-0.5"
                            >
                              <div className="text-slate-500 dark:text-slate-400">
                                <span className="font-medium text-slate-700 dark:text-slate-200">{r.respondedBy}</span> · {r.reasonCode} · {r.targetItem}
                              </div>
                              <div className="text-slate-800 dark:text-slate-200">{r.responseText}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {adhocReplyOpen && (
                        <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <select
                              value={adhocReplyTargetKey}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAdhocReplyTargetKey(val);
                                setAdhocReplyResolves(!val.startsWith('b:'));
                              }}
                              className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                            >
                              <option value="general">{tx(locale, 'General (all NIP/KRS remarks in NDG)', 'Ogólnie do audytu (uwagi NIP/KRS w NDG)')}</option>
                              {adhocReview.warnings.map((w, i) => (
                                <option key={`aow-${i}`} value={`w:${i}`}>! {w.slice(0, 85)}</option>
                              ))}
                              {adhocReview.blockers.map((b, i) => (
                                <option key={`aob-${i}`} value={`b:${i}`}>✕ [Blokada] {b.slice(0, 75)}</option>
                              ))}
                            </select>
                            <select
                              value={adhocReplyReasonCode}
                              onChange={(e) => {
                                const code = e.target.value as AuditResponseEntry['reasonCode'];
                                setAdhocReplyReasonCode(code);
                                const tpl = AUDIT_RESPONSE_TEMPLATES.find((t) => t.code === code);
                                if (tpl && code !== 'custom') {
                                  setAdhocReplyText(locale === 'pl' ? tpl.textPl : tpl.textEn);
                                }
                              }}
                              className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                            >
                              {AUDIT_RESPONSE_TEMPLATES.map((t) => (
                                <option key={t.code} value={t.code}>
                                  {locale === 'pl' ? t.labelPl : t.labelEn}
                                </option>
                              ))}
                            </select>
                          </div>
                          <textarea
                            rows={2}
                            value={adhocReplyText}
                            onChange={(e) => setAdhocReplyText(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={adhocReplyTargetKey.startsWith('b:')}
                                checked={adhocReplyTargetKey.startsWith('b:') ? false : adhocReplyResolves}
                                onChange={(e) => setAdhocReplyResolves(e.target.checked)}
                                className="rounded border-slate-300 dark:border-slate-700"
                              />
                              <span>{tx(locale, 'Mark warning as explained (NDG)', 'Oznacz uwagę jako wyjaśnioną (tryb NDG)')}</span>
                            </label>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!adhocReplyText.trim() || adhocReplyBusyAi}
                                onClick={() => void handleSubmitAdhocAuditReply(false)}
                                className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45"
                              >
                                {tx(locale, 'Save & recalculate', 'Zapisz i przelicz')}
                              </button>
                              <button
                                type="button"
                                disabled={!adhocReplyText.trim() || adhocReplyBusyAi}
                                onClick={() => void handleSubmitAdhocAuditReply(true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-indigo-700 text-white hover:bg-indigo-800 disabled:opacity-45"
                              >
                                {adhocReplyBusyAi ? <Loader2 className="w-3 h-3 animate-spin" /> : <Scale className="w-3 h-3" />}
                                {tx(locale, 'Re-audit with AI', 'Ponowna ocena AI')}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {adhocReview.fullAiAnalysis && (
                        <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md p-3 max-h-72 overflow-y-auto">
                          {adhocReview.fullAiAnalysis}
                        </pre>
                      )}
                    </div>
                  )}
                </section>

                {/* Human authorization lock bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 rounded-lg text-xs">
                  <span className="text-slate-700 dark:text-slate-300 inline-flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                    {tx(
                      locale,
                      'Documents marked BLOCKED by MTC MECENAS AI cannot be authorized until critical clauses are corrected.',
                      'Dokumenty oznaczone jako ZABLOKOWANE przez MTC MECENAS AI mają zablokowaną autoryzację do czasu poprawy klauzul.',
                    )}
                  </span>
                  <label className="inline-flex items-center gap-2 font-medium text-slate-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canApprove}
                      checked={authLockConfirmed}
                      onChange={(e) => setAuthLockConfirmed(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-700"
                    />
                    <span>{tx(locale, 'Unlock authorize buttons', 'Odblokuj autoryzację')}</span>
                  </label>
                </div>

                {/* All ecosystem documents queue */}
                <div className="space-y-3">
                  {network.documents.map((doc) => renderDocumentCard(doc))}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* ==================== MODAL: ADD PARTNER WITH LIVE DEDUPLICATION ==================== */}
      {showAddPartner && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Add Partner to Shared Registry', 'Dodaj partnera do wspólnej bazy')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddPartner(false)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {liveCandidateDuplicates.length > 0 && (
              <div className="border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 rounded-md p-3 space-y-2 text-xs">
                <div className="font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  {tx(locale, 'Duplicate detected — merge recommended', 'Wykryto potencjalny duplikat — zalecane scalenie')}
                </div>
                {liveCandidateDuplicates.slice(0, 3).map((d) => (
                  <div key={`${d.source}-${d.id}`} className="flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
                    <span>
                      <strong>{d.name}</strong> · {locale === 'pl' ? d.reasonPl : d.reasonEn}
                    </span>
                    {d.source === 'global_registry' && (
                      <button
                        type="button"
                        onClick={() => {
                          onMergePartners(d.id, {
                            kind: 'incoming',
                            data: {
                              ownerAgentId: newPartner.ownerAgentId,
                              entityScopes: newPartner.entityScopes,
                              website: newPartner.website,
                              contactEmail: newPartner.contactEmail,
                              contactPerson: newPartner.contactPerson,
                              accreditation: newPartner.accreditation,
                              notes: newPartner.notes,
                              citesVerified: newPartner.citesVerified,
                              imageRightsCleared: newPartner.imageRightsCleared,
                            },
                          });
                          setShowAddPartner(false);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-800 text-white hover:bg-amber-900"
                      >
                        <GitMerge className="w-3 h-3" />
                        {tx(locale, 'Merge & attach entities', 'Połącz i dopisz podmioty')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">
                  {tx(locale, 'Organization name *', 'Nazwa organizacji / partnera *')}
                </label>
                <input
                  type="text"
                  value={newPartner.name}
                  onChange={(e) => setNewPartner({ ...newPartner, name: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Category', 'Kategoria')}</label>
                <select
                  value={newPartner.category}
                  onChange={(e) => setNewPartner({ ...newPartner, category: e.target.value as GlobalPartnerCategory })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {(Object.keys(CATEGORY_LABELS) as GlobalPartnerCategory[]).map((k) => (
                    <option key={k} value={k}>{CATEGORY_LABELS[k][locale === 'pl' ? 'pl' : 'en']}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Owner AI agent', 'Agent prowadzący')}</label>
                <select
                  value={newPartner.ownerAgentId}
                  onChange={(e) => setNewPartner({ ...newPartner, ownerAgentId: e.target.value as GlobalAgentId })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {network.agents.map((a) => (
                    <option key={a.id} value={a.id}>{a.codeName}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Assigned entities *', 'Przypisane podmioty *')}</label>
                <div className="flex flex-wrap gap-2">
                  {visibleEntities.map((ent) => {
                    const checked = newPartner.entityScopes.includes(ent.id);
                    return (
                      <button
                        key={ent.id}
                        type="button"
                        onClick={() =>
                          setNewPartner((prev) => ({
                            ...prev,
                            entityScopes: checked
                              ? prev.entityScopes.filter((id) => id !== ent.id)
                              : [...prev.entityScopes, ent.id],
                          }))
                        }
                        className={`px-2.5 py-1 rounded-md border text-xs transition-colors ${
                          checked
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {ent.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Country', 'Kraj')}</label>
                <input
                  type="text"
                  value={newPartner.country}
                  onChange={(e) => setNewPartner({ ...newPartner, country: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'City', 'Miasto')}</label>
                <input
                  type="text"
                  value={newPartner.city}
                  onChange={(e) => setNewPartner({ ...newPartner, city: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Email', 'Adres e-mail')}</label>
                <input
                  type="email"
                  value={newPartner.contactEmail}
                  onChange={(e) => setNewPartner({ ...newPartner, contactEmail: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Website', 'Strona www')}</label>
                <input
                  type="text"
                  value={newPartner.website}
                  onChange={(e) => setNewPartner({ ...newPartner, website: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Contact person', 'Osoba kontaktowa')}</label>
                <input
                  type="text"
                  value={newPartner.contactPerson}
                  onChange={(e) => setNewPartner({ ...newPartner, contactPerson: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Accreditation / Certs', 'Akredytacja / certyfikaty')}</label>
                <input
                  type="text"
                  value={newPartner.accreditation}
                  onChange={(e) => setNewPartner({ ...newPartner, accreditation: e.target.value })}
                  placeholder="EAZA / GOTS / ISO / MDR..."
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Next follow-up', 'Data follow-up')}</label>
                <input
                  type="date"
                  value={newPartner.nextFollowUpDate}
                  onChange={(e) => setNewPartner({ ...newPartner, nextFollowUpDate: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Call / contract deadline', 'Termin naboru / umowy')}</label>
                <input
                  type="date"
                  value={newPartner.deadlineDate}
                  onChange={(e) => setNewPartner({ ...newPartner, deadlineDate: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newPartner.citesVerified}
                    onChange={(e) => setNewPartner({ ...newPartner, citesVerified: e.target.checked })}
                    className="rounded border-slate-300 dark:border-slate-600"
                  />
                  CITES / Eco verified
                </label>
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newPartner.imageRightsCleared}
                    onChange={(e) => setNewPartner({ ...newPartner, imageRightsCleared: e.target.checked })}
                    className="rounded border-slate-300 dark:border-slate-600"
                  />
                  {tx(locale, 'Image rights cleared', 'Zgoda na wizerunek')}
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Notes', 'Notatki')}</label>
                <textarea
                  rows={2}
                  value={newPartner.notes}
                  onChange={(e) => setNewPartner({ ...newPartner, notes: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => setShowAddPartner(false)}
                className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              {liveCandidateDuplicates.some((d) => d.source === 'global_registry' && d.score >= 0.9) ? (
                <button
                  type="button"
                  disabled={!newPartner.name.trim() || newPartner.entityScopes.length === 0}
                  onClick={() => submitNewPartner(true)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-amber-400 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                >
                  {tx(locale, 'Save anyway (separate record)', 'Zapisz mimo duplikatu')}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!newPartner.name.trim() || newPartner.entityScopes.length === 0}
                  onClick={() => submitNewPartner(false)}
                  className="px-4 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                >
                  {tx(locale, 'Save partner', 'Zapisz partnera')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: NEW MANUAL DOCUMENT DRAFT ==================== */}
      {showNewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'New Document Draft', 'Nowy projekt dokumentu')}
              </h3>
              <button type="button" onClick={() => setShowNewDoc(false)} className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={newDocTitle}
              onChange={(e) => setNewDocTitle(e.target.value)}
              placeholder={tx(locale, 'Document title *', 'Tytuł dokumentu *')}
              className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newDocType}
                onChange={(e) => setNewDocType(e.target.value as GlobalDocumentType)}
                className="px-2 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(DOC_TYPE_LABELS) as GlobalDocumentType[]).map((k) => (
                  <option key={k} value={k}>{DOC_TYPE_LABELS[k][locale === 'pl' ? 'pl' : 'en']}</option>
                ))}
              </select>
              <input
                type="date"
                value={newDocDeadline}
                onChange={(e) => setNewDocDeadline(e.target.value)}
                className="px-2 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={newDocPartnerName}
                onChange={(e) => setNewDocPartnerName(e.target.value)}
                placeholder={tx(locale, 'Recipient / partner name', 'Adresat / partner')}
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="number"
                value={newDocValuePln}
                onChange={(e) => setNewDocValuePln(e.target.value)}
                placeholder={tx(locale, 'Est. value PLN (optional)', 'Szac. wartość PLN')}
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
            <select
              value={newDocAppId}
              onChange={(e) => setNewDocAppId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="">{tx(locale, 'Target app: general entity level', 'Aplikacja docelowa: ogólna podmiotu')}</option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
            <textarea
              rows={5}
              value={newDocContent}
              onChange={(e) => setNewDocContent(e.target.value)}
              placeholder={tx(locale, 'Draft text, clauses, objectives…', 'Treść szkicu, klauzule, cele…')}
              className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={newDocBinding}
                onChange={(e) => setNewDocBinding(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600"
              />
              {tx(locale, 'Binding commitment (requires human authorization)', 'Dokument wiążący (wymaga autoryzacji zarządu)')}
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowNewDoc(false)}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                disabled={!newDocTitle.trim() || !newDocContent.trim()}
                onClick={() => {
                  const effEntity = selectedAgent.group === 'dillo_eco' ? 'dillocrocodillo' : targetEntity;
                  const isDillo = effEntity === 'dillocrocodillo' || selectedAgent.group === 'dillo_eco';
                  onAddDocument({
                    agentId: selectedAgent.id,
                    entityId: effEntity,
                    appId: newDocAppId || targetAppId || undefined,
                    partnerName: newDocPartnerName.trim() || undefined,
                    docType: newDocType,
                    title: newDocTitle.trim(),
                    content: newDocContent.trim(),
                    estimatedValuePln: Number(newDocValuePln) > 0 ? Number(newDocValuePln) : undefined,
                    deadlineDate: newDocDeadline || undefined,
                    isBinding: newDocBinding,
                    status: 'draft',
                    citesCompliance: isDillo ? defaultCitesChecklist() : undefined,
                  });
                  setShowNewDoc(false);
                  setNewDocTitle('');
                  setNewDocContent('');
                  setNewDocPartnerName('');
                  setNewDocValuePln('');
                  setNewDocAppId('');
                }}
                className="px-4 py-1.5 font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
              >
                {tx(locale, 'Save draft', 'Zapisz szkic')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
