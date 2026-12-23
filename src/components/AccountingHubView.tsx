import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  ArrowUpRight,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { invokeMtcAiAgent } from '../lib/aiClient';
import {
  APP_LEDGER_BOOKS,
  computeAppBalanceSheet,
  formatAppBalanceMarkdown,
} from '../lib/appBalanceEngine';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  CryptoAssetModem,
  EntityDefinition,
  EntityId,
  EntityScope,
  EntitySettlementRule,
  GuardianCertificate,
  IntercompanySettlement,
  InvoiceRecord,
  LedgerEntry,
  LedgerEntryType,
  Locale,
  ModuleId,
  OrderRecord,
  TokenDropCampaign,
} from '../types/mtc';

export type AccountingTab =
  | 'ledgers'
  | 'app_balances'
  | 'crypto_modems'
  | 'invoices'
  | 'intercompany'
  | 'rules'
  | 'reports'
  | 'ai';

interface AccountingHubViewProps {
  locale: Locale;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  orders: OrderRecord[];
  certificates: GuardianCertificate[];
  ledgerEntries: LedgerEntry[];
  invoices: InvoiceRecord[];
  intercompany: IntercompanySettlement[];
  settlementRules: EntitySettlementRule[];
  onAddLedgerEntry: (
    entry: Omit<LedgerEntry, 'id' | 'entryNumber' | 'status' | 'approvedBy' | 'approvedAt' | 'checksum' | 'createdAt'>,
  ) => void;
  onApproveLedgerEntry: (id: string) => void;
  onRejectLedgerEntry: (id: string) => void;
  onAutoSyncOrdersAndCerts: () => number;
  onImportCsvEntries: (
    entries: Omit<
      LedgerEntry,
      'id' | 'entryNumber' | 'status' | 'approvedBy' | 'approvedAt' | 'checksum' | 'createdAt'
    >[],
  ) => void;
  onAddInvoice: (
    inv: Omit<InvoiceRecord, 'id' | 'status' | 'approvedBy' | 'approvedAt' | 'ksefStatus'>,
  ) => void;
  onApproveInvoice: (id: string) => void;
  onMarkInvoicePaidRecorded: (id: string) => void;
  onAddIntercompany: (
    item: Omit<IntercompanySettlement, 'id' | 'refCode' | 'status' | 'authorizedBy' | 'authorizedAt' | 'createdAt'>,
  ) => void;
  onAuthorizeIntercompany: (id: string) => void;
  onUpdateSettlementRule: (entityId: EntityId, patch: Partial<EntitySettlementRule>) => void;
  initialTab?: AccountingTab;
  initialBook?: string;
  cryptoModems?: CryptoAssetModem[];
  dropCampaigns?: TokenDropCampaign[];
  onPostModemValuationDraft?: (modem: CryptoAssetModem, amountPln: number, note: string) => void;
  onNavigateModule?: (moduleId: ModuleId, subTab?: string) => void;
}

const ENTRY_TYPE_LABELS: Record<LedgerEntryType, { pl: string; en: string }> = {
  revenue: { pl: 'Przychód', en: 'Revenue' },
  cost: { pl: 'Koszt', en: 'Cost' },
  tax_vat: { pl: 'Rozliczenie VAT', en: 'VAT Tax' },
  receivable: { pl: 'Należność', en: 'Receivable' },
  payable: { pl: 'Zobowiązanie', en: 'Payable' },
  intercompany: { pl: 'Między podmiotami', en: 'Intercompany' },
  conservation_share: { pl: 'Udział ZOO / Ochrona', en: 'ZOO Share' },
};

const IC_CATEGORY_LABELS: Record<IntercompanySettlement['category'], { pl: string; en: string }> = {
  shared_logistics: { pl: 'Logistyka / MK Express', en: 'Shared Logistics' },
  sewing_production: { pl: 'Produkcja szwalni', en: 'Sewing Production' },
  platform_license: { pl: 'Licencja platformy', en: 'Platform License' },
  ip_royalty: { pl: 'Prawa IP / marka', en: 'IP Royalty' },
  component_supply: { pl: 'Dostawa komponentów', en: 'Component Supply' },
};

