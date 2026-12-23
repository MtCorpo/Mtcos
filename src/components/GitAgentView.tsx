import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  History,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Send,
  Server,
  ShieldCheck,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  executeGitAction,
  fetchGitStatus,
  inspectGitHubProfile,
  invokeGitAgentChat,
  type GitHubInspectResponse,
} from '../lib/aiClient';
import { FreeHostingAgentPanel } from './FreeHostingAgentPanel';
import { formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  GitAgentActionKind,
  GitChatMessage,
  GitProposedAction,
  GitWorkspaceStatus,
  Locale,
} from '../types/mtc';

interface GitAgentViewProps {
  locale: Locale;
  session: ActiveSession;
  messages: GitChatMessage[];
  onSaveMessages: (messages: GitChatMessage[]) => void;
  onLogGitAudit: (action: string, reason: string, outcome: 'ALLOW' | 'DENY') => void;
}

type RepoPanelTab = 'github' | 'changes' | 'branches' | 'history';

const ALLOWED_ACTION_KINDS = new Set<GitAgentActionKind>([
  'init_repo',
  'stage_all',
  'stage_files',
  'unstage_all',
  'commit',
  'create_branch',
  'switch_branch',
  'set_remote',
  'diff_stat',
  'scan_secrets',
  'configure_github_hosting',
  'connect_mtcjodgn_repo',
  'deploy_hosting_all_apps',
]);

