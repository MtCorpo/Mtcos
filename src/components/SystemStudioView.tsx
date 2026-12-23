import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Eye,
  FileText,
  Globe,
  Image as ImageIcon,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { DEFAULT_CONTROL_SCRIPT } from '../data/studioControlData';
import { formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  ControlScriptRun,
  CryptoWalletConfig,
  EntityDefinition,
  EntityScope,
  FeatureToggleItem,
  Locale,
  MediaAsset,
  RegisteredApp,
  SiteContentRecord,
  WebnodeBridge,
} from '../types/mtc';

export type StudioSubTab = 'media' | 'flags' | 'webnode' | 'crypto' | 'legal' | 'script';

export interface ParsedControlScript {
  schema: string;
  note?: string;
  enforceTelemarketingApproval?: boolean;
  featureFlags?: { appId: string; featureKey: string; enabled: boolean }[];
  brandUpdates?: {
    entityId: EntityScope;
    brandName?: string;
    taglinePl?: string;
    taglineEn?: string;
    brandDescriptionPl?: string;
    brandDescriptionEn?: string;
    privacyPolicyPl?: string;
    termsOfServicePl?: string;
  }[];
  mediaUpdates?: { id: string; slot?: MediaAsset['slot']; appId?: string; title?: string }[];
  syncWebnodeBridges?: string[];
  updateAppsToLatest?: boolean;
}

interface SystemStudioViewProps {
  locale: Locale;
  activeSubTab: StudioSubTab;
  onChangeSubTab: (tab: StudioSubTab) => void;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  mediaAssets: MediaAsset[];
  featureToggles: FeatureToggleItem[];
  webnodeBridges: WebnodeBridge[];
  cryptoWallets: CryptoWalletConfig[];
  siteContents: SiteContentRecord[];
  scriptRuns: ControlScriptRun[];
  onAddMedia: (asset: Omit<MediaAsset, 'id' | 'uploadedAt'>) => void;
  onUpdateMedia: (id: string, patch: Partial<MediaAsset>) => void;
  onDeleteMedia: (id: string) => void;
  onToggleFeature: (id: string) => void;
  onAddFeatureFlag: (item: Omit<FeatureToggleItem, 'id'>) => void;
  onBulkToggleAppFeatures: (appId: string, enabled: boolean) => void;
  onSyncWebnodeBridge: (id: string) => void;
  onSyncAllWebnodeBridges: () => void;
  onUpdateWebnodeBridge: (id: string, patch: Partial<WebnodeBridge>) => void;
  onAddWebnodeBridge: (bridge: Omit<WebnodeBridge, 'id' | 'lastSyncedAt' | 'lastSyncedChecksum'>) => void;
  onAddCryptoWallet: (wallet: Omit<CryptoWalletConfig, 'id' | 'updatedAt'>) => void;
  onToggleCryptoWallet: (id: string) => void;
  onVerifyCryptoWallet: (id: string) => void;
  onDeleteCryptoWallet: (id: string) => void;
  onSaveSiteContent: (id: string, patch: Partial<SiteContentRecord>) => void;
  onApplyControlScript: (
    parsed: ParsedControlScript,
    rawScript: string,
  ) => { applied: number; summary: string };
}

function resizeImageFileToDataUrl(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(mime, 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function validateControlScript(raw: string): {
  ok: boolean;
  parsed?: ParsedControlScript;
  errors: string[];
  previewLines: string[];
} {
  const errors: string[] = [];
  const previewLines: string[] = [];
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      errors: [`JSON: ${err instanceof Error ? err.message : 'Invalid syntax'}`],
      previewLines: [],
    };
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['Root must be a JSON object.'], previewLines: [] };
  }
  const data = obj as ParsedControlScript;
  if (typeof data.schema !== 'string' || !data.schema.startsWith('mtc-os.control')) {
    errors.push('Pole "schema" musi mieć wartość "mtc-os.control.v1".');
  }
  if (data.featureFlags !== undefined) {
    if (!Array.isArray(data.featureFlags)) {
      errors.push('"featureFlags" musi być tablicą.');
    } else {
      data.featureFlags.forEach((f, idx) => {
        if (!f.appId || !f.featureKey || typeof f.enabled !== 'boolean') {
          errors.push(`featureFlags[${idx}]: wymagane appId, featureKey, enabled (boolean).`);
        }
      });
      previewLines.push(`Przełączniki funkcji: ${data.featureFlags.length} wpisów`);
    }
  }
  if (data.brandUpdates !== undefined) {
    if (!Array.isArray(data.brandUpdates)) {
      errors.push('"brandUpdates" musi być tablicą.');
    } else {
      previewLines.push(`Aktualizacje marek / RODO: ${data.brandUpdates.length} podmiotów`);
    }
  }
  if (data.mediaUpdates !== undefined) {
    if (!Array.isArray(data.mediaUpdates)) {
      errors.push('"mediaUpdates" musi być tablicą.');
    } else {
      previewLines.push(`Zmiany przypisania grafik: ${data.mediaUpdates.length}`);
    }
  }
  if (data.syncWebnodeBridges !== undefined) {
    if (!Array.isArray(data.syncWebnodeBridges)) {
      errors.push('"syncWebnodeBridges" musi być tablicą ID lub ["all"].');
    } else {
      previewLines.push(`Mosty Webnode do synchronizacji: ${data.syncWebnodeBridges.join(', ')}`);
    }
  }
  if (data.updateAppsToLatest) {
    previewLines.push('Aktualizacja wszystkich aplikacji do najnowszych wersji');
  }
  if (data.enforceTelemarketingApproval !== undefined) {
    previewLines.push(
      `Blokada telemarketingu bez akceptacji: ${data.enforceTelemarketingApproval ? 'AKTYWNA' : 'WYŁĄCZONA'}`,
    );
  }
  return { ok: errors.length === 0, parsed: data, errors, previewLines };
}

