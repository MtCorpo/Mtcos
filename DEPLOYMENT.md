# Wdrożenie MTC OS na GitHub (`mtcJODGN/Dillocrocodillo`) i zachowanie pełnego działania jak w AI Studio

Repozytorium docelowe: `https://github.com/mtcJODGN/Dillocrocodillo`
Podgląd GitHub Pages (po wypchnięciu na `main`): `https://mtcjodgn.github.io/Dillocrocodillo/`
Podgląd partnerski (publiczny): `https://mtcjodgn.github.io/Dillocrocodillo/partner-preview/`

## Dlaczego sam GitHub Pages nie wystarcza?

- **GitHub Pages** serwuje wyłącznie statyczne pliki frontendu (HTML/CSS/JS).
- **Backend `server.ts`** (agenci AI / Gemini, `GEMINI_API_KEY`, integracje `/api/ai/*`, `/api/compliance/*`, `/api/jobs/*`, `/api/mtcwork/*`, `/api/syndication/*`, `/api/git/*`) wymaga uruchomionego środowiska Node.js.

## Pełna konfiguracja (identyczne działanie jak w podglądzie AI Studio)

### 1. Frontend na GitHub Pages (automatyczny workflow)
Plik `.github/workflows/deploy-pages.yml` jest skonfigurowany uniwersalnie dla wszystkich repozytoriów w `https://github.com/mtcJODGN/`:
- automatycznie ustawia ścieżkę bazową Vite (`--base "/Dillocrocodillo/"` lub nazwę innego repozytorium),
- dodaje `.nojekyll` oraz `404.html` (poprawne działanie routingu SPA),
- odczytuje zmienną `VITE_API_BASE_URL` z GitHub Actions.

W ustawieniach repozytorium GitHub włącz: **Settings → Pages → Source: GitHub Actions**.

### 2. Backend `server.ts` (pełne API i agenci AI)
Użyj gotowego pliku `Dockerfile` z tego repozytorium, aby uruchomić backend np. na **Google Cloud Run**, **Render** lub **Railway** ze zmiennymi środowiskowymi:
- `GEMINI_API_KEY` — Twój klucz API Gemini (bezpiecznie wyłącznie po stronie serwera)
- `ALLOWED_ORIGINS` — `https://mtcjodgn.github.io` (już dodane domyślnie w `server.ts`)
- `PORT` — `8080` (ustawiane automatycznie przez Cloud Run / hosting)

Alternatywnie, aby mieć **wszystko pod jednym adresem bez GitHub Pages**, możesz opublikować cały projekt bezpośrednio na Cloud Run z `Dockerfile` — wtedy `VITE_API_BASE_URL` pozostaje puste.

### 3. Połączenie GitHub Pages z backendem
W repozytorium GitHub przejdź do **Settings → Secrets and variables → Actions → Variables** i dodaj:
- `VITE_API_BASE_URL` = adres Twojego wdrożonego backendu (np. `https://twoj-serwis.run.app`, bez końcowego `/`).

Po ponownym uruchomieniu workflowu (lub kolejnym pushu do `main`), strona na `https://mtcjodgn.github.io/Dillocrocodillo/` będzie komunikować się z pełnym backendem identycznie jak w AI Studio.

### 4. Logowanie i baza Firebase
W konsoli Firebase (**Authentication → Settings → Authorized domains**) dodaj domenę:
- `mtcjodgn.github.io`

Jeśli chcesz korzystać z logowania **e-mail/hasło**, włącz dostawcę **Email/Password** w zakładce **Authentication → Sign-in method**. Logowanie przez Google działa po dodaniu domeny do autoryzowanych.

### 5. Pozostałe aplikacje w profilu `mtcJODGN`
Dla każdej kolejnej aplikacji hostowanej na GitHub Pages skopiuj ten sam zestaw:
1. `.github/workflows/deploy-pages.yml` (ścieżka bazowa wykrywa się automatycznie po nazwie repozytorium),
2. `src/lib/apiBase.ts` (dla zmiennej `VITE_API_BASE_URL`),
3. `Dockerfile` (jeśli aplikacja zawiera własny `server.ts`).
