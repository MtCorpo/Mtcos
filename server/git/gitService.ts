import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const DEFAULT_GITHUB_OWNER = 'mtcJODGN';
export const DEFAULT_GITHUB_REPO = 'Dillocrocodillo';

export interface GitFileEntry {
  path: string;
  statusCode: string;
  area: 'staged' | 'unstaged' | 'untracked';
}

export interface GitCommitEntry {
  hash: string;
  shortHash: string;
  subject: string;
  author: string;
  date: string;
}

export interface GitRemoteEntry {
  name: string;
  url: string;
  kind: 'fetch' | 'push';
}

export interface GitIgnoreAudit {
  exists: boolean;
  protectsEnv: boolean;
  protectsNodeModules: boolean;
  protectsDist: boolean;
  exposedSensitiveFiles: string[];
}

export interface GitHubReadinessAudit {
  defaultOwner: string;
  defaultRepo: string;
  hasPagesWorkflow: boolean;
  pagesDynamicBase: boolean;
  pagesHasSpaFallback: boolean;
  pagesPassesApiBase: boolean;
  hasApiBaseHelper: boolean;
  hasDockerfile: boolean;
  hasDockerignore: boolean;
  hasDeploymentGuide: boolean;
  hasEnvExample: boolean;
  totalAppFolders: number;
  appsWithHostingBundle: number;
  score: number;
}

export interface GitHubRepoSummary {
  name: string;
  fullName: string;
  htmlUrl: string;
  pagesUrl: string;
  defaultBranch: string;
  hasPages: boolean;
  isPrivate: boolean;
  updatedAt: string;
  description: string | null;
}

export interface GitHubInspectResult {
  ok: boolean;
  owner: string;
  repo: string;
  profileUrl: string;
  expectedRepoUrl: string;
  expectedPagesUrl: string;
  targetRepo: GitHubRepoSummary | null;
  repos: GitHubRepoSummary[];
  warning?: string;
  checkedAt: string;
}

export interface GitWorkspaceStatus {
  initialized: boolean;
  workspaceDir: string;
  branch: string | null;
  branches: string[];
  staged: GitFileEntry[];
  unstaged: GitFileEntry[];
  untracked: GitFileEntry[];
  totalChangedCount: number;
  commits: GitCommitEntry[];
  remotes: GitRemoteEntry[];
  diffStatSummary: string;
  gitignoreAudit: GitIgnoreAudit;
  githubReadiness: GitHubReadinessAudit;
  workspaceFileCount: number;
  topDirectories: string[];
  checkedAt: string;
}

export type GitActionType =
  | 'init_repo'
  | 'stage_all'
  | 'stage_files'
  | 'unstage_all'
  | 'commit'
  | 'create_branch'
  | 'switch_branch'
  | 'set_remote'
  | 'diff_stat'
  | 'scan_secrets'
  | 'configure_github_hosting'
  | 'connect_mtcjodgn_repo'
  | 'deploy_hosting_all_apps';

export interface GitExecuteRequest {
  action: GitActionType;
  message?: string;
  branchName?: string;
  remoteName?: string;
  remoteUrl?: string;
  files?: string[];
}

export interface GitExecuteResult {
  ok: boolean;
  action: GitActionType;
  commandPreview: string;
  stdout: string;
  stderr: string;
  summary: string;
  status: GitWorkspaceStatus;
}

const SENSITIVE_NAME_PATTERN = /(^|\/)(\.env($|\.(?!example$))|.*\.pem$|.*\.key$|.*service[-_]?account.*\.json$)/i;

const GITHUB_PAGES_WORKFLOW_TEMPLATE = `name: Deploy MTC OS frontend to GitHub Pages

on:
  push:
    branches:
      - main
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Set up Bun
        uses: oven-sh/setup-bun@v2

      - name: Install dependencies
        run: bun install --frozen-lockfile

      - name: Resolve Vite base path from repository name
        id: pages_base
        run: |
          REPO_NAME="\${{ github.event.repository.name }}"
          OWNER_LOWER="\$(echo "\${{ github.repository_owner }}" | tr '[:upper:]' '[:lower:]')"
          REPO_LOWER="\$(echo "\${REPO_NAME}" | tr '[:upper:]' '[:lower:]')"
          if [ "\${REPO_LOWER}" = "\${OWNER_LOWER}.github.io" ]; then
            echo "base=/" >> "$GITHUB_OUTPUT"
          else
            echo "base=/\${REPO_NAME}/" >> "$GITHUB_OUTPUT"
          fi

      - name: Build static frontend
        env:
          VITE_API_BASE_URL: \${{ vars.VITE_API_BASE_URL || secrets.VITE_API_BASE_URL || '' }}
        run: bunx vite build --base "\${{ steps.pages_base.outputs.base }}"

      - name: Prepare SPA fallback and disable Jekyll
        run: |
          touch dist/.nojekyll
          cp dist/index.html dist/404.html

      - name: Prepare public partner preview path
        run: |
          mkdir -p "$RUNNER_TEMP/partner-preview"
          cp -R dist/. "$RUNNER_TEMP/partner-preview/"
          mkdir -p dist/partner-preview
          cp -R "$RUNNER_TEMP/partner-preview/." dist/partner-preview/

      - name: Configure GitHub Pages
        uses: actions/configure-pages@v5

      - name: Upload Pages artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist

  deploy:
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
`;

const DOCKERFILE_TEMPLATE = `FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json* bun.lock* ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["npx", "tsx", "server.ts"]
`;

const DOCKERIGNORE_TEMPLATE = `node_modules
dist
.git
.env
.env.*
!.env.example
*.log
.DS_Store
`;

