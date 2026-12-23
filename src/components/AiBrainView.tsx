import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  FileText,
  Globe,
  Handshake,
  Loader2,
  Lock,
  Megaphone,
  PhoneCall,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  UserPlus,
  XCircle,
  Zap,
} from 'lucide-react';
import { invokeMtcAiAgent } from '../lib/aiClient';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { ALL_CHANNELS, evaluateEligibility } from '../lib/syndicationEngine';
import type {
  ActiveSession,
  AffiliateCampaign,
  AiAgentId,
  AiAgentRunLog,
  CanonicalProduct,
  ChannelId,
  ClientLead,
  CustomAcquisitionAgent,
  DispatchChannelType,
  EntityDefinition,
  EntityId,
  EntityScope,
  GrantCategory,
  GrantOpportunity,
  Locale,
  ManagedEntityAgent,
  OutboxDispatch,
  PartnerRecord,
  PartnerTrack,
  SewingBatch,
  SocialPost,
  TelemarketingTask,
  ZooInstitution,
} from '../types/mtc';

interface AiBrainViewProps {
  locale: Locale;
  activeAgent: AiAgentId;
  onChangeAgent: (agent: AiAgentId) => void;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  products: CanonicalProduct[];
  sewingBatches: SewingBatch[];
  zoos: ZooInstitution[];
  grants: GrantOpportunity[];
  partners: PartnerRecord[];
  campaigns: AffiliateCampaign[];
  leads: ClientLead[];
  outbox: OutboxDispatch[];
  runLogs: AiAgentRunLog[];
  onRecordRun: (log: AiAgentRunLog) => void;
  onAddGrant: (grant: GrantOpportunity) => void;
  onUpdateGrant: (id: string, patch: Partial<GrantOpportunity>) => void;
  onAddPartner: (partner: PartnerRecord) => void;
  onUpdatePartnerStatus: (id: string, status: PartnerRecord['status']) => void;
  onAddCampaign: (campaign: AffiliateCampaign) => void;
  onToggleCampaignStatus: (id: string) => void;
  onPushCampaignToSocial: (post: Omit<SocialPost, 'id'>) => void;
  onAddLead: (lead: ClientLead) => void;
  onAdvanceLeadStatus: (id: string) => void;
  onQueueOutbox: (item: Omit<OutboxDispatch, 'id' | 'createdAt' | 'dispatchedAt' | 'trackingCode'>) => void;
  onApproveAndDispatchOutbox: (id: string) => void;
  onApproveOfferChannel: (productId: string, channelId: ChannelId) => void;
  telemarketingQueue: TelemarketingTask[];
  onAddTelemarketingTask: (
    task: Omit<
      TelemarketingTask,
      'id' | 'requiresApproval' | 'status' | 'approvedBy' | 'approvedAt' | 'executedAt' | 'createdAt'
    >,
  ) => void;
  onToggleTelemarketingConsent: (id: string) => void;
  onApproveTelemarketingTask: (id: string) => void;
  onRejectTelemarketingTask: (id: string) => void;
  onExecuteTelemarketingTask: (id: string) => void;
  onAddZooInstitution: (zoo: Omit<ZooInstitution, 'id' | 'totalTransferredPln'>) => void;
  acquisitionAgents: CustomAcquisitionAgent[];
  onAddAcquisitionAgent: (
    agent: Omit<
      CustomAcquisitionAgent,
      'id' | 'leadsFound' | 'partnersContacted' | 'applicationsSent' | 'lastRunAt'
    >,
  ) => void;
  onToggleAcquisitionAgent: (id: string) => void;
  managedAgents: ManagedEntityAgent[];
  onToggleManagedAgent: (id: string) => void;
  onRecordManagedAgentAudit: (id: string, summary: string) => void;
}

const GRANT_CATEGORY_LABELS: Record<GrantCategory, { pl: string; en: string }> = {
  digitalization: { pl: 'Cyfryzacja & AI', en: 'Digitalization & AI' },
  agriculture: { pl: 'Gospodarka rolna / Agro 4.0', en: 'Agriculture 4.0' },
  new_tech: { pl: 'Nowe technologie & B+R', en: 'New Tech & R&D' },
  zero_emission: { pl: 'Bezemisyjność & OZE', en: 'Zero-Emission & Circular' },
  ev_fleet: { pl: 'Pojazdy EV i oflotowanie', en: 'EV Vehicles & Fleets' },
  entity_formation: { pl: 'Powstanie i rozwój podmiotów', en: 'Entity Formation & Seed' },
};

const PARTNER_TRACK_LABELS: Record<PartnerTrack, { pl: string; en: string }> = {
  supply: { pl: 'Zaopatrzeniowy', en: 'Supply / Materials' },
  execution: { pl: 'Wykonawczy', en: 'Execution / Production' },
  financial: { pl: 'Finansowy', en: 'Financial / Grants' },
};

const DISPATCH_TYPE_LABELS: Record<DispatchChannelType, { pl: string; en: string }> = {
  grant_institution: { pl: 'Wniosek o dofinansowanie', en: 'Grant Application' },
  sewing_studio: { pl: 'Szwalnia / Produkcja CAD', en: 'Sewing Studio Brief' },
  zoo_digitization: { pl: 'ZOO / Cyfryzacja gadów', en: 'Zoo Digitization Request' },
  partner_rfp: { pl: 'Zapytanie partnerskie RFP', en: 'Partner RFP / LOI' },
  client_offer: { pl: 'Oferta dla klienta', en: 'Client Proposal' },
};

