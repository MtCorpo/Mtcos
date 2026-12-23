import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_GITHUB_OWNER, DEFAULT_GITHUB_REPO } from '../git/gitService.js';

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

export const FREE_HOSTING_PROVIDERS: FreeHostingProviderInfo[] = [
  {
    id: 'cloudflare-pages',
    name: 'Cloudflare Pages',
    role: 'hybrid',
    costLabelPl: '0 zł (plan Free)',
    bandwidthLabelPl: 'Transfer bez limitu',
    commercialNotePl: 'Dozwolone projekty komercyjne i firmowe',
    bestForPl: 'Najlepszy wybór dla głównych stron, sklepów i aplikacji SPA',
    configFiles: ['_redirects', 'wrangler.toml'],
    deployCommand: 'npx wrangler pages deploy dist --project-name=<REPO>',
    signupUrl: 'https://pages.cloudflare.com/',
  },
  {
    id: 'github-pages',
    name: 'GitHub Pages',
    role: 'static',
    costLabelPl: '0 zł (repo publiczne)',
    bandwidthLabelPl: 'Do 100 GB / mies. (limit miękki)',
    commercialNotePl: 'Głównie dokumentacja, wizytówki i podglądy',
    bestForPl: 'Szybkie strony prosto z GitHub Actions (już gotowe w repo)',
    configFiles: ['.github/workflows/deploy-pages.yml'],
    deployCommand: 'git push origin main',
    signupUrl: 'https://pages.github.com/',
  },
  {
    id: 'firebase-hosting',
    name: 'Firebase Hosting',
    role: 'static',
    costLabelPl: '0 zł (plan Spark)',
    bandwidthLabelPl: '10 GB storage / 360 MB dziennie',
    commercialNotePl: 'Wspólna domena i projekt z Firebase Auth / Firestore',
    bestForPl: 'Aplikacje mocno połączone z logowaniem Firebase i bazą',
    configFiles: ['firebase.hosting.json'],
    deployCommand: 'npx firebase deploy --only hosting --config firebase.hosting.json',
    signupUrl: 'https://firebase.google.com/docs/hosting',
  },
  {
    id: 'netlify',
    name: 'Netlify',
    role: 'hybrid',
    costLabelPl: '0 zł (plan Starter)',
    bandwidthLabelPl: '100 GB / mies. + 300 min build',
    commercialNotePl: 'Wygodne formularze, podglądy PR i darmowy SSL',
    bestForPl: 'Szybkie landing page i kampanie produktowe',
    configFiles: ['netlify.toml'],
    deployCommand: 'npx netlify deploy --prod --dir=dist',
    signupUrl: 'https://www.netlify.com/',
  },
  {
    id: 'vercel',
    name: 'Vercel',
    role: 'hybrid',
    costLabelPl: '0 zł (plan Hobby)',
    bandwidthLabelPl: '100 GB / mies.',
    commercialNotePl: 'Hobby tylko do projektów niekomercyjnych',
    bestForPl: 'Testy, prototypy i środowiska deweloperskie',
    configFiles: ['vercel.json'],
    deployCommand: 'npx vercel --prod',
    signupUrl: 'https://vercel.com/',
  },
  {
    id: 'render',
    name: 'Render (Backend API)',
    role: 'backend',
    costLabelPl: '0 zł (plan Free Web Service)',
    bandwidthLabelPl: '750 godz./mies. (usypia po bezczynności)',
    commercialNotePl: 'Uruchamia Node/Express server.ts i agenty AI z Dockera',
    bestForPl: 'Wspólny darmowy backend API dla wszystkich stron statycznych',
    configFiles: ['render.yaml'],
    deployCommand: 'Połącz repo na render.com -> Blueprint (render.yaml)',
    signupUrl: 'https://render.com/',
  },
];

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

export interface FreeHostingGenerateResult {
  ok: boolean;
  updatedApps: number;
  filesWritten: number;
  providers: FreeHostingProviderId[];
  indexFile: string;
  status: FreeHostingStatusReport;
}

const ALL_PROVIDER_IDS: FreeHostingProviderId[] = [
  'github-pages',
  'cloudflare-pages',
  'firebase-hosting',
  'netlify',
  'vercel',
  'render',
];

function listAppSlugs(cwd: string): string[] {
  const appsDir = path.join(cwd, 'apps');
  if (!fs.existsSync(appsDir)) return [];
  return fs
    .readdirSync(appsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b));
}

function repoNameForSlug(slug: string): string {
  return slug === 'dillo-ecosystem' ? DEFAULT_GITHUB_REPO : slug;
}

function buildCloudflareRedirects(): string {
  return `/* /index.html 200\n`;
}

function buildWranglerToml(projectName: string): string {
  return `name = "${projectName.toLowerCase()}"
pages_build_output_dir = "dist"
compatibility_date = "2025-01-01"

# Ustaw zmienną VITE_API_BASE_URL w panelu Cloudflare Pages -> Settings -> Environment variables
# (np. URL darmowego backendu Render z render.yaml). Nie wpisuj tutaj żadnych kluczy API!
`;
}