const API_BASE_TEMPLATE = `const rawBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

export const API_BASE_URL = rawBase.trim().replace(/\\/+$/, '');

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : \`/\${path}\`;
  return API_BASE_URL ? \`\${API_BASE_URL}\${normalized}\` : normalized;
}

export function hasExternalApiBase(): boolean {
  return API_BASE_URL.length > 0;
}
`;

async function runGit(
  cwd: string,
  args: string[],
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  try {
    const { stdout, stderr } = await execFileAsync('git', args, {
      cwd,
      timeout: 8000,
      maxBuffer: 1024 * 1024,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
      },
    });
    return { stdout: stdout.trimEnd(), stderr: stderr.trimEnd(), exitCode: 0 };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; code?: number; message?: string };
    return {
      stdout: (e.stdout ?? '').trimEnd(),
      stderr: (e.stderr ?? e.message ?? 'Git execution error').trimEnd(),
      exitCode: typeof e.code === 'number' ? e.code : 1,
    };
  }
}

function scanWorkspaceSummary(cwd: string): {
  workspaceFileCount: number;
  topDirectories: string[];
  sensitiveTopLevel: string[];
} {
  let workspaceFileCount = 0;
  const topDirectories: string[] = [];
  const sensitiveTopLevel: string[] = [];

  try {
    const entries = fs.readdirSync(cwd, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') {
        continue;
      }
      if (entry.isDirectory()) {
        topDirectories.push(entry.name);
        try {
          const sub = fs.readdirSync(path.join(cwd, entry.name));
          workspaceFileCount += sub.length;
        } catch {
          // ignore unreadable dir
        }
      } else {
        workspaceFileCount += 1;
        if (SENSITIVE_NAME_PATTERN.test(entry.name)) {
          sensitiveTopLevel.push(entry.name);
        }
      }
    }
  } catch {
    // ignore fs read errors
  }

  return {
    workspaceFileCount,
    topDirectories: topDirectories.sort(),
    sensitiveTopLevel,
  };
}

function auditGitIgnore(cwd: string, trackedOrListedFiles: string[]): GitIgnoreAudit {
  const gitignorePath = path.join(cwd, '.gitignore');
  const exists = fs.existsSync(gitignorePath);
  let raw = '';
  if (exists) {
    try {
      raw = fs.readFileSync(gitignorePath, 'utf8');
    } catch {
      raw = '';
    }
  }
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  const protectsEnv = lines.some((l) => l === '.env' || l === '.env*' || l === '.env.*');
  const protectsNodeModules = lines.some((l) => l.startsWith('node_modules'));
  const protectsDist = lines.some((l) => l.startsWith('dist'));

  const exposedSensitiveFiles = trackedOrListedFiles.filter((f) =>
    SENSITIVE_NAME_PATTERN.test(f),
  );

  return {
    exists,
    protectsEnv,
    protectsNodeModules,
    protectsDist,
    exposedSensitiveFiles,
  };
}

export function auditGitHubReadiness(cwd = process.cwd()): GitHubReadinessAudit {
  const workflowPath = path.join(cwd, '.github', 'workflows', 'deploy-pages.yml');
  const hasPagesWorkflow = fs.existsSync(workflowPath);
  let workflowText = '';
  if (hasPagesWorkflow) {
    try {
      workflowText = fs.readFileSync(workflowPath, 'utf8');
    } catch {
      workflowText = '';
    }
  }

  const pagesDynamicBase =
    hasPagesWorkflow &&
    (workflowText.includes('github.event.repository.name') || workflowText.includes('pages_base'));
  const pagesHasSpaFallback =
    hasPagesWorkflow && workflowText.includes('404.html') && workflowText.includes('.nojekyll');
  const pagesPassesApiBase = hasPagesWorkflow && workflowText.includes('VITE_API_BASE_URL');

  const hasApiBaseHelper = fs.existsSync(path.join(cwd, 'src', 'lib', 'apiBase.ts'));
  const hasDockerfile = fs.existsSync(path.join(cwd, 'Dockerfile'));
  const hasDockerignore = fs.existsSync(path.join(cwd, '.dockerignore'));
  const hasDeploymentGuide = fs.existsSync(path.join(cwd, 'DEPLOYMENT.md'));

  let hasEnvExample = false;
  const envExamplePath = path.join(cwd, '.env.example');
  if (fs.existsSync(envExamplePath)) {
    try {
      const envRaw = fs.readFileSync(envExamplePath, 'utf8');
      hasEnvExample = envRaw.includes('VITE_API_BASE_URL') && envRaw.includes('ALLOWED_ORIGINS');
    } catch {
      hasEnvExample = false;
    }
  }

  const appSlugs = listAppFolderSlugs(cwd);
  const appsWithHostingBundle = appSlugs.filter((slug) =>
    fs.existsSync(path.join(cwd, 'apps', slug, 'GITHUB_HOSTING_CONFIG.json')),
  ).length;

  const checks = [
    hasPagesWorkflow,
    pagesDynamicBase,
    pagesHasSpaFallback,
    pagesPassesApiBase,
    hasApiBaseHelper,
    hasDockerfile,
    hasDockerignore,
    hasDeploymentGuide,
    hasEnvExample,
  ];
  const passed = checks.filter(Boolean).length;
  const score = Math.round((passed / checks.length) * 100);

  return {
    defaultOwner: DEFAULT_GITHUB_OWNER,
    defaultRepo: DEFAULT_GITHUB_REPO,
    hasPagesWorkflow,
    pagesDynamicBase,
    pagesHasSpaFallback,
    pagesPassesApiBase,
    hasApiBaseHelper,
    hasDockerfile,
    hasDockerignore,
    hasDeploymentGuide,
    hasEnvExample,
    totalAppFolders: appSlugs.length,
    appsWithHostingBundle,
    score,
  };
}