export function AiBrainView({
  locale,
  activeAgent,
  onChangeAgent,
  session,
  entityScope,
  entities,
  products,
  sewingBatches,
  zoos,
  grants,
  partners,
  campaigns,
  leads,
  outbox,
  runLogs,
  onRecordRun,
  onAddGrant,
  onUpdateGrant,
  onAddPartner,
  onUpdatePartnerStatus,
  onAddCampaign,
  onToggleCampaignStatus,
  onPushCampaignToSocial,
  onAddLead,
  onAdvanceLeadStatus,
  onQueueOutbox,
  onApproveAndDispatchOutbox,
  onApproveOfferChannel,
  telemarketingQueue,
  onAddTelemarketingTask,
  onToggleTelemarketingConsent,
  onApproveTelemarketingTask,
  onRejectTelemarketingTask,
  onExecuteTelemarketingTask,
  onAddZooInstitution,
  acquisitionAgents,
  onAddAcquisitionAgent,
  onToggleAcquisitionAgent,
  managedAgents,
  onToggleManagedAgent,
  onRecordManagedAgentAudit,
}: AiBrainViewProps) {
  const [targetEntity, setTargetEntity] = useState<EntityScope>(entityScope);
  const [prompt, setPrompt] = useState('');
  const [useSearch, setUseSearch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<AiAgentRunLog | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [grantCatFilter, setGrantCatFilter] = useState<'all' | GrantCategory>('all');
  const [partnerTrackFilter, setPartnerTrackFilter] = useState<'all' | PartnerTrack>('all');
  const [selectedOutboxId, setSelectedOutboxId] = useState<string | null>(outbox[0]?.id ?? null);

  // Quick manual add states
  const [showNewGrant, setShowNewGrant] = useState(false);
  const [ngTitle, setNgTitle] = useState('');
  const [ngInst, setNgInst] = useState('PARP / NFOŚiGW');
  const [ngCat, setNgCat] = useState<GrantCategory>('ev_fleet');
  const [ngAmount, setNgAmount] = useState(500000);
  const [ngPct, setNgPct] = useState(65);

  const [showNewPartner, setShowNewPartner] = useState(false);
  const [npName, setNpName] = useState('');
  const [npTrack, setNpTrack] = useState<PartnerTrack>('supply');
  const [npSpec, setNpSpec] = useState('');
  const [npEmail, setNpEmail] = useState('');

  const [showNewLead, setShowNewLead] = useState(false);
  const [nlCompany, setNlCompany] = useState('');
  const [nlSegment, setNlSegment] = useState('');
  const [nlValue, setNlValue] = useState(45000);

  // Telemarketing draft form
  const [showNewTm, setShowNewTm] = useState(false);
  const [tmContact, setTmContact] = useState('');
  const [tmCompany, setTmCompany] = useState('');
  const [tmPhone, setTmPhone] = useState('');
  const [tmChannel, setTmChannel] = useState<TelemarketingTask['channel']>('phone');
  const [tmObjective, setTmObjective] = useState('');
  const [tmScript, setTmScript] = useState('');

  // Zoo / microchipping institution form
  const [showNewZoo, setShowNewZoo] = useState(false);
  const [nzName, setNzName] = useState('');
  const [nzCity, setNzCity] = useState('');
  const [nzCountry, setNzCountry] = useState('Polska');
  const [nzType, setNzType] = useState<ZooInstitution['type']>('zoo');
  const [nzEmail, setNzEmail] = useState('');
  const [nzShare, setNzShare] = useState(65);
  const [nzChipStd, setNzChipStd] = useState('ISO 11784/11785 FDX-B');

  // Custom acquisition agent form
  const [showNewAgent, setShowNewAgent] = useState(false);
  const [naName, setNaName] = useState('');
  const [naRole, setNaRole] = useState<CustomAcquisitionAgent['role']>('clients');
  const [naEntity, setNaEntity] = useState<EntityScope>(entityScope);
  const [naTarget, setNaTarget] = useState('');
  const [fleetFilter, setFleetFilter] = useState<'all' | 'entity' | 'app'>('all');
  const [auditingAgentId, setAuditingAgentId] = useState<string | null>(null);

  const effectiveEntity = entityScope === 'all' ? targetEntity : entityScope;
  const isReadOnly = session.mode === 'access_code' && !session.allowedMethods.includes('POST');

  const buildEntityContext = (scope: EntityScope): string => {
    const picked =
      scope === 'all' ? entities : entities.filter((e) => e.id === scope);
    return picked
      .map(
        (e) =>
          `- ${e.name} (${e.legalForm ?? 'Sp. z o.o.'}, NIP ${e.taxId}, PKD: ${(e.pkdCodes ?? []).join(', ')}, city: ${e.headquartersCity ?? 'PL'}, EV fleet: ${e.evFleetCurrent ?? 0}/${e.evFleetTarget ?? 0}, regulated MDR: ${e.regulated ? 'YES' : 'NO'}, sector: ${e.sectorPl})`,
      )
      .join('\n');
  };

  const runAgent = async (
    customPrompt?: string,
    agentOverride?: AiAgentId,
    forceSearch?: boolean,
    taskMode?: string,
  ): Promise<AiAgentRunLog | null> => {
    const usedAgent = agentOverride ?? activeAgent;
    const finalPrompt = (customPrompt ?? prompt).trim();
    if (!finalPrompt) return null;

    setBusy(true);
    setErrorMsg(null);
    try {
      const result = await invokeMtcAiAgent({
        agentId: usedAgent,
        prompt: finalPrompt,
        locale,
        entityContext: buildEntityContext(effectiveEntity),
        useSearchGrounding:
          forceSearch ??
          (useSearch &&
            (usedAgent === 'grants' ||
              usedAgent === 'partners' ||
              usedAgent === 'ops' ||
              usedAgent === 'zoo')),
        taskMode: taskMode ?? usedAgent,
      });
      const log: AiAgentRunLog = {
        id: `run-${Date.now().toString(36)}`,
        agentId: usedAgent,
        entityId: effectiveEntity,
        prompt: finalPrompt,
        output: result.text,
        sources: result.sources,
        grounded: result.grounded,
        model: result.model,
        timestamp: result.timestamp,
      };
      setLastRun(log);
      onRecordRun(log);
      return log;
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  };

  const agentTabs: {
    id: AiAgentId;
    icon: typeof Brain;
    labelEn: string;
    labelPl: string;
    rolePl: string;
    roleEn: string;
  }[] = [
    {
      id: 'chief',
      icon: Send,
      labelEn: 'Chief Agent & Outbox',
      labelPl: 'Agent Główny i Wysyłki',
      rolePl: 'Wysyła gotowe wnioski do instytucji, projekty CAD do szwalni oraz pisma o cyfryzację gadów do ZOO i instytutów.',
      roleEn: 'Dispatches prepared grant applications, sewing studio CAD packages, and zoo reptile digitization requests.',
    },
    {
      id: 'grants',
      icon: FileText,
      labelEn: 'Grants & Funding',
      labelPl: 'Wnioski i Dofinansowania',
      rolePl: 'Przeszukuje programy: cyfryzacja, rolnictwo, nowe technologie, bezemisyjność, pojazdy EV, oflotowanie i założenie podmiotów.',
      roleEn: 'Searches live funding programs across digitalization, agriculture, R&D, zero-emission, EV fleets, and entity startup capital.',
    },
    {
      id: 'partners',
      icon: Handshake,
      labelEn: 'Partner Scout',
      labelPl: 'Partnerzy (Zaopatrzenie / Finanse)',
      rolePl: 'Wyszukuje i ocenia partnerów zaopatrzeniowych, wykonawczych (szwalnie, EMS) i finansowych (leasing EV, banki, doradcy).',
      roleEn: 'Finds and evaluates supply, execution/manufacturing, and financial partners per entity.',
    },
    {
      id: 'ads',
      icon: Megaphone,
      labelEn: 'Partner Ads',
      labelPl: 'Reklamy Partnerskie',
      rolePl: 'Tworzy kampanie afiliacyjne, prowizje partnerskie i kreacje gotowe do publikacji w Social Media każdego podmiotu.',
      roleEn: 'Builds affiliate & co-marketing campaigns and pushes ready-to-publish copy into Social Media.',
    },
    {
      id: 'ops',
      icon: Zap,
      labelEn: 'Ops & Acquisition',
      labelPl: 'Funkcyjny i Klienci',
      rolePl: 'Akceptacja ofert, rejestr agentów pozyskiwania i pipeline klientów.',
      roleEn: 'Offer approvals, acquisition agent registry, and client leads.',
    },
    {
      id: 'telemarketing',
      icon: PhoneCall,
      labelEn: 'Telemarketing (Locked)',
      labelPl: 'Telemarketing (Z akceptacją)',
      rolePl: 'Skrypty połączeń, SMS i e-mail — zero wysyłek bez ręcznej akceptacji i zgody RODO.',
      roleEn: 'Call, SMS & email scripts — zero actions execute without explicit operator approval.',
    },
    {
      id: 'zoo',
      icon: Search,
      labelEn: 'Zoos & Microchipping',
      labelPl: 'ZOO i Czipowanie gadów',
      rolePl: 'Wyszukiwanie ogrodów zoologicznych, azyli, instytutów herpetologicznych i klinik czipowania ISO.',
      roleEn: 'Finds zoos, sanctuaries, herpetology institutes, and ISO microchipping clinics.',
    },
    {
      id: 'entity_manager',
      icon: Cpu,
      labelEn: 'Entity & App Agents (12)',
      labelPl: 'Agenci Podmiotów i Aplikacji',
      rolePl: 'Dedykowani agenci zarządzający dla 5 podmiotów i 7 aplikacji ekosystemu MTC.',
      roleEn: 'Dedicated managing AI agents for each of the 5 entities and 7 ecosystem apps.',
    },
  ];

  const activeMeta = agentTabs.find((t) => t.id === activeAgent) ?? agentTabs[0];

  const quickPresets: Record<AiAgentId, { labelPl: string; labelEn: string; promptPl: string; search: boolean }[]> = {
    chief: [
      {
        labelPl: 'Wniosek do ZOO o cyfryzację krokodyli',
        labelEn: 'Zoo crocodile digitization letter',
        promptPl:
          'Przygotuj oficjalny wniosek DilloCrocodillo do dyrekcji ogrodu zoologicznego i instytutu monitoringu gadów o dostęp do cyfryzacji krokodyli, automatycznych aktualizacji badań na kartach cyfrowych oraz umowę podziału 65% przychodu z certyfikatów opiekunów.',
        search: false,
      },
      {
        labelPl: 'Pakiet zlecenia do szwalni (CAD + QR)',
        labelEn: 'Sewing studio dispatch brief',
        promptPl:
          'Opracuj formalny pakiet wysyłkowy do partnerskiej szwalni Bawełna-Tex dla kolekcji DilloCrocodillo (bluzy organiczne 420gsm + pluszaki CE EN-71 z metkami QR prowadzącymi do cyfrowych kart krokodyli), wraz z checklistą kontroli jakości i harmonogramem.',
        search: false,
      },
      {
        labelPl: 'Podsumowanie zarządcze kolejki wysyłek',
        labelEn: 'Executive outbox briefing',
        promptPl:
          'Przygotuj krótkie podsumowanie zarządcze priorytetów wysyłkowych dla MicroTechCorpo (dotacje e-flota, szwalnia DilloCrocodillo, umowy z ZOO) z rekomendacją kolejności akceptacji.',
        search: false,
      },
    ],
    grants: [
      {
        labelPl: 'Dotacje na pojazdy EV i oflotowanie',
        labelEn: 'EV vehicles & fleet grants',
        promptPl:
          'Wyszukaj aktualne w Polsce i UE programy dofinansowań do zakupu/leasingu pojazdów elektrycznych, oflotowania firm, ciężkiego transportu zeroemisyjnego (N2/N3) i ładowarek DC (NFOŚiGW, NaszEauto, KPO) dopasowane do Rec Global Eco i Ghost Drive.',
        search: true,
      },
      {
        labelPl: 'Cyfryzacja, AI i nowe technologie (FENG / KPO)',
        labelEn: 'Digitalization & AI grants',
        promptPl:
          'Wyszukaj aktualne nabory na cyfryzację przedsiębiorstw, wdrożenie AI, B+R i nowe technologie (FENG Ścieżka SMART, PARP, NCBR, Digital Europe) dla podmiotów MicroTechCorpo.',
        search: true,
      },
      {
        labelPl: 'Gospodarka rolna, woda i bezemisyjność',
        labelEn: 'Agriculture 4.0 & zero-emission',
        promptPl:
          'Wyszukaj aktualne programy ARiMR, Rolnictwo 4.0, retencji wody i gospodarki bezemisyjnej (PS WPR, LIFE, FenIKS) dla Mikro Kropelka i Rec Global Eco.',
        search: true,
      },
      {
        labelPl: 'Finansowanie powstania i rozwoju podmiotów',
        labelEn: 'Entity startup & spin-off funding',
        promptPl:
          'Zestaw opcje dodatkowego finansowania powstania i rozwoju nowych spółek/podmiotów w grupie (Platformy Startowe, BGK pożyczki rozwojowe, dotacje regionalne, kapitał na start i certyfikację).',
        search: true,
      },
    ],
    partners: [
      {
        labelPl: 'Partnerzy zaopatrzeniowi (surowce / hurtownie)',
        labelEn: 'Supply & wholesale partners',
        promptPl:
          'Wyszukaj i zaproponuj profile najlepszych partnerów zaopatrzeniowych (bawełna organiczna GOTS, membrany filtracyjne wody PZH, elektronika automotive/OBD-II) w Polsce i UE wraz z kryteriami weryfikacji.',
        search: true,
      },
      {
        labelPl: 'Partnerzy wykonawczy (szwalnie / EMS / recykling)',
        labelEn: 'Execution & manufacturing partners',
        promptPl:
          'Wskaż kryteria i konkretne typy partnerów wykonawczych w Polsce: szwalnie z certyfikacją CE EN-71 dla DilloCrocodillo, zakłady EMS/PCB ISO 13485 dla Ghost Drive i Micro Med oraz podwykonawców HDS.',
        search: true,
      },
      {
        labelPl: 'Partnerzy finansowi (leasing EV / dotacje / VC)',
        labelEn: 'Financial & leasing partners',
        promptPl:
          'Zestaw najlepsze kategorie partnerów finansowych w Polsce do finansowania e-flot EV, kredytów pomostowych pod dotacje UE (BGK, leasing z NFOŚiGW, fundusze deep-tech/impact) i przygotuj krótki list intencyjny.',
        search: true,
      },
    ],
    ads: [
      {
        labelPl: 'Kampania partnerska: Adoptuj Krokodyla',
        labelEn: 'Crocodile adoption affiliate campaign',
        promptPl:
          'Stwórz gotową kampanię reklam partnerskich (Instagram, TikTok, QR w ZOO i u twórców eco) promującą cyfrowe karty krokodyli DilloCrocodillo i certyfikaty opiekunów (65% dochodu dla ZOO). Podaj 3 warianty tekstu, prowizję afiliacyjną i CTA.',
        search: false,
      },
      {
        labelPl: 'Reklama B2B: Ghost Drive e-Flota EV',
        labelEn: 'Ghost Drive B2B fleet campaign',
        promptPl:
          'Przygotuj kampanię partnerską B2B dla Ghost Drive (LinkedIn + firmy leasingowe + dealerzy EV) pokazującą jak telemetria i diagnostyka baterii wspierają oflotowanie i wnioski o dotacje.',
        search: false,
      },
    ],
    ops: [
      {
        labelPl: 'Nowi klienci dla usług podmiotów MTC',
        labelEn: 'Find new client segments',
        promptPl:
          'Zaproponuj 5 konkretnych segmentów nowych klientów B2B/B2C dla aktywnego podmiotu MTC Grupa, wraz z kanałem dotarcia, szacowaną wartością kontraktu (PLN) i krótką wiadomością otwierającą.',
        search: true,
      },
      {
        labelPl: 'Audyt oczekujących ofert i zmian w systemie',
        labelEn: 'Audit pending offers & ops changes',
        promptPl:
          'Przeanalizuj profil podmiotu i zaproponuj 5 konkretnych usprawnień operacyjnych do zatwierdzenia przez administratora.',
        search: false,
      },
    ],
    telemarketing: [
      {
        labelPl: 'Skrypt rozmowy B2B (Ghost Drive EV)',
        labelEn: 'B2B call script (Ghost Drive EV)',
        promptPl:
          'Przygotuj krótki skrypt rozmowy telefonicznej oraz SMS po rozmowie dla Ghost Drive Elite (telemetria EV i oflotowanie) z obowiązkową klauzulą zgody RODO na początku rozmowy. Oznacz jako szkic do akceptacji administratora.',
        search: false,
      },
      {
        labelPl: 'Skrypt kontaktu z ZOO (DilloCrocodillo)',
        labelEn: 'Zoo outreach call script',
        promptPl:
          'Przygotuj uprzejmy, merytoryczny skrypt rozmowy telefonicznej z działem herpetologii ogrodu zoologicznego w sprawie cyfrowych kart krokodyli (65% dochodu dla ZOO) oraz propozycję krótkiego maila z wnioskiem.',
        search: false,
      },
      {
        labelPl: 'Skrypt B2B (Rec Global Eco — kruszywa)',
        labelEn: 'B2B call script (Rec Global Eco)',
        promptPl:
          'Przygotuj skrypt rozmowy B2B dla firm drogowych i składów budowlanych dotyczący certyfikowanych kruszyw i płyt z recyklingu z dostawą paletową Rec Global Eco.',
        search: false,
      },
    ],
    zoo: [
      {
        labelPl: 'Ogrody zoologiczne z gadami (Polska / EAZA)',
        labelEn: 'Polish & EAZA zoos with reptiles',
        promptPl:
          'Wyszukaj akredytowane ogrody zoologiczne i orientaria w Polsce (członkowie EAZA) utrzymujące krokodyle, aligatory, kajmany lub gawiale — podaj nazwy, miasta, strony internetowe i rekomendowany model współpracy adopcyjnej.',
        search: true,
      },
      {
        labelPl: 'Kliniki czipowania gadów ISO 11784/11785',
        labelEn: 'Reptile ISO microchipping clinics',
        promptPl:
          'Wyszukaj w Polsce i UE weterynaryjne ośrodki egzotyczne, kliniki i instytucje zajmujące się znakowaniem / czipowaniem gadów (transpondery RFID ISO 11784/11785 FDX-B) oraz rejestracją CITES.',
        search: true,
      },
      {
        labelPl: 'Instytuty herpetologiczne i azyle gadów UE',
        labelEn: 'EU herpetology institutes & sanctuaries',
        promptPl:
          'Wyszukaj instytuty badawcze, fundacje ochrony krokodyli (w tym IUCN Crocodile Specialist Group / europejskie azyle gadów) oraz programy monitoringu dobrostanu gadów możliwe do zaproszenia do rejestru DilloCrocodillo.',
        search: true,
      },
    ],
    accounting: [
      {
        labelPl: 'Audyt VAT i ksiąg rachunkowych podmiotów',
        labelEn: 'VAT & entity ledger audit',
        promptPl:
          'Sprawdź spójność ksiąg rachunkowych, stawek VAT (w tym 8% MDR IIa dla Micro Med) oraz rozliczeń między podmiotami MTC Grupa. Wskaż operacje wymagające autoryzacji.',
        search: false,
      },
    ],
    entity_manager: [
      {
        labelPl: 'Raport operacyjny podmiotu i aplikacji',
        labelEn: 'Entity & app operational report',
        promptPl:
          'Przygotuj dzienny raport nadzorczy dla aktywnego podmiotu i powiązanych aplikacji: katalog, zamówienia, dokumentacja, arkusze, rozliczenia oraz zadania wymagające akceptacji operatora.',
        search: false,
      },
      {
        labelPl: 'Checklista spójności katalogu i Webnode',
        labelEn: 'Catalog & Webnode consistency check',
        promptPl:
          'Zweryfikuj czystość opisów marek, brak zbędnych treści w kartach ofertowych oraz spójność regulaminów (tylko do odczytu) z mostami Webnode.',
        search: false,
      },
    ],
  };

  const filteredGrants = useMemo(
    () =>
      grants.filter((g) => {
        const matchEntity =
          effectiveEntity === 'all' || g.entityScopes.includes(effectiveEntity);
        const matchCat = grantCatFilter === 'all' || g.category === grantCatFilter;
        return matchEntity && matchCat;
      }),
    [effectiveEntity, grantCatFilter, grants],
  );

  const filteredPartners = useMemo(
    () =>
      partners.filter((p) => {
        const matchEntity =
          effectiveEntity === 'all' || p.entityScopes.includes(effectiveEntity);
        const matchTrack = partnerTrackFilter === 'all' || p.track === partnerTrackFilter;
        return matchEntity && matchTrack;
      }),
    [effectiveEntity, partnerTrackFilter, partners],
  );

  const pendingApprovals = useMemo(() => {
    const items: { product: CanonicalProduct; channel: ChannelId; eligible: boolean; reason: string }[] = [];
    for (const p of products) {
      if (effectiveEntity !== 'all' && p.entityId !== effectiveEntity) continue;
      for (const ch of ALL_CHANNELS) {
        if (p.channelStates[ch].status === 'pending_approval' || p.channelStates[ch].status === 'draft') {
          const elig = evaluateEligibility(p, ch);
          items.push({
            product: p,
            channel: ch,
            eligible: elig.allowed,
            reason: locale === 'pl' ? elig.reasonPl : elig.reasonEn,
          });
        }
      }
    }
    return items;
  }, [effectiveEntity, locale, products]);

  const selectedOutbox = outbox.find((o) => o.id === selectedOutboxId) ?? outbox[0] ?? null;
  const totalGrantPoolPln = filteredGrants.reduce((s, g) => s + g.maxAmountPln, 0);
  const awaitingOutboxCount = outbox.filter((o) => o.status !== 'dispatched').length;
  const currentDefaultEntity: EntityId =
    effectiveEntity === 'all' ? 'dillocrocodillo' : effectiveEntity;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Brain className="w-6 h-6 text-blue-700 dark:text-blue-400 shrink-0" />
            {tx(locale, 'AI Agents & Dispatch', 'Agenci AI i Wnioski')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            7 {tx(locale, 'agents', 'agentów AI')} · {acquisitionAgents.length}{' '}
            {tx(locale, 'acquisition trackers', 'agentów pozyskiwania')} ·{' '}
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              {telemarketingQueue.filter((t) => t.status === 'awaiting_approval').length}{' '}
              {tx(locale, 'telemarketing pending approval', 'zadań telemarketingu wymaga akceptacji')}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <label htmlFor="ai-entity-scope" className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Scope:', 'Podmiot:')}
          </label>
          <select
            id="ai-entity-scope"
            disabled={entityScope !== 'all'}
            value={effectiveEntity}
            onChange={(e) => setTargetEntity(e.target.value as EntityScope)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white disabled:opacity-60"
          >
            <option value="all">{tx(locale, 'All 5 Entities (MTC Grupa)', 'Cała MTC Grupa (5 podmiotów)')}</option>
            {entities.map((ent) => (
              <option key={ent.id} value={ent.id}>
                {ent.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Funding Pool Identified', 'Zidentyfikowana pula dotacji')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(totalGrantPoolPln, locale)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredGrants.length} {tx(locale, 'active programs', 'programów w bazie')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Chief Agent Outbox', 'Kolejka wysyłek (Agent Główny)')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {awaitingOutboxCount} / {outbox.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'awaiting approval / dispatch', 'czeka na akceptację i wysyłkę')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Strategic Partners', 'Baza partnerów AI')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {filteredPartners.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'supply · execution · financial', 'zaopatrzenie · wykonawcy · finanse')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Pending Approvals & Leads', 'Oferty do akceptacji / Leady')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {pendingApprovals.length} · {leads.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {runLogs.length} {tx(locale, 'AI runs logged', 'uruchomień AI w sesji')}
          </p>
        </div>
      </div>

      {/* 5 Agent Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
        {agentTabs.map((t) => {
          const Icon = t.icon;
          const active = activeAgent === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeAgent(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tx(locale, t.labelEn, t.labelPl)}
            </button>
          );
        })}
      </div>

      {/* Live Gemini Agent Console */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              {tx(locale, activeMeta.labelEn, activeMeta.labelPl)}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {locale === 'pl' ? activeMeta.rolePl : activeMeta.roleEn}
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={useSearch}
              onChange={(e) => setUseSearch(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700"
            />
            <Globe className="w-3.5 h-3.5 text-slate-500" />
            {tx(locale, 'Live Web Search Grounding', 'Wyszukiwanie na żywo w sieci')}
          </label>
        </div>

        {/* One-click smart presets */}
        <div className="flex flex-wrap gap-2">
          {quickPresets[activeAgent].map((preset) => (
            <button
              key={preset.labelEn}
              type="button"
              disabled={busy || isReadOnly}
              onClick={() => {
                setPrompt(preset.promptPl);
                void runAgent(preset.promptPl, activeAgent, preset.search, activeAgent);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-left"
            >
              {tx(locale, preset.labelEn, preset.labelPl)}
            </button>
          ))}
        </div>

        {/* Prompt box */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={tx(
              locale,
              'Ask this agent to research live funding programs, scout partners, draft a zoo application, or generate a campaign…',
              'Wpisz polecenie dla agenta (np. znajdź nabory na auta EV dla Rec Global Eco, przygotuj wniosek do ZOO, wyszukaj szwalnie, napisz reklamę partnerską)…',
            )}
            className="flex-1 px-3 py-2 text-xs sm:text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white resize-y"
          />
          <button
            type="button"
            disabled={busy || isReadOnly || !prompt.trim()}
            onClick={() => void runAgent()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45 shrink-0 sm:self-end h-10"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {busy
              ? tx(locale, 'Running agent…', 'Przetwarzanie…')
              : tx(locale, 'Run AI Agent', 'Uruchom agenta')}
          </button>
        </div>

        {/* Honest Error Display */}
        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-900 dark:text-red-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700 dark:text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Latest Output Panel */}
        {lastRun && lastRun.agentId === activeAgent && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-md bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div className="font-mono text-slate-500 dark:text-slate-400">
                {formatShortTime(lastRun.timestamp)} · {lastRun.grounded ? 'Google Search grounded' : 'Context synthesis'}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(lastRun.id, lastRun.output)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {copiedId === lastRun.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  {copiedId === lastRun.id ? tx(locale, 'Copied', 'Skopiowano') : tx(locale, 'Copy', 'Kopiuj')}
                </button>
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => {
                    const typeMap: Record<AiAgentId, DispatchChannelType> = {
                      chief: 'zoo_digitization',
                      grants: 'grant_institution',
                      partners: 'partner_rfp',
                      ads: 'partner_rfp',
                      ops: 'client_offer',
                      telemarketing: 'client_offer',
                      zoo: 'zoo_digitization',
                      accounting: 'grant_institution',
                      entity_manager: 'partner_rfp',
                    };
                    onQueueOutbox({
                      type: typeMap[activeAgent],
                      entityId: effectiveEntity,
                      recipientName: tx(locale, 'Pending recipient assignment', 'Do przypisania odbiorca'),
                      recipientEmail: 'desk@mtc-grupa.example',
                      subject: lastRun.prompt.slice(0, 110),
                      body: lastRun.output,
                      preparedByAgent: activeAgent,
                      status: 'awaiting_approval',
                    });
                    onChangeAgent('chief');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium hover:opacity-90"
                >
                  <Send className="w-3 h-3" />
                  {tx(locale, 'Send to Chief Agent', 'Przekaż do Agenta Głównego')}
                </button>
                {activeAgent === 'ads' && (
                  <button
                    type="button"
                    disabled={isReadOnly}
                    onClick={() =>
                      onPushCampaignToSocial({
                        entityId: currentDefaultEntity,
                        platform: 'LinkedIn',
                        title: lastRun.prompt.slice(0, 64),
                        caption: lastRun.output.slice(0, 500),
                        scheduledAt: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
                        status: 'scheduled',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-700 text-white font-medium hover:bg-blue-800"
                  >
                    <Megaphone className="w-3 h-3" />
                    {tx(locale, 'Push to Social Media', 'Dodaj do Social Media')}
                  </button>
                )}
              </div>
            </div>

            <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-[380px] overflow-y-auto">
              {lastRun.output}
            </div>

            {lastRun.sources.length > 0 && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {tx(locale, 'Verified Web Sources (Google Search)', 'Zweryfikowane źródła (Google Search)')}
                </div>
                <div className="flex flex-wrap gap-2">
                  {lastRun.sources.map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 rounded max-w-xs truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SUB-VIEW 1: CHIEF AGENT & OUTBOX */}
      {activeAgent === 'chief' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Formal Dispatch Queue', 'Kolejka pism i wniosków')}
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">{outbox.length}</span>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
              {outbox.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedOutboxId(item.id)}
                  className={`w-full text-left p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                    selectedOutbox?.id === item.id ? 'bg-blue-50/50 dark:bg-blue-950/25' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {item.trackingCode}
                    </span>
                    <span
                      className={`font-medium ${
                        item.status === 'dispatched'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : item.status === 'awaiting_approval'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.status === 'dispatched'
                        ? tx(locale, 'Dispatched', 'Wysłano')
                        : item.status === 'awaiting_approval'
                          ? tx(locale, 'Ready to send', 'Do akceptacji')
                          : tx(locale, 'Draft', 'Szkic')}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white mt-1 line-clamp-2">
                    {item.subject}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {locale === 'pl'
                      ? DISPATCH_TYPE_LABELS[item.type].pl
                      : DISPATCH_TYPE_LABELS[item.type].en}{' '}
                    · {item.recipientName}
                  </div>
                </button>
              ))}
            </div>

            {/* Instant quick-build actions */}
            <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-2">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tx(locale, 'Quick Auto-Package Builders', 'Szybkie przygotowanie pakietu')}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isReadOnly || sewingBatches.length === 0}
                  onClick={() => {
                    const b = sewingBatches[0];
                    if (!b) return;
                    onQueueOutbox({
                      type: 'sewing_studio',
                      entityId: 'dillocrocodillo',
                      recipientName: b.workshopName,
                      recipientEmail: 'produkcja@bawelnatex.example',
                      subject: `Zlecenie szwalni ${b.batchCode}: ${b.productTitle} (${b.quantity} szt.)`,
                      body: `Pakiet CAD: ${b.patternRef}\nPartia tkaniny: ${b.fabricLot}\nIlość: ${b.quantity} szt.\nTermin realizacji: ${b.dueDate}\nKod dostępu RBAC: ${b.assignedCodeId ?? 'wewnętrzny'}\nInstrukcja: Dołączyć metki QR łączące produkt z cyfrową kartą krokodyla DilloCrocodillo.`,
                      preparedByAgent: 'chief',
                      status: 'awaiting_approval',
                    });
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  + {tx(locale, 'Sewing CAD pack', 'Pakiet do szwalni')}
                </button>
                <button
                  type="button"
                  disabled={isReadOnly || zoos.length === 0}
                  onClick={() => {
                    const z = zoos.find((x) => x.agreementStatus !== 'connected') ?? zoos[0];
                    if (!z) return;
                    onQueueOutbox({
                      type: 'zoo_digitization',
                      entityId: 'dillocrocodillo',
                      recipientName: z.name,
                      recipientEmail: z.contactEmail,
                      subject: `Wniosek o cyfryzację i monitoring gadów — ${z.name}`,
                      body: `Szanowni Państwo (${z.name}),\n\nProponujemy włączenie Państwa krokodyli i gadów do cyfrowego systemu DilloCrocodillo. Każdy osobnik otrzymuje aktualizowaną kartę cyfrową opartą o badania weterynaryjne, a ${z.revenueSharePct}% dochodu z certyfikatów opiekunów przekazujemy bezpośrednio na rzecz Państwa instytucji.\n\nProsimy o udostępnienie kontaktu technicznego i harmonogramu wdrożenia.`,
                      preparedByAgent: 'chief',
                      status: 'awaiting_approval',
                    });
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  + {tx(locale, 'Zoo request', 'Wniosek do ZOO')}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 flex flex-col justify-between gap-4">
            {selectedOutbox ? (
              <>
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {selectedOutbox.trackingCode} · {selectedOutbox.entityId} ·{' '}
                        {locale === 'pl'
                          ? DISPATCH_TYPE_LABELS[selectedOutbox.type].pl
                          : DISPATCH_TYPE_LABELS[selectedOutbox.type].en}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {selectedOutbox.subject}
                      </h3>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {tx(locale, 'To:', 'Odbiorca:')} <span className="font-medium">{selectedOutbox.recipientName}</span>{' '}
                        <span className="font-mono text-slate-400">&lt;{selectedOutbox.recipientEmail}&gt;</span>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold uppercase ${
                        selectedOutbox.status === 'dispatched'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {selectedOutbox.status === 'dispatched'
                        ? tx(locale, 'DISPATCHED', 'WYSŁANO')
                        : tx(locale, 'PENDING APPROVAL', 'DO AKCEPTACJI')}
                    </span>
                  </div>

                  <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-950 p-4 rounded-md border border-slate-200 dark:border-slate-800 max-h-[380px] overflow-y-auto">
                    {selectedOutbox.body}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {selectedOutbox.dispatchedAt
                      ? `${tx(locale, 'Sent:', 'Wysłano:')} ${formatShortTime(selectedOutbox.dispatchedAt)}`
                      : `${tx(locale, 'Created:', 'Utworzono:')} ${formatShortTime(selectedOutbox.createdAt)}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(selectedOutbox.id, `${selectedOutbox.subject}\n\n${selectedOutbox.body}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {copiedId === selectedOutbox.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {tx(locale, 'Copy letter', 'Kopiuj pismo')}
                    </button>
                    {selectedOutbox.status !== 'dispatched' && (
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => onApproveAndDispatchOutbox(selectedOutbox.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {tx(locale, 'Approve & dispatch', 'Zatwierdź i wyślij')}
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-sm text-slate-500 dark:text-slate-400">
                {tx(locale, 'No items in dispatch queue.', 'Brak pism w kolejce.')}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: GRANTS & FUNDING PROGRAMS */}
      {activeAgent === 'grants' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGrantCatFilter('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded ${
                  grantCatFilter === 'all'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tx(locale, 'All categories', 'Wszystkie')} ({grants.length})
              </button>
              {(Object.keys(GRANT_CATEGORY_LABELS) as GrantCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setGrantCatFilter(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded ${
                    grantCatFilter === cat
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {locale === 'pl' ? GRANT_CATEGORY_LABELS[cat].pl : GRANT_CATEGORY_LABELS[cat].en}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setShowNewGrant((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Add program', 'Dodaj program')}
            </button>
          </div>

          {showNewGrant && (
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <input
                value={ngTitle}
                onChange={(e) => setNgTitle(e.target.value)}
                placeholder={tx(locale, 'Program title', 'Nazwa programu / naboru')}
                className="lg:col-span-2 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <input
                value={ngInst}
                onChange={(e) => setNgInst(e.target.value)}
                placeholder={tx(locale, 'Institution', 'Instytucja (PARP/ARiMR/NFOŚiGW)')}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <select
                value={ngCat}
                onChange={(e) => setNgCat(e.target.value as GrantCategory)}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {(Object.keys(GRANT_CATEGORY_LABELS) as GrantCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {locale === 'pl' ? GRANT_CATEGORY_LABELS[c].pl : GRANT_CATEGORY_LABELS[c].en}
                  </option>
                ))}
              </select>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={ngAmount}
                  onChange={(e) => setNgAmount(Number(e.target.value))}
                  className="w-2/3 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  placeholder="PLN"
                />
                <input
                  type="number"
                  value={ngPct}
                  onChange={(e) => setNgPct(Number(e.target.value))}
                  className="w-1/3 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  placeholder="%"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!ngTitle.trim()) return;
                  onAddGrant({
                    id: `gr-${Date.now().toString(36)}`,
                    code: `MTC-${ngCat.slice(0, 3).toUpperCase()}-${String(Date.now()).slice(-3)}`,
                    title: ngTitle.trim(),
                    institution: ngInst.trim() || 'PARP',
                    category: ngCat,
                    entityScopes:
                      effectiveEntity === 'all'
                        ? ['dillocrocodillo', 'rec-global-eco', 'ghost-drive']
                        : [effectiveEntity],
                    maxAmountPln: Math.max(10000, ngAmount),
                    fundingIntensityPct: Math.min(100, Math.max(10, ngPct)),
                    deadline: '2027-06-30',
                    fitScore: 86,
                    status: 'discovered',
                    summaryPl: 'Program dodany ręcznie do monitoringu wniosków AI.',
                    summaryEn: 'Program manually tracked in AI funding radar.',
                    updatedAt: new Date().toISOString(),
                  });
                  setNgTitle('');
                  setShowNewGrant(false);
                }}
                className="px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800"
              >
                {tx(locale, 'Save', 'Zapisz')}
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-2.5 px-5 font-medium">{tx(locale, 'Program & Track', 'Program i obszar')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Entities', 'Podmioty')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Max / %', 'Kwota / %')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Deadline / Fit', 'Termin / Fit')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Stage', 'Status')}</th>
                  <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'AI Actions', 'Akcje AI')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredGrants.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 align-top">
                    <td className="py-3.5 px-5 max-w-md">
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {g.code} · {g.institution} ·{' '}
                        {locale === 'pl' ? GRANT_CATEGORY_LABELS[g.category].pl : GRANT_CATEGORY_LABELS[g.category].en}
                      </div>
                      <div className="font-medium text-slate-900 dark:text-white mt-0.5">{g.title}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {locale === 'pl' ? g.summaryPl : g.summaryEn}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600 dark:text-slate-300">
                      {g.entityScopes.join(', ')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {formatPln(g.maxAmountPln, locale)}
                      </div>
                      <div className="text-xs text-emerald-700 dark:text-emerald-400">
                        {tx(locale, 'up to', 'do')} {g.fundingIntensityPct}%
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-xs">
                      <div className="text-slate-900 dark:text-white">{g.deadline}</div>
                      <div className="text-blue-700 dark:text-blue-400">fit {g.fitScore}/100</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                      {g.status}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        disabled={busy || isReadOnly}
                        onClick={() => {
                          const p = `Przygotuj kompletny szkic wniosku o dofinansowanie dla programu "${g.title}" (${g.code}, ${g.institution}, max ${g.maxAmountPln} PLN, intensywność ${g.fundingIntensityPct}%). Podmioty: ${g.entityScopes.join(', ')}. Uwzględnij: cel projektu, kody PKD, koszty kwalifikowalne, wskaźniki bezemisyjności/cyfryzacji, harmonogram i budżet.`;
                          setPrompt(p);
                          void runAgent(p, 'grants', false, 'grant_draft').then((log) => {
                            if (log) {
                              onUpdateGrant(g.id, { status: 'ready_for_chief', draftText: log.output });
                            }
                          });
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {tx(locale, 'Draft AI', 'Wniosek AI')}
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          onUpdateGrant(g.id, { status: 'ready_for_chief' });
                          onQueueOutbox({
                            type: 'grant_institution',
                            entityId: g.entityScopes[0] ?? 'all',
                            recipientName: g.institution,
                            recipientEmail: 'nabory@instytucja.example',
                            subject: `Wniosek ${g.code}: ${g.title}`,
                            body:
                              g.draftText ??
                              `Szkic wniosku dla programu ${g.title} (${g.code}).\nInstytucja: ${g.institution}\nMaksymalna pula: ${g.maxAmountPln} PLN (${g.fundingIntensityPct}%)\nPodmioty MTC: ${g.entityScopes.join(', ')}\n\nOpis:\n${g.summaryPl}`,
                            preparedByAgent: 'grants',
                            status: 'awaiting_approval',
                          });
                          onChangeAgent('chief');
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800"
                      >
                        {tx(locale, 'To Outbox', 'Do wysyłki')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUB-VIEW 3: PARTNER DISCOVERY */}
      {activeAgent === 'partners' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'supply', 'execution', 'financial'] as const).map((tr) => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => setPartnerTrackFilter(tr)}
                  className={`px-2.5 py-1 text-xs font-medium rounded ${
                    partnerTrackFilter === tr
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tr === 'all'
                    ? tx(locale, 'All tracks', 'Wszyscy')
                    : locale === 'pl'
                      ? PARTNER_TRACK_LABELS[tr].pl
                      : PARTNER_TRACK_LABELS[tr].en}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setShowNewPartner((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Add partner', 'Dodaj partnera')}
            </button>
          </div>

          {showNewPartner && (
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <input
                value={npName}
                onChange={(e) => setNpName(e.target.value)}
                placeholder={tx(locale, 'Partner name', 'Nazwa firmy / partnera')}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <select
                value={npTrack}
                onChange={(e) => setNpTrack(e.target.value as PartnerTrack)}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {(['supply', 'execution', 'financial'] as PartnerTrack[]).map((tr) => (
                  <option key={tr} value={tr}>
                    {locale === 'pl' ? PARTNER_TRACK_LABELS[tr].pl : PARTNER_TRACK_LABELS[tr].en}
                  </option>
                ))}
              </select>
              <input
                value={npSpec}
                onChange={(e) => setNpSpec(e.target.value)}
                placeholder={tx(locale, 'Specialty', 'Specjalizacja / oferta')}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <input
                value={npEmail}
                onChange={(e) => setNpEmail(e.target.value)}
                placeholder="email@partner.example"
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => {
                  if (!npName.trim()) return;
                  onAddPartner({
                    id: `prt-${Date.now().toString(36)}`,
                    name: npName.trim(),
                    track: npTrack,
                    entityScopes: effectiveEntity === 'all' ? [currentDefaultEntity] : [effectiveEntity],
                    country: 'PL',
                    specialty: npSpec.trim() || 'Współpraca strategiczna',
                    fitScore: 85,
                    contactEmail: npEmail.trim() || 'kontakt@partner.example',
                    status: 'scouted',
                    termsNote: 'Dodano przez panel Agenta Partnerów.',
                    updatedAt: new Date().toISOString(),
                  });
                  setNpName('');
                  setNpSpec('');
                  setNpEmail('');
                  setShowNewPartner(false);
                }}
                className="px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800"
              >
                {tx(locale, 'Save', 'Zapisz')}
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-2.5 px-5 font-medium">{tx(locale, 'Partner', 'Partner')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Track', 'Typ')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Entities', 'Podmioty')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">Fit</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Status', 'Status')}</th>
                  <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredPartners.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-5">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {p.name} <span className="text-xs font-mono text-slate-400">({p.country})</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{p.specialty}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{p.termsNote}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      {locale === 'pl' ? PARTNER_TRACK_LABELS[p.track].pl : PARTNER_TRACK_LABELS[p.track].en}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600 dark:text-slate-300">
                      {p.entityScopes.join(', ')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400">
                      {p.fitScore}%
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <select
                        disabled={isReadOnly}
                        value={p.status}
                        onChange={(e) => onUpdatePartnerStatus(p.id, e.target.value as PartnerRecord['status'])}
                        className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="scouted">scouted</option>
                        <option value="vetted">vetted</option>
                        <option value="in_negotiation">in_negotiation</option>
                        <option value="contracted">contracted</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          onQueueOutbox({
                            type: 'partner_rfp',
                            entityId: p.entityScopes[0] ?? 'all',
                            recipientName: p.name,
                            recipientEmail: p.contactEmail,
                            subject: `Zapytanie partnerskie RFP — MicroTechCorpo (${p.entityScopes.join(', ')})`,
                            body: `Dzień dobry (${p.name}),\n\nW imieniu grupy MicroTechCorpo / MTC Grupa zapraszamy do rozmów o współpracy (${PARTNER_TRACK_LABELS[p.track].pl}): ${p.specialty}.\n\nNotatka operacyjna: ${p.termsNote}\nProsimy o przesłanie aktualnego cennika / warunków SLA i propozycji terminu spotkania.`,
                            preparedByAgent: 'partners',
                            status: 'awaiting_approval',
                          });
                          onChangeAgent('chief');
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {tx(locale, 'Queue RFP', 'Wyślij RFP')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUB-VIEW 4: AFFILIATE & PARTNER ADS */}
      {activeAgent === 'ads' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tx(locale, 'Partner & Affiliate Campaigns', 'Aktywne kampanie reklam partnerskich')}
            </h3>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() =>
                onAddCampaign({
                  id: `aff-${Date.now().toString(36)}`,
                  entityId: currentDefaultEntity,
                  name: `Kampania Partnerska ${currentDefaultEntity.toUpperCase()}`,
                  channel: 'Instagram / LinkedIn / Partner QR',
                  commissionPct: 10,
                  utmCode: `MTC_${currentDefaultEntity.slice(0, 4).toUpperCase()}_${String(Date.now()).slice(-3)}`,
                  budgetPln: 4000,
                  estimatedRoas: 3.9,
                  status: 'draft',
                  adCopy: lastRun?.agentId === 'ads' ? lastRun.output.slice(0, 280) : 'Nowa kampania wygenerowana w Cyfrowym Mózgu AI MicroTechCorpo.',
                  createdAt: new Date().toISOString(),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Save from AI / New', 'Zapisz jako kampanię')}
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {campaigns
              .filter((c) => effectiveEntity === 'all' || c.entityId === effectiveEntity)
              .map((c) => (
                <div key={c.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {c.entityId} · {c.channel} · UTM: {c.utmCode} · {tx(locale, 'Commission', 'Prowizja')}: {c.commissionPct}% · ROAS {c.estimatedRoas}x
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{c.adCopy}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200 mr-2">
                      {formatPln(c.budgetPln, locale)}
                    </span>
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => onToggleCampaignStatus(c.id)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {c.status === 'active'
                        ? tx(locale, 'Pause', 'Wstrzymaj')
                        : tx(locale, 'Activate', 'Aktywuj')}
                    </button>
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() =>
                        onPushCampaignToSocial({
                          entityId: c.entityId,
                          platform: 'Instagram',
                          title: c.name,
                          caption: `${c.adCopy} #${c.utmCode}`,
                          scheduledAt: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
                          status: 'scheduled',
                        })
                      }
                      className="px-2.5 py-1.5 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800"
                    >
                      {tx(locale, 'Schedule Post', 'Zaplanuj post')}
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* SUB-VIEW 5: FUNCTIONAL OPS & CLIENT LEADS */}
      {activeAgent === 'ops' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Pending offers / articles approval */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                {tx(locale, 'Article & Offer Approval Queue', 'Akceptacja artykułów i ofert')}
              </h3>
              <span className="font-mono text-xs text-slate-500 tabular-nums">{pendingApprovals.length}</span>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[380px] overflow-y-auto">
              {pendingApprovals.length === 0 ? (
                <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                  {tx(locale, 'All eligible offers are approved and published.', 'Wszystkie dopuszczone oferty są już zaakceptowane.')}
                </div>
              ) : (
                pendingApprovals.slice(0, 12).map((item) => (
                  <div
                    key={`${item.product.id}-${item.channel}`}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {item.product.title}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {item.product.sku} → {item.channel.toUpperCase()} · {item.reason}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!item.eligible || isReadOnly}
                      onClick={() => onApproveOfferChannel(item.product.id, item.channel)}
                      className="px-2.5 py-1 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      {item.eligible
                        ? tx(locale, 'Approve & publish', 'Akceptuj')
                        : tx(locale, 'Blocked', 'Blokada')}
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* New client leads pipeline */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                {tx(locale, 'Client Acquisition Pipeline', 'Pozyskiwanie nowych klientów')}
              </h3>
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => setShowNewLead((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {tx(locale, 'Add lead', 'Dodaj leada')}
              </button>
            </div>

            {showNewLead && (
              <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                <input
                  value={nlCompany}
                  onChange={(e) => setNlCompany(e.target.value)}
                  placeholder={tx(locale, 'Company name', 'Nazwa klienta')}
                  className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  value={nlSegment}
                  onChange={(e) => setNlSegment(e.target.value)}
                  placeholder={tx(locale, 'Need / segment', 'Zapotrzebowanie')}
                  className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  type="number"
                  value={nlValue}
                  onChange={(e) => setNlValue(Number(e.target.value))}
                  className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!nlCompany.trim()) return;
                    onAddLead({
                      id: `lead-${Date.now().toString(36)}`,
                      entityId: currentDefaultEntity,
                      companyName: nlCompany.trim(),
                      segment: nlSegment.trim() || 'Usługi B2B MTC',
                      estimatedValuePln: Math.max(1000, nlValue),
                      source: 'Agent Funkcyjny AI',
                      status: 'new',
                      nextStep: 'Wysłać spersonalizowaną ofertę przez Agenta Głównego',
                      createdAt: new Date().toISOString(),
                    });
                    setNlCompany('');
                    setNlSegment('');
                    setShowNewLead(false);
                  }}
                  className="px-2.5 py-1.5 rounded bg-blue-700 text-white font-medium"
                >
                  {tx(locale, 'Add', 'Dodaj')}
                </button>
              </div>
            )}

            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[380px] overflow-y-auto">
              {leads
                .filter((l) => effectiveEntity === 'all' || l.entityId === effectiveEntity)
                .map((l) => (
                  <div key={l.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {l.companyName}{' '}
                        <span className="font-mono font-normal text-slate-400">· {l.entityId}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {l.segment} — {l.nextStep}
                      </div>
                      <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatPln(l.estimatedValuePln, locale)} · {l.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isReadOnly || l.status === 'won'}
                      onClick={() => onAdvanceLeadStatus(l.id)}
                      className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      {l.status === 'won'
                        ? tx(locale, 'Won', 'Pozyskany')
                        : tx(locale, 'Advance', 'Dalej')}
                    </button>
                  </div>
                ))}
            </div>
          </section>

          {/* Custom Acquisition Agents Registry */}
          <section className="lg:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Acquisition Agents (MTC OS)', 'Agenci pozyskiwania klientów i partnerów')}
              </h3>
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => setShowNewAgent((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-45"
              >
                <Plus className="w-3.5 h-3.5" />
                {tx(locale, 'Create agent', 'Nowy agent')}
              </button>
            </div>

            {showNewAgent && (
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
                <input
                  value={naName}
                  onChange={(e) => setNaName(e.target.value)}
                  placeholder="Nazwa agenta"
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <select
                  value={naRole}
                  onChange={(e) => setNaRole(e.target.value as CustomAcquisitionAgent['role'])}
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="clients">Pozyskiwanie klientów</option>
                  <option value="partners">Pozyskiwanie partnerów</option>
                  <option value="grants">Wnioski / dotacje</option>
                  <option value="zoo_outreach">ZOO / czipowanie</option>
                  <option value="telemarketing">Telemarketing (z akceptacją)</option>
                </select>
                <select
                  value={naEntity}
                  onChange={(e) => setNaEntity(e.target.value as EntityScope)}
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="all">Cała MTC Grupa</option>
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
                <input
                  value={naTarget}
                  onChange={(e) => setNaTarget(e.target.value)}
                  placeholder="Cel / grupa docelowa"
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!naName.trim()) return;
                    onAddAcquisitionAgent({
                      name: naName.trim(),
                      role: naRole,
                      entityId: naEntity,
                      status: 'paused',
                      requiresApproval: true,
                      targetSummary: naTarget.trim() || 'Pozyskiwanie B2B MTC Grupa',
                    });
                    setNaName('');
                    setNaTarget('');
                    setShowNewAgent(false);
                  }}
                  className="px-3 py-1.5 rounded bg-blue-700 text-white font-medium"
                >
                  {tx(locale, 'Save', 'Utwórz')}
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Agent</th>
                    <th className="py-2.5 px-4 font-medium">{tx(locale, 'Entity', 'Podmiot')}</th>
                    <th className="py-2.5 px-4 font-medium">{tx(locale, 'Target', 'Zakres')}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Results', 'Wyniki (L / P / W)')}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Gate & State', 'Akceptacja / Stan')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {acquisitionAgents
                    .filter((a) => effectiveEntity === 'all' || a.entityId === 'all' || a.entityId === effectiveEntity)
                    .map((ag) => (
                      <tr key={ag.id}>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                          {ag.name}
                          <div className="text-[11px] font-mono text-slate-400">{ag.role}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {ag.entityId === 'all'
                            ? 'MTC Grupa'
                            : entities.find((e) => e.id === ag.entityId)?.name ?? ag.entityId}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                          {ag.targetSummary}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {ag.leadsFound} / {ag.partnersContacted} / {ag.applicationsSent}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className="text-[11px] text-amber-700 dark:text-amber-400 mr-2.5">
                            {ag.requiresApproval ? 'Manual gate' : 'Auto'}
                          </span>
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => onToggleAcquisitionAgent(ag.id)}
                            className={`px-2 py-1 rounded text-[11px] font-medium border ${
                              ag.status === 'active'
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {ag.status === 'active' ? 'ON' : 'PAUSED'}
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TELEMARKETING STRICT APPROVAL QUEUE */}
      {activeAgent === 'telemarketing' && (
        <section className="space-y-4">
          <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                {tx(
                  locale,
                  'Approval lock active: telemarketing agents NEVER place calls, SMS, or emails without explicit administrator approval and verified consent.',
                  'Blokada aktywna: agenci telemarketingowi NIE wykonują żadnych połączeń, SMS ani e-maili bez ręcznej akceptacji i potwierdzonej zgody RODO.',
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {lastRun && lastRun.agentId === 'telemarketing' && (
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => {
                    setTmScript(lastRun.output.slice(0, 1200));
                    setTmObjective(lastRun.prompt.slice(0, 120));
                    setShowNewTm(true);
                  }}
                  className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-medium"
                >
                  {tx(locale, 'Use AI draft', 'Przenieś szkic AI do kolejki')}
                </button>
              )}
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => setShowNewTm((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-700 text-white font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                {tx(locale, 'Add draft task', 'Nowe zadanie (szkic)')}
              </button>
            </div>
          </div>

          {showNewTm && (
            <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  value={tmCompany}
                  onChange={(e) => setTmCompany(e.target.value)}
                  placeholder="Firma / Instytucja"
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <input
                  value={tmContact}
                  onChange={(e) => setTmContact(e.target.value)}
                  placeholder="Osoba kontaktowa"
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <input
                  value={tmPhone}
                  onChange={(e) => setTmPhone(e.target.value)}
                  placeholder="+48 ... lub e-mail"
                  className="px-2.5 py-2 font-mono rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <select
                  value={tmChannel}
                  onChange={(e) => setTmChannel(e.target.value as TelemarketingTask['channel'])}
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="phone">Telefon</option>
                  <option value="sms">SMS</option>
                  <option value="email">E-mail</option>
                </select>
              </div>
              <input
                value={tmObjective}
                onChange={(e) => setTmObjective(e.target.value)}
                placeholder="Cel kontaktu"
                className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <textarea
                rows={3}
                value={tmScript}
                onChange={(e) => setTmScript(e.target.value)}
                placeholder="Treść skryptu / wiadomości (zostanie zapisana jako Oczekuje na akceptację)"
                className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewTm(false)}
                  className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!tmCompany.trim() || !tmPhone.trim()) return;
                    onAddTelemarketingTask({
                      entityId: currentDefaultEntity,
                      companyName: tmCompany.trim(),
                      contactName: tmContact.trim() || 'Dział Handlowy',
                      phoneOrHandle: tmPhone.trim(),
                      channel: tmChannel,
                      objective: tmObjective.trim() || 'Kontakt ofertowy',
                      script: tmScript.trim() || 'Szkic skryptu rozmowy.',
                      consentVerified: false,
                    });
                    setTmCompany('');
                    setTmContact('');
                    setTmPhone('');
                    setTmObjective('');
                    setTmScript('');
                    setShowNewTm(false);
                  }}
                  className="px-3.5 py-1.5 rounded bg-blue-700 text-white font-medium"
                >
                  Dodaj do kolejki akceptacji
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {telemarketingQueue
              .filter((t) => effectiveEntity === 'all' || t.entityId === effectiveEntity)
              .map((task) => {
                const statusColor =
                  task.status === 'executed'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : task.status === 'approved_ready'
                      ? 'text-blue-700 dark:text-blue-400'
                      : task.status === 'rejected'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400';
                const statusLabel =
                  task.status === 'executed'
                    ? tx(locale, 'Executed', 'Wykonano')
                    : task.status === 'approved_ready'
                      ? tx(locale, 'Approved — ready', 'Zaakceptowano — gotowe')
                      : task.status === 'rejected'
                        ? tx(locale, 'Rejected', 'Odrzucono')
                        : tx(locale, 'Awaiting approval', 'Zablokowane · czeka na akceptację');
                return (
                  <div
                    key={task.id}
                    className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {task.companyName} · {task.contactName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          {task.channel.toUpperCase()} · {task.phoneOrHandle} · {task.entityId}
                        </div>
                      </div>
                      <span className={`font-medium ${statusColor}`}>{statusLabel}</span>
                    </div>

                    <div className="text-slate-700 dark:text-slate-300 font-medium">
                      {task.objective}
                    </div>
                    <p className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                      {task.script}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          disabled={isReadOnly || task.status === 'executed' || task.status === 'rejected'}
                          checked={task.consentVerified}
                          onChange={() => onToggleTelemarketingConsent(task.id)}
                        />
                        <span>
                          {tx(locale, 'Consent verified (GDPR / RODO)', 'Zgoda RODO / UŚUDE zweryfikowana')}
                        </span>
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        {task.status === 'awaiting_approval' && (
                          <>
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => onRejectTelemarketingTask(task.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-45"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              {tx(locale, 'Reject', 'Odrzuć')}
                            </button>
                            <button
                              type="button"
                              disabled={isReadOnly || !task.consentVerified}
                              onClick={() => onApproveTelemarketingTask(task.id)}
                              title={
                                !task.consentVerified
                                  ? 'Wymagana weryfikacja zgody RODO przed akceptacją'
                                  : undefined
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-45"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {tx(locale, 'Approve task', 'Akceptuj czynność')}
                            </button>
                          </>
                        )}
                        {task.status === 'approved_ready' && (
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => onExecuteTelemarketingTask(task.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-700 text-white font-medium hover:bg-emerald-800 disabled:opacity-45"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                            {tx(locale, 'Execute approved action', 'Wykonaj zaakceptowaną akcję')}
                          </button>
                        )}
                        {task.approvedBy && (
                          <span className="text-[11px] font-mono text-slate-400">
                            OK: {task.approvedBy}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* ZOO, HERPETOLOGY & REPTILE MICROCHIPPING SCOUT */}
      {activeAgent === 'zoo' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              {tx(
                locale,
                'Zoos, Herpetology Institutes & Microchipping Centers',
                'Baza ZOO, instytucji gadów i klinik czipowania ISO',
              )}
            </h3>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setShowNewZoo((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Add institution', 'Dodaj instytucję / klinikę')}
            </button>
          </div>

          {showNewZoo && (
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input
                value={nzName}
                onChange={(e) => setNzName(e.target.value)}
                placeholder="Nazwa ZOO / instytutu / kliniki"
                className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <input
                value={nzCity}
                onChange={(e) => setNzCity(e.target.value)}
                placeholder="Miasto"
                className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <input
                value={nzCountry}
                onChange={(e) => setNzCountry(e.target.value)}
                placeholder="Kraj"
                className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <select
                value={nzType}
                onChange={(e) => setNzType(e.target.value as ZooInstitution['type'])}
                className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="zoo">Ogród zoologiczny (ZOO)</option>
                <option value="microchip_clinic">Klinika czipowania ISO gadów</option>
                <option value="research_institute">Instytut herpetologiczny</option>
                <option value="sanctuary">Azyl / sanktuarium gadów</option>
              </select>
              <input
                type="email"
                value={nzEmail}
                onChange={(e) => setNzEmail(e.target.value)}
                placeholder="kontakt@instytucja.pl"
                className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <div className="flex gap-2">
                <input
                  value={nzChipStd}
                  onChange={(e) => setNzChipStd(e.target.value)}
                  placeholder="ISO 11784/11785"
                  className="flex-1 px-2.5 py-2 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  type="number"
                  min={10}
                  max={90}
                  value={nzShare}
                  onChange={(e) => setNzShare(Number(e.target.value))}
                  className="w-16 px-2 py-2 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  title="% udziału ZOO"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!nzName.trim()) return;
                    onAddZooInstitution({
                      name: nzName.trim(),
                      city: nzCity.trim() || 'Warszawa',
                      country: nzCountry.trim() || 'Polska',
                      type: nzType,
                      contactEmail: nzEmail.trim() || 'kontakt@zoo.example',
                      revenueSharePct: nzShare,
                      agreementStatus: 'draft',
                      monitoredReptiles: 0,
                      apiFeedUrl: `https://feeds.dillocrocodillo.internal/inst/${nzName
                        .trim()
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')}`,
                      microchipStandard: nzChipStd.trim() || 'ISO 11784/11785 FDX-B',
                      services:
                        nzType === 'microchip_clinic'
                          ? ['chipping', 'cites']
                          : ['monitoring', 'chipping', 'sanctuary'],
                    });
                    setNzName('');
                    setNzCity('');
                    setNzEmail('');
                    setShowNewZoo(false);
                  }}
                  className="px-3 py-2 rounded bg-blue-700 text-white font-medium whitespace-nowrap"
                >
                  Zapisz
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Institution', 'Instytucja')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Type & Standard', 'Typ i czipowanie')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Status', 'Status')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Share %', 'Udział')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Action', 'Akcja')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {zoos.map((z) => (
                  <tr key={z.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{z.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {z.city}, {z.country} · {z.contactEmail}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <div>{z.type}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {z.microchipStandard ?? 'ISO 11784/11785 FDX-B'}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {z.agreementStatus}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {z.revenueSharePct}%
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          onQueueOutbox({
                            type: 'zoo_digitization',
                            entityId: 'dillocrocodillo',
                            recipientName: z.name,
                            recipientEmail: z.contactEmail,
                            subject: `Wniosek DilloCrocodillo: cyfryzacja, czipowanie ISO i karty adopcyjne gadów — ${z.name}`,
                            body: `Szanowni Państwo (${z.name}, ${z.city}),\n\nProponujemy objęcie gadów w Państwa ośrodku programem cyfrowych kart kolekcjonerskich DilloCrocodillo połączonym z rejestrem czipów ${z.microchipStandard ?? 'ISO 11784/11785 FDX-B'} oraz automatyczną aktualizacją badań.\n\nProponowany udział przychodu dla instytucji: ${z.revenueSharePct}%.\n(Dokument przygotowany przez Agenta ZOO — wymaga akceptacji przed wysyłką).`,
                            preparedByAgent: 'zoo',
                            status: 'awaiting_approval',
                          });
                          onChangeAgent('chief');
                        }}
                        className="text-blue-700 dark:text-blue-400 font-medium hover:underline disabled:opacity-45"
                      >
                        {tx(locale, 'Queue request (for approval)', 'Przygotuj wniosek → Agent Główny')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SPECIALIZED ENTITY & ECOSYSTEM APP AI MANAGER FLEET */}
      {activeAgent === 'entity_manager' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Dedicated Entity & App AI Managers', 'Flota Agentów Podmiotów i Aplikacji MTC OS')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {managedAgents.filter((a) => a.status === 'active').length}/{managedAgents.length}{' '}
                {tx(locale, 'active · supervised centrally · human approval required', 'aktywnych · nadzór centralny MTC OS · akceptacja operatora')}
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md text-xs">
              {(
                [
                  ['all', tx(locale, 'All (12)', 'Wszystkie (12)')],
                  ['entity', tx(locale, 'Entities (5)', 'Podmioty (5)')],
                  ['app', tx(locale, 'Apps (7)', 'Aplikacje (7)')],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFleetFilter(id)}
                  className={`px-2.5 py-1 rounded text-xs font-medium ${
                    fleetFilter === id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:gap-px bg-slate-200 dark:bg-slate-800">
            {managedAgents
              .filter((m) => (fleetFilter === 'all' ? true : m.scopeType === fleetFilter))
              .filter((m) => effectiveEntity === 'all' || m.entityId === effectiveEntity || m.entityId === 'all')
              .map((mgr) => {
                const isAuditing = auditingAgentId === mgr.id;
                return (
                  <div
                    key={mgr.id}
                    className="p-4 bg-white dark:bg-slate-900 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-mono text-slate-400 uppercase">
                            {mgr.scopeType === 'entity'
                              ? tx(locale, 'Entity Manager', 'Agent Podmiotu')
                              : tx(locale, 'App Manager', 'Agent Aplikacji')}
                          </div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            {mgr.name}
                          </h3>
                        </div>
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => onToggleManagedAgent(mgr.id)}
                          className={`px-2 py-0.5 text-[11px] font-medium rounded border ${
                            mgr.status === 'active'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {mgr.status === 'active' ? 'ON' : 'PAUSED'}
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {locale === 'pl' ? mgr.specialtyPl : mgr.specialtyEn}
                      </p>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-mono">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{mgr.scheduleCronLabel}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {tx(locale, 'Integrations:', 'Integracje:')}
                        </span>{' '}
                        {mgr.integrations.join(' · ')}
                      </div>
                      <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 list-disc list-inside">
                        {mgr.activeTasks.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                        {mgr.lastSummaryPl}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                      <span className="font-mono tabular-nums text-slate-500">
                        {mgr.tasksCompleted7d} {tx(locale, 'tasks/7d', 'zadań/7d')} ·{' '}
                        <span className={mgr.anomaliesFlagged > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
                          {mgr.anomaliesFlagged} {tx(locale, 'flags', 'uwag')}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={busy || mgr.status !== 'active'}
                        onClick={async () => {
                          setAuditingAgentId(mgr.id);
                          const res = await runAgent(
                            `Wykonaj szybki audyt operacyjny dla "${mgr.name}". Zakres: ${mgr.specialtyPl}. Integracje: ${mgr.integrations.join(', ')}. Bieżące zadania: ${mgr.activeTasks.join('; ')}. Podaj 3 konkretne rekomendacje do akceptacji operatora.`,
                            'entity_manager',
                            false,
                            `audit_${mgr.id}`,
                          );
                          if (res?.output) {
                            const firstLine = res.output
                              .split('\n')
                              .map((l) => l.replace(/^#+\s*|^\*\s*|^-\s*/g, '').trim())
                              .find((l) => l.length > 18);
                            if (firstLine) {
                              onRecordManagedAgentAudit(mgr.id, firstLine.slice(0, 140));
                            }
                          }
                          setAuditingAgentId(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                      >
                        {isAuditing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                        {tx(locale, 'Run AI audit', 'Uruchom audyt AI')}
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      )}
    </div>
  );
}
