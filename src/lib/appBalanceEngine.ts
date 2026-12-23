import type { InvoiceRecord, LedgerEntry } from '../types/mtc';

export interface AppLedgerBookDefinition {
  appId: 'app-mk-ai-sport' | 'app-kropelka-sport';
  name: string;
  shortCode: string;
  parentEntityId: 'mikro-kropelka';
  accountPrefix: string;
  openingCapitalPln: number;
  marketplaceFocusPl: string;
  marketplaceFocusEn: string;
  webnodeUrl: string;
}

export const APP_LEDGER_BOOKS: AppLedgerBookDefinition[] = [
  {
    appId: 'app-mk-ai-sport',
    name: 'MK AI SPORT',
    shortCode: 'MKSPORT',
    parentEntityId: 'mikro-kropelka',
    accountPrefix: 'MKS',
    openingCapitalPln: 25000,
    marketplaceFocusPl: 'Subskrypcje AI, przekąski proteinowe, odżywki, sprzęt i akcesoria treningowe, pilotaże klubowe',
    marketplaceFocusEn: 'AI hydration subscriptions, protein snacks, supplements, training gear, club test labs',
    webnodeUrl: 'https://mk-ai-sport.webnode.page',
  },
  {
    appId: 'app-kropelka-sport',
    name: 'MTC KROPELKA – Global Sport',
    shortCode: 'KROPSPT',
    parentEntityId: 'mikro-kropelka',
    accountPrefix: 'KGS',
    openingCapitalPln: 30000,
    marketplaceFocusPl: 'Wody mineralne, izotoniki, butelki i strefy filtracji, odzież sportowa, federacje i turnieje',
    marketplaceFocusEn: 'Mineral water, isotonics, sport filtration stations, sportswear, federations & tournaments',
    webnodeUrl: 'https://kropelka-globalsport.webnode.page',
  },
];

