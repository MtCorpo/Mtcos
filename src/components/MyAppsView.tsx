import { useState } from 'react';
import { ArrowUpCircle, ExternalLink, FolderGit2, Plus, RefreshCw, Search, Settings2, SlidersHorizontal, X } from 'lucide-react';
import { formatShortTime, MODULE_LABELS, tx } from '../lib/i18n';
import { ALL_MODULE_IDS, hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  AppSourceType,
  EntityDefinition,
  EntityScope,
  FeatureToggleItem,
  Locale,
  ModuleId,
  RegisteredApp,
} from '../types/mtc';

interface MyAppsViewProps {
  locale: Locale;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  featureToggles?: FeatureToggleItem[];
  onRegisterApp: (app: Omit<RegisteredApp, 'id' | 'lastSyncAt' | 'recordsExchanged24h'>) => void;
  onUpdateApp: (id: string, patch: Partial<RegisteredApp>) => void;
  onSyncApp: (app: RegisteredApp) => void;
  onCheckAllUpdates: () => void;
  onUpgradeApp: (appId: string) => void;
  onUpgradeAllApps: () => void;
  onAutoDiscover: () => void;
  onNavigateModule: (moduleId: ModuleId, subTab?: string) => void;
}

const SOURCE_LABELS: Record<AppSourceType, Record<Locale, string>> = {
  'ai-studio': {
    pl: 'Google AI Studio',
    en: 'Google AI Studio',
    de: 'Google AI Studio',
    fr: 'Google AI Studio',
    es: 'Google AI Studio',
    uk: 'Google AI Studio',
  },
  webnode: {
    pl: 'Webnode / Web',
    en: 'Webnode / Web',
    de: 'Webnode / Web',
    fr: 'Webnode / Web',
    es: 'Webnode / Web',
    uk: 'Webnode / Web',
  },
  'entity-native': {
    pl: 'Aplikacja podmiotowa',
    en: 'Entity App',
    de: 'Einheits-App',
    fr: 'App d’entité',
    es: 'App de entidad',
    uk: 'Додаток підрозділу',
  },
  'partner-api': {
    pl: 'API Partnera',
    en: 'Partner API',
    de: 'Partner-API',
    fr: 'API Partenaire',
    es: 'API de socio',
    uk: 'API партнера',
  },
};

