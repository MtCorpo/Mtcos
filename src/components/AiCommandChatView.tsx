import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  ExternalLink,
  Layers,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { invokeCommandChat } from '../lib/aiClient';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  CommandChatDispatchedAction,
  CommandChatMessage,
  CommandChatThread,
  CryptoAssetModem,
  EntityDefinition,
  EntityScope,
  FeatureActivationRecord,
  GlobalAgentId,
  GlobalNetworkState,
  Locale,
  ManagedEntityAgent,
  ModuleId,
  NdgTrackerConfig,
  RealContractRecord,
  RegisteredApp,
  ValuationAssumptions,
} from '../types/mtc';

interface AiCommandChatViewProps {
  locale: Locale;
  session: ActiveSession;
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  globalNetwork: GlobalNetworkState;
  managedAgents: ManagedEntityAgent[];
  cryptoModems: CryptoAssetModem[];
  featureActivations: FeatureActivationRecord[];
  ndgConfig: NdgTrackerConfig;
  realContracts: RealContractRecord[];
  valuationAssumptions: ValuationAssumptions;
  threads: CommandChatThread[];
  isDrawer?: boolean;
  onCloseDrawer?: () => void;
  onSaveThreads: (threads: CommandChatThread[]) => void;
  onToggleFeatureActivation: (featureId: string) => void;
  onDispatchAgentTask: (
    agentId: GlobalAgentId,
    title: string,
    description: string,
    entityId: EntityScope,
  ) => void;
  onNavigateModule: (moduleId: ModuleId, subTab?: string) => void;
}

const KNOWN_AGENT_IDS = new Set<string>([
  'mtc_central_ai',
  'mtc_partner_ai',
  'mtc_finance_ai',
  'dillo_eco_partner_ai',
  'dillo_adoption_ai',
  'dillo_development_ai',
  'dillo_eco_org_ai',
  'dillo_awards_ai',
  'dillo_media_ai',
  'mtc_mecenas_ai',
  'mtc_sponsors_ai',
  'mtc_applications_ai',
  'mtc_loi_ai',
  'sport_testlab_ai',
  'sport_nutrition_ai',
  'sport_gear_ai',
  'sport_funding_ai',
  'sport_org_partner_ai',
  'mtc_bizplan_ai',
  'mtc_crypto_ai',
  'mtc_crypto_tax_ai',
  'mtc_capital_strategist_ai',
  'mtc_global_reg_ai',
  'mtc_daily_close_ai',
  'mtc_capital_controller_ai',
  'mtc_tech_agent',
  'mtc_folder_auditor',
  'entity_tender_agent',
  'mtc_fix_autonomous_agent',
  'mtc_crew_vetting_agent',
  'mtc_foundation_legal_agent',
  'mtc_contract_analyzer_agent',
  'mtc_housing_shield_agent',
  'mtc_seasonal_anti_rotation_agent',
  'mtc_git_agent',
  'mtc_law_supervisor_ai',
]);

function resolveGlobalAgentId(
  raw: string,
  agents: GlobalNetworkState['agents'],
): GlobalAgentId | undefined {
  const clean = raw.trim();
  const lower = clean.toLowerCase();
  if (KNOWN_AGENT_IDS.has(lower)) return lower as GlobalAgentId;
  const byCode = agents.find(
    (a) => a.codeName.toLowerCase() === lower || a.id.toLowerCase() === lower,
  );
  return byCode?.id;
}

function parseActionDirectives(
  text: string,
  agents: GlobalNetworkState['agents'],
): CommandChatDispatchedAction[] {
  const results: CommandChatDispatchedAction[] = [];
  const regex = /\[\[ACTION\|([^|\]]+)\|([^|\]]+)\|([^\]]+)\]\]/g;
  let match: RegExpExecArray | null = regex.exec(text);
  while (match) {
    const rawKind = match[1].trim();
    const rawTarget = match[2].trim();
    const summary = match[3].trim();
    if (rawKind === 'agent_edit') {
      const targetAgentId = resolveGlobalAgentId(rawTarget, agents) ?? 'mtc_central_ai';
      results.push({
        id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'agent_edit',
        targetAgentId,
        summary,
        status: 'proposed',
        createdAt: new Date().toISOString(),
      });
    } else if (rawKind === 'activate_feature') {
      results.push({
        id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'activate_feature',
        featureId: rawTarget,
        summary,
        status: 'proposed',
        createdAt: new Date().toISOString(),
      });
    }
    match = regex.exec(text);
  }
  return results;
}

