import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookCheck,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  FolderGit2,
  FolderSync,
  Globe,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  inspectComplianceFolders,
  invokeLawSupervisorAnalysis,
  runComplianceAutoRemediation,
  syncAppRepoFolders,
  updateControlAgentConfig,
  type ComplianceDescriptorPayload,
} from '../lib/aiClient';
import { formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  AppRepoFolderRecord,
  ControlAgentState,
  GroundingSource,
  LawAlertSeverity,
  LawInstrumentType,
  LegalWatchAlert,
  Locale,
  RegisteredApp,
} from '../types/mtc';

interface LawSupervisorViewProps {
  locale: Locale;
  session: ActiveSession;
  apps: RegisteredApp[];
  controlAgent: ControlAgentState;
  alerts: LegalWatchAlert[];
  onUpdateControlAgent: (next: ControlAgentState) => void;
  onUpdateAlerts: (next: LegalWatchAlert[]) => void;
  onLogComplianceAudit: (action: string, reason: string, outcome: 'ALLOW' | 'DENY') => void;
  onNotifyToast: (msg: string) => void;
}

type SupervisorTab = 'folders' | 'alerts' | 'analyzer' | 'privacy_shield';

interface ProtectedAsset {
  id: string;
  type: 'email' | 'phone' | 'address' | 'facebook';
  label: string;
  value: string;
  entityName: string;
  protectionLevel: 'STRICT_ANONYMOUS' | 'NDG_OPERATIONAL';
}

const DEFAULT_PROTECTED_ASSETS: ProtectedAsset[] = [
  {
    id: 'pa-1',
    type: 'email',
    label: 'DilloCrocodillo — Kontakt główny',
    value: 'kontakt@dillocrocodillo.example',
    entityName: 'DilloCrocodillo (NDG)',
    protectionLevel: 'STRICT_ANONYMOUS',
  },
  {
    id: 'pa-2',
    type: 'phone',
    label: 'Numer operacyjny (chroniony)',
    value: '+48 500 000 000',
    entityName: 'DilloCrocodillo (NDG)',
    protectionLevel: 'STRICT_ANONYMOUS',
  },
  {
    id: 'pa-3',
    type: 'address',
    label: 'Adres korespondencyjny / doręczeń',
    value: 'Skrytka pocztowa (ujawniany wyłącznie na ważny nakaz ustawowy)',
    entityName: 'DilloCrocodillo (NDG)',
    protectionLevel: 'NDG_OPERATIONAL',
  },
  {
    id: 'pa-4',
    type: 'facebook',
    label: 'Konto Facebook / Fanpage społeczności',
    value: 'fb.com/dillocrocodillo.official',
    entityName: 'DilloCrocodillo (NDG)',
    protectionLevel: 'STRICT_ANONYMOUS',
  },
];

