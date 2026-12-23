import { useEffect, useState } from 'react';
import {
  AppWindow,
  ArrowUpRight,
  BatteryCharging,
  BookOpen,
  Brain,
  Building2,
  Car,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  Handshake,
  Map as MapIcon,
  Network,
  RefreshCw,
  Save,
  Scale,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Workflow,
  X,
} from 'lucide-react';
import { APP_LEDGER_BOOKS, computeAppBalanceSheet } from '../lib/appBalanceEngine';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { getSellableStock } from '../lib/syndicationEngine';
import type {
  ActiveSession,
  AiAgentId,
  CanonicalProduct,
  ClientLead,
  EntityDefinition,
  EntityId,
  GlobalAgentDocument,
  GlobalAgentProfile,
  GlobalPartnerRecord,
  GrantOpportunity,
  InvoiceRecord,
  LedgerEntry,
  Locale,
  ModuleId,
  PartnerRecord,
  RegisteredApp,
} from '../types/mtc';

type SportAppId = 'app-mk-ai-sport' | 'app-kropelka-sport';

const SPORT_APP_MENU_META: {
  id: SportAppId;
  name: string;
  shortCode: 'MKS' | 'KGS';
  accentHex: string;
  taglinePl: string;
  taglineEn: string;
}[] = [
  {
    id: 'app-mk-ai-sport',
    name: 'MK AI SPORT',
    shortCode: 'MKS',
    accentHex: '#2563EB',
    taglinePl:
      'Plany nawodnienia AI, środowiska testowe klubów, marketplace żywienia i sprzętu sportowego oraz odrębna księga rachunkowa z bilansem automatycznym.',
    taglineEn:
      'AI hydration plans, club test labs, sports nutrition & gear marketplace, and isolated double-entry ledger with automated balance sheet.',
  },
  {
    id: 'app-kropelka-sport',
    name: 'MTC KROPELKA – Global Sport',
    shortCode: 'KGS',
    accentHex: '#0284C7',
    taglinePl:
      'Wody mineralne, izotoniki, strefy filtracji sportowej, marketplace odzieży i akcesoriów oraz odrębna księga rachunkowa z bilansem automatycznym.',
    taglineEn:
      'Mineral water, isotonics, sport filtration stations, sportswear marketplace, and isolated double-entry ledger with automated balance sheet.',
  },
];

const SPORT_MARKETPLACE_CATEGORIES: { key: string; pl: string; en: string; channels: string }[] = [
  { key: 'sport_protein_snacks', pl: 'Przekąski proteinowe', en: 'Protein Snacks', channels: 'Allegro · Amazon · eBay · OLX · Temu' },
  { key: 'sport_supplements', pl: 'Odżywki i suplementy (GIS/EFSA)', en: 'Sports Supplements (GIS/EFSA)', channels: 'Allegro · Amazon · eBay' },
  { key: 'sport_isotonic_drinks', pl: 'Napoje izotoniczne', en: 'Isotonic Drinks', channels: 'Allegro · Amazon · eBay · OLX' },
  { key: 'sport_mineral_water', pl: 'Wody mineralne i źródlane', en: 'Mineral & Spring Water', channels: 'Allegro · Amazon · OLX' },
  { key: 'sport_equipment', pl: 'Sprzęt sportowy i treningowy', en: 'Sports & Training Equipment', channels: 'Allegro · Amazon · eBay · OLX · Temu' },
  { key: 'sport_apparel_accessories', pl: 'Odzież i akcesoria sportowe', en: 'Sportswear & Accessories', channels: 'Allegro · Amazon · eBay · OLX · Temu' },
];

interface EntityHubViewProps {
  locale: Locale;
  session: ActiveSession;
  entity: EntityDefinition;
  allEntities: EntityDefinition[];
  focusedSportAppId?: SportAppId | null;
  apps: RegisteredApp[];
  products: CanonicalProduct[];
  grants: GrantOpportunity[];
  partners: PartnerRecord[];
  leads: ClientLead[];
  ledgerEntries?: LedgerEntry[];
  invoices?: InvoiceRecord[];
  globalAgents?: GlobalAgentProfile[];
  globalDocuments?: GlobalAgentDocument[];
  globalPartners?: GlobalPartnerRecord[];
  onSwitchEntityTab: (id: EntityId) => void;
  onSelectSportApp?: (appId: SportAppId) => void;
  onUpdateEntityProfile: (id: EntityId, patch: Partial<EntityDefinition>) => void;
  onNavigateModule: (moduleId: ModuleId, subTab?: string) => void;
  onOpenAiAgent: (agentId: AiAgentId, entityId: EntityId) => void;
  onSyncApp: (app: RegisteredApp) => void;
}

