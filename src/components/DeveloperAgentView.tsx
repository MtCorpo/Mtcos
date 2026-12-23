import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Globe,
  Loader2,
  MapPin,
  Plus,
  Printer,
  Radar,
  Receipt,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  fetchDeveloperLicenseCatalog,
  invokeDeveloperAgentAi,
  scanDeveloperExpansion,
  verifyDeveloperContract,
  type DeveloperContractInput,
  type DeveloperContractResult,
  type DeveloperDocType,
  type DeveloperPartyType,
  type ExpansionScanResult,
  type MtcLicenseAppCatalogItem,
  type MtcLicenseAppId,
} from '../lib/aiClient';
import { tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type { ActiveSession, Locale } from '../types/mtc';

interface DeveloperAgentViewProps {
  locale: Locale;
  session: ActiveSession;
  onLogAudit: (action: string, reason: string, outcome: 'ALLOW' | 'DENY') => void;
}

type DevTab = 'contracts' | 'hubs' | 'settlements' | 'expansion';

interface SavedContractRecord {
  id: string;
  docType: DeveloperDocType;
  partyName: string;
  partyType: DeveloperPartyType;
  country: string;
  city: string;
  venueType: string;
  selectedApps: MtcLicenseAppId[];
  monthlyFee: number;
  currency: 'PLN' | 'EUR' | 'USD';
  score: number;
  status: 'approved' | 'review' | 'blocked';
  draftText: string;
  createdAt: string;
}

interface DeveloperHubRecord {
  id: string;
  name: string;
  city: string;
  country: string;
  venueType: 'Galeria handlowa' | 'Hub małego miasta' | 'Miejsce społeczne' | 'Park handlowy';
  premisesCount: number;
  areaSqm: number;
  status: 'Planowany' | 'LOI wysłane' | 'Umowa B2B' | 'Aktywny';
  apps: MtcLicenseAppId[];
  developerName: string;
}

interface DeveloperSettlementRecord {
  id: string;
  counterparty: string;
  city: string;
  category: 'Opłata licencyjna B2B' | 'Udział w przychodach' | 'Wykup licencji (Buyout)' | 'Obsługa lokalu / Marketplace';
  amount: number;
  currency: 'PLN' | 'EUR' | 'USD';
  status: 'Szkic' | 'Do akceptacji' | 'Rozliczone';
  period: string;
}

const STORAGE_CONTRACTS = 'mtc_dev_contracts_v1';
const STORAGE_HUBS = 'mtc_dev_hubs_v1';
const STORAGE_SETTLEMENTS = 'mtc_dev_settlements_v1';

const DEFAULT_HUBS: DeveloperHubRecord[] = [
  {
    id: 'hub-seed-1',
    name: 'Hub Centralny — Mazowsze (Wzór)',
    city: 'Radom',
    country: 'Polska',
    venueType: 'Galeria handlowa',
    premisesCount: 4,
    areaSqm: 120,
    status: 'Planowany',
    apps: ['mk-express', 'mk-ai-sport', 'kropelka-sport', 'dillocrocodillo', 'wholesale-marketplace'],
    developerName: 'Plan sieci 50 hubów',
  },
  {
    id: 'hub-seed-2',
    name: 'Hub Lokalny — Świętokrzyskie (Wzór)',
    city: 'Kielce',
    country: 'Polska',
    venueType: 'Park handlowy',
    premisesCount: 3,
    areaSqm: 85,
    status: 'Planowany',
    apps: ['mk-express', 'ghost-drive', 'rec-global-eco', 'mtc-work', 'wholesale-marketplace'],
    developerName: 'Plan sieci 50 hubów',
  },
  {
    id: 'hub-seed-3',
    name: 'Punkt Społeczno-Sportowy (Wzór)',
    city: 'Zamość',
    country: 'Polska',
    venueType: 'Miejsce społeczne',
    premisesCount: 3,
    areaSqm: 64,
    status: 'Planowany',
    apps: ['mk-express', 'kropelka-sport', 'dillocrocodillo', 'wholesale-marketplace'],
    developerName: 'Inwestor indywidualny (B2B)',
  },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function DeveloperAgentView({
  locale,
  session,
  onLogAudit,
}: DeveloperAgentViewProps) {
  const canWrite = hasModulePermission(session, 'developer-agent', 'write');

  const [tab, setTab] = useState<DevTab>('contracts');
  const [catalog, setCatalog] = useState<MtcLicenseAppCatalogItem[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Saved records (localStorage)
  const [contracts, setContracts] = useState<SavedContractRecord[]>(() =>
    loadJson<SavedContractRecord[]>(STORAGE_CONTRACTS, []),
  );
  const [hubs, setHubs] = useState<DeveloperHubRecord[]>(() =>
    loadJson<DeveloperHubRecord[]>(STORAGE_HUBS, DEFAULT_HUBS),
  );
  const [settlements, setSettlements] = useState<DeveloperSettlementRecord[]>(() =>
    loadJson<DeveloperSettlementRecord[]>(STORAGE_SETTLEMENTS, []),
  );

  // Contract creator / verifier form
  const [form, setForm] = useState<DeveloperContractInput>({
    docType: 'b2b_license',
    partyType: 'developer_company',
    partyName: '',
    country: 'Polska',
    city: '',
    venueType: 'Galeria handlowa',
    areaSqm: 45,
    selectedApps: ['mk-express', 'mk-ai-sport', 'dillocrocodillo', 'wholesale-marketplace'],
    monthlyFee: 1800,
    currency: 'PLN',
    revenueSharePct: 10,
    buyoutEnabled: true,
    buyoutPrice: 65000,
    nonFranchiseConfirmed: true,
    sharedMarketplaceEnabled: true,
    termMonths: 24,
  });
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState<DeveloperContractResult | null>(null);

  // New hub form
  const [newHubName, setNewHubName] = useState('');
  const [newHubCity, setNewHubCity] = useState('');
  const [newHubCountry, setNewHubCountry] = useState('Polska');
  const [newHubVenue, setNewHubVenue] = useState<DeveloperHubRecord['venueType']>('Hub małego miasta');
  const [newHubPremises, setNewHubPremises] = useState(3);
  const [newHubArea, setNewHubArea] = useState(75);
  const [newHubDev, setNewHubDev] = useState('');

  // New settlement form
  const [setParty, setSetParty] = useState('');
  const [setCity, setSetCity] = useState('');
  const [setCategory, setSetCategory] =
    useState<DeveloperSettlementRecord['category']>('Opłata licencyjna B2B');
  const [setAmount, setSetAmount] = useState('');
  const [setCurrency, setSetCurrency] = useState<'PLN' | 'EUR' | 'USD'>('PLN');
  const [setPeriod, setSetPeriod] = useState(() => new Date().toISOString().slice(0, 7));

  // Expansion scan + AI Agent
  const [scanResult, setScanResult] = useState<ExpansionScanResult | null>(null);
  const [scanBusy, setScanBusy] = useState(false);
  const [autoVerifyEnabled, setAutoVerifyEnabled] = useState(true);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<{
    text: string;
    sources: { title: string; uri: string }[];
    timestamp: string;
  } | null>(null);

  useEffect(() => {
    void fetchDeveloperLicenseCatalog()
      .then(setCatalog)
      .catch(() => {
        // graceful fallback
      });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONTRACTS, JSON.stringify(contracts));
    } catch {
      // ignore
    }
  }, [contracts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HUBS, JSON.stringify(hubs));
    } catch {
      // ignore
    }
  }, [hubs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTLEMENTS, JSON.stringify(settlements));
    } catch {
      // ignore
    }
  }, [settlements]);

  const existingCities = useMemo(
    () => Array.from(new Set(hubs.map((h) => h.city.trim()).filter(Boolean))),
    [hubs],
  );

  const totalPremises = useMemo(
    () => hubs.reduce((sum, h) => sum + (Number(h.premisesCount) || 0), 0),
    [hubs],
  );

  const runExpansionScan = useCallback(async () => {
    setScanBusy(true);
    try {
      const res = await scanDeveloperExpansion(existingCities);
      setScanResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd skanowania ekspansji.');
    } finally {
      setScanBusy(false);
    }
  }, [existingCities]);

  useEffect(() => {
    void runExpansionScan();
  }, [runExpansionScan]);

  // Periodic automatic verification check while panel is open
  useEffect(() => {
    if (!autoVerifyEnabled) return;
    const timer = window.setInterval(() => {
      void runExpansionScan();
    }, 120_000);
    return () => window.clearInterval(timer);
  }, [autoVerifyEnabled, runExpansionScan]);

  const copyText = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const downloadTextFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleAppInForm = (appId: MtcLicenseAppId) => {
    setForm((prev) => {
      const exists = prev.selectedApps.includes(appId);
      const nextApps = exists
        ? prev.selectedApps.filter((id) => id !== appId)
        : [...prev.selectedApps, appId];
      // Auto-suggest MK Express when picking sports apps
      if (
        !exists &&
        (appId === 'mk-ai-sport' || appId === 'kropelka-sport') &&
        !nextApps.includes('mk-express')
      ) {
        nextApps.push('mk-express');
      }
      return { ...prev, selectedApps: nextApps };
    });
  };

  const handleVerifyAndDraft = async (e: FormEvent) => {
    e.preventDefault();
    setVerifyBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await verifyDeveloperContract(form);
      setVerifyResult(res);
      onLogAudit(
        `Verified B2B ${form.docType} (${form.country})`,
        `Score ${res.score}% · ${res.status}`,
        res.status === 'blocked' ? 'DENY' : 'ALLOW',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd weryfikacji umowy.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSaveContract = () => {
    if (!verifyResult || !canWrite) return;
    const record: SavedContractRecord = {
      id: `cnt-${Date.now().toString(36)}`,
      docType: form.docType,
      partyName: form.partyName.trim() || 'Bez nazwy',
      partyType: form.partyType,
      country: form.country.trim(),
      city: form.city.trim(),
      venueType: form.venueType,
      selectedApps: form.selectedApps,
      monthlyFee: form.monthlyFee,
      currency: form.currency,
      score: verifyResult.score,
      status: verifyResult.status,
      draftText: verifyResult.draftText,
      createdAt: new Date().toISOString(),
    };
    setContracts((prev) => [record, ...prev]);
    setNotice(
      tx(locale, 'Saved agreement draft to MTC OS registry.', 'Zapisano projekt umowy w rejestrze MTC OS.'),
    );
  };

  const handleAddHub = (e: FormEvent) => {
    e.preventDefault();
    if (!newHubCity.trim()) return;
    const rec: DeveloperHubRecord = {
      id: `hub-${Date.now().toString(36)}`,
      name: newHubName.trim() || `Hub ${newHubCity.trim()}`,
      city: newHubCity.trim(),
      country: newHubCountry.trim() || 'Polska',
      venueType: newHubVenue,
      premisesCount: Math.max(1, Number(newHubPremises) || 1),
      areaSqm: Math.max(10, Number(newHubArea) || 20),
      status: 'Planowany',
      apps: ['mk-express', 'dillocrocodillo', 'wholesale-marketplace'],
      developerName: newHubDev.trim() || 'Deweloper / Inwestor B2B',
    };
    setHubs((prev) => [rec, ...prev]);
    setNewHubName('');
    setNewHubCity('');
    setNewHubDev('');
    setNotice(tx(locale, 'Added hub to 50-hub roadmap.', 'Dodano hub / lokale do planu 50 hubów.'));
  };

  const handleAddSettlement = (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(setAmount.replace(',', '.'));
    if (!setParty.trim() || !Number.isFinite(numeric) || numeric <= 0) return;
    const rec: DeveloperSettlementRecord = {
      id: `set-${Date.now().toString(36)}`,
      counterparty: setParty.trim(),
      city: setCity.trim() || '—',
      category: setCategory,
      amount: numeric,
      currency: setCurrency,
      status: 'Szkic',
      period: setPeriod,
    };
    setSettlements((prev) => [rec, ...prev]);
    setSetParty('');
    setSetCity('');
    setSetAmount('');
  };

  const exportSettlementsCsv = () => {
    const header = 'Kontrahent;Miasto;Kategoria;Kwota;Waluta;Status;Okres';
    const rows = settlements.map(
      (s) =>
        `"${s.counterparty}";"${s.city}";"${s.category}";${s.amount};${s.currency};"${s.status}";${s.period}`,
    );
    downloadTextFile('mtc-rozliczenia-deweloperzy.csv', `${header}\n${rows.join('\n')}`);
  };

  const handleAskDeveloperAi = async (preset?: string) => {
    const prompt = (preset ?? aiPrompt).trim();
    if (!prompt || aiBusy) return;
    setAiBusy(true);
    setError(null);
    try {
      const res = await invokeDeveloperAgentAi({
        prompt,
        locale,
        useSearchGrounding: true,
        hubsCount: hubs.length,
        premisesCount: totalPremises,
        existingCities,
      });
      setAiAnswer(res);
      if (!preset) setAiPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd odpowiedzi MTCDeveloper Agent.');
    } finally {
      setAiBusy(false);
    }
  };

  const settlementTotalsByCurrency = useMemo(() => {
    const map: Record<'PLN' | 'EUR' | 'USD', number> = { PLN: 0, EUR: 0, USD: 0 };
    for (const s of settlements) {
      map[s.currency] += s.amount;
    }
    return map;
  }, [settlements]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-blue-700 dark:text-blue-400" />
            {tx(
              locale,
              'MTCDeveloper Agent — B2B Licensing & Global Hubs',
              'MTCDeveloper Agent — Umowy B2B, Licencje & Sieć 50 Hubów',
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tx(
              locale,
              'Strictly B2B licensing (NO franchise) for private investors, developers, malls & community spaces with centralized MTC OS settlements.',
              'Wyłącznie proste umowy B2B (BEZ franczyzy) dla osób fizycznych, inwestorów, deweloperów, galerii handlowych i miejsc społecznych z rozliczeniami w MTC OS.',
            )}
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={autoVerifyEnabled}
            onChange={(e) => setAutoVerifyEnabled(e.target.checked)}
            className="accent-emerald-600"
          />
          {tx(locale, 'Auto-verify coverage', 'Auto-weryfikacja ekspansji')}
        </label>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {tx(locale, 'Hub Roadmap', 'Sieć Hubów (cel)')}
          </div>
          <div className="text-xl font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {hubs.length} <span className="text-xs font-normal text-slate-500">/ 50</span>
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {tx(locale, 'Small-Town Premises', 'Lokale obsługi (min. 150)')}
          </div>
          <div className="text-xl font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {totalPremises} <span className="text-xs font-normal text-slate-500">/ 150+</span>
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {tx(locale, 'B2B Agreements / LOIs', 'Zapisane umowy i LOI')}
          </div>
          <div className="text-xl font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {contracts.length}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {tx(locale, 'Settlements (PLN)', 'Rozliczenia MTC OS (PLN)')}
          </div>
          <div className="text-xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
            {settlementTotalsByCurrency.PLN.toLocaleString('pl-PL')} zł
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1 w-fit">
        {(
          [
            { id: 'contracts', icon: FileCheck2, label: tx(locale, 'Licenses & Verifier', 'Umowy & Weryfikator') },
            { id: 'hubs', icon: MapPin, label: tx(locale, '50 Hubs / 150+ Premises', '50 Hubów / 150+ Lokali') },
            { id: 'settlements', icon: Receipt, label: tx(locale, 'Developer Settlements', 'Rozliczenia B2B') },
            { id: 'expansion', icon: Radar, label: tx(locale, 'Expansion Scanner & AI', 'Skaner Ekspansji & AI') },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* TAB 1: CONTRACTS & VERIFIER */}
      {tab === 'contracts' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={(e) => void handleVerifyAndDraft(e)}
            className="xl:col-span-6 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tx(
                locale,
                'Create & Verify B2B License Agreement (Non-Franchise)',
                'Kreator i Weryfikator Umów B2B (Bez franczyzy)',
              )}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tx(locale, 'Document type', 'Rodzaj dokumentu')}
                </label>
                <select
                  value={form.docType}
                  onChange={(e) => setForm((p) => ({ ...p, docType: e.target.value as DeveloperDocType }))}
                  className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="b2b_license">Umowa licencyjna B2B (bez franczyzy)</option>
                  <option value="loi">List intencyjny (LOI) dla dewelopera</option>
                  <option value="offer">Oferta B2B / ogłoszenie lokalu</option>
                  <option value="buyout">Opcja wykupu licencji (Buyout)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tx(locale, 'Partner type', 'Rodzaj strony')}
                </label>
                <select
                  value={form.partyType}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, partyType: e.target.value as DeveloperPartyType }))
                  }
                  className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="individual_investor">Osoba fizyczna / Inwestor</option>
                  <option value="developer_company">Firma deweloperska (B2B)</option>
                  <option value="mall_operator">Galeria / park handlowy</option>
                  <option value="community_space">Miejsce społeczne / edukacyjne</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Nazwa inwestora / dewelopera"
                value={form.partyName}
                onChange={(e) => setForm((p) => ({ ...p, partyName: e.target.value }))}
                className="sm:col-span-3 px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Kraj (np. Polska)"
                value={form.country}
                onChange={(e) => setForm((p) => ({ ...p, country: e.target.value }))}
                className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Miasto"
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="number"
                min={5}
                placeholder="m²"
                value={form.areaSqm}
                onChange={(e) => setForm((p) => ({ ...p, areaSqm: Number(e.target.value) || 0 }))}
                className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div>
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-2">
                {tx(
                  locale,
                  'Select licensed apps (sports apps auto-link MK Express)',
                  'Wybierz licencjonowane aplikacje (sport automatycznie łączy się z MK Express)',
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {catalog.map((app) => {
                  const checked = form.selectedApps.includes(app.id);
                  return (
                    <label
                      key={app.id}
                      className={`flex items-start gap-2 p-2 rounded-md border text-[11px] cursor-pointer transition-colors ${
                        checked
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAppInForm(app.id)}
                        className="mt-0.5 accent-blue-600"
                      />
                      <span className="min-w-0">
                        <span className="font-medium block truncate">{app.name}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {app.regulatoryTier === 'strict'
                            ? 'Wymaga weryfikacji prawnej'
                            : app.usesMkExpress
                              ? 'Wsparcie MK Express'
                              : 'Wspólny Marketplace'}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">Opłata / mies.</label>
                <input
                  type="number"
                  min={0}
                  value={form.monthlyFee}
                  onChange={(e) => setForm((p) => ({ ...p, monthlyFee: Number(e.target.value) || 0 }))}
                  className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">Waluta</label>
                <select
                  value={form.currency}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, currency: e.target.value as 'PLN' | 'EUR' | 'USD' }))
                  }
                  className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="PLN">PLN</option>
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">Udział (%)</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={form.revenueSharePct}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, revenueSharePct: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">Wykup licencji</label>
                <input
                  type="number"
                  min={0}
                  disabled={!form.buyoutEnabled}
                  value={form.buyoutPrice}
                  onChange={(e) => setForm((p) => ({ ...p, buyoutPrice: Number(e.target.value) || 0 }))}
                  className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 disabled:opacity-50"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.nonFranchiseConfirmed}
                  onChange={(e) => setForm((p) => ({ ...p, nonFranchiseConfirmed: e.target.checked }))}
                  className="accent-emerald-600"
                />
                Model B2B — BRAK franczyzy
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.sharedMarketplaceEnabled}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, sharedMarketplaceEnabled: e.target.checked }))
                  }
                  className="accent-blue-600"
                />
                Wspólny Marketplace
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.buyoutEnabled}
                  onChange={(e) => setForm((p) => ({ ...p, buyoutEnabled: e.target.checked }))}
                  className="accent-indigo-600"
                />
                Opcja wykupu licencji
              </label>
            </div>

            <button
              type="submit"
              disabled={verifyBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {verifyBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileCheck2 className="w-4 h-4" />
              )}
              {tx(
                locale,
                'Verify compliance & generate draft',
                'Zweryfikuj zgodność i wygeneruj dokument B2B',
              )}
            </button>
          </form>

          {/* Verification Result & Saved Contracts */}
          <div className="xl:col-span-6 space-y-4">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Verification Result & Draft', 'Wynik weryfikacji i szkic')}
                </h2>
                {verifyResult && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      verifyResult.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : verifyResult.status === 'blocked'
                          ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {verifyResult.score}% ·{' '}
                    {verifyResult.status === 'approved'
                      ? 'GOTOWE'
                      : verifyResult.status === 'blocked'
                        ? 'ZABLOKOWANE'
                        : 'DO PRZEGLĄDU'}
                  </span>
                )}
              </div>

              {!verifyResult ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                  Uzupełnij dane po lewej i kliknij „Zweryfikuj zgodność”, aby sprawdzić wymogi B2B (bez franczyzy) oraz wygenerować gotową umowę / LOI.
                </p>
              ) : (
                <>
                  <div className="space-y-1.5">
                    {verifyResult.checks.map((c) => (
                      <div
                        key={c.id}
                        className="p-2 rounded border border-slate-200 dark:border-slate-800 flex items-start gap-2 text-[11px]"
                      >
                        {c.severity === 'block' && !c.passed ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                        ) : c.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-medium text-slate-900 dark:text-white">{c.labelPl}</div>
                          <div className="text-slate-500 dark:text-slate-400">{c.detailPl}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <pre className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono whitespace-pre-wrap max-h-[260px] overflow-y-auto text-slate-800 dark:text-slate-200">
                    {verifyResult.draftText}
                  </pre>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={handleSaveContract}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Zapisz w rejestrze
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText('draft', verifyResult.draftText)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedId === 'draft' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === 'draft' ? 'Skopiowano' : 'Kopiuj tekst'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `mtc-${form.docType}-${(form.city || 'lokal').toLowerCase()}.txt`,
                          verifyResult.draftText,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Pobierz .txt
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Drukuj
                    </button>
                  </div>
                </>
              )}
            </div>

            {contracts.length > 0 && (
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Zapisane umowy / LOI ({contracts.length})
                </h3>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[200px] overflow-y-auto">
                  {contracts.map((c) => (
                    <div key={c.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {c.partyName} — {c.city}, {c.country}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {c.docType} · {c.score}% · {c.monthlyFee} {c.currency}/mies.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setContracts((prev) => prev.filter((x) => x.id !== c.id))}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 50 HUBS / 150+ PREMISES */}
      {tab === 'hubs' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddHub}
            className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
          >
            <input
              type="text"
              placeholder="Nazwa hubu / projektu"
              value={newHubName}
              onChange={(e) => setNewHubName(e.target.value)}
              className="px-2.5 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="text"
              required
              placeholder="Miasto *"
              value={newHubCity}
              onChange={(e) => setNewHubCity(e.target.value)}
              className="px-2.5 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Kraj"
              value={newHubCountry}
              onChange={(e) => setNewHubCountry(e.target.value)}
              className="px-2.5 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <select
              value={newHubVenue}
              onChange={(e) => setNewHubVenue(e.target.value as DeveloperHubRecord['venueType'])}
              className="px-2.5 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="Hub małego miasta">Hub małego miasta</option>
              <option value="Galeria handlowa">Galeria handlowa</option>
              <option value="Park handlowy">Park handlowy</option>
              <option value="Miejsce społeczne">Miejsce społeczne</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                title="Liczba lokali"
                value={newHubPremises}
                onChange={(e) => setNewHubPremises(Number(e.target.value) || 1)}
                className="w-1/2 px-2 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="number"
                min={10}
                title="Metraż m²"
                value={newHubArea}
                onChange={(e) => setNewHubArea(Number(e.target.value) || 20)}
                className="w-1/2 px-2 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Dodaj hub
            </button>
          </form>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5">Hub / Obiekt</th>
                  <th className="px-3 py-2.5">Lokalizacja</th>
                  <th className="px-3 py-2.5">Typ</th>
                  <th className="px-3 py-2.5 text-center">Lokale</th>
                  <th className="px-3 py-2.5 text-center">m²</th>
                  <th className="px-3 py-2.5">Wspólne aplikacje / MK Express</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Akcja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {hubs.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                      {h.name}
                      <div className="text-[11px] font-normal text-slate-500">{h.developerName}</div>
                    </td>
                    <td className="px-3 py-2.5">{h.city}, {h.country}</td>
                    <td className="px-3 py-2.5">{h.venueType}</td>
                    <td className="px-3 py-2.5 text-center tabular-nums font-semibold">{h.premisesCount}</td>
                    <td className="px-3 py-2.5 text-center tabular-nums">{h.areaSqm}</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {h.apps.join(', ')}
                    </td>
                    <td className="px-3 py-2.5">
                      <select
                        value={h.status}
                        onChange={(e) =>
                          setHubs((prev) =>
                            prev.map((item) =>
                              item.id === h.id
                                ? { ...item, status: e.target.value as DeveloperHubRecord['status'] }
                                : item,
                            ),
                          )
                        }
                        className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="Planowany">Planowany</option>
                        <option value="LOI wysłane">LOI wysłane</option>
                        <option value="Umowa B2B">Umowa B2B</option>
                        <option value="Aktywny">Aktywny</option>
                      </select>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setHubs((prev) => prev.filter((item) => item.id !== h.id))}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SETTLEMENTS */}
      {tab === 'settlements' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(['PLN', 'EUR', 'USD'] as const).map((curr) => (
              <div
                key={curr}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <div className="text-[11px] text-slate-500">Suma rozliczeń ({curr})</div>
                <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {settlementTotalsByCurrency[curr].toLocaleString('pl-PL')} {curr}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddSettlement}
            className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
          >
            <input
              type="text"
              required
              placeholder="Deweloper / inwestor *"
              value={setParty}
              onChange={(e) => setSetParty(e.target.value)}
              className="px-2.5 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Miasto"
              value={setCity}
              onChange={(e) => setSetCity(e.target.value)}
              className="px-2.5 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <select
              value={setCategory}
              onChange={(e) =>
                setSetCategory(e.target.value as DeveloperSettlementRecord['category'])
              }
              className="px-2.5 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="Opłata licencyjna B2B">Opłata licencyjna B2B</option>
              <option value="Udział w przychodach">Udział w przychodach</option>
              <option value="Wykup licencji (Buyout)">Wykup licencji (Buyout)</option>
              <option value="Obsługa lokalu / Marketplace">Obsługa lokalu / Marketplace</option>
            </select>
            <div className="flex gap-1.5">
              <input
                type="number"
                required
                min={1}
                placeholder="Kwota"
                value={setAmount}
                onChange={(e) => setSetAmount(e.target.value)}
                className="w-2/3 px-2 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <select
                value={setCurrency}
                onChange={(e) => setSetCurrency(e.target.value as 'PLN' | 'EUR' | 'USD')}
                className="w-1/3 px-1 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="PLN">PLN</option>
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <input
              type="month"
              value={setPeriod}
              onChange={(e) => setSetPeriod(e.target.value)}
              className="px-2.5 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <div className="flex gap-1.5">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Dodaj
              </button>
              {settlements.length > 0 && (
                <button
                  type="button"
                  onClick={exportSettlementsCsv}
                  className="px-2.5 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  title="Eksport CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </form>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            {settlements.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">
                Brak zapisanych pozycji rozliczeniowych. Dodaj pierwsze rozliczenie z deweloperem lub inwestorem powyżej.
              </p>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5">Kontrahent</th>
                    <th className="px-3 py-2.5">Miasto</th>
                    <th className="px-3 py-2.5">Kategoria</th>
                    <th className="px-3 py-2.5">Okres</th>
                    <th className="px-3 py-2.5 text-right">Kwota</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Usuń</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {settlements.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">{s.counterparty}</td>
                      <td className="px-3 py-2.5">{s.city}</td>
                      <td className="px-3 py-2.5">{s.category}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">{s.period}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                        {s.amount.toLocaleString('pl-PL')} {s.currency}
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={s.status}
                          onChange={(e) =>
                            setSettlements((prev) =>
                              prev.map((item) =>
                                item.id === s.id
                                  ? { ...item, status: e.target.value as DeveloperSettlementRecord['status'] }
                                  : item,
                              ),
                            )
                          }
                          className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="Szkic">Szkic</option>
                          <option value="Do akceptacji">Do akceptacji</option>
                          <option value="Rozliczone">Rozliczone</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSettlements((prev) => prev.filter((item) => item.id !== s.id))}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: EXPANSION SCANNER & AI */}
      {tab === 'expansion' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-blue-600" />
                Gdzie jesteśmy, gdzie możemy i gdzie NIE możemy się rozwijać
              </h2>
              <button
                type="button"
                disabled={scanBusy}
                onClick={() => void runExpansionScan()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanBusy ? 'animate-spin' : ''}`} />
                Skanuj teraz
              </button>
            </div>

            {(scanResult?.regions ?? []).map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{r.regionPl}</h3>
                    <div className="text-[11px] text-slate-500">{r.countriesPl}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                      r.presenceStatus === 'restricted'
                        ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                        : r.presenceStatus === 'active_target'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                    }`}
                  >
                    {r.presenceStatus === 'restricted'
                      ? 'OGRANICZENIA LICENCYJNE'
                      : r.presenceStatus === 'active_target'
                        ? 'AKTYWNY CEL'
                        : 'BIAŁA PLAMA'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{r.notePl}</p>
                <div className="text-[11px]">
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">Dozwolone: </span>
                  {r.allowedApps.join(', ')}
                </div>
                <div className="text-[11px]">
                  <span className="font-medium text-amber-700 dark:text-amber-400">Ograniczenia: </span>
                  {r.restrictedApps.join(' · ')}
                </div>
              </div>
            ))}
          </div>

          <section className="xl:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Bot className="w-4 h-4 text-blue-600" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  MTCDeveloper Agent AI (Live Search)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Sporządza oferty B2B, LOI, ogłoszenia i bada rynek deweloperski na świecie.
                </p>
              </div>
            </div>

            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5 bg-slate-50/70 dark:bg-slate-950/40">
              {[
                'Napisz list intencyjny (LOI) do operatora galerii w małym mieście (B2B, bez franczyzy).',
                'Przygotuj ogłoszenie oferty wykupu licencji dla inwestorów indywidualnych.',
                'Wyszukaj 5 małych/średnich miast w Polsce z parkami handlowymi pod nasz Hub + MK Express.',
              ].map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAskDeveloperAi(qp)}
                  className="px-2 py-1 text-[11px] text-left rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 transition-colors cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>

            <div className="p-4 min-h-[220px] max-h-[380px] overflow-y-auto text-xs whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">
              {aiBusy ? (
                <div className="flex items-center gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analizuję rynek i przygotowuję propozycję…
                </div>
              ) : aiAnswer ? (
                <div className="space-y-3">
                  <div>{aiAnswer.text}</div>
                  {aiAnswer.sources.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500">Źródła wyszukiwania:</div>
                      {aiAnswer.sources.slice(0, 5).map((s) => (
                        <a
                          key={s.uri}
                          href={s.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          {s.title}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-slate-500 text-center py-8">
                  Wybierz gotowe zadanie powyżej albo zadaj pytanie o deweloperów, licencje lub ekspansję.
                </p>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskDeveloperAi();
              }}
              className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
            >
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="np. Przygotuj ofertę B2B dla galerii na 60 m²…"
                className="flex-1 px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={aiBusy || !aiPrompt.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Wyślij
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