export function MyAppsView({
  locale,
  session,
  entityScope,
  entities,
  apps,
  featureToggles = [],
  onRegisterApp,
  onUpdateApp,
  onSyncApp,
  onCheckAllUpdates,
  onUpgradeApp,
  onUpgradeAllApps,
  onAutoDiscover,
  onNavigateModule,
}: MyAppsViewProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | AppSourceType>('all');
  const [search, setSearch] = useState('');
  const [selectedApp, setSelectedApp] = useState<RegisteredApp | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);

  const [newName, setNewName] = useState('');
  const [newSource, setNewSource] = useState<AppSourceType>('ai-studio');
  const [newEntity, setNewEntity] = useState<EntityScope>(entityScope);
  const [newEndpoint, setNewEndpoint] = useState('https://mtc-hub.internal/apps/custom-module/api');
  const [newWebhook, setNewWebhook] = useState('https://mtc-os.internal/webhooks/custom-module');
  const [newDesc, setNewDesc] = useState('');
  const [newModules, setNewModules] = useState<ModuleId[]>(['catalog', 'syndication']);

  const canWrite = hasModulePermission(session, 'apps', 'write');

  const visibleApps = apps.filter((app) => {
    const allowedBySession =
      session.allowAllEntities ||
      app.entityId === 'all' ||
      session.allowedEntities.includes(app.entityId);
    if (!allowedBySession) return false;
    if (entityScope !== 'all' && app.entityId !== entityScope && app.entityId !== 'all') {
      return false;
    }
    if (sourceFilter !== 'all' && app.source !== sourceFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        app.name.toLowerCase().includes(q) ||
        app.endpointUrl.toLowerCase().includes(q) ||
        app.descriptionEn.toLowerCase().includes(q) ||
        app.descriptionPl.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleSync = (app: RegisteredApp) => {
    setSyncingId(app.id);
    onSyncApp(app);
    setTimeout(() => setSyncingId(null), 350);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !canWrite) return;
    onRegisterApp({
      name: newName.trim(),
      source: newSource,
      entityId: newEntity,
      status: 'connected',
      endpointUrl: newEndpoint.trim(),
      webhookUrl: newWebhook.trim(),
      linkedModules: newModules.length ? newModules : ['overview'],
      authMethod: 'mtc_access_code',
      autoDetected: false,
      descriptionEn: newDesc.trim() || 'Connected ecosystem application registered via My Apps hub.',
      descriptionPl: newDesc.trim() || 'Podpięta aplikacja ekosystemowa zarejestrowana w Moje aplikacje.',
      previewPath: newModules[0] ?? 'overview',
    });
    setNewName('');
    setNewDesc('');
    setShowAddModal(false);
  };

  const toggleNewModule = (m: ModuleId) => {
    setNewModules((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  };

  const entityLabel = (id: EntityScope) => {
    if (id === 'all') return tx(locale, 'Shared (All Entities)', 'Wspólna (Wszystkie)');
    return entities.find((e) => e.id === id)?.name ?? id;
  };

  const pendingUpdatesCount = visibleApps.filter((a) => a.updateStatus === 'update_available').length;

  const handleCheckUpdates = () => {
    setCheckingUpdates(true);
    onCheckAllUpdates();
    window.setTimeout(() => setCheckingUpdates(false), 450);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'My Apps', 'Moje aplikacje')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {visibleApps.length} {tx(locale, 'apps', 'aplikacji')} ·{' '}
            <span className={pendingUpdatesCount > 0 ? 'text-amber-700 dark:text-amber-400 font-medium' : 'text-emerald-700 dark:text-emerald-400'}>
              {pendingUpdatesCount > 0
                ? `${pendingUpdatesCount} ${tx(locale, 'updates available', 'aktualizacji dostępnych')}`
                : tx(locale, 'All up to date', 'Wszystkie aktualne')}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateModule('law-supervisor')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/80 whitespace-nowrap"
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            {tx(locale, 'Repo Folders & Terms', 'Foldery apps/ & Regulaminy')}
          </button>
          <button
            type="button"
            disabled={!canWrite}
            onClick={handleCheckUpdates}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
            {tx(locale, 'Check updates', 'Sprawdź aktualizacje')}
          </button>
          {pendingUpdatesCount > 0 && (
            <button
              type="button"
              disabled={!canWrite}
              onClick={onUpgradeAllApps}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/70 disabled:opacity-45 whitespace-nowrap"
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              {tx(locale, 'Update all', 'Aktualizuj wszystkie')} ({pendingUpdatesCount})
            </button>
          )}
          <button
            type="button"
            disabled={!canWrite}
            onClick={onAutoDiscover}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
          >
            {tx(locale, 'Auto-detect', 'Wykryj')}
          </button>
          <button
            type="button"
            disabled={!canWrite}
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {tx(locale, 'Register app', 'Podłącz aplikację')}
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
          {(['all', 'ai-studio', 'webnode', 'entity-native', 'partner-api'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                sourceFilter === src
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {src === 'all' ? tx(locale, 'All sources', 'Wszystkie') : SOURCE_LABELS[src][locale]}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tx(locale, 'Filter by name or endpoint…', 'Szukaj aplikacji lub endpointu…')}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Apps Data Table */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                <th className="py-2.5 px-5 font-medium">{tx(locale, 'Application', 'Aplikacja')}</th>
                <th className="py-2.5 px-4 font-medium">{tx(locale, 'Source & Entity', 'Źródło i podmiot')}</th>
                <th className="py-2.5 px-4 font-medium">{tx(locale, 'Version & Update', 'Wersja i aktualizacja')}</th>
                <th className="py-2.5 px-4 font-medium">{tx(locale, 'Status', 'Status')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{tx(locale, '24h Sync', 'Wymiana 24h')}</th>
                <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {visibleApps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-5 text-center text-sm text-slate-500 dark:text-slate-400">
                    {tx(locale, 'No applications match the active filters.', 'Brak aplikacji spełniających wybrane filtry.')}
                  </td>
                </tr>
              ) : (
                visibleApps.map((app) => {
                  const appFlags = featureToggles.filter((f) => f.appId === app.id);
                  const activeFlags = appFlags.filter((f) => f.enabled).length;
                  const hasUpdate = app.updateStatus === 'update_available';
                  return (
                    <tr key={app.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-5 max-w-sm">
                        <div className="font-medium text-slate-900 dark:text-white">{app.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                          {locale === 'pl' ? app.descriptionPl : app.descriptionEn}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                          {app.webnodeUrl ?? app.endpointUrl}
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigateModule('law-supervisor')}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          <FolderGit2 className="w-3 h-3" />
                          apps/{app.id.replace(/^app-/, '')}/REGULAMIN.md
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <div>{SOURCE_LABELS[app.source][locale]}</div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {entityLabel(app.entityId)}
                          {appFlags.length > 0 && ` · ${activeFlags}/${appFlags.length} fn`}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <div className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          v{app.version ?? '1.0.0'}
                          {hasUpdate && app.latestVersion ? ` → v${app.latestVersion}` : ''}
                        </div>
                        {hasUpdate ? (
                          <div className="mt-0.5 flex items-center gap-2">
                            <span className="text-amber-700 dark:text-amber-400 text-[11px] font-medium">
                              {tx(locale, 'Update ready', 'Dostępna')}
                            </span>
                            {canWrite && (
                              <button
                                type="button"
                                onClick={() => onUpgradeApp(app.id)}
                                className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                              >
                                {tx(locale, 'Install', 'Aktualizuj')}
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                            {tx(locale, 'Up to date', 'Aktualna')}
                          </div>
                        )}
                        {hasUpdate && (app.changelogPl || app.changelogEn) && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-[220px] mt-0.5">
                            {locale === 'pl' ? app.changelogPl : app.changelogEn}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <span
                          className={
                            app.status === 'connected'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : app.status === 'degraded'
                                ? 'text-amber-700 dark:text-amber-400 font-medium'
                                : 'text-slate-500 dark:text-slate-400 font-medium'
                          }
                        >
                          {app.status === 'connected'
                            ? tx(locale, 'Connected', 'Połączono')
                            : app.status === 'degraded'
                              ? tx(locale, 'Degraded', 'Opóźnienie')
                              : tx(locale, 'Paused', 'Wstrzymano')}
                        </span>
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                          {formatShortTime(app.lastSyncAt)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {app.recordsExchanged24h.toLocaleString()} rec
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2.5 text-xs">
                          {(app.id === 'app-mk-ai-sport' || app.id === 'app-kropelka-sport') && (
                            <>
                              <button
                                type="button"
                                onClick={() => onNavigateModule('global-agents', 'sport-hub')}
                                className="font-medium text-sky-700 dark:text-sky-400 hover:underline"
                              >
                                Sport Hub
                              </button>
                              <button
                                type="button"
                                onClick={() => onNavigateModule('accounting', app.id)}
                                className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                              >
                                {tx(locale, 'Ledger', 'Księga')}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleSync(app)}
                            disabled={!canWrite}
                            className="text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 disabled:opacity-40"
                            title={tx(locale, 'Sync webhook', 'Synchronizuj webhook')}
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${syncingId === app.id ? 'animate-spin' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigateModule('studio', 'flags')}
                            className="text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400"
                            title={tx(locale, 'Feature flags', 'Przełączniki funkcji')}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedApp(app)}
                            className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400"
                          >
                            <Settings2 className="w-3.5 h-3.5" />
                            {tx(locale, 'Config', 'Ustawienia')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              app.id === 'app-mk-ai-sport' || app.id === 'app-kropelka-sport'
                                ? onNavigateModule('global-agents', 'sport-hub')
                                : onNavigateModule(app.previewPath as ModuleId)
                            }
                            className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            {tx(locale, 'Open', 'Otwórz')}
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* App Settings Drawer */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{selectedApp.name}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {SOURCE_LABELS[selectedApp.source][locale]} · {entityLabel(selectedApp.entityId)} · {selectedApp.authMethod}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tx(locale, 'API Endpoint URL', 'Adres endpointu API')}
                </label>
                <input
                  type="text"
                  readOnly={!canWrite}
                  value={selectedApp.endpointUrl}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSelectedApp({ ...selectedApp, endpointUrl: v });
                    onUpdateApp(selectedApp.id, { endpointUrl: v });
                  }}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tx(locale, 'Inbound Webhook Receiver', 'Webhook zwrotny MTC OS')}
                </label>
                <input
                  type="text"
                  readOnly={!canWrite}
                  value={selectedApp.webhookUrl}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSelectedApp({ ...selectedApp, webhookUrl: v });
                    onUpdateApp(selectedApp.id, { webhookUrl: v });
                  }}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tx(locale, 'Connection State', 'Stan połączenia')}
                </div>
                <div className="flex items-center gap-2">
                  {(['connected', 'paused'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={!canWrite}
                      onClick={() => {
                        setSelectedApp({ ...selectedApp, status: st });
                        onUpdateApp(selectedApp.id, { status: st });
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                        selectedApp.status === st
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      } disabled:opacity-45`}
                    >
                      {st === 'connected' ? tx(locale, 'Active / Connected', 'Aktywna') : tx(locale, 'Paused', 'Wstrzymana')}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={!canWrite}
                    onClick={() => handleSync(selectedApp)}
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {tx(locale, 'Send test ping', 'Test webhooka')}
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
                  {tx(locale, 'Sample Data Exchange Envelope', 'Przykładowa koperta wymiany danych')}
                </div>
                <pre className="p-3 rounded-md bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
{JSON.stringify(
  {
    appId: selectedApp.id,
    source: selectedApp.source,
    entityScope: selectedApp.entityId,
    auth: selectedApp.authMethod,
    linkedModules: selectedApp.linkedModules,
    lastSyncAt: selectedApp.lastSyncAt,
    signatureHeader: 'X-MTC-HMAC-SHA256',
  },
  null,
  2,
)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Register App Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45" role="dialog" aria-modal="true">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Register Application in My Apps', 'Podłącz aplikację w Moje aplikacje')}
              </h2>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-500 hover:text-slate-900 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tx(locale, 'Application name', 'Nazwa aplikacji')}
                </label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Dillo Social Studio"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tx(locale, 'Source platform', 'Źródło')}
                </label>
                <select
                  value={newSource}
                  onChange={(e) => setNewSource(e.target.value as AppSourceType)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {(['ai-studio', 'webnode', 'entity-native', 'partner-api'] as const).map((s) => (
                    <option key={s} value={s}>{SOURCE_LABELS[s][locale]}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tx(locale, 'Bound entity', 'Przypisany podmiot')}
                </label>
                <select
                  value={newEntity}
                  onChange={(e) => setNewEntity(e.target.value as EntityScope)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {session.allowAllEntities && (
                    <option value="all">{tx(locale, 'All Entities (Shared)', 'Wszystkie podmioty')}</option>
                  )}
                  {entities
                    .filter((e) => session.allowAllEntities || session.allowedEntities.includes(e.id))
                    .map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tx(locale, 'Endpoint URL', 'Endpoint API')}
                </label>
                <input
                  required
                  value={newEndpoint}
                  onChange={(e) => setNewEndpoint(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tx(locale, 'Webhook URL', 'Webhook URL')}
                </label>
                <input
                  required
                  value={newWebhook}
                  onChange={(e) => setNewWebhook(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tx(locale, 'Linked ecosystem modules', 'Podpięte moduły')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_MODULE_IDS.map((m) => {
                    const active = newModules.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleNewModule(m)}
                        className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                          active
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {MODULE_LABELS[m][locale]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tx(locale, 'Purpose / notes', 'Opis integracji')}
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                {tx(locale, 'Connect application', 'Zarejestruj')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