function isWalletAddressPlausible(network: CryptoWalletConfig['network'], address: string): boolean {
  const a = address.trim();
  if (network === 'Ethereum' || network === 'Polygon' || network === 'Base') {
    return /^0x[a-fA-F0-9]{40}$/.test(a);
  }
  if (network === 'Solana') {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
  }
  return /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,42}$/.test(a);
}

export function SystemStudioView({
  locale,
  activeSubTab,
  onChangeSubTab,
  session,
  entityScope,
  entities,
  apps,
  mediaAssets,
  featureToggles,
  webnodeBridges,
  cryptoWallets,
  siteContents,
  scriptRuns,
  onAddMedia,
  onUpdateMedia,
  onDeleteMedia,
  onToggleFeature,
  onAddFeatureFlag,
  onBulkToggleAppFeatures,
  onSyncWebnodeBridge,
  onSyncAllWebnodeBridges,
  onUpdateWebnodeBridge,
  onAddWebnodeBridge,
  onAddCryptoWallet,
  onToggleCryptoWallet,
  onVerifyCryptoWallet,
  onDeleteCryptoWallet,
  onSaveSiteContent,
  onApplyControlScript,
}: SystemStudioViewProps) {
  const canWrite = hasModulePermission(session, 'studio', 'write');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Media tab state
  const [editingMedia, setEditingMedia] = useState<MediaAsset | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadEntity, setUploadEntity] = useState<EntityScope>(entityScope);
  const [uploadAppId, setUploadAppId] = useState(apps[0]?.id ?? 'app-mtc-webnode');
  const [uploadSlot, setUploadSlot] = useState<MediaAsset['slot']>('hero');
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Flags tab state
  const [flagAppFilter, setFlagAppFilter] = useState<string>('all');
  const [showAddFlag, setShowAddFlag] = useState(false);
  const [nfAppId, setNfAppId] = useState(apps[0]?.id ?? 'app-ghost-drive-elite');
  const [nfKey, setNfKey] = useState('');
  const [nfLabelPl, setNfLabelPl] = useState('');
  const [nfCategory, setNfCategory] = useState<FeatureToggleItem['category']>('commerce');

  // Webnode tab state
  const [snippetBridgeId, setSnippetBridgeId] = useState<string | null>(null);
  const [showAddBridge, setShowAddBridge] = useState(false);
  const [nbAppId, setNbAppId] = useState(apps[0]?.id ?? 'app-ghost-drive-elite');
  const [nbUrl, setNbUrl] = useState('https://');

  // Crypto tab state
  const [showAddWallet, setShowAddWallet] = useState(false);
  const [nwEntity, setNwEntity] = useState<EntityScope>(entityScope);
  const [nwLabel, setNwLabel] = useState('');
  const [nwProvider, setNwProvider] = useState<CryptoWalletConfig['provider']>('MetaMask (EVM)');
  const [nwNetwork, setNwNetwork] = useState<CryptoWalletConfig['network']>('Polygon');
  const [nwAddress, setNwAddress] = useState('');
  const [nwAssets, setNwAssets] = useState('USDC, ETH');
  const [nwAutoPln, setNwAutoPln] = useState(70);

  // Legal/CMS tab state
  const [selectedSiteId, setSelectedSiteId] = useState<string>(siteContents[0]?.id ?? 'site-all');
  const activeSite = useMemo(
    () => siteContents.find((s) => s.id === selectedSiteId) ?? siteContents[0],
    [siteContents, selectedSiteId],
  );
  const [draftSite, setDraftSite] = useState<SiteContentRecord | null>(null);
  const [legalPreviewMode, setLegalPreviewMode] = useState(false);
  const formSite = draftSite && draftSite.id === activeSite?.id ? draftSite : activeSite;

  // Script tab state
  const [scriptText, setScriptText] = useState<string>(DEFAULT_CONTROL_SCRIPT);
  const [scriptApproved, setScriptApproved] = useState(false);
  const [scriptFeedback, setScriptFeedback] = useState<string | null>(null);

  const scriptCheck = useMemo(() => validateControlScript(scriptText), [scriptText]);

  const copyText = (id: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600);
  };

  const scopeMatches = (itemEntity: EntityScope) => {
    const allowed =
      session.allowAllEntities ||
      itemEntity === 'all' ||
      session.allowedEntities.includes(itemEntity);
    if (!allowed) return false;
    if (entityScope === 'all') return true;
    return itemEntity === entityScope || itemEntity === 'all';
  };

  const visibleMedia = mediaAssets.filter((m) => scopeMatches(m.entityId));
  const visibleFlags = featureToggles.filter(
    (f) => scopeMatches(f.entityId) && (flagAppFilter === 'all' || f.appId === flagAppFilter),
  );
  const visibleBridges = webnodeBridges.filter((b) => scopeMatches(b.entityId));
  const visibleWallets = cryptoWallets.filter((w) => scopeMatches(w.entityId));
  const visibleSites = siteContents.filter((s) => scopeMatches(s.entityId));

  const entityName = (id: EntityScope) =>
    id === 'all'
      ? tx(locale, 'MTC Grupa (All)', 'MTC Grupa (Wszystkie)')
      : entities.find((e) => e.id === id)?.name ?? id;

  const totalCryptoUsd = visibleWallets
    .filter((w) => w.enabled)
    .reduce((sum, w) => sum + w.balanceUsdEq, 0);

  const pendingSyncCount = visibleBridges.filter((b) => b.status === 'needs_sync').length;

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file || !canWrite) return;
    if (!file.type.startsWith('image/')) {
      setUploadError(tx(locale, 'Select an image file (PNG/JPG/WebP).', 'Wybierz plik graficzny (PNG/JPG/WebP).'));
      return;
    }
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      const cleanName = uploadTitle.trim() || file.name.replace(/\.[^.]+$/, '');
      onAddMedia({
        title: cleanName,
        entityId: uploadEntity,
        appId: uploadAppId,
        slot: uploadSlot,
        url: dataUrl,
        altText: cleanName,
        brightness: 100,
        contrast: 100,
        focalPoint: 'center',
      });
      setUploadTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setUploadError(tx(locale, 'Could not process image file.', 'Nie udało się przetworzyć pliku graficznego.'));
    }
  };

  const buildWebnodeEmbedPayload = (bridge: WebnodeBridge) => {
    const site =
      siteContents.find((s) => s.entityId === bridge.entityId) ??
      siteContents.find((s) => s.entityId === 'all');
    const appFlags = featureToggles
      .filter((f) => f.appId === bridge.appId)
      .reduce<Record<string, boolean>>((acc, f) => {
        acc[f.featureKey] = f.enabled;
        return acc;
      }, {});
    const hero = mediaAssets.find((m) => m.appId === bridge.appId && m.slot === 'hero');
    const payload = {
      bridgeId: bridge.id,
      app: bridge.appName,
      siteUrl: bridge.siteUrl,
      syncedAt: bridge.lastSyncedAt,
      brand: bridge.syncBrandCopy && site
        ? {
            name: site.brandName,
            tagline: locale === 'pl' ? site.taglinePl : site.taglineEn,
            description: locale === 'pl' ? site.brandDescriptionPl : site.brandDescriptionEn,
            email: site.contactEmail,
            phone: site.contactPhone,
          }
        : undefined,
      features: bridge.syncFeatures ? appFlags : undefined,
      legal: bridge.syncLegal && site
        ? {
            version: site.version,
            privacyPolicy: site.privacyPolicyPl,
            termsOfService: site.termsOfServicePl,
            cookies: site.cookiesNoticePl,
          }
        : undefined,
      media: bridge.syncMedia && hero ? { heroTitle: hero.title, alt: hero.altText } : undefined,
    };
    return `<!-- MTC OS Webnode Sync Bridge (${bridge.appName}) -->\n<script id="mtc-os-bridge-${bridge.id}" type="application/json">\n${JSON.stringify(payload, null, 2)}\n</script>`;
  };

  const handleExportCurrentScript = () => {
    const exported: ParsedControlScript = {
      schema: 'mtc-os.control.v1',
      note: 'Eksport aktualnej konfiguracji MTC OS',
      enforceTelemarketingApproval: true,
      featureFlags: featureToggles.map((f) => ({
        appId: f.appId,
        featureKey: f.featureKey,
        enabled: f.enabled,
      })),
      brandUpdates: siteContents.map((s) => ({
        entityId: s.entityId,
        brandName: s.brandName,
        taglinePl: s.taglinePl,
        brandDescriptionPl: s.brandDescriptionPl,
      })),
      syncWebnodeBridges: webnodeBridges.filter((b) => b.status === 'needs_sync').map((b) => b.id),
      updateAppsToLatest: false,
    };
    setScriptText(JSON.stringify(exported, null, 2));
    setScriptApproved(false);
    setScriptFeedback(null);
  };

  const tabs: { id: StudioSubTab; labelPl: string; labelEn: string; icon: typeof ImageIcon; count?: number }[] = [
    { id: 'media', labelPl: 'Grafiki', labelEn: 'Graphics', icon: ImageIcon, count: visibleMedia.length },
    { id: 'flags', labelPl: 'Funkcje aplikacji', labelEn: 'Feature Toggles', icon: SlidersHorizontal, count: visibleFlags.length },
    { id: 'webnode', labelPl: 'Mosty Webnode', labelEn: 'Webnode Bridges', icon: Globe, count: pendingSyncCount || undefined },
    { id: 'crypto', labelPl: 'Portfele Crypto', labelEn: 'Crypto Wallets', icon: Wallet, count: visibleWallets.length },
    { id: 'legal', labelPl: 'Strony i RODO', labelEn: 'Sites & Privacy', icon: FileText },
    { id: 'script', labelPl: 'Skrypt porządkujący', labelEn: 'Control Script', icon: Code2 },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Studio & Ecosystem Bridges', 'Studio, Funkcje i Mosty Webnode')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {visibleMedia.length} {tx(locale, 'assets', 'grafik')} ·{' '}
            {visibleFlags.filter((f) => f.enabled).length}/{visibleFlags.length}{' '}
            {tx(locale, 'active flags', 'aktywnych funkcji')} · {visibleBridges.length}{' '}
            {tx(locale, 'Webnode bridges', 'mostów Webnode')} · ${totalCryptoUsd.toLocaleString('en-US')}{' '}
            {tx(locale, 'crypto eq.', 'w portfelach')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!canWrite || pendingSyncCount === 0}
            onClick={onSyncAllWebnodeBridges}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {tx(locale, 'Sync Webnode', 'Synchronizuj Webnode')}
            {pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        {tabs.map(({ id, labelPl, labelEn, icon: Icon, count }) => {
          const active = activeSubTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeSubTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tx(locale, labelEn, labelPl)}</span>
              {count !== undefined && (
                <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MEDIA / GRAPHICS */}
      {activeSubTab === 'media' && (
        <div className="space-y-5">
          <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {tx(locale, 'Asset title', 'Nazwa grafiki')}
                </label>
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="np. Baner główny 2026"
                  className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {tx(locale, 'Entity', 'Podmiot')}
                </label>
                <select
                  value={uploadEntity}
                  onChange={(e) => setUploadEntity(e.target.value as EntityScope)}
                  className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="all">{tx(locale, 'All Entities', 'MTC Grupa')}</option>
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {tx(locale, 'Application', 'Aplikacja')}
                </label>
                <select
                  value={uploadAppId}
                  onChange={(e) => setUploadAppId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Slot
                </label>
                <select
                  value={uploadSlot}
                  onChange={(e) => setUploadSlot(e.target.value as MediaAsset['slot'])}
                  className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="hero">Hero</option>
                  <option value="logo">Logo</option>
                  <option value="card">Karta / Card</option>
                  <option value="banner">Baner</option>
                  <option value="social">Social Media</option>
                </select>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFilePicked(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {tx(locale, 'Upload image', 'Wgraj grafikę')}
                </button>
              </div>
            </div>
            {uploadError && (
              <p className="text-xs text-red-700 dark:text-red-400 mt-2">{uploadError}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleMedia.map((asset) => {
              const appLabel = apps.find((a) => a.id === asset.appId)?.name ?? asset.appId;
              return (
                <div
                  key={asset.id}
                  className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex flex-col"
                >
                  <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-950 overflow-hidden">
                    <img
                      src={asset.url}
                      alt={asset.altText}
                      className="w-full h-full object-cover"
                      style={{
                        objectPosition: asset.focalPoint,
                        filter: `brightness(${asset.brightness}%) contrast(${asset.contrast}%)`,
                      }}
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {asset.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                        {asset.slot.toUpperCase()} · {appLabel} · {entityName(asset.entityId)}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={() => setEditingMedia(asset)}
                        className="text-blue-700 dark:text-blue-400 font-medium hover:underline disabled:opacity-45"
                      >
                        {tx(locale, 'Edit', 'Edytuj')}
                      </button>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => copyText(asset.id, asset.url)}
                          className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
                        >
                          {copiedId === asset.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          URL
                        </button>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => onDeleteMedia(asset.id)}
                            className="text-red-700 dark:text-red-400 hover:opacity-80"
                            aria-label="Delete asset"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: FEATURE FLAGS */}
      {activeSubTab === 'flags' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={flagAppFilter}
              onChange={(e) => setFlagAppFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              <option value="all">{tx(locale, 'All apps', 'Wszystkie aplikacje')}</option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-2">
              {flagAppFilter !== 'all' && canWrite && (
                <>
                  <button
                    type="button"
                    onClick={() => onBulkToggleAppFeatures(flagAppFilter, true)}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {tx(locale, 'Enable all', 'Włącz wszystkie')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onBulkToggleAppFeatures(flagAppFilter, false)}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {tx(locale, 'Disable all', 'Wyłącz wszystkie')}
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={!canWrite}
                onClick={() => setShowAddFlag(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
              >
                <Plus className="w-3.5 h-3.5" />
                {tx(locale, 'Add feature flag', 'Dodaj funkcję')}
              </button>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">{tx(locale, 'Application', 'Aplikacja')}</th>
                  <th className="py-3 px-4 font-medium">{tx(locale, 'Feature', 'Funkcja')}</th>
                  <th className="py-3 px-4 font-medium">{tx(locale, 'Key', 'Klucz')}</th>
                  <th className="py-3 px-4 font-medium">{tx(locale, 'Category', 'Obszar')}</th>
                  <th className="py-3 px-4 font-medium text-right">{tx(locale, 'State', 'Stan')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {visibleFlags.map((flag) => (
                  <tr key={flag.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {flag.appName}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {locale === 'pl' ? flag.labelPl : flag.labelEn}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {flag.featureKey}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
                      {flag.category}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={flag.enabled}
                        disabled={!canWrite}
                        onClick={() => onToggleFeature(flag.id)}
                        className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors disabled:opacity-45 ${
                          flag.enabled
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {flag.enabled ? 'ON' : 'OFF'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: WEBNODE BRIDGES */}
      {activeSubTab === 'webnode' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {visibleBridges.filter((b) => b.status === 'synced').length}/{visibleBridges.length}{' '}
              {tx(locale, 'synchronized', 'zsynchronizowanych')}
            </div>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => setShowAddBridge(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Add Webnode bridge', 'Dodaj most Webnode')}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {visibleBridges.map((bridge) => {
              const showSnippet = snippetBridgeId === bridge.id;
              return (
                <div
                  key={bridge.id}
                  className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {bridge.appName}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {bridge.siteUrl}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        bridge.status === 'synced'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : bridge.status === 'needs_sync'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {bridge.status === 'synced'
                        ? tx(locale, 'Synced', 'Zsynchronizowany')
                        : bridge.status === 'needs_sync'
                          ? tx(locale, 'Needs sync', 'Wymaga synchronizacji')
                          : tx(locale, 'Paused', 'Wstrzymany')}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-700 dark:text-slate-300">
                    {(
                      [
                        ['syncBrandCopy', tx(locale, 'Brand copy', 'Opis marki')],
                        ['syncFeatures', tx(locale, 'Features', 'Funkcje')],
                        ['syncLegal', tx(locale, 'Terms & Privacy', 'Regulamin i RODO')],
                        ['syncMedia', tx(locale, 'Graphics', 'Grafiki')],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={bridge[field]}
                          onChange={(e) =>
                            onUpdateWebnodeBridge(bridge.id, {
                              [field]: e.target.checked,
                              status: 'needs_sync',
                            })
                          }
                          className="rounded border-slate-300 dark:border-slate-700"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">
                      {formatShortTime(bridge.lastSyncedAt)} · #{bridge.lastSyncedChecksum.slice(0, 8)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSnippetBridgeId(showSnippet ? null : bridge.id)}
                        className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {showSnippet ? tx(locale, 'Hide code', 'Ukryj kod') : 'HTML / JSON'}
                      </button>
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={() => onSyncWebnodeBridge(bridge.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                      >
                        <RefreshCw className="w-3 h-3" />
                        {tx(locale, 'Sync', 'Synchronizuj')}
                      </button>
                    </div>
                  </div>

                  {showSnippet && (
                    <div className="space-y-1.5">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => copyText(bridge.id, buildWebnodeEmbedPayload(bridge))}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          {copiedId === bridge.id ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {tx(locale, 'Copy embed snippet', 'Kopiuj kod do Webnode')}
                        </button>
                      </div>
                      <pre className="p-3 rounded-md bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-56">
                        {buildWebnodeEmbedPayload(bridge)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: CRYPTO WALLETS */}
      {activeSubTab === 'crypto' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {visibleWallets.filter((w) => w.enabled).length} {tx(locale, 'active', 'aktywnych')} ·{' '}
              ${totalCryptoUsd.toLocaleString('en-US')} USD eq.
            </div>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => setShowAddWallet(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Connect wallet', 'Dodaj portfel crypto')}
            </button>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">{tx(locale, 'Wallet / Entity', 'Portfel / Podmiot')}</th>
                  <th className="py-3 px-4 font-medium">{tx(locale, 'Network / Provider', 'Sieć / Dostawca')}</th>
                  <th className="py-3 px-4 font-medium">{tx(locale, 'Address', 'Adres')}</th>
                  <th className="py-3 px-4 font-medium">{tx(locale, 'Assets / Auto-PLN', 'Waluty / Auto-PLN')}</th>
                  <th className="py-3 px-4 font-medium text-right">{tx(locale, 'Balance eq.', 'Saldo eq.')}</th>
                  <th className="py-3 px-4 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {visibleWallets.map((w) => (
                  <tr key={w.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{w.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {entityName(w.entityId)} ·{' '}
                        <span className={w.verified ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                          {w.verified ? tx(locale, 'Verified', 'Zweryfikowany') : tx(locale, 'Unverified', 'Do weryfikacji')}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {w.network} · {w.provider}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {w.address.slice(0, 8)}…{w.address.slice(-6)}
                      <button
                        type="button"
                        onClick={() => copyText(w.id, w.address)}
                        className="ml-2 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        aria-label="Copy address"
                      >
                        {copiedId === w.id ? <Check className="w-3 h-3 inline text-emerald-600" /> : <Copy className="w-3 h-3 inline" />}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {w.acceptedAssets.join(', ')} · {w.autoSettlePlnPct}% PLN
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      ${w.balanceUsdEq.toLocaleString('en-US')}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {!w.verified && canWrite && (
                        <button
                          type="button"
                          onClick={() => onVerifyCryptoWallet(w.id)}
                          className="text-blue-700 dark:text-blue-400 font-medium hover:underline"
                        >
                          {tx(locale, 'Verify', 'Weryfikuj')}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={() => onToggleCryptoWallet(w.id)}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium border ${
                          w.enabled
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {w.enabled ? 'ON' : 'OFF'}
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => onDeleteCryptoWallet(w.id)}
                          className="text-red-700 dark:text-red-400 hover:opacity-80 align-middle"
                          aria-label="Remove wallet"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: SITES, BRAND DESCRIPTIONS & PRIVACY POLICY */}
      {activeSubTab === 'legal' && formSite && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 h-fit">
            {visibleSites.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedSiteId(s.id);
                  setDraftSite(null);
                }}
                className={`w-full text-left px-4 py-3 text-xs transition-colors ${
                  formSite.id === s.id
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="font-semibold truncate">{s.brandName}</div>
                <div className={`text-[11px] font-mono mt-0.5 ${formSite.id === s.id ? 'text-blue-100' : 'text-slate-400'}`}>
                  v{s.version} · {formatShortTime(s.updatedAt).slice(0, 10)}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-3 p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {formSite.brandName}
                </h2>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  v{formSite.version} · {tx(locale, 'Published', 'Publikacja')}:{' '}
                  {(formSite.publishedAt ?? formSite.updatedAt).slice(0, 10)} ·{' '}
                  {tx(locale, 'Read-only in external apps', 'Tylko do odczytu w aplikacjach')}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLegalPreviewMode((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {legalPreviewMode
                    ? tx(locale, 'Back to MTC OS editor', 'Wróć do edytora MTC OS')
                    : tx(locale, 'Read-only app preview', 'Podgląd w aplikacji (read-only)')}
                </button>
                {!legalPreviewMode && (
                  <button
                    type="button"
                    disabled={!canWrite || !draftSite}
                    onClick={() => {
                      if (!draftSite) return;
                      const nextMinor = (Number(draftSite.version) + 0.1).toFixed(1);
                      onSaveSiteContent(draftSite.id, {
                        ...draftSite,
                        version: Number.isNaN(Number(nextMinor)) ? draftSite.version : nextMinor,
                        publishedAt: draftSite.publishedAt ?? new Date().toISOString().slice(0, 10),
                        readOnlyExternalLock: true,
                      });
                      setDraftSite(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {tx(locale, 'Publish & sync Webnode', 'Publikuj i synchronizuj')}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] text-slate-600 dark:text-slate-400">
              <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>
                {tx(
                  locale,
                  'Edited exclusively inside MTC OS. Syncs strictly to the read-only "Terms & Privacy Policy" section in assigned apps — never shown in main offer cards.',
                  'Edycja wyłącznie w MTC OS. Dokumenty trafiają wyłącznie do sekcji „Regulaminy i Polityka Prywatności” (tylko do odczytu) — bez wyświetlania w głównych widokach ofertowych.',
                )}
              </span>
            </div>

            {legalPreviewMode ? (
              <div className="space-y-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-700 dark:text-slate-300">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {tx(locale, 'Terms & Privacy Policy', 'Regulaminy i Polityka Prywatności')} — {formSite.brandName}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    v{formSite.version} · READ-ONLY
                  </span>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white mb-1">
                    {tx(locale, '1. Entity Separation Clause', '1. Separacja podmiotów')}
                  </h3>
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {formSite.separationClausePl ||
                      'Każdy podmiot w ekosystemie MTC Grupa działa jako odrębny podmiot prawny i podatkowy, prowadząc własne księgi, rozliczenia oraz umowy z kontrahentami.'}
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white mb-1">
                    {tx(locale, '2. Platform Liability Exclusion', '2. Wyłączenie odpowiedzialności platformy')}
                  </h3>
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {formSite.liabilityExclusionPl ||
                      'Platforma techniczna oraz podmiot zarządzający nie ponoszą odpowiedzialności za zobowiązania wynikające z umów zawieranych bezpośrednio przez użytkowników z leasingodawcami, instytucjami finansowymi lub zewnętrznymi partnerami.'}
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white mb-1">
                    {tx(locale, '3. Privacy Policy (GDPR / RODO)', '3. Polityka prywatności (RODO)')}
                  </h3>
                  <p className="whitespace-pre-wrap leading-relaxed">{formSite.privacyPolicyPl}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white mb-1">
                    {tx(locale, '4. Terms of Service', '4. Regulamin świadczenia usług')}
                  </h3>
                  <p className="whitespace-pre-wrap leading-relaxed">{formSite.termsOfServicePl}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white mb-1">5. Cookies</h3>
                  <p className="whitespace-pre-wrap leading-relaxed">{formSite.cookiesNoticePl}</p>
                </div>
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                  {tx(locale, 'Contact', 'Kontakt')}: {formSite.contactEmail} · {formSite.contactPhone} ·{' '}
                  {tx(locale, 'Managed centrally by MTC OS', 'Zarządzane centralnie w MTC OS')}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {tx(locale, 'Brand name', 'Nazwa marki')}
                    </label>
                    <input
                      type="text"
                      disabled={!canWrite}
                      value={formSite.brandName}
                      onChange={(e) => setDraftSite({ ...formSite, brandName: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {tx(locale, 'Short tagline', 'Krótki slogan marki')}
                    </label>
                    <input
                      type="text"
                      disabled={!canWrite}
                      value={formSite.taglinePl}
                      onChange={(e) => setDraftSite({ ...formSite, taglinePl: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {tx(locale, 'Publication date', 'Data publikacji')}
                    </label>
                    <input
                      type="date"
                      disabled={!canWrite}
                      value={(formSite.publishedAt ?? formSite.updatedAt).slice(0, 10)}
                      onChange={(e) => setDraftSite({ ...formSite, publishedAt: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      E-mail
                    </label>
                    <input
                      type="email"
                      disabled={!canWrite}
                      value={formSite.contactEmail}
                      onChange={(e) => setDraftSite({ ...formSite, contactEmail: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {tx(locale, 'Phone', 'Telefon')}
                    </label>
                    <input
                      type="text"
                      disabled={!canWrite}
                      value={formSite.contactPhone}
                      onChange={(e) => setDraftSite({ ...formSite, contactPhone: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                    {tx(
                      locale,
                      'Assigned target applications (read-only legal sync)',
                      'Przypisane aplikacje docelowe (synchronizacja tylko do odczytu)',
                    )}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {apps.map((app) => {
                      const assigned =
                        formSite.assignedAppIds ??
                        apps
                          .filter((a) => formSite.entityId === 'all' || a.entityId === formSite.entityId)
                          .map((a) => a.id);
                      const checked = assigned.includes(app.id);
                      return (
                        <label
                          key={app.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            disabled={!canWrite}
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...new Set([...assigned, app.id])]
                                : assigned.filter((id) => id !== app.id);
                              setDraftSite({ ...formSite, assignedAppIds: next });
                            }}
                          />
                          <span>{app.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Clean brand description (PL)', 'Czysty opis marki (PL)')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canWrite}
                    value={formSite.brandDescriptionPl}
                    onChange={(e) => setDraftSite({ ...formSite, brandDescriptionPl: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {tx(locale, 'Entity separation clause (legal section only)', 'Klauzula separacji podmiotów')}
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canWrite}
                      value={
                        formSite.separationClausePl ??
                        'Każdy podmiot w ekosystemie MTC Grupa działa jako odrębny podmiot prawny i podatkowy, prowadząc własne księgi, rozliczenia oraz umowy z kontrahentami.'
                      }
                      onChange={(e) => setDraftSite({ ...formSite, separationClausePl: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {tx(
                        locale,
                        'Liability exclusion (leasing & partner contracts)',
                        'Wyłączenie odpowiedzialności bilansowej (umowy leasingowe / partnerskie)',
                      )}
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canWrite}
                      value={
                        formSite.liabilityExclusionPl ??
                        'Platforma techniczna oraz podmiot zarządzający nie ponoszą odpowiedzialności bilansowej ani kontraktowej za umowy zawierane przez klientów z zewnętrznymi leasingodawcami lub partnerami.'
                      }
                      onChange={(e) => setDraftSite({ ...formSite, liabilityExclusionPl: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Privacy Policy (GDPR / RODO)', 'Polityka prywatności (RODO)')}
                  </label>
                  <textarea
                    rows={4}
                    disabled={!canWrite}
                    value={formSite.privacyPolicyPl}
                    onChange={(e) => setDraftSite({ ...formSite, privacyPolicyPl: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    {tx(locale, 'Terms of Service', 'Regulamin świadczenia usług')}
                  </label>
                  <textarea
                    rows={3}
                    disabled={!canWrite}
                    value={formSite.termsOfServicePl}
                    onChange={(e) => setDraftSite({ ...formSite, termsOfServicePl: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Cookies
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canWrite}
                    value={formSite.cookiesNoticePl}
                    onChange={(e) => setDraftSite({ ...formSite, cookiesNoticePl: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: DECLARATIVE CONTROL SCRIPT EDITOR */}
      {activeSubTab === 'script' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300 font-mono">
                schema: mtc-os.control.v1 (safe JSON)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setScriptText(DEFAULT_CONTROL_SCRIPT);
                    setScriptApproved(false);
                    setScriptFeedback(null);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {tx(locale, 'Default template', 'Szablon domyślny')}
                </button>
                <button
                  type="button"
                  onClick={handleExportCurrentScript}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {tx(locale, 'Export current state', 'Eksportuj obecny stan')}
                </button>
              </div>
            </div>

            <textarea
              rows={18}
              spellCheck={false}
              value={scriptText}
              onChange={(e) => {
                setScriptText(e.target.value);
                setScriptApproved(false);
              }}
              className="w-full p-4 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 text-slate-100 leading-relaxed"
            />

            <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canWrite || !scriptCheck.ok}
                  checked={scriptApproved}
                  onChange={(e) => setScriptApproved(e.target.checked)}
                />
                <span>
                  {tx(
                    locale,
                    'I approve applying these validated changes to MTC OS',
                    'Akceptuję wykonanie zwalidowanych zmian w ekosystemie MTC OS',
                  )}
                </span>
              </label>

              <button
                type="button"
                disabled={!canWrite || !scriptCheck.ok || !scriptApproved}
                onClick={() => {
                  if (!scriptCheck.parsed) return;
                  const res = onApplyControlScript(scriptCheck.parsed, scriptText);
                  setScriptFeedback(res.summary);
                  setScriptApproved(false);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                {tx(locale, 'Approve & Run Script', 'Zatwierdź i wykonaj')}
              </button>
            </div>

            {scriptFeedback && (
              <div className="p-3 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{scriptFeedback}</span>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Dry-run validation', 'Podgląd i walidacja')}
              </div>
              {scriptCheck.ok ? (
                <div className="space-y-1.5 text-xs">
                  <div className="text-emerald-700 dark:text-emerald-400 font-medium">
                    OK · {tx(locale, 'Valid JSON schema', 'Poprawna składnia')}
                  </div>
                  {scriptCheck.previewLines.map((line) => (
                    <div key={line} className="text-slate-600 dark:text-slate-300">
                      · {line}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-1 text-xs text-red-700 dark:text-red-400">
                  {scriptCheck.errors.map((err) => (
                    <div key={err}>· {err}</div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Execution history', 'Historia uruchomień')}
              </div>
              {scriptRuns.length === 0 ? (
                <div className="text-xs text-slate-400 dark:text-slate-500">
                  {tx(locale, 'No scripts run yet.', 'Brak wykonanych skryptów.')}
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {scriptRuns.slice(0, 8).map((r) => (
                    <div key={r.id} className="py-2 text-xs">
                      <div className="font-medium text-slate-900 dark:text-white">{r.summary}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                        {formatShortTime(r.timestamp)} · {r.actor} · {r.changesApplied} zmian
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT MEDIA */}
      {editingMedia && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setEditingMedia(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Edit graphic', 'Edycja grafiki')}
              </h3>
              <button type="button" onClick={() => setEditingMedia(null)} className="text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-[16/9] rounded-md overflow-hidden bg-slate-100 dark:bg-slate-950">
              <img
                src={editingMedia.url}
                alt={editingMedia.altText}
                className="w-full h-full object-cover"
                style={{
                  objectPosition: editingMedia.focalPoint,
                  filter: `brightness(${editingMedia.brightness}%) contrast(${editingMedia.contrast}%)`,
                }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Nazwa</label>
                <input
                  type="text"
                  value={editingMedia.title}
                  onChange={(e) => setEditingMedia({ ...editingMedia, title: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Slot</label>
                <select
                  value={editingMedia.slot}
                  onChange={(e) =>
                    setEditingMedia({ ...editingMedia, slot: e.target.value as MediaAsset['slot'] })
                  }
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="hero">Hero</option>
                  <option value="logo">Logo</option>
                  <option value="card">Card</option>
                  <option value="banner">Banner</option>
                  <option value="social">Social</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Jasność ({editingMedia.brightness}%)
                </label>
                <input
                  type="range"
                  min={60}
                  max={140}
                  value={editingMedia.brightness}
                  onChange={(e) =>
                    setEditingMedia({ ...editingMedia, brightness: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Kontrast ({editingMedia.contrast}%)
                </label>
                <input
                  type="range"
                  min={60}
                  max={140}
                  value={editingMedia.contrast}
                  onChange={(e) =>
                    setEditingMedia({ ...editingMedia, contrast: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Kadrowanie</label>
                <select
                  value={editingMedia.focalPoint}
                  onChange={(e) =>
                    setEditingMedia({
                      ...editingMedia,
                      focalPoint: e.target.value as MediaAsset['focalPoint'],
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="center">Środek</option>
                  <option value="top">Góra</option>
                  <option value="bottom">Dół</option>
                  <option value="left">Lewo</option>
                  <option value="right">Prawo</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Aplikacja</label>
                <select
                  value={editingMedia.appId}
                  onChange={(e) => setEditingMedia({ ...editingMedia, appId: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMedia(null)}
                className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateMedia(editingMedia.id, editingMedia);
                  setEditingMedia(null);
                }}
                className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                {tx(locale, 'Save', 'Zapisz')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD FEATURE FLAG */}
      {showAddFlag && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setShowAddFlag(false)}
        >
          <form
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!nfKey.trim() || !nfLabelPl.trim()) return;
              const targetApp = apps.find((a) => a.id === nfAppId);
              onAddFeatureFlag({
                appId: nfAppId,
                appName: targetApp?.name ?? nfAppId,
                entityId: targetApp?.entityId ?? 'all',
                featureKey: nfKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                labelPl: nfLabelPl.trim(),
                labelEn: nfLabelPl.trim(),
                category: nfCategory,
                enabled: true,
              });
              setNfKey('');
              setNfLabelPl('');
              setShowAddFlag(false);
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{tx(locale, 'New feature toggle', 'Nowa funkcja aplikacji')}</h3>
              <button type="button" onClick={() => setShowAddFlag(false)}><X className="w-4 h-4" /></button>
            </div>
            <select
              value={nfAppId}
              onChange={(e) => setNfAppId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              {apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <input
              type="text"
              required
              value={nfLabelPl}
              onChange={(e) => setNfLabelPl(e.target.value)}
              placeholder="Nazwa funkcji, np. Płatność BLIK / Crypto"
              className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="text"
              required
              value={nfKey}
              onChange={(e) => setNfKey(e.target.value)}
              placeholder="klucz_funkcji"
              className="w-full px-2.5 py-2 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <select
              value={nfCategory}
              onChange={(e) => setNfCategory(e.target.value as FeatureToggleItem['category'])}
              className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="commerce">commerce</option>
              <option value="ai">ai</option>
              <option value="crypto">crypto</option>
              <option value="compliance">compliance</option>
              <option value="media">media</option>
              <option value="telemetry">telemetry</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddFlag(false)} className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700">Anuluj</button>
              <button type="submit" className="px-3.5 py-1.5 font-medium rounded-md bg-blue-700 text-white">Dodaj</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD WEBNODE BRIDGE */}
      {showAddBridge && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setShowAddBridge(false)}
        >
          <form
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!nbUrl.trim().startsWith('http')) return;
              const app = apps.find((a) => a.id === nbAppId);
              onAddWebnodeBridge({
                appId: nbAppId,
                appName: app?.name ?? nbAppId,
                entityId: app?.entityId ?? 'all',
                siteUrl: nbUrl.trim(),
                syncBrandCopy: true,
                syncFeatures: true,
                syncLegal: true,
                syncMedia: true,
                status: 'needs_sync',
                webhookEndpoint: `https://mtc-os.internal/bridges/webnode/${nbAppId}`,
              });
              setNbUrl('https://');
              setShowAddBridge(false);
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{tx(locale, 'New Webnode bridge', 'Nowy most Webnode')}</h3>
              <button type="button" onClick={() => setShowAddBridge(false)}><X className="w-4 h-4" /></button>
            </div>
            <select
              value={nbAppId}
              onChange={(e) => setNbAppId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              {apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <input
              type="url"
              required
              value={nbUrl}
              onChange={(e) => setNbUrl(e.target.value)}
              placeholder="https://twoja-strona.webnode.page"
              className="w-full px-2.5 py-2 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddBridge(false)} className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700">Anuluj</button>
              <button type="submit" className="px-3.5 py-1.5 font-medium rounded-md bg-blue-700 text-white">Utwórz most</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD CRYPTO WALLET */}
      {showAddWallet && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setShowAddWallet(false)}
        >
          <form
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!nwLabel.trim() || !nwAddress.trim()) return;
              onAddCryptoWallet({
                entityId: nwEntity,
                label: nwLabel.trim(),
                provider: nwProvider,
                network: nwNetwork,
                address: nwAddress.trim(),
                acceptedAssets: nwAssets
                  .split(',')
                  .map((s) => s.trim().toUpperCase())
                  .filter(Boolean),
                autoSettlePlnPct: nwAutoPln,
                balanceUsdEq: 0,
                enabled: true,
                verified: isWalletAddressPlausible(nwNetwork, nwAddress),
              });
              setNwLabel('');
              setNwAddress('');
              setShowAddWallet(false);
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{tx(locale, 'Add crypto wallet', 'Dodaj portfel crypto')}</h3>
              <button type="button" onClick={() => setShowAddWallet(false)}><X className="w-4 h-4" /></button>
            </div>
            <select
              value={nwEntity}
              onChange={(e) => setNwEntity(e.target.value as EntityScope)}
              className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="all">MTC Grupa (Wspólny)</option>
              {entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <input
              type="text"
              required
              value={nwLabel}
              onChange={(e) => setNwLabel(e.target.value)}
              placeholder="Nazwa portfela, np. Dillo USDC"
              className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={nwProvider}
                onChange={(e) => setNwProvider(e.target.value as CryptoWalletConfig['provider'])}
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="MetaMask (EVM)">MetaMask (EVM)</option>
                <option value="Phantom (Solana)">Phantom (Solana)</option>
                <option value="Ledger Vault">Ledger Vault</option>
                <option value="Safe Multisig">Safe Multisig</option>
                <option value="Coinbase Commerce">Coinbase Commerce</option>
              </select>
              <select
                value={nwNetwork}
                onChange={(e) => setNwNetwork(e.target.value as CryptoWalletConfig['network'])}
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="Polygon">Polygon</option>
                <option value="Base">Base</option>
                <option value="Ethereum">Ethereum</option>
                <option value="Solana">Solana</option>
                <option value="Bitcoin">Bitcoin</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={nwAddress}
              onChange={(e) => setNwAddress(e.target.value)}
              placeholder="0x... / adres publiczny (bez klucza prywatnego)"
              className="w-full px-2.5 py-2 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={nwAssets}
                onChange={(e) => setNwAssets(e.target.value)}
                placeholder="USDC, ETH"
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={nwAutoPln}
                onChange={(e) => setNwAutoPln(Number(e.target.value))}
                placeholder="% auto-PLN"
                className="px-2.5 py-2 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddWallet(false)} className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700">Anuluj</button>
              <button type="submit" className="px-3.5 py-1.5 font-medium rounded-md bg-blue-700 text-white">Zapisz portfel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