const SEVERITY_BADGE: Record<LawAlertSeverity, string> = {
  critical: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
  high: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
  medium: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800',
  info: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const INSTRUMENT_LABELS: Record<LawInstrumentType, string> = {
  ustawa: 'Ustawa',
  rozporzadzenie_ue: 'Rozporządzenie UE',
  uchwala: 'Uchwała',
  kodeks_globalny: 'Kodeks Globalny',
  konstytucja: 'Konstytucja',
  wytyczne_urzedu: 'Wytyczne Urzędu',
};

export function LawSupervisorView({
  locale,
  session,
  apps,
  controlAgent,
  alerts,
  onUpdateControlAgent,
  onUpdateAlerts,
  onLogComplianceAudit,
  onNotifyToast,
}: LawSupervisorViewProps) {
  const canWrite = hasModulePermission(session, 'law-supervisor', 'write');

  const [tab, setTab] = useState<SupervisorTab>('folders');
  const [folders, setFolders] = useState<AppRepoFolderRecord[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [syncBusy, setSyncBusy] = useState(false);
  const [autoGitCommit, setAutoGitCommit] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string>(apps[0]?.id ?? 'app-mtcwork-ai-studio');
  const [folderSearch, setFolderSearch] = useState('');
  const [regulaminDrafts, setRegulaminDrafts] = useState<Record<string, string>>({});
  const [regulaminVersionInput, setRegulaminVersionInput] = useState('2026.12.1');
  const [copiedRegulamin, setCopiedRegulamin] = useState(false);
  const [lastSyncBanner, setLastSyncBanner] = useState<string | null>(null);

  // Alerts tab state
  const [severityFilter, setSeverityFilter] = useState<'all' | LawAlertSeverity>('all');
  const [showAddAlert, setShowAddAlert] = useState(false);
  const [newAlertTitle, setNewAlertTitle] = useState('');
  const [newAlertBasis, setNewAlertBasis] = useState('');
  const [newAlertInstrument, setNewAlertInstrument] = useState<LawInstrumentType>('ustawa');
  const [newAlertSeverity, setNewAlertSeverity] = useState<LawAlertSeverity>('high');
  const [newAlertChange, setNewAlertChange] = useState('');

  // Constitutional & Code AI Analyzer state
  const [analyzerAppId, setAnalyzerAppId] = useState<string>(apps[0]?.id ?? 'app-mtcwork-ai-studio');
  const [focusQuestion, setFocusQuestion] = useState(
    'Przeanalizuj regulamin pod kątem zgodności z Konstytucją RP (art. 20, 22, 31, 47, 51, 74, 76), Kartą Praw Podstawowych UE, RODO, DSA, EU AI Act oraz właściwych kodeksów i ustaw branżowych.',
  );
  const [useSearchGrounding, setUseSearchGrounding] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisOutput, setAnalysisOutput] = useState<{
    text: string;
    model: string;
    grounded: boolean;
    sources: GroundingSource[];
    score: number;
    timestamp: string;
  } | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Privacy Shield Vault & Request Analyzer state
  const [protectedAssets, setProtectedAssets] = useState<ProtectedAsset[]>(() => {
    try {
      const saved = localStorage.getItem('mtc_privacy_shield_assets_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as ProtectedAsset[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PROTECTED_ASSETS;
  });
  const [revealAssets, setRevealAssets] = useState(false);
  const [newAssetType, setNewAssetType] = useState<ProtectedAsset['type']>('email');
  const [newAssetLabel, setNewAssetLabel] = useState('');
  const [newAssetValue, setNewAssetValue] = useState('');
  const [newAssetEntity, setNewAssetEntity] = useState('DilloCrocodillo (NDG)');

  const [reqAuthority, setReqAuthority] = useState('');
  const [reqLegalBasis, setReqLegalBasis] = useState('');
  const [reqHasCourtOrder, setReqHasCourtOrder] = useState(false);
  const [reqIsSpecific, setReqIsSpecific] = useState(false);
  const [reqTouchesSocialAnon, setReqTouchesSocialAnon] = useState(true);
  const [reqSummary, setReqSummary] = useState('');
  const [reqVerdict, setReqVerdict] = useState<{
    status: 'REJECT_UNFOUNDED' | 'HOLD_CLARIFICATION' | 'COMPLY_STRICT_SCOPE';
    title: string;
    checklist: { label: string; ok: boolean }[];
    letter: string;
  } | null>(null);

  const [ndgEntityName, setNdgEntityName] = useState('DilloCrocodillo');
  const [ndgRecipient, setNdgRecipient] = useState('');
  const [ndgSubject, setNdgSubject] = useState('Pismo informacyjne — polityka anonimowości i ochrona danych');
  const [ndgDraft, setNdgDraft] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('mtc_privacy_shield_assets_v1', JSON.stringify(protectedAssets));
    } catch {
      // ignore storage errors
    }
  }, [protectedAssets]);

  const maskAssetValue = (val: string) => {
    if (revealAssets) return val;
    if (val.length <= 6) return '••••••';
    return `${val.slice(0, 3)}••••••${val.slice(-3)}`;
  };

  const handleEvaluateAuthorityRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const hasBasis = reqLegalBasis.trim().length >= 8;
    const checks = [
      { label: 'Precyzyjna podstawa ustawowa (nie ogólna / naciągana)', ok: hasBasis },
      { label: 'Postanowienie sądu lub właściwego organu nadzorczego', ok: reqHasCourtOrder },
      { label: 'Zasada minimalizacji i konkretnego zakresu (brak masowej inwigilacji)', ok: reqIsSpecific },
      { label: 'Poszanowanie anonimowości funkcji Społeczność & RODO Art. 5', ok: !reqTouchesSocialAnon || reqHasCourtOrder },
    ];
    const passed = checks.filter((c) => c.ok).length;
    const status =
      passed === 4
        ? 'COMPLY_STRICT_SCOPE'
        : passed >= 2 && hasBasis
          ? 'HOLD_CLARIFICATION'
          : 'REJECT_UNFOUNDED';

    const today = new Date().toISOString().slice(0, 10);
    const authorityLabel = reqAuthority.trim() || 'Wnioskujący organ / podmiot';
    const letter =
      status === 'REJECT_UNFOUNDED'
        ? `ODPOWIEDŹ FORMALNA — ODMOWA UDOSTĘPNIENIA DANYCH\nData: ${today}\nNadawca: ${ndgEntityName} — jednoosobowa działalność oparta na funkcji nierejestrowanej (NDG, art. 5 Prawa przedsiębiorców)\nAdresat: ${authorityLabel}\n\nSzanowni Państwo,\n\nW odpowiedzi na wniosek dotyczący: "${reqSummary.trim() || 'udostępnienia danych operacyjnych / użytkowników'}" informuję, że wniosek nie spełnia ustawowych wymogów legalności, precyzyjności i proporcjonalności.\n\nPodstawy odmowy:\n1. Brak wskazania ważnej, obowiązującej i szczegółowej podstawy ustawowej lub postanowienia sądu (${reqLegalBasis.trim() || 'brak podstawy'}).\n2. Ochrona prywatności, tajemnicy komunikacji oraz anonimowości użytkowników funkcji Społeczność zgodnie z art. 47, 51, 54 i 77 Konstytucji RP, Kartą Praw Podstawowych UE, RODO/GDPR (art. 5 i 6) oraz powszechnymi standardami praw człowieka państw członkowskich ONZ.\n3. Zakaz nieproporcjonalnego lub masowego zbierania danych (e-mail, telefon, adres, konta społecznościowe w tym FB) wykraczającego poza granice ustawy.\n\nZastrzeżenie środków prawnych: W przypadku ponawiania żądań bez podstawy ustawowej podmiot zastrzega sobie prawo skorzystania ze środków ochrony prawnej przewidzianych prawem krajowym i międzynarodowym, w tym złożenia skargi do Prezesa UODO, właściwego sądu oraz uruchomienia właściwych procedur ochrony praw człowieka (w tym ETPCz w Strasburgu i odpowiednich mechanizmów ONZ w Genewie).\n\nZ poważaniem,\n${ndgEntityName} (Podmiot indywidualny — NDG)`
        : status === 'HOLD_CLARIFICATION'
          ? `WEZWANIE DO UZUPEŁNIENIA PODSTAWY PRAWNEJ (WSTRZYMANIE UDOSTĘPNIENIA)\nData: ${today}\nNadawca: ${ndgEntityName} — jednoosobowa działalność nierejestrowana (NDG)\nAdresat: ${authorityLabel}\n\nSzanowni Państwo,\n\nW celu dochowania zgodności z RODO (art. 5 i 6), Konstytucją RP (art. 47 i 51) oraz Kartą Praw Podstawowych UE zwracamy się o precyzyjne uzupełnienie wniosku (${reqLegalBasis.trim()}) o:\n1. Wskazanie konkretnego przepisu ustawy i zakresu przedmiotowego,\n2. Potwierdzenie właściwego nadzoru sądowego / upoważnienia organu,\n3. Zawężenie żądania wyłącznie do absolutnie niezbędnego minimum z zachowaniem anonimowości pozostałych użytkowników.\n\nDo czasu uzupełnienia braków formalnych dane pozostają zabezpieczone i nie są przekazywane.\n\nZ poważaniem,\n${ndgEntityName} (Podmiot indywidualny — NDG)`
          : `NOTATKA WEWNĘTRZNA — WNIOSEK SPEŁNIA KRYTERIA FORMALNE (MINIMALNY ZAKRES)\nData: ${today}\nPodmiot: ${ndgEntityName} (NDG)\nOrgan: ${authorityLabel}\nPodstawa: ${reqLegalBasis.trim()}\n\nWniosek przeszedł pozytywną weryfikację wstępną (wymagana ostateczna kontrola radcy prawnego przed przekazaniem jakiegokolwiek pliku). Należy przekazać wyłącznie wskazane w postanowieniu minimum, zachowując ścisłą separację i anonimowość pozostałych użytkowników.`;

    setReqVerdict({
      status,
      title:
        status === 'REJECT_UNFOUNDED'
          ? 'ODMOWA — wniosek nieuzasadniony lub niezgodny z ustawą'
          : status === 'HOLD_CLARIFICATION'
            ? 'WSTRZYMANIE — wymagane uzupełnienie podstawy prawnej / nakazu'
            : 'WERYFIKACJA OK — przekazać radcy prawnemu do zawężonego wykonania',
      checklist: checks,
      letter,
    });

    onLogComplianceAudit(
      `Privacy Shield evaluated request from ${authorityLabel} → ${status}`,
      `Basis: ${reqLegalBasis.trim() || 'missing'}, courtOrder=${reqHasCourtOrder}`,
      status === 'REJECT_UNFOUNDED' ? 'DENY' : 'ALLOW',
    );
  };

  const handleGenerateNdgDraft = () => {
    const today = new Date().toISOString().slice(0, 10);
    setNdgDraft(
      `${ndgEntityName} — jednoosobowa działalność oparta na funkcji nierejestrowanej (NDG, art. 5 Prawa przedsiębiorców)\nData: ${today}\nAdresat: ${ndgRecipient.trim() || '[Wpisz odbiorcę / instytucję]'}\nDotyczy: ${ndgSubject.trim() || 'Informacja prawna i polityka ochrony danych'}\n\nSzanowni Państwo,\n\nWystępuję wyłącznie w imieniu indywidualnego podmiotu ${ndgEntityName} (jednoosobowa działalność oparta na funkcji nierejestrowanej zgodnie z obowiązującym prawem — nie jako grupa kapitałowa).\n\nOświadczamy, że:\n1. Wszelkie funkcje społecznościowe działają w trybie pełnej anonimowości użytkowników (alias/pseudonim) z pełną separacją danych bilingowych od historii rozmów.\n2. Operacyjne kanały kontaktu (poczta e-mail, telefon, adres, konta społecznościowe w tym FB) są chronione przed bezprawną lub naciąganą inwigilacją — dane udostępniane są wyłącznie na podstawie ważnego, proporcjonalnego wniosku zgodnego z ustawą, Konstytucją RP, RODO i Kartą Praw Podstawowych UE.\n3. Dokumenty i regulaminy podlegają weryfikacji zgodności z ustawami, uchwałami i międzynarodowymi standardami praw człowieka.\n\nZ poważaniem,\n${ndgEntityName} (Podmiot indywidualny — NDG)`,
    );
    onLogComplianceAudit(
      `Drafted individual NDG entity letter as ${ndgEntityName}`,
      `Recipient: ${ndgRecipient.trim() || 'unspecified'}`,
      'ALLOW',
    );
  };

  const appDescriptors = useMemo<ComplianceDescriptorPayload[]>(
    () =>
      apps.map((a) => ({
        id: a.id,
        name: a.name,
        source: a.source,
        entityId: a.entityId,
        status: a.status,
        endpointUrl: a.endpointUrl,
        webhookUrl: a.webhookUrl,
        webnodeUrl: a.webnodeUrl,
        linkedModules: a.linkedModules,
        version: a.version,
        descriptionPl: a.descriptionPl,
        descriptionEn: a.descriptionEn,
      })),
    [apps],
  );

  const refreshFolders = useCallback(async () => {
    setLoadingFolders(true);
    try {
      const res = await inspectComplianceFolders(appDescriptors);
      setFolders(res.folders);
      onUpdateControlAgent(res.controlAgent);
    } catch (err) {
      setLastSyncBanner(
        err instanceof Error ? err.message : 'Nie udało się odczytać folderów repozytorium.',
      );
    } finally {
      setLoadingFolders(false);
    }
  }, [appDescriptors, onUpdateControlAgent]);

  useEffect(() => {
    void refreshFolders();
  }, [refreshFolders]);

  const handleSyncAll = async (customOverrides?: Record<string, string>) => {
    if (!canWrite) {
      onLogComplianceAudit(
        'Blocked app folder sync',
        'Active RBAC session lacks write permission on law-supervisor',
        'DENY',
      );
      return;
    }
    setSyncBusy(true);
    setLastSyncBanner(null);
    try {
      const res = await syncAppRepoFolders({
        apps: appDescriptors,
        customRegulaminOverrides: customOverrides ?? regulaminDrafts,
        regulaminVersion: regulaminVersionInput.trim() || '2026.12.1',
        activatedBy: session.holder,
        autoGitCommit,
      });
      setFolders(res.folders);
      onUpdateControlAgent(res.controlAgent);
      const summary = `Zsynchronizowano ${res.syncedCount} folderów (apps/) i wdrożono ${res.deployedRegulaminyCount} regulaminów. ${res.gitActionSummary}`;
      setLastSyncBanner(summary);
      onLogComplianceAudit(
        `Sync ${res.syncedCount} app repo folders & deploy REGULAMIN v${regulaminVersionInput}`,
        res.gitActionSummary,
        'ALLOW',
      );
      onNotifyToast(
        tx(
          locale,
          `Synced ${res.syncedCount} app folders & terms`,
          `Zaktualizowano ${res.syncedCount} folderów aplikacji i regulaminy`,
        ),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      setLastSyncBanner(msg);
    } finally {
      setSyncBusy(false);
    }
  };

  const handleToggleControlAgent = async (patch: {
    active?: boolean;
    autoUpdateFoldersInRepo?: boolean;
    autoDeployRegulamin?: boolean;
    autoScanIntervalMinutes?: number;
  }) => {
    if (!canWrite) return;
    setSyncBusy(true);
    try {
      const res = await updateControlAgentConfig({
        ...patch,
        activatedBy: session.holder,
        apps: appDescriptors,
      });
      onUpdateControlAgent(res.controlAgent);
      if (res.folders) {
        setFolders(res.folders);
      }
      onLogComplianceAudit(
        `Updated MTC_LAW_SUPERVISOR_AGENT (${res.controlAgent.active ? 'ACTIVE' : 'PAUSED'})`,
        `autoUpdateFolders=${res.controlAgent.autoUpdateFoldersInRepo}, autoDeploy=${res.controlAgent.autoDeployRegulamin}`,
        'ALLOW',
      );
      onNotifyToast(
        res.controlAgent.active
          ? tx(locale, 'Control Agent active & synced', 'Agent kontrolny aktywowany i zsynchronizowany')
          : tx(locale, 'Control Agent paused', 'Agent kontrolny wstrzymany'),
      );
    } catch (err) {
      setLastSyncBanner(err instanceof Error ? err.message : 'Control agent update error');
    } finally {
      setSyncBusy(false);
    }
  };

  const selectedFolder = useMemo(() => {
    return folders.find((f) => f.appId === selectedAppId) ?? folders[0] ?? null;
  }, [folders, selectedAppId]);

  const activeDraftText = selectedFolder
    ? (regulaminDrafts[selectedFolder.appId] ?? selectedFolder.regulaminMarkdown)
    : '';

  const filteredFolders = useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter(
      (f) =>
        f.appName.toLowerCase().includes(q) ||
        f.folderPath.toLowerCase().includes(q) ||
        f.entityId.toLowerCase().includes(q),
    );
  }, [folders, folderSearch]);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => severityFilter === 'all' || a.severity === severityFilter);
  }, [alerts, severityFilter]);

  const deployedCount = folders.filter((f) => f.files.includes('REGULAMIN.md')).length;
  const avgScore =
    folders.length > 0
      ? Math.round(folders.reduce((acc, f) => acc + f.complianceScore, 0) / folders.length)
      : 0;
  const openCriticalOrHighAlerts = alerts.filter(
    (a) => a.status === 'active_alert' && (a.severity === 'critical' || a.severity === 'high'),
  ).length;

  const handleAutoRemediateAll = async () => {
    if (!canWrite) return;
    setSyncBusy(true);
    setLastSyncBanner(null);
    try {
      const openAlerts = alerts.filter((a) => a.status === 'active_alert');
      const primaryClause = openAlerts
        .map((a) => `[${a.code}] ${a.requiredRegulaminChangePl}`)
        .join(' | ');
      const res = await runComplianceAutoRemediation({
        alertCode: 'MTC-AUTO-REMEDIATE',
        alertTitle: `Automatyczna naprawa ${openAlerts.length} alertów blokujących`,
        requiredClausePl:
          primaryClause ||
          'Zweryfikowano i wzmocniono zgodność z Konstytucją RP, RODO, DSA, EU AI Act Art. 50 oraz anonimowością.',
        autoGitCommit,
        apps: appDescriptors,
      });
      setFolders(res.folders);
      onUpdateControlAgent(res.controlAgent);
      const nowIso = new Date().toISOString();
      onUpdateAlerts(
        alerts.map((a) =>
          a.status === 'active_alert'
            ? { ...a, status: 'applied_to_repos' as const, appliedAt: nowIso }
            : a,
        ),
      );
      const summary = `AUTO-NAPRAWA UKOŃCZONA: naprawiono ${res.fixedCount} aplikacji i wdrożono poprawki w stronach hostowanych (apps/*/SITE_PAGE.html & REGULAMIN.md). ${res.gitActionSummary}`;
      setLastSyncBanner(summary);
      onLogComplianceAudit(
        `Auto-remediated ${res.fixedCount} apps & resolved ${openAlerts.length} alerts`,
        res.gitActionSummary,
        'ALLOW',
      );
      onNotifyToast(
        tx(
          locale,
          `Auto-remediated ${res.fixedCount} hosted apps`,
          `Naprawiono i wdrożono poprawki w ${res.fixedCount} aplikacjach`,
        ),
      );
    } catch (err) {
      setLastSyncBanner(err instanceof Error ? err.message : 'Błąd auto-naprawy.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleApplyAlertToRepos = async (alert: LegalWatchAlert) => {
    if (!canWrite) return;
    setSyncBusy(true);
    setLastSyncBanner(null);
    try {
      const res = await runComplianceAutoRemediation({
        appIds: alert.affectedAppIds,
        alertCode: alert.code,
        alertTitle: alert.titlePl,
        requiredClausePl: alert.requiredRegulaminChangePl,
        autoGitCommit,
        apps: appDescriptors,
      });
      setFolders(res.folders);
      onUpdateControlAgent(res.controlAgent);
      const nowIso = new Date().toISOString();
      const updated = alerts.map((a) =>
        a.id === alert.id ? { ...a, status: 'applied_to_repos' as const, appliedAt: nowIso } : a,
      );
      onUpdateAlerts(updated);
      setLastSyncBanner(
        `Naprawiono alert ${alert.code}: agenci wdrożyli rozwiązanie w ${res.fixedCount} stronach hostowanych (${res.results.map((r) => `${r.slug} ${r.scoreBefore}%→${r.scoreAfter}%`).slice(0, 4).join(', ')}).`,
      );
      onLogComplianceAudit(
        `Auto-fixed legal alert ${alert.code} across ${res.fixedCount} hosted apps`,
        alert.titlePl,
        'ALLOW',
      );
      onNotifyToast(
        tx(locale, `Fixed & deployed ${alert.code}`, `Naprawiono i wdrożono alert ${alert.code}`),
      );
    } catch (err) {
      setLastSyncBanner(err instanceof Error ? err.message : 'Błąd naprawy alertu.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleAddCustomAlert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlertTitle.trim() || !canWrite) return;
    const nowIso = new Date().toISOString();
    const created: LegalWatchAlert = {
      id: `law-alert-${Date.now().toString(36)}`,
      code: `MTC-LAW-${Math.floor(100 + Math.random() * 900)}`,
      instrumentType: newAlertInstrument,
      jurisdiction: 'Polska / UE / Global',
      titlePl: newAlertTitle.trim(),
      titleEn: newAlertTitle.trim(),
      legalBasis: newAlertBasis.trim() || 'Wpis operatora / monitor legislacyjny MTC',
      constitutionalAndCodeRef: 'Konstytucja RP · Karta UE · Globalne Kodeksy',
      summaryPl: newAlertChange.trim() || newAlertTitle.trim(),
      requiredRegulaminChangePl:
        newAlertChange.trim() || 'Wymaga weryfikacji i aktualizacji REGULAMIN.md w folderach apps/.',
      affectedAppIds: apps.map((a) => a.id),
      severity: newAlertSeverity,
      status: 'active_alert',
      effectiveDate: nowIso.slice(0, 10),
      detectedAt: nowIso,
    };
    onUpdateAlerts([created, ...alerts]);
    setNewAlertTitle('');
    setNewAlertBasis('');
    setNewAlertChange('');
    setShowAddAlert(false);
    onNotifyToast(tx(locale, 'Added legislative alert', 'Dodano nowy alert prawny'));
  };

  const handleRunAiAnalysis = async () => {
    const target = folders.find((f) => f.appId === analyzerAppId) ?? folders[0];
    if (!target) return;
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const md = regulaminDrafts[target.appId] ?? target.regulaminMarkdown;
      const res = await invokeLawSupervisorAnalysis({
        appId: target.appId,
        appName: target.appName,
        entityId: target.entityId,
        regulaminMarkdown: md,
        focusQuestion: focusQuestion.trim(),
        locale,
        useSearchGrounding,
      });
      setAnalysisOutput({
        text: res.analysisText,
        model: res.model,
        grounded: res.grounded,
        sources: res.sources,
        score: res.deterministic.score,
        timestamp: res.timestamp,
      });
      onLogComplianceAudit(
        `Constitutional & global code AI audit for ${target.appName}`,
        `Deterministic score ${res.deterministic.score}/100, model ${res.model}`,
        'ALLOW',
      );
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Błąd analizy AI.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Control Agent Activation & Auto-Sync Command Banner */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                controlAgent.active
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  {tx(
                    locale,
                    'Control Agent: Laws, Constitutions & App Repo Folders',
                    'Agent Kontrolny: Ustawy, Konstytucje, Regulaminy & Foldery Aplikacji',
                  )}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border ${
                    controlAgent.active
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      controlAgent.active ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                  />
                  {controlAgent.active
                    ? tx(locale, 'CONTROL AGENT ACTIVE', 'AGENT KONTROLNY AKTYWNY')
                    : tx(locale, 'PAUSED', 'WSTRZYMANY')}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-3xl leading-relaxed">
                {tx(
                  locale,
                  'Continuously monitors statutes, EU acts, resolutions, global codes (GDPR, DSA, AI Act, MiCA, MDR, CITES, KRAZ) and constitutional guarantees; audits terms and auto-updates repository folders under apps/.',
                  'Nadzoruje ustawy, rozporządzenia UE, uchwały i alerty zmian przepisów; analizuje nasz regulamin zgodnie z globalnymi kodeksami (RODO, DSA, EU AI Act, MiCA, KRAZ, CITES, MDR) oraz Konstytucją RP i Kartą UE, a także automatycznie aktualizuje foldery wszystkich aplikacji w repozytorium (apps/).',
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canWrite || syncBusy}
              onClick={() =>
                void handleToggleControlAgent({ active: !controlAgent.active })
              }
              className={`px-3 py-2 text-xs font-semibold rounded-md border transition-colors ${
                controlAgent.active
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-slate-300 bg-slate-900 text-white hover:bg-slate-800 dark:border-slate-700'
              }`}
            >
              {controlAgent.active
                ? tx(locale, 'Agent Active (Click to Pause)', 'Agent Aktywny (Wstrzymaj)')
                : tx(locale, 'Activate Control Agent', 'Aktywuj Agenta Kontrolnego')}
            </button>
            <button
              type="button"
              disabled={!canWrite || syncBusy}
              onClick={() => void handleAutoRemediateAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {syncBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wrench className="w-3.5 h-3.5" />
              )}
              {tx(
                locale,
                'Fix All Blocking Alerts (Auto-Agent)',
                'Napraw wszystkie alerty blokujące (Auto-Agent)',
              )}
            </button>
            <button
              type="button"
              disabled={!canWrite || syncBusy}
              onClick={() => void handleSyncAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {syncBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FolderSync className="w-3.5 h-3.5" />
              )}
              {tx(
                locale,
                'Sync Folders & Deploy All REGULAMIN.md',
                'Aktualizuj foldery apps/ i wdróż regulaminy',
              )}
            </button>
          </div>
        </div>

        {/* Auto-sync policy strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 cursor-pointer">
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Auto-update repo folders (apps/)', 'Auto-aktualizacja folderów w repozytoriach')}
              </div>
              <div className="text-[11px] text-slate-500">
                manifest.json, README.md, COMPLIANCE_AUDIT.json
              </div>
            </div>
            <input
              type="checkbox"
              checked={controlAgent.autoUpdateFoldersInRepo}
              disabled={!canWrite || syncBusy}
              onChange={(e) =>
                void handleToggleControlAgent({ autoUpdateFoldersInRepo: e.target.checked })
              }
              className="w-4 h-4 accent-emerald-700"
            />
          </label>

          <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 cursor-pointer">
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Auto-deploy REGULAMIN.md to every app', 'Auto-wdrożenie regulaminów do każdej aplikacji')}
              </div>
              <div className="text-[11px] text-slate-500">
                {tx(locale, 'Tailored entity + statutory clauses', 'Indywidualne klauzule spółek i sektorów')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={controlAgent.autoDeployRegulamin}
              disabled={!canWrite || syncBusy}
              onChange={(e) =>
                void handleToggleControlAgent({ autoDeployRegulamin: e.target.checked })
              }
              className="w-4 h-4 accent-emerald-700"
            />
          </label>

          <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoGitCommit}
                onChange={(e) => setAutoGitCommit(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Auto-commit apps/ to Git', 'Auto-commit apps/ w Git')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {tx(locale, 'When Git repo is initialized', 'Gdy repozytorium Git jest aktywne')}
                </div>
              </div>
            </label>
            <select
              value={controlAgent.autoScanIntervalMinutes}
              disabled={!canWrite || syncBusy}
              onChange={(e) =>
                void handleToggleControlAgent({
                  autoScanIntervalMinutes: Number(e.target.value),
                })
              }
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
            >
              <option value={15}>Co 15 min</option>
              <option value={30}>Co 30 min</option>
              <option value={60}>Co 60 min</option>
              <option value={360}>Co 6 h</option>
            </select>
          </div>
        </div>

        {(lastSyncBanner || controlAgent.lastSyncSummary) && (
          <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">{lastSyncBanner || controlAgent.lastSyncSummary}</span>
            </div>
            {controlAgent.lastRepoSyncAt && (
              <span className="text-[11px] font-mono text-slate-500 shrink-0 tabular-nums">
                {formatShortTime(controlAgent.lastRepoSyncAt)}
              </span>
            )}
          </div>
        )}
      </section>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500">
            {tx(locale, 'App Repo Folders (apps/)', 'Foldery aplikacji w repo')}
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {folders.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {tx(locale, 'All ecosystem apps mapped', 'Każda aplikacja z osobnym folderem')}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500">
            {tx(locale, 'Deployed Terms (REGULAMIN.md)', 'Wdrożone regulaminy')}
          </div>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {deployedCount} / {folders.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {tx(locale, 'Version', 'Wersja')} v{regulaminVersionInput}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500">
            {tx(locale, 'Constitutions & Codes Score', 'Zgodność Konstytucja & Kodeksy')}
          </div>
          <div className="text-2xl font-bold text-blue-700 dark:text-blue-400 mt-1 tabular-nums">
            {avgScore}%
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Konstytucja RP · Karta UE · RODO · DSA · AI Act
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500">
            {tx(locale, 'Priority Law & Resolution Alerts', 'Alerty ustaw i uchwał (Pilne)')}
          </div>
          <div className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
            {openCriticalOrHighAlerts} / {alerts.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {tx(locale, 'Tracked acts & EU rules', 'Akty prawne pod nadzorem')}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTab('folders')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
              tab === 'folders'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            {tx(locale, 'App Folders & REGULAMIN.md', 'Foldery Aplikacji & Regulaminy')} ({folders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('alerts')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
              tab === 'alerts'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            {tx(locale, 'Statutes, Resolutions & Alerts', 'Ustawy, Uchwały & Alerty Zmian')} ({alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('analyzer')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
              tab === 'analyzer'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {tx(locale, 'AI Constitutional & Code Audit', 'Analiza AI vs Konstytucje & Kodeksy')}
          </button>
          <button
            type="button"
            onClick={() => setTab('privacy_shield')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
              tab === 'privacy_shield'
                ? 'bg-emerald-700 text-white'
                : 'text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            {tx(locale, 'Privacy Shield & NDG Legal Agent', 'Tarcza Prywatności, FB & Agent NDG')}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void refreshFolders()}
          disabled={loadingFolders}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingFolders ? 'animate-spin' : ''}`} />
          {tx(locale, 'Refresh repo scan', 'Odśwież skan repo')}
        </button>
      </div>

      {/* TAB 1: APP REPO FOLDERS & REGULAMIN DEPLOYMENT */}
      {tab === 'folders' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* App Folder List */}
          <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={folderSearch}
                onChange={(e) => setFolderSearch(e.target.value)}
                placeholder={tx(locale, 'Filter app folder or entity...', 'Szukaj folderu apps/ lub podmiotu...')}
                className="w-full text-xs bg-transparent outline-none text-slate-900 dark:text-white"
              />
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[640px] overflow-y-auto">
              {filteredFolders.map((folder) => {
                const isSelected = selectedFolder?.appId === folder.appId;
                const hasFilesOnDisk = folder.files.includes('REGULAMIN.md');
                return (
                  <button
                    key={folder.appId}
                    type="button"
                    onClick={() => setSelectedAppId(folder.appId)}
                    className={`w-full text-left p-3.5 transition-colors flex items-start justify-between gap-3 ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 border-l-2 border-l-blue-700'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                        {folder.appName}
                      </div>
                      <div className="font-mono text-[11px] text-blue-700 dark:text-blue-400 truncate">
                        {folder.folderPath}/
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span>{folder.entityId}</span>
                        <span>·</span>
                        <span>
                          {hasFilesOnDisk
                            ? `${folder.files.length} plików (${folder.regulaminVersion})`
                            : 'Oczekuje na synchronizację'}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right space-y-1">
                      <div
                        className={`text-xs font-bold tabular-nums ${
                          folder.complianceScore >= 90
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {folder.complianceScore}%
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {folder.gitTrackedState}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Folder Inspector & REGULAMIN.md Editor */}
          <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            {selectedFolder ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        {selectedFolder.appName}
                      </h2>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {selectedFolder.folderPath}/
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                      <span>
                        {tx(locale, 'Files:', 'Pliki w repo:')}{' '}
                        {selectedFolder.files.length > 0
                          ? selectedFolder.files.join(', ')
                          : tx(locale, 'Will be written on sync', 'Zostaną utworzone przy synchronizacji')}
                      </span>
                      <span>·</span>
                      <span className="font-mono">
                        SHA-256: {selectedFolder.checksumSha256.slice(0, 12)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={regulaminVersionInput}
                      onChange={(e) => setRegulaminVersionInput(e.target.value)}
                      aria-label="Wersja regulaminu"
                      className="w-24 px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={!canWrite || syncBusy}
                      onClick={() =>
                        void handleSyncAll({
                          [selectedFolder.appId]: activeDraftText,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <BookCheck className="w-3.5 h-3.5" />
                      {tx(locale, 'Deploy REGULAMIN.md', 'Wdróż do folderu')}
                    </button>
                  </div>
                </div>

                {/* Constitutional & Global Codes Verification Grid */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    {tx(
                      locale,
                      'Constitutional, Treaties & Global Codes Audit',
                      'Weryfikacja z Konstytucją RP, Kartą UE, Globalnymi Kodeksami i Ustawami',
                    )}{' '}
                    ({selectedFolder.complianceScore}%)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {selectedFolder.constitutionalChecks.map((chk) => (
                      <div
                        key={chk.id}
                        className={`p-2.5 rounded-lg border text-xs ${
                          chk.passed
                            ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                            : 'border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {chk.labelPl}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                              chk.passed
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200'
                            }`}
                          >
                            {chk.passed ? 'ZGODNE' : 'BRAK'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 mt-1">
                          {chk.articleRef}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live REGULAMIN.md Markdown Editor */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-700" />
                      {selectedFolder.folderPath}/REGULAMIN.md
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAnalyzerAppId(selectedFolder.appId);
                          setTab('analyzer');
                        }}
                        className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        {tx(locale, 'Analyze with AI →', 'Analizuj z AI →')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(activeDraftText);
                          setCopiedRegulamin(true);
                          window.setTimeout(() => setCopiedRegulamin(false), 1500);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {copiedRegulamin ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {tx(locale, 'Copy', 'Kopiuj')}
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={13}
                    value={activeDraftText}
                    onChange={(e) =>
                      setRegulaminDrafts((prev) => ({
                        ...prev,
                        [selectedFolder.appId]: e.target.value,
                      }))
                    }
                    className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] leading-relaxed text-slate-900 dark:text-slate-100"
                  />
                </div>
              </>
            ) : (
              <div className="p-8 text-center text-xs text-slate-500">
                {loadingFolders
                  ? tx(locale, 'Scanning repository folders...', 'Skanowanie folderów repozytorium...')
                  : tx(locale, 'Select an app from the left.', 'Wybierz aplikację z listy po lewej.')}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STATUTES, RESOLUTIONS & LEGISLATIVE ALERTS */}
      {tab === 'alerts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'critical', 'high', 'medium'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                    severityFilter === sev
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {sev === 'all'
                    ? tx(locale, 'All Alerts', 'Wszystkie alerty')
                    : sev.toUpperCase()}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!canWrite}
              onClick={() => setShowAddAlert((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Register Statute / Resolution Alert', 'Dodaj alert ustawy / uchwały')}
            </button>
          </div>

          {showAddAlert && (
            <form
              onSubmit={handleAddCustomAlert}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs"
            >
              <input
                type="text"
                required
                value={newAlertTitle}
                onChange={(e) => setNewAlertTitle(e.target.value)}
                placeholder="Tytuł ustawy / uchwały / zmiany przepisów..."
                className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                value={newAlertBasis}
                onChange={(e) => setNewAlertBasis(e.target.value)}
                placeholder="Podstawa prawna (np. Dz.U. 2026 poz..., Uchwała RM, Dyrektywa UE)..."
                className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <select
                value={newAlertInstrument}
                onChange={(e) => setNewAlertInstrument(e.target.value as LawInstrumentType)}
                className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {Object.entries(INSTRUMENT_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                value={newAlertSeverity}
                onChange={(e) => setNewAlertSeverity(e.target.value as LawAlertSeverity)}
                className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="critical">CRITICAL (Pilne wdrożenie)</option>
                <option value="high">HIGH (Ważna zmiana)</option>
                <option value="medium">MEDIUM (Przegląd okresowy)</option>
              </select>
              <textarea
                rows={2}
                value={newAlertChange}
                onChange={(e) => setNewAlertChange(e.target.value)}
                placeholder="Wymagana zmiana w regulaminie lub folderach aplikacji..."
                className="md:col-span-2 px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <div className="md:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddAlert(false)}
                  className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700"
                >
                  {tx(locale, 'Cancel', 'Anuluj')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded bg-emerald-700 text-white font-semibold"
                >
                  {tx(locale, 'Save Alert', 'Zapisz alert')}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredAlerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded border uppercase ${SEVERITY_BADGE[alert.severity]}`}
                      >
                        {alert.severity}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {INSTRUMENT_LABELS[alert.instrumentType]} · {alert.jurisdiction}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">
                      {alert.code}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {locale === 'pl' ? alert.titlePl : alert.titleEn}
                  </h3>
                  <div className="text-[11px] font-mono text-blue-700 dark:text-blue-400">
                    {alert.legalBasis}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {alert.summaryPl}
                  </p>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {tx(locale, 'Terms update:', 'Wpływ na REGULAMIN.md:')}{' '}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {alert.requiredRegulaminChangePl}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500">
                    {tx(locale, 'Affected apps:', 'Dotyczy aplikacji:')}{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {alert.affectedAppIds.length}
                    </strong>{' '}
                    · {tx(locale, 'Effective:', 'Od:')} {alert.effectiveDate}
                  </span>

                  {alert.status === 'applied_to_repos' ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {tx(locale, 'Applied to apps/', 'Wdrożono w folderach apps/')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canWrite || syncBusy}
                      onClick={() => void handleApplyAlertToRepos(alert)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
                    >
                      <Wrench className="w-3 h-3" />
                      {tx(locale, 'Fix & Deploy to Hosted Sites', 'Napraw (Znajdź rozwiązanie i wdróż)')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: AI CONSTITUTIONAL & GLOBAL CODES ANALYZER */}
      {tab === 'analyzer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {tx(
                  locale,
                  'Constitutional & Global Code Audit Setup',
                  'Konfiguracja Audytu: Konstytucje, Kodeksy i Ustawy',
                )}
              </h2>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {tx(locale, 'Target Application', 'Wybierz aplikację do analizy regulaminu')}
              </span>
              <select
                value={analyzerAppId}
                onChange={(e) => setAnalyzerAppId(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {folders.map((f) => (
                  <option key={f.appId} value={f.appId}>
                    {f.appName} ({f.folderPath}/ · {f.complianceScore}%)
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {tx(locale, 'Quick Legal Audit Templates', 'Gotowe zakresy analizy prawnej')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    label: 'Konstytucja RP & Karta UE',
                    q: 'Zweryfikuj regulamin wybranej aplikacji pod kątem Konstytucji RP (art. 20, 22, 31, 47, 51, 74, 76), Karty Praw Podstawowych UE i TFUE. Wskaż ewentualne luki lub klauzule niedozwolone.',
                  },
                  {
                    label: 'Globalne Kodeksy (RODO, DSA, AI Act)',
                    q: 'Sprawdź pełną zgodność regulaminu z globalnymi kodeksami cyfrowymi: RODO/GDPR, Digital Services Act (DSA), EU AI Act art. 50, Dyrektywą Omnibus oraz MiCA.',
                  },
                  {
                    label: 'Ustawy i Uchwały Branżowe',
                    q: 'Przeszukaj aktualne ustawy krajowe, rozporządzenia UE i uchwały regulujące profil tej aplikacji (KRAZ/Kodeks Pracy, CITES, EU MDR, EFSA/GIS, BDO) i wskaż wymagane aktualizacje.',
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setFocusQuestion(preset.q)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {tx(locale, 'Legal Question / Focus', 'Zakres analizy dla Agenta Kontrolnego')}
              </span>
              <textarea
                rows={4}
                value={focusQuestion}
                onChange={(e) => setFocusQuestion(e.target.value)}
                className="w-full p-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={useSearchGrounding}
                onChange={(e) => setUseSearchGrounding(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
              <span>
                {tx(
                  locale,
                  'Verify current statutes & directives via Google Search',
                  'Sprawdź aktualne ustawy, uchwały i dyrektywy w sieci (Google Search)',
                )}
              </span>
            </label>

            <button
              type="button"
              disabled={analyzing || folders.length === 0}
              onClick={() => void handleRunAiAnalysis()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {analyzing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {tx(
                locale,
                'Run Constitutional & Global Code Analysis',
                'Uruchom analizę zgodności z Konstytucją i Kodeksami',
              )}
            </button>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {tx(locale, 'Supervisor Legal Analysis Report', 'Raport Agenta Kontrolnego Prawa AI')}
              </div>
              {analysisOutput && (
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  Score {analysisOutput.score}/100 · {analysisOutput.model}
                </span>
              )}
            </div>

            {analysisError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{analysisError}</span>
              </div>
            )}

            {analysisOutput ? (
              <div className="space-y-3">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-[460px] overflow-y-auto">
                  {analysisOutput.text}
                </div>

                {analysisOutput.sources.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" />
                      {tx(locale, 'Verified Legal Sources', 'Zweryfikowane źródła prawne')}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {analysisOutput.sources.map((src, idx) => (
                        <a
                          key={`${src.uri}-${idx}`}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-blue-700 dark:text-blue-400 hover:underline truncate max-w-xs"
                        >
                          {src.title}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-10 text-center text-xs text-slate-500 space-y-2">
                <Scale className="w-8 h-8 mx-auto text-slate-400" />
                <p>
                  {tx(
                    locale,
                    'Select an application and run the AI audit to evaluate its REGULAMIN.md against Constitutions, EU Treaties, Global Codes (GDPR, DSA, AI Act, MiCA), and local statutes.',
                    'Wybierz aplikację i uruchom analizę AI, aby zweryfikować jej REGULAMIN.md pod kątem Konstytucji RP, Karty UE, globalnych kodeksów oraz aktualnych ustaw i uchwał.',
                  )}
                </p>
              </div>
            )}
          </section>
        </div>
      )}
      {/* TAB 4: PRIVACY SHIELD VAULT, SURVEILLANCE REQUEST GATE & INDIVIDUAL NDG DRAFTER */}
      {tab === 'privacy_shield' && (
        <div className="space-y-5">
          {/* Legal Accuracy Notice on NDG & Remedies */}
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs text-amber-950 dark:text-amber-100 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {tx(
                locale,
                'Polish Statutory Notice — Individual NDG Activity (Art. 5 Entrepreneurs Law)',
                'Informacja prawna: limity NDG (art. 5 Prawa przedsiębiorców) & ochrona prawna',
              )}
            </div>
            <p className="leading-relaxed">
              Wszystkie pisma w tym module generowane są w imieniu <strong>pojedynczego podmiotu</strong> (np. <em>DilloCrocodillo — jednoosobowa działalność nierejestrowana</em>), a nie jako grupa kapitałowa. Uwaga: zgodnie z <strong>art. 5 ustawy Prawo przedsiębiorców</strong> ustawowy miesięczny limit przychodu działalności nierejestrowanej dotyczy <strong>łącznie całej działalności jednej osoby fizycznej</strong> (nie mnoży się oddzielnie na 3 nazwy marek). Przed uruchomieniem realnej sprzedaży potwierdź aktualny próg oraz ewentualne roszczenia odszkodowawcze (UODO / sąd / ETPCz / procedury ONZ) u licencjonowanego radcy prawnego lub doradcy podatkowego.
            </p>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Protected Contact & Facebook Account Vault */}
            <section className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-700" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {tx(locale, 'Protected Contacts & FB Vault', 'Chronione e-maile, telefony, adresy i konta FB')}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setRevealAssets((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {revealAssets ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {revealAssets ? 'Ukryj' : 'Pokaż'}
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Rejestr zasobów chronionych polityką pełnej anonimowości społeczności oraz bramką weryfikacji wniosków (udostępniane wyłącznie na ważną, proporcjonalną podstawę ustawową).
              </p>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {protectedAssets.map((asset) => (
                  <div key={asset.id} className="p-3 flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {asset.type}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white truncate">{asset.label}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 mt-1 break-all">
                        {maskAssetValue(asset.value)}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{asset.entityName} · {asset.protectionLevel}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProtectedAssets((prev) => prev.filter((item) => item.id !== asset.id));
                        onLogComplianceAudit(`Removed protected asset ${asset.label}`, asset.type, 'ALLOW');
                      }}
                      className="p-1 text-slate-400 hover:text-red-600"
                      aria-label="Remove asset"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newAssetLabel.trim() || !newAssetValue.trim()) return;
                  const created: ProtectedAsset = {
                    id: `pa-${Date.now().toString(36)}`,
                    type: newAssetType,
                    label: newAssetLabel.trim(),
                    value: newAssetValue.trim(),
                    entityName: newAssetEntity.trim() || 'DilloCrocodillo (NDG)',
                    protectionLevel: 'STRICT_ANONYMOUS',
                  };
                  setProtectedAssets((prev) => [created, ...prev]);
                  setNewAssetLabel('');
                  setNewAssetValue('');
                  onLogComplianceAudit(`Added protected asset (${created.type}) to Privacy Shield`, created.entityName, 'ALLOW');
                  onNotifyToast(tx(locale, 'Protected asset added to Privacy Shield', 'Dodano zasób do Tarczy Prywatności'));
                }}
                className="grid grid-cols-1 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newAssetType}
                    onChange={(e) => setNewAssetType(e.target.value as ProtectedAsset['type'])}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="email">E-mail</option>
                    <option value="phone">Telefon</option>
                    <option value="address">Adres</option>
                    <option value="facebook">Konto Facebook (FB)</option>
                  </select>
                  <input
                    value={newAssetEntity}
                    onChange={(e) => setNewAssetEntity(e.target.value)}
                    placeholder="Podmiot NDG"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <input
                  value={newAssetLabel}
                  onChange={(e) => setNewAssetLabel(e.target.value)}
                  placeholder="Etykieta (np. FB Fanpage Społeczność)"
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <input
                  value={newAssetValue}
                  onChange={(e) => setNewAssetValue(e.target.value)}
                  placeholder="Adres e-mail, numer, adres lub URL konta FB"
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {tx(locale, 'Shield Asset', 'Wpisz do systemu ochronnego')}
                </button>
              </form>
            </section>

            {/* Surveillance / Authority Request Gatekeeper Analyzer */}
            <section className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {tx(locale, 'Law-Enforcement & Surveillance Request Analyzer', 'Agent Weryfikacji Wniosków Organów (Inwigilacja / Dane)')}
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Weryfikuje wnioski organów pod kątem legalności, proporcjonalności, RODO/GDPR, Konstytucji RP (art. 47, 51, 54, 77), Karty Praw Podstawowych UE, wolności słowa i anonimowości oraz standardów konstytucyjnych 192 państw członkowskich ONZ.
              </p>

              <form onSubmit={handleEvaluateAuthorityRequest} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    value={reqAuthority}
                    onChange={(e) => setReqAuthority(e.target.value)}
                    placeholder="Nazwa organu / podmiotu żądającego danych"
                    className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    value={reqLegalBasis}
                    onChange={(e) => setReqLegalBasis(e.target.value)}
                    placeholder="Przywołana podstawa prawna (art. / ustawa)"
                    className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <textarea
                  rows={2}
                  value={reqSummary}
                  onChange={(e) => setReqSummary(e.target.value)}
                  placeholder="Zakres żądania (np. prośba o e-mail, IP, konto FB, dane użytkowników Społeczności)..."
                  className="w-full px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                    <input type="checkbox" checked={reqHasCourtOrder} onChange={(e) => setReqHasCourtOrder(e.target.checked)} className="accent-emerald-700" />
                    <span>Ważne postanowienie sądu</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                    <input type="checkbox" checked={reqIsSpecific} onChange={(e) => setReqIsSpecific(e.target.checked)} className="accent-emerald-700" />
                    <span>Zawężony, konkretny zakres</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                    <input type="checkbox" checked={reqTouchesSocialAnon} onChange={(e) => setReqTouchesSocialAnon(e.target.checked)} className="accent-amber-600" />
                    <span>Dotyczy anonimowej Społeczności</span>
                  </label>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-blue-700 text-white font-semibold hover:bg-blue-800"
                >
                  <Scale className="w-3.5 h-3.5" />
                  {tx(locale, 'Analyze Request & Generate Response', 'Przeanalizuj wniosek i wygeneruj stanowisko')}
                </button>
              </form>

              {reqVerdict && (
                <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div
                    className={`p-3 rounded-lg border text-xs font-semibold ${
                      reqVerdict.status === 'REJECT_UNFOUNDED'
                        ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
                        : reqVerdict.status === 'HOLD_CLARIFICATION'
                          ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                    }`}
                  >
                    {reqVerdict.title}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    {reqVerdict.checklist.map((c) => (
                      <div key={c.label} className={c.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                        {c.ok ? '✓ ' : '✗ '} {c.label}
                      </div>
                    ))}
                  </div>
                  <textarea
                    rows={9}
                    readOnly
                    value={reqVerdict.letter}
                    className="w-full p-3 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                  />
                </div>
              )}
            </section>
          </div>

          {/* Individual Entity NDG Document Drafter */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-700" />
                {tx(locale, 'Individual Entity Letter Drafter (NDG — Not as Group)', 'Generator pism jako indywidualny podmiot (NDG — nie jako grupa)')}
              </h2>
              <button
                type="button"
                onClick={handleGenerateNdgDraft}
                className="px-3.5 py-1.5 rounded bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold hover:opacity-90"
              >
                {tx(locale, 'Generate NDG Entity Draft', 'Wygeneruj pismo podmiotu')}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <select
                value={ndgEntityName}
                onChange={(e) => setNdgEntityName(e.target.value)}
                className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="DilloCrocodillo">DilloCrocodillo (NDG)</option>
                <option value="Mikro Kropelka">Mikro Kropelka (NDG)</option>
                <option value="Rec Global Eco">Rec Global Eco (NDG)</option>
                <option value="Ghost Drive">Ghost Drive (NDG)</option>
                <option value="Micro Med Therapeutics">Micro Med Therapeutics (NDG)</option>
              </select>
              <input
                value={ndgRecipient}
                onChange={(e) => setNdgRecipient(e.target.value)}
                placeholder="Adresat (ZOO, partner, urząd, portal)"
                className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                value={ndgSubject}
                onChange={(e) => setNdgSubject(e.target.value)}
                placeholder="Temat pisma"
                className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            {ndgDraft && (
              <textarea
                rows={8}
                value={ndgDraft}
                onChange={(e) => setNdgDraft(e.target.value)}
                className="w-full p-3 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
              />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