function parsePorcelain(stdout: string): {
  staged: GitFileEntry[];
  unstaged: GitFileEntry[];
  untracked: GitFileEntry[];
} {
  const staged: GitFileEntry[] = [];
  const unstaged: GitFileEntry[] = [];
  const untracked: GitFileEntry[] = [];

  if (!stdout) return { staged, unstaged, untracked };

  for (const line of stdout.split(/\r?\n/)) {
    if (!line || line.length < 4) continue;
    const x = line[0];
    const y = line[1];
    const filePath = line.slice(3).trim();

    if (x === '?' && y === '?') {
      untracked.push({ path: filePath, statusCode: '??', area: 'untracked' });
      continue;
    }
    if (x !== ' ') {
      staged.push({ path: filePath, statusCode: x, area: 'staged' });
    }
    if (y !== ' ') {
      unstaged.push({ path: filePath, statusCode: y, area: 'unstaged' });
    }
  }

  return { staged, unstaged, untracked };
}

function isValidBranchName(name: string): boolean {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,62}$/.test(name)) return false;
  if (name.includes('..') || name.includes('//') || name.endsWith('.') || name.endsWith('.lock')) {
    return false;
  }
  return true;
}

function isValidRemoteName(name: string): boolean {
  return /^[a-zA-Z0-9_-]{1,24}$/.test(name);
}

function isValidRemoteUrl(url: string): boolean {
  if (!url || /\s/.test(url) || url.startsWith('-')) return false;
  return url.startsWith('https://') || url.startsWith('git@');
}

function isValidGitHubSegment(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(value) && !value.includes('..');
}

function parseRepoSlug(rawParam?: string): { owner: string; repo: string } {
  const cleaned = (rawParam ?? '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  if (!cleaned) {
    return { owner: DEFAULT_GITHUB_OWNER, repo: DEFAULT_GITHUB_REPO };
  }
  if (cleaned.includes('/')) {
    const [ownerPart, repoPart] = cleaned.split('/');
    if (ownerPart && repoPart && isValidGitHubSegment(ownerPart) && isValidGitHubSegment(repoPart)) {
      return { owner: ownerPart, repo: repoPart };
    }
  }
  if (isValidGitHubSegment(cleaned)) {
    return { owner: DEFAULT_GITHUB_OWNER, repo: cleaned };
  }
  return { owner: DEFAULT_GITHUB_OWNER, repo: DEFAULT_GITHUB_REPO };
}

export async function inspectGitHubTarget(rawOwner?: string, rawRepo?: string): Promise<GitHubInspectResult> {
  const owner = rawOwner && isValidGitHubSegment(rawOwner.trim()) ? rawOwner.trim() : DEFAULT_GITHUB_OWNER;
  const repo = rawRepo && isValidGitHubSegment(rawRepo.trim()) ? rawRepo.trim() : DEFAULT_GITHUB_REPO;
  const ownerLower = owner.toLowerCase();
  const profileUrl = `https://github.com/${owner}`;
  const expectedRepoUrl = `https://github.com/${owner}/${repo}`;
  const expectedPagesUrl =
    repo.toLowerCase() === `${ownerLower}.github.io`
      ? `https://${ownerLower}.github.io/`
      : `https://${ownerLower}.github.io/${repo}/`;
  const checkedAt = new Date().toISOString();

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'mtc-os-github-agent',
  };
  if (process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim().length > 0) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
  }

  let targetRepo: GitHubRepoSummary | null = null;
  let repos: GitHubRepoSummary[] = [];
  let warning: string | undefined;

  const mapRepo = (r: Record<string, unknown>): GitHubRepoSummary => {
    const rName = String(r.name ?? '');
    const fullName = String(r.full_name ?? `${owner}/${rName}`);
    const rOwner = fullName.split('/')[0]?.toLowerCase() || ownerLower;
    const pagesUrl =
      rName.toLowerCase() === `${rOwner}.github.io`
        ? `https://${rOwner}.github.io/`
        : `https://${rOwner}.github.io/${rName}/`;
    return {
      name: rName,
      fullName,
      htmlUrl: String(r.html_url ?? `https://github.com/${fullName}`),
      pagesUrl,
      defaultBranch: String(r.default_branch ?? 'main'),
      hasPages: Boolean(r.has_pages),
      isPrivate: Boolean(r.private),
      updatedAt: String(r.updated_at ?? checkedAt),
      description: typeof r.description === 'string' ? r.description : null,
    };
  };

  try {
    const [repoRes, listRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
        headers,
      }),
      fetch(
        `https://api.github.com/users/${encodeURIComponent(owner)}/repos?per_page=30&sort=updated`,
        { headers },
      ),
    ]);

    if (repoRes.ok) {
      const data = (await repoRes.json()) as Record<string, unknown>;
      targetRepo = mapRepo(data);
    } else if (repoRes.status === 404) {
      warning = `Repozytorium ${owner}/${repo} jest prywatne lub nie istnieje jeszcze publicznie na GitHub.`;
    } else if (repoRes.status === 403) {
      warning = 'Osiągnięto limit publicznego GitHub API (spróbuj za chwilę lub ustaw opcjonalny GITHUB_TOKEN po stronie serwera).';
    }

    if (listRes.ok) {
      const arr = (await listRes.json()) as unknown;
      if (Array.isArray(arr)) {
        repos = arr
          .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
          .map(mapRepo);
      }
    }
  } catch (err: unknown) {
    warning =
      err instanceof Error
        ? `Nie udało się połączyć z GitHub API: ${err.message}`
        : 'Błąd połączenia z GitHub API.';
  }

  return {
    ok: true,
    owner,
    repo,
    profileUrl,
    expectedRepoUrl,
    expectedPagesUrl,
    targetRepo,
    repos,
    warning,
    checkedAt,
  };
}

