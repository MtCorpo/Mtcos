import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Coins,
  Download,
  Edit3,
  Gift,
  Globe,
  Landmark,
  Loader2,
  Lock,
  Plus,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { containsSensitiveKeyPattern } from '../data/cryptoDriveData';
import { invokeMtcAiAgent } from '../lib/aiClient';
import { buildDailyCloseSnapshot } from '../lib/dailyCloseEngine';
import { uploadTextFileToDrive } from '../lib/googleDriveClient';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  BusinessDocLinkRecord,
  CryptoAssetModem,
  CryptoModemStatus,
  DailyCloseSnapshot,
  DropBeneficiaryType,
  EntityDefinition,
  EntityId,
  EntityScope,
  GlobalAgentDocument,
  GoogleDriveLinkConfig,
  GroundingSource,
  InvoiceRecord,
  JurisdictionRuleRecord,
  LedgerEntry,
  Locale,
  ModuleId,
  TokenDropCampaign,
} from '../types/mtc';

export type CryptoTreasuryTab = 'modems' | 'drops' | 'tax_strategy' | 'daily_close';

type AdvisorRole =
  | 'mtc_crypto_ai'
  | 'mtc_crypto_tax_ai'
  | 'mtc_capital_strategist_ai'
  | 'mtc_global_reg_ai';

interface CryptoTreasuryViewProps {
  locale: Locale;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  ledgerEntries: LedgerEntry[];
  invoices: InvoiceRecord[];
  globalDocuments: GlobalAgentDocument[];
  businessDocs: BusinessDocLinkRecord[];
  cryptoModems: CryptoAssetModem[];
  dropCampaigns: TokenDropCampaign[];
  jurisdictions: JurisdictionRuleRecord[];
  dailyCloses: DailyCloseSnapshot[];
  driveConfig: GoogleDriveLinkConfig;
  driveAccessToken: string | null;
  onUpdateModem: (id: string, patch: Partial<CryptoAssetModem>) => void;
  onAddDropCampaign: (
    drop: Omit<
      TokenDropCampaign,
      'id' | 'code' | 'authorizedBy' | 'authorizedAt' | 'createdAt'
    >,
  ) => void;
  onUpdateDropCampaign: (id: string, patch: Partial<TokenDropCampaign>) => void;
  onAuthorizeDropCampaign: (id: string) => void;
  onUpdateJurisdiction: (id: string, patch: Partial<JurisdictionRuleRecord>) => void;
  onMarkAllJurisdictionsVerifiedToday: () => void;
  onSaveDailyClose: (snapshot: DailyCloseSnapshot) => void;
  onMarkDailyCloseExported: (
    closeId: string,
    fileId: string,
    fileName: string,
    fileUrl?: string,
  ) => void;
  onPostModemValuationDraft: (modem: CryptoAssetModem, amountPln: number, note: string) => void;
  onNavigateModule: (moduleId: ModuleId, subTab?: string) => void;
  initialTab?: CryptoTreasuryTab;
}

const MODEM_STATUS_LABELS: Record<CryptoModemStatus, { pl: string; en: string; cls: string }> = {
  not_deployed: {
    pl: 'Przed emisją (slot)',
    en: 'Pre-launch (slot)',
    cls: 'text-slate-500 dark:text-slate-400',
  },
  slot_configured: {
    pl: 'Modem skonfigurowany',
    en: 'Modem configured',
    cls: 'text-blue-700 dark:text-blue-400 font-medium',
  },
  testnet: {
    pl: 'Testnet / Audyt',
    en: 'Testnet / Audit',
    cls: 'text-amber-700 dark:text-amber-400 font-medium',
  },
  mainnet_ready: {
    pl: 'Mainnet (gotowy)',
    en: 'Mainnet (ready)',
    cls: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  },
};

const BENEFICIARY_LABELS: Record<DropBeneficiaryType, { pl: string; en: string }> = {
  zoo_foundation: { pl: 'Ogrody ZOO / Fundacje gadów', en: 'Zoos & Reptile Foundations' },
  eco_ngo: { pl: 'Organizacje ekologiczne', en: 'Eco NGOs' },
  dillo_guardians: { pl: 'Opiekunowie DilloCrocodillo', en: 'Dillo Guardians' },
  sport_testers: { pl: 'Testerzy klubów Sport', en: 'Sport App Beta Testers' },
  marketplace_buyers: { pl: 'Klienci Marketplace', en: 'Marketplace Buyers' },
  community: { pl: 'Społeczność / Eventy', en: 'Community / Events' },
};

const ADVISOR_AGENTS: {
  id: AdvisorRole;
  name: string;
  descPl: string;
  descEn: string;
  presetPl: string;
}[] = [
  {
    id: 'mtc_crypto_tax_ai',
    name: 'MTC CRYPTO TAX AI',
    descPl: 'Radca podatkowy krypto (PIT-38, CIT-8, MiCA, DAC8, airdropy, darowizny ZOO)',
    descEn: 'Crypto tax advisor (PIT-38, CIT-8, MiCA, DAC8, airdrops, ZOO grants)',
    presetPl:
      'Przygotuj zestawienie obowiązków podatkowych dla emisji $MTCtoken i 7 memecoinów ($MTCcoin, $DCDcoin, $MKOcoin, $GDEcoin, $MKScoin, $RECcoin, $KGScoin), dropów promocyjnych oraz legalnego przekazywania środków ogrodom ZOO i fundacjom w Polsce i UE (PIT-38, CIT-8, VAT, DAC8).',
  },
  {
    id: 'mtc_capital_strategist_ai',
    name: 'MTC CAPITAL STRATEGIST AI',
    descPl: 'Strateg kapitałowy — legalne konta, EMI, CASP, fundacje globalne i przepływy',
    descEn: 'Capital & jurisdiction strategist — compliant accounts, EMI, CASP, global foundations',
    presetPl:
      'Porównaj 100% legalne jurysdykcje (Polska, UE, Szwajcaria Zug, Estonia, ZEA ADGM, Singapur) pod kątem rejestracji rachunków bankowych/EMI, licencjonowanego partnera CASP oraz fundacji do globalnego rozliczania dropów i darowizn dla ogrodów ZOO (z uwzględnieniem polskich przepisów CFC i AML/KYC).',
  },
  {
    id: 'mtc_global_reg_ai',
    name: 'MTC GLOBAL REG WATCH AI',
    descPl: 'Codzienna aktualizacja systematyki prawno-finansowo-podatkowej na świecie',
    descEn: 'Daily global legal, financial & tax systematics briefing',
    presetPl:
      'Wykonaj dzienny przegląd zmian regulacyjnych (MiCA, DAC8, FATF Travel Rule, VARA, MAS, FINMA, FCA, IRS, CITES, GIS/EFSA) dla 7 obszarów MTC Grupa i wskaż, które jurysdykcje wymagają dziś aktualizacji statusu przed startem dnia.',
  },
  {
    id: 'mtc_crypto_ai',
    name: 'MTC CRYPTO & TOKENOMICS AI',
    descPl: 'Architekt $MTCtoken (przed emisją), 7 memecoinów, dropów i multisig',
    descEn: 'Architect for $MTCtoken, 7 memecoins, drops, and multisig custody',
    presetPl:
      'Opracuj bezpieczną architekturę połączenia przyszłego $MTCtoken z 7 memecoinami ($MTCcoin, $DCDcoin, $MKOcoin, $GDEcoin, $MKScoin, $RECcoin, $KGScoin), bezpieczny podział puli ZOO/NGO oraz checklistę audytu smart kontraktu przed podpięciem kluczy i emisją.',
  },
];

