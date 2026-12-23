import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Send,
  Server,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  fetchFreeHostingStatus,
  generateFreeHostingConfigs,
  invokeHostingAgentChat,
  type FreeHostingProviderId,
  type FreeHostingStatusReport,
} from '../lib/aiClient';
import { tx } from '../lib/i18n';
import type { Locale } from '../types/mtc';

interface FreeHostingAgentPanelProps {
  locale: Locale;
  canWrite: boolean;
  onLogAudit: (action: string, reason: string, outcome: 'ALLOW' | 'DENY') => void;
}

interface CustomSiteEntry {
  id: string;
  name: string;
  domain: string;
  repoSlug: string;
  kind: 'static' | 'spa-api' | 'shop';
  recommendedProvider: FreeHostingProviderId;
  createdAt: string;
}

interface HostingChatAction {
  id: string;
  kind: 'generate_all' | 'generate_app' | 'generate_render';
  param: string;
  label: string;
}

interface HostingChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  actions?: HostingChatAction[];
}

const CUSTOM_SITES_STORAGE_KEY = 'mtc_os_free_hosting_custom_sites_v1';

function loadCustomSites(): CustomSiteEntry[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CustomSiteEntry[]) : [];
  } catch {
    return [];
  }
}

function parseHostActions(rawText: string): {
  cleanText: string;
  actions: HostingChatAction[];
} {
  const actions: HostingChatAction[] = [];
  const regex = /\[\[HOST_ACTION\|([^|\]]+)\|([^|\]]*)\|([^\]]+)\]\]/g;
  let match: RegExpExecArray | null = regex.exec(rawText);
  while (match) {
    const kindRaw = match[1].trim();
    const param = match[2].trim();
    const label = match[3].trim();
    if (
      kindRaw === 'generate_all' ||
      kindRaw === 'generate_app' ||
      kindRaw === 'generate_render'
    ) {
      actions.push({
        id: `ha-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind: kindRaw,
        param: param || 'all',
        label,
      });
    }
    match = regex.exec(rawText);
  }
  const cleanText = rawText
    .replace(/\[\[HOST_ACTION\|[^\]]+\]\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { cleanText, actions };
}

function recommendProviderForKind(kind: CustomSiteEntry['kind']): FreeHostingProviderId {
  if (kind === 'shop' || kind === 'spa-api') return 'cloudflare-pages';
  return 'cloudflare-pages';
}

export function FreeHostingAgentPanel({
  locale,
  canWrite,
  onLogAudit,
}: FreeHostingAgentPanelProps) {
  const [report, setReport] = useState<FreeHostingStatusReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [selectedProviderBySlug, setSelectedProviderBySlug] = useState<
    Record<string, FreeHostingProviderId>
  >({});

  // Custom site planner persisted in localStorage
  const [customSites, setCustomSites] = useState<CustomSiteEntry[]>(() => loadCustomSites());
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteDomain, setNewSiteDomain] = useState('');
  const [newSiteKind, setNewSiteKind] = useState<CustomSiteEntry['kind']>('static');

  // AI Hosting Advisor chat
  const [chatMessages, setChatMessages] = useState<HostingChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFreeHostingStatus();
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się pobrać statusu hostingu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_SITES_STORAGE_KEY, JSON.stringify(customSites));
    } catch {
      // ignore storage quota errors
    }
  }, [customSites]);

  const copyText = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const runGenerate = async (
    targetSlug: string,
    providers: FreeHostingProviderId[] | undefined,
    key: string,
  ) => {
    if (!canWrite) {
      onLogAudit('Blocked free hosting generate', 'Missing write rank on git-agent', 'DENY');
      setError(
        tx(
          locale,
          'Active RBAC code lacks write permission.',
          'Aktywny kod dostępu nie ma uprawnień zapisu.',
        ),
      );
      return;
    }
    setBusyKey(key);
    setError(null);
    setBanner(null);
    try {
      const res = await generateFreeHostingConfigs({ targetSlug, providers });
      setReport(res.status);
      setBanner(
        tx(
          locale,
          `Generated ${res.filesWritten} free-hosting config files across ${res.updatedApps} app(s).`,
          `Wygenerowano ${res.filesWritten} plików darmowego hostingu dla ${res.updatedApps} aplikacji (indeks: ${res.indexFile}).`,
        ),
      );
      onLogAudit(
        `Free hosting generated (${targetSlug})`,
        `${res.filesWritten} files across ${res.updatedApps} apps`,
        'ALLOW',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd generowania konfiguracji.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddCustomSite = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newSiteName.trim();
    if (!cleanName) return;
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'moja-strona';
    const entry: CustomSiteEntry = {
      id: `cs-${Date.now().toString(36)}`,
      name: cleanName,
      domain: newSiteDomain.trim(),
      repoSlug: slug,
      kind: newSiteKind,
      recommendedProvider: recommendProviderForKind(newSiteKind),
      createdAt: new Date().toISOString(),
    };
    setCustomSites((prev) => [entry, ...prev]);
    setNewSiteName('');
    setNewSiteDomain('');
    setNewSiteKind('static');
  };

  const handleSendChat = async (presetText?: string) => {
    const prompt = (presetText ?? chatInput).trim();
    if (!prompt || chatBusy) return;
    const nextUserMsg: HostingChatMessage = {
      id: `hu-${Date.now().toString(36)}`,
      role: 'user',
      text: prompt,
    };
    const nextHistory = [...chatMessages, nextUserMsg];
    setChatMessages(nextHistory);
    if (!presetText) setChatInput('');
    setChatBusy(true);
    setError(null);

    try {
      const customSitesNote =
        customSites.length > 0
          ? customSites
              .map(
                (s) =>
                  `- ${s.name} (typ: ${s.kind}, domena: ${s.domain || 'brak'}, sugerowany: ${s.recommendedProvider})`,
              )
              .join('\n')
          : '';
      const res = await invokeHostingAgentChat({
        messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        locale,
        customSitesNote,
      });
      setReport(res.status);
      const { cleanText, actions } = parseHostActions(res.text);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `hm-${Date.now().toString(36)}`,
          role: 'model',
          text: cleanText,
          actions,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd rozmowy z Agentem Hostującym.');
    } finally {
      setChatBusy(false);
    }
  };

  const quickPrompts = [
    tx(
      locale,
      'Which free hosting is best for all 18 sites?',
      'Który darmowy hosting jest najlepszy dla naszych 18 stron i sklepów?',
    ),
    tx(
      locale,
      'How do I connect a free Render backend to Cloudflare Pages?',
      'Jak połączyć darmowy backend Render (server.ts) ze stroną na Cloudflare Pages?',
    ),
    tx(
      locale,
      'Generate full zero-cost config for all apps',
      'Wygeneruj gotowy pakiet darmowego hostingu (0 zł) dla wszystkich 18 aplikacji.',
    ),
  ];

  const getSelectedProvider = (slug: string): FreeHostingProviderId =>
    selectedProviderBySlug[slug] ?? 'cloudflare-pages';

  return (
    <div className="space-y-5">
      {/* Top action bar */}
      <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            {tx(
              locale,
              'Free Hosting Agent (0 PLN Multi-Provider)',
              'Agent Hostujący — Publikacja Stron w Planie Darmowym (0 zł)',
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {report
              ? tx(
                  locale,
                  `${report.appsFullyConfigured}/${report.totalApps} apps have full multi-provider configs (Cloudflare Pages, GitHub Pages, Firebase, Netlify, Vercel, Render).`,
                  `${report.appsFullyConfigured}/${report.totalApps} aplikacji ma pełny pakiet plików pod darmowe hostingi (Cloudflare Pages, GitHub Pages, Firebase, Netlify, Vercel, Render).`,
                )
              : tx(locale, 'Scanning app hosting readiness…', 'Skanowanie gotowości aplikacji…')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!canWrite || busyKey !== null}
            onClick={() => void runGenerate('all', undefined, 'gen-all')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
          >
            {busyKey === 'gen-all' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Rocket className="w-3.5 h-3.5" />
            )}
            {tx(
              locale,
              `Generate 0 PLN bundle (${report?.totalApps ?? 18})`,
              `Wygeneruj pakiet 0 zł dla wszystkich (${report?.totalApps ?? 18})`,
            )}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadStatus()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {tx(locale, 'Refresh', 'Odśwież')}
          </button>
        </div>
      </div>

      {banner && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <span>{banner}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Free Provider Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {(report?.providers ?? []).map((p) => (
          <div
            key={p.id}
            className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-3"
          >
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  {p.role === 'backend' ? (
                    <Server className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  ) : (
                    <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {p.name}
                </h3>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 shrink-0">
                  {p.costLabelPl}
                </span>
              </div>
              <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {p.bandwidthLabelPl}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{p.bestForPl}</p>
              <p className="text-[11px] text-amber-700 dark:text-amber-400">{p.commercialNotePl}</p>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-mono text-slate-500 dark:text-slate-400 truncate">
                {p.configFiles.join(', ')}
              </span>
              <a
                href={p.signupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline shrink-0"
              >
                {tx(locale, 'Open', 'Otwórz')}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Main 2-column grid: AI Hosting Chat + Custom Site Planner */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* AI Hosting Advisor Chat */}
        <section className="xl:col-span-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bot className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {tx(locale, 'Hosting Advisor AI (MTC_HOSTING_AGENT)', 'Doradca Hostingu AI (MTC_HOSTING_AGENT)')}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {tx(
                    locale,
                    'Ask how to host any site free — get concrete steps & 1-click config actions.',
                    'Zapytaj jak opublikować dowolną stronę za 0 zł — dostaniesz plan i gotowe przyciski.',
                  )}
                </p>
              </div>
            </div>
            {chatMessages.length > 0 && (
              <button
                type="button"
                onClick={() => setChatMessages([])}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Trash2 className="w-3 h-3" />
                {tx(locale, 'Clear', 'Wyczyść')}
              </button>
            )}
          </div>

          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap gap-1.5">
            {quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={chatBusy}
                onClick={() => void handleSendChat(qp)}
                className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors disabled:opacity-45"
              >
                {qp}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-3 min-h-[240px] max-h-[420px] overflow-y-auto">
            {chatMessages.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-2 py-6 text-center">
                <Wand2 className="w-5 h-5 mx-auto text-emerald-600 dark:text-emerald-400 opacity-80" />
                <p>
                  {tx(
                    locale,
                    'Pick a quick prompt above or describe the site you want to publish for free.',
                    'Wybierz szybkie pytanie powyżej albo opisz stronę, którą chcesz opublikować za darmo.',
                  )}
                </p>
              </div>
            ) : (
              chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3 rounded-lg text-xs whitespace-pre-wrap leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-slate-900 dark:text-slate-100 ml-8'
                      : 'bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 mr-4'
                  }`}
                >
                  <div>{msg.text}</div>
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                      {msg.actions.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          disabled={!canWrite || busyKey !== null}
                          onClick={() => {
                            if (act.kind === 'generate_render') {
                              void runGenerate('all', ['render'], act.id);
                            } else if (act.kind === 'generate_app') {
                              void runGenerate(act.param, undefined, act.id);
                            } else {
                              void runGenerate('all', undefined, act.id);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
                        >
                          <Rocket className="w-3 h-3" />
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {chatBusy && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {tx(locale, 'Preparing free hosting plan…', 'Przygotowuję plan darmowego hostingu…')}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendChat();
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={tx(
                locale,
                'e.g. How do I publish a free online shop with custom domain?',
                'np. Jak opublikować darmowy sklep z własną domeną bez kosztów?',
              )}
              className="flex-1 px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={chatBusy || !chatInput.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
            >
              <Send className="w-3.5 h-3.5" />
              {tx(locale, 'Send', 'Wyślij')}
            </button>
          </form>
        </section>

        {/* Custom External Site Planner */}
        <section className="xl:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              {tx(locale, 'Plan a New Free Site', 'Dodaj własną stronę (Plan 0 zł)')}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {tx(
                locale,
                'Add any future landing page, shop, or client site to get a recommended zero-cost stack.',
                'Zapisz nową wizytówkę, sklep lub stronę klienta — agent dobierze darmowy stos i komendę startową.',
              )}
            </p>
          </div>

          <form onSubmit={handleAddCustomSite} className="p-4 space-y-2.5 border-b border-slate-200 dark:border-slate-800">
            <input
              type="text"
              value={newSiteName}
              onChange={(e) => setNewSiteName(e.target.value)}
              placeholder={tx(locale, 'Site name (e.g. Dillo Shop PL)', 'Nazwa strony (np. Dillo Sklep PL)')}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={newSiteDomain}
                onChange={(e) => setNewSiteDomain(e.target.value)}
                placeholder={tx(locale, 'Domain (optional)', 'Domena (opcjonalnie)')}
                className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <select
                value={newSiteKind}
                onChange={(e) => setNewSiteKind(e.target.value as CustomSiteEntry['kind'])}
                className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="static">{tx(locale, 'Static / Landing page', 'Statyczna / Wizytówka')}</option>
                <option value="spa-api">{tx(locale, 'React App + AI/API', 'Aplikacja React + AI/API')}</option>
                <option value="shop">{tx(locale, 'Online shop / Commerce', 'Sklep / Sprzedaż')}</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={!newSiteName.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Save free-hosting plan', 'Dodaj do planu publikacji')}
            </button>
          </form>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[290px] overflow-y-auto">
            {customSites.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                {tx(
                  locale,
                  'No custom sites added yet.',
                  'Nie dodano jeszcze własnych stron poza 18 aplikacjami ekosystemu.',
                )}
              </div>
            ) : (
              customSites.map((site) => {
                const deployCmd = `npx wrangler pages deploy dist --project-name=${site.repoSlug}`;
                return (
                  <div key={site.id} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {site.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {site.domain || `${site.repoSlug}.pages.dev`} ·{' '}
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            Cloudflare Pages{site.kind !== 'static' ? ' + Render API (Free)' : ''}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomSites((prev) => prev.filter((item) => item.id !== site.id))
                        }
                        className="p-1 text-slate-400 hover:text-red-600"
                        title={tx(locale, 'Remove', 'Usuń')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <code className="flex-1 text-[11px] font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2 py-1 rounded truncate text-slate-700 dark:text-slate-300">
                        {deployCmd}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(site.id, deployCmd)}
                        className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 shrink-0"
                      >
                        {copiedId === site.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* App Matrix (All 18 apps) */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tx(
                locale,
                `Ecosystem Free-Hosting Matrix (${report?.totalApps ?? 0} apps)`,
                `Macierz darmowego hostingu aplikacji (${report?.totalApps ?? 0})`,
              )}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {tx(
                locale,
                'Pick a provider per app to copy its exact deploy command, or regenerate its free-hosting config files.',
                'Wybierz dostawcę dla aplikacji, aby skopiować komendę publikacji lub odświeżyć jej pliki konfiguracyjne.',
              )}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">{tx(locale, 'App / Repo', 'Aplikacja / Repo')}</th>
                <th className="px-3 py-2.5 font-medium text-center">CF Pages</th>
                <th className="px-3 py-2.5 font-medium text-center">GH Pages</th>
                <th className="px-3 py-2.5 font-medium text-center">Firebase</th>
                <th className="px-3 py-2.5 font-medium text-center">Netlify</th>
                <th className="px-3 py-2.5 font-medium text-center">Vercel</th>
                <th className="px-3 py-2.5 font-medium text-center">Render API</th>
                <th className="px-4 py-2.5 font-medium">{tx(locale, 'Deploy command', 'Komenda publikacji')}</th>
                <th className="px-4 py-2.5 font-medium text-right">{tx(locale, 'Action', 'Akcja')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(report?.apps ?? []).map((app) => {
                const selectedProvider = getSelectedProvider(app.slug);
                const cmd = app.cliCommands[selectedProvider];
                const renderStatus = (ok: boolean) =>
                  ok ? (
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-600" title="Gotowe" />
                  ) : (
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" title="Brak" />
                  );
                return (
                  <tr key={app.slug} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/30">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900 dark:text-white">{app.repoName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        apps/{app.slug} ({app.readinessCount}/{app.maxCount})
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-center">{renderStatus(app.hasCloudflarePages)}</td>
                    <td className="px-3 py-2.5 text-center">{renderStatus(app.hasGitHubPages)}</td>
                    <td className="px-3 py-2.5 text-center">{renderStatus(app.hasFirebaseHosting)}</td>
                    <td className="px-3 py-2.5 text-center">{renderStatus(app.hasNetlify)}</td>
                    <td className="px-3 py-2.5 text-center">{renderStatus(app.hasVercel)}</td>
                    <td className="px-3 py-2.5 text-center">{renderStatus(app.hasRenderBackend)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5 min-w-[240px]">
                        <select
                          value={selectedProvider}
                          onChange={(e) =>
                            setSelectedProviderBySlug((prev) => ({
                              ...prev,
                              [app.slug]: e.target.value as FreeHostingProviderId,
                            }))
                          }
                          className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                        >
                          <option value="cloudflare-pages">Cloudflare</option>
                          <option value="github-pages">GitHub Pages</option>
                          <option value="firebase-hosting">Firebase</option>
                          <option value="netlify">Netlify</option>
                          <option value="vercel">Vercel</option>
                          <option value="render">Render API</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => copyText(`${app.slug}-${selectedProvider}`, cmd)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                          title={cmd}
                        >
                          {copiedId === `${app.slug}-${selectedProvider}` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              {tx(locale, 'Copied', 'Skopiowano')}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              {tx(locale, 'Copy CLI', 'Kopiuj')}
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={!canWrite || busyKey !== null}
                        onClick={() => void runGenerate(app.slug, undefined, `gen-${app.slug}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-45"
                      >
                        {busyKey === `gen-${app.slug}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Rocket className="w-3 h-3" />
                        )}
                        {tx(locale, 'Generate', 'Generuj')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