export async function getGitStatus(cwd = process.cwd()): Promise<GitWorkspaceStatus> {
  const checkedAt = new Date().toISOString();
  const wsSummary = scanWorkspaceSummary(cwd);
  const githubReadiness = auditGitHubReadiness(cwd);
  const insideRes = await runGit(cwd, ['rev-parse', '--is-inside-work-tree']);
  const initialized = insideRes.exitCode === 0 && insideRes.stdout === 'true';

  if (!initialized) {
    return {
      initialized: false,
      workspaceDir: path.basename(cwd),
      branch: null,
      branches: [],
      staged: [],
      unstaged: [],
      untracked: [],
      totalChangedCount: 0,
      commits: [],
      remotes: [],
      diffStatSummary: '',
      gitignoreAudit: auditGitIgnore(cwd, []),
      githubReadiness,
      workspaceFileCount: wsSummary.workspaceFileCount,
      topDirectories: wsSummary.topDirectories,
      checkedAt,
    };
  }

  const [branchRes, branchesRes, statusRes, logRes, remoteRes, diffStatRes, trackedRes] =
    await Promise.all([
      runGit(cwd, ['symbolic-ref', '--short', 'HEAD']),
      runGit(cwd, ['branch', '--format=%(refname:short)']),
      runGit(cwd, ['status', '--porcelain=v1']),
      runGit(cwd, ['log', '-n', '12', '--pretty=format:%H|%h|%s|%an|%ad', '--date=short']),
      runGit(cwd, ['remote', '-v']),
      runGit(cwd, ['diff', '--stat']),
      runGit(cwd, ['ls-files']),
    ]);

  const branch =
    branchRes.exitCode === 0 && branchRes.stdout
      ? branchRes.stdout.trim()
      : (await runGit(cwd, ['rev-parse', '--abbrev-ref', 'HEAD'])).stdout.trim() || 'main';

  const branches = branchesRes.stdout
    ? branchesRes.stdout
        .split(/\r?\n/)
        .map((b) => b.trim())
        .filter(Boolean)
    : [];

  const { staged, unstaged, untracked } = parsePorcelain(statusRes.stdout);

  const commits: GitCommitEntry[] = [];
  if (logRes.exitCode === 0 && logRes.stdout) {
    for (const line of logRes.stdout.split(/\r?\n/)) {
      const [hash, shortHash, subject, author, date] = line.split('|');
      if (hash && subject) {
        commits.push({
          hash,
          shortHash: shortHash ?? hash.slice(0, 7),
          subject,
          author: author ?? 'operator',
          date: date ?? '',
        });
      }
    }
  }

  const remotes: GitRemoteEntry[] = [];
  if (remoteRes.exitCode === 0 && remoteRes.stdout) {
    for (const line of remoteRes.stdout.split(/\r?\n/)) {
      const m = line.match(/^(\S+)\s+(\S+)\s+\((fetch|push)\)$/);
      if (m) {
        remotes.push({
          name: m[1],
          url: m[2],
          kind: m[3] as 'fetch' | 'push',
        });
      }
    }
  }

  const trackedFiles = trackedRes.stdout ? trackedRes.stdout.split(/\r?\n/).filter(Boolean) : [];
  const allSeenSensitiveCandidates = Array.from(
    new Set([
      ...trackedFiles,
      ...staged.map((f) => f.path),
      ...unstaged.map((f) => f.path),
      ...untracked.map((f) => f.path),
    ]),
  );

  return {
    initialized: true,
    workspaceDir: path.basename(cwd),
    branch,
    branches: branches.length > 0 ? branches : [branch],
    staged,
    unstaged,
    untracked,
    totalChangedCount: staged.length + unstaged.length + untracked.length,
    commits,
    remotes,
    diffStatSummary: diffStatRes.stdout,
    gitignoreAudit: auditGitIgnore(cwd, allSeenSensitiveCandidates),
    githubReadiness,
    workspaceFileCount: wsSummary.workspaceFileCount,
    topDirectories: wsSummary.topDirectories,
    checkedAt,
  };
}

function ensureHardenedGitIgnore(cwd: string): string[] {
  const gitignorePath = path.join(cwd, '.gitignore');
  const existing = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf8') : '';
  const lines = new Set(existing.split(/\r?\n/).map((l) => l.trim()));
  const required = [
    'node_modules/',
    'dist/',
    'build/',
    '*.log',
    '.env*',
    '!.env.example',
    '*.pem',
    '*.key',
  ];
  const added: string[] = [];
  const nextLines = existing ? existing.split(/\r?\n/) : [];
  for (const rule of required) {
    if (!lines.has(rule)) {
      nextLines.push(rule);
      added.push(rule);
    }
  }
  if (added.length > 0 || !fs.existsSync(gitignorePath)) {
    fs.writeFileSync(
      gitignorePath,
      `${nextLines.filter((l, idx) => l !== '' || idx < nextLines.length - 1).join('\n')}\n`,
      'utf8',
    );
  }
  return added;
}