function buildNetlifyToml(): string {
  return `[build]
  command = "npm run build"
  publish = "dist"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200

[[headers]]
  for = "/*"
  [headers.values]
    X-Frame-Options = "SAMEORIGIN"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
`;
}

function buildVercelJson(): string {
  return JSON.stringify(
    {
      buildCommand: 'npm run build',
      outputDirectory: 'dist',
      rewrites: [{ source: '/(.*)', destination: '/index.html' }],
      headers: [
        {
          source: '/(.*)',
          headers: [
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          ],
        },
      ],
    },
    null,
    2,
  );
}

function buildFirebaseHostingJson(siteId: string): string {
  return JSON.stringify(
    {
      hosting: {
        site: siteId.toLowerCase(),
        public: 'dist',
        ignore: ['firebase.json', '**/.*', '**/node_modules/**'],
        rewrites: [{ source: '**', destination: '/index.html' }],
        headers: [
          {
            source: '**/*.@(js|css|svg|png|jpg|jpeg|webp|woff2)',
            headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
          },
        ],
      },
    },
    null,
    2,
  );
}

function buildRenderYaml(serviceName: string): string {
  return `services:
  - type: web
    name: ${serviceName.toLowerCase()}-api
    runtime: docker
    plan: free
    region: frankfurt
    autoDeploy: true
    dockerfilePath: ./Dockerfile
    envVars:
      - key: NODE_ENV
        value: production
      - key: PORT
        value: 8080
      - key: GEMINI_API_KEY
        sync: false
      - key: ALLOWED_ORIGINS
        value: https://${DEFAULT_GITHUB_OWNER.toLowerCase()}.github.io,https://${serviceName.toLowerCase()}.pages.dev
`;
}

export function getFreeHostingStatus(cwd: string = process.cwd()): FreeHostingStatusReport {
  const slugs = listAppSlugs(cwd);
  const apps: AppFreeHostingAudit[] = slugs.map((slug) => {
    const appDir = path.join(cwd, 'apps', slug);
    const repoName = repoNameForSlug(slug);
    const lowerRepo = repoName.toLowerCase();
    const hasGitHubPages = fs.existsSync(path.join(appDir, '.github', 'workflows', 'deploy-pages.yml'));
    const hasCloudflarePages =
      fs.existsSync(path.join(appDir, '_redirects')) &&
      fs.existsSync(path.join(appDir, 'wrangler.toml'));
    const hasFirebaseHosting = fs.existsSync(path.join(appDir, 'firebase.hosting.json'));
    const hasNetlify = fs.existsSync(path.join(appDir, 'netlify.toml'));
    const hasVercel = fs.existsSync(path.join(appDir, 'vercel.json'));
    const hasRenderBackend = fs.existsSync(path.join(appDir, 'render.yaml'));
    const hasDockerfile = fs.existsSync(path.join(appDir, 'Dockerfile'));
    const hasApiBase = fs.existsSync(path.join(appDir, 'apiBase.ts'));

    const checks = [
      hasGitHubPages,
      hasCloudflarePages,
      hasFirebaseHosting,
      hasNetlify,
      hasVercel,
      hasRenderBackend,
    ];
    const readinessCount = checks.filter(Boolean).length;

    const cliCommands: Record<FreeHostingProviderId, string> = {
      'cloudflare-pages': `npx wrangler pages deploy dist --project-name=${lowerRepo}`,
      'github-pages': `gh repo edit ${DEFAULT_GITHUB_OWNER}/${repoName} --enable-pages --branch main`,
      'firebase-hosting': `npx firebase deploy --only hosting --config firebase.hosting.json`,
      netlify: `npx netlify deploy --prod --dir=dist --site=${lowerRepo}`,
      vercel: `npx vercel --prod`,
      render: `https://dashboard.render.com/blueprints (wybierz repo ${DEFAULT_GITHUB_OWNER}/${repoName} i render.yaml)`,
    };

    const recommendedPrimary: FreeHostingProviderId =
      slug === 'dillo-ecosystem' || slug === 'dillo-shop' || slug === 'wholesale-xml'
        ? 'cloudflare-pages'
        : 'cloudflare-pages';

    return {
      slug,
      repoName,
      githubRepoUrl: `https://github.com/${DEFAULT_GITHUB_OWNER}/${repoName}`,
      pagesUrl: `https://${DEFAULT_GITHUB_OWNER.toLowerCase()}.github.io/${repoName}/`,
      cloudflarePreviewUrl: `https://${lowerRepo}.pages.dev/`,
      recommendedPrimary,
      hasGitHubPages,
      hasCloudflarePages,
      hasFirebaseHosting,
      hasNetlify,
      hasVercel,
      hasRenderBackend,
      hasDockerfile,
      hasApiBase,
      readinessCount,
      maxCount: checks.length,
      cliCommands,
    };
  });

  const appsFullyConfigured = apps.filter((a) => a.readinessCount === a.maxCount).length;

  return {
    generatedAt: new Date().toISOString(),
    githubOwner: DEFAULT_GITHUB_OWNER,
    primaryRepo: `${DEFAULT_GITHUB_OWNER}/${DEFAULT_GITHUB_REPO}`,
    totalApps: apps.length,
    appsFullyConfigured,
    providers: FREE_HOSTING_PROVIDERS,
    apps,
  };
}

