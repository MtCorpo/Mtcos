import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Landmark,
  Loader2,
  Network,
  Plus,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { invokeMtcAiAgent } from '../lib/aiClient';
import {
  buildDaily1830ValuationSnapshot,
  computeCapitalOverview,
  stageLabelPl,
} from '../lib/capitalValuationEngine';
import { uploadTextFileToDrive } from '../lib/googleDriveClient';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  CapitalRiskItem,
  ContractDeploymentStage,
  CryptoAssetModem,
  DailyValuationSnapshot,
  EntityDefinition,
  EntityScope,
  GlobalNetworkState,
  GoogleDriveLinkConfig,
  GroundingSource,
  InvoiceRecord,
  LedgerEntry,
  LegalOperatingStage,
  Locale,
  ManagedEntityAgent,
  ModuleId,
  NdgTrackerConfig,
  RealContractRecord,
  RegisteredApp,
  TelemarketingTask,
  TokenDropCampaign,
  TransformationEvent,
  TransformationPhase,
  ValuationAssumptions,
} from '../types/mtc';

export type CapitalControlTab =
  | 'overview_1830'
  | 'valuation'
  | 'ndg_transform'
  | 'history_1830';

interface CapitalControllerViewProps {
  locale: Locale;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  ledgerEntries: LedgerEntry[];
  invoices: InvoiceRecord[];
  globalNetwork: GlobalNetworkState;
  managedAgents: ManagedEntityAgent[];
  telemarketingQueue: TelemarketingTask[];
  cryptoModems: CryptoAssetModem[];
  dropCampaigns: TokenDropCampaign[];
  contracts: RealContractRecord[];
  assumptions: ValuationAssumptions;
  ndgConfig: NdgTrackerConfig;
  transformationEvents: TransformationEvent[];
  risks: CapitalRiskItem[];
  valuationSnapshots: DailyValuationSnapshot[];
  driveConfig: GoogleDriveLinkConfig;
  driveAccessToken: string | null;
  onAddContract: (contract: Omit<RealContractRecord, 'id' | 'code' | 'updatedAt'>) => void;
  onUpdateContract: (id: string, patch: Partial<RealContractRecord>) => void;
  onDeleteContract: (id: string) => void;
  onUpdateAssumptions: (patch: Partial<ValuationAssumptions>) => void;
  onUpdateNdgConfig: (patch: Partial<NdgTrackerConfig>) => void;
  onToggleNdgTrigger: (triggerId: string) => void;
  onAddTransformationEvent: (ev: Omit<TransformationEvent, 'id'>) => void;
  onUpdateTransformationEvent: (id: string, patch: Partial<TransformationEvent>) => void;
  onAddRisk: (risk: Omit<CapitalRiskItem, 'id' | 'updatedAt'>) => void;
  onUpdateRisk: (id: string, patch: Partial<CapitalRiskItem>) => void;
  onSaveValuationSnapshot: (snapshot: DailyValuationSnapshot) => void;
  onMarkValuationExported: (
    snapshotId: string,
    fileId: string,
    fileName: string,
    fileUrl?: string,
  ) => void;
  onNavigateModule: (moduleId: ModuleId, subTab?: string) => void;
  initialTab?: CapitalControlTab;
}

const CONTRACT_STAGE_META: Record<
  ContractDeploymentStage,
  { pl: string; en: string; cls: string }
> = {
  demo_deployment: {
    pl: 'Wdrożenie demo / MVP',
    en: 'Demo / MVP deployment',
    cls: 'text-slate-600 dark:text-slate-400',
  },
  loi_pipeline: {
    pl: 'Pipeline LOI (szkic)',
    en: 'LOI Pipeline (draft)',
    cls: 'text-amber-700 dark:text-amber-400 font-medium',
  },
  signed_contract: {
    pl: 'Podpisany kontrakt',
    en: 'Signed real contract',
    cls: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  },
  grant_awarded: {
    pl: 'Grant przyznany',
    en: 'Grant awarded',
    cls: 'text-blue-700 dark:text-blue-400 font-semibold',
  },
};

const RISK_DOMAIN_PL: Record<CapitalRiskItem['domain'], string> = {
  market: 'Rynek / popyt',
  liquidity: 'Płynność / koszty',
  regulatory_ndg: 'Próg NDG / prawo',
  crypto_volatility: 'Krypto / MiCA',
  inter_agent_flow: 'Przepływ agentów',
  contract_concentration: 'Koncentracja umów',
};

const PHASE_LABELS: Record<TransformationPhase, { pl: string; en: string }> = {
  ndg_monitoring: {
    pl: 'Etap 1 · Działalność nierejestrowana (NDG)',
    en: 'Stage 1 · Unregistered Activity (NDG)',
  },
  ceidg_jdg: {
    pl: 'Etap 2 · Rejestracja JDG w CEIDG',
    en: 'Stage 2 · Sole Proprietorship (CEIDG)',
  },
  sp_zoo_single: {
    pl: 'Etap 3 · Przekształcenie / 1-osobowa Sp. z o.o. (KRS)',
    en: 'Stage 3 · Single-member Sp. z o.o. (KRS)',
  },
};

const AI_PRESETS = [
  {
    id: 'eod1830',
    pl: 'Pełny audyt 18:30 i wycena platformy',
    en: 'Full 18:30 audit & valuation',
    search: false,
    prompt:
      'Przeprowadź pełną analizę końca dnia (18:30): (1) oceń bilans P&L i płynność podmiotów, (2) wskaż wąskie gardła w przepływie między agentami AI, (3) skomentuj wycenę systemu z wyraźnym podziałem na wdrożenia demonstracyjne vs rzeczywiste podpisane kontrakty, (4) wskaż 3 najważniejsze kroki podnoszące wartość platformy w najbliższych 30 dniach.',
  },
  {
    id: 'ndg_spzoo',
    pl: 'Moment przejścia NDG → JDG / 1-os. Sp. z o.o.',
    en: 'NDG → JDG / Sp. z o.o. threshold timing',
    search: false,
    prompt:
      'Przeanalizuj obecny status działalności nierejestrowanej (NDG), wykorzystanie progu przychodu należnego oraz przesłanki jakościowe. Porównaj kiedy opłaca się najpierw wejść w JDG (CEIDG), a kiedy bezpośrednio założyć jednoosobową Sp. z o.o. (S24/KRS), z uwzględnieniem ZUS jedynego wspólnika, pełnej księgowości i ochrony IP/majątku.',
  },
  {
    id: 'capital_invest',
    pl: 'Rozwiązania kapitałowe i fundusze 2026/2027',
    en: 'Capital & funding solutions',
    search: true,
    prompt:
      'Wyszukaj aktualne rozwiązania kapitałowe, dotacje, fundusze pre-seed/impact oraz instrumenty wsparcia dla jednoosobowo rozwijanej platformy cyfrowej (AI, eco-tech, sport-tech, e-mobilność) w Polsce i UE. Wskaż, które wymagają już zarejestrowanej JDG lub Sp. z o.o.',
  },
  {
    id: 'market_risk',
    pl: 'Analiza ryzyka rynku i plan mitygacji',
    en: 'Market risk & mitigation plan',
    search: false,
    prompt:
      'Zrób krytyczny audyt ryzyk rynkowych, płynnościowych, podatkowych i regulacyjnych (w tym pre-launch $MTCtoken / MiCA) dla obecnego etapu platformy MTC OS. Zaproponuj konkretne limity ryzyka i bufory finansowe.',
  },
];