function ensureGitHubHostingScaffold(cwd: string): string[] {
  const touched: string[] = [];

  const workflowDir = path.join(cwd, '.github', 'workflows');
  fs.mkdirSync(workflowDir, { recursive: true });
  const workflowPath = path.join(workflowDir, 'deploy-pages.yml');
  const currentWf = fs.existsSync(workflowPath) ? fs.readFileSync(workflowPath, 'utf8') : '';
  if (
    !currentWf.includes('github.event.repository.name') ||
    !currentWf.includes('404.html') ||
    !currentWf.includes('VITE_API_BASE_URL')
  ) {
    fs.writeFileSync(workflowPath, GITHUB_PAGES_WORKFLOW_TEMPLATE, 'utf8');
    touched.push('.github/workflows/deploy-pages.yml');
  }

  const dockerfilePath = path.join(cwd, 'Dockerfile');
  if (!fs.existsSync(dockerfilePath)) {
    fs.writeFileSync(dockerfilePath, DOCKERFILE_TEMPLATE, 'utf8');
    touched.push('Dockerfile');
  }

  const dockerignorePath = path.join(cwd, '.dockerignore');
  if (!fs.existsSync(dockerignorePath)) {
    fs.writeFileSync(dockerignorePath, DOCKERIGNORE_TEMPLATE, 'utf8');
    touched.push('.dockerignore');
  }

  const apiBaseDir = path.join(cwd, 'src', 'lib');
  const apiBasePath = path.join(apiBaseDir, 'apiBase.ts');
  if (!fs.existsSync(apiBasePath)) {
    fs.mkdirSync(apiBaseDir, { recursive: true });
    fs.writeFileSync(apiBasePath, API_BASE_TEMPLATE, 'utf8');
    touched.push('src/lib/apiBase.ts');
  }

  const addedIgnore = ensureHardenedGitIgnore(cwd);
  if (addedIgnore.length > 0) {
    touched.push(`.gitignore (+${addedIgnore.join(', ')})`);
  }

  return touched;
}

