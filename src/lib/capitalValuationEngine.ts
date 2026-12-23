import { syncChecksumHex } from './crypto';
import type {
  CapitalRiskItem,
  CryptoAssetModem,
  DailyValuationSnapshot,
  EntityDefinition,
  GlobalNetworkState,
  InvoiceRecord,
  LedgerEntry,
  ManagedEntityAgent,
  NdgTrackerConfig,
  RealContractRecord,
  RegisteredApp,
  TelemarketingTask,
  TokenDropCampaign,
  TransformationEvent,
  ValuationAssumptions,
} from '../types/mtc';

export interface CapitalComputeInput {
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  ledgerEntries: LedgerEntry[];
  invoices: InvoiceRecord[];
  globalNetwork: GlobalNetworkState;
  managedAgents: ManagedEntityAgent[];
  telemarketingQueue: TelemarketingTask[];
  cryptoModems: CryptoAssetModem[];
  dropCampaigns: TokenDropCampaign[];
  contracts: RealContractRecord[];
  assumptions: ValuationAssumptions;
  ndgConfig: NdgTrackerConfig;
  transformationEvents: TransformationEvent[];
  risks: CapitalRiskItem[];
  activeModulesCount?: number;
}

export interface EntityPnlRow {
  entityId: string;
  label: string;
  revenueNetPln: number;
  costsNetPln: number;
  netResultPln: number;
  marginPct: number;
  receivablesPln: number;
  payablesPln: number;
  entriesCount: number;
}

export interface AgentFlowRow {
  groupKey: string;
  groupLabelPl: string;
  agentsTotal: number;
  agentsActive: number;
  openTasks: number;
  awaitingAuthTasks: number;
  doneTasks: number;
  docsTotal: number;
  docsPendingMecenas: number;
  docsAuthorized: number;
  bottleneckNotePl: string;
}

export interface ComputedCapitalMetrics {
  // P&L Master Balance
  pnlRevenueNetPln: number;
  pnlCostsNetPln: number;
  pnlNetResultPln: number;
  pnlMarginPct: number;
  receivablesPln: number;
  payablesPln: number;
  unpaidSalesInvoicesPln: number;
  unpaidPurchaseInvoicesPln: number;
  entityPnlRows: EntityPnlRow[];

  // Inter-agent Flow
  totalAgentsCount: number;
  activeAgentsCount: number;
  openTasksCount: number;
  awaitingAuthTasksCount: number;
  doneTasksCount: number;
  pendingDocsCount: number;
  pendingMecenasCount: number;
  pendingTelemarketingCount: number;
  pendingDropsCount: number;
  interAgentFlowScore: number;
  agentFlowRows: AgentFlowRow[];

  // Demo vs Real Contracts & Valuation
  demoDeploymentsCount: number;
  loiPipelineCount: number;
  signedContractsCount: number;
  grantAwardedCount: number;
  signedContractsTotalPln: number;
  signedMrrPln: number;
  signedArrPln: number;
  weightedPipelinePln: number;
  activeModulesUsed: number;
  connectedAppsUsed: number;
  valuationReplacementDemoPln: number;
  valuationContractsPln: number;
  valuationPipelineContributionPln: number;
  valuationConservativePln: number;
  valuationBasePln: number;
  valuationOptimisticPln: number;
  projection30dPln: number;
  projection90dPln: number;
  projection12mPln: number;

  // NDG & Transformation
  ndgContractsRevenuePln: number;
  ndgRevenuePln: number;
  ndgLimitPln: number;
  ndgRemainingPln: number;
  ndgUtilizationPct: number;
  ndgQualitativeTriggeredCount: number;
  contractsRequiringCompanyCount: number;
  registrationRequiredNow: boolean;
  ceidgDaysRemaining: number | null;
  transformationCompletedCount: number;
  transformationTotalCount: number;

