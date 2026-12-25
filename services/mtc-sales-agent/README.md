# MTC AI Sales & Advertising Agent

Niezależna usługa (microservice) przedstawiciela handlowego, reklamowego i informacyjnego MTC. Jest rozwijana w osobnej gałęzi i ma własny proces wdrożenia. Nie importuje kodu aplikacji MMT ani innych aplikacji i nie zmienia ich logiki biznesowej.

## Funkcje MVP

- rozmowa z klientem przez `POST /api/chat`,
- przygotowywanie ofert, odpowiedzi, opisów i propozycji kampanii,
- kontrolowane przekazywanie zadań do bramy agentów MTC OS przez `POST /api/dispatch`,
- osobne cele przekazania: CRM, marketing, compliance, informacje prawne, audyt systemowy oraz raporty finansowe tylko do odczytu,
- endpoint zdrowia `GET /health`.

## Uruchomienie

Wymaga Node.js 20+.

```bash
npm install
cp .env.example .env
# uzupełnij GEMINI_API_KEY
npm run dev
```

Domyślny port: 8787.

## Konfiguracja

- `GEMINI_API_KEY` — klucz AI wyłącznie po stronie serwera.
- `GEMINI_MODEL` — model AI.
- `ALLOWED_ORIGINS` — lista dozwolonych domen frontendu, oddzielona przecinkami.
- `MTC_OS_AGENT_GATEWAY_URL` i `MTC_OS_AGENT_GATEWAY_TOKEN` — opcjonalna brama integracyjna MTC OS. Token nie może trafić do przeglądarki ani do repozytorium.

## Granice uprawnień

- brak dostępu do produkcyjnych baz aplikacji z poziomu przeglądarki;
- brak zapisu do rozliczeń, wykonywania płatności i zawierania umów;
- finanse i audyt systemowy są tylko do odczytu;
- bot przygotowuje projekty działań, a publikacja, wysyłka ofert, zmiany danych i decyzje finansowe wymagają autoryzacji człowieka;
- brak trwałego zapisu rozmów w MVP;
- nie przekazuj do agenta danych medycznych, haseł, kluczy, danych kart ani niepotrzebnych danych osobowych.

## Integracja bez ryzyka

1. Usługa działa niezależnie od frontendów GitHub Pages.
2. Aplikacje komunikują się z nią przez publiczny adres API i kontrolowane CORS.
3. Połączenie z MTC OS odbywa się przez serwerową bramę z tokenem przechowywanym jako sekret hostingu.
4. Integrację z aplikacjami wprowadza się osobnymi PR-ami, po jednym repozytorium na raz.
5. Żadna gałąź funkcjonalna nie jest automatycznie scalana do `main`.

## Status

MVP service scaffold. Przed produkcyjnym wdrożeniem wymagane są testy, konfiguracja sekretów, autoryzacja użytkowników, monitoring, polityka retencji i wdrożona brama agentów MTC OS.