function listAppFolderSlugs(cwd: string): string[] {
  const appsRoot = path.join(cwd, 'apps');
  if (!fs.existsSync(appsRoot)) return [];
  try {
    return fs
      .readdirSync(appsRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && isValidGitHubSegment(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

export function deployHostingToAllApps(cwd = process.cwd()): {
  appCount: number;
  apps: { slug: string; repoName: string; pagesUrl: string; filesWritten: number }[];
  indexFile: string;
} {
  ensureGitHubHostingScaffold(cwd);
  const slugs = listAppFolderSlugs(cwd);
  const nowIso = new Date().toISOString();
  const results: { slug: string; repoName: string; pagesUrl: string; filesWritten: number }[] = [];

  for (const slug of slugs) {
    const appDir = path.join(cwd, 'apps', slug);
    const repoName = slug === 'dillo-ecosystem' ? DEFAULT_GITHUB_REPO : slug;
    const ownerLower = DEFAULT_GITHUB_OWNER.toLowerCase();
    const pagesUrl = `https://${ownerLower}.github.io/${repoName}/`;

    const wfDir = path.join(appDir, '.github', 'workflows');
    fs.mkdirSync(wfDir, { recursive: true });
    fs.writeFileSync(path.join(wfDir, 'deploy-pages.yml'), GITHUB_PAGES_WORKFLOW_TEMPLATE, 'utf8');
    fs.writeFileSync(path.join(appDir, 'Dockerfile'), DOCKERFILE_TEMPLATE, 'utf8');
    fs.writeFileSync(path.join(appDir, '.dockerignore'), DOCKERIGNORE_TEMPLATE, 'utf8');
    fs.writeFileSync(path.join(appDir, 'apiBase.ts'), API_BASE_TEMPLATE, 'utf8');

    const configPayload = {
      appSlug: slug,
      githubOwner: DEFAULT_GITHUB_OWNER,
      suggestedRepo: `${DEFAULT_GITHUB_OWNER}/${repoName}`,
      suggestedRepoUrl: `https://github.com/${DEFAULT_GITHUB_OWNER}/${repoName}`,
      expectedPagesUrl: pagesUrl,
      partnerPreviewUrl: `${pagesUrl}partner-preview/`,
      firebaseAuthorizedDomain: `${ownerLower}.github.io`,
      allowedOrigins: [`https://${ownerLower}.github.io`, 'https://mtcgrupa.github.io'],
      requiredActionsVariable: 'VITE_API_BASE_URL',
      requiredServerEnv: ['GEMINI_API_KEY', 'ALLOWED_ORIGINS', 'PORT'],
      managedBy: 'MTC_GIT_AGENT',
      updatedAt: nowIso,
    };
    fs.writeFileSync(
      path.join(appDir, 'GITHUB_HOSTING_CONFIG.json'),
      `${JSON.stringify(configPayload, null, 2)}\n`,
      'utf8',
    );

    const setupMd = `# GitHub Hosting Setup — ${slug}

Repozytorium docelowe: \`https://github.com/${DEFAULT_GITHUB_OWNER}/${repoName}\`
GitHub Pages URL: \`${pagesUrl}\`
Partner Preview: \`${pagesUrl}partner-preview/\`

## Pakiet wdrożony przez MTC_GIT_AGENT
- \`.github/workflows/deploy-pages.yml\` — automatyczne budowanie Vite z dynamicznym \`--base\`, \`404.html\`, \`.nojekyll\` i zmienną \`VITE_API_BASE_URL\`.
- \`Dockerfile\` i \`.dockerignore\` — uruchomienie pełnego backendu \`server.ts\` (Node 22, port 8080).
- \`apiBase.ts\` — skopiuj jako \`src/lib/apiBase.ts\` i kieruj wywołania \`/api/*\` przez \`apiUrl(...)\`.
- \`GITHUB_HOSTING_CONFIG.json\` — konfiguracja domen CORS i Firebase.

## 3 kroki uruchomienia
1. Skopiuj powyższe pliki do repozytorium \`${DEFAULT_GITHUB_OWNER}/${repoName}\` i wypchnij na gałąź \`main\`.
2. W repozytorium GitHub ustaw **Settings → Pages → Source: GitHub Actions** oraz (dla funkcji AI/API) zmienną \`VITE_API_BASE_URL\` w **Settings → Secrets and variables → Actions → Variables**.
3. W konsoli Firebase (**Authentication → Settings → Authorized domains**) dodaj \`${ownerLower}.github.io\`.
`;
    fs.writeFileSync(path.join(appDir, 'HOSTING_SETUP_PL.md'), setupMd, 'utf8');

    results.push({ slug, repoName, pagesUrl, filesWritten: 6 });
  }

  const indexPath = path.join(cwd, 'apps', 'GITHUB_HOSTING_INDEX.json');
  fs.mkdirSync(path.join(cwd, 'apps'), { recursive: true });
  fs.writeFileSync(
    indexPath,
    `${JSON.stringify(
      {
        generatedAt: nowIso,
        managedBy: 'MTC_GIT_AGENT',
        githubOwner: DEFAULT_GITHUB_OWNER,
        primaryRepo: `${DEFAULT_GITHUB_OWNER}/${DEFAULT_GITHUB_REPO}`,
        totalApps: results.length,
        apps: results,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  return { appCount: results.length, apps: results, indexFile: 'apps/GITHUB_HOSTING_INDEX.json' };
}

export async function executeGitAction(
  req: GitExecuteRequest,
  cwd = process.cwd(),
): Promise<GitExecuteResult> {
  const action = req.action;

  if (action === 'deploy_hosting_all_apps') {
    const deployed = deployHostingToAllApps(cwd);
    const statusAfter = await getGitStatus(cwd);
    return {
      ok: true,
      action,
      commandPreview: `deploy github hosting bundle -> apps/* (${deployed.appCount} apps)`,
      stdout: [
        `Wdrożono pakiet GitHub Hosting do ${deployed.appCount} folderów aplikacji:`,
        ...deployed.apps.map((a) => `- apps/${a.slug}/ → ${a.pagesUrl}`),
        `Indeks: ${deployed.indexFile}`,
      ].join('\n'),
      stderr: '',
      summary: `Wdrożono konfigurację GitHub Hosting (Pages + Dockerfile + apiBase.ts) do wszystkich ${deployed.appCount} aplikacji w apps/.`,
      status: statusAfter,
    };
  }

  if (action === 'configure_github_hosting') {
    const touched = ensureGitHubHostingScaffold(cwd);
    const statusAfter = await getGitStatus(cwd);
    return {
      ok: true,
      action,
      commandPreview: 'configure github pages + dockerfile + apiBase + .gitignore',
      stdout:
        touched.length > 0
          ? `Zaktualizowano pliki:\n- ${touched.join('\n- ')}`
          : `Wszystkie pliki GitHub Hosting są już poprawnie skonfigurowane (gotowość ${statusAfter.githubReadiness.score}%).`,
      stderr: '',
      summary: `Struktura GitHub Hosting zweryfikowana (gotowość ${statusAfter.githubReadiness.score}%).`,
      status: statusAfter,
    };
  }

  if (action === 'connect_mtcjodgn_repo') {
    const { owner, repo } = parseRepoSlug(req.remoteUrl || req.message || req.branchName);
    const targetUrl = `https://github.com/${owner}/${repo}.git`;
    const current = await getGitStatus(cwd);
    if (!current.initialized) {
      await executeGitAction({ action: 'init_repo', branchName: 'main' }, cwd);
    }
    const postInit = await getGitStatus(cwd);
    const hasOrigin = postInit.remotes.some((r) => r.name === 'origin');
    const args = hasOrigin
      ? ['remote', 'set-url', 'origin', targetUrl]
      : ['remote', 'add', 'origin', targetUrl];
    const res = await runGit(cwd, args);
    const statusAfter = await getGitStatus(cwd);
    return {
      ok: res.exitCode === 0,
      action,
      commandPreview: `git ${args.join(' ')}`,
      stdout: res.stdout || `origin -> ${targetUrl}`,
      stderr: res.stderr,
      summary:
        res.exitCode === 0
          ? `Podpięto repozytorium GitHub: ${owner}/${repo}.`
          : res.stderr || 'Nie udało się podpiąć repozytorium GitHub.',
      status: statusAfter,
    };
  }

  if (action === 'init_repo') {
    const requestedBranch =
      req.branchName && isValidBranchName(req.branchName.trim())
        ? req.branchName.trim()
        : 'main';
    const currentStatus = await getGitStatus(cwd);
    const addedIgnoreRules = ensureHardenedGitIgnore(cwd);

    if (currentStatus.initialized) {
      const statusAfter = await getGitStatus(cwd);
      return {
        ok: true,
        action,
        commandPreview: `git status (already initialized on ${statusAfter.branch})`,
        stdout: addedIgnoreRules.length
          ? `Added .gitignore protection rules: ${addedIgnoreRules.join(', ')}`
          : 'Repository already initialized.',
        stderr: '',
        summary: `Repozytorium Git jest już aktywne na gałęzi "${statusAfter.branch}".`,
        status: statusAfter,
      };
    }

    const initRes = await runGit(cwd, ['init', '-b', requestedBranch]);
    if (initRes.exitCode !== 0) {
      const fallbackInit = await runGit(cwd, ['init']);
      if (fallbackInit.exitCode !== 0) {
        return {
          ok: false,
          action,
          commandPreview: `git init -b ${requestedBranch}`,
          stdout: fallbackInit.stdout,
          stderr: fallbackInit.stderr,
          summary: 'Nie udało się zainicjować repozytorium Git.',
          status: await getGitStatus(cwd),
        };
      }
      await runGit(cwd, ['symbolic-ref', 'HEAD', `refs/heads/${requestedBranch}`]);
    }

    const nameRes = await runGit(cwd, ['config', '--get', 'user.name']);
    if (!nameRes.stdout) {
      await runGit(cwd, ['config', 'user.name', 'MTC OS Operator']);
    }
    const emailRes = await runGit(cwd, ['config', '--get', 'user.email']);
    if (!emailRes.stdout) {
      await runGit(cwd, ['config', 'user.email', 'ops@mtc-os.local']);
    }

    const statusAfter = await getGitStatus(cwd);
    return {
      ok: true,
      action,
      commandPreview: `git init -b ${requestedBranch}`,
      stdout: [initRes.stdout, addedIgnoreRules.length ? `.gitignore +[${addedIgnoreRules.join(', ')}]` : '']
        .filter(Boolean)
        .join('\n'),
      stderr: initRes.stderr,
      summary: `Zainicjowano repozytorium Git (gałąź "${requestedBranch}") i zweryfikowano ochronę .gitignore.`,
      status: statusAfter,
    };
  }

  const preStatus = await getGitStatus(cwd);
  if (!preStatus.initialized) {
    return {
      ok: false,
      action,
      commandPreview: `git ${action}`,
      stdout: '',
      stderr: 'Repository is not initialized yet. Run init_repo first.',
      summary: 'Repozytorium Git nie jest jeszcze zainicjowane — najpierw uruchom inicjalizację (git init).',
      status: preStatus,
    };
  }

  if (action === 'scan_secrets') {
    const addedIgnoreRules = ensureHardenedGitIgnore(cwd);
    const statusAfter = await getGitStatus(cwd);
    const exposed = statusAfter.gitignoreAudit.exposedSensitiveFiles;
    return {
      ok: exposed.length === 0,
      action,
      commandPreview: 'git ls-files + .gitignore security audit',
      stdout:
        exposed.length > 0
          ? `WARNING — sensitive files detected: ${exposed.join(', ')}`
          : `OK — .env* protected (${statusAfter.gitignoreAudit.protectsEnv}), node_modules ignored (${statusAfter.gitignoreAudit.protectsNodeModules}). ${addedIgnoreRules.length ? `Added rules: ${addedIgnoreRules.join(', ')}` : ''}`,
      stderr: '',
      summary:
        exposed.length > 0
          ? `Wykryto wrażliwe pliki widoczne dla Git: ${exposed.join(', ')}. Usuń je ze stage przed commitem.`
          : 'Audyt .gitignore i sekretów zakończony czysto — brak narażonych kluczy w plikach śledzonych.',
      status: statusAfter,
    };
  }

  if (action === 'stage_all') {
    ensureHardenedGitIgnore(cwd);
    const addRes = await runGit(cwd, ['add', '-A']);
    const statusAfter = await getGitStatus(cwd);
    const sensitiveStaged = statusAfter.staged.filter((f) => SENSITIVE_NAME_PATTERN.test(f.path));
    if (sensitiveStaged.length > 0) {
      await runGit(cwd, ['reset', 'HEAD', '--', ...sensitiveStaged.map((f) => f.path)]);
      const cleanedStatus = await getGitStatus(cwd);
      return {
        ok: true,
        action,
        commandPreview: 'git add -A (z blokadą plików wrażliwych)',
        stdout: `${addRes.stdout}\nAuto-excluded sensitive files: ${sensitiveStaged.map((f) => f.path).join(', ')}`.trim(),
        stderr: addRes.stderr,
        summary: `Dodano pliki do stage (${cleanedStatus.staged.length}), automatycznie pominięto wrażliwe pliki.`,
        status: cleanedStatus,
      };
    }
    return {
      ok: addRes.exitCode === 0,
      action,
      commandPreview: 'git add -A',
      stdout: addRes.stdout || `Staged ${statusAfter.staged.length} files.`,
      stderr: addRes.stderr,
      summary:
        addRes.exitCode === 0
          ? `Dodano zmiany do poczekalni stage (${statusAfter.staged.length} plików).`
          : 'Błąd podczas dodawania plików do stage.',
      status: statusAfter,
    };
  }

  if (action === 'stage_files') {
    const rawFiles = Array.isArray(req.files) ? req.files : [];
    const safePaths = rawFiles
      .map((f) => f.trim())
      .filter((f) => f && !f.startsWith('-') && !SENSITIVE_NAME_PATTERN.test(f))
      .filter((f) => {
        const resolved = path.resolve(cwd, f);
        return resolved.startsWith(`${path.resolve(cwd)}${path.sep}`);
      });

    if (safePaths.length === 0) {
      return {
        ok: false,
        action,
        commandPreview: 'git add -- <files>',
        stdout: '',
        stderr: 'No valid safe file paths provided.',
        summary: 'Nie wskazano bezpiecznych ścieżek plików do dodania.',
        status: preStatus,
      };
    }

    const addRes = await runGit(cwd, ['add', '--', ...safePaths]);
    const statusAfter = await getGitStatus(cwd);
    return {
      ok: addRes.exitCode === 0,
      action,
      commandPreview: `git add -- ${safePaths.join(' ')}`,
      stdout: addRes.stdout,
      stderr: addRes.stderr,
      summary:
        addRes.exitCode === 0
          ? `Dodano wybrane pliki do stage (${safePaths.length}).`
          : 'Nie udało się dodać wskazanych plików.',
      status: statusAfter,
    };
  }

  if (action === 'unstage_all') {
    const resetRes = await runGit(cwd, ['reset', 'HEAD']);
    const statusAfter = await getGitStatus(cwd);
    return {
      ok: resetRes.exitCode === 0,
      action,
      commandPreview: 'git reset HEAD',
      stdout: resetRes.stdout,
      stderr: resetRes.stderr,
      summary: 'Wycofano pliki ze stage (zmiany w plikach zachowane).',
      status: statusAfter,
    };
  }

  if (action === 'commit') {
    const msg = (req.message ?? '').trim().slice(0, 240);
    if (!msg) {
      return {
        ok: false,
        action,
        commandPreview: 'git commit -m "..."',
        stdout: '',
        stderr: 'Commit message cannot be empty.',
        summary: 'Podaj treść komunikatu commit.',
        status: preStatus,
      };
    }

    const nameRes = await runGit(cwd, ['config', '--get', 'user.name']);
    if (!nameRes.stdout) await runGit(cwd, ['config', 'user.name', 'MTC OS Operator']);
    const emailRes = await runGit(cwd, ['config', '--get', 'user.email']);
    if (!emailRes.stdout) await runGit(cwd, ['config', 'user.email', 'ops@mtc-os.local']);

    if (preStatus.staged.length === 0 && preStatus.totalChangedCount > 0) {
      await executeGitAction({ action: 'stage_all' }, cwd);
    }

    const commitRes = await runGit(cwd, ['commit', '-m', msg]);
    const statusAfter = await getGitStatus(cwd);
    return {
      ok: commitRes.exitCode === 0,
      action,
      commandPreview: `git commit -m "${msg}"`,
      stdout: commitRes.stdout,
      stderr: commitRes.stderr,
      summary:
        commitRes.exitCode === 0
          ? `Utworzono commit: "${msg}".`
          : commitRes.stderr || 'Commit nie został utworzony (sprawdź czy są zmiany w stage).',
      status: statusAfter,
    };
  }

  if (action === 'create_branch') {
    const branchName = (req.branchName ?? '').trim();
    if (!isValidBranchName(branchName)) {
      return {
        ok: false,
        action,
        commandPreview: `git checkout -b ${branchName}`,
        stdout: '',
        stderr: 'Invalid branch name.',
        summary: 'Niepoprawna nazwa gałęzi (użyj liter, cyfr, /, -, _).',
        status: preStatus,
      };
    }
    const res = await runGit(cwd, ['checkout', '-b', branchName]);
    const statusAfter = await getGitStatus(cwd);
    return {
      ok: res.exitCode === 0,
      action,
      commandPreview: `git checkout -b ${branchName}`,
      stdout: res.stdout,
      stderr: res.stderr,
      summary:
        res.exitCode === 0
          ? `Utworzono i przełączono na nową gałąź "${branchName}".`
          : res.stderr || 'Nie udało się utworzyć gałęzi.',
      status: statusAfter,
    };
  }

  if (action === 'switch_branch') {
    const branchName = (req.branchName ?? '').trim();
    if (!isValidBranchName(branchName)) {
      return {
        ok: false,
        action,
        commandPreview: `git checkout ${branchName}`,
        stdout: '',
        stderr: 'Invalid branch name.',
        summary: 'Niepoprawna nazwa gałęzi.',
        status: preStatus,
      };
    }
    const res = await runGit(cwd, ['checkout', branchName]);
    const statusAfter = await getGitStatus(cwd);
    return {
      ok: res.exitCode === 0,
      action,
      commandPreview: `git checkout ${branchName}`,
      stdout: res.stdout,
      stderr: res.stderr,
      summary:
        res.exitCode === 0
          ? `Przełączono na gałąź "${branchName}".`
          : res.stderr || 'Nie udało się przełączyć gałęzi.',
      status: statusAfter,
    };
  }

  if (action === 'set_remote') {
    const remoteName = (req.remoteName ?? 'origin').trim();
    const remoteUrl = (req.remoteUrl ?? '').trim();
    if (!isValidRemoteName(remoteName) || !isValidRemoteUrl(remoteUrl)) {
      return {
        ok: false,
        action,
        commandPreview: `git remote set-url ${remoteName} ${remoteUrl}`,
        stdout: '',
        stderr: 'Remote URL must start with https:// or git@ and contain no spaces.',
        summary: 'Podaj poprawny adres zdalnego repozytorium (https://... lub git@...).',
        status: preStatus,
      };
    }
    const hasRemote = preStatus.remotes.some((r) => r.name === remoteName);
    const args = hasRemote
      ? ['remote', 'set-url', remoteName, remoteUrl]
      : ['remote', 'add', remoteName, remoteUrl];
    const res = await runGit(cwd, args);
    const statusAfter = await getGitStatus(cwd);
    return {
      ok: res.exitCode === 0,
      action,
      commandPreview: `git ${args.join(' ')}`,
      stdout: res.stdout,
      stderr: res.stderr,
      summary:
        res.exitCode === 0
          ? `Skonfigurowano zdalne repozytorium "${remoteName}" → ${remoteUrl}.`
          : res.stderr || 'Nie udało się zapisać remote.',
      status: statusAfter,
    };
  }

  if (action === 'diff_stat') {
    const [unstagedStat, stagedStat] = await Promise.all([
      runGit(cwd, ['diff', '--stat']),
      runGit(cwd, ['diff', '--cached', '--stat']),
    ]);
    const combined = [
      stagedStat.stdout ? `Staged:\n${stagedStat.stdout}` : '',
      unstagedStat.stdout ? `Unstaged:\n${unstagedStat.stdout}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    return {
      ok: true,
      action,
      commandPreview: 'git diff --stat',
      stdout: combined || 'Brak różnic diff względem HEAD (sprawdź pliki untracked).',
      stderr: '',
      summary: 'Pobrano podsumowanie zmian (diff --stat).',
      status: preStatus,
    };
  }

  return {
    ok: false,
    action,
    commandPreview: `git ${action}`,
    stdout: '',
    stderr: 'Unsupported Git action.',
    summary: 'Nieobsługiwana operacja Git.',
    status: preStatus,
  };
}