const FOUNDING_STAGE_LABELS: Record<
  NonNullable<EntityDefinition['foundingStage']>,
  { pl: string; en: string }
> = {
  active_scaling: { pl: 'Aktywna · Skalowanie', en: 'Active · Scaling' },
  spinoff_forming: { pl: 'Spin-off / W organizacji', en: 'Spin-off / Forming' },
  rd_grant_ready: { pl: 'Gotowa pod granty B+R', en: 'R&D Grant Ready' },
  expansion_eu: { pl: 'Ekspansja UE / GOZ', en: 'EU Circular Expansion' },
};

export function EntityHubView({
  locale,
  session,
  entity,
  allEntities,
  focusedSportAppId = null,
  apps,
  products,
  grants,
  partners,
  leads,
  ledgerEntries = [],
  invoices = [],
  globalAgents = [],
  globalDocuments = [],
  globalPartners = [],
  onSwitchEntityTab,
  onSelectSportApp,
  onUpdateEntityProfile,
  onNavigateModule,
  onOpenAiAgent,
  onSyncApp,
}: EntityHubViewProps) {
  const [editing, setEditing] = useState(false);
  const [legalForm, setLegalForm] = useState(entity.legalForm ?? '');
  const [taxId, setTaxId] = useState(entity.taxId);
  const [krs, setKrs] = useState(entity.krsOrCeidg ?? '');
  const [regon, setRegon] = useState(entity.regon ?? '');
  const [city, setCity] = useState(entity.headquartersCity ?? '');
  const [pkdRaw, setPkdRaw] = useState((entity.pkdCodes ?? []).join(', '));
  const [website, setWebsite] = useState(entity.websiteUrl ?? '');
  const [evCurrent, setEvCurrent] = useState(entity.evFleetCurrent ?? 0);
  const [evTarget, setEvTarget] = useState(entity.evFleetTarget ?? 0);
  const [mission, setMission] = useState(
    locale === 'pl' ? entity.missionPl ?? entity.sectorPl : entity.missionEn ?? entity.sectorEn,
  );

  useEffect(() => {
    setEditing(false);
    setLegalForm(entity.legalForm ?? '');
    setTaxId(entity.taxId);
    setKrs(entity.krsOrCeidg ?? '');
    setRegon(entity.regon ?? '');
    setCity(entity.headquartersCity ?? '');
    setPkdRaw((entity.pkdCodes ?? []).join(', '));
    setWebsite(entity.websiteUrl ?? '');
    setEvCurrent(entity.evFleetCurrent ?? 0);
    setEvTarget(entity.evFleetTarget ?? 0);
    setMission(
      locale === 'pl' ? entity.missionPl ?? entity.sectorPl : entity.missionEn ?? entity.sectorEn,
    );
  }, [entity, locale]);

  const canEdit = session.mode === 'master_admin' || session.allowedMethods.includes('PATCH');

  const entityApps = apps.filter((a) => a.entityId === entity.id || a.entityId === 'all');
  const entityProducts = products.filter((p) => p.entityId === entity.id);
  const entityGrants = grants.filter((g) => g.entityScopes.includes(entity.id));
  const entityPartners = partners.filter((p) => p.entityScopes.includes(entity.id));
  const entityLeads = leads.filter((l) => l.entityId === entity.id);
  const totalSellable = entityProducts.reduce((s, p) => s + getSellableStock(p), 0);
  const grantPotential = entityGrants.reduce((s, g) => s + g.maxAmountPln, 0);
  const visibleTabs = allEntities.filter(
    (e) => session.allowAllEntities || session.allowedEntities.includes(e.id),
  );

  const handleSave = () => {
    const parsedPkd = pkdRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onUpdateEntityProfile(entity.id, {
      legalForm: legalForm.trim() || entity.legalForm,
      taxId: taxId.trim() || entity.taxId,
      krsOrCeidg: krs.trim(),
      regon: regon.trim(),
      headquartersCity: city.trim(),
      pkdCodes: parsedPkd,
      websiteUrl: website.trim(),
      evFleetCurrent: Math.max(0, Math.round(evCurrent)),
      evFleetTarget: Math.max(0, Math.round(evTarget)),
      ...(locale === 'pl' ? { missionPl: mission.trim() } : { missionEn: mission.trim() }),
    });
    setEditing(false);
  };

  const canSeeSportApps = visibleTabs.some((e) => e.id === 'mikro-kropelka');
  const activeSportMeta = focusedSportAppId
    ? SPORT_APP_MENU_META.find((s) => s.id === focusedSportAppId) ?? null
    : null;
  const activeSportApp = focusedSportAppId
    ? apps.find((a) => a.id === focusedSportAppId) ?? null
    : null;
  const activeSportBook = focusedSportAppId
    ? APP_LEDGER_BOOKS.find((b) => b.appId === focusedSportAppId) ?? null
    : null;
  const activeSportBalance = activeSportBook
    ? computeAppBalanceSheet(activeSportBook, ledgerEntries, invoices)
    : null;

  const renderTabBar = () => (
    <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
      {visibleTabs.map((e) => {
        const active = !focusedSportAppId && e.id === entity.id;
        return (
          <button
            key={e.id}
            type="button"
            onClick={() => onSwitchEntityTab(e.id)}
            className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span
              className="w-2 h-2 rounded-[2px] shrink-0"
              style={{ backgroundColor: e.accentHex }}
              aria-hidden="true"
            />
            {e.name}
          </button>
        );
      })}
      {canSeeSportApps &&
        onSelectSportApp &&
        SPORT_APP_MENU_META.map((sp) => {
          const active = focusedSportAppId === sp.id;
          return (
            <button
              key={sp.id}
              type="button"
              onClick={() => onSelectSportApp(sp.id)}
              className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span
                className="w-2 h-2 rounded-[2px] shrink-0"
                style={{ backgroundColor: sp.accentHex }}
                aria-hidden="true"
              />
              <span>{sp.name}</span>
              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                {sp.shortCode}
              </span>
            </button>
          );
        })}
    </div>
  );

  if (focusedSportAppId && activeSportMeta && activeSportBook && activeSportBalance) {
    const appEntries = ledgerEntries
      .filter((e) => e.appId === focusedSportAppId)
      .slice(0, 6);
    const appInvoices = invoices.filter((i) => i.appId === focusedSportAppId);
    const appAgents = globalAgents.filter(
      (ag) =>
        ag.group === 'sport_hub' ||
        ag.id === 'mtc_mecenas_ai' ||
        ag.id === 'mtc_applications_ai' ||
        ag.id === 'mtc_loi_ai' ||
        ag.id === 'mtc_sponsors_ai',
    );
    const appDocs = globalDocuments.filter(
      (d) => d.appId === focusedSportAppId || d.entityId === 'all',
    );
    const appPartners = globalPartners.filter(
      (p) => p.appIds?.includes(focusedSportAppId),
    );
    const parentEntity = allEntities.find((e) => e.id === 'mikro-kropelka') ?? entity;

    return (
      <div className="space-y-6">
        {renderTabBar()}

        {/* Sport App Workspace Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
              <span
                className="w-2.5 h-2.5 rounded-[2px] inline-block"
                style={{ backgroundColor: activeSportMeta.accentHex }}
              />
              <span>{activeSportMeta.shortCode}</span>
              <span>·</span>
              <span>
                {tx(locale, 'Parent:', 'Podmiot:')} {parentEntity.name} ({parentEntity.taxId})
              </span>
              {activeSportApp?.version && (
                <>
                  <span>·</span>
                  <span>v{activeSportApp.version}</span>
                </>
              )}
              <span>·</span>
              <span className="font-sans font-medium text-emerald-700 dark:text-emerald-400">
                {tx(locale, 'Connected · Isolated Book', 'Połączona · Odrębna księga')}
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {activeSportMeta.name}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
              {locale === 'pl' ? activeSportMeta.taglinePl : activeSportMeta.taglineEn}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateModule('global-agents', 'sport-hub')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Network className="w-3.5 h-3.5" />
              {tx(locale, 'Sport Hub AI (5)', 'Agenci Sport Hub (5)')}
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('accounting', focusedSportAppId)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {tx(locale, `Ledger & Balance (${activeSportMeta.shortCode})`, `Księga i bilans (${activeSportMeta.shortCode})`)}
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('global-agents', 'mecenas')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Scale className="w-3.5 h-3.5" />
              {tx(locale, 'Mecenas AI', 'Mecenas AI')}
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('syndication', 'offers')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Workflow className="w-3.5 h-3.5" />
              {tx(locale, 'Marketplace', 'Marketplace')}
            </button>
            {activeSportApp && (
              <button
                type="button"
                onClick={() => onSyncApp(activeSportApp)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {tx(locale, 'Sync', 'Synchronizuj')}
              </button>
            )}
          </div>
        </div>

        {/* 4-Column Flat KPI Strip (Live Automated Double-Entry Balance) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(locale, 'Net Revenue (App Book)', 'Przychody netto (księga apki)')}
            </p>
            <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {formatPln(activeSportBalance.revenueNetPln)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {activeSportBalance.entryCount} {tx(locale, 'entries', 'zapisów')} · {appInvoices.length}{' '}
              {tx(locale, 'invoices', 'faktur')}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(locale, 'Net Operating Costs', 'Koszty netto')}
            </p>
            <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {formatPln(activeSportBalance.costsNetPln)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              VAT {tx(locale, 'net', 'saldo')}: {formatPln(activeSportBalance.vatNetDuePln)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(locale, 'Net Operating Result', 'Wynik operacyjny netto')}
            </p>
            <p
              className={`mt-1.5 text-xl font-semibold font-mono tabular-nums ${
                activeSportBalance.operatingResultNetPln >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {formatPln(activeSportBalance.operatingResultNetPln)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {tx(locale, 'Margin', 'Marża')}: {activeSportBalance.grossMarginPct.toFixed(1)}%
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(locale, 'Balance Sheet (Assets = Equity+Liab)', 'Bilans (Aktywa = Pasywa)')}
            </p>
            <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {formatPln(activeSportBalance.totalAssetsPln)}
            </p>
            <p className="mt-1 text-xs tabular-nums flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              {activeSportBalance.isBalanced
                ? tx(locale, 'Balanced (Wn = Ma · Δ 0.00)', 'Zbilansowany (Wn = Ma · Δ 0,00)')
                : `Δ ${formatPln(activeSportBalance.balanceDeltaPln)}`}
            </p>
          </div>
        </div>

        {/* Two-Column Split: Ledger Preview + Marketplace Categories */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <section className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(locale, `Isolated Accounting Ledger (${activeSportMeta.shortCode})`, `Odrębna księga rachunkowa (${activeSportMeta.shortCode})`)}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    locale,
                    `Opening capital ${formatPln(activeSportBook.openingCapitalPln)} · Cash ${formatPln(activeSportBalance.cashAndBankPln)}`,
                    `Kapitał początkowy ${formatPln(activeSportBook.openingCapitalPln)} · Środki pieniężne ${formatPln(activeSportBalance.cashAndBankPln)}`,
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('accounting', focusedSportAppId)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {tx(locale, 'Open full balance sheet', 'Pełny bilans i zapisy')}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 font-medium">{tx(locale, 'Entry', 'Numer')}</th>
                    <th className="py-2.5 px-3 font-medium">{tx(locale, 'Date', 'Data')}</th>
                    <th className="py-2.5 px-3 font-medium">{tx(locale, 'Description', 'Opis')}</th>
                    <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Gross PLN', 'Brutto PLN')}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Status', 'Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {appEntries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-slate-400">
                        {tx(locale, 'No ledger entries for this app yet.', 'Brak zapisów księgowych dla tej aplikacji.')}
                      </td>
                    </tr>
                  ) : (
                    appEntries.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {row.entryNumber}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          <div className="truncate max-w-[280px]">{row.description}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                          {formatPln(row.grossPln)}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <span
                            className={
                              row.status === 'approved'
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : row.status === 'rejected'
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {row.status === 'approved'
                              ? tx(locale, 'Approved', 'Zaksięgowany')
                              : row.status === 'rejected'
                                ? tx(locale, 'Rejected', 'Odrzucony')
                                : tx(locale, 'Draft', 'Szkic')}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Marketplace Categories (6)', 'Kategorie Marketplace (6)')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateModule('syndication', 'mappings')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {tx(locale, 'Mappings', 'Mapowanie')}
              </button>
            </div>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {SPORT_MARKETPLACE_CATEGORIES.map((cat) => (
                <li key={cat.key} className="px-5 py-2.5">
                  <div className="font-medium text-slate-900 dark:text-white">
                    {locale === 'pl' ? cat.pl : cat.en}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                    {cat.channels}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Dedicated AI Agents & Documents with Mecenas AI Pre-Approval */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, `Assigned AI Agents (${appAgents.length})`, `Przypisani agenci AI (${appAgents.length})`)}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateModule('global-agents', 'sport-hub')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {tx(locale, 'Open console', 'Otwórz konsolę')}
              </button>
            </div>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {appAgents.map((ag) => (
                <li key={ag.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white truncate">
                      {ag.codeName}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {locale === 'pl' ? ag.titlePl : ag.titleEn}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateModule(
                        'global-agents',
                        ag.id === 'mtc_mecenas_ai' ? 'mecenas' : 'sport-hub',
                      )
                    }
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    {ag.status === 'active'
                      ? tx(locale, 'Run', 'Uruchom')
                      : tx(locale, 'Paused', 'Wstrzymany')}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Applications, LOIs & Mecenas AI', 'Wnioski, LOI i audyt Mecenas AI')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateModule('global-agents', 'documents')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {tx(locale, 'All documents', 'Wszystkie dokumenty')}
              </button>
            </div>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-xs flex-1">
              {appDocs.length === 0 ? (
                <li className="px-5 py-6 text-center text-slate-500 dark:text-slate-400">
                  {tx(locale, 'No draft documents yet.', 'Brak szkiców dokumentów.')}
                </li>
              ) : (
                appDocs.map((doc) => {
                  const verdict = doc.legalReview?.status;
                  return (
                    <li key={doc.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {doc.refCode} · {doc.status}
                        </div>
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {doc.title}
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[11px] whitespace-nowrap shrink-0 ${
                          verdict === 'passed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : verdict === 'warnings'
                              ? 'text-amber-700 dark:text-amber-400'
                              : verdict === 'blocked'
                                ? 'text-red-700 dark:text-red-400 font-semibold'
                                : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {verdict
                          ? `Mecenas: ${verdict.toUpperCase()}`
                          : tx(locale, 'Awaiting audit', 'Do audytu')}
                      </span>
                    </li>
                  );
                })
              )}
            </ul>
            {appPartners.length > 0 && (
              <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                  {appPartners.length}{' '}
                  {tx(locale, 'linked partners in shared registry', 'przypisanych partnerów we wspólnej bazie')}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateModule('global-agents', 'partners')}
                  className="font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {tx(locale, 'View registry', 'Otwórz bazę')}
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Technical Integration & Central Legal Footer */}
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
          <div className="space-y-1 min-w-0">
            <div className="font-semibold text-slate-900 dark:text-white">
              {tx(locale, 'App Integration & Central Terms', 'Integracja aplikacji i centralne regulaminy')}
            </div>
            <div className="font-mono text-slate-500 dark:text-slate-400 truncate">
              API: {activeSportApp?.endpointUrl ?? `/api/v1/apps/${focusedSportAppId}`}
            </div>
            <div className="text-slate-500 dark:text-slate-400">
              {tx(locale, 'Last sync:', 'Ostatnia synchronizacja:')}{' '}
              {activeSportApp ? formatShortTime(activeSportApp.lastSyncAt) : '—'} ·{' '}
              {activeSportApp?.recordsExchanged24h.toLocaleString() ?? 0}{' '}
              {tx(locale, 'records / 24h', 'rekordów / 24h')}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateModule('studio', 'legal')}
              className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {tx(locale, 'Terms & Privacy (MTC OS)', 'Regulaminy i RODO (MTC OS)')}
            </button>
            <a
              href={activeSportBook.webnodeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline"
            >
              Webnode
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Direct 7-Workspace Horizontal Tabs (5 Entities + 2 Sport Apps) */}
      {renderTabBar()}

      {/* Entity Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
            <span
              className="w-2.5 h-2.5 rounded-[2px] inline-block"
              style={{ backgroundColor: entity.accentHex }}
            />
            <span>{entity.shortCode}</span>
            <span>·</span>
            <span>{entity.taxId}</span>
            <span>·</span>
            <span>{entity.apiNamespace}</span>
            {entity.foundingStage && (
              <>
                <span>·</span>
                <span className="font-sans font-medium text-blue-700 dark:text-blue-400">
                  {locale === 'pl'
                    ? FOUNDING_STAGE_LABELS[entity.foundingStage].pl
                    : FOUNDING_STAGE_LABELS[entity.foundingStage].en}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {entity.name}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            {locale === 'pl'
              ? entity.missionPl ?? entity.sectorPl
              : entity.missionEn ?? entity.sectorEn}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {entity.id === 'dillocrocodillo' && (
            <>
              <button
                type="button"
                onClick={() => onNavigateModule('reptiles')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {tx(locale, 'Crocodile Cards & Zoo', 'Karty krokodyli i ZOO')}
              </button>
              <button
                type="button"
                onClick={() => onNavigateModule('patterns')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Scissors className="w-3.5 h-3.5" />
                {tx(locale, 'Sewing Studio', 'Szwalnia')}
              </button>
            </>
          )}
          {entity.id === 'rec-global-eco' && (
            <button
              type="button"
              onClick={() => onNavigateModule('fleet')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <MapIcon className="w-3.5 h-3.5" />
              {tx(locale, 'Live Fleet Map', 'Mapa floty live')}
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenAiAgent('grants', entity.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
          >
            <Brain className="w-3.5 h-3.5" />
            {tx(locale, 'Find Grants (AI)', 'Dofinansowania AI')}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, '30d Gross Revenue', 'Przychód 30 dni')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(entity.monthlyRevenuePln, locale)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {entity.activeOrdersCount} {tx(locale, 'active orders', 'aktywnych zamówień')} · VAT {entity.defaultVatPct}%
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Sellable Inventory', 'Stany magazynowe')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {totalSellable.toLocaleString()} szt.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
            {entityProducts.length} SKU · {entity.warehouseCode}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'EV Fleet Electrification', 'Oflotowanie EV / cel')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {entity.evFleetCurrent ?? 0} / {entity.evFleetTarget ?? 0} EV
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'NaszEauto / e-HDV eligible', 'kwalifikacja NaszEauto / e-HDV')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Matched Grant Pool', 'Dopasowane dotacje')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(grantPotential, locale)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {entityGrants.length} {tx(locale, 'programs', 'programów')} · {entityPartners.length}{' '}
            {tx(locale, 'partners', 'partnerów')}
          </p>
        </div>
      </div>

      {/* Special Integrated Ghost Drive OS Panel (synced from My Apps) */}
      {entity.id === 'ghost-drive' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Car className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                {tx(
                  locale,
                  'Ghost Drive Core OS — Integrated from My Apps',
                  'Ghost Drive Core OS — Podpięty z zakładki „Moje aplikacje”',
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tx(
                  locale,
                  'Unified OBD-II/HUD hardware provisioning, EV battery SoH monitoring, zero-emission route logs for NFOŚiGW grants, and stealth driver telemetry.',
                  'Zunifikowana telemetria OBD-II/HUD, diagnostyka baterii EV (SoH), raporty bezemisyjności pod dotacje NFOŚiGW oraz zarządzanie oflotowaniem całej MTC Grupa.',
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('apps')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <AppWindow className="w-3.5 h-3.5" />
              {tx(locale, 'Open in My Apps', 'Otwórz w Moich aplikacjach')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1">
              <div className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                <BatteryCharging className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                {tx(locale, 'EV Fleet Telemetry Sync', 'Telemetria e-Flot EV')}
              </div>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                9 EV / 42 target
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                {tx(
                  locale,
                  'Avg. battery SoH 97.4% · Live CO₂ savings feed for Rec Global Eco & MTC Grupa.',
                  'Śr. kondycja baterii SoH 97,4% · Automatyczny rejestr redukcji CO₂ dla całej grupy.',
                )}
              </p>
            </div>
            <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1">
              <div className="font-medium text-slate-900 dark:text-white">
                {tx(locale, 'HUD & OBD-II Active Nodes', 'Aktywne moduły HUD & OBD-II')}
              </div>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                2 791 events / 24h
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                {tx(
                  locale,
                  'HMAC-SHA256 bridge syncing device serial keys directly with fulfillment orders.',
                  'Most HMAC-SHA256 wiążący numery seryjne sprzętu bezpośrednio z zamówieniami.',
                )}
              </p>
            </div>
            <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1">
              <div className="font-medium text-slate-900 dark:text-white">
                {tx(locale, 'Grant & Co-Financing Link', 'Wsparcie wniosków o dotacje')}
              </div>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                FENG · NFOŚiGW · KPO
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                {tx(
                  locale,
                  'Provides auditable mileage & kWh logs required by NaszEauto & e-HDV programs.',
                  'Generuje weryfikowalne raporty przebiegu i kWh wymagane w programach e-floty.',
                )}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Business Registry Database Card (Editable) */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              {tx(locale, 'Updated Business Registry Record', 'Zaktualizowana baza działalności podmiotu')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tx(
                locale,
                'Authoritative legal & PKD data automatically injected into AI grant applications and partner RFPs.',
                'Dane rejestrowe i kody PKD automatycznie wykorzystywane przez agentów AI przy tworzeniu wniosków o dotacje i umów.',
              )}
            </p>
          </div>
          {!editing ? (
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {tx(locale, 'Edit Registry', 'Edytuj bazę')}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700"
              >
                <X className="w-3.5 h-3.5" />
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                <Save className="w-3.5 h-3.5" />
                {tx(locale, 'Save Registry', 'Zapisz zmiany')}
              </button>
            </div>
          )}
        </div>

        <div className="p-5">
          {!editing ? (
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">{tx(locale, 'Legal form', 'Forma prawna')}</dt>
                <dd className="font-medium text-slate-900 dark:text-white mt-0.5">{entity.legalForm ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">NIP / KRS / REGON</dt>
                <dd className="font-mono text-slate-900 dark:text-white mt-0.5">
                  {entity.taxId} · {entity.krsOrCeidg ?? '—'} · {entity.regon ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">{tx(locale, 'HQ / Warehouse', 'Siedziba / Magazyn')}</dt>
                <dd className="text-slate-900 dark:text-white mt-0.5">
                  {entity.headquartersCity ?? 'PL'} · <span className="font-mono">{entity.warehouseCode}</span>
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">{tx(locale, 'Compliance Gate', 'Zgodność')}</dt>
                <dd className="mt-0.5 flex items-center gap-1.5">
                  {entity.regulated ? (
                    <span className="inline-flex items-center gap-1 font-medium text-red-700 dark:text-red-400">
                      <ShieldAlert className="w-3.5 h-3.5" /> EU MDR Class IIa
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" /> Standard EU / CE
                    </span>
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500 dark:text-slate-400">{tx(locale, 'PKD Activity Codes', 'Kody PKD działalności')}</dt>
                <dd className="font-mono text-slate-900 dark:text-white mt-0.5">
                  {(entity.pkdCodes ?? []).join(' · ') || '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500 dark:text-slate-400">{tx(locale, 'Website / Funding Tags', 'Strona / Obszary dotacji')}</dt>
                <dd className="font-mono text-slate-700 dark:text-slate-300 mt-0.5 truncate">
                  {entity.websiteUrl ?? '—'} · {(entity.fundingTags ?? []).join(', ')}
                </dd>
              </div>
            </dl>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Legal form', 'Forma prawna')}</span>
                <input value={legalForm} onChange={(e) => setLegalForm(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">NIP</span>
                <input value={taxId} onChange={(e) => setTaxId(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">KRS / CEIDG</span>
                <input value={krs} onChange={(e) => setKrs(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">REGON</span>
                <input value={regon} onChange={(e) => setRegon(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'City', 'Miasto')}</span>
                <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'PKD codes (comma)', 'Kody PKD (po przecinku)')}</span>
                <input value={pkdRaw} onChange={(e) => setPkdRaw(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Website URL', 'Adres WWW')}</span>
                <input value={website} onChange={(e) => setWebsite(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-500">{tx(locale, 'EV now', 'Auta EV')}</span>
                  <input type="number" value={evCurrent} onChange={(e) => setEvCurrent(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">{tx(locale, 'EV goal', 'Cel EV')}</span>
                  <input type="number" value={evTarget} onChange={(e) => setEvTarget(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
                </label>
              </div>
              <label className="sm:col-span-2 lg:col-span-4 space-y-1">
                <span className="text-slate-500">{tx(locale, 'Entity profile & mission', 'Opis działalności i misja')}</span>
                <textarea rows={2} value={mission} onChange={(e) => setMission(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              </label>
            </div>
          )}
        </div>
      </section>

      {/* Two-Column Linked Apps + Grants/Partners */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AppWindow className="w-4 h-4 text-slate-500" />
              {tx(locale, 'Connected Apps (My Apps)', 'Podpięte aplikacje (Moje aplikacje)')}
            </h3>
            <button
              type="button"
              onClick={() => onNavigateModule('apps')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
            >
              {tx(locale, 'Manage all', 'Wszystkie')}
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {entityApps.map((app) => (
              <div key={app.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {app.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {locale === 'pl' ? app.descriptionPl : app.descriptionEn}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                    {app.source} · {app.recordsExchanged24h} rec/24h · {formatShortTime(app.lastSyncAt).slice(11, 16)} UTC
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSyncApp(app)}
                  className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx(locale, 'Sync', 'Sync')}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-500" />
              {tx(locale, 'Matched Funding & Partners', 'Dotacje, partnerzy i leady')}
            </h3>
            <button
              type="button"
              onClick={() => onOpenAiAgent('partners', entity.id)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
            >
              {tx(locale, 'Open AI Brain', 'Mózg AI')}
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {entityGrants.slice(0, 3).map((g) => (
              <div key={g.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-white truncate">{g.title}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {g.institution} · {tx(locale, 'up to', 'do')} {g.fundingIntensityPct}% · fit {g.fitScore}%
                  </div>
                </div>
                <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                  {formatPln(g.maxAmountPln, locale)}
                </span>
              </div>
            ))}
            {entityPartners.slice(0, 2).map((p) => (
              <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs bg-slate-50/50 dark:bg-slate-950/30">
                <div className="min-w-0 flex items-center gap-2">
                  <Handshake className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <div className="truncate">
                    <span className="font-medium text-slate-900 dark:text-white">{p.name}</span>{' '}
                    <span className="text-slate-500">({p.track})</span>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-slate-500 shrink-0">{p.status}</span>
              </div>
            ))}
            {entityLeads.length > 0 && (
              <div className="px-5 py-2.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>
                  {entityLeads.length} {tx(locale, 'active client leads', 'aktywnych leadów B2B')}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenAiAgent('ops', entity.id)}
                  className="text-blue-700 dark:text-blue-400 hover:underline"
                >
                  {tx(locale, 'Review leads', 'Zobacz leady')}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Quick Shortcuts to Entity Operations */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        {(
          [
            { mod: 'catalog', pl: 'Katalog SKU podmiotu', en: 'Entity SKU Catalog' },
            { mod: 'syndication', pl: 'Syndykacja OLX/Allegro/Amazon', en: 'Marketplace Syndication' },
            { mod: 'orders', pl: 'Zamówienia i wysyłki', en: 'Orders & Fulfillment' },
            { mod: 'social', pl: 'Social Media i reklamy', en: 'Social Media & Ads' },
          ] as { mod: ModuleId; pl: string; en: string }[]
        ).map((s) => (
          <button
            key={s.mod}
            type="button"
            onClick={() => onNavigateModule(s.mod)}
            className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left flex items-center justify-between gap-2 font-medium text-slate-800 dark:text-slate-100"
          >
            <span className="truncate">{tx(locale, s.en, s.pl)}</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
}