  // Risks
  openHighRisksCount: number;
  completedProjectsSummary: string[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function computeCapitalOverview(input: CapitalComputeInput): ComputedCapitalMetrics {
  const activeLedger = input.ledgerEntries.filter((e) => e.status !== 'rejected');

  const entityPnlRows: EntityPnlRow[] = input.entities.map((ent) => {
    const rows = activeLedger.filter((e) => e.entityId === ent.id);
    const rev = rows
      .filter((e) => e.type === 'revenue')
      .reduce((s, e) => s + e.netPln, 0);
    const rec = rows
      .filter((e) => e.type === 'receivable')
      .reduce((s, e) => s + e.netPln, 0);
    const cost = rows
      .filter((e) => e.type === 'cost' || e.type === 'conservation_share')
      .reduce((s, e) => s + e.netPln, 0);
    const pay = rows
      .filter((e) => e.type === 'payable')
      .reduce((s, e) => s + e.netPln, 0);
    const totalRev = r2(rev + rec);
    const totalCost = r2(cost + pay);
    const net = r2(totalRev - totalCost);
    const margin = totalRev > 0 ? r2((net / totalRev) * 100) : 0;
    return {
      entityId: ent.id,
      label: ent.name,
      revenueNetPln: totalRev,
      costsNetPln: totalCost,
      netResultPln: net,
      marginPct: margin,
      receivablesPln: r2(rec),
      payablesPln: r2(pay),
      entriesCount: rows.length,
    };
  });

  const pnlRevenueNetPln = r2(entityPnlRows.reduce((s, r) => s + r.revenueNetPln, 0));
  const pnlCostsNetPln = r2(entityPnlRows.reduce((s, r) => s + r.costsNetPln, 0));
  const pnlNetResultPln = r2(pnlRevenueNetPln - pnlCostsNetPln);
  const pnlMarginPct =
    pnlRevenueNetPln > 0 ? r2((pnlNetResultPln / pnlRevenueNetPln) * 100) : 0;
  const receivablesPln = r2(entityPnlRows.reduce((s, r) => s + r.receivablesPln, 0));
  const payablesPln = r2(entityPnlRows.reduce((s, r) => s + r.payablesPln, 0));

  const unpaidSalesInvoicesPln = r2(
    input.invoices
      .filter((i) => i.direction === 'sales' && i.status !== 'paid_recorded')
      .reduce((s, i) => s + i.grossPln, 0),
  );
  const unpaidPurchaseInvoicesPln = r2(
    input.invoices
      .filter((i) => i.direction === 'purchase' && i.status !== 'paid_recorded')
      .reduce((s, i) => s + i.grossPln, 0),
  );

  // Inter-agent flow metrics
  const gAgents = input.globalNetwork.agents;
  const mAgents = input.managedAgents;
  const totalAgentsCount = gAgents.length + mAgents.length;
  const activeAgentsCount =
    gAgents.filter((a) => a.status === 'active').length +
    mAgents.filter((a) => a.status === 'active').length;

  const tasks = input.globalNetwork.tasks;
  const openTasksCount = tasks.filter((t) => t.status !== 'done').length;
  const awaitingAuthTasksCount = tasks.filter((t) => t.status === 'awaiting_approval').length;
  const doneTasksCount = tasks.filter((t) => t.status === 'done').length;

  const docs = input.globalNetwork.documents;
  const pendingDocsCount = docs.filter(
    (d) => d.status === 'draft' || d.status === 'awaiting_approval',
  ).length;
  const pendingMecenasCount = docs.filter(
    (d) =>
      d.status === 'awaiting_approval' &&
      (!d.legalReview || d.legalReview.status === 'blocked'),
  ).length;
  const pendingTelemarketingCount = input.telemarketingQueue.filter(
    (t) => t.status === 'awaiting_approval',
  ).length;
  const pendingDropsCount = input.dropCampaigns.filter(
    (d) => d.status === 'draft' || d.status === 'awaiting_approval',
  ).length;

  const groupMeta: { key: 'mtc_core' | 'sport_hub' | 'crypto_tax' | 'dillo_eco' | 'mtc_work'; labelPl: string }[] = [
    { key: 'mtc_core', labelPl: 'MTC Core (zarząd, prawo, sponsorzy, LOI)' },
    { key: 'sport_hub', labelPl: 'Sport Hub (MK AI SPORT & MTC KROPELKA)' },
    { key: 'crypto_tax', labelPl: 'Krypto, Podatki, Strategia i Audyt 18:30' },
    { key: 'dillo_eco', labelPl: 'DilloCrocodillo Eco / ZOO / CITES' },
    { key: 'mtc_work', labelPl: 'MTC Work, Infra Tech i Tarcza EU (KRAZ)' },
  ];

  const agentFlowRows: AgentFlowRow[] = groupMeta.map(({ key, labelPl }) => {
    const groupAgents = gAgents.filter((a) => a.group === key);
    const ids = new Set(groupAgents.map((a) => a.id));
    const gTasks = tasks.filter((t) => ids.has(t.agentId));
    const gDocs = docs.filter((d) => ids.has(d.agentId));
    const awaiting = gTasks.filter((t) => t.status === 'awaiting_approval').length;
    const pendMec = gDocs.filter(
      (d) =>
        d.status === 'awaiting_approval' &&
        (!d.legalReview || d.legalReview.status === 'blocked'),
    ).length;
    const pausedCount = groupAgents.filter((a) => a.status !== 'active').length;
    let bottleneck = 'Przepływ płynny';
    if (pendMec > 0) bottleneck = `${pendMec} dok. czeka na audyt Mecenasa AI`;
    else if (awaiting > 0) bottleneck = `${awaiting} zad. czeka na akceptację zarządu`;
    else if (pausedCount > 0) bottleneck = `${pausedCount} agent(ów) wstrzymanych`;
    return {
      groupKey: key,
      groupLabelPl: labelPl,
      agentsTotal: groupAgents.length,
      agentsActive: groupAgents.filter((a) => a.status === 'active').length,
      openTasks: gTasks.filter((t) => t.status !== 'done').length,
      awaitingAuthTasks: awaiting,
      doneTasks: gTasks.filter((t) => t.status === 'done').length,
      docsTotal: gDocs.length,
      docsPendingMecenas: pendMec,
      docsAuthorized: gDocs.filter((d) => d.status === 'authorized').length,
      bottleneckNotePl: bottleneck,
    };
  });

  // Flow health score 0-100 (penalize paused ratio, awaiting bottlenecks, blocked Mecenas docs)
  const activeRatio = totalAgentsCount > 0 ? activeAgentsCount / totalAgentsCount : 1;
  const scoreRaw =
    100 -
    Math.round((1 - activeRatio) * 30) -
    Math.min(24, awaitingAuthTasksCount * 3) -
    Math.min(20, pendingMecenasCount * 5) -
    Math.min(12, Math.max(0, pendingTelemarketingCount - 2) * 2);
  const interAgentFlowScore = Math.max(15, Math.min(100, scoreRaw));

  // Demo vs Real Contracts & Platform Valuation
  const demoDeployments = input.contracts.filter((c) => c.stage === 'demo_deployment');
  const loiPipeline = input.contracts.filter((c) => c.stage === 'loi_pipeline');
  const signedContracts = input.contracts.filter((c) => c.stage === 'signed_contract');
  const grantAwarded = input.contracts.filter((c) => c.stage === 'grant_awarded');

  const signedContractsTotalPln = r2(
    [...signedContracts, ...grantAwarded].reduce((s, c) => s + Math.max(0, c.contractValuePln), 0),
  );
  const signedMrrPln = r2(
    signedContracts.reduce((s, c) => s + Math.max(0, c.monthlyRecurringPln), 0),
  );
  const signedArrPln = r2(signedMrrPln * 12);
  const weightedPipelinePln = r2(
    loiPipeline.reduce(
      (s, c) => s + Math.max(0, c.contractValuePln) * (Math.max(0, Math.min(100, c.probabilityPct)) / 100),
      0,
    ),
  );

  const activeModulesUsed = input.activeModulesCount ?? 21;
  const connectedAppsUsed = Math.max(
    1,
    input.apps.filter((a) => a.status === 'connected').length || input.apps.length,
  );
  const a = input.assumptions;

  // Transparent replacement / IP baseline at demo/MVP stage
  const valuationReplacementDemoPln = Math.round(
    activeModulesUsed * Math.max(0, a.demoModuleBasePln) +
      totalAgentsCount * Math.max(0, a.aiAgentIpValuePln) +
      connectedAppsUsed * Math.max(0, a.connectedAppBasePln),
  );

  // Real contracts contribution (only from SIGNED contracts / awarded grants — never fabricated)
  const oneOffContractsContribution = Math.max(0, signedContractsTotalPln - signedArrPln);
  const valuationContractsConservative = Math.round(
    signedArrPln * Math.max(0, a.arrMultipleConservative) + oneOffContractsContribution * 0.6,
  );
  const valuationContractsBase = Math.round(
    signedArrPln * Math.max(0, a.arrMultipleBase) + oneOffContractsContribution * 0.85,
  );
  const valuationContractsOptimistic = Math.round(
    signedArrPln * Math.max(0, a.arrMultipleOptimistic) + oneOffContractsContribution * 1.0,
  );

  const valuationPipelineContributionPln = Math.round(weightedPipelinePln * 0.5);

  const valuationConservativePln = Math.round(
    valuationReplacementDemoPln * 0.72 + valuationContractsConservative,
  );
  const valuationBasePln = Math.round(
    valuationReplacementDemoPln + valuationContractsBase + valuationPipelineContributionPln * 0.35,
  );
  const valuationOptimisticPln = Math.round(
    valuationReplacementDemoPln * 1.25 + valuationContractsOptimistic + valuationPipelineContributionPln,
  );

  const gRate = Math.max(0, Math.min(40, a.monthlyGrowthAssumptionPct)) / 100;
  // Realistic dampening when no signed contracts exist yet (demo stage grows mainly by IP/pilots)
  const effectiveMonthlyRate = signedContracts.length > 0 ? gRate : gRate * 0.35;
  const projection30dPln = Math.round(valuationBasePln * (1 + effectiveMonthlyRate));
  const projection90dPln = Math.round(valuationBasePln * Math.pow(1 + effectiveMonthlyRate, 3));
  const projection12mPln = Math.round(
    valuationBasePln * Math.pow(1 + effectiveMonthlyRate, 12) + weightedPipelinePln * 1.2,
  );

  // NDG (Działalność nierejestrowana) Tracker
  const ndgContractsRevenuePln = r2(
    input.contracts
      .filter((c) => c.ndgRevenueCounted && (c.stage === 'signed_contract' || c.stage === 'grant_awarded'))
      .reduce((s, c) => s + Math.max(0, c.invoicedCurrentPeriodPln), 0),
  );
  const ndgRevenuePln = r2(
    ndgContractsRevenuePln + Math.max(0, input.ndgConfig.manualExternalRevenuePln),
  );
  const ndgLimitPln = Math.max(1, input.ndgConfig.statutoryLimitPln);
  const ndgRemainingPln = r2(Math.max(0, ndgLimitPln - ndgRevenuePln));
  const ndgUtilizationPct = r2((ndgRevenuePln / ndgLimitPln) * 100);
  const ndgQualitativeTriggeredCount = input.ndgConfig.qualitativeTriggers.filter(
    (q) => q.triggered,
  ).length;
  const contractsRequiringCompanyCount = signedContracts.filter(
    (c) => c.requiresCompanyRegistration,
  ).length;

  const registrationRequiredNow =
    input.ndgConfig.currentStage === 'unregistered_ndg' &&
    (ndgRevenuePln > ndgLimitPln ||
      ndgQualitativeTriggeredCount > 0 ||
      contractsRequiringCompanyCount > 0);

  let ceidgDaysRemaining: number | null = null;
  if (input.ndgConfig.currentStage === 'unregistered_ndg' && input.ndgConfig.thresholdExceededDate) {
    const startMs = Date.parse(input.ndgConfig.thresholdExceededDate);
    if (!Number.isNaN(startMs)) {
      const deadlineMs = startMs + 7 * 24 * 60 * 60 * 1000;
      ceidgDaysRemaining = Math.ceil((deadlineMs - Date.now()) / (24 * 60 * 60 * 1000));
    }
  }

  const transformationCompletedCount = input.transformationEvents.filter(
    (e) => e.status === 'completed',
  ).length;

  const openHighRisksCount = input.risks.filter(
    (r) => r.status !== 'mitigated' && (r.severity === 'high' || r.severity === 'critical'),
  ).length;

  const completedProjectsSummary: string[] = [
    ...demoDeployments.map((d) => `[DEMO] ${d.title}`),
    ...signedContracts.map((c) => `[KONTRAKT] ${c.title} (${c.contractValuePln.toLocaleString('pl-PL')} PLN)`),
    ...grantAwarded.map((g) => `[GRANT] ${g.title} (${g.contractValuePln.toLocaleString('pl-PL')} PLN)`),
    ...tasks
      .filter((t) => t.status === 'done')
      .slice(0, 6)
      .map((t) => `[ZADANIE AI] ${t.title}`),
  ];

  return {
    pnlRevenueNetPln,
    pnlCostsNetPln,
    pnlNetResultPln,
    pnlMarginPct,
    receivablesPln,
    payablesPln,
    unpaidSalesInvoicesPln,
    unpaidPurchaseInvoicesPln,
    entityPnlRows,
    totalAgentsCount,
    activeAgentsCount,
    openTasksCount,
    awaitingAuthTasksCount,
    doneTasksCount,
    pendingDocsCount,
    pendingMecenasCount,
    pendingTelemarketingCount,
    pendingDropsCount,
    interAgentFlowScore,
    agentFlowRows,
    demoDeploymentsCount: demoDeployments.length,
    loiPipelineCount: loiPipeline.length,
    signedContractsCount: signedContracts.length,
    grantAwardedCount: grantAwarded.length,
    signedContractsTotalPln,
    signedMrrPln,
    signedArrPln,
    weightedPipelinePln,
    activeModulesUsed,
    connectedAppsUsed,
    valuationReplacementDemoPln,
    valuationContractsPln: valuationContractsBase,
    valuationPipelineContributionPln,
    valuationConservativePln,
    valuationBasePln,
    valuationOptimisticPln,
    projection30dPln,
    projection90dPln,
    projection12mPln,
    ndgContractsRevenuePln,
    ndgRevenuePln,
    ndgLimitPln,
    ndgRemainingPln,
    ndgUtilizationPct,
    ndgQualitativeTriggeredCount,
    contractsRequiringCompanyCount,
    registrationRequiredNow,
    ceidgDaysRemaining,
    transformationCompletedCount,
    transformationTotalCount: input.transformationEvents.length,
    openHighRisksCount,
    completedProjectsSummary,
  };
}

export function stageLabelPl(stage: NdgTrackerConfig['currentStage']): string {
  switch (stage) {
    case 'unregistered_ndg':
      return 'Działalność nierejestrowana (NDG)';
    case 'jdg_ceidg':
      return 'JDG (zarejestrowana w CEIDG)';
    case 'single_member_sp_zoo':
      return 'Jednoosobowa Sp. z o.o. (KRS)';
  }
}

export function buildDaily1830ValuationSnapshot(
  input: CapitalComputeInput & {
    generatedBy: string;
    triggerType: 'manual' | 'scheduled_1830';
    previousSnapshot?: DailyValuationSnapshot | null;
    aiCommentary?: string;
    aiModel?: string;
    dateOverride?: string;
  },
): DailyValuationSnapshot {
  const now = new Date();
  const dateKey = input.dateOverride ?? now.toISOString().slice(0, 10);
  const generatedAt = now.toISOString();
  const m = computeCapitalOverview(input);

  const prevBase = input.previousSnapshot?.valuationBasePln ?? m.valuationBasePln;
  const deltaVsPreviousBasePln = Math.round(m.valuationBasePln - prevBase);
  const deltaVsPreviousPct =
    input.previousSnapshot && prevBase > 0
      ? r2((deltaVsPreviousBasePln / prevBase) * 100)
      : 0;

  const fmt = (v: number) =>
    `${v.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} PLN`;

  const lines: string[] = [
    `# MTC OS — Raport Dzienny Agenta Kapitałowego (${dateKey} · 18:30)`,
    '',
    `- **Wygenerowano:** ${generatedAt}`,
    `- **Tryb:** ${input.triggerType === 'scheduled_1830' ? 'Automatyczny harmonogram 18:30' : 'Ręczne uruchomienie'}`,
    `- **Operator:** ${input.generatedBy}`,
    `- **Aktualna forma prawna:** ${stageLabelPl(input.ndgConfig.currentStage)}`,
    '',
    '> **Zastrzeżenie:** Wycena ma charakter wewnętrznego szacunku zarządczego (rozdzielającego wartość odtworzeniową Demo/IP od podpisanych realnych kontraktów). Nie stanowi formalnej wyceny biegłego rewidenta, porady podatkowej ani oferty inwestycyjnej.',
    '',
    '## 1. Wycena platformy cyfrowej MTC OS (Demo vs Realne Kontrakty)',
    `- **Baza odtworzeniowa Demo / MVP / IP:** ${fmt(m.valuationReplacementDemoPln)} (${m.activeModulesUsed} modułów · ${m.totalAgentsCount} agentów AI · ${m.connectedAppsUsed} aplikacji)`,
    `- **Podpisane realne kontrakty / granty:** ${m.signedContractsCount} kontraktów + ${m.grantAwardedCount} grantów · łącznie ${fmt(m.signedContractsTotalPln)} (ARR: ${fmt(m.signedArrPln)})`,
    `- **Pipeline LOI (ważony prawdopodobieństwem):** ${m.loiPipelineCount} szkiców · ${fmt(m.weightedPipelinePln)}`,
    `- **Wycena KONSERWATYWNA:** ${fmt(m.valuationConservativePln)}`,
    `- **Wycena BAZOWA:** ${fmt(m.valuationBasePln)} (zmiana vs poprzedni raport: ${deltaVsPreviousBasePln >= 0 ? '+' : ''}${fmt(deltaVsPreviousBasePln)} / ${deltaVsPreviousPct >= 0 ? '+' : ''}${deltaVsPreviousPct}%)`,
    `- **Wycena OPTYMISTYCZNA:** ${fmt(m.valuationOptimisticPln)}`,
    `- **Prognoza wzrostu wartości:** +30 dni: ${fmt(m.projection30dPln)} · +90 dni: ${fmt(m.projection90dPln)} · +12 mies.: ${fmt(m.projection12mPln)}`,
    '',
    '## 2. Monitoring progu NDG i ścieżka przekształcenia w 1-os. Sp. z o.o.',
    `- **Okres:** ${input.ndgConfig.periodLabel}`,
    `- **Przychód należny NDG:** ${fmt(m.ndgRevenuePln)} / ${fmt(m.ndgLimitPln)} (**${m.ndgUtilizationPct}%** · zapas: ${fmt(m.ndgRemainingPln)})`,
    `- **Aktywne przesłanki jakościowe (koncesje/MiCA/VAT-UE/B2B):** ${m.ndgQualitativeTriggeredCount}`,
    `- **Czy wymagana rejestracja (CEIDG / KRS)?** ${m.registrationRequiredNow ? 'TAK — WYMAGANA REJESTRACJA (zweryfikować z księgowym w ciągu 7 dni!)' : 'NIE — mieści się w zadeklarowanych parametrach'}`,
    `- **Postęp checklisty przekształcenia (NDG → JDG → 1-os. Sp. z o.o.):** ${m.transformationCompletedCount}/${m.transformationTotalCount}`,
    '',
    '## 3. Bilans główny P&L (zysk / strata netto — księgi ewidencyjne)',
    `- **Przychody i należności netto:** ${fmt(m.pnlRevenueNetPln)}`,
    `- **Koszty i zobowiązania netto:** ${fmt(m.pnlCostsNetPln)}`,
    `- **Wynik netto (zysk/strata):** ${fmt(m.pnlNetResultPln)} (marża: ${m.pnlMarginPct}%)`,
    '',
    '| Podmiot | Przychód netto | Koszty netto | Wynik netto | Marża |',
    '|---|---:|---:|---:|---:|',
    ...m.entityPnlRows.map(
      (r) => `| ${r.label} | ${fmt(r.revenueNetPln)} | ${fmt(r.costsNetPln)} | ${fmt(r.netResultPln)} | ${r.marginPct}% |`,
    ),
    '',
    '## 4. Kontrola przepływu między agentami AI',
    `- **Wskaźnik płynności przepływu:** ${m.interAgentFlowScore}/100`,
    `- **Aktywni agenci:** ${m.activeAgentsCount}/${m.totalAgentsCount}`,
    `- **Zadania otwarte / do autoryzacji:** ${m.openTasksCount} / ${m.awaitingAuthTasksCount}`,
    `- **Dokumenty oczekujące na audyt MTC MECENAS AI:** ${m.pendingMecenasCount}`,
    `- **Kolejka telemarketingu / dropów krypto:** ${m.pendingTelemarketingCount} / ${m.pendingDropsCount}`,
    '',
    '| Grupa agentów | Aktywni | Otwarte zad. | Do akceptacji | Audyt Mecenasa | Status przepływu |',
    '|---|---:|---:|---:|---:|---|',
    ...m.agentFlowRows.map(
      (r) =>
        `| ${r.groupLabelPl} | ${r.agentsActive}/${r.agentsTotal} | ${r.openTasks} | ${r.awaitingAuthTasks} | ${r.docsPendingMecenas} | ${r.bottleneckNotePl} |`,
    ),
    '',
    '## 5. Zrealizowane projekty i wdrożenia w raporcie',
    ...(m.completedProjectsSummary.length > 0
      ? m.completedProjectsSummary.map((item) => `- ${item}`)
      : ['- Brak nowych pozycji do raportu.']),
    '',
    `## 6. Otwarte ryzyka wysokie / krytyczne: ${m.openHighRisksCount}`,
    ...input.risks
      .filter((r) => r.status !== 'mitigated')
      .map((r) => `- **[${r.severity.toUpperCase()} · ${r.probabilityPct}%]** ${r.titlePl} — _mitygacja:_ ${r.mitigationPl}`),
  ];

  if (input.aiCommentary) {
    lines.push('', '## 7. Komentarz MTC CAPITAL CONTROLLER AI (18:30)', input.aiCommentary);
  }

  const markdownReport = lines.join('\n');
  const checksum = syncChecksumHex(
    `${dateKey}|${m.valuationBasePln}|${m.ndgRevenuePln}|${m.pnlNetResultPln}|${m.interAgentFlowScore}|${markdownReport.length}`,
  );

  return {
    id: `cap1830-${dateKey}-${Date.now().toString(36)}`,
    dateKey,
    scheduledSlot: input.assumptions.dailyValuationTime || '18:30',
    generatedAt,
    generatedBy: input.generatedBy,
    triggerType: input.triggerType,
    checksum,
    legalStage: input.ndgConfig.currentStage,
    ndgRevenuePln: m.ndgRevenuePln,
    ndgLimitPln: m.ndgLimitPln,
    ndgUtilizationPct: m.ndgUtilizationPct,
    ndgQualitativeTriggeredCount: m.ndgQualitativeTriggeredCount,
    registrationRequiredNow: m.registrationRequiredNow,
    pnlRevenueNetPln: m.pnlRevenueNetPln,
    pnlCostsNetPln: m.pnlCostsNetPln,
    pnlNetResultPln: m.pnlNetResultPln,
    pnlMarginPct: m.pnlMarginPct,
    receivablesPln: m.receivablesPln,
    payablesPln: m.payablesPln,
    activeAgentsCount: m.activeAgentsCount,
    totalAgentsCount: m.totalAgentsCount,
    openTasksCount: m.openTasksCount,
    awaitingAuthTasksCount: m.awaitingAuthTasksCount,
    pendingMecenasCount: m.pendingMecenasCount,
    interAgentFlowScore: m.interAgentFlowScore,
    demoDeploymentsCount: m.demoDeploymentsCount,
    loiPipelineCount: m.loiPipelineCount,
    signedContractsCount: m.signedContractsCount,
    signedContractsTotalPln: m.signedContractsTotalPln,
    signedArrPln: m.signedArrPln,
    weightedPipelinePln: m.weightedPipelinePln,
    valuationReplacementDemoPln: m.valuationReplacementDemoPln,
    valuationContractsPln: m.valuationContractsPln,
    valuationConservativePln: m.valuationConservativePln,
    valuationBasePln: m.valuationBasePln,
    valuationOptimisticPln: m.valuationOptimisticPln,
    deltaVsPreviousBasePln,
    deltaVsPreviousPct,
    projection30dPln: m.projection30dPln,
    projection90dPln: m.projection90dPln,
    projection12mPln: m.projection12mPln,
    openHighRisksCount: m.openHighRisksCount,
    completedProjectsSummary: m.completedProjectsSummary,
    aiCommentary: input.aiCommentary,
    aiModel: input.aiModel,
    markdownReport,
  };
}