function parseGitActions(rawText: string): {
  cleanText: string;
  actions: GitProposedAction[];
} {
  const actions: GitProposedAction[] = [];
  const regex = /\[\[GIT_ACTION\|([^|\]]+)\|([^|\]]*)\|([^\]]+)\]\]/g;
  let match: RegExpExecArray | null = regex.exec(rawText);
  while (match) {
    const kindRaw = match[1].trim() as GitAgentActionKind;
    const param = match[2].trim();
    const label = match[3].trim();
    if (ALLOWED_ACTION_KINDS.has(kindRaw)) {
      actions.push({
        id: `ga-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        action: kindRaw,
        param,
        label,
        status: 'suggested',
      });
    }
    match = regex.exec(rawText);
  }
  const cleanText = rawText
    .replace(/\[\[GIT_ACTION\|[^\]]+\]\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { cleanText, actions };
}

export function GitAgentView({
  locale,
  session,
  messages,
  onSaveMessages,
  onLogGitAudit,
}: GitAgentViewProps) {
  const canWrite = hasModulePermission(session, 'git-agent', 'write');

  const [status, setStatus] = useState<GitWorkspaceStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [lastCommandOutput, setLastCommandOutput] = useState<{
    ok: boolean;
    command: string;
    summary: string;
    stdout: string;
  } | null>(null);

  const [agentMode, setAgentMode] = useState<'git' | 'hosting'>('git');
  const [repoTab, setRepoTab] = useState<RepoPanelTab>('github');
  const [commitMessage, setCommitMessage] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [remoteUrlInput, setRemoteUrlInput] = useState('');
  const [copiedCmd, setCopiedCmd] = useState(false);

  // GitHub profile & hosting inspector state
  const [ghOwner, setGhOwner] = useState('mtcJODGN');
  const [ghRepo, setGhRepo] = useState('Dillocrocodillo');
  const [ghInspectBusy, setGhInspectBusy] = useState(false);
  const [ghInspectError, setGhInspectError] = useState<string | null>(null);
  const [ghInspectResult, setGhInspectResult] = useState<GitHubInspectResponse | null>(null);

  // AI Chat state
  const [draftInput, setDraftInput] = useState('');
  const [workspaceNote, setWorkspaceNote] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [editableParams, setEditableParams] = useState<Record<string, string>>({});
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const handleInspectGitHub = useCallback(
    async (ownerOverride?: string, repoOverride?: string) => {
      const targetOwner = (ownerOverride ?? ghOwner).trim() || 'mtcJODGN';
      const targetRepo = (repoOverride ?? ghRepo).trim() || 'Dillocrocodillo';
      setGhInspectBusy(true);
      setGhInspectError(null);
      try {
        const res = await inspectGitHubProfile(targetOwner, targetRepo);
        setGhInspectResult(res);
      } catch (err: unknown) {
        setGhInspectError(err instanceof Error ? err.message : 'GitHub check failed.');
      } finally {
        setGhInspectBusy(false);
      }
    },
    [ghOwner, ghRepo],
  );

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const next = await fetchGitStatus();
      setStatus(next);
      const origin = next.remotes.find((r) => r.name === 'origin');
      if (origin && !remoteUrlInput) {
        setRemoteUrlInput(origin.url);
      }
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : 'Unable to fetch Git status.');
    } finally {
      setStatusLoading(false);
    }
  }, [remoteUrlInput]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const effectiveMessages = useMemo<GitChatMessage[]>(() => {
    if (messages.length > 0) return messages;
    return [
      {
        id: 'git-welcome-1',
        role: 'model',
        model: 'MTC_GIT_AGENT',
        text:
          locale === 'pl'
            ? 'Cześć! Jestem Twoim Agentem Obsługi Git w MTC OS. Napisz normalnym językiem, co chcesz zrobić z kodem lub repozytorium (np. „Sprawdź stan repo”, „Zainicjuj git i zabezpiecz klucze”, „Zaproponuj commit ze zmian”, „Jak wysłać projekt na GitHuba?”).\n\nOd razu widzę pliki i konfigurację `.gitignore` w Twoim projekcie, a pod odpowiedzią podam Ci gotowe przyciski „Wykonaj w repo”, żebyś nie musiał ręcznie wpisywać komend.'
            : 'Hi! I am your MTC OS Git Operations AI Agent. Write in plain language what you want to do in the repository (e.g. "Check repo status", "Initialize git and guard secrets", "Propose a commit for current changes", "How do I connect GitHub?"). I inspect live workspace files and give you 1-click actions right inside the chat.',
        createdAt: new Date().toISOString(),
        actions: status && !status.initialized
          ? [
              {
                id: 'welcome-init',
                action: 'init_repo',
                param: 'main',
                label: tx(locale, 'Initialize Git (main)', 'Zainicjuj repozytorium Git (main)'),
                status: 'suggested',
              },
              {
                id: 'welcome-scan',
                action: 'scan_secrets',
                param: 'workspace',
                label: tx(locale, 'Audit .gitignore & secrets', 'Sprawdź ochronę .gitignore'),
                status: 'suggested',
              },
            ]
          : undefined,
      },
    ];
  }, [messages, locale, status]);

  const runRepoOperation = async (
    action: GitAgentActionKind,
    param: string,
    busyKey: string,
    linkedChatMessageId?: string,
    linkedActionId?: string,
  ) => {
    if (!canWrite) {
      onLogGitAudit(`Blocked git ${action}`, 'Active RBAC code lacks write rank on git-agent', 'DENY');
      return;
    }
    setActionBusyKey(busyKey);
    setStatusError(null);
    try {
      const payload: Parameters<typeof executeGitAction>[0] = { action };
      if (action === 'commit') payload.message = param;
      if (action === 'create_branch' || action === 'switch_branch' || action === 'init_repo') {
        payload.branchName = param;
      }
      if (action === 'set_remote') {
        payload.remoteName = 'origin';
        payload.remoteUrl = param;
      }
      if (action === 'connect_mtcjodgn_repo') {
        payload.remoteUrl = param;
      }

      const res = await executeGitAction(payload);
      setStatus(res.status);
      setLastCommandOutput({
        ok: res.ok,
        command: res.commandPreview,
        summary: res.summary,
        stdout: [res.stdout, res.stderr].filter(Boolean).join('\n'),
      });
      onLogGitAudit(`Git: ${res.commandPreview}`, res.summary, res.ok ? 'ALLOW' : 'DENY');

      if (action === 'commit' && res.ok) setCommitMessage('');
      if (action === 'create_branch' && res.ok) setNewBranchName('');

      if (linkedChatMessageId && linkedActionId) {
        const updated = messages.map((m) =>
          m.id !== linkedChatMessageId || !m.actions
            ? m
            : {
                ...m,
                actions: m.actions.map((a) =>
                  a.id === linkedActionId
                    ? {
                        ...a,
                        param,
                        status: res.ok ? ('executed' as const) : ('failed' as const),
                        resultNote: res.summary,
                      }
                    : a,
                ),
              },
        );
        if (messages.length > 0) {
          onSaveMessages(updated);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Git execution failed.';
      setStatusError(msg);
      if (linkedChatMessageId && linkedActionId && messages.length > 0) {
        onSaveMessages(
          messages.map((m) =>
            m.id !== linkedChatMessageId || !m.actions
              ? m
              : {
                  ...m,
                  actions: m.actions.map((a) =>
                    a.id === linkedActionId
                      ? { ...a, status: 'failed' as const, resultNote: msg }
                      : a,
                  ),
                },
          ),
        );
      }
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleSendChat = async (overrideText?: string) => {
    const prompt = (overrideText ?? draftInput).trim();
    if (!prompt || chatBusy) return;
    if (!canWrite) {
      onLogGitAudit('Blocked Git AI chat prompt', 'RBAC code lacks write permission', 'DENY');
      return;
    }

    const userMsg: GitChatMessage = {
      id: `gmsg-${Date.now().toString(36)}`,
      role: 'user',
      text: prompt,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    onSaveMessages(nextHistory);
    if (!overrideText) setDraftInput('');
    setChatBusy(true);
    setChatError(null);

    try {
      const res = await invokeGitAgentChat({
        messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        locale,
        workspaceNote: workspaceNote.trim() || undefined,
      });
      if (res.status) setStatus(res.status);
      const { cleanText, actions } = parseGitActions(res.text);
      const aiMsg: GitChatMessage = {
        id: `gmsg-${Date.now().toString(36)}-ai`,
        role: 'model',
        text: cleanText || res.text,
        model: res.model,
        actions: actions.length > 0 ? actions : undefined,
        createdAt: res.timestamp,
      };
      onSaveMessages([...nextHistory, aiMsg]);
      onLogGitAudit('Git AI Chat', `Prompt (${prompt.slice(0, 60)})`, 'ALLOW');
      window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : 'Git AI Chat request failed.');
    } finally {
      setChatBusy(false);
    }
  };

  const quickPrompts = [
    {
      label: tx(locale, 'Deploy hosting to ALL apps', 'Wdróż GitHub Hosting do wszystkich aplikacji'),
      prompt:
        'Wdróż pakiet GitHub Hosting (workflow Pages, Dockerfile, apiBase.ts, instrukcje) do wszystkich folderów aplikacji w apps/ i powiedz co mam potem zrobić, żeby zaktualizować repozytoria.',
    },
    {
      label: tx(locale, 'Configure mtcJODGN/Dillocrocodillo', 'Skonfiguruj GitHub dla Dillocrocodillo'),
      prompt:
        'Przeanalizuj gotowość hostingu GitHub Pages + backendu server.ts dla repozytorium https://github.com/mtcJODGN/Dillocrocodillo oraz innych repo w tym profilu. Podaj proste kroki i przyciski do automatycznej konfiguracji plików i podpięcia origin.',
    },
    {
      label: tx(locale, 'What should I do in the repo now?', 'Co mam teraz zrobić w repo?'),
      prompt:
        'Sprawdź aktualny stan repozytorium i plików w prostych słowach. Wytłumacz co teraz najlepiej zrobić krok po kroku i podaj gotowe przyciski.',
    },
    {
      label: tx(locale, 'Init Git & check .gitignore', 'Zainicjuj Git i sprawdź .gitignore'),
      prompt:
        'Sprawdź czy repozytorium Git jest zainicjowane oraz czy .gitignore skutecznie blokuje .env, klucze i node_modules. Przygotuj akcje do kliknięcia.',
    },
    {
      label: tx(locale, 'Propose commit from changes', 'Zaproponuj commit ze zmian'),
      prompt:
        'Przejrzyj aktualnie zmienione lub nowe pliki i zaproponuj czytelny komunikat commita wraz z przyciskami do dodania zmian i zapisania commita.',
    },
  ];

  const originRemote = status?.remotes.find((r) => r.name === 'origin')?.url ?? '';
  const pushPreviewCommand = `git push -u origin ${status?.branch || 'main'}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <GitBranch className="w-6 h-6 text-blue-700 dark:text-blue-400" />
            {tx(locale, 'Git Agent & AI Repo Assistant', 'Agent Obsługi Git & Repozytorium AI')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {status ? (
              <>
                {status.initialized
                  ? `${tx(locale, 'Branch', 'Gałąź')}: ${status.branch ?? 'main'}`
                  : tx(locale, 'Git not initialized yet', 'Repozytorium Git jeszcze niezainicjowane')}{' '}
                · {status.totalChangedCount} {tx(locale, 'changed files', 'zmienionych plików')} ·{' '}
                {status.commits.length} {tx(locale, 'recent commits', 'ostatnich commitów')} ·{' '}
                {status.gitignoreAudit.protectsEnv
                  ? tx(locale, '.env protected by .gitignore', '.env chronione przez .gitignore')
                  : tx(locale, 'Check .gitignore rules', 'Sprawdź reguły .gitignore')}
              </>
            ) : (
              tx(locale, 'Inspecting workspace repository…', 'Skanowanie stanu repozytorium…')
            )}
          </p>
        </div>

        {agentMode === 'git' && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {status && !status.initialized && (
              <button
                type="button"
                disabled={!canWrite || actionBusyKey !== null}
                onClick={() => void runRepoOperation('init_repo', 'main', 'top-init')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
              >
                {actionBusyKey === 'top-init' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                {tx(locale, 'Initialize Git (main)', 'Inicjuj Git (main)')}
              </button>
            )}
            <button
              type="button"
              disabled={!canWrite || actionBusyKey !== null || !status?.initialized}
              onClick={() => void runRepoOperation('scan_secrets', 'workspace', 'top-scan')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              {tx(locale, 'Scan .gitignore & secrets', 'Skanuj .gitignore i klucze')}
            </button>
            <button
              type="button"
              disabled={statusLoading}
              onClick={() => void loadStatus()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
              {tx(locale, 'Refresh repo', 'Odśwież status')}
            </button>
          </div>
        )}
      </div>

      {/* Mode Switcher: Git Agent vs Free Hosting Agent */}
      <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1 gap-1">
        <button
          type="button"
          onClick={() => setAgentMode('git')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
            agentMode === 'git'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          {tx(locale, 'Git & GitHub Agent', 'Agent Git & GitHub')}
        </button>
        <button
          type="button"
          onClick={() => setAgentMode('hosting')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
            agentMode === 'hosting'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          {tx(locale, 'Free Hosting Agent (0 PLN)', 'Agent Hostujący (Plan Darmowy 0 zł)')}
        </button>
      </div>

      {agentMode === 'hosting' ? (
        <FreeHostingAgentPanel
          locale={locale}
          canWrite={canWrite}
          onLogAudit={onLogGitAudit}
        />
      ) : (
        <>

      {/* Warning banner if sensitive files exposed */}
      {status?.gitignoreAudit.exposedSensitiveFiles &&
        status.gitignoreAudit.exposedSensitiveFiles.length > 0 && (
          <div className="p-3.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                {tx(locale, 'Sensitive file warning before commit', 'Uwaga: wykryto wrażliwe pliki przed commitem')}
              </div>
              <div className="mt-0.5 font-mono">
                {status.gitignoreAudit.exposedSensitiveFiles.join(', ')}
              </div>
            </div>
          </div>
        )}

      {/* Last execution feedback strip */}
      {lastCommandOutput && (
        <div
          className={`p-3.5 rounded-lg border text-xs space-y-1.5 ${
            lastCommandOutput.ok
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-950 dark:text-emerald-200'
              : 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium flex items-center gap-1.5">
              {lastCommandOutput.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
              )}
              {lastCommandOutput.summary}
            </span>
            <span className="font-mono text-[11px] opacity-80">{lastCommandOutput.command}</span>
          </div>
          {lastCommandOutput.stdout && (
            <pre className="font-mono text-[11px] bg-white/70 dark:bg-slate-950/60 p-2 rounded border border-slate-200/70 dark:border-slate-800 overflow-x-auto whitespace-pre-wrap">
              {lastCommandOutput.stdout}
            </pre>
          )}
        </div>
      )}

      {statusError && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {statusError}
        </div>
      )}

      {/* Main 2-column Workspace: Left AI Git Chat + Right Live Repo Control */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: EASY CONVERSATIONAL AI GIT CHAT (7 cols) */}
        <section className="xl:col-span-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Bot className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {tx(locale, 'Easy AI Repo Chat (MTC_GIT_AGENT)', 'Łatwy Czat AI z Agentem Git')}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {tx(
                    locale,
                    'Describe what you want in plain words — the agent reads live repo status and gives 1-click actions.',
                    'Napisz zwykłym językiem co zrobić w repo — agent czyta bieżący stan plików i daje gotowe przyciski akcji.',
                  )}
                </p>
              </div>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => onSaveMessages([])}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                {tx(locale, 'Clear', 'Wyczyść')}
              </button>
            )}
          </div>

          {/* Quick 1-click prompts */}
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap gap-1.5">
            {quickPrompts.map((qp) => (
              <button
                key={qp.label}
                type="button"
                disabled={chatBusy || !canWrite}
                onClick={() => void handleSendChat(qp.prompt)}
                className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-700 dark:hover:text-blue-300 transition-colors disabled:opacity-45"
              >
                {qp.label}
              </button>
            ))}
          </div>

          {/* Chat messages */}
          <div className="p-4 space-y-4 max-h-[540px] min-h-[360px] overflow-y-auto">
            {effectiveMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-blue-700 text-white'
                        : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div
                      className={`text-[10px] font-mono mb-1 ${
                        isUser ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {isUser
                        ? session.label
                        : `MTC_GIT_AGENT · ${msg.model ?? 'gemini-4-hydrogen'}`}{' '}
                      · {formatShortTime(msg.createdAt)}
                    </div>
                    {msg.text}
                  </div>

                  {/* Executable 1-click actions suggested by AI */}
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-2 w-full max-w-[92%] space-y-1.5">
                      {msg.actions.map((act) => {
                        const needsParamEdit =
                          act.action === 'commit' ||
                          act.action === 'create_branch' ||
                          act.action === 'switch_branch' ||
                          act.action === 'set_remote' ||
                          act.action === 'connect_mtcjodgn_repo';
                        const paramValue = editableParams[act.id] ?? act.param;
                        const busy = actionBusyKey === act.id;
                        return (
                          <div
                            key={act.id}
                            className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                                <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400">
                                  {act.action}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{act.label}</span>
                              </div>
                              {needsParamEdit && (
                                <input
                                  type="text"
                                  value={paramValue}
                                  disabled={act.status === 'executed'}
                                  onChange={(e) =>
                                    setEditableParams((prev) => ({
                                      ...prev,
                                      [act.id]: e.target.value,
                                    }))
                                  }
                                  className="w-full px-2 py-1 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                                />
                              )}
                              {act.resultNote && (
                                <div
                                  className={`text-[11px] ${
                                    act.status === 'executed'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-red-700 dark:text-red-400'
                                  }`}
                                >
                                  {act.resultNote}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={!canWrite || busy || act.status === 'executed'}
                              onClick={() =>
                                void runRepoOperation(
                                  act.action,
                                  paramValue,
                                  act.id,
                                  messages.some((m) => m.id === msg.id) ? msg.id : undefined,
                                  act.id,
                                )
                              }
                              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                                act.status === 'executed'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                                  : 'bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45'
                              }`}
                            >
                              {busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : act.status === 'executed' ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                              {act.status === 'executed'
                                ? tx(locale, 'Executed', 'Wykonano')
                                : tx(locale, 'Run in repo', 'Wykonaj w repo')}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {chatBusy && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
                {tx(locale, 'Git Agent is inspecting files and replying…', 'Agent Git analizuje repozytorium i pisze odpowiedź…')}
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {chatError && (
            <div className="mx-4 mb-3 p-2.5 rounded border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              {chatError}
            </div>
          )}

          {/* Composer */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/30">
            <input
              type="text"
              value={workspaceNote}
              onChange={(e) => setWorkspaceNote(e.target.value)}
              placeholder={tx(
                locale,
                'Optional goal context (e.g. "Prepare release for mtcwork.ai.studio & Dillo zoo catalog")',
                'Opcjonalny cel prac (np. „Szykuję wersję produkcyjną mtcwork i katalogu ZOO”)',
              )}
              className="w-full px-3 py-1.5 text-[11px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendChat();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={draftInput}
                onChange={(e) => setDraftInput(e.target.value)}
                disabled={!canWrite}
                placeholder={tx(
                  locale,
                  'Write in plain words what the Git agent should do or explain…',
                  'Napisz prosto co agent ma zrobić w repo albo o co zapytać…',
                )}
                className="flex-1 px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <button
                type="submit"
                disabled={!canWrite || chatBusy || !draftInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {tx(locale, 'Ask Git Agent', 'Wyślij')}
              </button>
            </form>
          </div>
        </section>

        {/* RIGHT: LIVE GIT WORKSPACE & REPOSITORY MANAGER (5 cols) */}
        <section className="xl:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center gap-1 overflow-x-auto">
            {(
              [
                {
                  id: 'github',
                  icon: Rocket,
                  pl: `GitHub`,
                  en: `GitHub`,
                },
                {
                  id: 'changes',
                  icon: FileCode2,
                  pl: `Zmiany (${status?.totalChangedCount ?? 0})`,
                  en: `Changes (${status?.totalChangedCount ?? 0})`,
                },
                {
                  id: 'branches',
                  icon: GitBranch,
                  pl: `Gałęzie`,
                  en: `Branches`,
                },
                {
                  id: 'history',
                  icon: History,
                  pl: `Historia`,
                  en: `History`,
                },
              ] as const
            ).map(({ id, icon: Icon, pl, en }) => (
              <button
                key={id}
                type="button"
                onClick={() => setRepoTab(id)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  repoTab === id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {tx(locale, en, pl)}
              </button>
            ))}
          </div>

          {/* Panel Tab 0: GitHub Hosting & Multi-Repo Agent */}
          {repoTab === 'github' && (
            <div className="p-4 space-y-4 text-xs">
              {/* Hosting readiness scorecard */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                    {tx(locale, 'Full-Stack GitHub Readiness', 'Gotowość GitHub Hosting')}
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {status?.githubReadiness.score ?? 0}%
                  </span>
                </div>

                {status?.githubReadiness && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                    <div>
                      {status.githubReadiness.hasPagesWorkflow ? '✓' : '⚠'} Workflow GitHub Pages
                    </div>
                    <div>
                      {status.githubReadiness.pagesDynamicBase ? '✓' : '⚠'} Auto-base (nazwa repo)
                    </div>
                    <div>
                      {status.githubReadiness.pagesHasSpaFallback ? '✓' : '⚠'} 404.html & .nojekyll
                    </div>
                    <div>
                      {status.githubReadiness.pagesPassesApiBase ? '✓' : '⚠'} VITE_API_BASE_URL
                    </div>
                    <div>
                      {status.githubReadiness.hasApiBaseHelper ? '✓' : '⚠'} Helper apiBase.ts
                    </div>
                    <div>
                      {status.githubReadiness.hasDockerfile ? '✓' : '⚠'} Dockerfile (server.ts)
                    </div>
                    <div className="sm:col-span-2 font-mono text-slate-800 dark:text-slate-200">
                      {status.githubReadiness.appsWithHostingBundle >= status.githubReadiness.totalAppFolders &&
                      status.githubReadiness.totalAppFolders > 0
                        ? '✓'
                        : '⚠'}{' '}
                      {tx(locale, 'App folders with hosting bundle', 'Foldery aplikacji z pakietem')}:{' '}
                      {status.githubReadiness.appsWithHostingBundle}/{status.githubReadiness.totalAppFolders}
                    </div>
                  </div>
                )}

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={!canWrite || actionBusyKey !== null}
                    onClick={() =>
                      void runRepoOperation('deploy_hosting_all_apps', 'all', 'gh-deploy-all')
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
                  >
                    {actionBusyKey === 'gh-deploy-all' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Rocket className="w-3.5 h-3.5" />
                    )}
                    {tx(
                      locale,
                      `Deploy to all apps (${status?.githubReadiness.totalAppFolders ?? 0})`,
                      `Wdróż do wszystkich aplikacji (${status?.githubReadiness.totalAppFolders ?? 0})`,
                    )}
                  </button>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!canWrite || actionBusyKey !== null}
                      onClick={() =>
                        void runRepoOperation('configure_github_hosting', 'all', 'gh-scaffold')
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                    >
                      {actionBusyKey === 'gh-scaffold' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Rocket className="w-3.5 h-3.5" />
                      )}
                      {tx(locale, 'Root Config', 'Konfiguruj główny')}
                    </button>
                    <button
                      type="button"
                      disabled={!canWrite || actionBusyKey !== null}
                      onClick={() =>
                        void runRepoOperation(
                          'connect_mtcjodgn_repo',
                          `${ghOwner.trim() || 'mtcJODGN'}/${ghRepo.trim() || 'Dillocrocodillo'}`,
                          'gh-connect',
                        )
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                    >
                      {actionBusyKey === 'gh-connect' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Globe className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      )}
                      {tx(locale, 'Connect origin', 'Podepnij origin')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Live GitHub Profile Scanner */}
              <div className="space-y-2.5">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center justify-between">
                  <span>{tx(locale, 'GitHub Profile Inspector', 'Skaner profilu GitHub')}</span>
                  <a
                    href={`https://github.com/${encodeURIComponent(ghOwner.trim() || 'mtcJODGN')}/${encodeURIComponent(ghRepo.trim() || 'Dillocrocodillo')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-normal text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    GitHub <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={ghOwner}
                    onChange={(e) => setGhOwner(e.target.value)}
                    placeholder="mtcJODGN"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                  />
                  <input
                    type="text"
                    value={ghRepo}
                    onChange={(e) => setGhRepo(e.target.value)}
                    placeholder="Dillocrocodillo"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                  />
                </div>
                <button
                  type="button"
                  disabled={ghInspectBusy}
                  onClick={() => void handleInspectGitHub()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                >
                  {ghInspectBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  {tx(locale, 'Scan GitHub Profile & Repos', 'Skanuj profil i repozytoria GitHub')}
                </button>

                {ghInspectError && (
                  <div className="p-2.5 rounded border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-[11px] text-red-700 dark:text-red-300">
                    {ghInspectError}
                  </div>
                )}

                {ghInspectResult && (
                  <div className="space-y-2.5">
                    <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-1 text-[11px]">
                      <div className="font-mono text-slate-600 dark:text-slate-300 break-all">
                        Pages URL: {ghInspectResult.expectedPagesUrl}
                      </div>
                      {ghInspectResult.targetRepo ? (
                        <div className="text-emerald-700 dark:text-emerald-400">
                          ✓ {ghInspectResult.targetRepo.fullName} ({ghInspectResult.targetRepo.defaultBranch}) ·{' '}
                          {ghInspectResult.targetRepo.hasPages
                            ? tx(locale, 'Pages active', 'Pages aktywne')
                            : tx(locale, 'Enable Pages in Settings', 'Włącz Pages w Settings')}
                        </div>
                      ) : ghInspectResult.warning ? (
                        <div className="text-amber-700 dark:text-amber-400">
                          {ghInspectResult.warning}
                        </div>
                      ) : null}
                    </div>

                    {ghInspectResult.repos.length > 0 && (
                      <div className="border border-slate-200 dark:border-slate-800 rounded-md divide-y divide-slate-200 dark:divide-slate-800 max-h-[210px] overflow-y-auto">
                        {ghInspectResult.repos.map((r) => (
                          <div
                            key={r.fullName}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-medium text-slate-900 dark:text-white truncate">
                                {r.name}
                              </div>
                              <div className="text-slate-500 truncate">
                                {r.hasPages ? 'Pages ON' : 'Pages OFF'} · {r.defaultBranch}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!canWrite || actionBusyKey !== null}
                              onClick={() => {
                                setGhRepo(r.name);
                                void runRepoOperation('connect_mtcjodgn_repo', r.fullName, `repo-${r.name}`);
                              }}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                            >
                              {tx(locale, 'Use', 'Podepnij')}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Panel Tab 1: Changes & Commit */}
          {repoTab === 'changes' && (
            <div className="p-4 space-y-4">
              {!status?.initialized ? (
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-3 text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {tx(locale, 'Repository is not initialized yet', 'Repozytorium nie jest jeszcze zainicjowane')}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {tx(
                      locale,
                      'Click below to run git init on branch main and verify that .env secrets and node_modules are ignored cleanly.',
                      'Kliknij poniżej, aby utworzyć lokalne repozytorium Git (gałąź main) i upewnić się, że .gitignore blokuje klucze .env oraz node_modules.',
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={!canWrite || actionBusyKey !== null}
                    onClick={() => void runRepoOperation('init_repo', 'main', 'panel-init')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {tx(locale, 'Initialize Git now', 'Zainicjuj Git teraz')}
                  </button>
                </div>
              ) : (
                <>
                  {/* Quick Stage / Unstage */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      staged: {status.staged.length} · mod: {status.unstaged.length} · new:{' '}
                      {status.untracked.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!canWrite || actionBusyKey !== null || status.totalChangedCount === 0}
                        onClick={() => void runRepoOperation('stage_all', 'all', 'panel-stage')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                      >
                        <Plus className="w-3 h-3" />
                        {tx(locale, 'Stage all', 'Dodaj wszystko (add -A)')}
                      </button>
                      {status.staged.length > 0 && (
                        <button
                          type="button"
                          disabled={!canWrite || actionBusyKey !== null}
                          onClick={() => void runRepoOperation('unstage_all', 'all', 'panel-unstage')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                        >
                          <Undo2 className="w-3 h-3" />
                          {tx(locale, 'Unstage', 'Wycofaj stage')}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Commit box */}
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-2.5 text-xs">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-500">
                        {tx(locale, 'Commit message (e.g. feat: add git agent chat)', 'Opis zmian (Commit message)')}
                      </span>
                      <input
                        type="text"
                        value={commitMessage}
                        onChange={(e) => setCommitMessage(e.target.value)}
                        placeholder="np. feat: aktualizacja modułów MTC OS"
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={
                        !canWrite ||
                        actionBusyKey !== null ||
                        !commitMessage.trim() ||
                        status.totalChangedCount === 0
                      }
                      onClick={() =>
                        void runRepoOperation('commit', commitMessage.trim(), 'panel-commit')
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
                    >
                      <GitCommitHorizontal className="w-3.5 h-3.5" />
                      {tx(locale, 'Commit changes', 'Zapisz Commit')}
                    </button>
                  </div>

                  {/* Changed files list */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-md divide-y divide-slate-200 dark:divide-slate-800 max-h-[280px] overflow-y-auto text-xs font-mono">
                    {status.totalChangedCount === 0 ? (
                      <div className="p-4 text-center font-sans text-slate-500">
                        {tx(locale, 'Working tree is clean — nothing pending.', 'Czyste drzewo robocze — brak niezatwierdzonych zmian.')}
                      </div>
                    ) : (
                      [...status.staged, ...status.unstaged, ...status.untracked].map((f, idx) => (
                        <div
                          key={`${f.area}-${f.path}-${idx}`}
                          className="px-3 py-1.5 flex items-center justify-between gap-2"
                        >
                          <span className="truncate text-slate-800 dark:text-slate-200">{f.path}</span>
                          <span
                            className={`text-[11px] shrink-0 ${
                              f.area === 'staged'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : f.area === 'unstaged'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-500'
                            }`}
                          >
                            {f.area} ({f.statusCode})
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Panel Tab 2: Branches & GitHub Remote */}
          {repoTab === 'branches' && (
            <div className="p-4 space-y-4 text-xs">
              <div className="space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-blue-700" />
                  {tx(locale, 'Active & Local Branches', 'Gałęzie (Branches)')}
                </div>
                {status?.initialized && status.branches.length > 0 ? (
                  <div className="space-y-1.5">
                    {status.branches.map((b) => {
                      const isCurrent = b === status.branch;
                      return (
                        <div
                          key={b}
                          className="px-3 py-2 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                        >
                          <span className="font-mono font-medium text-slate-900 dark:text-white">
                            {b}
                          </span>
                          {isCurrent ? (
                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              {tx(locale, 'active', 'aktywna')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canWrite || actionBusyKey !== null}
                              onClick={() => void runRepoOperation('switch_branch', b, `sw-${b}`)}
                              className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              {tx(locale, 'Switch', 'Przełącz')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-slate-500">
                    {tx(locale, 'Initialize Git first to manage branches.', 'Najpierw zainicjuj Git, aby zarządzać gałęziami.')}
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    disabled={!status?.initialized}
                    placeholder="np. feature/nowy-modul"
                    className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                  <button
                    type="button"
                    disabled={!canWrite || !status?.initialized || !newBranchName.trim()}
                    onClick={() =>
                      void runRepoOperation('create_branch', newBranchName.trim(), 'panel-branch')
                    }
                    className="px-3 py-1.5 font-medium rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                  >
                    {tx(locale, 'Create', 'Utwórz')}
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-700" />
                  {tx(locale, 'GitHub Remote (origin)', 'Połączenie z GitHub (origin)')}
                </div>
                {originRemote && (
                  <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 break-all">
                    origin → {originRemote}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={remoteUrlInput}
                    onChange={(e) => setRemoteUrlInput(e.target.value)}
                    disabled={!status?.initialized}
                    placeholder="https://github.com/mtcJODGN/Dillocrocodillo.git"
                    className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={!canWrite || !status?.initialized || !remoteUrlInput.trim()}
                    onClick={() =>
                      void runRepoOperation('set_remote', remoteUrlInput.trim(), 'panel-remote')
                    }
                    className="px-3 py-1.5 font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                  >
                    {tx(locale, 'Save', 'Zapisz')}
                  </button>
                </div>

                <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <code className="text-[11px] font-mono text-slate-700 dark:text-slate-300 truncate">
                    {pushPreviewCommand}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(pushPreviewCommand);
                      setCopiedCmd(true);
                      window.setTimeout(() => setCopiedCmd(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-900 shrink-0"
                  >
                    {copiedCmd ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {tx(locale, 'Copy push', 'Kopiuj push')}
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {tx(locale, '.gitignore Protection Checklist', 'Ochrona .gitignore')}
                </div>
                <div>
                  {status?.gitignoreAudit.protectsEnv ? '✓' : '⚠'}{' '}
                  {tx(locale, '.env* secrets excluded', 'Sekrety .env* wykluczone')}
                </div>
                <div>
                  {status?.gitignoreAudit.protectsNodeModules ? '✓' : '⚠'}{' '}
                  {tx(locale, 'node_modules/ excluded', 'node_modules/ wykluczone')}
                </div>
                <div>
                  {status?.gitignoreAudit.protectsDist ? '✓' : '⚠'}{' '}
                  {tx(locale, 'dist/ build output excluded', 'Folder dist/ wykluczony')}
                </div>
              </div>
            </div>
          )}

          {/* Panel Tab 3: Commit History */}
          {repoTab === 'history' && (
            <div className="p-4">
              {!status?.initialized || status.commits.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {tx(
                    locale,
                    'No commits recorded yet. Make your first commit via AI chat or Changes tab.',
                    'Brak zapisanych commitów. Utwórz pierwszy commit przez czat AI lub zakładkę Zmiany.',
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md max-h-[420px] overflow-y-auto">
                  {status.commits.map((c) => (
                    <div key={c.hash} className="p-3 space-y-1 text-xs">
                      <div className="font-medium text-slate-900 dark:text-white">{c.subject}</div>
                      <div className="text-[11px] font-mono text-slate-500 flex items-center gap-2 tabular-nums">
                        <span className="text-blue-700 dark:text-blue-400">{c.shortHash}</span>
                        <span>·</span>
                        <span>{c.author}</span>
                        <span>·</span>
                        <span>{c.date}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
        </>
      )}
    </div>
  );
}