function computeCountdownTo1830(targetHHMM: string): {
  label: string;
  passedToday: boolean;
  todayKey: string;
} {
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  const [hRaw, mRaw] = (targetHHMM || '18:30').split(':');
  const h = Number.isFinite(Number(hRaw)) ? Number(hRaw) : 18;
  const m = Number.isFinite(Number(mRaw)) ? Number(mRaw) : 30;
  const slot = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  const diffMs = slot.getTime() - now.getTime();
  if (diffMs <= 0) {
    const tomorrow = new Date(slot.getTime() + 24 * 60 * 60 * 1000);
    const rem = tomorrow.getTime() - now.getTime();
    const hh = Math.floor(rem / 3_600_000);
    const mm = Math.floor((rem % 3_600_000) / 60_000);
    return {
      label: `${hh}h ${String(mm).padStart(2, '0')}m (jutro ${targetHHMM})`,
      passedToday: true,
      todayKey,
    };
  }
  const hh = Math.floor(diffMs / 3_600_000);
  const mm = Math.floor((diffMs % 3_600_000) / 60_000);
  const ss = Math.floor((diffMs % 60_000) / 1000);
  return {
    label: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`,
    passedToday: false,
    todayKey,
  };
}

function downloadFile(filename: string, content: string, mime = 'text/markdown;charset=utf-8') {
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

export function CapitalControllerView({
  locale,
  session,
  entities,
  apps,
  ledgerEntries,
  invoices,
  globalNetwork,
  managedAgents,
  telemarketingQueue,
  cryptoModems,
  dropCampaigns,
  contracts,
  assumptions,
  ndgConfig,
  transformationEvents,
  risks,
  valuationSnapshots,
  driveConfig,
  driveAccessToken,
  onAddContract,
  onUpdateContract,
  onDeleteContract,
  onUpdateAssumptions,
  onUpdateNdgConfig,
  onToggleNdgTrigger,
  onAddTransformationEvent,
  onUpdateTransformationEvent,
  onAddRisk,
  onUpdateRisk,
  onSaveValuationSnapshot,
  onMarkValuationExported,
  onNavigateModule,
  initialTab = 'overview_1830',
}: CapitalControllerViewProps) {
  const [tab, setTab] = useState<CapitalControlTab>(initialTab);
  const [countdown, setCountdown] = useState(() =>
    computeCountdownTo1830(assumptions.dailyValuationTime),
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  // AI console state
  const [aiPrompt, setAiPrompt] = useState(AI_PRESETS[0].prompt);
  const [aiUseSearch, setAiUseSearch] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [aiModel, setAiModel] = useState<string | undefined>(undefined);
  const [aiSources, setAiSources] = useState<GroundingSource[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [running1830, setRunning1830] = useState(false);

  // Add Contract modal
  const [showAddContract, setShowAddContract] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cCounterparty, setCCounterparty] = useState('');
  const [cEntity, setCEntity] = useState<EntityScope>('all');
  const [cStage, setCStage] = useState<ContractDeploymentStage>('signed_contract');
  const [cValue, setCValue] = useState(1200);
  const [cMrr, setCMrr] = useState(0);
  const [cInvoiced, setCInvoiced] = useState(1200);
  const [cProb, setCProb] = useState(100);
  const [cReqCompany, setCReqCompany] = useState(false);
  const [cCountNdg, setCCountNdg] = useState(true);
  const [cNotes, setCNotes] = useState('');

  // Add Risk modal
  const [showAddRisk, setShowAddRisk] = useState(false);
  const [rDomain, setRDomain] = useState<CapitalRiskItem['domain']>('market');
  const [rTitle, setRTitle] = useState('');
  const [rSeverity, setRSeverity] = useState<CapitalRiskItem['severity']>('medium');
  const [rProb, setRProb] = useState(40);
  const [rMitigation, setRMitigation] = useState('');

  // Add Transformation Event modal
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [ePhase, setEPhase] = useState<TransformationPhase>('sp_zoo_single');
  const [eTitle, setETitle] = useState('');
  const [eDesc, setEDesc] = useState('');
  const [eBasis, setEBasis] = useState('KSH / Prawo przedsiębiorców');
  const [eTrigger, setETrigger] = useState('');

  // Snapshot preview & Drive upload confirmation modal
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(
    valuationSnapshots[0]?.id ?? null,
  );
  const [pendingDriveUpload, setPendingDriveUpload] = useState<DailyValuationSnapshot | null>(null);
  const [uploadingDrive, setUploadingDrive] = useState(false);

  const canWrite =
    hasModulePermission(session, 'capital-control', 'write') ||
    hasModulePermission(session, 'accounting', 'write');

  const computeInput = useMemo(
    () => ({
      entities,
      apps,
      ledgerEntries,
      invoices,
      globalNetwork,
      managedAgents,
      telemarketingQueue,
      cryptoModems,
      dropCampaigns,
      contracts,
      assumptions,
      ndgConfig,
      transformationEvents,
      risks,
      activeModulesCount: 19,
    }),
    [
      entities,
      apps,
      ledgerEntries,
      invoices,
      globalNetwork,
      managedAgents,
      telemarketingQueue,
      cryptoModems,
      dropCampaigns,
      contracts,
      assumptions,
      ndgConfig,
      transformationEvents,
      risks,
    ],
  );

  const metrics = useMemo(() => computeCapitalOverview(computeInput), [computeInput]);
  const latestSnapshot = valuationSnapshots[0] ?? null;

  useEffect(() => {
    const tick = () => setCountdown(computeCountdownTo1830(assumptions.dailyValuationTime));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [assumptions.dailyValuationTime]);

  // Optional automatic daily 18:30 snapshot when the app is open at or after 18:30 local time
  useEffect(() => {
    if (!assumptions.autoRunAt1830 || !canWrite) return;
    if (!countdown.passedToday) return;
    const alreadyToday = valuationSnapshots.some((s) => s.dateKey === countdown.todayKey);
    if (alreadyToday) return;
    const snap = buildDaily1830ValuationSnapshot({
      ...computeInput,
      generatedBy: `${session.label} (auto ${assumptions.dailyValuationTime})`,
      triggerType: 'scheduled_1830',
      previousSnapshot: latestSnapshot,
      dateOverride: countdown.todayKey,
    });
    onSaveValuationSnapshot(snap);
    setSelectedSnapshotId(snap.id);
    setFeedback(
      tx(
        locale,
        `Automated ${assumptions.dailyValuationTime} valuation report saved for ${countdown.todayKey}.`,
        `Zapisano automatyczny raport wyceny ${assumptions.dailyValuationTime} za dzień ${countdown.todayKey}.`,
      ),
    );
  }, [
    assumptions.autoRunAt1830,
    assumptions.dailyValuationTime,
    canWrite,
    computeInput,
    countdown.passedToday,
    countdown.todayKey,
    latestSnapshot,
    locale,
    onSaveValuationSnapshot,
    session.label,
    valuationSnapshots,
  ]);

  const buildAiContextSummary = () =>
    [
      `Forma prawna: ${stageLabelPl(ndgConfig.currentStage)} (okres ${ndgConfig.periodLabel})`,
      `NDG przychód należny: ${metrics.ndgRevenuePln} / ${metrics.ndgLimitPln} PLN (${metrics.ndgUtilizationPct}%), przesłanki jakościowe: ${metrics.ndgQualitativeTriggeredCount}, wymagana rejestracja: ${metrics.registrationRequiredNow ? 'TAK' : 'NIE'}`,
      `Bilans P&L (5 podmiotów): przychody ${metrics.pnlRevenueNetPln} PLN, koszty ${metrics.pnlCostsNetPln} PLN, wynik netto ${metrics.pnlNetResultPln} PLN (marża ${metrics.pnlMarginPct}%)`,
      `Przepływ między agentami: ${metrics.interAgentFlowScore}/100, aktywni ${metrics.activeAgentsCount}/${metrics.totalAgentsCount}, otwarte zadania ${metrics.openTasksCount}, do autoryzacji ${metrics.awaitingAuthTasksCount}, kolejka Mecenasa AI: ${metrics.pendingMecenasCount}`,
      `Wdrożenia demo: ${metrics.demoDeploymentsCount}, LOI pipeline: ${metrics.loiPipelineCount} (ważony ${metrics.weightedPipelinePln} PLN), podpisane kontrakty: ${metrics.signedContractsCount} (wartość ${metrics.signedContractsTotalPln} PLN, ARR ${metrics.signedArrPln} PLN)`,
      `Wycena platformy (szacunek zarządczy): Demo/IP ${metrics.valuationReplacementDemoPln} PLN | Konserwatywna ${metrics.valuationConservativePln} PLN | Bazowa ${metrics.valuationBasePln} PLN | Optymistyczna ${metrics.valuationOptimisticPln} PLN`,
      `Prognozy wzrostu bazy: +30d ${metrics.projection30dPln} PLN, +90d ${metrics.projection90dPln} PLN, +12m ${metrics.projection12mPln} PLN`,
      `Otwarte ryzyka wysokie/krytyczne: ${metrics.openHighRisksCount}; postęp przekształcenia NDG→Sp. z o.o.: ${metrics.transformationCompletedCount}/${metrics.transformationTotalCount}`,
      `Modemy krypto: ${cryptoModems.length} ($MTCtoken + 7 memecoinów, status pre-launch/slot).`,
    ].join('\n');

  const handleAskCapitalAi = async (customPrompt?: string, customSearch?: boolean) => {
    const promptToSend = (customPrompt ?? aiPrompt).trim();
    if (!promptToSend) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await invokeMtcAiAgent({
        agentId: 'mtc_capital_controller_ai',
        prompt: promptToSend,
        entityContext: buildAiContextSummary(),
        locale,
        useSearchGrounding: customSearch ?? aiUseSearch,
        taskMode: 'capital_supervision',
      });
      setAiOutput(res.text);
      setAiModel(res.model);
      setAiSources(res.sources ?? []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiBusy(false);
    }
  };

  const handleRun1830Now = async (withAiSummary: boolean) => {
    if (!canWrite) return;
    setRunning1830(true);
    setFeedback(null);
    let aiCommentary: string | undefined = aiOutput ?? undefined;
    let usedModel: string | undefined = aiModel;
    if (withAiSummary) {
      try {
        const res = await invokeMtcAiAgent({
          agentId: 'mtc_capital_controller_ai',
          prompt:
            'Przygotuj zwięzły komentarz zarządczy (max 12 punktów) do dziennego raportu 18:30: bilans P&L, przepływ między agentami, wycena Demo vs Realne Kontrakty, prognoza wzrostu wartości oraz status progu NDG / przygotowania do 1-os. Sp. z o.o.',
          entityContext: buildAiContextSummary(),
          locale,
          useSearchGrounding: false,
          taskMode: 'daily_1830_valuation',
        });
        aiCommentary = res.text;
        usedModel = res.model;
        setAiOutput(res.text);
        setAiModel(res.model);
      } catch (err) {
        setFeedback(
          tx(
            locale,
            `AI model unavailable (${err instanceof Error ? err.message : 'offline'}) — deterministic 18:30 snapshot saved.`,
            `Model AI chwilowo niedostępny — zapisano pełny deterministyczny raport 18:30 z sumą kontrolną.`,
          ),
        );
      }
    }
    const snap = buildDaily1830ValuationSnapshot({
      ...computeInput,
      generatedBy: session.label,
      triggerType: 'manual',
      previousSnapshot: latestSnapshot,
      aiCommentary,
      aiModel: usedModel,
      dateOverride: countdown.todayKey,
    });
    onSaveValuationSnapshot(snap);
    setSelectedSnapshotId(snap.id);
    setTab('history_1830');
    setRunning1830(false);
    if (!withAiSummary || aiCommentary) {
      setFeedback(
        tx(
          locale,
          `18:30 Capital & Valuation report generated (${snap.checksum.slice(0, 10)}).`,
          `Wygenerowano raport 18:30 z wyceną i kontrolą NDG (checksum ${snap.checksum.slice(0, 10)}).`,
        ),
      );
    }
  };

  const confirmUploadSnapshotToDrive = async () => {
    if (!pendingDriveUpload || !driveAccessToken) return;
    setUploadingDrive(true);
    try {
      const fileName = `MTC-OS_Raport_Kapitalowy_1830_${pendingDriveUpload.dateKey}.md`;
      const uploaded = await uploadTextFileToDrive({
        name: fileName,
        content: pendingDriveUpload.markdownReport,
        mimeType: 'text/markdown; charset=UTF-8',
        folderId: driveConfig.connectedFolderId ?? null,
        accessToken: driveAccessToken,
      });
      onMarkValuationExported(
        pendingDriveUpload.id,
        uploaded.id,
        uploaded.name,
        uploaded.webViewLink,
      );
      setFeedback(
        tx(
          locale,
          `Uploaded ${uploaded.name} to Google Drive.`,
          `Wysłano raport ${uploaded.name} na Dysk Google.`,
        ),
      );
      setPendingDriveUpload(null);
    } catch (err) {
      setFeedback(
        `${tx(locale, 'Drive upload error:', 'Błąd wysyłki na Dysk Google:')} ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      setUploadingDrive(false);
    }
  };

  const activeSnapshot =
    valuationSnapshots.find((s) => s.id === selectedSnapshotId) ?? valuationSnapshots[0] ?? null;

  const ndgBarColor =
    metrics.registrationRequiredNow || metrics.ndgUtilizationPct >= 100
      ? 'bg-red-600'
      : metrics.ndgUtilizationPct >= 75
        ? 'bg-amber-500'
        : 'bg-emerald-600';

  const subTabs: { id: CapitalControlTab; pl: string; en: string; icon: typeof Activity; count?: number }[] = [
    { id: 'overview_1830', pl: 'Nadzór P&L, Agenci i Ryzyko', en: 'P&L, Flow & Risk', icon: Activity },
    { id: 'valuation', pl: 'Wycena i Kontrakty (Demo vs Real)', en: 'Valuation & Contracts', icon: TrendingUp, count: contracts.length },
    { id: 'ndg_transform', pl: 'NDG → JDG → 1-os. Sp. z o.o.', en: 'NDG → Sp. z o.o.', icon: Building2, count: transformationEvents.length },
    { id: 'history_1830', pl: 'Raporty dzienne 18:30', en: '18:30 Reports', icon: FileText, count: valuationSnapshots.length },
  ];

  const handleSubmitContract = () => {
    if (!cTitle.trim() || !cCounterparty.trim()) return;
    onAddContract({
      title: cTitle.trim(),
      counterparty: cCounterparty.trim(),
      entityId: cEntity,
      stage: cStage,
      contractValuePln: Number(cValue) || 0,
      monthlyRecurringPln: Number(cMrr) || 0,
      invoicedCurrentPeriodPln: Number(cInvoiced) || 0,
      probabilityPct: cStage === 'signed_contract' || cStage === 'grant_awarded' ? 100 : Math.max(0, Math.min(100, Number(cProb) || 0)),
      signedDate:
        cStage === 'signed_contract' || cStage === 'grant_awarded'
          ? countdown.todayKey
          : undefined,
      requiresCompanyRegistration: cReqCompany,
      ndgRevenueCounted: cCountNdg,
      notes: cNotes.trim(),
    });
    setShowAddContract(false);
    setCTitle('');
    setCCounterparty('');
    setCValue(1200);
    setCMrr(0);
    setCInvoiced(1200);
    setCNotes('');
  };

  const handleSubmitRisk = () => {
    if (!rTitle.trim()) return;
    onAddRisk({
      domain: rDomain,
      titlePl: rTitle.trim(),
      severity: rSeverity,
      probabilityPct: Math.max(5, Math.min(100, Number(rProb) || 30)),
      mitigationPl: rMitigation.trim() || 'Do opracowania w kolejnym przeglądzie 18:30.',
      status: 'open',
    });
    setShowAddRisk(false);
    setRTitle('');
    setRMitigation('');
  };

  const handleSubmitEvent = () => {
    if (!eTitle.trim()) return;
    onAddTransformationEvent({
      phase: ePhase,
      titlePl: eTitle.trim(),
      titleEn: eTitle.trim(),
      descriptionPl: eDesc.trim() || 'Zdarzenie dodane ręcznie do ścieżki przekształcenia.',
      descriptionEn: eDesc.trim() || 'Custom transformation event.',
      legalBasis: eBasis.trim() || 'KSH / Prawo przedsiębiorców',
      triggerConditionPl: eTrigger.trim() || 'Weryfikacja zarządcza / księgowa.',
      status: 'pending',
      ownerNote: '',
    });
    setShowAddEvent(false);
    setETitle('');
    setEDesc('');
    setETrigger('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>
              {tx(locale, 'Daily 18:30 Valuation Slot:', 'Codzienne zamknięcie 18:30:')} {countdown.label}
            </span>
            <span aria-hidden="true">·</span>
            <span>{stageLabelPl(ndgConfig.currentStage)}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(
              locale,
              'Capital Controller AI — Daily 18:30 Valuation & NDG Tracker',
              'Agent Kapitałowy AI — Nadzór 18:30, Wycena i Przekształcenie NDG',
            )}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
            {tx(
              locale,
              'Supervises P&L balance sheet, inter-agent flow, capital solutions, market risk, Demo vs real contract valuation, and Polish NDG → JDG → single-member Sp. z o.o. legal triggers.',
              'Codzienny nadzór bilansu P&L (zysk/strata), przepływu między agentami, ryzyk rynku, wyceny platformy (Demo vs podpisane kontrakty) oraz progu działalności nierejestrowanej do przekształcenia w 1-os. Sp. z o.o.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 cursor-pointer">
            <input
              type="checkbox"
              checked={assumptions.autoRunAt1830}
              disabled={!canWrite}
              onChange={(e) => onUpdateAssumptions({ autoRunAt1830: e.target.checked })}
              className="rounded border-slate-300"
            />
            <span>Auto 18:30</span>
          </label>
          <button
            type="button"
            disabled={!canWrite || running1830}
            onClick={() => void handleRun1830Now(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            {tx(locale, 'Snapshot 18:30', 'Zapisz raport 18:30')}
          </button>
          <button
            type="button"
            disabled={!canWrite || running1830}
            onClick={() => void handleRun1830Now(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50"
          >
            {running1830 ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {tx(locale, 'Run 18:30 + AI Audit', 'Raport 18:30 + komentarz AI')}
          </button>
        </div>
      </div>

      {/* Feedback notice */}
      {feedback && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs rounded-md border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Critical NDG alert banner if triggered */}
      {metrics.registrationRequiredNow && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <div>
              <span className="font-semibold">
                Wykryto przesłankę wymogu rejestracji działalności (CEIDG / KRS):
              </span>{' '}
              {metrics.ndgRevenuePln > metrics.ndgLimitPln &&
                `przekroczony próg przychodu (${formatPln(metrics.ndgRevenuePln)} > ${formatPln(metrics.ndgLimitPln)} — ustawowo 7 dni na wpis do CEIDG). `}
              {metrics.ndgQualitativeTriggeredCount > 0 &&
                `aktywne przesłanki jakościowe: ${metrics.ndgQualitativeTriggeredCount}. `}
              {metrics.contractsRequiringCompanyCount > 0 &&
                `podpisane kontrakty wymagające firmy: ${metrics.contractsRequiringCompanyCount}.`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab('ndg_transform')}
            className="text-xs font-semibold underline whitespace-nowrap shrink-0"
          >
            Otwórz plan przekształcenia →
          </button>
        </div>
      )}

      {/* Top 4 KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Wycena bazowa (Demo + Kontrakty)
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(metrics.valuationBasePln)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            IP/Demo: {formatPln(metrics.valuationReplacementDemoPln)} · Real: {formatPln(metrics.valuationContractsPln)}
          </div>
        </div>

        <div className="p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Próg NDG ({ndgConfig.periodLabel})</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                metrics.registrationRequiredNow
                  ? 'text-red-700 dark:text-red-400'
                  : metrics.ndgUtilizationPct >= 75
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {metrics.ndgUtilizationPct}%
            </span>
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(metrics.ndgRevenuePln)}
          </div>
          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden">
            <div
              className={`h-full transition-all ${ndgBarColor}`}
              style={{ width: `${Math.min(100, metrics.ndgUtilizationPct)}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Limit: {formatPln(metrics.ndgLimitPln)} · Zapas: {formatPln(metrics.ndgRemainingPln)}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Bilans główny P&L (zysk / strata)
          </div>
          <div
            className={`text-xl font-semibold font-mono tabular-nums ${
              metrics.pnlNetResultPln >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-700 dark:text-red-400'
            }`}
          >
            {metrics.pnlNetResultPln >= 0 ? '+' : ''}
            {formatPln(metrics.pnlNetResultPln)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Marża {metrics.pnlMarginPct}% · Przych. {formatPln(metrics.pnlRevenueNetPln)}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Przepływ między agentami AI
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.interAgentFlowScore} / 100
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {metrics.activeAgentsCount}/{metrics.totalAgentsCount} akt. · {metrics.awaitingAuthTasksCount} do akcept. · {metrics.pendingMecenasCount} Mecenas
          </div>
        </div>
      </div>

      {/* Sub-tab navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {subTabs.map(({ id, pl, en, icon: Icon, count }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tx(locale, en, pl)}</span>
              {count !== undefined && (
                <span className="font-mono tabular-nums text-[11px] text-slate-400">{count}</span>
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => onNavigateModule('accounting', 'app_balances')}
            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            Księgowość <ArrowUpRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('crypto-treasury', 'daily_close')}
            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            Krypto i Bilans dnia <ArrowUpRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('drive-vault', 'drive')}
            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            Dysk Google <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* ================= TAB 1: OVERVIEW, P&L, AGENT FLOW, RISK & AI CONSOLE ================= */}
      {tab === 'overview_1830' && (
        <div className="space-y-6">
          {/* Interactive AI Console */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  MTC CAPITAL CONTROLLER AI (konsola doradczo-nadzorcza)
                </h2>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiUseSearch}
                  onChange={(e) => setAiUseSearch(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Wyszukiwanie Google (fundusze / prawo)</span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              {AI_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setAiPrompt(p.prompt);
                    setAiUseSearch(p.search);
                    void handleAskCapitalAi(p.prompt, p.search);
                  }}
                  className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {tx(locale, p.en, p.pl)}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Zapytaj Agenta Kapitałowego o bilans P&L, przepływ między agentami, fundusze, ryzyko rynku, wycenę 18:30 lub przekształcenie NDG..."
                className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
              <button
                type="button"
                disabled={aiBusy || !aiPrompt.trim()}
                onClick={() => void handleAskCapitalAi()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 shrink-0"
              >
                {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Analizuj</span>
              </button>
            </div>

            {aiError && (
              <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-md px-3 py-2">
                {aiError} — wszystkie wyliczenia P&L, przepływu agentów, wyceny i progu NDG poniżej działają w pełni deterministycznie offline.
              </div>
            )}

            {aiOutput && (
              <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span>MTC CAPITAL CONTROLLER AI · {aiModel ?? 'gemini'}</span>
                  <span>Projekt / szacunek — wymaga akceptacji zarządu i księgowego</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                  {aiOutput}
                </pre>
                {aiSources.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 text-[11px]">
                    {aiSources.map((s) => (
                      <a
                        key={s.uri}
                        href={s.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        {s.title} <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Master P&L Balance Supervision */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Nadzór bilansu głównego zysków i strat (P&L per podmiot)
                </h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Nieopłacone faktury: sprzedaż {formatPln(metrics.unpaidSalesInvoicesPln)} · zakup {formatPln(metrics.unpaidPurchaseInvoicesPln)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5 font-medium">Podmiot (księga)</th>
                    <th className="py-2.5 px-4 font-medium text-right">Wpisy</th>
                    <th className="py-2.5 px-4 font-medium text-right">Przychody + należn.</th>
                    <th className="py-2.5 px-4 font-medium text-right">Koszty + zobow.</th>
                    <th className="py-2.5 px-4 font-medium text-right">Wynik netto</th>
                    <th className="py-2.5 px-5 font-medium text-right">Marża</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  {metrics.entityPnlRows.map((row) => (
                    <tr key={row.entityId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-5 font-sans font-medium text-slate-900 dark:text-white">
                        {row.label}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-500">{row.entriesCount}</td>
                      <td className="py-2.5 px-4 text-right">{formatPln(row.revenueNetPln)}</td>
                      <td className="py-2.5 px-4 text-right text-slate-500">−{formatPln(row.costsNetPln)}</td>
                      <td
                        className={`py-2.5 px-4 text-right font-semibold ${
                          row.netResultPln >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {row.netResultPln >= 0 ? '+' : ''}
                        {formatPln(row.netResultPln)}
                      </td>
                      <td className="py-2.5 px-5 text-right text-slate-600 dark:text-slate-300">
                        {row.marginPct}%
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50/90 dark:bg-slate-950/60 font-semibold">
                    <td className="py-2.5 px-5 font-sans text-slate-900 dark:text-white">
                      SUMA KONSOLIDOWANA (ewidencyjna)
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-500">
                      {ledgerEntries.filter((e) => e.status !== 'rejected').length}
                    </td>
                    <td className="py-2.5 px-4 text-right">{formatPln(metrics.pnlRevenueNetPln)}</td>
                    <td className="py-2.5 px-4 text-right">−{formatPln(metrics.pnlCostsNetPln)}</td>
                    <td
                      className={`py-2.5 px-4 text-right ${
                        metrics.pnlNetResultPln >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {metrics.pnlNetResultPln >= 0 ? '+' : ''}
                      {formatPln(metrics.pnlNetResultPln)}
                    </td>
                    <td className="py-2.5 px-5 text-right">{metrics.pnlMarginPct}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Inter-Agent Flow Control */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Network className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Kontrola przepływu między agentami AI (wskaźnik {metrics.interAgentFlowScore}/100)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('global-agents', 'mecenas')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                Kolejka MTC MECENAS AI ({metrics.pendingMecenasCount}) →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5 font-medium">Grupa agentów</th>
                    <th className="py-2.5 px-4 font-medium text-right">Aktywni</th>
                    <th className="py-2.5 px-4 font-medium text-right">Otwarte zad.</th>
                    <th className="py-2.5 px-4 font-medium text-right">Do akceptacji</th>
                    <th className="py-2.5 px-4 font-medium text-right">Zakończone</th>
                    <th className="py-2.5 px-4 font-medium text-right">Dokumenty (autoryz.)</th>
                    <th className="py-2.5 px-5 font-medium">Wąskie gardło / status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  {metrics.agentFlowRows.map((row) => (
                    <tr key={row.groupKey} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-5 font-sans font-medium text-slate-900 dark:text-white">
                        {row.groupLabelPl}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {row.agentsActive}/{row.agentsTotal}
                      </td>
                      <td className="py-2.5 px-4 text-right">{row.openTasks}</td>
                      <td className="py-2.5 px-4 text-right text-amber-700 dark:text-amber-400">
                        {row.awaitingAuthTasks}
                      </td>
                      <td className="py-2.5 px-4 text-right text-emerald-700 dark:text-emerald-400">
                        {row.doneTasks}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {row.docsTotal} ({row.docsAuthorized})
                      </td>
                      <td
                        className={`py-2.5 px-5 font-sans ${
                          row.docsPendingMecenas > 0 || row.awaitingAuthTasks > 0
                            ? 'text-amber-700 dark:text-amber-400 font-medium'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {row.bottleneckNotePl}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-5 gap-y-1 font-mono tabular-nums">
              <span>Agenci podmiotowi: {managedAgents.filter((a) => a.status === 'active').length}/{managedAgents.length}</span>
              <span>Telemarketing do akceptacji: {metrics.pendingTelemarketingCount}</span>
              <span>Dropy krypto w szkicu: {metrics.pendingDropsCount}</span>
              <span>Modemy krypto: {cryptoModems.length}</span>
            </div>
          </section>

          {/* Market Risk Register */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Rejestr ryzyk rynku, płynności i regulacji ({risks.length})
                </h2>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setShowAddRisk(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Dodaj ryzyko
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {risks.map((r) => (
                <div
                  key={r.id}
                  className="px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono uppercase font-semibold ${
                          r.severity === 'critical' || r.severity === 'high'
                            ? 'text-red-700 dark:text-red-400'
                            : r.severity === 'medium'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {r.severity}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {RISK_DOMAIN_PL[r.domain]} · {r.probabilityPct}%
                      </span>
                    </div>
                    <div className="font-medium text-slate-900 dark:text-white">{r.titlePl}</div>
                    <div className="text-slate-600 dark:text-slate-400">
                      Mitygacja: {r.mitigationPl}
                    </div>
                  </div>
                  <select
                    value={r.status}
                    disabled={!canWrite}
                    onChange={(e) =>
                      onUpdateRisk(r.id, {
                        status: e.target.value as CapitalRiskItem['status'],
                      })
                    }
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs shrink-0"
                  >
                    <option value="open">Otwarte</option>
                    <option value="monitoring">Monitorowane</option>
                    <option value="mitigated">Zmitygowane</option>
                  </select>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB 2: VALUATION & CONTRACTS (DEMO VS REAL) ================= */}
      {tab === 'valuation' && (
        <div className="space-y-6">
          {/* Disclaimer */}
          <div className="px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-600 dark:text-slate-400">
            <strong className="text-slate-900 dark:text-white">Zasada przejrzystości wyceny:</strong>{' '}
            System ściśle oddziela <em>bazę odtworzeniową IP / wdrożenia demonstracyjne</em> od{' '}
            <em>rzeczywistych podpisanych kontraktów (ARR / jednorazowe)</em>. Wynik jest wewnętrznym
            szacunkiem zarządczym i nie zastępuje wyceny biegłego rewidenta ani doradcy inwestycyjnego.
          </div>

          {/* 3-Scenario Valuation + Growth Forecast */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Scenariusze wyceny platformy MTC OS (dziś)
              </h2>
              <div className="space-y-3 text-xs">
                {[
                  {
                    label: 'Konserwatywna (0.72× Demo/IP + real ARR × ' + assumptions.arrMultipleConservative + ')',
                    val: metrics.valuationConservativePln,
                    cls: 'bg-slate-500',
                  },
                  {
                    label: 'Bazowa (1.0× Demo/IP + real ARR × ' + assumptions.arrMultipleBase + ' + 35% waż. LOI)',
                    val: metrics.valuationBasePln,
                    cls: 'bg-blue-600',
                  },
                  {
                    label: 'Optymistyczna (1.25× Demo/IP + real ARR × ' + assumptions.arrMultipleOptimistic + ' + 100% waż. LOI)',
                    val: metrics.valuationOptimisticPln,
                    cls: 'bg-emerald-600',
                  },
                ].map((sc) => {
                  const pct =
                    metrics.valuationOptimisticPln > 0
                      ? Math.max(8, Math.round((sc.val / metrics.valuationOptimisticPln) * 100))
                      : 0;
                  return (
                    <div key={sc.label} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600 dark:text-slate-300">{sc.label}</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                          {formatPln(sc.val)}
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden">
                        <div className={`h-full ${sc.cls}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[11px] font-sans text-slate-500">Baza Demo / IP</div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {formatPln(metrics.valuationReplacementDemoPln)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-slate-500">Podpisane (ARR)</div>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatPln(metrics.signedArrPln)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-slate-500">Ważony LOI</div>
                  <div className="font-semibold text-amber-700 dark:text-amber-400">
                    {formatPln(metrics.weightedPipelinePln)}
                  </div>
                </div>
              </div>
            </section>

            <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Szacowany wzrost wartości systemu (projekcja)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {metrics.signedContractsCount > 0
                  ? `Aktywne podpisane kontrakty (${metrics.signedContractsCount}) — zastosowano pełne tempo wzrostu ${assumptions.monthlyGrowthAssumptionPct}%/mies.`
                  : `Tryb demonstracyjny (0 podpisanych kontraktów) — tempo wzrostu automatycznie stłumione do ${(assumptions.monthlyGrowthAssumptionPct * 0.35).toFixed(1)}%/mies. do czasu dodania realnej umowy.`}
              </p>
              <div className="grid grid-cols-3 gap-3 pt-1">
                {[
                  { label: '+30 dni', val: metrics.projection30dPln },
                  { label: '+90 dni', val: metrics.projection90dPln },
                  { label: '+12 miesięcy', val: metrics.projection12mPln },
                ].map((p) => {
                  const diff = p.val - metrics.valuationBasePln;
                  const pct =
                    metrics.valuationBasePln > 0
                      ? ((diff / metrics.valuationBasePln) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <div
                      key={p.label}
                      className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-1"
                    >
                      <div className="text-[11px] text-slate-500">{p.label}</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatPln(p.val)}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        +{pct}%
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Editable parameters */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Moduł IP (PLN)</span>
                  <input
                    type="number"
                    disabled={!canWrite}
                    value={assumptions.demoModuleBasePln}
                    onChange={(e) =>
                      onUpdateAssumptions({ demoModuleBasePln: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Agent AI IP (PLN)</span>
                  <input
                    type="number"
                    disabled={!canWrite}
                    value={assumptions.aiAgentIpValuePln}
                    onChange={(e) =>
                      onUpdateAssumptions({ aiAgentIpValuePln: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Aplikacja IP (PLN)</span>
                  <input
                    type="number"
                    disabled={!canWrite}
                    value={assumptions.connectedAppBasePln}
                    onChange={(e) =>
                      onUpdateAssumptions({ connectedAppBasePln: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Mnożnik ARR (baza)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!canWrite}
                    value={assumptions.arrMultipleBase}
                    onChange={(e) =>
                      onUpdateAssumptions({ arrMultipleBase: Math.max(0.5, Number(e.target.value) || 1) })
                    }
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Wzrost % / mies.</span>
                  <input
                    type="number"
                    disabled={!canWrite}
                    value={assumptions.monthlyGrowthAssumptionPct}
                    onChange={(e) =>
                      onUpdateAssumptions({
                        monthlyGrowthAssumptionPct: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Godzina raportu</span>
                  <input
                    type="time"
                    disabled={!canWrite}
                    value={assumptions.dailyValuationTime}
                    onChange={(e) =>
                      onUpdateAssumptions({ dailyValuationTime: e.target.value || '18:30' })
                    }
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono"
                  />
                </label>
              </div>
            </section>
          </div>

          {/* Contracts & Deployments Registry */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Rejestr wdrożeń demonstracyjnych, LOI i rzeczywistych kontraktów ({contracts.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Każdy dodany podpisany kontrakt natychmiast aktualizuje wycenę 18:30 oraz (opcjonalnie) próg NDG.
                </p>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setShowAddContract(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" /> Dodaj kontrakt / wdrożenie
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5 font-medium">Kod / Projekt</th>
                    <th className="py-2.5 px-4 font-medium">Etap</th>
                    <th className="py-2.5 px-4 font-medium text-right">Wartość umowy</th>
                    <th className="py-2.5 px-4 font-medium text-right">MRR</th>
                    <th className="py-2.5 px-4 font-medium text-right">Przychód NDG (okres)</th>
                    <th className="py-2.5 px-4 font-medium text-center">Wymaga firmy</th>
                    <th className="py-2.5 px-5 font-medium text-right">Akcje</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {contracts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5">
                        <div className="font-mono text-[11px] text-slate-400">{c.code} · {c.counterparty}</div>
                        <div className="font-medium text-slate-900 dark:text-white">{c.title}</div>
                        {c.notes && <div className="text-[11px] text-slate-500 mt-0.5">{c.notes}</div>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <select
                          value={c.stage}
                          disabled={!canWrite}
                          onChange={(e) => {
                            const nextStage = e.target.value as ContractDeploymentStage;
                            onUpdateContract(c.id, {
                              stage: nextStage,
                              probabilityPct:
                                nextStage === 'signed_contract' || nextStage === 'grant_awarded'
                                  ? 100
                                  : c.probabilityPct,
                              signedDate:
                                nextStage === 'signed_contract' || nextStage === 'grant_awarded'
                                  ? c.signedDate ?? countdown.todayKey
                                  : undefined,
                            });
                          }}
                          className={`rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 text-xs ${CONTRACT_STAGE_META[c.stage].cls}`}
                        >
                          <option value="demo_deployment">Demo / MVP</option>
                          <option value="loi_pipeline">Pipeline LOI ({c.probabilityPct}%)</option>
                          <option value="signed_contract">Podpisany kontrakt</option>
                          <option value="grant_awarded">Grant przyznany</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatPln(c.contractValuePln)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatPln(c.monthlyRecurringPln)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {c.ndgRevenueCounted ? formatPln(c.invoicedCurrentPeriodPln) : '—'}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span
                          className={
                            c.requiresCompanyRegistration
                              ? 'text-amber-700 dark:text-amber-400 font-medium'
                              : 'text-slate-400'
                          }
                        >
                          {c.requiresCompanyRegistration ? 'Tak (CEIDG/KRS)' : 'Nie'}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => onDeleteContract(c.id)}
                            title="Usuń pozycję"
                            className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB 3: NDG -> JDG -> 1-OS. SP. Z O.O. ================= */}
      {tab === 'ndg_transform' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Stage & Revenue Threshold Config */}
            <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Status prawny i próg działalności nierejestrowanej (NDG)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'unregistered_ndg', label: 'Nierejestrowana (NDG)' },
                    { id: 'jdg_ceidg', label: 'JDG (CEIDG)' },
                    { id: 'single_member_sp_zoo', label: '1-os. Sp. z o.o. (KRS)' },
                  ] as { id: LegalOperatingStage; label: string }[]
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={!canWrite}
                    onClick={() => onUpdateNdgConfig({ currentStage: st.id })}
                    className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors ${
                      ndgConfig.currentStage === st.id
                        ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-500">Tryb limitu (edytowalny wg rozp. RM)</span>
                  <select
                    value={ndgConfig.limitMode}
                    disabled={!canWrite}
                    onChange={(e) =>
                      onUpdateNdgConfig({
                        limitMode: e.target.value as NdgTrackerConfig['limitMode'],
                      })
                    }
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="monthly_75pct_min_wage">Miesięczny (75% płacy min.)</option>
                    <option value="quarterly_statutory">Kwartalny (limit ustawowy)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Limit ustawowy (PLN)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!canWrite}
                    value={ndgConfig.statutoryLimitPln}
                    onChange={(e) =>
                      onUpdateNdgConfig({
                        statutoryLimitPln: Math.max(100, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Okres rozliczeniowy</span>
                  <input
                    type="text"
                    disabled={!canWrite}
                    value={ndgConfig.periodLabel}
                    onChange={(e) => onUpdateNdgConfig({ periodLabel: e.target.value })}
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Dodatkowy przychód NDG spoza umów (PLN)</span>
                  <input
                    type="number"
                    step="10"
                    disabled={!canWrite}
                    value={ndgConfig.manualExternalRevenuePln}
                    onChange={(e) =>
                      onUpdateNdgConfig({
                        manualExternalRevenuePln: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                  />
                </label>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex justify-between font-mono tabular-nums">
                  <span>Z umów MTC OS: {formatPln(metrics.ndgContractsRevenuePln)}</span>
                  <span>Łącznie: {formatPln(metrics.ndgRevenuePln)} / {formatPln(metrics.ndgLimitPln)}</span>
                </div>
                <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden">
                  <div
                    className={`h-full transition-all ${ndgBarColor}`}
                    style={{ width: `${Math.min(100, metrics.ndgUtilizationPct)}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>Zapas do progu: {formatPln(metrics.ndgRemainingPln)}</span>
                  <span>Ostrzeżenie wczesne przy 75% · Art. 5 Prawo przedsiębiorców</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <label className="inline-flex items-center gap-2">
                  <span className="text-slate-500">Data przekroczenia (licznik 7 dni CEIDG):</span>
                  <input
                    type="date"
                    disabled={!canWrite}
                    value={ndgConfig.thresholdExceededDate ?? ''}
                    onChange={(e) =>
                      onUpdateNdgConfig({ thresholdExceededDate: e.target.value || null })
                    }
                    className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                  />
                </label>
                {metrics.ceidgDaysRemaining !== null && (
                  <span
                    className={`font-mono font-semibold ${
                      metrics.ceidgDaysRemaining <= 2
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {metrics.ceidgDaysRemaining >= 0
                      ? `Pozostało ${metrics.ceidgDaysRemaining} dni na CEIDG`
                      : `Termin przekroczony o ${Math.abs(metrics.ceidgDaysRemaining)} dni!`}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ważne: dokładną aktualną kwotę limitu ustawowego NDG oraz wybór JDG vs 1-os. Sp. z o.o. zawsze potwierdź z księgowym lub doradcą podatkowym.
              </p>
            </section>

            {/* Qualitative NDG Triggers */}
            <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Przesłanki jakościowe (wymuszają wpis poniżej progu)
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {metrics.ndgQualitativeTriggeredCount}/{ndgConfig.qualitativeTriggers.length} akt.
                </span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {ndgConfig.qualitativeTriggers.map((q) => (
                  <label
                    key={q.id}
                    className="py-2.5 flex items-start gap-3 cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={q.triggered}
                      disabled={!canWrite}
                      onChange={() => onToggleNdgTrigger(q.id)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <div className="space-y-0.5">
                      <div
                        className={`font-medium ${
                          q.triggered
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {tx(locale, q.labelEn, q.labelPl)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">{q.legalBasis}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{q.note}</div>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          </div>

          {/* Transformation Event Roadmap (NDG -> CEIDG -> 1-os. Sp. z o.o.) */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Śledzenie zdarzeń przekształcenia w jednoosobową Sp. z o.o. ({metrics.transformationCompletedCount}/{metrics.transformationTotalCount})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Uwaga: w 1-os. Sp. z o.o. jedyny wspólnik co do zasady podlega pełnym składkom ZUS (art. 8 ust. 6 pkt 4 ustawy o SUS) oraz pełnej księgowości.
                </p>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setShowAddEvent(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Dodaj zdarzenie
                </button>
              )}
            </div>

            {(['ndg_monitoring', 'ceidg_jdg', 'sp_zoo_single'] as TransformationPhase[]).map((phase) => {
              const items = transformationEvents.filter((e) => e.phase === phase);
              return (
                <div key={phase} className="border-b last:border-b-0 border-slate-200 dark:border-slate-800">
                  <div className="px-5 py-2 bg-slate-50/80 dark:bg-slate-950/50 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {tx(locale, PHASE_LABELS[phase].en, PHASE_LABELS[phase].pl)}
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {items.map((ev) => (
                      <div
                        key={ev.id}
                        className="px-5 py-3 flex flex-col md:flex-row md:items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            {ev.status === 'completed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : ev.status === 'triggered' ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {tx(locale, ev.titleEn, ev.titlePl)}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                            {tx(locale, ev.descriptionEn, ev.descriptionPl)}
                          </p>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono">{ev.legalBasis}</span> · Wyzwalacz: {ev.triggerConditionPl}
                          </div>
                          {ev.ownerNote && (
                            <div className="text-[11px] text-blue-700 dark:text-blue-400">
                              Notatka: {ev.ownerNote}
                            </div>
                          )}
                        </div>
                        <select
                          value={ev.status}
                          disabled={!canWrite}
                          onChange={(e) => {
                            const st = e.target.value as TransformationEvent['status'];
                            onUpdateTransformationEvent(ev.id, {
                              status: st,
                              completedAt: st === 'completed' ? new Date().toISOString() : undefined,
                            });
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs shrink-0"
                        >
                          <option value="pending">Oczekuje</option>
                          <option value="triggered">Wyzwalacz aktywny!</option>
                          <option value="in_progress">W trakcie</option>
                          <option value="completed">Zakończone</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      )}

      {/* ================= TAB 4: DAILY 18:30 SNAPSHOT HISTORY & EXPORT ================= */}
      {tab === 'history_1830' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3 text-xs font-semibold text-slate-900 dark:text-white">
              Archiwum raportów 18:30 ({valuationSnapshots.length})
            </div>
            {valuationSnapshots.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 space-y-3">
                <p>Brak zapisanych raportów 18:30. Kliknij przycisk powyżej, aby wygenerować pierwszy pełny raport z wyceną i sumą kontrolną.</p>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => void handleRun1830Now(false)}
                    className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                  >
                    Generuj pierwszy raport 18:30
                  </button>
                )}
              </div>
            ) : (
              valuationSnapshots.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSnapshotId(s.id)}
                  className={`w-full text-left px-4 py-3 text-xs transition-colors ${
                    activeSnapshot?.id === s.id
                      ? 'bg-slate-100 dark:bg-slate-800'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {s.dateKey} · {s.scheduledSlot}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {s.triggerType === 'scheduled_1830' ? 'AUTO' : 'MANUAL'}
                    </span>
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    Baza: {formatPln(s.valuationBasePln)}{' '}
                    <span
                      className={
                        s.deltaVsPreviousBasePln >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }
                    >
                      ({s.deltaVsPreviousBasePln >= 0 ? '+' : ''}
                      {s.deltaVsPreviousPct}%)
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                    NDG: {s.ndgUtilizationPct}% · Flow: {s.interAgentFlowScore}/100 · {formatShortTime(s.generatedAt)}
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
            {activeSnapshot ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Raport {activeSnapshot.dateKey} ({activeSnapshot.scheduledSlot})
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      Checksum: {activeSnapshot.checksum} · {activeSnapshot.generatedBy}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(
                          `MTC-OS_Raport_1830_${activeSnapshot.dateKey}.md`,
                          activeSnapshot.markdownReport,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" /> .md
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(
                          `MTC-OS_Raport_1830_${activeSnapshot.dateKey}.json`,
                          JSON.stringify(activeSnapshot, null, 2),
                          'application/json;charset=utf-8',
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" /> .json
                    </button>
                    {driveAccessToken ? (
                      <button
                        type="button"
                        onClick={() => setPendingDriveUpload(activeSnapshot)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700"
                      >
                        <Upload className="w-3.5 h-3.5" /> Wyślij na Dysk Google
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigateModule('drive-vault', 'drive')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-400"
                      >
                        Połącz Dysk Google →
                      </button>
                    )}
                  </div>
                </div>
                {activeSnapshot.exportedDriveUrl && (
                  <div className="text-xs text-emerald-700 dark:text-emerald-400">
                    Zarchiwizowano na Dysku Google:{' '}
                    <a
                      href={activeSnapshot.exportedDriveUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="underline font-medium"
                    >
                      {activeSnapshot.exportedDriveName ?? 'Otwórz plik'}
                    </a>
                  </div>
                )}
                <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-md p-4 overflow-x-auto leading-relaxed">
                  {activeSnapshot.markdownReport}
                </pre>
              </>
            ) : (
              <div className="text-xs text-slate-500">Wybierz raport z listy po lewej stronie.</div>
            )}
          </div>
        </div>
      )}

      {/* ================= MODALS ================= */}
      {showAddContract && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Dodaj wdrożenie demo / LOI / rzeczywisty kontrakt
              </h3>
              <button type="button" onClick={() => setShowAddContract(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-slate-500">Nazwa projektu / umowy</span>
                <input
                  value={cTitle}
                  onChange={(e) => setCTitle(e.target.value)}
                  placeholder="np. Umowa pilotażowa — strefa nawodnienia klub sportowy"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Kontrahent</span>
                <input
                  value={cCounterparty}
                  onChange={(e) => setCCounterparty(e.target.value)}
                  placeholder="Nazwa firmy / instytucji"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Podmiot</span>
                <select
                  value={cEntity}
                  onChange={(e) => setCEntity(e.target.value as EntityScope)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="all">Cały system MTC OS</option>
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Etap</span>
                <select
                  value={cStage}
                  onChange={(e) => setCStage(e.target.value as ContractDeploymentStage)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="demo_deployment">Wdrożenie demo / MVP</option>
                  <option value="loi_pipeline">Pipeline LOI (szkic)</option>
                  <option value="signed_contract">Podpisany realny kontrakt</option>
                  <option value="grant_awarded">Grant przyznany</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Wartość całkowita (PLN)</span>
                <input
                  type="number"
                  value={cValue}
                  onChange={(e) => setCValue(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Abonament MRR (PLN/mies.)</span>
                <input
                  type="number"
                  value={cMrr}
                  onChange={(e) => setCMrr(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Przychód w tym okresie NDG (PLN)</span>
                <input
                  type="number"
                  value={cInvoiced}
                  onChange={(e) => setCInvoiced(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
              </label>
              {cStage === 'loi_pipeline' && (
                <label className="space-y-1">
                  <span className="text-slate-500">Prawdopodobieństwo (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={cProb}
                    onChange={(e) => setCProb(Number(e.target.value))}
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                  />
                </label>
              )}
              <label className="sm:col-span-2 inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cCountNdg}
                  onChange={(e) => setCCountNdg(e.target.checked)}
                />
                <span>Wlicz przychód należny z bieżącego okresu do progu NDG</span>
              </label>
              <label className="sm:col-span-2 inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cReqCompany}
                  onChange={(e) => setCReqCompany(e.target.checked)}
                />
                <span>Umowa wymaga rejestracji firmy (koncesja / NIP / VAT-UE / KRS)</span>
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="text-slate-500">Uwagi</span>
                <textarea
                  rows={2}
                  value={cNotes}
                  onChange={(e) => setCNotes(e.target.value)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddContract(false)}
                className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={handleSubmitContract}
                className="px-3.5 py-1.5 text-xs font-medium rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900"
              >
                Zapisz
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddRisk && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Dodaj ryzyko kapitałowe / rynkowe</h3>
              <button type="button" onClick={() => setShowAddRisk(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">Obszar</span>
                  <select
                    value={rDomain}
                    onChange={(e) => setRDomain(e.target.value as CapitalRiskItem['domain'])}
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                  >
                    {Object.entries(RISK_DOMAIN_PL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Poziom</span>
                  <select
                    value={rSeverity}
                    onChange={(e) => setRSeverity(e.target.value as CapitalRiskItem['severity'])}
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-slate-500">Opis ryzyka</span>
                <input
                  value={rTitle}
                  onChange={(e) => setRTitle(e.target.value)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Prawdopodobieństwo (%)</span>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={rProb}
                  onChange={(e) => setRProb(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Plan mitygacji</span>
                <textarea
                  rows={2}
                  value={rMitigation}
                  onChange={(e) => setRMitigation(e.target.value)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddRisk(false)}
                className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={handleSubmitRisk}
                className="px-3.5 py-1.5 text-xs font-medium rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900"
              >
                Dodaj
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddEvent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Dodaj zdarzenie przekształcenia
              </h3>
              <button type="button" onClick={() => setShowAddEvent(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-500">Etap</span>
                <select
                  value={ePhase}
                  onChange={(e) => setEPhase(e.target.value as TransformationPhase)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="ndg_monitoring">Etap 1 · NDG</option>
                  <option value="ceidg_jdg">Etap 2 · JDG (CEIDG)</option>
                  <option value="sp_zoo_single">Etap 3 · 1-os. Sp. z o.o. (KRS)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Tytuł zdarzenia</span>
                <input
                  value={eTitle}
                  onChange={(e) => setETitle(e.target.value)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Opis</span>
                <textarea
                  rows={2}
                  value={eDesc}
                  onChange={(e) => setEDesc(e.target.value)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Podstawa prawna</span>
                <input
                  value={eBasis}
                  onChange={(e) => setEBasis(e.target.value)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Warunek wyzwalający</span>
                <input
                  value={eTrigger}
                  onChange={(e) => setETrigger(e.target.value)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddEvent(false)}
                className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={handleSubmitEvent}
                className="px-3.5 py-1.5 text-xs font-medium rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900"
              >
                Dodaj
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Google Drive Upload Confirmation Modal */}
      {pendingDriveUpload && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Potwierdź zapis raportu 18:30 na Dysku Google
            </h3>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
              <p>
                Plik:{' '}
                <span className="font-mono font-medium">
                  MTC-OS_Raport_Kapitalowy_1830_{pendingDriveUpload.dateKey}.md
                </span>
              </p>
              <p>
                Folder docelowy:{' '}
                <span className="font-medium">
                  {driveConfig.connectedFolderName ?? 'Katalog główny (Mój dysk)'}
                </span>
              </p>
              <p className="text-[11px] text-slate-500">
                Checksum: <span className="font-mono">{pendingDriveUpload.checksum}</span>
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={uploadingDrive}
                onClick={() => setPendingDriveUpload(null)}
                className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700"
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={uploadingDrive}
                onClick={() => void confirmUploadSnapshotToDrive()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {uploadingDrive && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Potwierdź i wyślij</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
