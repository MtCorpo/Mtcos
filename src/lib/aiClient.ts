import type { AiAgentId, GlobalAgentId, GroundingSource, Locale } from '../types/mtc';
import { apiUrl } from './apiBase';

export type AnyServerAgentId = AiAgentId | GlobalAgentId;

export interface AiAgentRequest {
  agentId: AnyServerAgentId;
  prompt: string;
  locale: Locale;
  entityContext: string;
  useSearchGrounding?: boolean;
  taskMode?: string;
}

export interface AiAgentResponse {
  ok: boolean;
  agentId: AnyServerAgentId;
  model: string;
  grounded: boolean;
  text: string;
  sources: GroundingSource[];
  timestamp: string;
}

export async function invokeMtcAiAgent(req: AiAgentRequest): Promise<AiAgentResponse> {
  const res = await fetch(apiUrl('/api/ai/agent'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  const payload = (await res.json().catch(() => ({}))) as Partial<AiAgentResponse> & {
    error?: string;
  };

  if (!res.ok || !payload.ok || typeof payload.text !== 'string') {
    throw new Error(
      payload.error ||
        `AI agent request failed with HTTP ${res.status}. Check server status and Settings > Secrets.`,
    );
  }

  return {
    ok: true,
    agentId: payload.agentId ?? req.agentId,
    model: payload.model ?? 'gemini-4-hydrogen',
    grounded: Boolean(payload.grounded),
    text: payload.text,
    sources: Array.isArray(payload.sources) ? payload.sources : [],
    timestamp: payload.timestamp ?? new Date().toISOString(),
  };
}

export interface CommandChatRequest {
  messages: { role: 'user' | 'model'; text: string }[];
  targetAgentId: AnyServerAgentId | 'auto';
  analysisMode: 'chat' | 'structural_analysis' | 'agent_dispatch';
  liveContext: string;
  locale: Locale;
  useSearchGrounding?: boolean;
}

export interface CommandChatResponse {
  ok: boolean;
  model: string;
  targetAgent: AnyServerAgentId | 'auto';
  grounded: boolean;
  text: string;
  sources: GroundingSource[];
  timestamp: string;
}

export async function invokeCommandChat(req: CommandChatRequest): Promise<CommandChatResponse> {
  const res = await fetch(apiUrl('/api/ai/command-chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  const payload = (await res.json().catch(() => ({}))) as Partial<CommandChatResponse> & {
    error?: string;
  };

  if (!res.ok || !payload.ok || typeof payload.text !== 'string') {
    throw new Error(
      payload.error ||
        `Command Chat request failed with HTTP ${res.status}. Check server status and Settings > Secrets.`,
    );
  }

  return {
    ok: true,
    model: payload.model ?? 'gemini-4-hydrogen',
    targetAgent: payload.targetAgent ?? req.targetAgentId,
    grounded: Boolean(payload.grounded),
    text: payload.text,
    sources: Array.isArray(payload.sources) ? payload.sources : [],
    timestamp: payload.timestamp ?? new Date().toISOString(),
  };
}

export interface GitExecutePayload {
  action: import('../types/mtc').GitAgentActionKind;
  message?: string;
  branchName?: string;
  remoteName?: string;
  remoteUrl?: string;
  files?: string[];
}

export interface GitExecuteResponse {
  ok: boolean;
  action: import('../types/mtc').GitAgentActionKind;
  commandPreview: string;
  stdout: string;
  stderr: string;
  summary: string;
  status: import('../types/mtc').GitWorkspaceStatus;
  error?: string;
}

export async function fetchGitStatus(): Promise<import('../types/mtc').GitWorkspaceStatus> {
  const res = await fetch(apiUrl('/api/git/status'));
  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    status?: import('../types/mtc').GitWorkspaceStatus;
    error?: string;
  };
  if (!res.ok || !payload.ok || !payload.status) {
    throw new Error(payload.error || `Git status request failed (HTTP ${res.status}).`);
  }
  return payload.status;
}

export async function executeGitAction(req: GitExecutePayload): Promise<GitExecuteResponse> {
  const res = await fetch(apiUrl('/api/git/execute'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const payload = (await res.json().catch(() => ({}))) as Partial<GitExecuteResponse>;
  if (!res.ok || !payload.status) {
    throw new Error(payload.error || `Git command failed (HTTP ${res.status}).`);
  }
  return payload as GitExecuteResponse;
}

export async function invokeGitAgentChat(req: {
  messages: { role: 'user' | 'model'; text: string }[];
  locale: Locale;
  workspaceNote?: string;
}): Promise<{
  ok: boolean;
  model: string;
  text: string;
  status?: import('../types/mtc').GitWorkspaceStatus;
  timestamp: string;
}> {
  const res = await fetch(apiUrl('/api/ai/git-chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    model?: string;
    text?: string;
    status?: import('../types/mtc').GitWorkspaceStatus;
    timestamp?: string;
    error?: string;
  };
  if (!res.ok || !payload.ok || typeof payload.text !== 'string') {
    throw new Error(payload.error || `Git AI Chat failed (HTTP ${res.status}).`);
  }
  return {
    ok: true,
    model: payload.model ?? 'gemini-4-hydrogen',
    text: payload.text,
    status: payload.status,
    timestamp: payload.timestamp ?? new Date().toISOString(),
  };
}

export interface GitHubInspectResponse {
  ok: boolean;
  owner: string;
  repo: string;
  profileUrl: string;
  expectedRepoUrl: string;
  expectedPagesUrl: string;
  targetRepo: import('../types/mtc').GitHubRepoSummary | null;
  repos: import('../types/mtc').GitHubRepoSummary[];
  warning?: string;
  checkedAt: string;
}

export async function inspectGitHubProfile(
  owner: string,
  repo: string,
): Promise<GitHubInspectResponse> {
  const res = await fetch(apiUrl('/api/git/github-inspect'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ owner, repo }),
  });
  const payload = (await res.json().catch(() => ({}))) as Partial<GitHubInspectResponse> & {
    error?: string;
  };
  if (!res.ok || !payload.ok) {
    throw new Error(payload.error || `GitHub inspection failed (HTTP ${res.status}).`);
  }
  return payload as GitHubInspectResponse;
}

export interface ComplianceDescriptorPayload {
  id: string;
  name: string;
  source?: string;
  entityId?: string;
  status?: string;
  endpointUrl?: string;
  webhookUrl?: string;
  webnodeUrl?: string;
  linkedModules?: string[];
  version?: string;
  descriptionPl?: string;
  descriptionEn?: string;
}

export async function inspectComplianceFolders(
  apps?: ComplianceDescriptorPayload[],
): Promise<{
  appsRoot: string;
  controlAgent: import('../types/mtc').ControlAgentState;
  folders: import('../types/mtc').AppRepoFolderRecord[];
}> {
  const res = await fetch(apiUrl('/api/compliance/inspect'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apps }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    appsRoot?: string;
    controlAgent?: import('../types/mtc').ControlAgentState;
    folders?: import('../types/mtc').AppRepoFolderRecord[];
    error?: string;
  };
  if (!res.ok || !payload.ok || !payload.folders || !payload.controlAgent) {
    throw new Error(payload.error || `Failed to inspect app folders (HTTP ${res.status}).`);
  }
  return {
    appsRoot: payload.appsRoot ?? 'apps/',
    controlAgent: payload.controlAgent,
    folders: payload.folders,
  };
}

export async function syncAppRepoFolders(req: {
  apps?: ComplianceDescriptorPayload[];
  customRegulaminOverrides?: Record<string, string>;
  regulaminVersion?: string;
  activatedBy?: string;
  autoGitCommit?: boolean;
  commitMessage?: string;
}): Promise<{
  ok: boolean;
  syncedCount: number;
  deployedRegulaminyCount: number;
  writtenFiles: string[];
  gitActionSummary: string;
  controlAgent: import('../types/mtc').ControlAgentState;
  folders: import('../types/mtc').AppRepoFolderRecord[];
}> {
  const res = await fetch(apiUrl('/api/compliance/sync-folders'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    syncedCount?: number;
    deployedRegulaminyCount?: number;
    writtenFiles?: string[];
    gitActionSummary?: string;
    controlAgent?: import('../types/mtc').ControlAgentState;
    folders?: import('../types/mtc').AppRepoFolderRecord[];
    error?: string;
  };
  if (!res.ok || !payload.ok || !payload.folders || !payload.controlAgent) {
    throw new Error(payload.error || `Failed to sync app folders (HTTP ${res.status}).`);
  }
  return {
    ok: true,
    syncedCount: payload.syncedCount ?? payload.folders.length,
    deployedRegulaminyCount: payload.deployedRegulaminyCount ?? payload.folders.length,
    writtenFiles: payload.writtenFiles ?? [],
    gitActionSummary: payload.gitActionSummary ?? 'Synced.',
    controlAgent: payload.controlAgent,
    folders: payload.folders,
  };
}

export async function updateControlAgentConfig(req: {
  active?: boolean;
  autoUpdateFoldersInRepo?: boolean;
  autoDeployRegulamin?: boolean;
  autoScanIntervalMinutes?: number;
  activatedBy?: string;
  apps?: ComplianceDescriptorPayload[];
}): Promise<{
  ok: boolean;
  controlAgent: import('../types/mtc').ControlAgentState;
  folders?: import('../types/mtc').AppRepoFolderRecord[];
  gitActionSummary?: string;
}> {
  const res = await fetch(apiUrl('/api/compliance/control-agent'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    controlAgent?: import('../types/mtc').ControlAgentState;
    folders?: import('../types/mtc').AppRepoFolderRecord[];
    gitActionSummary?: string;
    error?: string;
  };
  if (!res.ok || !payload.ok || !payload.controlAgent) {
    throw new Error(payload.error || `Control agent update failed (HTTP ${res.status}).`);
  }
  return {
    ok: true,
    controlAgent: payload.controlAgent,
    folders: payload.folders,
    gitActionSummary: payload.gitActionSummary,
  };
}

export async function invokeLawSupervisorAnalysis(req: {
  appId: string;
  appName: string;
  entityId: string;
  regulaminMarkdown: string;
  focusQuestion?: string;
  locale: Locale;
  useSearchGrounding?: boolean;
}): Promise<{
  ok: boolean;
  model: string;
  grounded: boolean;
  sources: GroundingSource[];
  deterministic: {
    score: number;
    checks: import('../types/mtc').ConstitutionalCheckItem[];
  };
  analysisText: string;
  timestamp: string;
}> {
  const res = await fetch(apiUrl('/api/ai/law-analyze'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    model?: string;
    grounded?: boolean;
    sources?: GroundingSource[];
    deterministic?: {
      score: number;
      checks: import('../types/mtc').ConstitutionalCheckItem[];
    };
    analysisText?: string;
    timestamp?: string;
    error?: string;
  };
  if (!res.ok || !payload.ok || typeof payload.analysisText !== 'string') {
    throw new Error(payload.error || `Law analysis failed (HTTP ${res.status}).`);
  }
  return {
    ok: true,
    model: payload.model ?? 'gemini-4-hydrogen',
    grounded: Boolean(payload.grounded),
    sources: payload.sources ?? [],
    deterministic: payload.deterministic ?? { score: 0, checks: [] },
    analysisText: payload.analysisText,
    timestamp: payload.timestamp ?? new Date().toISOString(),
  };
}

export interface HostedAppPagePayload {
  ok: boolean;
  slug: string;
  exists: boolean;
  folderPath: string;
  app: ComplianceDescriptorPayload;
  siteHtml: string;
  regulaminMd: string;
  readmeMd: string;
  aiDisclosureMd: string;
  manifest: Record<string, unknown>;
}

export async function fetchHostedAppPage(slug: string): Promise<HostedAppPagePayload> {
  const res = await fetch(apiUrl(`/api/compliance/app-page/${encodeURIComponent(slug)}`));
  const data = (await res.json().catch(() => ({}))) as HostedAppPagePayload & { error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Failed to load hosted page (${res.status}).`);
  }
  return data;
}

export async function submitAiPageEdit(req: {
  slug: string;
  instruction: string;
  targetFile?: 'SITE_PAGE.html' | 'REGULAMIN.md' | 'README.md';
  directContent?: string;
  autoGitCommit?: boolean;
  apps?: ComplianceDescriptorPayload[];
}): Promise<{
  ok: boolean;
  slug: string;
  folderPath: string;
  targetFile: string;
  updatedContent: string;
  complianceScore: number;
  appliedSummary: string;
  gitActionSummary: string;
  updatedAt: string;
}> {
  const res = await fetch(apiUrl('/api/compliance/ai-edit-page'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    slug?: string;
    folderPath?: string;
    targetFile?: string;
    updatedContent?: string;
    complianceScore?: number;
    appliedSummary?: string;
    gitActionSummary?: string;
    updatedAt?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `AI page edit failed (${res.status}).`);
  }
  return {
    ok: true,
    slug: data.slug ?? req.slug,
    folderPath: data.folderPath ?? `apps/${req.slug}`,
    targetFile: data.targetFile ?? req.targetFile ?? 'SITE_PAGE.html',
    updatedContent: data.updatedContent ?? '',
    complianceScore: data.complianceScore ?? 100,
    appliedSummary: data.appliedSummary ?? 'Updated.',
    gitActionSummary: data.gitActionSummary ?? '',
    updatedAt: data.updatedAt ?? new Date().toISOString(),
  };
}

export async function runComplianceAutoRemediation(req: {
  appIds?: string[];
  alertCode?: string;
  alertTitle?: string;
  requiredClausePl?: string;
  autoGitCommit?: boolean;
  apps?: ComplianceDescriptorPayload[];
}): Promise<{
  ok: boolean;
  fixedCount: number;
  results: {
    appId: string;
    appName: string;
    slug: string;
    scoreBefore: number;
    scoreAfter: number;
    fixedItems: string[];
    updatedFiles: string[];
  }[];
  gitActionSummary: string;
  controlAgent: import('../types/mtc').ControlAgentState;
  folders: import('../types/mtc').AppRepoFolderRecord[];
}> {
  const res = await fetch(apiUrl('/api/compliance/auto-remediate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    fixedCount?: number;
    results?: {
      appId: string;
      appName: string;
      slug: string;
      scoreBefore: number;
      scoreAfter: number;
      fixedItems: string[];
      updatedFiles: string[];
    }[];
    gitActionSummary?: string;
    controlAgent?: import('../types/mtc').ControlAgentState;
    folders?: import('../types/mtc').AppRepoFolderRecord[];
  };
  if (!res.ok || !data.ok || !data.controlAgent || !data.folders) {
    throw new Error(data.error || `Auto-remediation failed (${res.status}).`);
  }
  return {
    ok: true,
    fixedCount: data.fixedCount ?? 0,
    results: data.results ?? [],
    gitActionSummary: data.gitActionSummary ?? '',
    controlAgent: data.controlAgent,
    folders: data.folders,
  };
}

export type FreeHostingProviderId =
  | 'github-pages'
  | 'cloudflare-pages'
  | 'firebase-hosting'
  | 'netlify'
  | 'vercel'
  | 'render';

export interface FreeHostingProviderInfo {
  id: FreeHostingProviderId;
  name: string;
  role: 'static' | 'backend' | 'hybrid';
  costLabelPl: string;
  bandwidthLabelPl: string;
  commercialNotePl: string;
  bestForPl: string;
  configFiles: string[];
  deployCommand: string;
  signupUrl: string;
}

export interface AppFreeHostingAudit {
  slug: string;
  repoName: string;
  githubRepoUrl: string;
  pagesUrl: string;
  cloudflarePreviewUrl: string;
  recommendedPrimary: FreeHostingProviderId;
  hasGitHubPages: boolean;
  hasCloudflarePages: boolean;
  hasFirebaseHosting: boolean;
  hasNetlify: boolean;
  hasVercel: boolean;
  hasRenderBackend: boolean;
  hasDockerfile: boolean;
  hasApiBase: boolean;
  readinessCount: number;
  maxCount: number;
  cliCommands: Record<FreeHostingProviderId, string>;
}

export interface FreeHostingStatusReport {
  generatedAt: string;
  githubOwner: string;
  primaryRepo: string;
  totalApps: number;
  appsFullyConfigured: number;
  providers: FreeHostingProviderInfo[];
  apps: AppFreeHostingAudit[];
}

export async function fetchFreeHostingStatus(): Promise<FreeHostingStatusReport> {
  const res = await fetch(apiUrl('/api/hosting/status'));
  const data = (await res.json().catch(() => ({}))) as Partial<FreeHostingStatusReport> & {
    ok?: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok || !Array.isArray(data.apps) || !Array.isArray(data.providers)) {
    throw new Error(data.error || `Hosting status failed (HTTP ${res.status}).`);
  }
  return {
    generatedAt: data.generatedAt ?? new Date().toISOString(),
    githubOwner: data.githubOwner ?? 'mtcJODGN',
    primaryRepo: data.primaryRepo ?? 'mtcJODGN/Dillocrocodillo',
    totalApps: data.totalApps ?? data.apps.length,
    appsFullyConfigured: data.appsFullyConfigured ?? 0,
    providers: data.providers,
    apps: data.apps,
  };
}

export async function generateFreeHostingConfigs(req: {
  targetSlug?: string;
  providers?: FreeHostingProviderId[];
}): Promise<{
  ok: boolean;
  updatedApps: number;
  filesWritten: number;
  providers: FreeHostingProviderId[];
  indexFile: string;
  status: FreeHostingStatusReport;
}> {
  const res = await fetch(apiUrl('/api/hosting/generate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    updatedApps?: number;
    filesWritten?: number;
    providers?: FreeHostingProviderId[];
    indexFile?: string;
    status?: FreeHostingStatusReport;
  };
  if (!res.ok || !data.ok || !data.status) {
    throw new Error(data.error || `Hosting generation failed (HTTP ${res.status}).`);
  }
  return {
    ok: true,
    updatedApps: data.updatedApps ?? 0,
    filesWritten: data.filesWritten ?? 0,
    providers: data.providers ?? [],
    indexFile: data.indexFile ?? 'apps/FREE_HOSTING_INDEX.json',
    status: data.status,
  };
}

export async function invokeHostingAgentChat(req: {
  messages: { role: 'user' | 'model'; text: string }[];
  locale: Locale;
  customSitesNote?: string;
}): Promise<{
  ok: boolean;
  model: string;
  text: string;
  status: FreeHostingStatusReport;
  timestamp: string;
}> {
  const res = await fetch(apiUrl('/api/ai/hosting-chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    model?: string;
    text?: string;
    status?: FreeHostingStatusReport;
    timestamp?: string;
  };
  if (!res.ok || !data.ok || !data.status) {
    throw new Error(data.error || `Hosting agent chat failed (HTTP ${res.status}).`);
  }
  return {
    ok: true,
    model: data.model ?? 'gemini',
    text: data.text ?? '',
    status: data.status,
    timestamp: data.timestamp ?? new Date().toISOString(),
  };
}

export type DeveloperPartyType =
  | 'individual_investor'
  | 'developer_company'
  | 'mall_operator'
  | 'community_space';

export type DeveloperDocType = 'b2b_license' | 'loi' | 'offer' | 'buyout';

export type MtcLicenseAppId =
  | 'mk-express'
  | 'micro-med'
  | 'ghost-drive'
  | 'dillocrocodillo'
  | 'mk-ai-sport'
  | 'kropelka-sport'
  | 'rec-global-eco'
  | 'mtc-work'
  | 'wholesale-marketplace';

export interface MtcLicenseAppCatalogItem {
  id: MtcLicenseAppId;
  name: string;
  shortRolePl: string;
  premiseTypesPl: string[];
  usesMkExpress: boolean;
  sharedMarketplace: boolean;
  regulatoryTier: 'open' | 'conditional' | 'strict';
  blockedRegionsNotePl: string;
  defaultMonthlyFeePln: number;
  buyoutReferencePln: number;
}

export interface DeveloperVerificationCheck {
  id: string;
  labelPl: string;
  passed: boolean;
  severity: 'ok' | 'warn' | 'block';
  detailPl: string;
}

export interface DeveloperContractInput {
  docType: DeveloperDocType;
  partyType: DeveloperPartyType;
  partyName: string;
  country: string;
  city: string;
  venueType: string;
  areaSqm: number;
  selectedApps: MtcLicenseAppId[];
  monthlyFee: number;
  currency: 'PLN' | 'EUR' | 'USD';
  revenueSharePct: number;
  buyoutEnabled: boolean;
  buyoutPrice: number;
  nonFranchiseConfirmed: boolean;
  sharedMarketplaceEnabled: boolean;
  termMonths: number;
}

export interface DeveloperContractResult {
  score: number;
  status: 'approved' | 'review' | 'blocked';
  checks: DeveloperVerificationCheck[];
  draftText: string;
  generatedAt: string;
}

export interface ExpansionRegionCheck {
  id: string;
  regionPl: string;
  countriesPl: string;
  presenceStatus: 'active_target' | 'white_space' | 'restricted';
  allowedApps: string[];
  restrictedApps: string[];
  recommendedHubGoal: string;
  notePl: string;
}

export interface ExpansionScanResult {
  checkedAt: string;
  coveredCitiesCount: number;
  totalTargetHubs: number;
  totalTargetPremises: number;
  regions: ExpansionRegionCheck[];
}

export async function fetchDeveloperLicenseCatalog(): Promise<MtcLicenseAppCatalogItem[]> {
  const res = await fetch(apiUrl('/api/developer/catalog'));
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    apps?: MtcLicenseAppCatalogItem[];
    error?: string;
  };
  if (!res.ok || !data.ok || !Array.isArray(data.apps)) {
    throw new Error(data.error || `Catalog fetch failed (HTTP ${res.status}).`);
  }
  return data.apps;
}

export async function verifyDeveloperContract(
  input: DeveloperContractInput,
): Promise<DeveloperContractResult> {
  const res = await fetch(apiUrl('/api/developer/verify-contract'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<DeveloperContractResult> & {
    ok?: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok || !Array.isArray(data.checks)) {
    throw new Error(data.error || `Verification failed (HTTP ${res.status}).`);
  }
  return {
    score: data.score ?? 0,
    status: data.status ?? 'review',
    checks: data.checks,
    draftText: data.draftText ?? '',
    generatedAt: data.generatedAt ?? new Date().toISOString(),
  };
}

export async function scanDeveloperExpansion(
  existingCities: string[],
): Promise<ExpansionScanResult> {
  const res = await fetch(apiUrl('/api/developer/scan-expansion'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ existingCities }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ExpansionScanResult> & {
    ok?: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok || !Array.isArray(data.regions)) {
    throw new Error(data.error || `Expansion scan failed (HTTP ${res.status}).`);
  }
  return {
    checkedAt: data.checkedAt ?? new Date().toISOString(),
    coveredCitiesCount: data.coveredCitiesCount ?? 0,
    totalTargetHubs: data.totalTargetHubs ?? 50,
    totalTargetPremises: data.totalTargetPremises ?? 150,
    regions: data.regions,
  };
}

export async function invokeDeveloperAgentAi(req: {
  prompt: string;
  locale: Locale;
  useSearchGrounding?: boolean;
  hubsCount?: number;
  premisesCount?: number;
  existingCities?: string[];
}): Promise<{
  text: string;
  sources: { title: string; uri: string }[];
  timestamp: string;
}> {
  const res = await fetch(apiUrl('/api/ai/developer-agent'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    text?: string;
    sources?: { title: string; uri: string }[];
    timestamp?: string;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Developer agent failed (HTTP ${res.status}).`);
  }
  return {
    text: data.text ?? '',
    sources: data.sources ?? [],
    timestamp: data.timestamp ?? new Date().toISOString(),
  };
}