export function AccountingHubView({
  locale,
  session,
  entityScope,
  entities,
  orders,
  certificates,
  ledgerEntries,
  invoices,
  intercompany,
  settlementRules,
  onAddLedgerEntry,
  onApproveLedgerEntry,
  onRejectLedgerEntry,
  onAutoSyncOrdersAndCerts,
  onImportCsvEntries,
  onAddInvoice,
  onApproveInvoice,
  onMarkInvoicePaidRecorded,
  onAddIntercompany,
  onAuthorizeIntercompany,
  onUpdateSettlementRule,
  initialTab = 'ledgers',
  initialBook,
  cryptoModems = [],
  dropCampaigns = [],
  onPostModemValuationDraft,
  onNavigateModule,
}: AccountingHubViewProps) {
  const [tab, setTab] = useState<AccountingTab>(initialTab);
  const [bookFilter, setBookFilter] = useState<string>(initialBook ?? entityScope);
  const [typeFilter, setTypeFilter] = useState<'all' | LedgerEntryType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [authChecked, setAuthChecked] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Manual entry modal
  const [showAddEntry, setShowAddEntry] = useState(false);
  const [neEntity, setNeEntity] = useState<EntityId>(entityScope === 'all' ? 'dillocrocodillo' : entityScope);
  const [neAppId, setNeAppId] = useState<string>('');
  const [neDate, setNeDate] = useState('2026-12-08');
  const [neType, setNeType] = useState<LedgerEntryType>('revenue');
  const [neCounterparty, setNeCounterparty] = useState('');
  const [neNip, setNeNip] = useState('');
  const [neDocRef, setNeDocRef] = useState('');
  const [neDesc, setNeDesc] = useState('');
  const [neNet, setNeNet] = useState(1000);
  const [neVatPct, setNeVatPct] = useState(23);
  const [neDebit, setNeDebit] = useState('201');
  const [neCredit, setNeCredit] = useState('701');

  // New invoice modal
  const [showAddInv, setShowAddInv] = useState(false);
  const [niEntity, setNiEntity] = useState<EntityId>(entityScope === 'all' ? 'ghost-drive' : entityScope);
  const [niNo, setNiNo] = useState('FV/MTC/2026/12/099');
  const [niDir, setNiDir] = useState<InvoiceRecord['direction']>('sales');
  const [niCp, setNiCp] = useState('');
  const [niNip, setNiNip] = useState('');
  const [niNet, setNiNet] = useState(5000);
  const [niVatPct, setNiVatPct] = useState(23);
  const [niDue, setNiDue] = useState('2026-12-22');
  const [niMethod, setNiMethod] = useState<InvoiceRecord['paymentMethod']>('bank_transfer');

  // New intercompany modal
  const [showAddIc, setShowAddIc] = useState(false);
  const [icFrom, setIcFrom] = useState<EntityId>('dillocrocodillo');
  const [icTo, setIcTo] = useState<EntityId>('ghost-drive');
  const [icCat, setIcCat] = useState<IntercompanySettlement['category']>('shared_logistics');
  const [icAmount, setIcAmount] = useState(1800);
  const [icDesc, setIcDesc] = useState('');

  // Accounting AI agent
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const activeAppBookId =
    entityScope === 'all' || entityScope === 'mikro-kropelka'
      ? bookFilter.startsWith('app:')
        ? bookFilter.slice(4)
        : null
      : null;
  const effectiveScope: EntityScope =
    entityScope !== 'all'
      ? entityScope
      : activeAppBookId
        ? 'mikro-kropelka'
        : (bookFilter as EntityScope);

  const canWrite = hasModulePermission(session, 'accounting', 'write') || hasModulePermission(session, 'finance', 'write');
  const canApprove = hasModulePermission(session, 'accounting', 'approve') || hasModulePermission(session, 'finance', 'approve');
  const entityName = (id: EntityId) => entities.find((e) => e.id === id)?.name ?? id;

  const appBalanceSheets = useMemo(
    () => APP_LEDGER_BOOKS.map((book) => computeAppBalanceSheet(book, ledgerEntries, invoices)),
    [ledgerEntries, invoices],
  );

  const scopedEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ledgerEntries.filter((e) => {
      if (activeAppBookId) {
        if (e.appId !== activeAppBookId) return false;
      } else if (effectiveScope !== 'all' && e.entityId !== effectiveScope) {
        return false;
      }
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (q) {
        return (
          e.entryNumber.toLowerCase().includes(q) ||
          e.counterparty.toLowerCase().includes(q) ||
          e.documentRef.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [ledgerEntries, activeAppBookId, effectiveScope, typeFilter, searchQuery]);

  const scopedInvoices = useMemo(
    () =>
      invoices.filter((i) =>
        activeAppBookId
          ? i.appId === activeAppBookId
          : effectiveScope === 'all' || i.entityId === effectiveScope,
      ),
    [invoices, activeAppBookId, effectiveScope],
  );

  const scopedIntercompany = useMemo(
    () =>
      intercompany.filter(
        (ic) => effectiveScope === 'all' || ic.fromEntityId === effectiveScope || ic.toEntityId === effectiveScope,
      ),
    [intercompany, effectiveScope],
  );

  const scopedRules = useMemo(
    () => settlementRules.filter((r) => effectiveScope === 'all' || r.entityId === effectiveScope),
    [settlementRules, effectiveScope],
  );

  // KPI calculations (strictly excluding rejected)
  const kpis = useMemo(() => {
    const active = scopedEntries.filter((e) => e.status !== 'rejected');
    const revenueNet = active
      .filter((e) => e.type === 'revenue' || e.type === 'receivable')
      .reduce((s, e) => s + e.netPln, 0);
    const costsNet = active
      .filter((e) => e.type === 'cost' || e.type === 'payable' || e.type === 'conservation_share')
      .reduce((s, e) => s + e.netPln, 0);
    const vatOutput = active
      .filter((e) => e.type === 'revenue' || e.type === 'receivable')
      .reduce((s, e) => s + e.vatPln, 0);
    const vatInput = active
      .filter((e) => e.type === 'cost' || e.type === 'payable')
      .reduce((s, e) => s + e.vatPln, 0);
    const pendingApprovals =
      active.filter((e) => e.status === 'draft').length +
      scopedInvoices.filter((i) => i.status === 'draft' || i.status === 'awaiting_approval').length +
      scopedIntercompany.filter((ic) => ic.status === 'draft' || ic.status === 'awaiting_dual_approval').length;
    return {
      revenueNet,
      costsNet,
      operatingNet: revenueNet - costsNet,
      vatBalance: vatOutput - vatInput,
      pendingApprovals,
    };
  }, [scopedEntries, scopedInvoices, scopedIntercompany]);

  // Automated data integrity audit
  const integrityChecks = useMemo(() => {
    const docCounts = new Map<string, number>();
    let missingAccounts = 0;
    let vatMathMismatch = 0;
    let missingNip = 0;

    for (const e of scopedEntries) {
      if (e.status === 'rejected') continue;
      const key = `${e.entityId}::${e.documentRef.trim().toUpperCase()}`;
      docCounts.set(key, (docCounts.get(key) ?? 0) + 1);
      if (!e.accountDebit.trim() || !e.accountCredit.trim() || e.accountDebit === e.accountCredit) {
        missingAccounts += 1;
      }
      const expectedGross = Number((e.netPln + e.vatPln).toFixed(2));
      if (Math.abs(expectedGross - e.grossPln) > 0.05) {
        vatMathMismatch += 1;
      }
      if (!e.counterpartyNip || e.counterpartyNip.replace(/[^0-9A-Z]/gi, '').length < 8) {
        missingNip += 1;
      }
    }
    const duplicates = [...docCounts.values()].filter((c) => c > 1).length;
    return {
      duplicates,
      missingAccounts,
      vatMathMismatch,
      missingNip,
      allClean: duplicates === 0 && missingAccounts === 0 && vatMathMismatch === 0 && missingNip === 0,
    };
  }, [scopedEntries]);

  // Per-entity P&L report rows
  const pnlByEntity = useMemo(() => {
    const list = effectiveScope === 'all' ? entities : entities.filter((e) => e.id === effectiveScope);
    return list.map((ent) => {
      const rows = ledgerEntries.filter((l) => l.entityId === ent.id && l.status !== 'rejected');
      const rev = rows
        .filter((r) => r.type === 'revenue' || r.type === 'receivable')
        .reduce((s, r) => s + r.netPln, 0);
      const cost = rows
        .filter((r) => r.type === 'cost' || r.type === 'payable' || r.type === 'conservation_share')
        .reduce((s, r) => s + r.netPln, 0);
      const vatOut = rows
        .filter((r) => r.type === 'revenue' || r.type === 'receivable')
        .reduce((s, r) => s + r.vatPln, 0);
      const vatIn = rows
        .filter((r) => r.type === 'cost' || r.type === 'payable')
        .reduce((s, r) => s + r.vatPln, 0);
      const marginPct = rev > 0 ? ((rev - cost) / rev) * 100 : 0;
      const drafts = rows.filter((r) => r.status === 'draft').length;
      return {
        entity: ent,
        count: rows.length,
        rev,
        cost,
        net: rev - cost,
        vatDue: vatOut - vatIn,
        marginPct,
        drafts,
      };
    });
  }, [entities, ledgerEntries, effectiveScope]);

  const unpostedCount = useMemo(() => {
    const existingIds = new Set(ledgerEntries.map((l) => l.sourceRecordId).filter(Boolean));
    const ordCount = orders.filter((o) => !existingIds.has(o.id)).length;
    const certCount = certificates.filter((c) => !existingIds.has(c.id)).length;
    return ordCount + certCount;
  }, [ledgerEntries, orders, certificates]);

  const handleExportCsv = () => {
    const headers = [
      'entryNumber',
      'entityId',
      'date',
      'type',
      'accountDebit',
      'accountCredit',
      'counterparty',
      'counterpartyNip',
      'documentRef',
      'description',
      'netPln',
      'vatRatePct',
      'vatPln',
      'grossPln',
      'status',
    ];
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(';'),
      ...scopedEntries.map((e) =>
        [
          e.entryNumber,
          e.entityId,
          e.date,
          e.type,
          e.accountDebit,
          e.accountCredit,
          e.counterparty,
          e.counterpartyNip ?? '',
          e.documentRef,
          e.description,
          e.netPln.toFixed(2),
          e.vatRatePct,
          e.vatPln.toFixed(2),
          e.grossPln.toFixed(2),
          e.status,
        ]
          .map(escapeCell)
          .join(';'),
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mtc-ledger-${effectiveScope}-2026-12.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback(
      tx(locale, `Exported ${scopedEntries.length} rows to CSV.`, `Wyeksportowano ${scopedEntries.length} zapisów do pliku CSV.`),
    );
  };

  const handleImportCsv = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const text = await file.text();
    const rows = text
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((r) => r.trim())
      .filter(Boolean);
    if (rows.length < 2) {
      setFeedback(tx(locale, 'CSV file needs a header and at least one data row.', 'Plik CSV wymaga nagłówka i co najmniej jednego wiersza.'));
      return;
    }
    const sep = rows[0].includes(';') ? ';' : ',';
    const validEntities = new Set<EntityId>(['dillocrocodillo', 'rec-global-eco', 'mikro-kropelka', 'micro-med', 'ghost-drive']);
    const parsed: Omit<
      LedgerEntry,
      'id' | 'entryNumber' | 'status' | 'approvedBy' | 'approvedAt' | 'checksum' | 'createdAt'
    >[] = [];

    for (const line of rows.slice(1, 200)) {
      const cols = line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
      if (cols.length < 5) continue;
      const entCandidate = cols[0] as EntityId;
      const entityId: EntityId = validEntities.has(entCandidate)
        ? entCandidate
        : effectiveScope === 'all'
          ? 'dillocrocodillo'
          : effectiveScope;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(cols[1]) ? cols[1] : '2026-12-08';
      const rawType = cols[2] as LedgerEntryType;
      const type: LedgerEntryType = rawType in ENTRY_TYPE_LABELS ? rawType : 'cost';
      const counterparty = cols[3] || 'Kontrahent CSV';
      const net = Math.max(0, Number(cols[4].replace(',', '.')) || 0);
      const vatRate = Math.min(23, Math.max(0, Number((cols[5] ?? '23').replace(',', '.')) || 23));
      const docRef = cols[6] || `CSV/${Date.now().toString().slice(-5)}`;
      const desc = cols[7] || `Import arkusza: ${file.name}`;
      if (net <= 0) continue;
      const vatPln = Number(((net * vatRate) / 100).toFixed(2));
      parsed.push({
        entityId,
        date,
        type,
        accountDebit: type === 'revenue' ? '201-CSV' : '402-CSV',
        accountCredit: type === 'revenue' ? '701-CSV' : '202-CSV',
        counterparty,
        counterpartyNip: cols[8] || undefined,
        documentRef: docRef,
        description: desc,
        netPln: net,
        vatRatePct: vatRate,
        vatPln,
        grossPln: Number((net + vatPln).toFixed(2)),
        currency: 'PLN',
        sourceModule: 'csv_import',
      });
    }

    if (parsed.length === 0) {
      setFeedback(
        tx(
          locale,
          'No valid rows parsed. Expected columns: entityId;date;type;counterparty;netPln;vatPct;docRef;description',
          'Brak poprawnych wierszy. Format: entityId;data;typ;kontrahent;nettoPln;vatPct;nrDok;opis',
        ),
      );
      return;
    }
    onImportCsvEntries(parsed);
    setFeedback(
      tx(locale, `Imported ${parsed.length} draft ledger rows.`, `Zaimportowano ${parsed.length} szkiców zapisów z arkusza CSV.`),
    );
  };

  const runAccountingAi = async (custom?: string) => {
    const promptText = (custom ?? aiPrompt).trim();
    if (!promptText) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const ctx = [
        `Scope: ${effectiveScope === 'all' ? 'All 5 MTC Grupa entities (separated ledgers)' : entityName(effectiveScope)}`,
        `Revenue net: ${kpis.revenueNet.toFixed(2)} PLN | Costs net: ${kpis.costsNet.toFixed(2)} PLN | Operating net: ${kpis.operatingNet.toFixed(2)} PLN | VAT balance: ${kpis.vatBalance.toFixed(2)} PLN`,
        `Pending drafts/approvals: ${kpis.pendingApprovals} | Duplicates: ${integrityChecks.duplicates} | VAT math errors: ${integrityChecks.vatMathMismatch} | Missing NIP: ${integrityChecks.missingNip}`,
        `Per-entity summary:\n${pnlByEntity
          .map(
            (r) =>
              `- ${r.entity.name} (NIP ${r.entity.taxId}): rev=${r.rev.toFixed(0)} PLN, cost=${r.cost.toFixed(0)} PLN, net=${r.net.toFixed(0)} PLN, VAT=${r.vatDue.toFixed(0)} PLN, drafts=${r.drafts}`,
          )
          .join('\n')}`,
        `Isolated Sport App Books (automated balance sheets):\n${appBalanceSheets
          .map(
            (s) =>
              `- ${s.book.name} (${s.book.accountPrefix}): assets=${s.totalAssetsPln.toFixed(2)} PLN, liab+eq=${s.totalLiabilitiesAndEquityPln.toFixed(2)} PLN, balanced=${s.isBalanced}, rev=${s.revenueNetPln.toFixed(2)}, cost=${s.costsNetPln.toFixed(2)}, net=${s.operatingResultNetPln.toFixed(2)}, VAT=${s.vatNetDuePln.toFixed(2)}`,
          )
          .join('\n')}`,
      ].join('\n');
      const res = await invokeMtcAiAgent({
        agentId: 'accounting',
        prompt: promptText,
        locale,
        entityContext: ctx,
        taskMode: 'ledger_audit',
      });
      setAiOutput(res.text);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Accounting AI request failed.');
    } finally {
      setAiBusy(false);
    }
  };

  const openNewEntryForApp = (appId: 'app-mk-ai-sport' | 'app-kropelka-sport') => {
    const prefix = appId === 'app-mk-ai-sport' ? 'MKS' : 'KGS';
    setNeEntity('mikro-kropelka');
    setNeAppId(appId);
    setNeDebit(`130-${prefix}`);
    setNeCredit(`701-${prefix}`);
    setShowAddEntry(true);
  };

  const downloadBalanceMd = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const subTabs: { id: AccountingTab; pl: string; en: string; icon: typeof BookOpen; count?: number }[] = [
    { id: 'ledgers', pl: 'Księgi podmiotów', en: 'Ledgers', icon: BookOpen, count: scopedEntries.length },
    { id: 'app_balances', pl: 'Bilans aplikacji', en: 'App Balances', icon: Scale, count: APP_LEDGER_BOOKS.length },
    { id: 'crypto_modems', pl: 'Modemy krypto', en: 'Crypto Modems', icon: Coins, count: cryptoModems.length },
    { id: 'invoices', pl: 'Faktury i płatności', en: 'Invoices & Payments', icon: FileText, count: scopedInvoices.length },
    { id: 'intercompany', pl: 'Między podmiotami', en: 'Intercompany', icon: ArrowRightLeft, count: scopedIntercompany.length },
    { id: 'rules', pl: 'Prowizje i udziały', en: 'Settlement Rules', icon: SlidersHorizontal, count: scopedRules.length },
    { id: 'reports', pl: 'Arkusze CSV i raporty', en: 'CSV & Reports', icon: FileSpreadsheet },
    { id: 'ai', pl: 'Agent Księgowości AI', en: 'Accounting AI', icon: Bot },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Central Accounting & Entity Ledgers', 'Centralna Księgowość i Księgi Podmiotów')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {tx(
              locale,
              'Register mode only — 5 entity ledgers + 2 isolated Sport app books with automated double-entry balance sheets.',
              'Tryb ewidencyjny — 5 ksiąg podmiotów + 2 odrębne księgi aplikacji Sport z automatycznym bilansem (brak automatycznych przelewów).',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(entityScope === 'all' || entityScope === 'mikro-kropelka') && (
            <select
              value={bookFilter}
              onChange={(e) => setBookFilter(e.target.value)}
              className="px-2.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              {entityScope === 'all' && (
                <option value="all">{tx(locale, 'All ledgers (5 entities + 2 apps)', 'Wszystkie księgi (5 podmiotów + 2 apki)')}</option>
              )}
              <optgroup label={tx(locale, 'Entity ledgers', 'Księgi podmiotów')}>
                {(entityScope === 'all' ? entities : entities.filter((e) => e.id === 'mikro-kropelka')).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.shortCode})
                  </option>
                ))}
              </optgroup>
              <optgroup label={tx(locale, 'Isolated App Books (Sport)', 'Odrębne księgi aplikacji Sport')}>
                {APP_LEDGER_BOOKS.map((b) => (
                  <option key={b.appId} value={`app:${b.appId}`}>
                    {b.name} ({b.accountPrefix})
                  </option>
                ))}
              </optgroup>
            </select>
          )}
          <button
            type="button"
            disabled={!canWrite || unpostedCount === 0}
            onClick={() => {
              const added = onAutoSyncOrdersAndCerts();
              setFeedback(
                added > 0
                  ? tx(locale, `Auto-posted ${added} draft entries from orders/certificates.`, `Zaksięgowano automatycznie ${added} szkiców z zamówień i certyfikatów.`)
                  : tx(locale, 'All orders and certificates are already registered.', 'Wszystkie zamówienia i certyfikaty są już ujęte w księgach.'),
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {tx(locale, 'Auto-register', 'Auto-ewidencja')} ({unpostedCount})
          </button>
          <button
            type="button"
            disabled={!canWrite}
            onClick={() => setShowAddEntry(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
          >
            <Plus className="w-3.5 h-3.5" />
            {tx(locale, 'New entry', 'Nowy zapis')}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{tx(locale, 'Net Revenue', 'Przychody netto')}</p>
          <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(kpis.revenueNet, locale)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{tx(locale, 'Net Costs / Shares', 'Koszty i udziały netto')}</p>
          <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(kpis.costsNet, locale)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{tx(locale, 'Operating Result', 'Wynik operacyjny')}</p>
          <p
            className={`mt-1 text-lg font-semibold font-mono tabular-nums ${
              kpis.operatingNet >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
            }`}
          >
            {formatPln(kpis.operatingNet, locale)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{tx(locale, 'VAT Balance', 'Saldo VAT (nalicz./należ.)')}</p>
          <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(kpis.vatBalance, locale)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{tx(locale, 'Integrity & Queue', 'Kontrola i kolejka')}</p>
          <p className="mt-1 text-xs font-medium flex items-center gap-1.5 text-slate-900 dark:text-white tabular-nums">
            {integrityChecks.allClean ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>
              {kpis.pendingApprovals} {tx(locale, 'pending', 'do akceptacji')}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {integrityChecks.allClean
              ? tx(locale, '0 anomalies', '0 anomalii danych')
              : `${integrityChecks.duplicates} dup · ${integrityChecks.vatMathMismatch} VAT · ${integrityChecks.missingNip} NIP`}
          </p>
        </div>
      </div>

      {/* Explicit human authorization lock bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 rounded-lg text-xs">
        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
          <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            {tx(
              locale,
              'Human authorization lock required to approve entries, invoices, or intercompany settlements (logged to SHA-256 audit).',
              'Blokada autoryzacji: zatwierdzenie zapisów, faktur i rozliczeń wymaga uprawnień RBAC oraz świadomego potwierdzenia (ślad SHA-256).',
            )}
          </span>
        </div>
        <label className="inline-flex items-center gap-2 font-medium text-slate-900 dark:text-white cursor-pointer shrink-0">
          <input
            type="checkbox"
            disabled={!canApprove}
            checked={authChecked}
            onChange={(e) => setAuthChecked(e.target.checked)}
            className="rounded border-slate-300 dark:border-slate-700"
          />
          <span>
            {canApprove
              ? tx(locale, 'Unlock approval buttons', 'Odblokuj zatwierdzanie')
              : tx(locale, 'RBAC approve role required', 'Wymagana rola approve/admin')}
          </span>
        </label>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-lg text-xs text-emerald-900 dark:text-emerald-200">
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        {subTabs.map(({ id, pl, en, icon: Icon, count }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{tx(locale, en, pl)}</span>
            {count !== undefined && (
              <span className="font-mono tabular-nums text-[11px] text-slate-400">{count}</span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1C: CRYPTO TOKEN & MEMECOIN MODEMS ($MTCtoken + 7 memecoins) */}
      {tab === 'crypto_modems' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(
                  locale,
                  'Crypto Asset Modems ($MTCtoken + 7 Ecosystem Memecoins)',
                  'Modemy krypto w księgowości ($MTCtoken + 7 memecoinów)',
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tx(
                  locale,
                  'Pre-launch accounting slots mapped to separated entities. Only public addresses and server env references are stored — zero private keys.',
                  'Sloty ewidencyjne przed emisją przypisane do podmiotów. Przechowywane są wyłącznie adresy publiczne i nazwy zmiennych serwerowych — brak kluczy prywatnych.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onNavigateModule && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('crypto-treasury', 'modems')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Konfiguruj modemy <ArrowUpRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('crypto-treasury', 'daily_close')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Bilans dnia <ArrowUpRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('capital-control', 'overview_1830')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                  >
                    Wycena 18:30 <ArrowUpRight className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5 font-medium">Ticker / Nazwa</th>
                    <th className="py-2.5 px-4 font-medium">Typ</th>
                    <th className="py-2.5 px-4 font-medium">Podmiot / Ref</th>
                    <th className="py-2.5 px-4 font-medium">Konto Wn/Ma</th>
                    <th className="py-2.5 px-4 font-medium">Env ref (bez kluczy)</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Dropy</th>
                    <th className="py-2.5 px-5 font-medium text-right">Ewidencja</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {cryptoModems.map((m) => {
                    const dropCount = dropCampaigns.filter((d) => d.assetId === m.id).length;
                    const estReserve = Math.round(
                      m.plannedTotalSupply *
                        (m.allocation.treasuryPct / 100) *
                        m.estimatedUnitPricePln,
                    );
                    return (
                      <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-5">
                          <div className="font-mono font-semibold text-slate-900 dark:text-white">
                            {m.ticker}
                          </div>
                          <div className="text-[11px] text-slate-500">{m.displayName}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {m.role === 'primary_token' ? 'Token główny' : 'Memecoin'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {m.entityScope === 'all' ? 'Holding / MTC Grupa' : entityName(m.entityScope)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {m.targetChain}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                          {m.secretEnvRef || '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={
                              m.status === 'mainnet_ready'
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : m.status === 'slot_configured'
                                  ? 'text-blue-700 dark:text-blue-400 font-medium'
                                  : m.status === 'testnet'
                                    ? 'text-amber-700 dark:text-amber-400 font-medium'
                                    : 'text-slate-500'
                            }
                          >
                            {m.status === 'not_deployed'
                              ? 'Przed emisją'
                              : m.status === 'slot_configured'
                                ? 'Skonfigurowany'
                                : m.status === 'testnet'
                                  ? 'Testnet'
                                  : 'Mainnet'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{dropCount}</td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {onPostModemValuationDraft && canWrite ? (
                            <button
                              type="button"
                              onClick={() => {
                                onPostModemValuationDraft(
                                  m,
                                  estReserve > 0 ? estReserve : 0,
                                  `Okresowy szkic ewidencyjny modemu ${m.ticker} (status: ${m.status})`,
                                );
                                setFeedback(`Dodano szkic wyceny ${m.ticker} do księgi (wymaga zatwierdzenia).`);
                              }}
                              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              + Szkic wyceny
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1B: AUTOMATED APPLICATION BALANCE SHEETS (MK AI SPORT & MTC KROPELKA) */}
      {tab === 'app_balances' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(
                  locale,
                  'Isolated Application Ledgers & Automated Double-Entry Balance Sheets',
                  'Odrębne księgi aplikacji i zautomatyzowany bilans (Wn = Ma)',
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tx(
                  locale,
                  'Live Aktywa = Pasywa recalculation from tagged ledger entries under parent entity Mikro Kropelka Sp. z o.o. (NIP PL7822619044).',
                  'Przeliczanie na żywo Aktywa = Pasywa na podstawie wyodrębnionych ksiąg (MKS / KGS) w ramach podmiotu Mikro Kropelka Sp. z o.o. (NIP PL7822619044).',
                )}
              </p>
            </div>
            {onNavigateModule && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateModule('global-agents', 'sport-hub')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Sport Hub <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('global-agents', 'mecenas')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Mecenas AI <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {appBalanceSheets.map((snap) => (
              <section
                key={snap.book.appId}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex flex-col"
              >
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {snap.book.shortCode} · {snap.book.accountPrefix} · {snap.entryCount} {tx(locale, 'entries', 'zapisów')} ({snap.approvedCount} {tx(locale, 'approved', 'zatw.')} / {snap.draftCount} {tx(locale, 'drafts', 'szkic.')})
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                      {snap.book.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {locale === 'pl' ? snap.book.marketplaceFocusPl : snap.book.marketplaceFocusEn}
                    </p>
                  </div>
                  <div
                    className={`text-xs font-medium inline-flex items-center gap-1 shrink-0 tabular-nums ${
                      snap.isBalanced
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {snap.isBalanced ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {snap.isBalanced
                      ? tx(locale, 'Balanced (Wn = Ma)', 'Bilans zgodny (Wn = Ma)')
                      : `Δ ${snap.balanceDeltaPln.toFixed(2)} PLN`}
                  </div>
                </div>

                {/* P&L Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 dark:border-slate-800 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 text-xs">
                  <div className="p-3.5">
                    <div className="text-[11px] text-slate-500">{tx(locale, 'Revenue net', 'Przychód netto')}</div>
                    <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatPln(snap.revenueNetPln, locale)}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] text-slate-500">{tx(locale, 'Costs net', 'Koszty netto')}</div>
                    <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatPln(snap.costsNetPln, locale)}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] text-slate-500">{tx(locale, 'Net result', 'Wynik netto')}</div>
                    <div
                      className={`font-mono font-semibold tabular-nums mt-0.5 ${
                        snap.operatingResultNetPln >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {formatPln(snap.operatingResultNetPln, locale)}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                      {snap.grossMarginPct.toFixed(1)}% {tx(locale, 'margin', 'marży')}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] text-slate-500">{tx(locale, 'VAT net due', 'Saldo VAT')}</div>
                    <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatPln(snap.vatNetDuePln, locale)}
                    </div>
                  </div>
                </div>

                {/* Double-Entry Balance Table: AKTYWA vs PASYWA */}
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 text-xs flex-1">
                  <div className="p-4 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {tx(locale, 'Assets (Aktywa)', 'Aktywa (PLN)')}
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70">
                      <span className="text-slate-600 dark:text-slate-300">
                        <span className="font-mono text-[11px] text-slate-400 mr-1">130-{snap.book.accountPrefix}</span>
                        {tx(locale, 'Cash & settled funds', 'Środki pieniężne')}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatPln(snap.cashAndBankPln, locale)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70">
                      <span className="text-slate-600 dark:text-slate-300">
                        <span className="font-mono text-[11px] text-slate-400 mr-1">201-{snap.book.accountPrefix}</span>
                        {tx(locale, 'Receivables gross', 'Należności brutto')}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatPln(snap.receivablesGrossPln, locale)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70">
                      <span className="text-slate-600 dark:text-slate-300">
                        <span className="font-mono text-[11px] text-slate-400 mr-1">221-{snap.book.accountPrefix}</span>
                        {tx(locale, 'VAT input asset', 'VAT naliczony')}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatPln(snap.vatInputAssetPln, locale)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 font-semibold text-slate-900 dark:text-white">
                      <span>{tx(locale, 'Total Assets', 'SUMA AKTYWÓW')}</span>
                      <span className="font-mono tabular-nums">{formatPln(snap.totalAssetsPln, locale)}</span>
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {tx(locale, 'Equity & Liabilities', 'Pasywa (PLN)')}
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70">
                      <span className="text-slate-600 dark:text-slate-300">
                        <span className="font-mono text-[11px] text-slate-400 mr-1">801-{snap.book.accountPrefix}</span>
                        {tx(locale, 'Opening capital', 'Kapitał wydzielony')}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatPln(snap.openingCapitalPln, locale)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70">
                      <span className="text-slate-600 dark:text-slate-300">
                        <span className="font-mono text-[11px] text-slate-400 mr-1">860-{snap.book.accountPrefix}</span>
                        {tx(locale, 'Current net result', 'Wynik bieżący netto')}
                      </span>
                      <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatPln(snap.currentResultNetPln, locale)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70">
                      <span className="text-slate-600 dark:text-slate-300">
                        <span className="font-mono text-[11px] text-slate-400 mr-1">202-{snap.book.accountPrefix}</span>
                        {tx(locale, 'Payables gross', 'Zobowiązania brutto')}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatPln(snap.payablesGrossPln, locale)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70">
                      <span className="text-slate-600 dark:text-slate-300">
                        <span className="font-mono text-[11px] text-slate-400 mr-1">222-{snap.book.accountPrefix}</span>
                        {tx(locale, 'VAT output liability', 'VAT należny')}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatPln(snap.vatOutputLiabilityPln, locale)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 font-semibold text-slate-900 dark:text-white">
                      <span>{tx(locale, 'Total Equity & Liab.', 'SUMA PASYWÓW')}</span>
                      <span className="font-mono tabular-nums">
                        {formatPln(snap.totalLiabilitiesAndEquityPln, locale)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {tx(locale, 'Invoices', 'Faktury')}: {snap.invoiceCount} · {tx(locale, 'Paid', 'Opł.')} {formatPln(snap.paidInvoicesGrossPln, locale)} · {tx(locale, 'Open', 'Otw.')} {formatPln(snap.unpaidInvoicesGrossPln, locale)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBookFilter(`app:${snap.book.appId}`);
                        setTab('ledgers');
                      }}
                      className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {tx(locale, 'Open ledger', 'Otwórz zapisy')}
                    </button>
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() => openNewEntryForApp(snap.book.appId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                    >
                      <Plus className="w-3 h-3" />
                      {tx(locale, 'Add entry', 'Nowy zapis')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadBalanceMd(
                          `bilans-${snap.book.accountPrefix.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.md`,
                          formatAppBalanceMarkdown(snap),
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3 h-3" />
                      .md
                    </button>
                  </div>
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* TAB 1: ENTITY LEDGERS */}
      {tab === 'ledgers' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | LedgerEntryType)}
                className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                <option value="all">{tx(locale, 'All entry types', 'Wszystkie typy operacji')}</option>
                {(Object.keys(ENTRY_TYPE_LABELS) as LedgerEntryType[]).map((k) => (
                  <option key={k} value={k}>
                    {tx(locale, ENTRY_TYPE_LABELS[k].en, ENTRY_TYPE_LABELS[k].pl)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tx(locale, 'Search document, counterparty…', 'Szukaj nr dok., kontrahenta…')}
                className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white w-60"
              />
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {scopedEntries.length} {tx(locale, 'records', 'zapisów')}
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Entry / Date', 'Nr księgi / Data')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Entity / Accounts', 'Podmiot / Konta Wn-Ma')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Counterparty & Doc', 'Kontrahent i dokument')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Type', 'Typ')}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Net / VAT / Gross', 'Netto / VAT / Brutto')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Status', 'Status')}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {scopedEntries.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-mono font-medium text-slate-900 dark:text-white">
                        {row.entryNumber}
                        {row.appId && (
                          <span className="ml-1.5 text-[10px] font-semibold text-sky-700 dark:text-sky-400">
                            · {row.appId === 'app-mk-ai-sport' ? 'MKS' : row.appId === 'app-kropelka-sport' ? 'KGS' : row.appId}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">{row.date}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-white">{entityName(row.entityId)}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        Wn {row.accountDebit} / Ma {row.accountCredit}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <div className="font-medium text-slate-900 dark:text-white truncate">{row.counterparty}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        <span className="font-mono">{row.documentRef}</span> · {row.description}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {tx(locale, ENTRY_TYPE_LABELS[row.type].en, ENTRY_TYPE_LABELS[row.type].pl)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">{formatPln(row.grossPln, locale)}</div>
                      <div className="text-[11px] text-slate-500">
                        {row.netPln.toFixed(0)} + {row.vatRatePct}% VAT
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium">
                      <span
                        className={
                          row.status === 'reconciled' || row.status === 'approved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : row.status === 'draft'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-red-700 dark:text-red-400'
                        }
                      >
                        {row.status === 'reconciled'
                          ? tx(locale, 'Reconciled', 'Uzgodniony')
                          : row.status === 'approved'
                            ? tx(locale, 'Approved', 'Zatwierdzony')
                            : row.status === 'draft'
                              ? tx(locale, 'Draft', 'Szkic')
                              : tx(locale, 'Rejected', 'Odrzucony')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                      {row.status === 'draft' && (
                        <>
                          <button
                            type="button"
                            disabled={!canApprove || !authChecked}
                            onClick={() => onApproveLedgerEntry(row.id)}
                            className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline disabled:opacity-40"
                          >
                            {tx(locale, 'Approve', 'Zatwierdź')}
                          </button>
                          <button
                            type="button"
                            disabled={!canApprove || !authChecked}
                            onClick={() => onRejectLedgerEntry(row.id)}
                            className="text-red-700 dark:text-red-400 font-medium hover:underline disabled:opacity-40"
                          >
                            {tx(locale, 'Reject', 'Odrzuć')}
                          </button>
                        </>
                      )}
                      {row.status !== 'draft' && (
                        <span className="font-mono text-[10px] text-slate-400">#{row.checksum.slice(0, 8)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: INVOICES & PAYMENTS */}
      {tab === 'invoices' && (
        <div className="space-y-3">
          <div className="flex justify-between items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {tx(
                locale,
                'Draft invoice register (no binding tax emission or live bank transfer performed).',
                'Rejestr szkiców faktur i płatności (bez automatycznej wysyłki do KSeF i bez realnych przelewów).',
              )}
            </span>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => setShowAddInv(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Add draft invoice', 'Dodaj szkic faktury')}
            </button>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Invoice / Entity', 'Faktura / Podmiot')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Direction', 'Typ')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Counterparty / NIP', 'Kontrahent / NIP')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Due date', 'Termin')}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Gross PLN', 'Brutto PLN')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Status / KSeF', 'Status / KSeF')}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Authorization', 'Autoryzacja')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {scopedInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900 dark:text-white">{inv.invoiceNo}</div>
                      <div className="text-[11px] text-slate-500">{entityName(inv.entityId)}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap uppercase text-[11px] text-slate-600 dark:text-slate-300">
                      {inv.direction === 'sales' ? tx(locale, 'Sales', 'Sprzedaż') : inv.direction === 'purchase' ? tx(locale, 'Purchase', 'Zakup') : 'Proforma'}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-900 dark:text-white font-medium">{inv.counterparty}</div>
                      <div className="text-[11px] font-mono text-slate-500">NIP {inv.counterpartyNip}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {inv.dueDate}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatPln(inv.grossPln, locale)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                      <div
                        className={`font-medium ${
                          inv.status === 'paid_recorded'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : inv.status === 'approved_unpaid'
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {inv.status === 'paid_recorded'
                          ? tx(locale, 'Paid (recorded)', 'Opłacona (ewid.)')
                          : inv.status === 'approved_unpaid'
                            ? tx(locale, 'Approved / unpaid', 'Zatwierdzona')
                            : tx(locale, 'Awaiting approval', 'Czeka na akceptację')}
                      </div>
                      <div className="text-slate-400 font-mono">{inv.ksefStatus}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                      {(inv.status === 'draft' || inv.status === 'awaiting_approval') && (
                        <button
                          type="button"
                          disabled={!canApprove || !authChecked}
                          onClick={() => onApproveInvoice(inv.id)}
                          className="text-blue-700 dark:text-blue-400 font-medium hover:underline disabled:opacity-40"
                        >
                          {tx(locale, 'Authorize draft', 'Zatwierdź szkic')}
                        </button>
                      )}
                      {inv.status === 'approved_unpaid' && (
                        <button
                          type="button"
                          disabled={!canApprove || !authChecked}
                          onClick={() => onMarkInvoicePaidRecorded(inv.id)}
                          className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline disabled:opacity-40"
                        >
                          {tx(locale, 'Record payment', 'Oznacz opłaconą')}
                        </button>
                      )}
                      {inv.status === 'paid_recorded' && (
                        <span className="text-[11px] text-slate-400">{inv.approvedBy ?? 'OK'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: INTERCOMPANY */}
      {tab === 'intercompany' && (
        <div className="space-y-3">
          <div className="flex justify-between items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {tx(
                locale,
                'Internal settlements between legally isolated MTC Grupa entities (requires dual authorization).',
                'Rozliczenia między odrębnymi podmiotami MTC Grupa (ewidencja wewnętrzna po autoryzacji).',
              )}
            </span>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => setShowAddIc(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'New settlement', 'Nowe rozliczenie')}
            </button>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Ref / {tx(locale, 'Period', 'Okres')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'From → To', 'Od → Do')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Category & Note', 'Kategoria i opis')}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Net PLN', 'Netto PLN')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Status', 'Status')}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Action', 'Akcja')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {scopedIntercompany.map((ic) => (
                  <tr key={ic.id}>
                    <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">{ic.refCode}</div>
                      <div className="text-[11px] text-slate-500">{ic.period}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-800 dark:text-slate-200">
                      {entityName(ic.fromEntityId)} → {entityName(ic.toEntityId)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {tx(locale, IC_CATEGORY_LABELS[ic.category].en, IC_CATEGORY_LABELS[ic.category].pl)}
                      </div>
                      <div className="text-[11px] text-slate-500">{ic.description}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatPln(ic.amountPln, locale)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium">
                      <span
                        className={
                          ic.status === 'authorized_ledger'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {ic.status === 'authorized_ledger'
                          ? tx(locale, 'Authorized (ledger)', 'Zatwierdzone w księgach')
                          : tx(locale, 'Awaiting approval', 'Wymaga autoryzacji')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {ic.status !== 'authorized_ledger' ? (
                        <button
                          type="button"
                          disabled={!canApprove || !authChecked}
                          onClick={() => onAuthorizeIntercompany(ic.id)}
                          className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline disabled:opacity-40"
                        >
                          {tx(locale, 'Authorize', 'Autoryzuj')}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {formatShortTime(ic.authorizedAt).slice(0, 10)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CENTRAL SETTLEMENT RULES (MTC OS ONLY) */}
      {tab === 'rules' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {tx(
                locale,
                'Edited exclusively inside MTC OS. External ecosystem apps never expose commission or balance settings.',
                'Konfiguracja prowizji, marż, udziałów partnerów/szwalni oraz głównej kryptowaluty — edycja wyłącznie w MTC OS.',
              )}
            </span>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Entity', 'Podmiot')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Commission %', 'Prowizja %')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Target margin %', 'Marża %')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Partner/Prod %', 'Partner / prod. %')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Sewing/Log %', 'Szwalnia / log. %')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'ZOO / Reserve %', 'ZOO / rezerwa %')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Primary Crypto', 'Główna krypto')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Cycle (d)', 'Cykl (dni)')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {scopedRules.map((rule) => (
                  <tr key={rule.entityId}>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {entityName(rule.entityId)}
                    </td>
                    {(
                      [
                        'platformCommissionPct',
                        'targetGrossMarginPct',
                        'partnerProducerSharePct',
                        'sewingOrLogisticsSharePct',
                        'conservationOrReservePct',
                      ] as const
                    ).map((field) => (
                      <td key={field} className="py-2 px-3">
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={95}
                          disabled={!canApprove}
                          value={rule[field]}
                          onChange={(e) =>
                            onUpdateSettlementRule(rule.entityId, {
                              [field]: Math.max(0, Math.min(95, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50"
                        />
                      </td>
                    ))}
                    <td className="py-2 px-3">
                      <select
                        disabled={!canApprove}
                        value={rule.primaryCryptoAsset}
                        onChange={(e) =>
                          onUpdateSettlementRule(rule.entityId, {
                            primaryCryptoAsset: e.target.value as EntitySettlementRule['primaryCryptoAsset'],
                          })
                        }
                        className="px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50"
                      >
                        <option value="USDC">USDC</option>
                        <option value="EURC">EURC</option>
                        <option value="USDT">USDT</option>
                        <option value="BTC">BTC</option>
                        <option value="ETH">ETH</option>
                      </select>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={1}
                        max={90}
                        disabled={!canApprove}
                        value={rule.settlementCycleDays}
                        onChange={(e) =>
                          onUpdateSettlementRule(rule.entityId, {
                            settlementCycleDays: Math.max(1, Math.min(90, Number(e.target.value) || 14)),
                          })
                        }
                        className="w-14 px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: CSV SPREADSHEETS & P&L REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Spreadsheet Sync (CSV / Excel)', 'Obsługa arkuszy kalkulacyjnych (CSV / Excel)')}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                entityId;YYYY-MM-DD;revenue|cost;kontrahent;nettoPln;vatPct;nrDok;opis;NIP
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleImportCsv(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={!canWrite}
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
              >
                <Upload className="w-3.5 h-3.5" />
                {tx(locale, 'Import CSV', 'Importuj CSV')}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                <Download className="w-3.5 h-3.5" />
                {tx(locale, 'Export CSV', 'Eksportuj CSV')}
              </button>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">{tx(locale, 'Entity / NIP', 'Podmiot / NIP')}</th>
                  <th className="py-3 px-4 font-medium text-right">{tx(locale, 'Entries', 'Zapisy')}</th>
                  <th className="py-3 px-4 font-medium text-right">{tx(locale, 'Revenue net', 'Przychód netto')}</th>
                  <th className="py-3 px-4 font-medium text-right">{tx(locale, 'Costs net', 'Koszty netto')}</th>
                  <th className="py-3 px-4 font-medium text-right">{tx(locale, 'Result net', 'Wynik netto')}</th>
                  <th className="py-3 px-4 font-medium text-right">{tx(locale, 'Margin %', 'Marża %')}</th>
                  <th className="py-3 px-4 font-medium text-right">{tx(locale, 'VAT balance', 'Saldo VAT')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {pnlByEntity.map((r) => (
                  <tr key={r.entity.id}>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">{r.entity.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">NIP {r.entity.taxId}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {r.count}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatPln(r.rev, locale)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatPln(r.cost, locale)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                        r.net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {formatPln(r.net, locale)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {r.marginPct.toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatPln(r.vatDue, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: CENTRAL ACCOUNTING AI AGENT */}
      {tab === 'ai' && (
        <div className="p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              {
                pl: 'Audyt VAT i anomalii w księgach 5 podmiotów',
                en: 'Audit VAT and ledger anomalies across entities',
                prompt:
                  'Przeprowadź audyt ksiąg rachunkowych, sprawdź poprawność stawek VAT (w tym 8% MDR IIa dla Micro Med), wskaż szkice oczekujące na akceptację oraz podsumuj rozliczenia między podmiotami.',
              },
              {
                pl: 'Raport P&L i marżowości grudzień 2026',
                en: 'P&L and margin report Dec 2026',
                prompt:
                  'Przygotuj zwięzły zarządczy raport P&L dla aktywnych podmiotów MTC Grupa z marżowością, saldem VAT oraz rekomendacją kolejności autoryzacji płatności.',
              },
              {
                pl: 'Checklista gotowości KSeF i rozliczenia ZOO',
                en: 'KSeF readiness & ZOO share checklist',
                prompt:
                  'Sporządź checklistę weryfikacji faktur przed ręczną wysyłką do KSeF oraz rozliczenia udziału partnerskiego 35% dla ogrodów zoologicznych DilloCrocodillo.',
              },
            ].map((preset) => (
              <button
                key={preset.pl}
                type="button"
                disabled={aiBusy}
                onClick={() => {
                  setAiPrompt(preset.prompt);
                  void runAccountingAi(preset.prompt);
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {tx(locale, preset.en, preset.pl)}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !aiBusy) void runAccountingAi();
              }}
              placeholder={tx(
                locale,
                'Ask Central Accounting AI (audit, VAT, P&L, intercompany)…',
                'Zapytaj Centralnego Agenta Księgowości AI (audyt, VAT, P&L, KSeF)…',
              )}
              className="flex-1 px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={aiBusy || !aiPrompt.trim()}
              onClick={() => void runAccountingAi()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
            >
              {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
              {tx(locale, 'Run audit', 'Uruchom analizę')}
            </button>
          </div>

          {aiError && <p className="text-xs text-red-700 dark:text-red-400">{aiError}</p>}
          {aiOutput && (
            <pre className="p-4 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
              {aiOutput}
            </pre>
          )}
        </div>
      )}

      {/* MODAL: NEW LEDGER ENTRY */}
      {showAddEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'New Draft Ledger Entry', 'Nowy szkic zapisu księgowego')}
              </h2>
              <button type="button" onClick={() => setShowAddEntry(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Entity', 'Podmiot')}</label>
                <select
                  value={neEntity}
                  onChange={(e) => {
                    const next = e.target.value as EntityId;
                    setNeEntity(next);
                    if (next !== 'mikro-kropelka') setNeAppId('');
                  }}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  {tx(locale, 'Isolated App Book (optional)', 'Księga aplikacji (opcjonalnie)')}
                </label>
                <select
                  value={neAppId}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNeAppId(v);
                    if (v === 'app-mk-ai-sport') {
                      setNeEntity('mikro-kropelka');
                      setNeDebit('130-MKS');
                      setNeCredit('701-MKS');
                    } else if (v === 'app-kropelka-sport') {
                      setNeEntity('mikro-kropelka');
                      setNeDebit('130-KGS');
                      setNeCredit('701-KGS');
                    }
                  }}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="">{tx(locale, 'General entity book', 'Ogólna księga podmiotu')}</option>
                  {APP_LEDGER_BOOKS.map((b) => (
                    <option key={b.appId} value={b.appId}>
                      {b.name} ({b.accountPrefix})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Date', 'Data')}</label>
                <input
                  type="date"
                  value={neDate}
                  onChange={(e) => setNeDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Type', 'Typ')}</label>
                <select
                  value={neType}
                  onChange={(e) => setNeType(e.target.value as LedgerEntryType)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {(Object.keys(ENTRY_TYPE_LABELS) as LedgerEntryType[]).map((k) => (
                    <option key={k} value={k}>
                      {tx(locale, ENTRY_TYPE_LABELS[k].en, ENTRY_TYPE_LABELS[k].pl)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Document ref', 'Nr dokumentu')}</label>
                <input
                  type="text"
                  value={neDocRef}
                  onChange={(e) => setNeDocRef(e.target.value)}
                  placeholder="FV/2026/12/..."
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Counterparty', 'Kontrahent')}</label>
                <input
                  type="text"
                  value={neCounterparty}
                  onChange={(e) => setNeCounterparty(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">NIP</label>
                <input
                  type="text"
                  value={neNip}
                  onChange={(e) => setNeNip(e.target.value)}
                  placeholder="5252674798"
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Wn</label>
                  <input
                    type="text"
                    value={neDebit}
                    onChange={(e) => setNeDebit(e.target.value)}
                    className="w-full px-2 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Ma</label>
                  <input
                    type="text"
                    value={neCredit}
                    onChange={(e) => setNeCredit(e.target.value)}
                    className="w-full px-2 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Net PLN', 'Netto PLN')}</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={neNet}
                  onChange={(e) => setNeNet(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">VAT %</label>
                <select
                  value={neVatPct}
                  onChange={(e) => setNeVatPct(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                >
                  <option value={23}>23%</option>
                  <option value={8}>8% (MDR / wyroby med.)</option>
                  <option value={5}>5%</option>
                  <option value={0}>0% / zw.</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Description', 'Opis operacji')}</label>
                <input
                  type="text"
                  value={neDesc}
                  onChange={(e) => setNeDesc(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddEntry(false)}
                className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                disabled={!neCounterparty.trim() || !neDocRef.trim() || neNet <= 0}
                onClick={() => {
                  const vatPln = Number(((neNet * neVatPct) / 100).toFixed(2));
                  onAddLedgerEntry({
                    entityId: neEntity,
                    appId: neAppId || undefined,
                    date: neDate,
                    type: neType,
                    accountDebit: neDebit.trim() || '201',
                    accountCredit: neCredit.trim() || '701',
                    counterparty: neCounterparty.trim(),
                    counterpartyNip: neNip.trim() || undefined,
                    documentRef: neDocRef.trim(),
                    description: neDesc.trim() || neDocRef.trim(),
                    netPln: neNet,
                    vatRatePct: neVatPct,
                    vatPln,
                    grossPln: Number((neNet + vatPln).toFixed(2)),
                    currency: 'PLN',
                    sourceModule: 'manual',
                  });
                  setShowAddEntry(false);
                  setNeCounterparty('');
                  setNeDocRef('');
                  setNeDesc('');
                  setNeAppId('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
              >
                {tx(locale, 'Save draft', 'Zapisz jako szkic')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NEW DRAFT INVOICE */}
      {showAddInv && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'New Draft Invoice', 'Nowy szkic faktury')}
              </h2>
              <button type="button" onClick={() => setShowAddInv(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Entity', 'Podmiot')}</label>
                <select
                  value={niEntity}
                  onChange={(e) => setNiEntity(e.target.value as EntityId)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Direction', 'Typ')}</label>
                <select
                  value={niDir}
                  onChange={(e) => setNiDir(e.target.value as InvoiceRecord['direction'])}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="sales">{tx(locale, 'Sales', 'Sprzedaż')}</option>
                  <option value="purchase">{tx(locale, 'Purchase', 'Zakup')}</option>
                  <option value="proforma">Proforma</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Invoice no', 'Numer faktury')}</label>
                <input
                  type="text"
                  value={niNo}
                  onChange={(e) => setNiNo(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Counterparty', 'Kontrahent')}</label>
                <input
                  type="text"
                  value={niCp}
                  onChange={(e) => setNiCp(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">NIP</label>
                <input
                  type="text"
                  value={niNip}
                  onChange={(e) => setNiNip(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Due date', 'Termin płatności')}</label>
                <input
                  type="date"
                  value={niDue}
                  onChange={(e) => setNiDue(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Net PLN', 'Netto PLN')}</label>
                <input
                  type="number"
                  min={1}
                  value={niNet}
                  onChange={(e) => setNiNet(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">VAT %</label>
                <select
                  value={niVatPct}
                  onChange={(e) => setNiVatPct(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                >
                  <option value={23}>23%</option>
                  <option value={8}>8%</option>
                  <option value={0}>0%</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Payment method', 'Metoda płatności')}</label>
                <select
                  value={niMethod}
                  onChange={(e) => setNiMethod(e.target.value as InvoiceRecord['paymentMethod'])}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="bank_transfer">Przelew bankowy (ręczny)</option>
                  <option value="marketplace_payout">Wypłata Marketplace</option>
                  <option value="crypto_usdc">Portfel Crypto (USDC/EURC)</option>
                  <option value="card_psp">Operator PSP / karta</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddInv(false)} className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700">
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                disabled={!niNo.trim() || !niCp.trim() || niNet <= 0}
                onClick={() => {
                  const vatPln = Number(((niNet * niVatPct) / 100).toFixed(2));
                  onAddInvoice({
                    invoiceNo: niNo.trim(),
                    entityId: niEntity,
                    direction: niDir,
                    counterparty: niCp.trim(),
                    counterpartyNip: niNip.trim() || '0000000000',
                    issueDate: '2026-12-08',
                    dueDate: niDue,
                    netPln: niNet,
                    vatPln,
                    grossPln: Number((niNet + vatPln).toFixed(2)),
                    paymentMethod: niMethod,
                  });
                  setShowAddInv(false);
                  setNiCp('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
              >
                {tx(locale, 'Add draft', 'Dodaj szkic')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NEW INTERCOMPANY */}
      {showAddIc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'New Intercompany Settlement', 'Nowe rozliczenie między podmiotami')}
              </h2>
              <button type="button" onClick={() => setShowAddIc(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'From entity', 'Podmiot zlecający')}</label>
                <select
                  value={icFrom}
                  onChange={(e) => setIcFrom(e.target.value as EntityId)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'To entity', 'Podmiot realizujący')}</label>
                <select
                  value={icTo}
                  onChange={(e) => setIcTo(e.target.value as EntityId)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Category', 'Kategoria')}</label>
                <select
                  value={icCat}
                  onChange={(e) => setIcCat(e.target.value as IntercompanySettlement['category'])}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {(Object.keys(IC_CATEGORY_LABELS) as IntercompanySettlement['category'][]).map((k) => (
                    <option key={k} value={k}>
                      {tx(locale, IC_CATEGORY_LABELS[k].en, IC_CATEGORY_LABELS[k].pl)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Amount net PLN', 'Kwota netto PLN')}</label>
                <input
                  type="number"
                  min={1}
                  value={icAmount}
                  onChange={(e) => setIcAmount(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Description', 'Opis')}</label>
                <input
                  type="text"
                  value={icDesc}
                  onChange={(e) => setIcDesc(e.target.value)}
                  placeholder="np. Rozliczenie przesyłek wewnętrznych MK Express"
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddIc(false)} className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700">
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                disabled={icFrom === icTo || icAmount <= 0 || !icDesc.trim()}
                onClick={() => {
                  onAddIntercompany({
                    fromEntityId: icFrom,
                    toEntityId: icTo,
                    period: '2026-12',
                    category: icCat,
                    amountPln: icAmount,
                    vatPct: 23,
                    description: icDesc.trim(),
                  });
                  setShowAddIc(false);
                  setIcDesc('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
              >
                {tx(locale, 'Queue for approval', 'Dodaj do autoryzacji')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