export function generateFreeHostingConfigs(options: {
  cwd?: string;
  targetSlug?: string;
  providers?: FreeHostingProviderId[];
}): FreeHostingGenerateResult {
  const cwd = options.cwd ?? process.cwd();
  const requestedProviders =
    options.providers && options.providers.length > 0
      ? options.providers.filter((p) => ALL_PROVIDER_IDS.includes(p))
      : ALL_PROVIDER_IDS;
  const activeProviders = requestedProviders.length > 0 ? requestedProviders : ALL_PROVIDER_IDS;

  const allSlugs = listAppSlugs(cwd);
  const targetSlugs =
    options.targetSlug && options.targetSlug !== 'all'
      ? allSlugs.filter((s) => s === options.targetSlug)
      : allSlugs;

  if (targetSlugs.length === 0) {
    throw new Error(`Nie znaleziono aplikacji "${options.targetSlug ?? ''}" w folderze apps/.`);
  }

  let filesWritten = 0;

  for (const slug of targetSlugs) {
    const appDir = path.join(cwd, 'apps', slug);
    const repoName = repoNameForSlug(slug);
    const lowerRepo = repoName.toLowerCase();
    fs.mkdirSync(appDir, { recursive: true });

    const writtenList: string[] = [];

    if (activeProviders.includes('cloudflare-pages')) {
      fs.writeFileSync(path.join(appDir, '_redirects'), buildCloudflareRedirects(), 'utf8');
      fs.writeFileSync(path.join(appDir, 'wrangler.toml'), buildWranglerToml(lowerRepo), 'utf8');
      writtenList.push('_redirects', 'wrangler.toml');
    }

    if (activeProviders.includes('netlify')) {
      fs.writeFileSync(path.join(appDir, 'netlify.toml'), buildNetlifyToml(), 'utf8');
      writtenList.push('netlify.toml');
    }

    if (activeProviders.includes('vercel')) {
      fs.writeFileSync(path.join(appDir, 'vercel.json'), `${buildVercelJson()}\n`, 'utf8');
      writtenList.push('vercel.json');
    }

    if (activeProviders.includes('firebase-hosting')) {
      fs.writeFileSync(
        path.join(appDir, 'firebase.hosting.json'),
        `${buildFirebaseHostingJson(lowerRepo)}\n`,
        'utf8',
      );
      writtenList.push('firebase.hosting.json');
    }

    if (activeProviders.includes('render')) {
      fs.writeFileSync(path.join(appDir, 'render.yaml'), buildRenderYaml(lowerRepo), 'utf8');
      writtenList.push('render.yaml');
    }

    const planSummary = {
      generatedAt: new Date().toISOString(),
      managedBy: 'MTC_HOSTING_AGENT',
      slug,
      repoName,
      githubRepoUrl: `https://github.com/${DEFAULT_GITHUB_OWNER}/${repoName}`,
      freeStack: {
        primaryFrontend: 'cloudflare-pages',
        fallbackFrontend: 'github-pages',
        firebaseAuthDomain: `${lowerRepo}.pages.dev`,
        backendApiFree: 'render (render.yaml -> plan: free, Docker)',
      },
      generatedProviders: activeProviders,
      generatedFiles: writtenList,
    };

    fs.writeFileSync(
      path.join(appDir, 'FREE_HOSTING_PLAN.json'),
      `${JSON.stringify(planSummary, null, 2)}\n`,
      'utf8',
    );
    writtenList.push('FREE_HOSTING_PLAN.json');

    filesWritten += writtenList.length;
  }

  const status = getFreeHostingStatus(cwd);
  const indexPath = path.join(cwd, 'apps', 'FREE_HOSTING_INDEX.json');
  fs.writeFileSync(
    indexPath,
    `${JSON.stringify(
      {
        generatedAt: status.generatedAt,
        managedBy: 'MTC_HOSTING_AGENT',
        githubOwner: status.githubOwner,
        totalApps: status.totalApps,
        appsFullyConfigured: status.appsFullyConfigured,
        apps: status.apps.map((a) => ({
          slug: a.slug,
          repoName: a.repoName,
          cloudflarePreviewUrl: a.cloudflarePreviewUrl,
          pagesUrl: a.pagesUrl,
          readinessCount: a.readinessCount,
          maxCount: a.maxCount,
        })),
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  return {
    ok: true,
    updatedApps: targetSlugs.length,
    filesWritten,
    providers: activeProviders,
    indexFile: 'apps/FREE_HOSTING_INDEX.json',
    status,
  };
}