export interface AppBalanceSheetSnapshot {
  book: AppLedgerBookDefinition;
  entryCount: number;
  draftCount: number;
  approvedCount: number;
  invoiceCount: number;
  // P&L summary
  revenueNetPln: number;
  costsNetPln: number;
  operatingResultNetPln: number;
  grossMarginPct: number;
  // Assets (Aktywa)
  cashAndBankPln: number;
  receivablesGrossPln: number;
  vatInputAssetPln: number;
  totalAssetsPln: number;
  // Liabilities & Equity (Pasywa)
  openingCapitalPln: number;
  currentResultNetPln: number;
  payablesGrossPln: number;
  vatOutputLiabilityPln: number;
  totalLiabilitiesAndEquityPln: number;
  // Double-entry equilibrium check (must equal 0.00)
  balanceDeltaPln: number;
  isBalanced: boolean;
  // VAT net position (positive = payable to US, negative = refund/carry)
  vatNetDuePln: number;
  // Totals across debit/credit
  totalTurnoverGrossPln: number;
  unpaidInvoicesGrossPln: number;
  paidInvoicesGrossPln: number;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Computes an automated double-entry balance sheet for an isolated application book
 * (MK AI SPORT or MTC KROPELKA – Global Sport).
 *
 * Accounting identity guaranteed for every entry (excluding rejected):
 * - revenue:    Cash/Bank (+gross)  = Revenue (+net) + VAT Output (+vat)
 * - receivable: Receivables (+gross) = Revenue (+net) + VAT Output (+vat)
 * - cost:       Cash/Bank (-gross) + VAT Input (+vat) = Cost (-net)
 * - payable:    VAT Input (+vat)    = Cost (-net) + Payables (+gross)
 * - conservation_share: Payables (+gross) = Cost (-net)
 * - Opening capital: Cash/Bank (+cap) = Opening Capital (+cap)
 */
export function computeAppBalanceSheet(
  book: AppLedgerBookDefinition,
  allEntries: LedgerEntry[],
  allInvoices: InvoiceRecord[],
): AppBalanceSheetSnapshot {
  const entries = allEntries.filter((e) => e.appId === book.appId && e.status !== 'rejected');
  const invoices = allInvoices.filter((i) => i.appId === book.appId);

  let revenueNet = 0;
  let costsNet = 0;
  let cashAndBank = book.openingCapitalPln;
  let receivablesGross = 0;
  let payablesGross = 0;
  let vatInputAsset = 0;
  let vatOutputLiability = 0;
  let totalTurnoverGross = 0;

  for (const e of entries) {
    totalTurnoverGross += e.grossPln;
    if (e.type === 'revenue') {
      revenueNet += e.netPln;
      vatOutputLiability += e.vatPln;
      cashAndBank += e.grossPln;
    } else if (e.type === 'receivable') {
      revenueNet += e.netPln;
      vatOutputLiability += e.vatPln;
      receivablesGross += e.grossPln;
    } else if (e.type === 'cost') {
      costsNet += e.netPln;
      vatInputAsset += e.vatPln;
      cashAndBank -= e.grossPln;
    } else if (e.type === 'payable' || e.type === 'conservation_share' || e.type === 'intercompany') {
      costsNet += e.netPln;
      vatInputAsset += e.vatPln;
      payablesGross += e.grossPln;
    } else if (e.type === 'tax_vat') {
      cashAndBank -= e.grossPln;
      vatOutputLiability -= e.grossPln;
    }
  }

  const operatingResultNet = revenueNet - costsNet;
  const grossMarginPct = revenueNet > 0 ? (operatingResultNet / revenueNet) * 100 : 0;

  const totalAssets = r2(cashAndBank + receivablesGross + vatInputAsset);
  const totalLiabilitiesAndEquity = r2(
    book.openingCapitalPln + operatingResultNet + payablesGross + vatOutputLiability,
  );
  const balanceDelta = r2(totalAssets - totalLiabilitiesAndEquity);

  const paidInvoicesGross = invoices
    .filter((i) => i.status === 'paid_recorded')
    .reduce((s, i) => s + i.grossPln, 0);
  const unpaidInvoicesGross = invoices
    .filter((i) => i.status !== 'paid_recorded')
    .reduce((s, i) => s + i.grossPln, 0);

  return {
    book,
    entryCount: entries.length,
    draftCount: entries.filter((e) => e.status === 'draft').length,
    approvedCount: entries.filter((e) => e.status === 'approved' || e.status === 'reconciled').length,
    invoiceCount: invoices.length,
    revenueNetPln: r2(revenueNet),
    costsNetPln: r2(costsNet),
    operatingResultNetPln: r2(operatingResultNet),
    grossMarginPct: r2(grossMarginPct),
    cashAndBankPln: r2(cashAndBank),
    receivablesGrossPln: r2(receivablesGross),
    vatInputAssetPln: r2(vatInputAsset),
    totalAssetsPln: totalAssets,
    openingCapitalPln: r2(book.openingCapitalPln),
    currentResultNetPln: r2(operatingResultNet),
    payablesGrossPln: r2(payablesGross),
    vatOutputLiabilityPln: r2(vatOutputLiability),
    totalLiabilitiesAndEquityPln: totalLiabilitiesAndEquity,
    balanceDeltaPln: balanceDelta,
    isBalanced: Math.abs(balanceDelta) <= 0.05,
    vatNetDuePln: r2(vatOutputLiability - vatInputAsset),
    totalTurnoverGrossPln: r2(totalTurnoverGross),
    unpaidInvoicesGrossPln: r2(unpaidInvoicesGross),
    paidInvoicesGrossPln: r2(paidInvoicesGross),
  };
}

export function formatAppBalanceMarkdown(snap: AppBalanceSheetSnapshot): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  return [
    `# Zautomatyzowany Bilans Aplikacji — ${snap.book.name} (${dateStr})`,
    `Kod księgi: ${snap.book.shortCode} · Podmiot nadrzędny: ${snap.book.parentEntityId} · Zapisów: ${snap.entryCount} (zatwierdzonych: ${snap.approvedCount}, szkiców: ${snap.draftCount})`,
    '',
    '## AKTYWA (PLN)',
    `- Środki pieniężne i rozliczone wpływy (130-${snap.book.accountPrefix}): ${snap.cashAndBankPln.toFixed(2)} PLN`,
    `- Należności brutto / granty (201-${snap.book.accountPrefix}): ${snap.receivablesGrossPln.toFixed(2)} PLN`,
    `- VAT naliczony do odliczenia (221-${snap.book.accountPrefix}): ${snap.vatInputAssetPln.toFixed(2)} PLN`,
    `- **SUMA AKTYWÓW: ${snap.totalAssetsPln.toFixed(2)} PLN**`,
    '',
    '## PASYWA (PLN)',
    `- Kapitał wydzielony aplikacji (801-${snap.book.accountPrefix}): ${snap.openingCapitalPln.toFixed(2)} PLN`,
    `- Wynik finansowy bieżący netto (860-${snap.book.accountPrefix}): ${snap.currentResultNetPln.toFixed(2)} PLN`,
    `- Zobowiązania brutto wobec dostawców (202-${snap.book.accountPrefix}): ${snap.payablesGrossPln.toFixed(2)} PLN`,
    `- VAT należny (222-${snap.book.accountPrefix}): ${snap.vatOutputLiabilityPln.toFixed(2)} PLN`,
    `- **SUMA PASYWÓW: ${snap.totalLiabilitiesAndEquityPln.toFixed(2)} PLN**`,
    '',
    `## KONTROLA RÓWNOWAGI: ${snap.isBalanced ? 'ZRÓWNOWAŻONY (Wn = Ma)' : `ROZBIEŻNOŚĆ ${snap.balanceDeltaPln.toFixed(2)} PLN`}`,
    '',
    '## RACHUNEK WYNIKÓW (NETTO)',
    `- Przychody netto: ${snap.revenueNetPln.toFixed(2)} PLN`,
    `- Koszty netto: ${snap.costsNetPln.toFixed(2)} PLN`,
    `- Wynik operacyjny netto: ${snap.operatingResultNetPln.toFixed(2)} PLN (marża: ${snap.grossMarginPct.toFixed(1)}%)`,
    `- Saldo VAT (należny − naliczony): ${snap.vatNetDuePln.toFixed(2)} PLN`,
    '',
    '---',
    'Dokument ewidencyjny wygenerowany automatycznie w MTC OS. Brak automatycznych przelewów bankowych i wiążącej emisji podatkowej bez autoryzacji.',
  ].join('\n');
}
