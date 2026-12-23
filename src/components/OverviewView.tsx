import { ArrowUpRight, BookOpen, Building2, Coins, FolderOpen, GitBranch, HardHat, KeyRound, Layers, MessageSquare, Network, Scale, ShieldAlert, Sparkles, TrendingUp, Workflow } from 'lucide-react';
import { APP_LEDGER_BOOKS, computeAppBalanceSheet } from '../lib/appBalanceEngine';
import { formatPln, formatShortTime, PUB_STATUS_LABELS, tx } from '../lib/i18n';
import { computeEffectiveCodeStatus, hasModulePermission } from '../lib/rbacEngine';
import { ALL_CHANNELS, getSellableStock } from '../lib/syndicationEngine';
import type {
  AccessCodeRecord,
  ActiveSession,
  AuditLogEvent,
  CanonicalProduct,
  EntityDefinition,
  EntityScope,
  InvoiceRecord,
  LedgerEntry,
  Locale,
  ModuleId,
  OrderRecord,
  RegisteredApp,
} from '../types/mtc';

interface OverviewViewProps {
  locale: Locale;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  codes: AccessCodeRecord[];
  products: CanonicalProduct[];
  orders: OrderRecord[];
  auditLog: AuditLogEvent[];
  ledgerEntries?: LedgerEntry[];
  invoices?: InvoiceRecord[];
  onSelectEntity: (scope: EntityScope) => void;
  onOpenSportApp?: (appId: 'app-mk-ai-sport' | 'app-kropelka-sport') => void;
  onNavigate: (moduleId: ModuleId, subTab?: string) => void;
  onQuickEnterCode: (code: AccessCodeRecord) => void;
  onOpenAiEditor?: (app: RegisteredApp | { id: string; name: string; slug: string; webnodeUrl?: string; endpointUrl?: string }) => void;
}

