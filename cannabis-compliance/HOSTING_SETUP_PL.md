# GitHub Hosting Setup — cannabis-compliance

Repozytorium docelowe: `https://github.com/mtcJODGN/cannabis-compliance`
GitHub Pages URL: `https://mtcjodgn.github.io/cannabis-compliance/`
Partner Preview: `https://mtcjodgn.github.io/cannabis-compliance/partner-preview/`

## Pakiet wdrożony przez MTC_GIT_AGENT
- `.github/workflows/deploy-pages.yml` — automatyczne budowanie Vite z dynamicznym `--base`, `404.html`, `.nojekyll` i zmienną `VITE_API_BASE_URL`.
- `Dockerfile` i `.dockerignore` — uruchomienie pełnego backendu `server.ts` (Node 22, port 8080).
- `apiBase.ts` — skopiuj jako `src/lib/apiBase.ts` i kieruj wywołania `/api/*` przez `apiUrl(...)`.
- `GITHUB_HOSTING_CONFIG.json` — konfiguracja domen CORS i Firebase.

## 3 kroki uruchomienia
1. Skopiuj powyższe pliki do repozytorium `mtcJODGN/cannabis-compliance` i wypchnij na gałąź `main`.
2. W repozytorium GitHub ustaw **Settings → Pages → Source: GitHub Actions** oraz (dla funkcji AI/API) zmienną `VITE_API_BASE_URL` w **Settings → Secrets and variables → Actions → Variables**.
3. W konsoli Firebase (**Authentication → Settings → Authorized domains**) dodaj `mtcjodgn.github.io`.