export function AiCommandChatView({
  locale,
  session,
  entities,
  apps,
  globalNetwork,
  managedAgents,
  cryptoModems,
  featureActivations,
  ndgConfig,
  realContracts,
  valuationAssumptions,
  threads,
  isDrawer = false,
  onCloseDrawer,
  onSaveThreads,
  onToggleFeatureActivation,
  onDispatchAgentTask,
  onNavigateModule,
}: AiCommandChatViewProps) {
  const canWrite = hasModulePermission(session, 'ai-chat', 'write');
  const [activeThreadId, setActiveThreadId] = useState<string>(
    threads[0]?.id ?? 'chat-default',
  );
  const [mode, setMode] = useState<'chat' | 'structural_analysis' | 'agent_dispatch'>('chat');
  const [targetAgentId, setTargetAgentId] = useState<GlobalAgentId | 'auto'>('auto');
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);
  const [inputText, setInputText] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showActivationsPanel, setShowActivationsPanel] = useState(!isDrawer);

  // Direct manual edit dispatch form
  const [quickAgentId, setQuickAgentId] = useState<GlobalAgentId>('mtc_central_ai');
  const [quickEntity, setQuickEntity] = useState<EntityScope>('all');
  const [quickInstruction, setQuickInstruction] = useState('');
  const [quickSuccessNote, setQuickSuccessNote] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeThread = useMemo<CommandChatThread>(() => {
    const found = threads.find((t) => t.id === activeThreadId);
    if (found) return found;
    if (threads[0]) return threads[0];
    return {
      id: 'chat-default',
      title: tx(locale, 'Main Command Thread', 'Główny wątek dowodzenia MTC OS'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: [],
    };
  }, [threads, activeThreadId, locale]);

  const liveStats = useMemo(() => {
    const liveFeatures = featureActivations.filter((f) => f.mode === 'live_activated');
    const demoFeatures = featureActivations.filter((f) => f.mode === 'demo');
    const signed = realContracts.filter(
      (c) => c.stage === 'signed_contract' || c.stage === 'grant_awarded',
    );
    const pendingMecenas = globalNetwork.documents.filter(
      (d) =>
        d.status === 'awaiting_approval' &&
        (!d.legalReview || d.legalReview.status === 'blocked'),
    );
    const openTasks = globalNetwork.tasks.filter((t) => t.status !== 'done');
    const activeGlobal = globalNetwork.agents.filter((a) => a.status === 'active');
    return {
      liveFeatures,
      demoFeatures,
      signed,
      pendingMecenas,
      openTasks,
      activeGlobal,
    };
  }, [featureActivations, realContracts, globalNetwork]);

  const buildLiveContextString = (): string => {
    const liveList =
      liveStats.liveFeatures.length > 0
        ? liveStats.liveFeatures.map((f) => `${f.id} (${f.labelPl})`).join('; ')
        : 'BRAK — wszystkie funkcje są jeszcze w trybie DEMO';
    const demoList = liveStats.demoFeatures
      .map(
        (f) =>
          `${f.id}: ${f.labelPl}${f.requiresKrazBeforeLive ? ' [WYMAGA KRAZ]' : ''}`,
      )
      .join('; ');
    const contractsSummary = realContracts
      .map(
        (c) =>
          `${c.code} [${c.stage}] "${c.title}" = ${c.contractValuePln} PLN (MRR ${c.monthlyRecurringPln} PLN)`,
      )
      .join(' | ');
    const agentsList = globalNetwork.agents
      .map((a) => `${a.id} (${a.codeName} · ${a.group} · ${a.status})`)
      .join(', ');

    return [
      `Ekosystem MicroTechCorpo / MTC OS: ${entities.length} podmiotów (${entities.map((e) => e.name).join(', ')}), ${apps.length} zarejestrowanych aplikacji (${apps.map((a) => `${a.id}:${a.name}`).join(', ')}).`,
      `Forma prawna i próg NDG: ${ndgConfig.currentStage}, próg miesięczny ${ndgConfig.statutoryLimitPln} PLN, docelowa transformacja: ${ndgConfig.targetTransformationForm}, godzina dziennego bilansu: ${valuationAssumptions.dailyValuationTime}.`,
      `TRYB DEMONSTRACYJNY VS RZECZYWISTOŚĆ:`,
      `  -> Funkcje AKTYWOWANE LIVE W RZECZYWISTOŚCI (${liveStats.liveFeatures.length}): ${liveList}`,
      `  -> Funkcje WCIĄŻ W TRYBIE DEMO (${liveStats.demoFeatures.length}): ${demoList}`,
      `Kontrakty i pilotaże (${realContracts.length}): ${contractsSummary}`,
      `Modemy krypto (${cryptoModems.length}): ${cryptoModems.map((m) => `${m.ticker}[${m.status}]`).join(', ')}`,
      `Agenci AI (${globalNetwork.agents.length} globalnych + ${managedAgents.length} księgowo-operacyjnych): ${agentsList}`,
      `Kolejka: ${liveStats.openTasks.length} otwartych zadań, ${globalNetwork.documents.length} dokumentów (${liveStats.pendingMecenas.length} wymaga audytu Mecenasa AI).`,
      `Uwaga: wszystkie przychody, prowizje (w tym 1 PLN / 1 EUR/h w MTC Work) i wyceny bez podpisanych umów i wpisów rejestrowych mają charakter demonstracyjny.`,
    ].join('\n');
  };

  const upsertThread = (updated: CommandChatThread) => {
    const exists = threads.some((t) => t.id === updated.id);
    const next = exists
      ? threads.map((t) => (t.id === updated.id ? updated : t))
      : [updated, ...threads];
    onSaveThreads(next);
    setActiveThreadId(updated.id);
  };

  const handleCreateNewThread = () => {
    const now = new Date().toISOString();
    const newThread: CommandChatThread = {
      id: `chat-${Date.now().toString(36)}`,
      title: `${tx(locale, 'Command Session', 'Sesja dowodzenia')} #${threads.length + 1}`,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    onSaveThreads([newThread, ...threads]);
    setActiveThreadId(newThread.id);
    setErrorMsg(null);
  };

  const handleDeleteThread = (threadId: string) => {
    const remaining = threads.filter((t) => t.id !== threadId);
    if (remaining.length === 0) {
      const fresh: CommandChatThread = {
        id: `chat-${Date.now().toString(36)}`,
        title: tx(locale, 'Main Command Thread', 'Główny wątek dowodzenia MTC OS'),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messages: [],
      };
      onSaveThreads([fresh]);
      setActiveThreadId(fresh.id);
      return;
    }
    onSaveThreads(remaining);
    if (activeThreadId === threadId) {
      setActiveThreadId(remaining[0].id);
    }
  };

  const scrollToBottom = () => {
    window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const handleSendMessage = async (overrideText?: string, overrideMode?: typeof mode) => {
    const textToSend = (overrideText ?? inputText).trim();
    if (!textToSend || busy || !canWrite) return;
    const effectiveMode = overrideMode ?? mode;

    setErrorMsg(null);
    const now = new Date().toISOString();
    const userMsg: CommandChatMessage = {
      id: `msg-u-${Date.now().toString(36)}`,
      role: 'user',
      text: textToSend,
      timestamp: now,
      mode: effectiveMode,
      targetAgentId,
    };

    const nextMessages = [...activeThread.messages, userMsg];
    const autoTitle =
      activeThread.messages.length === 0
        ? textToSend.slice(0, 48) + (textToSend.length > 48 ? '…' : '')
        : activeThread.title;

    const intermediateThread: CommandChatThread = {
      ...activeThread,
      title: autoTitle,
      updatedAt: now,
      messages: nextMessages,
    };
    upsertThread(intermediateThread);
    if (!overrideText) setInputText('');
    scrollToBottom();

    setBusy(true);
    try {
      const res = await invokeCommandChat({
        messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
        targetAgentId,
        analysisMode: effectiveMode,
        liveContext: buildLiveContextString(),
        locale,
        useSearchGrounding,
      });

      const actions = parseActionDirectives(res.text, globalNetwork.agents);
      const modelMsg: CommandChatMessage = {
        id: `msg-m-${Date.now().toString(36)}`,
        role: 'model',
        text: res.text,
        timestamp: res.timestamp,
        mode: effectiveMode,
        targetAgentId,
        model: res.model,
        grounded: res.grounded,
        sources: res.sources,
        proposedActions: actions.length > 0 ? actions : undefined,
      };

      upsertThread({
        ...intermediateThread,
        updatedAt: res.timestamp,
        messages: [...nextMessages, modelMsg],
      });
      scrollToBottom();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRunOfflineStructuralAudit = () => {
    const now = new Date().toISOString();
    const signedVal = liveStats.signed.reduce((s, c) => s + c.contractValuePln, 0);
    const krazGated = liveStats.demoFeatures.filter((f) => f.requiresKrazBeforeLive);
    const pausedAgents = globalNetwork.agents.filter((a) => a.status !== 'active');

    const reportLines = [
      `### Lokalny audyt strukturalny 360° (stan rzeczywisty systemu · bez AI)`,
      '',
      `- **Podmioty i aplikacje:** ${entities.length} podmiotów prawnych + ${apps.length} aplikacji (w tym \`MK AI SPORT\`, \`MTC KROPELKA – Global Sport\` oraz \`mtcwork.ai.studio\`).`,
      `- **Rozdzielenie Demo vs Rzeczywistość:**`,
      `  - Aktywowane LIVE W rzeczywistości: **${liveStats.liveFeatures.length}/${featureActivations.length}** (${liveStats.liveFeatures.length > 0 ? liveStats.liveFeatures.map((f) => f.labelPl).join(', ') : 'brak — cały system działa jeszcze jako demonstracja i baza testowa'}).`,
      `  - Podpisane realne kontrakty / granty: **${liveStats.signed.length}** (łączna wartość ${formatPln(signedVal, locale)}).`,
      `- **Status prawny (NDG → JDG → 1-os. Sp. z o.o.):** aktualny etap \`${ndgConfig.currentStage}\`, limit miesięczny NDG ${formatPln(ndgConfig.statutoryLimitPln, locale)}.`,
      `- **Bramka regulacyjna KRAZ / Pełnej Aktualizacji Danych:** ${krazGated.length} obszar(y) wymagają wpisu KRAZ przed przełączeniem na LIVE (${krazGated.map((k) => k.labelPl).join('; ')}).`,
      `- **Sieć agentów AI:** ${liveStats.activeGlobal.length}/${globalNetwork.agents.length} globalnych aktywnych + ${managedAgents.length} operacyjnych; otwarte zadania: ${liveStats.openTasks.length}; dokumenty czekające na audyt Mecenasa AI: ${liveStats.pendingMecenas.length}.`,
      pausedAgents.length > 0
        ? `- **Wstrzymani agenci:** ${pausedAgents.map((a) => a.codeName).join(', ')}.`
        : `- **Wszystkich ${globalNetwork.agents.length} agentów globalnych ma status aktywny.**`,
      `- **Infrastruktura Krypto & Dysk:** ${cryptoModems.length} modemów ($MTCtoken + 7 memecoinów) w stanie pre-launch.`,
      '',
      `**Rekomendowane kroki przed przejściem na produkcję:**`,
      `1. Zaktualizować dane rzeczywiste (umowy, regulaminy Mecenasa AI, ewentualny CEIDG/KRS) przed przełączeniem funkcji z DEMO na LIVE.`,
      `2. Dla zagranicznego pośrednictwa w mtcwork.ai.studio uzyskać wpis do rejestru KRAZ zanim aktywujesz realne rozliczenia transgraniczne.`,
      `3. Wykorzystać powyższy panel "Aktywacja funkcji" lub wysłać polecenie edycji bezpośrednio do wybranego agenta.`,
    ];

    const sysMsg: CommandChatMessage = {
      id: `msg-loc-${Date.now().toString(36)}`,
      role: 'model',
      text: reportLines.join('\n'),
      timestamp: now,
      mode: 'structural_analysis',
      targetAgentId: 'auto',
      model: 'local-structural-engine',
    };

    upsertThread({
      ...activeThread,
      updatedAt: now,
      messages: [...activeThread.messages, sysMsg],
    });
    scrollToBottom();
  };

  const handleExecuteMessageAction = (
    messageId: string,
    action: CommandChatDispatchedAction,
  ) => {
    if (!canWrite) return;
    if (action.kind === 'agent_edit' && action.targetAgentId) {
      onDispatchAgentTask(
        action.targetAgentId,
        action.summary.slice(0, 96),
        `Polecenie przekazane z Czatu AI (${activeThread.title}):\n${action.summary}`,
        'all',
      );
    } else if (action.kind === 'activate_feature' && action.featureId) {
      const matched = featureActivations.find(
        (f) => f.id === action.featureId || f.scope === action.featureId,
      );
      if (matched) {
        onToggleFeatureActivation(matched.id);
      }
    }

    const now = new Date().toISOString();
    upsertThread({
      ...activeThread,
      updatedAt: now,
      messages: activeThread.messages.map((m) =>
        m.id !== messageId || !m.proposedActions
          ? m
          : {
              ...m,
              proposedActions: m.proposedActions.map((a) =>
                a.id === action.id ? { ...a, status: 'executed', executedAt: now } : a,
              ),
            },
      ),
    });
  };

  const handleManualDispatch = () => {
    const clean = quickInstruction.trim();
    if (!clean || !canWrite) return;
    onDispatchAgentTask(
      quickAgentId,
      clean.slice(0, 90),
      `Bezpośrednie polecenie edycji / analizy z Czatu AI:\n${clean}`,
      quickEntity,
    );
    const ag = globalNetwork.agents.find((a) => a.id === quickAgentId);
    setQuickSuccessNote(
      tx(
        locale,
        `Dispatched to ${ag?.codeName ?? quickAgentId}`,
        `Wysłano polecenie do agenta ${ag?.codeName ?? quickAgentId}`,
      ),
    );
    setQuickInstruction('');
    window.setTimeout(() => setQuickSuccessNote(null), 3000);
  };

  const quickPrompts = [
    {
      label: tx(locale, 'Full 360° structural analysis', 'Pełna analiza strukturalna 360°'),
      mode: 'structural_analysis' as const,
      text: 'Wykonaj szczegółową analizę strukturalną całego ekosystemu MTC OS (8 aplikacji, 5 podmiotów, 34 agentów, bilans Demo vs Realne Kontrakty, próg NDG i blokady KRAZ). Wskaż krytyczne braki i zaproponuj konkretne polecenia dla agentów.',
    },
    {
      label: tx(locale, 'Mark function LIVE vs DEMO', 'Oznacz aktywację LIVE vs DEMO'),
      mode: 'agent_dispatch' as const,
      text: 'Które funkcje mogą zostać aktywowane już teraz w ramach NDG / fazy testowej bez pełnej rejestracji spółki, a które wymagają pełnych danych, KRAZ lub CEIDG? Przygotuj listę gotową do akceptacji.',
    },
    {
      label: tx(locale, 'Route changes to agents', 'Roześlij zadania edycji do agentów'),
      mode: 'agent_dispatch' as const,
      text: 'Przekaż zadania aktualizacyjne do MTC_TECH_AGENT, MTC_MECENAS_AI oraz MTC_FIX_AUTONOMOUS_AGENT w celu zsynchronizowania mtcwork.ai.studio i raportowania do bilansu 18:30.',
    },
  ];

  return (
    <div className={isDrawer ? 'flex flex-col h-full' : 'space-y-6'}>
      {/* Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 ${
          isDrawer
            ? 'px-4 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0'
            : ''
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
            <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white truncate">
              {tx(
                locale,
                'MTC Command AI — Unlimited Chat & Structural Control',
                'MTC Command AI — Czat bez limitu i Analiza Strukturalna',
              )}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {tx(
              locale,
              `Awareness: all sums are DEMO unless activated (${liveStats.liveFeatures.length}/${featureActivations.length} LIVE) · ${globalNetwork.agents.length} agents addressable`,
              `Świadomość systemu: kwoty mają charakter DEMO poza aktywacjami LIVE (${liveStats.liveFeatures.length}/${featureActivations.length}) · ${globalNetwork.agents.length} agentów do dyspozycji`,
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowActivationsPanel((s) => !s)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Layers className="w-3.5 h-3.5" />
            {tx(locale, 'DEMO vs LIVE', 'DEMO vs LIVE')} ({liveStats.liveFeatures.length}/
            {featureActivations.length})
          </button>
          <button
            type="button"
            onClick={handleRunOfflineStructuralAudit}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50"
          >
            <Activity className="w-3.5 h-3.5" />
            {tx(locale, 'Offline Audit', 'Lokalny audyt strukturalny')}
          </button>
          {isDrawer && onCloseDrawer && (
            <>
              <button
                type="button"
                onClick={() => {
                  onCloseDrawer();
                  onNavigateModule('ai-chat');
                }}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                {tx(locale, 'Full View', 'Pełny ekran')}
              </button>
              <button
                type="button"
                onClick={onCloseDrawer}
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close AI chat"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Explicit Demo Awareness Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs border border-amber-200 dark:border-amber-900 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 ${
          isDrawer ? 'mx-4 mt-3 rounded-md shrink-0' : 'rounded-lg'
        }`}
      >
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            {tx(
              locale,
              'All financial figures, token prices, valuations, and 1 PLN / 1 EUR/h micro-fees are DEMONSTRATION values until explicitly activated in reality below. AI knows every active/demo flag.',
              'Wszystkie kwoty, wyceny, ceny tokenów i stawki (w tym 1 zł / 1 EUR/h) są na tym etapie DEMONSTRACYJNE — dopóki nie przełączysz funkcji na LIVE w rzeczywistości. AI zna aktualny stan każdej funkcji.',
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigateModule('mtc-work')}
          className="font-semibold underline whitespace-nowrap shrink-0"
        >
          {tx(locale, 'Open mtcwork.ai.studio', 'Przejdź do mtcwork.ai.studio')}
        </button>
      </div>

      {/* Collapsible Activation Matrix: DEMO vs LIVE */}
      {showActivationsPanel && (
        <section
          className={`border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 ${
            isDrawer ? 'mx-4 mt-3 rounded-md max-h-56 overflow-y-auto shrink-0' : 'rounded-lg'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                {tx(
                  locale,
                  'Real-World Activation Matrix (Tell AI what is LIVE vs DEMO)',
                  'Matryca aktywacji funkcji: DEMO vs LIVE w rzeczywistości',
                )}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(
                  locale,
                  'Toggle which modules are genuinely active with real contracts/registrations. Updated state is immediately injected into AI context & SHA-256 audit log.',
                  'Wskaż, które moduły zostały realnie uruchomione w działalności. Zmiana jest od razu widoczna dla Czatu AI i zapisywana w śladzie audytowym SHA-256.',
                )}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {featureActivations.map((feat) => {
              const isLive = feat.mode === 'live_activated';
              return (
                <div
                  key={feat.id}
                  className={`p-3 rounded-md border flex items-start justify-between gap-3 ${
                    isLive
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {locale === 'pl' ? feat.labelPl : feat.labelEn}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {feat.note}
                    </p>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {isLive ? 'LIVE_ACTIVATED' : 'DEMO'}
                      {feat.requiresKrazBeforeLive ? ' · KRAZ_REQUIRED' : ''}
                      {feat.activatedAt ? ` · ${formatShortTime(feat.activatedAt)}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canWrite}
                    onClick={() => onToggleFeatureActivation(feat.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border shrink-0 transition-colors ${
                      isLive
                        ? 'border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isLive ? (
                      <ToggleRight className="w-3.5 h-3.5" />
                    ) : (
                      <ToggleLeft className="w-3.5 h-3.5" />
                    )}
                    {isLive ? 'LIVE' : 'DEMO'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Chat Workspace */}
      <div
        className={`grid gap-4 ${
          isDrawer
            ? 'flex-1 min-h-0 px-4 py-3 grid-cols-1'
            : 'grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)] items-start'
        }`}
      >
        {/* Thread Sidebar (hidden in compact drawer, replaced by selector) */}
        {!isDrawer && (
          <aside className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tx(locale, 'Chat Threads', 'Wątki analizy')} ({threads.length})
              </span>
              <button
                type="button"
                onClick={handleCreateNewThread}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800"
              >
                <Plus className="w-3.5 h-3.5" />
                {tx(locale, 'New', 'Nowy')}
              </button>
            </div>
            <div className="space-y-1 max-h-80 overflow-y-auto">
              {threads.map((t) => {
                const active = t.id === activeThread.id;
                return (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-1 px-2.5 py-2 rounded-md text-xs transition-colors ${
                      active
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveThreadId(t.id)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="font-medium truncate">{t.title}</div>
                      <div
                        className={`text-[10px] tabular-nums ${
                          active ? 'text-slate-300 dark:text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {t.messages.length} {tx(locale, 'msgs', 'wiad.')}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(t.id)}
                      className="p-1 opacity-70 hover:opacity-100 shrink-0"
                      aria-label="Delete thread"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Direct Agent Edit Dispatch Box */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Wrench className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                {tx(locale, 'Direct Agent Edit', 'Szybkie polecenie do agenta')}
              </div>
              <select
                value={quickAgentId}
                onChange={(e) => setQuickAgentId(e.target.value as GlobalAgentId)}
                className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {globalNetwork.agents.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.codeName}
                  </option>
                ))}
              </select>
              <select
                value={quickEntity}
                onChange={(e) => setQuickEntity(e.target.value as EntityScope)}
                className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="all">{tx(locale, 'All Entities', 'Wszystkie podmioty')}</option>
                {entities.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.name}
                  </option>
                ))}
              </select>
              <textarea
                rows={2}
                value={quickInstruction}
                onChange={(e) => setQuickInstruction(e.target.value)}
                placeholder={tx(
                  locale,
                  'Write edit or query directly for this agent…',
                  'Wpisz zmianę / zapytanie bezpośrednio dla agenta…',
                )}
                className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={!canWrite || !quickInstruction.trim()}
                onClick={handleManualDispatch}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                {tx(locale, 'Dispatch to Agent Queue', 'Wyślij zadanie do agenta')}
              </button>
              {quickSuccessNote && (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  {quickSuccessNote}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Conversation Surface */}
        <div
          className={`border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 flex flex-col min-w-0 ${
            isDrawer ? 'h-full min-h-0' : 'min-h-[600px]'
          }`}
        >
          {/* Mode & Routing Toolbar */}
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'chat', pl: 'Rozmowa bez limitu', en: 'Unlimited Chat' },
                  {
                    id: 'structural_analysis',
                    pl: 'Analiza strukturalna',
                    en: 'Structural Analysis',
                  },
                  { id: 'agent_dispatch', pl: 'Edycja do agentów', en: 'Agent Dispatch' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                    mode === tab.id
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {locale === 'pl' ? tab.pl : tab.en}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isDrawer && (
                <button
                  type="button"
                  onClick={handleCreateNewThread}
                  className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  + {tx(locale, 'New', 'Nowy')}
                </button>
              )}
              <select
                value={targetAgentId}
                onChange={(e) => setTargetAgentId(e.target.value as GlobalAgentId | 'auto')}
                aria-label="Target AI agent"
                className="px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white max-w-[230px]"
              >
                <option value="auto">
                  {tx(locale, 'Auto Router (All 34 Agents)', 'Auto Router (34 agentów)')}
                </option>
                {globalNetwork.agents.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.codeName}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSearchGrounding}
                  onChange={(e) => setUseSearchGrounding(e.target.checked)}
                />
                Google Search
              </label>
            </div>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {activeThread.messages.length === 0 && (
              <div className="py-8 text-center max-w-xl mx-auto space-y-4">
                <Bot className="w-8 h-8 text-blue-700 dark:text-blue-400 mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tx(
                      locale,
                      'Start an unlimited conversation with MTC Command AI',
                      'Rozpocznij rozmowę i analizę strukturalną z MTC Command AI',
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {tx(
                      locale,
                      'Ask structural questions across all 8 apps, inform AI which functions are activated in real life vs demo, or instruct AI to dispatch edit requests to any of the 34 ecosystem agents.',
                      'Pisz bez limitu, pytaj o architekturę 8 aplikacji, wskaż które funkcje uruchamiasz w rzeczywistości (poza DEMO) i wydawaj polecenia edycji wybranym agentom ekosystemu.',
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp.label}
                      type="button"
                      disabled={busy || !canWrite}
                      onClick={() => void handleSendMessage(qp.text, qp.mode)}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                    >
                      <Sparkles className="w-3 h-3 inline mr-1.5 text-blue-700 dark:text-blue-400" />
                      {qp.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeThread.messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[85%] rounded-lg px-4 py-3 text-xs leading-relaxed space-y-2 border ${
                      isUser
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-slate-50 dark:bg-slate-950/70 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono ${
                        isUser ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <span>
                        {isUser ? session.label : msg.model || 'MTC Command AI'}
                        {msg.targetAgentId && msg.targetAgentId !== 'auto'
                          ? ` → ${msg.targetAgentId}`
                          : ''}
                        {msg.grounded ? ' · Google Search' : ''}
                      </span>
                      <span className="tabular-nums">{formatShortTime(msg.timestamp)}</span>
                    </div>

                    <div className="whitespace-pre-wrap break-words font-sans text-xs sm:text-[13px]">
                      {msg.text}
                    </div>

                    {/* Grounding sources */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {tx(locale, 'Verified Web Sources:', 'Źródła internetowe:')}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {msg.sources.map((src, idx) => (
                            <a
                              key={`${src.uri}-${idx}`}
                              href={src.uri}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              {src.title || src.uri}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Actionable directives parsed from AI reply */}
                    {msg.proposedActions && msg.proposedActions.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          {tx(
                            locale,
                            'Proposed Agent Edits / Feature Switches:',
                            'Polecenia do agentów / aktywacji:',
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {msg.proposedActions.map((act) => (
                            <button
                              key={act.id}
                              type="button"
                              disabled={!canWrite || act.status === 'executed'}
                              onClick={() => handleExecuteMessageAction(msg.id, act)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors ${
                                act.status === 'executed'
                                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                                  : 'border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30'
                              }`}
                            >
                              {act.status === 'executed' ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <ArrowRight className="w-3 h-3" />
                              )}
                              <span>
                                {act.kind === 'agent_edit'
                                  ? `${tx(locale, 'Send to', 'Przekaż do')} ${act.targetAgentId}: `
                                  : `${tx(locale, 'Toggle', 'Zmień status')} ${act.featureId}: `}
                                {act.summary}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {busy && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 px-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700 dark:text-blue-400" />
                {tx(
                  locale,
                  'MTC Command AI is analyzing ecosystem context…',
                  'MTC Command AI analizuje strukturę i przygotowuje odpowiedź…',
                )}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-900 dark:text-red-200 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-700 dark:text-red-400 mt-0.5" />
                  <span className="break-words">{errorMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={handleRunOfflineStructuralAudit}
                  className="px-2.5 py-1 rounded border border-red-300 dark:border-red-700 font-medium hover:bg-red-100 dark:hover:bg-red-900/40 whitespace-nowrap"
                >
                  {tx(locale, 'Run Offline Structural Audit', 'Uruchom lokalny audyt offline')}
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
            <div className="flex gap-2">
              <textarea
                rows={isDrawer ? 2 : 3}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                disabled={!canWrite}
                placeholder={tx(
                  locale,
                  'Write unlimited prompts, structural questions, real-world activations, or instructions to forward to specific agents… (Enter to send)',
                  'Pisz bez limitu: zadaj pytanie o strukturę, wskaż która funkcja jest aktywna w rzeczywistości lub wydaj polecenie wybranemu agentowi… (Enter wysyła)',
                )}
                className="flex-1 px-3 py-2 text-xs sm:text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white resize-none"
              />
              <button
                type="button"
                disabled={busy || !canWrite || !inputText.trim()}
                onClick={() => void handleSendMessage()}
                className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 disabled:opacity-50 inline-flex items-center gap-1.5 self-end shrink-0"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {tx(locale, 'Send', 'Wyślij')}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {tx(
                  locale,
                  'Shift+Enter = new line · Human authorization required before executing live financial/legal actions.',
                  'Shift+Enter = nowa linia · Każdą zmianę u agenta zatwierdzasz ręcznie przed wykonaniem.',
                )}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                {activeThread.messages.length} {tx(locale, 'messages in thread', 'wiadomości w wątku')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