export function OverviewView({
  locale,
  session,
  entityScope,
  entities,
  apps,
  codes,
  products,
  orders,
  auditLog,
  ledgerEntries = [],
  invoices = [],
  onSelectEntity,
  onOpenSportApp,
  onNavigate,
  onQuickEnterCode,
  onOpenAiEditor,
}: OverviewViewProps) {
  const visibleEntities = entities.filter((e) =>
    session.allowAllEntities ? true : session.allowedEntities.includes(e.id),
  );
  const scopedEntities =
    entityScope === 'all'
      ? visibleEntities
      : visibleEntities.filter((e) => e.id === entityScope);

  const scopedProducts = products.filter((p) =>
    entityScope === 'all'
      ? session.allowAllEntities || session.allowedEntities.includes(p.entityId)
      : p.entityId === entityScope,
  );
  const scopedApps = apps.filter((a) =>
    entityScope === 'all'
      ? session.allowAllEntities || a.entityId === 'all' || session.allowedEntities.includes(a.entityId)
      : a.entityId === entityScope || a.entityId === 'all',
  );
  const scopedOrders = orders.filter((o) =>
    entityScope === 'all'
      ? session.allowAllEntities || session.allowedEntities.includes(o.entityId)
      : o.entityId === entityScope,
  );

  const totalRevenue = scopedEntities.reduce((sum, e) => sum + e.monthlyRevenuePln, 0);
  const activeListings = scopedProducts.reduce(
    (sum, p) => sum + ALL_CHANNELS.filter((c) => p.channelStates[c].status === 'published').length,
    0,
  );
  const pendingApprovals = scopedProducts.reduce(
    (sum, p) => sum + ALL_CHANNELS.filter((c) => p.channelStates[c].status === 'pending_approval').length,
    0,
  );
  const blockedListings = scopedProducts.reduce(
    (sum, p) => sum + ALL_CHANNELS.filter((c) => p.channelStates[c].status === 'blocked').length,
    0,
  );
  const activeCodesCount = codes.filter((c) => computeEffectiveCodeStatus(c) === 'active').length;
  const connectedAppsCount = scopedApps.filter((a) => a.status === 'connected').length;
  const deniedAudits = auditLog.filter((a) => a.outcome === 'DENY').length;

  return (
    <div className="space-y-8">
      {/* Header lead */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {entityScope === 'all'
              ? tx(locale, 'MTC Grupa Command Center', 'Centrum dowodzenia MTC Grupa')
              : scopedEntities[0]?.name ?? 'MTC OS'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {entityScope === 'all'
              ? `${visibleEntities.length + (visibleEntities.some((e) => e.id === 'mikro-kropelka') ? APP_LEDGER_BOOKS.length : 0)} ${tx(locale, 'managed workspaces (5 entities + 2 apps)', 'zarządzanych paneli (5 podmiotów + 2 apki)')} · ${connectedAppsCount}/${scopedApps.length} ${tx(locale, 'apps live', 'aplikacji')} · ${activeCodesCount} ${tx(locale, 'active RBAC codes', 'kodów RBAC')}`
              : `${locale === 'pl' ? scopedEntities[0]?.sectorPl : scopedEntities[0]?.sectorEn} · ${scopedEntities[0]?.taxId} · ${scopedEntities[0]?.warehouseCode}`}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 shrink-0">
          {hasModulePermission(session, 'rbac', 'read') && (
            <button
              type="button"
              onClick={() => onNavigate('rbac', 'audit')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              {tx(locale, 'Audit Log', 'Log Audytu')}
            </button>
          )}
          {hasModulePermission(session, 'rbac', 'read') && (
            <button
              type="button"
              onClick={() => onNavigate('rbac', 'codes')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {tx(locale, 'Manage Access Codes', 'Zarządzaj kodami RBAC')}
            </button>
          )}
        </div>
      </div>

      {/* Tile-Based Workspace Launcher Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {tx(locale, 'Quick Launch Tiles', 'Kafelki modułów i projektów')}
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            {tx(locale, 'Co-created with AI · EU AI Act Art. 50', 'Stworzono z AI · EU AI Act Art. 50')}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {[
            {
              id: 'reptiles' as ModuleId,
              subTab: 'zoo_directory',
              label: tx(locale, 'DilloCrocodillo & Zoos', 'DilloCrocodillo & ZOO'),
              desc: tx(locale, 'NDG entity · Anonymity · DilloMem', 'Podmiot NDG · Anonimowość · Memy'),
              icon: Building2,
              accent: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
            },
            {
              id: 'syndication' as ModuleId,
              subTab: 'stock',
              label: tx(locale, '5-Channel Sync', 'Synchronizacja 5 kanałów'),
              desc: 'OLX · Allegro · Temu · eBay · Amazon',
              icon: Workflow,
              accent: 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40',
            },
            {
              id: 'law-supervisor' as ModuleId,
              subTab: undefined,
              label: tx(locale, 'Law & Privacy Shield', 'Prawo & Tarcza Prywatności'),
              desc: tx(locale, 'Folders · Requests · NDG Terms', 'Foldery · Wnioski · Regulaminy'),
              icon: Scale,
              accent: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
            },
            {
              id: 'rbac' as ModuleId,
              subTab: 'audit',
              label: tx(locale, 'Security & Audit', 'Audyt & Kody Admin'),
              desc: tx(locale, 'Codes · Entity logs · Reports', 'Kody · Dostępy · Raporty PDF'),
              icon: KeyRound,
              accent: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40',
            },
            {
              id: 'git-agent' as ModuleId,
              subTab: undefined,
              label: tx(locale, 'Git Agent AI', 'Agent Git AI'),
              desc: tx(locale, 'Branches · Commits · Sync', 'Repozytorium · Commity · GitHub'),
              icon: GitBranch,
              accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
            },
            {
              id: 'mtc-work' as ModuleId,
              subTab: undefined,
              label: 'mtcwork.ai.studio',
              desc: tx(locale, 'Local gigs · PUP · Abroad', 'Zlecenia · PUP · Zagranica'),
              icon: HardHat,
              accent: 'text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40',
            },
            {
              id: 'accounting' as ModuleId,
              subTab: undefined,
              label: tx(locale, 'Accounting', 'Księgowość'),
              desc: tx(locale, 'Isolated books & invoices', 'Odrębne księgi i faktury'),
              icon: BookOpen,
              accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
            },
            {
              id: 'ai-chat' as ModuleId,
              subTab: undefined,
              label: tx(locale, 'AI Command Chat', 'Czat AI'),
              desc: tx(locale, 'Direct operational assistant', 'Szybkie polecenia operacyjne'),
              icon: MessageSquare,
              accent: 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40',
            },
            {
              id: 'capital-control' as ModuleId,
              subTab: 'overview_1830',
              label: tx(locale, 'Capital 18:30', 'Kapitał 18:30'),
              desc: tx(locale, 'NDG thresholds & roadmap', 'Progi NDG i transformacja'),
              icon: TrendingUp,
              accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
            },
            {
              id: 'drive-vault' as ModuleId,
              subTab: 'drive',
              label: tx(locale, 'Google Drive Vault', 'Dysk Google'),
              desc: tx(locale, 'Documents & backup vault', 'Dokumenty i archiwum'),
              icon: FolderOpen,
              accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
            },
            {
              id: 'global-agents' as ModuleId,
              subTab: 'overview',
              label: tx(locale, 'Global AI (34)', 'Sieć AI (34)'),
              desc: tx(locale, 'Specialist agent matrix', 'Zespoły agentów sektorowych'),
              icon: Network,
              accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
            },
            {
              id: 'crypto-treasury' as ModuleId,
              subTab: 'modems',
              label: tx(locale, 'Crypto (8)', 'Krypto (8)'),
              desc: tx(locale, 'Pre-launch MiCA treasury', 'Skarbiec pre-launch MiCA'),
              icon: Coins,
              accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
            },
          ]
            .filter((tile) => hasModulePermission(session, tile.id, 'read'))
            .map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={`${tile.id}-${tile.label}`}
                  type="button"
                  onClick={() => onNavigate(tile.id, tile.subTab)}
                  className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600 p-3.5 transition-all hover:shadow-sm flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tile.accent}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 transition-colors" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {tile.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {tile.desc}
                    </div>
                  </div>
                </button>
              );
            })}
        </div>
      </section>

      {/* All 9 Apps + MTC OS Hosted Sites Tile Grid (AI Editor + AI Chat) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {tx(locale, 'Hosted Applications — MTC OS + 9 (AI Editor & Chat)', 'Wszystkie aplikacje — MTC OS + 9 (Edytor AI & Czat AI)')}
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            GitHub Pages · apps/*
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {[
            {
              id: 'app-mtc-webnode',
              name: 'MTC OS Portal',
              desc: tx(locale, 'Central command portal & legal hub', 'Centralny portal MTC OS i hub regulacji'),
              status: 'connected',
              target: {
                id: 'app-mtc-webnode',
                name: 'MTC OS Portal',
                slug: 'mtc-webnode',
                webnodeUrl: 'https://www.mtc-grupa.webnode.page',
              },
            },
            ...apps.slice(0, 9).map((a) => ({
              id: a.id,
              name: a.name,
              desc: locale === 'pl' ? a.descriptionPl : a.descriptionEn,
              status: a.status,
              target: a,
            })),
          ].map((item) => (
            <div
              key={`tile-app-${item.id}`}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {item.name}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      item.status === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                  {item.desc}
                </p>
              </div>
              <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onOpenAiEditor?.(item.target)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  {tx(locale, 'AI Editor', 'Edytor AI')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('ai-chat')}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  title={tx(locale, 'Open AI Chat', 'Otwórz Czat AI')}
                >
                  <MessageSquare className="w-3 h-3" />
                  AI
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, '30-Day Gross Revenue (Scoped)', 'Przychód brutto 30 dni (zakres)')}
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(totalRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {scopedEntities.length} {tx(locale, 'isolated entities', 'podmiotów')} · {scopedOrders.length}{' '}
            {tx(locale, 'recent orders', 'ostatnich zamówień')}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Syndicated Channel Listings', 'Aktywne oferty w kanałach')}
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {activeListings}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="text-amber-700 dark:text-amber-400">{pendingApprovals} {tx(locale, 'pending', 'do akceptacji')}</span>
            {' · '}
            <span className="text-red-700 dark:text-red-400">{blockedListings} {tx(locale, 'blocked', 'zablokowane')}</span>
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'My Apps Registry (Auto-Linked)', 'Moje aplikacje (połączone)')}
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {connectedAppsCount} / {scopedApps.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {scopedApps.reduce((s, a) => s + a.recordsExchanged24h, 0).toLocaleString()}{' '}
            {tx(locale, 'records synced / 24h', 'rekordów / 24h')}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Active RBAC Access Codes', 'Aktywne kody dostępu RBAC')}
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {activeCodesCount} / {codes.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {auditLog.length} {tx(locale, 'audit events', 'zdarzeń audytu')} ·{' '}
            <span className="text-red-700 dark:text-red-400">{deniedAudits} DENY</span>
          </p>
        </div>
      </div>

      {/* Entity Isolation Matrix */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {tx(locale, 'Isolated Entity & App Workspaces (7)', 'Separacja podmiotów i aplikacji MTC Grupa (7)')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tx(
                locale,
                '5 legal entities + 2 dedicated sport applications (MK AI SPORT, MTC KROPELKA – Global Sport) with isolated books, API namespaces, and compliance gates.',
                '5 podmiotów prawnych + 2 wydzielone aplikacje (MK AI SPORT, MTC KROPELKA – Global Sport) z odrębnymi księgami, przestrzeniami API i kontrolą zgodności.',
              )}
            </p>
          </div>
          {entityScope !== 'all' && session.allowAllEntities && (
            <button
              type="button"
              onClick={() => onSelectEntity('all')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              {tx(locale, 'Show all 7 workspaces', 'Pokaż wszystkie 7')}
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                <th className="py-2.5 px-5 font-medium">{tx(locale, 'Entity', 'Podmiot')}</th>
                <th className="py-2.5 px-4 font-medium">{tx(locale, 'API Namespace', 'Przestrzeń API')}</th>
                <th className="py-2.5 px-4 font-medium">{tx(locale, 'Warehouse / VAT', 'Magazyn / VAT')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Sellable Units', 'Dostępne szt.')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{tx(locale, '30d Revenue', 'Przychód 30d')}</th>
                <th className="py-2.5 px-4 font-medium">{tx(locale, 'Compliance Gate', 'Zgodność')}</th>
                <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Workspace', 'Widok')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {visibleEntities.map((entity) => {
                const entProducts = products.filter((p) => p.entityId === entity.id);
                const units = entProducts.reduce((s, p) => s + getSellableStock(p), 0);
                const isFocused = entityScope === entity.id;
                return (
                  <tr
                    key={entity.id}
                    className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      isFocused ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                    }`}
                  >
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: entity.accentHex }}
                          aria-hidden="true"
                        />
                        <div>
                          <div className="font-medium text-slate-900 dark:text-white whitespace-nowrap">
                            {entity.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {locale === 'pl' ? entity.sectorPl : entity.sectorEn}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {entity.apiNamespace}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
                      {entity.warehouseCode} · {entity.defaultVatPct}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {units}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatPln(entity.monthlyRevenuePln)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {entity.regulated ? (
                        <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-medium whitespace-nowrap">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          {tx(locale, 'MDR IIa Lock', 'Blokada MDR IIa')}
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {tx(locale, 'Standard EU', 'Standard UE')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectEntity(entity.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                      >
                        {isFocused ? tx(locale, 'Focused', 'Aktywny') : tx(locale, 'Isolate', 'Przełącz')}
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {visibleEntities.some((e) => e.id === 'mikro-kropelka') &&
                APP_LEDGER_BOOKS.map((book) => {
                  const snap = computeAppBalanceSheet(book, ledgerEntries, invoices);
                  const accent = book.appId === 'app-mk-ai-sport' ? '#2563EB' : '#0284C7';
                  return (
                    <tr
                      key={book.appId}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                            style={{ backgroundColor: accent }}
                            aria-hidden="true"
                          />
                          <div>
                            <div className="font-medium text-slate-900 dark:text-white whitespace-nowrap">
                              {book.name}{' '}
                              <span className="font-mono text-[11px] font-normal text-slate-400 dark:text-slate-500">
                                · {book.accountPrefix}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {locale === 'pl' ? book.marketplaceFocusPl : book.marketplaceFocusEn}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        /api/v1/apps/{book.appId.replace('app-', '')}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
                        {book.accountPrefix}-BOOK · 23%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {snap.entryCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatPln(snap.revenueNetPln)}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {tx(locale, 'Mecenas AI · GIS/EFSA', 'Mecenas AI · GIS/EFSA')}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenSportApp
                              ? onOpenSportApp(book.appId)
                              : onNavigate('global-agents', 'sport-hub')
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                        >
                          {tx(locale, 'Open app', 'Otwórz')}
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Column Split: Syndication Queue Snapshot + Quick RBAC Sandbox & Recent Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Syndication snapshot */}
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {tx(locale, 'Syndication & Compliance Queue', 'Kolejka syndykacji i blokad')}
            </h2>
            {hasModulePermission(session, 'syndication', 'read') && (
              <button
                type="button"
                onClick={() => onNavigate('syndication', 'offers')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                {tx(locale, 'Open engine', 'Otwórz silnik')}
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 flex-1">
            {scopedProducts.flatMap((prod) =>
              ALL_CHANNELS.filter((ch) =>
                ['pending_approval', 'blocked'].includes(prod.channelStates[ch].status),
              ).map((ch) => ({ prod, ch, state: prod.channelStates[ch] })),
            ).slice(0, 6).map(({ prod, ch, state }) => (
              <div key={`${prod.id}-${ch}`} className="px-5 py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {prod.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className="font-mono">{prod.sku}</span>
                    {' · '}
                    <span className="uppercase font-medium">{ch}</span>
                    {' · '}
                    <span
                      className={
                        state.status === 'blocked'
                          ? 'text-red-700 dark:text-red-400 font-medium'
                          : 'text-amber-700 dark:text-amber-400 font-medium'
                      }
                    >
                      {PUB_STATUS_LABELS[state.status][locale]}
                    </span>
                  </div>
                </div>
                {hasModulePermission(session, 'syndication', 'read') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('syndication', 'mapping')}
                    className="text-xs text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 whitespace-nowrap shrink-0"
                  >
                    {tx(locale, 'Inspect', 'Podgląd')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* RBAC Quick Sandbox + Recent Audit */}
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {session.mode === 'master_admin'
                ? tx(locale, 'Instant RBAC Code Sandboxes', 'Szybki test kodów dostępu RBAC')
                : tx(locale, 'Recent Scoped Audit Activity', 'Ostatnie zdarzenia audytu')}
            </h2>
            {hasModulePermission(session, 'rbac', 'read') && (
              <button
                type="button"
                onClick={() => onNavigate('rbac', 'audit')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                {tx(locale, 'Audit log', 'Log audytu')}
              </button>
            )}
          </div>

          {session.mode === 'master_admin' ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 flex-1">
              {codes.filter((c) => computeEffectiveCodeStatus(c) === 'active').slice(0, 4).map((code) => (
                <div key={code.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {code.label}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono truncate">
                      {code.maskedCode} · {code.type === 'temporary' ? 'TTL' : 'PERM'} ·{' '}
                      {code.allowAllEntities ? 'all entities' : code.entityScopes.join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickEnterCode(code)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    {tx(locale, 'Simulate', 'Wejdź kodem')}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 flex-1">
              {auditLog
                .filter((ev) => ev.codeId === session.codeId || session.allowedEntities.includes(ev.entityId as never))
                .slice(0, 5)
                .map((ev) => (
                  <div key={ev.id} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-mono font-semibold ${
                          ev.outcome === 'ALLOW'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {ev.outcome} · {ev.method}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatShortTime(ev.timestamp)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200 mt-0.5">{ev.action}</p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">{ev.endpoint}</p>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