function downloadFile(filename: string, content: string, mime: string) {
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

export function CryptoTreasuryView({
  locale,
  session,
  entityScope,
  entities,
  ledgerEntries,
  invoices,
  globalDocuments,
  businessDocs,
  cryptoModems,
  dropCampaigns,
  jurisdictions,
  dailyCloses,
  driveConfig,
  driveAccessToken,
  onUpdateModem,
  onAddDropCampaign,
  onUpdateDropCampaign,
  onAuthorizeDropCampaign,
  onUpdateJurisdiction,
  onMarkAllJurisdictionsVerifiedToday,
  onSaveDailyClose,
  onMarkDailyCloseExported,
  onPostModemValuationDraft,
  onNavigateModule,
  initialTab = 'modems',
}: CryptoTreasuryViewProps) {
  const [tab, setTab] = useState<CryptoTreasuryTab>(initialTab);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modem edit modal
  const [editingModem, setEditingModem] = useState<CryptoAssetModem | null>(null);
  const [mStatus, setMStatus] = useState<CryptoModemStatus>('not_deployed');
  const [mChain, setMChain] = useState('');
  const [mPlatform, setMPlatform] = useState('');
  const [mContract, setMContract] = useState('');
  const [mWallet, setMWallet] = useState('');
  const [mRpc, setMRpc] = useState('');
  const [mEnvRef, setMEnvRef] = useState('');
  const [mSupply, setMSupply] = useState(0);
  const [mUnitPrice, setMUnitPrice] = useState(0);
  const [mAlloc, setMAlloc] = useState({
    treasuryPct: 25,
    dropsPct: 25,
    zooAndNgoPct: 15,
    liquidityPct: 25,
    vestingPct: 10,
  });
  const [modemKeyWarning, setModemKeyWarning] = useState<string | null>(null);

  // New drop modal
  const [showAddDrop, setShowAddDrop] = useState(false);
  const [dAssetId, setDAssetId] = useState(cryptoModems[0]?.id ?? 'modem-mtc-token');
  const [dTitle, setDTitle] = useState('');
  const [dBeneficiary, setDBeneficiary] = useState<DropBeneficiaryType>('zoo_foundation');
  const [dRecipients, setDRecipients] = useState(50);
  const [dTokens, setDTokens] = useState(100000);
  const [dValuePln, setDValuePln] = useState(5000);
  const [dDate, setDDate] = useState('2027-03-15');
  const [dJurisdiction, setDJurisdiction] = useState('PL / UE (MiCA + DAC8)');
  const [dNotes, setDNotes] = useState('');

  // AI advisor console
  const [advisorRole, setAdvisorRole] = useState<AdvisorRole>('mtc_crypto_tax_ai');
  const [advisorPrompt, setAdvisorPrompt] = useState(ADVISOR_AGENTS[0].presetPl);
  const [advisorGround, setAdvisorGround] = useState(true);
  const [advisorBusy, setAdvisorBusy] = useState(false);
  const [advisorOutput, setAdvisorOutput] = useState<{
    role: AdvisorRole;
    model: string;
    text: string;
    sources: GroundingSource[];
    timestamp: string;
  } | null>(null);

  // Daily close
  const [closeBusy, setCloseBusy] = useState(false);
  const [selectedCloseId, setSelectedCloseId] = useState<string>(dailyCloses[0]?.id ?? '');
  const [confirmUploadClose, setConfirmUploadClose] = useState<DailyCloseSnapshot | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);

  const canWrite = hasModulePermission(session, 'crypto-treasury', 'write');
  const canApprove = hasModulePermission(session, 'crypto-treasury', 'approve');

  const openEditModem = (m: CryptoAssetModem) => {
    setEditingModem(m);
    setMStatus(m.status);
    setMChain(m.targetChain);
    setMPlatform(m.launchpadPlatform);
    setMContract(m.publicContractAddress);
    setMWallet(m.treasuryPublicWallet);
    setMRpc(m.rpcOrWebhookUrl);
    setMEnvRef(m.secretEnvRef);
    setMSupply(m.plannedTotalSupply);
    setMUnitPrice(m.estimatedUnitPricePln);
    setMAlloc({ ...m.allocation });
    setModemKeyWarning(null);
  };

  const handleSaveModem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingModem) return;

    // Hard security block against private keys / seed phrases / API secrets
    for (const candidate of [mContract, mWallet, mRpc, mEnvRef, mPlatform]) {
      const check = containsSensitiveKeyPattern(candidate);
      if (check.sensitive) {
        setModemKeyWarning(locale === 'pl' ? check.reasonPl : check.reasonEn);
        return;
      }
    }

    const allocSum =
      mAlloc.treasuryPct +
      mAlloc.dropsPct +
      mAlloc.zooAndNgoPct +
      mAlloc.liquidityPct +
      mAlloc.vestingPct;
    if (allocSum !== 100) {
      setModemKeyWarning(
        tx(
          locale,
          `Allocation percentages must sum to 100% (currently ${allocSum}%).`,
          `Suma alokacji musi wynosić dokładnie 100% (obecnie ${allocSum}%).`,
        ),
      );
      return;
    }

    onUpdateModem(editingModem.id, {
      status: mStatus,
      targetChain: mChain.trim(),
      launchpadPlatform: mPlatform.trim(),
      publicContractAddress: mContract.trim(),
      treasuryPublicWallet: mWallet.trim(),
      rpcOrWebhookUrl: mRpc.trim(),
      secretEnvRef: mEnvRef.trim().replace(/[^A-Z0-9_]/gi, '_').toUpperCase(),
      plannedTotalSupply: Math.max(1, Math.round(mSupply)),
      estimatedUnitPricePln: Math.max(0, mUnitPrice),
      allocation: { ...mAlloc },
      updatedAt: new Date().toISOString(),
    });
    setFeedback(`${editingModem.ticker}: ${tx(locale, 'modem slot updated.', 'zaktualizowano slot modemu.')}`);
    setEditingModem(null);
  };

  const handleRunAdvisor = async () => {
    if (!advisorPrompt.trim()) return;
    setAdvisorBusy(true);
    setErrorMsg(null);
    try {
      const configuredCount = cryptoModems.filter((m) => m.status !== 'not_deployed').length;
      const context = [
        `Ekosystem: MTC Grupa — 5 podmiotów (${entities.map((e) => e.name).join(', ')}) + 2 aplikacje sportowe (MK AI SPORT / MKS, MTC KROPELKA – Global Sport / KGS).`,
        `Token główny (przed emisją): $MTCtoken. 7 memecoinów: $MTCcoin, $DCDcoin, $MKOcoin, $GDEcoin, $MKScoin, $RECcoin, $KGScoin. Skonfigurowane modemy: ${configuredCount}/${cryptoModems.length}.`,
        `Planowane dropy: ${dropCampaigns.length} (łączna szac. wartość ${dropCampaigns.reduce((s, d) => s + d.estimatedValuePln, 0)} PLN).`,
        `Monitorowane jurysdykcje: ${jurisdictions.map((j) => `${j.code}:${j.status}`).join(', ')}.`,
      ].join('\n');
      const res = await invokeMtcAiAgent({
        agentId: advisorRole,
        locale,
        taskMode: advisorRole,
        useSearchGrounding: advisorGround,
        entityContext: context,
        prompt: advisorPrompt.trim(),
      });
      setAdvisorOutput({
        role: advisorRole,
        model: res.model,
        text: res.text,
        sources: res.sources,
        timestamp: res.timestamp,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setAdvisorBusy(false);
    }
  };

  const handleGenerateDailyClose = async (withAi: boolean) => {
    setCloseBusy(true);
    setErrorMsg(null);
    let aiSummary: string | undefined;
    let aiModel: string | undefined;

    try {
      const prelim = buildDailyCloseSnapshot({
        entities,
        ledgerEntries,
        invoices,
        cryptoModems,
        dropCampaigns,
        jurisdictions,
        globalDocuments,
        businessDocs,
        generatedBy: session.label,
      });

      if (withAi) {
        try {
          const res = await invokeMtcAiAgent({
            agentId: 'mtc_daily_close_ai',
            locale,
            taskMode: 'daily_eod_close',
            useSearchGrounding: true,
            entityContext: prelim.markdownReport.slice(0, 3800),
            prompt:
              'Sporządź zwięzły, konkretny protokół zamknięcia dnia MTC OS (max 250 słów): (1) ocena bilansu 5 podmiotów i 2 ksiąg sportowych (MKS/KGS), (2) status modemów krypto ($MTCtoken + 7 memecoinów) i planowanych dropów ZOO, (3) kluczowe punkty systematyki prawno-podatkowej na start jutrzejszego dnia dla zespołu i zewnętrznych doradców.',
          });
          aiSummary = res.text;
          aiModel = res.model;
        } catch (err) {
          setErrorMsg(
            `${tx(locale, 'Saved deterministic daily balance — AI commentary unavailable:', 'Zapisano kompletny dzienny bilans — komentarz AI chwilowo niedostępny:')} ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      const finalSnap = buildDailyCloseSnapshot({
        entities,
        ledgerEntries,
        invoices,
        cryptoModems,
        dropCampaigns,
        jurisdictions,
        globalDocuments,
        businessDocs,
        generatedBy: withAi && aiSummary ? `${session.label} + MTC DAILY CLOSE AI` : session.label,
        aiExecutiveSummary: aiSummary,
        aiModel,
      });
      onSaveDailyClose(finalSnap);
      setSelectedCloseId(finalSnap.id);
      setFeedback(
        `${tx(locale, 'Daily close generated:', 'Wygenerowano zamknięcie dnia:')} ${finalSnap.dateKey} (${finalSnap.checksum.slice(0, 10)})`,
      );
    } finally {
      setCloseBusy(false);
    }
  };

  const handleConfirmUploadDailyClose = async () => {
    if (!confirmUploadClose) return;
    setUploadBusy(true);
    setErrorMsg(null);
    try {
      const fileName = `MTC_OS_Bilans_Dzienny_${confirmUploadClose.dateKey}_${confirmUploadClose.checksum.slice(0, 6)}.md`;
      const uploaded = await uploadTextFileToDrive({
        name: fileName,
        content: confirmUploadClose.markdownReport,
        mimeType: 'text/markdown; charset=UTF-8',
        folderId: driveConfig.connectedFolderId,
        accessToken: driveAccessToken,
      });
      onMarkDailyCloseExported(
        confirmUploadClose.id,
        uploaded.id,
        uploaded.name,
        uploaded.webViewLink,
      );
      setFeedback(`${tx(locale, 'Synced to Google Drive:', 'Zsynchronizowano z Google Drive:')} ${uploaded.name}`);
      setConfirmUploadClose(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadBusy(false);
    }
  };

  const configuredModems = cryptoModems.filter((m) => m.status !== 'not_deployed').length;
  const activeDrops = dropCampaigns.filter((d) => d.status !== 'cancelled');
  const totalDropsPln = activeDrops.reduce((s, d) => s + d.estimatedValuePln, 0);
  const compliantJur = jurisdictions.filter((j) => j.status === 'compliant').length;
  const reviewDueJur = jurisdictions.filter((j) => j.status !== 'compliant').length;
  const selectedClose =
    dailyCloses.find((c) => c.id === selectedCloseId) ?? dailyCloses[0] ?? null;

  const scopedModems = cryptoModems.filter(
    (m) => entityScope === 'all' || m.entityScope === 'all' || m.entityScope === entityScope,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(
              locale,
              'Crypto Treasury, Token Modems & Global Tax',
              'Krypto, Tokeny ($MTCtoken + 7 Memecoinów) i Podatki',
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              locale,
              'Pre-launch connector slots (no private keys in browser), drop & ZOO foundation planner, international tax/capital AI advisors, and daily balance/regulatory close.',
              'Gotowe modemy podłączeniowe bez kluczy prywatnych, dropy i pule ZOO, agenci podatkowo-prawni i strateg kapitałowy oraz codzienne zamknięcie bilansu.',
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateModule('accounting', 'crypto_modems')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {tx(locale, 'Accounting books', 'Księgowość')}
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('finance')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Landmark className="w-3.5 h-3.5" />
            {tx(locale, 'Funds / Settlements', 'Fundusze i rozliczenia')}
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('drive-vault', 'drive')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
          >
            {tx(locale, 'Google Drive Vault', 'Dysk Google')}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Security & Compliance Banner (flat, crisp, no heavy box) */}
      <div className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
        <Lock className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
        <span>
          {tx(
            locale,
            'Non-custodial safety: Private keys and seed phrases are blocked from UI fields. Connect only public contract addresses and server-side secret references once tokens are audited & deployed. All tax/legal guidance requires licensed specialist sign-off.',
            'Bezpieczeństwo non-custodial: wklejanie kluczy prywatnych i fraz seed jest zablokowane. Modemy przechowują wyłącznie publiczne adresy i nazwy zmiennych serwerowych. Brak automatycznych emisji i przelewów on-chain; analizy podatkowe wspierają weryfikację z licencjonowanym doradcą.',
          )}
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Ecosystem Token Modems', 'Modemy tokenów (1 + 7)')}
          </p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {configuredModems} / {cryptoModems.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            $MTCtoken + 7 memecoinów
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Planned Drops & ZOO Pools', 'Planowane dropy i pule ZOO')}
          </p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(totalDropsPln)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {activeDrops.length} {tx(locale, 'campaigns (draft/manual)', 'kampanii (szkic/ręczne)')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Global Tax Systematics', 'Systematyka prawno-podatkowa')}
          </p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {compliantJur} / {jurisdictions.length}
          </p>
          <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400 tabular-nums">
            {reviewDueJur} {tx(locale, 'review due / update', 'do przeglądu')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Daily Close Snapshots', 'Zapisane bilanse dzienne')}
          </p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {dailyCloses.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
            {dailyCloses[0] ? dailyCloses[0].dateKey : tx(locale, 'Run today', 'Uruchom dziś')}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-900 dark:text-red-200 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {feedback && (
        <div className="px-4 py-2.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-xs text-blue-900 dark:text-blue-200 flex items-center justify-between gap-3">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
        {(
          [
            ['modems', tx(locale, 'Tokens & Modems (8)', 'Tokeny i Modemy (8)'), Coins],
            ['drops', tx(locale, `Drops & ZOO Pools (${dropCampaigns.length})`, `Dropy i Fundacje ZOO (${dropCampaigns.length})`), Gift],
            ['tax_strategy', tx(locale, 'Tax, Accounts & AI Strategists', 'Podatki, Konta i Strateg AI'), Scale],
            ['daily_close', tx(locale, 'Daily Close & Balance Sync', 'Zamknięcie Dnia i Bilans'), CalendarCheck2],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TOKENS & MODEMS (8) */}
      {tab === 'modems' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, '$MTCtoken (Main) + 7 Ecosystem Memecoins', 'Token główny $MTCtoken + 7 Memecoinów MicroTechCorpo')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tx(
                  locale,
                  'Synchronized across Accounting & Funds modules. Configure chain, launchpad, public contract address, and env secret ref after creation.',
                  'Widoczne również w Księgowości i Rozliczeniach/Funduszach. Podepnij adres publiczny kontraktu i nazwę zmiennej serwerowej po utworzeniu tokena/memecoina.',
                )}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5 font-medium"># / Ticker</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Entity / App', 'Podmiot / Aplikacja')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Chain & Platform', 'Sieć / Launchpad')}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Planned Supply', 'Podaż planowana')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Allocation (T/D/Z/L/V)', 'Podział (Sk/Dr/ZOO/Pł/V)')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Contract / Env Ref', 'Kontrakt / Ref. klucza')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Status', 'Status')}</th>
                  <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {scopedModems.map((m) => {
                  const st = MODEM_STATUS_LABELS[m.status];
                  const entLabel =
                    m.appId === 'app-mk-ai-sport'
                      ? 'MK AI SPORT (MKS)'
                      : m.appId === 'app-kropelka-sport'
                        ? 'KROPELKA Global Sport (KGS)'
                        : m.entityScope === 'all'
                          ? 'MicroTechCorpo (Holding)'
                          : entities.find((e) => e.id === m.entityScope)?.name ?? m.entityScope;
                  return (
                    <tr
                      key={m.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                        m.role === 'primary_token' ? 'bg-blue-50/30 dark:bg-blue-950/15' : ''
                      }`}
                    >
                      <td className="py-3 px-5 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                            style={{ backgroundColor: m.accentHex }}
                            aria-hidden="true"
                          />
                          <div>
                            <div className="font-mono font-semibold text-slate-900 dark:text-white">
                              {m.role === 'primary_token' ? '★ ' : `${m.orderIndex}. `}
                              {m.ticker}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {m.displayName}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {entLabel}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-slate-800 dark:text-slate-200">{m.targetChain}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[160px]">
                          {m.launchpadPlatform}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <div>{m.plannedTotalSupply.toLocaleString('pl-PL')}</div>
                        <div className="text-[11px] text-slate-400">
                          ~{m.estimatedUnitPricePln.toFixed(3)} PLN
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {m.allocation.treasuryPct}/{m.allocation.dropsPct}/
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {m.allocation.zooAndNgoPct}
                        </span>
                        /{m.allocation.liquidityPct}/{m.allocation.vestingPct}%
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">
                        <div className="text-slate-700 dark:text-slate-200 truncate max-w-[140px]">
                          {m.publicContractAddress || '— (nie wdrożony)'}
                        </div>
                        <div className="text-slate-400">{m.secretEnvRef}</div>
                      </td>
                      <td className={`py-3 px-3 whitespace-nowrap ${st.cls}`}>
                        {locale === 'pl' ? st.pl : st.en}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => openEditModem(m)}
                              className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              <Edit3 className="w-3 h-3" />
                              {tx(locale, 'Configure', 'Modem')}
                            </button>
                          )}
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => {
                                const samplePln = Math.max(
                                  1000,
                                  Math.round(
                                    (m.plannedTotalSupply * m.allocation.zooAndNgoPct * m.estimatedUnitPricePln) /
                                      10000,
                                  ),
                                );
                                onPostModemValuationDraft(
                                  m,
                                  samplePln,
                                  `Pozabilansowy szkic rezerwy/wyceny ${m.ticker} (przed emisją — wymaga zatwierdzenia księgowego)`,
                                );
                                setFeedback(
                                  `${m.ticker}: ${tx(locale, 'draft valuation posted to Accounting.', 'dodano szkic wyceny w Księgowości.')}`,
                                );
                              }}
                              className="text-slate-600 dark:text-slate-300 hover:underline"
                              title={tx(locale, 'Post draft accounting memo entry', 'Dodaj szkic zapisu do księgowości')}
                            >
                              {tx(locale, '+ Ledger', '+ Księga')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: DROPS & ZOO/NGO POOLS */}
      {tab === 'drops' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Token Drops, Airdrops & ZOO/Foundation Allocations', 'Zarządzanie dropami i pulami dla ogrodów ZOO / fundacji')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tx(
                  locale,
                  'Every drop campaign requires Mecenas AI + Tax check and explicit RBAC approval. No tokens are distributed automatically on-chain.',
                  'Każda kampania dropu wymaga przeglądu Mecenas AI, weryfikacji podatkowej i ręcznej autoryzacji RBAC. Brak automatycznych wypłat on-chain.',
                )}
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => setShowAddDrop(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {tx(locale, 'New drop campaign', 'Nowy drop / pula')}
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5 font-medium">{tx(locale, 'Campaign', 'Kampania')}</th>
                  <th className="py-2.5 px-3 font-medium">Ticker</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Beneficiary', 'Odbiorcy')}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Tokens / Est. PLN', 'Tokeny / Szac. PLN')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Mecenas / Tax', 'Mecenas / Podatki')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Status', 'Status')}</th>
                  <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {dropCampaigns.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-5">
                      <div className="font-mono text-[11px] text-slate-400">
                        {d.code} · {d.scheduledDate}
                      </div>
                      <div className="font-medium text-slate-900 dark:text-white">{d.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[300px]">
                        {d.jurisdictionScope}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {d.assetTicker}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      <div>{locale === 'pl' ? BENEFICIARY_LABELS[d.beneficiaryType].pl : BENEFICIARY_LABELS[d.beneficiaryType].en}</div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {d.recipientCount} {tx(locale, 'recipients', 'odbiorców')}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="text-slate-900 dark:text-white">
                        {d.totalTokens.toLocaleString('pl-PL')}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatPln(d.estimatedValuePln)}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">
                      <div
                        className={
                          d.mecenasStatus === 'passed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : d.mecenasStatus === 'blocked'
                              ? 'text-red-700 dark:text-red-400 font-semibold'
                              : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        Mecenas: {d.mecenasStatus.toUpperCase()}
                      </div>
                      <div
                        className={
                          d.taxStatus === 'reviewed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400'
                        }
                      >
                        Tax: {d.taxStatus.toUpperCase()}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={
                          d.status === 'scheduled_manual'
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : d.status === 'cancelled'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-600 dark:text-slate-300'
                        }
                      >
                        {d.status === 'scheduled_manual'
                          ? tx(locale, 'Authorized (manual)', 'Zatwierdzony (ręczny)')
                          : d.status === 'awaiting_approval'
                            ? tx(locale, 'Awaiting approval', 'Do akceptacji')
                            : d.status === 'cancelled'
                              ? tx(locale, 'Cancelled', 'Anulowany')
                              : tx(locale, 'Draft', 'Szkic')}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2.5">
                        {canWrite && d.mecenasStatus !== 'passed' && d.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDropCampaign(d.id, {
                                mecenasStatus: 'passed',
                                status: 'awaiting_approval',
                              })
                            }
                            className="text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            Mecenas OK
                          </button>
                        )}
                        {canWrite && d.taxStatus !== 'reviewed' && d.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => onUpdateDropCampaign(d.id, { taxStatus: 'reviewed' })}
                            className="text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            Tax OK
                          </button>
                        )}
                        {canApprove &&
                          d.status !== 'scheduled_manual' &&
                          d.status !== 'cancelled' && (
                            <button
                              type="button"
                              disabled={d.mecenasStatus === 'blocked' || d.taxStatus !== 'reviewed'}
                              onClick={() => onAuthorizeDropCampaign(d.id)}
                              className="font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-40 disabled:no-underline"
                              title={
                                d.taxStatus !== 'reviewed'
                                  ? 'Wymagana weryfikacja Tax OK przed zatwierdzeniem'
                                  : 'Autoryzuj do ręcznej realizacji po emisji'
                              }
                            >
                              {tx(locale, 'Authorize', 'Zatwierdź')}
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: GLOBAL TAX, ACCOUNTS & AI STRATEGISTS */}
      {tab === 'tax_strategy' && (
        <div className="space-y-6">
          {/* AI Advisor Panel */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Crypto Tax, Capital & Regulatory AI Council', 'Zespół Agentów: Podatki Krypto, Strateg Kapitałowy i Prawo Globalne')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    locale,
                    '100% legal & transparent jurisdictional research. Outputs prepare briefs for licensed external tax advisors and lawyers.',
                    'Wyłącznie legalne, transparentne struktury (MiCA, DAC8, AML/KYC, CFC). Wyniki służą do weryfikacji z zewnętrznymi licencjonowanymi specjalistami.',
                  )}
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={advisorGround}
                  onChange={(e) => setAdvisorGround(e.target.checked)}
                />
                <Globe className="w-3.5 h-3.5" />
                Google Search
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {ADVISOR_AGENTS.map((ag) => {
                const active = advisorRole === ag.id;
                return (
                  <button
                    key={ag.id}
                    type="button"
                    onClick={() => {
                      setAdvisorRole(ag.id);
                      setAdvisorPrompt(ag.presetPl);
                    }}
                    className={`p-3 rounded-md border text-left transition-colors text-xs ${
                      active
                        ? 'border-blue-700 bg-blue-50/70 dark:bg-blue-950/30 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="font-mono font-semibold text-[11px]">{ag.name}</div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {locale === 'pl' ? ag.descPl : ag.descEn}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <textarea
                rows={3}
                value={advisorPrompt}
                onChange={(e) => setAdvisorPrompt(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={advisorBusy || !advisorPrompt.trim()}
                  onClick={() => void handleRunAdvisor()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {advisorBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {tx(locale, 'Run selected advisor AI', 'Uruchom analizę agenta')}
                </button>
              </div>
            </div>

            {advisorOutput && (
              <div className="p-4 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  <span>
                    {advisorOutput.role} · {advisorOutput.model} · {formatShortTime(advisorOutput.timestamp)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        `MTC_${advisorOutput.role}_${new Date().toISOString().slice(0, 10)}.md`,
                        advisorOutput.text,
                        'text/markdown;charset=utf-8',
                      )
                    }
                    className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    <Download className="w-3 h-3" />
                    .md
                  </button>
                </div>
                <div className="whitespace-pre-wrap text-slate-800 dark:text-slate-200 leading-relaxed max-h-96 overflow-y-auto">
                  {advisorOutput.text}
                </div>
                {advisorOutput.sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 text-[11px]">
                    {advisorOutput.sources.map((s) => (
                      <a
                        key={s.uri}
                        href={s.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        {s.title}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 8-Jurisdiction Systematics Matrix */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Daily Global Legal-Tax-Account Systematics (8)', 'Codzienna Systematyka Prawno-Finansowo-Podatkowa (8 jurysdykcji)')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    locale,
                    'Updated daily for global compliance across banking/EMI accounts, drops, ZOO donations, and crypto taxation.',
                    'Rejestr do codziennej aktualizacji na koniec dnia, aby rozpoczynać każdy dzień w zgodzie z prawem międzynarodowym i wymogami księgowymi.',
                  )}
                </p>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    onMarkAllJurisdictionsVerifiedToday();
                    setFeedback(
                      tx(
                        locale,
                        'Daily review date updated across all jurisdictions.',
                        'Zaktualizowano dzisiejszą datę przeglądu wszystkich jurysdykcji.',
                      ),
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {tx(locale, 'Stamp today’s review', 'Zatwierdź dzisiejszy przegląd')}
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {jurisdictions.map((j) => (
                <div key={j.id} className="p-5 space-y-2.5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {j.code}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {j.countryOrBloc}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {j.authority}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={`text-[11px] font-medium ${
                          j.accountReadiness === 'recommended'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : j.accountReadiness === 'restricted'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-blue-700 dark:text-blue-400'
                        }`}
                      >
                        {j.accountReadiness === 'recommended'
                          ? tx(locale, 'Accounts: Recommended', 'Konta: Rekomendowane')
                          : j.accountReadiness === 'restricted'
                            ? tx(locale, 'Restricted (geo-block retail)', 'Ograniczone (geo-block)')
                            : tx(locale, 'Active monitoring', 'Monitoring')}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {tx(locale, 'Checked:', 'Przegląd:')} {j.lastVerifiedAt} → {j.nextReviewDate}
                      </span>
                      {canWrite ? (
                        <select
                          value={j.status}
                          onChange={(e) =>
                            onUpdateJurisdiction(j.id, {
                              status: e.target.value as JurisdictionRuleRecord['status'],
                              lastVerifiedAt: new Date().toISOString().slice(0, 10),
                            })
                          }
                          className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                        >
                          <option value="compliant">COMPLIANT</option>
                          <option value="review_due">REVIEW_DUE</option>
                          <option value="update_detected">UPDATE_DETECTED</option>
                        </select>
                      ) : (
                        <span className="font-mono text-[11px]">{j.status.toUpperCase()}</span>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    <strong>{tx(locale, 'Regime:', 'Ramy prawne:')}</strong> {j.cryptoRegime}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100 mb-0.5">
                        {tx(locale, 'Crypto Taxation', 'Podatki krypto')}
                      </div>
                      {locale === 'pl' ? j.taxSummaryPl : j.taxSummaryEn}
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100 mb-0.5">
                        {tx(locale, 'ZOO & Foundation Transfers', 'Darowizny ZOO / fundacje')}
                      </div>
                      {locale === 'pl' ? j.zooDonationRulePl : j.zooDonationRuleEn}
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100 mb-0.5">
                        {tx(locale, 'Accounts & Rails', 'Konta i rozliczenia')}
                      </div>
                      {locale === 'pl' ? j.accountOptionPl : j.accountOptionEn}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: DAILY CLOSE & BALANCE SYNC */}
      {tab === 'daily_close' && (
        <div className="space-y-5">
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'End-of-Day Consolidated Balance & Legal Close', 'Codzienne Zamknięcie Bilansu, Krypto i Systematyki Prawnej')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
                {tx(
                  locale,
                  'Aggregates all 5 entity ledgers, both automated double-entry Sport app balance sheets (MKS/KGS), VAT, 8 crypto token modems, planned drops, Mecenas AI queue, and global legal-tax systematics into a checksummed packet ready for Google Drive and external specialists.',
                  'Łączy księgi 5 podmiotów, oba automatyczne bilanse aplikacji sportowych (MKS/KGS), VAT, 8 modemów krypto, planowane dropy, kolejkę Mecenas AI oraz systematykę 8 jurysdykcji w jeden pakiet z sumą kontrolną SHA-256 gotowy do synchronizacji z Google Drive i konsultacji ze specjalistami.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={closeBusy}
                onClick={() => void handleGenerateDailyClose(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <CalendarCheck2 className="w-3.5 h-3.5" />
                {tx(locale, 'Generate balance close', 'Wygeneruj bilans dnia')}
              </button>
              <button
                type="button"
                disabled={closeBusy}
                onClick={() => void handleGenerateDailyClose(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                {closeBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {tx(locale, 'Close + AI briefing', 'Zamknięcie dnia + AI')}
              </button>
            </div>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
            <aside className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white">
                {tx(locale, `Close History (${dailyCloses.length})`, `Historia zamknięć (${dailyCloses.length})`)}
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[480px] overflow-y-auto text-xs">
                {dailyCloses.length === 0 ? (
                  <div className="p-6 text-center text-slate-500 dark:text-slate-400">
                    {tx(
                      locale,
                      'No snapshots yet. Click “Generate balance close” to create today’s verified report.',
                      'Brak zapisanych zamknięć. Kliknij „Wygeneruj bilans dnia”, aby utworzyć dzisiejszy raport.',
                    )}
                  </div>
                ) : (
                  dailyCloses.map((c) => {
                    const active = selectedClose?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCloseId(c.id)}
                        className={`w-full px-4 py-3 text-left ${
                          active
                            ? 'bg-blue-50/70 dark:bg-blue-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono font-semibold text-slate-900 dark:text-white">
                          <span>{c.dateKey}</span>
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            {c.balancedAppBooks}/{c.appBookCount} OK
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center justify-between">
                          <span>#{c.checksum.slice(0, 10)}</span>
                          <span>{c.exportedDriveName ? 'Drive ✓' : 'Lokalny'}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            <section className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
              {selectedClose ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        SHA-256 checksum: {selectedClose.checksum}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {tx(locale, 'Daily Close Packet', 'Pakiet Zamknięcia Dnia')} · {selectedClose.dateKey}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          downloadFile(
                            `MTC_OS_Bilans_${selectedClose.dateKey}.md`,
                            selectedClose.markdownReport,
                            'text/markdown;charset=utf-8',
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        .md
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadFile(
                            `MTC_OS_Bilans_${selectedClose.dateKey}.json`,
                            JSON.stringify(selectedClose, null, 2),
                            'application/json;charset=utf-8',
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        .json
                      </button>
                      {driveAccessToken ? (
                        <button
                          type="button"
                          onClick={() => setConfirmUploadClose(selectedClose)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {tx(locale, 'Export to Drive', 'Wyślij na Drive')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigateModule('drive-vault', 'drive')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          {tx(locale, 'Connect Drive', 'Połącz Drive')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded border border-slate-200 dark:border-slate-800">
                      <div className="text-slate-500 dark:text-slate-400">Przychód netto</div>
                      <div className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatPln(selectedClose.totalRevenueNetPln)}
                      </div>
                    </div>
                    <div className="p-3 rounded border border-slate-200 dark:border-slate-800">
                      <div className="text-slate-500 dark:text-slate-400">Koszty netto</div>
                      <div className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatPln(selectedClose.totalCostsNetPln)}
                      </div>
                    </div>
                    <div className="p-3 rounded border border-slate-200 dark:border-slate-800">
                      <div className="text-slate-500 dark:text-slate-400">Aktywa Sport (MKS+KGS)</div>
                      <div className="mt-1 font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatPln(selectedClose.totalSportAssetsPln)}
                      </div>
                    </div>
                    <div className="p-3 rounded border border-slate-200 dark:border-slate-800">
                      <div className="text-slate-500 dark:text-slate-400">Jurysdykcje OK</div>
                      <div className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {selectedClose.jurisdictionsCompliant}/{selectedClose.jurisdictionsTotal}
                      </div>
                    </div>
                  </div>

                  {selectedClose.exportedDriveName && (
                    <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Zarchiwizowano na Google Drive: {selectedClose.exportedDriveName}</span>
                    </div>
                  )}

                  <pre className="p-4 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-200 overflow-x-auto max-h-[420px] overflow-y-auto whitespace-pre-wrap">
                    {selectedClose.markdownReport}
                  </pre>
                </>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    locale,
                    'Generate today’s daily close snapshot to inspect the full report and sync it to Google Drive.',
                    'Wygeneruj dzisiejsze zamknięcie dnia, aby zobaczyć pełny bilans oraz wysłać go na Dysk Google.',
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* EDIT MODEM CONNECTOR SLOT MODAL */}
      {editingModem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveModem}
            className="w-full max-w-xl rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[11px] text-slate-400">
                  {editingModem.role === 'primary_token' ? 'TOKEN GŁÓWNY' : `MEMECOIN #${editingModem.orderIndex}`}
                </div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {editingModem.ticker} — {editingModem.displayName}
                </h2>
              </div>
              <button type="button" onClick={() => setEditingModem(null)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {modemKeyWarning && (
              <div className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{modemKeyWarning}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Status modemu</span>
                <select
                  value={mStatus}
                  onChange={(e) => setMStatus(e.target.value as CryptoModemStatus)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="not_deployed">Przed emisją (slot)</option>
                  <option value="slot_configured">Modem skonfigurowany</option>
                  <option value="testnet">Testnet / Audyt</option>
                  <option value="mainnet_ready">Mainnet (gotowy)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Sieć docelowa</span>
                <input
                  type="text"
                  value={mChain}
                  onChange={(e) => setMChain(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-slate-500 dark:text-slate-400">Platforma / Launchpad</span>
                <input
                  type="text"
                  value={mPlatform}
                  onChange={(e) => setMPlatform(e.target.value)}
                  placeholder="np. OpenZeppelin + Safe Multisig / Thirdweb / Pump.fun"
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-slate-500 dark:text-slate-400">
                  Publiczny adres kontraktu (po utworzeniu — NIGDY klucz prywatny!)
                </span>
                <input
                  type="text"
                  value={mContract}
                  onChange={(e) => setMContract(e.target.value)}
                  placeholder="0x... (40 znaków hex) lub publiczny adres SPL"
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-slate-500 dark:text-slate-400">
                  Publiczny portfel skarbcowy (Multisig / Safe — odczyt księgowy)
                </span>
                <input
                  type="text"
                  value={mWallet}
                  onChange={(e) => setMWallet(e.target.value)}
                  placeholder="0x... lub adres publiczny skarbcowy"
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400">
                  Nazwa zmiennej serwerowej klucza (Settings &gt; Secrets)
                </span>
                <input
                  type="text"
                  value={mEnvRef}
                  onChange={(e) => setMEnvRef(e.target.value)}
                  placeholder="MTC_TOKEN_API_REF"
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Endpoint RPC / Webhook URL</span>
                <input
                  type="text"
                  value={mRpc}
                  onChange={(e) => setMRpc(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Planowana podaż całkowita</span>
                <input
                  type="number"
                  min={1}
                  value={mSupply}
                  onChange={(e) => setMSupply(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Szac. cena jednostkowa (PLN)</span>
                <input
                  type="number"
                  min={0}
                  step="0.001"
                  value={mUnitPrice}
                  onChange={(e) => setMUnitPrice(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono tabular-nums"
                />
              </label>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 font-medium">
                <span>Alokacja tokenów (%) — suma musi wynosić 100%</span>
                <span className="font-mono tabular-nums">
                  {mAlloc.treasuryPct +
                    mAlloc.dropsPct +
                    mAlloc.zooAndNgoPct +
                    mAlloc.liquidityPct +
                    mAlloc.vestingPct}
                  %
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {(
                  [
                    ['treasuryPct', 'Skarb'],
                    ['dropsPct', 'Dropy'],
                    ['zooAndNgoPct', 'ZOO/NGO'],
                    ['liquidityPct', 'Płynność'],
                    ['vestingPct', 'Vesting'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="space-y-1">
                    <span className="text-[10px] text-slate-500">{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={mAlloc[key]}
                      onChange={(e) =>
                        setMAlloc((prev) => ({
                          ...prev,
                          [key]: Math.max(0, Math.min(100, Number(e.target.value))),
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingModem(null)}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Anuluj
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800"
              >
                Zapisz slot modemu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* NEW DROP CAMPAIGN MODAL */}
      {showAddDrop && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!dTitle.trim()) return;
              const asset = cryptoModems.find((m) => m.id === dAssetId) ?? cryptoModems[0];
              onAddDropCampaign({
                assetId: asset.id,
                assetTicker: asset.ticker,
                title: dTitle.trim(),
                beneficiaryType: dBeneficiary,
                targetEntityId: asset.entityScope,
                appId: asset.appId,
                recipientCount: Math.max(1, Math.round(dRecipients)),
                totalTokens: Math.max(1, Math.round(dTokens)),
                estimatedValuePln: Math.max(0, dValuePln),
                scheduledDate: dDate,
                jurisdictionScope: dJurisdiction.trim(),
                mecenasStatus: 'pending',
                taxStatus: 'pending',
                status: 'draft',
                notes: dNotes.trim(),
              });
              setDTitle('');
              setDNotes('');
              setShowAddDrop(false);
              setFeedback(tx(locale, 'Drop campaign draft added.', 'Dodano szkic kampanii dropu.'));
            }}
            className="w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5 text-xs shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Nowa kampania dropu / pula ZOO i fundacji (szkic)
              </h2>
              <button type="button" onClick={() => setShowAddDrop(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={dAssetId}
                onChange={(e) => setDAssetId(e.target.value)}
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              >
                {cryptoModems.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.ticker} ({m.displayName})
                  </option>
                ))}
              </select>
              <select
                value={dBeneficiary}
                onChange={(e) => setDBeneficiary(e.target.value as DropBeneficiaryType)}
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {(Object.keys(BENEFICIARY_LABELS) as DropBeneficiaryType[]).map((k) => (
                  <option key={k} value={k}>
                    {BENEFICIARY_LABELS[k].pl}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              type="text"
              value={dTitle}
              onChange={(e) => setDTitle(e.target.value)}
              placeholder="Nazwa kampanii (np. Drop opiekunów krokodyli Q2)"
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-500">Odbiorcy</span>
                <input
                  type="number"
                  min={1}
                  value={dRecipients}
                  onChange={(e) => setDRecipients(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Liczba tokenów</span>
                <input
                  type="number"
                  min={1}
                  value={dTokens}
                  onChange={(e) => setDTokens(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Szac. PLN</span>
                <input
                  type="number"
                  min={0}
                  value={dValuePln}
                  onChange={(e) => setDValuePln(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                value={dDate}
                onChange={(e) => setDDate(e.target.value)}
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
              <input
                type="text"
                value={dJurisdiction}
                onChange={(e) => setDJurisdiction(e.target.value)}
                placeholder="Zakres jurysdykcji"
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <textarea
              rows={2}
              value={dNotes}
              onChange={(e) => setDNotes(e.target.value)}
              placeholder="Notatki prawno-podatkowe / wymóg umowy darowizny ZOO…"
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddDrop(false)}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Anuluj
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800"
              >
                Zapisz szkic dropu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EXPLICIT CONFIRMATION MODAL FOR GOOGLE DRIVE DAILY CLOSE UPLOAD */}
      {confirmUploadClose && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs shadow-xl">
            <div className="flex items-start gap-2.5">
              <Upload className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Potwierdź eksport bilansu dziennego do Google Drive
                </h2>
                <p className="text-slate-600 dark:text-slate-300">
                  Czy zapisać plik{' '}
                  <span className="font-mono">
                    MTC_OS_Bilans_Dzienny_{confirmUploadClose.dateKey}_{confirmUploadClose.checksum.slice(0, 6)}.md
                  </span>{' '}
                  w folderze „{driveConfig.connectedFolderName || 'Mój Dysk'}” na Twoim Dysku Google?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={uploadBusy}
                onClick={() => setConfirmUploadClose(null)}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={uploadBusy}
                onClick={() => void handleConfirmUploadDailyClose()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-50"
              >
                {uploadBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Potwierdź i wyślij
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Shared helper returning the EntityId to book a modem valuation draft under (keeps Firestore rules valid). */
export function resolveModemLedgerEntityId(modem: CryptoAssetModem): EntityId {
  return modem.entityScope === 'all' ? 'dillocrocodillo' : modem.entityScope;
}
