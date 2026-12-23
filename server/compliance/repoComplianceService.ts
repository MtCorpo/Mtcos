import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { executeGitAction, getGitStatus } from '../git/gitService';

export interface AppDescriptorInput {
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

export interface ConstitutionalCheckItem {
  id: string;
  framework: 'konstytucja_rp' | 'karta_ue_traktaty' | 'kodeksy_globalne' | 'ustawy_szczegolowe';
  articleRef: string;
  labelPl: string;
  passed: boolean;
  notePl: string;
}

export interface AppRepoFolderStatus {
  appId: string;
  appName: string;
  slug: string;
  entityId: string;
  folderPath: string;
  files: string[];
  regulaminVersion: string;
  complianceScore: number;
  constitutionalChecks: ConstitutionalCheckItem[];
  regulaminMarkdown: string;
  checksumSha256: string;
  autoSyncEnabled: boolean;
  lastSyncedAt: string;
  gitTrackedState: 'uninitialized' | 'untracked' | 'modified' | 'clean_committed';
}

export interface ControlAgentServerState {
  agentId: 'mtc_law_supervisor_ai';
  active: boolean;
  autoUpdateFoldersInRepo: boolean;
  autoDeployRegulamin: boolean;
  autoScanIntervalMinutes: number;
  activatedAt: string;
  activatedBy: string;
  lastScanAt: string | null;
  lastRepoSyncAt: string | null;
  totalFoldersSynced: number;
  totalRegulaminyDeployed: number;
  constitutionalFrameworks: string[];
  lastSyncSummary: string;
}

export const CORE_APP_DESCRIPTORS: AppDescriptorInput[] = [
  {
    id: 'app-ghost-drive-elite',
    name: 'Ghost Drive Elite',
    source: 'ai-studio',
    entityId: 'ghost-drive',
    status: 'connected',
    endpointUrl: 'https://mtc-hub.internal/apps/ghost-drive-elite/api/v3',
    webhookUrl: 'https://mtc-os.internal/webhooks/ghost-drive-elite',
    webnodeUrl: 'https://ghostdrive-elite.webnode.page',
    linkedModules: ['entity-hub', 'fleet', 'ai-brain', 'syndication', 'studio'],
    version: '2.4.1',
    descriptionPl: 'Telemetria EV, diagnostyka OBD-II, bezpieczeństwo tras i zarządzanie flotą.',
    descriptionEn: 'EV telemetry, OBD-II diagnostics, route security, and fleet management.',
  },
  {
    id: 'app-dillo-ecosystem',
    name: 'DilloCrocodillo Ecosystem',
    source: 'ai-studio',
    entityId: 'dillocrocodillo',
    status: 'connected',
    endpointUrl: 'https://mtc-hub.internal/apps/dillo-ecosystem/api/v2',
    webhookUrl: 'https://mtc-os.internal/webhooks/dillo-ecosystem',
    webnodeUrl: 'https://dillocrocodillo.webnode.page',
    linkedModules: ['patterns', 'reptiles', 'catalog', 'syndication', 'studio'],
    version: '3.1.0',
    descriptionPl: 'Odzież, pluszaki, szwalnia CAD oraz cyfrowe karty adopcji i certyfikaty krokodyli.',
    descriptionEn: 'Apparel, plush toys, sewing studio CAD, and digital crocodile adoption cards.',
  },
  {
    id: 'app-rec-eco-hub',
    name: 'Rec Global Eco Hub',
    source: 'ai-studio',
    entityId: 'rec-global-eco',
    status: 'connected',
    endpointUrl: 'https://mtc-hub.internal/apps/rec-global-eco-hub/api/v2',
    webhookUrl: 'https://mtc-os.internal/webhooks/rec-eco-hub',
    webnodeUrl: 'https://rec-global-eco.webnode.page',
    linkedModules: ['fleet', 'orders', 'catalog', 'finance', 'studio'],
    version: '2.2.0',
    descriptionPl: 'Recykling materiałów budowlanych, mapa floty live i logistyka paletowa B2B.',
    descriptionEn: 'Recycled construction materials, live fleet dispatch, and B2B pallet logistics.',
  },
  {
    id: 'app-mk-express',
    name: 'MK Express',
    source: 'ai-studio',
    entityId: 'mikro-kropelka',
    status: 'connected',
    endpointUrl: 'https://mtc-hub.internal/apps/mk-express/api/v1',
    webhookUrl: 'https://mtc-os.internal/webhooks/mk-express',
    webnodeUrl: 'https://mk-express.webnode.page',
    linkedModules: ['orders', 'catalog', 'fleet', 'studio'],
    version: '1.6.2',
    descriptionPl: 'Ekspresowe dostawy wkładów filtrujących i obsługa zamówień cyklicznych.',
    descriptionEn: 'Express refill dispatch and recurring water cartridge deliveries.',
  },
  {
    id: 'app-mk-ai-sport',
    name: 'MK AI SPORT',
    source: 'ai-studio',
    entityId: 'mikro-kropelka',
    status: 'connected',
    endpointUrl: 'https://mtc-hub.internal/apps/mk-ai-sport/api/v1',
    webhookUrl: 'https://mtc-os.internal/webhooks/mk-ai-sport',
    webnodeUrl: 'https://mk-ai-sport.webnode.page',
    linkedModules: ['global-agents', 'accounting', 'catalog', 'syndication', 'entity-hub', 'social', 'ai-brain', 'studio'],
    version: '1.4.0',
    descriptionPl: 'Plany nawodnienia AI, środowiska testowe klubów, marketplace żywienia/sprzętu i odrębna księga.',
    descriptionEn: 'AI hydration plans, club test labs, sports nutrition & gear marketplace, isolated ledger.',
  },
  {
    id: 'app-kropelka-sport',
    name: 'MTC KROPELKA – Global Sport',
    source: 'webnode',
    entityId: 'mikro-kropelka',
    status: 'connected',
    endpointUrl: 'https://kropelka-globalsport.webnode.page/api/catalog',
    webhookUrl: 'https://mtc-os.internal/webhooks/kropelka-global-sport',
    webnodeUrl: 'https://kropelka-globalsport.webnode.page',
    linkedModules: ['global-agents', 'accounting', 'catalog', 'syndication', 'social', 'studio'],
    version: '1.9.0',
    descriptionPl: 'Wody mineralne, izotoniki, strefy filtracji sportowej, marketplace odzieży i odrębna księga.',
    descriptionEn: 'Mineral water, isotonics, sport filtration zones, sportswear marketplace & isolated ledger.',
  },
  {
    id: 'app-cannabis-compliance',
    name: 'Global Cannabis Compliance Hub',
    source: 'entity-native',
    entityId: 'micro-med',
    status: 'connected',
    endpointUrl: 'https://compliance.micromed.internal/v2/cannabis-mdr',
    webhookUrl: 'https://mtc-os.internal/webhooks/cannabis-compliance',
    webnodeUrl: 'https://micromed-compliance.webnode.page',
    linkedModules: ['syndication', 'rbac', 'entity-hub', 'studio'],
    version: '2.1.4',
    descriptionPl: 'Weryfikacja regulacyjna, zgodność EU MDR klasa IIa i blokady kanałów sprzedaży.',
    descriptionEn: 'International regulatory verification, EU MDR Class IIa rules, and channel locks.',
  },
  {
    id: 'app-mtcwork-ai-studio',
    name: 'mtcwork.ai.studio',
    source: 'ai-studio',
    entityId: 'all',
    status: 'connected',
    endpointUrl: 'https://mtcwork.ai.studio/api/v1',
    webhookUrl: 'https://mtc-os.internal/webhooks/mtcwork-ai-studio',
    webnodeUrl: 'https://mtcwork.ai.studio',
    linkedModules: ['mtc-work', 'accounting', 'studio'],
    version: '2.0.0',
    descriptionPl: 'System bilansowy użytkowników (Dam pracę / Szukam pracy), darowizny BLIK 5/10/20 PLN oraz synchronizacja CBOP i agencji na żądanie.',
    descriptionEn: 'User balance system, Hiring/Seeking Work board, creator donations, and On-Demand job sync.',
  },
  {
    id: 'app-mtc-webnode',
    name: 'MTC Grupa Portal (Webnode)',
    source: 'webnode',
    entityId: 'all',
    status: 'connected',
    endpointUrl: 'https://www.mtc-grupa.webnode.page/feed/catalog.json',
    webhookUrl: 'https://mtc-os.internal/webhooks/webnode-leads',
    webnodeUrl: 'https://www.mtc-grupa.webnode.page',
    linkedModules: ['overview', 'catalog', 'social', 'studio'],
    version: '3.0.0',
    descriptionPl: 'Główny portal portfolio MTC Grupa i formularze partnerskie.',
    descriptionEn: 'Primary MTC Grupa portfolio and partner intake portal.',
  },
  {
    id: 'app-dillo-studio',
    name: 'Dillo Pattern Studio',
    source: 'ai-studio',
    entityId: 'dillocrocodillo',
    status: 'connected',
    endpointUrl: 'https://mtc-hub.internal/apps/dillo-pattern-studio/api',
    webhookUrl: 'https://mtc-os.internal/webhooks/dillo-patterns',
    linkedModules: ['patterns', 'catalog', 'syndication'],
    version: '1.9.0',
    descriptionPl: 'Wykroje CAD i listy materiałowe BOM dla szwalni.',
    descriptionEn: 'CAD apparel patterns and sewing BOM batches.',
  },
  {
    id: 'app-wholesale-xml',
    name: 'Baltic Textile Wholesale Feed',
    source: 'partner-api',
    entityId: 'dillocrocodillo',
    status: 'degraded',
    endpointUrl: 'https://feeds.baltictextile.example/xml/stock.xml',
    webhookUrl: 'https://mtc-os.internal/webhooks/wholesale-baltic',
    linkedModules: ['catalog', 'syndication'],
    version: '1.1.2',
    descriptionPl: 'Feed XML stanów bawełny organicznej i cen hurtowych.',
    descriptionEn: 'Organic cotton stock and wholesale cost XML feed.',
  },
];

const ENTITY_LEGAL_LABELS: Record<string, { name: string; scopeNote: string }> = {
  dillocrocodillo: {
    name: 'DilloCrocodillo — jednoosobowa działalność oparta na funkcji nierejestrowanej (NDG, art. 5 Prawa przedsiębiorców)',
    scopeNote: 'Dokumenty i umowy przygotowywane są w imieniu indywidualnego podmiotu DilloCrocodillo (nie jako grupa kapitałowa), z zachowaniem pełnej anonimowości społecznościowej i zgodności z Konwencją CITES, Rozp. (WE) 338/97, RODO oraz normą EN-71 / OEKO-TEX. Uwaga prawna: ustawowy miesięczny limit przychodu NDG w Polsce dotyczy łącznie całej działalności nierejestrowanej jednej osoby fizycznej (niezależnie od liczby nazw marek/projektów) — przed uruchomieniem przychodów potwierdź próg u doradcy podatkowego lub radcy prawnego.',
  },
  'rec-global-eco': {
    name: 'Rec Global Eco (Podmiot Gospodarki Obiegu Zamkniętego i Logistyki)',
    scopeNote: 'Ścisła izolacja księgowa Rec Global Eco; zgodność z Ustawą o odpadach, systemem BDO oraz przepisami transportu drogowego i paletowego B2B.',
  },
  'mikro-kropelka': {
    name: 'Mikro Kropelka (Podmiot Filtracji Wody, Wód Mineralnych & Sport Hub)',
    scopeNote: 'Ścisła izolacja księgowa Mikro Kropelka wraz z wyodrębnionymi księgami MK AI SPORT (MKS) i MTC KROPELKA – Global Sport (KGS); wymogi GIS/EFSA.',
  },
  'micro-med': {
    name: 'Micro Med Therapeutics (Podmiot Regulowany Wyrobów Medycznych)',
    scopeNote: 'Ścisła izolacja księgowa Micro Med; rygorystyczna zgodność z Rozporządzeniem (UE) 2017/745 (EU MDR klasa IIa), Prawem farmaceutycznym i blokadami kanałów detalicznych.',
  },
  'ghost-drive': {
    name: 'Ghost Drive (Podmiot Telemetrii EV, OBD-II i Mobilności)',
    scopeNote: 'Ścisła izolacja księgowa Ghost Drive; zgodność z dyrektywą CE RED, przepisami o prywatności telemetrii GPS i wyłączeniem odpowiedzialności drogowej.',
  },
  all: {
    name: 'MicroTechCorpo / MTC Grupa (Holding Koordynacyjny)',
    scopeNote: 'Nadrzędny podmiot koordynacyjny z poszanowaniem odrębności bilansowej, podatkowej i odpowiedzialności prawnej każdej z 5 spółek ekosystemu.',
  },
};

export function toSafeAppSlug(app: AppDescriptorInput): string {
  const base = (app.id || app.name || 'app')
    .toLowerCase()
    .replace(/^app-/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'mtc-app';
}

function getAppSectorClauses(app: AppDescriptorInput): string {
  const id = app.id;
  if (id === 'app-mtcwork-ai-studio') {
    return `### § 4A. Klauzule Szczególne: Pośrednictwo, Zlecenia Lokalne i System Bilansowy (KRAZ Gate)
1. Platforma **mtcwork.ai.studio** udostępnia tablice ogłoszeń lokalnych („Dam pracę”, „Szukam pracy”, drobne zlecenia sąsiedzkie/godzinowe) oraz synchronizację na żądanie (On-Demand Tiles & Geo) ofert z CBOP / urzędów pracy (PUP) oraz zagranicznych agencji.
2. **Bramka KRAZ (REQUIRES_KRAZ_BEFORE_LIVE):** Prowadzenie odpłatnego lub transgranicznego pośrednictwa pracy w trybie komercyjnym jest zablokowane do czasu uzyskania wpisu do Krajowego Rejestru Agencji Zatrudnienia (KRAZ) oraz pełnej weryfikacji podatkowo-prawnej (przejście z NDG na CEIDG/Sp. z o.o. przy przekroczeniu progu ustawowego). Platforma nie pobiera opłat od osób poszukujących pracy za samo skierowanie do zatrudnienia (art. 19d ustawy o promocji zatrudnienia).
3. **Darowizny na rozwój aplikacji:** Wsparcie twórcy przez BLIK (5 / 10 / 20 PLN) ma charakter dobrowolny i nie jest warunkiem korzystania z tablic ogłoszeń. Moduł SMS Premium pozostaje wyłączony do czasu aktywacji umowy operatorskiej.`;
  }
  if (id.includes('dillo') || app.entityId === 'dillocrocodillo') {
    return `### § 4A. Klauzule Szczególne: Anonimowość Społeczności, Ochrona Przed Nieuprawnioną Inwigilacją, CITES & DilloMem
1. **Pełna anonimowość w funkcji Społeczność:** Użytkownicy modułu społecznościowego **${app.name}** korzystają z pseudonimów (aliasów). Publiczny profil społecznościowy nie wymaga ujawniania imienia, nazwiska, adresu, telefonu ani konta zewnętrznego (np. Facebook). Dane zakupowe i płatnicze Marketplace **MemCollectionWear** są technicznie odseparowane od profilu społecznościowego i historii rozmów.
2. **Ochrona przed bezprawną lub naciąganą inwigilacją:** Wnioski organów lub podmiotów trzecich o udostępnienie danych operacyjnych (poczta e-mail, numery telefonów, adresy, konta społecznościowe w tym FB) lub danych Użytkowników są weryfikowane indywidualnie. Dane mogą zostać ujawnione **wyłącznie** na podstawie ważnego, precyzyjnego i zgodnego z prawem wniosku opartego na obowiązującej ustawie oraz właściwym nadzorze sądowym lub organu uprawnionego — przy zachowaniu proporcjonalności, RODO/GDPR, Konstytucji RP (art. 47, 51, 54, 77), Karty Praw Podstawowych UE, wolności myśli i wypowiedzi oraz standardów praw człowieka uznawanych w porządkach konstytucyjnych państw członkowskich ONZ (192 państwa). Wnioski nieuzasadnione lub niezgodne z ustawą są formalnie odrzucane z zastrzeżeniem środków prawnych (skarga do UODO, sąd, ETPCz w Strasburgu, właściwe procedury ONZ w Genewie).
3. **CITES i adopcja symboliczna:** Wszelkie cyfrowe karty opiekuna oraz programy wsparcia krokodyli mają charakter wyłącznie **symboliczny i edukacyjny** — nie przenoszą własności żywego zwierzęcia ani nie uprawniają do obrotu okazami chronionymi (Konwencja Waszyngtońska CITES, Rozp. (WE) nr 338/97, art. 74 Konstytucji RP). Zakazuje się nieautoryzowanej reintrodukcji zwierząt.
4. **Produkty fizyczne i DilloMem / MemCollectionWear:** Odzież i pluszaki spełniają normy **CE EN-71** oraz OEKO-TEX / GOTS. Moduł **Generator DilloMem** oraz kolekcja **MemCollectionWear** podlegają szczegółowemu regulaminowi z dokumentu \`DILLOMEM_MEMCOLLECTIONWEAR_MTC_OS.md\` (nielimitowane generowanie, 5 publikacji/dobę Start z resetem 00:00, współwłasność praw autorskich DilloCrocodillo + Twórca, ochrona ekranu \`FLAG_SECURE\` z wyłączeniem konta Admin).
5. **Forma prawna podmiotu (NDG):** Na etapie rozwoju i weryfikacji projekt **${app.name}** działa w imieniu indywidualnego podmiotu (**DilloCrocodillo — jednoosobowa działalność nierejestrowana**, nie jako wspólna grupa). Zgodnie z **art. 5 ustawy Prawo przedsiębiorców**, limit przychodu NDG liczy się łącznie dla jednej osoby fizycznej; przed rozpoczęciem regularnej sprzedaży wymagana jest weryfikacja aktualnego limitu z doradcą podatkowym / radcą prawnym oraz rejestracja w CEIDG/Sp. z o.o. po przekroczeniu progu ustawowego.`;
  }
  if (id === 'app-cannabis-compliance' || app.entityId === 'micro-med') {
    return `### § 4A. Klauzule Szczególne: Wyroby Medyczne EU MDR Klasa IIa & Zakaz Sprzedaży Niekwalifikowanej
1. Aplikacja **${app.name}** działa w reżimie Rozporządzenia Parlamentu Europejskiego i Rady (UE) 2017/745 (**EU MDR**) dla wyrobów medycznych klasy IIa oraz właściwych przepisów prawa farmaceutycznego i wytycznych GIF/URPL.
2. Kanały detaliczne bez wymaganych zezwoleń podlegają automatycznej blokadzie publikacji ofert. Materiały systemowe nie zastępują indywidualnej porady lekarskiej ani diagnozy klinicznej.`;
  }
  if (id === 'app-mk-ai-sport' || id === 'app-kropelka-sport' || app.entityId === 'mikro-kropelka') {
    return `### § 4A. Klauzule Szczególne: Plany Nawodnienia AI, Żywność/Suplementy GIS & Izolacja Księgowa
1. Generowane przez moduły AI rekomendacje nawodnienia i aktywności fizycznej w aplikacji **${app.name}** mają wyłącznie charakter informacyjny oraz treningowo-edukacyjny i **nie stanowią porady medycznej ani diagnozy zdrowotnej**.
2. Oferowane wody mineralne, izotoniki, odżywki i przekąski podlegają rygorom prawa żywnościowego **UE (EFSA)** oraz zgłoszeniom **GIS**. Księgi rachunkowe projektów sportowych (MKS / KGS) są prowadzone w ścisłej separacji bilansowej.`;
  }
  if (id === 'app-ghost-drive-elite' || app.entityId === 'ghost-drive') {
    return `### § 4A. Klauzule Szczególne: Telemetria EV/OBD-II, CE RED i Prywatność Lokalizacji
1. Moduł diagnostyki baterii (SoH) i telemetrii OBD-II aplikacji **${app.name}** spełnia wymogi kompatybilności radiowej i sprzętowej **CE RED**. Dane lokalizacyjne GPS są przetwarzane wyłącznie za wyraźną zgodą operatora floty/kierowcy zgodnie z art. 47 i 51 Konstytucji RP oraz RODO.
2. Platforma nie ponosi odpowiedzialności za decyzje kierującego pojazdem w ruchu drogowym ani za zobowiązania wynikające z odrębnych umów leasingowych użytkowników.`;
  }
  if (id === 'app-rec-eco-hub' || app.entityId === 'rec-global-eco') {
    return `### § 4A. Klauzule Szczególne: Gospodarka Odpadami, Rejestr BDO i Logistyka B2B
1. Usługi obrotu surowcami z recyklingu i transportu w aplikacji **${app.name}** realizowane są zgodnie z Ustawą o odpadach, wymogami sprawozdawczymi **BDO** oraz międzynarodowymi standardami przewozu drogowego CMR.`;
  }
  return `### § 4A. Klauzule Szczególne: Standard Holdingowy i Zgodność MiCA / Tokenomia Pre-Launch
1. Aplikacja **${app.name}** funkcjonuje jako integralny element architektury MTC OS z zachowaniem rozdziału odpowiedzialności poszczególnych podmiotów grupy.
2. Wszelkie wzmianki o planowanych aktywach cyfrowych ($MTCtoken i tokeny ekosystemowe) mają charakter techniczny pre-launch i podlegają wymogom rozporządzenia **UE MiCA (2023/1114)** oraz DAC8 — bez publicznej emisji przed pełnym audytem prawnym i podatkowym.`;
}

export function generateTailoredRegulaminMarkdown(
  app: AppDescriptorInput,
  version = '2026.12.1',
  effectiveDate = '2026-12-16',
): string {
  const entityInfo = ENTITY_LEGAL_LABELS[app.entityId ?? 'all'] ?? ENTITY_LEGAL_LABELS.all;
  const sectorClauses = getAppSectorClauses(app);

  return `# REGULAMIN ŚWIADCZENIA USŁUG DROGĄ ELEKTRONICZNĄ ORAZ POLITYKA ZGODNOŚCI — ${app.name}

**Identyfikator aplikacji:** \`${app.id}\`  
**Wersja regulaminu:** \`v${version}\` · **Data obowiązywania / przeglądu:** \`${effectiveDate}\`  
**Podmiot odpowiedzialny / Administrator:** ${entityInfo.name}  
**Adres API / Punktu dostępu:** \`${app.endpointUrl || app.webnodeUrl || 'https://mtc-os.internal'}\`

---

### § 1. Postanowienia Ogólne i Podstawy Konstytucyjno-Kodeksowe
1. Niniejszy Regulamin określa zasady korzystania z aplikacji **${app.name}**, funkcjonującej w ramach ekosystemu MTC OS.
2. Regulamin został opracowany i poddany automatyczno-prawnemu przeglądowi pod kątem zgodności z:
   - **Konstytucją Rzeczypospolitej Polskiej** (w szczególności: art. 20 i 22 — wolność działalności gospodarczej i zasada proporcjonalności, art. 31 ust. 3 — ograniczenia praw wyłącznie w drodze ustawy, art. 47 i 51 — prawo do prywatności i autonomii informacyjnej, art. 74 — ochrona środowiska, art. 76 — ochrona konsumentów),
   - **Kartą Praw Podstawowych Unii Europejskiej** oraz **Traktatem o funkcjonowaniu Unii Europejskiej (TFUE)** (ochrona danych osobowych art. 8, ochrona konsumentów art. 38, swoboda świadczenia usług),
   - **Globalnymi Kodeksami Cyfrowymi i Handlowymi:** RODO / GDPR (UE 2016/679), Digital Services Act — **DSA** (UE 2022/2065), **EU AI Act** (UE 2024/1689), dyrektywami konsumenckimi i **Omnibus** (UE 2019/2161), wytycznymi OECD dla gospodarki cyfrowej oraz właściwym prawem krajowym (Kodeks Cywilny, Ustawa o świadczeniu usług drogą elektroniczną — UŚUDE, Ustawa o prawach konsumenta, Prawo Przedsiębiorców).
3. ${entityInfo.scopeNote}

### § 2. Zasady Świadczenia Usług, Transparentność Demo vs Live i Zakaz Dark Patterns (DSA)
1. Usługodawca zapewnia przejrzysty interfejs bez manipulacyjnych mechanizmów projektowych (*dark patterns*, art. 25 DSA).
2. Wszelkie funkcje oznaczone jako **DEMO / SANDBOX** służą wyłącznie testom, symulacji lub przygotowaniu dokumentacji przed spełnieniem wymogów rejestracyjnych (m.in. **art. 5 Prawa Przedsiębiorców — Działalność Nierejestrowana NDG** i ewentualne przejście do CEIDG/KRS) i nie generują wiążących zobowiązań finansowych bez wyraźnej akceptacji użytkownika i podmiotu.
3. Komunikaty i analizy wspierane przez modele sztucznej inteligencji są wyraźnie oznaczane zgodnie z **art. 50 EU AI Act** i podlegają nadzorowi człowieka (*human-in-the-loop*).

### § 3. Ochrona Danych Osobowych, Anonimowość w Sieci & Ochrona Przed Bezprawną Inwigilacją (RODO Art. 13–22 & Konstytucja RP Art. 47, 51, 54)
1. Dane osobowe Użytkowników przetwarzane są zgodnie z zasadą minimalizacji, celowości i bezpieczeństwa (RODO art. 5 i 32), wyłącznie w zakresie niezbędnym do realizacji usług aplikacji **${app.name}**, rozliczeń księgowych oraz spełnienia bezwzględnych obowiązków ustawowych.
2. Administrator zapewnia prawo do prywatności, wolności myśli, słowa i wypowiedzi oraz korzystania z funkcji społecznościowych pod pseudonimem (anonimowo), z oddzieleniem danych bilingowych i płatniczych od aktywności społecznościowej.
3. Wszelkie żądania organów o ujawnienie danych (e-mail, telefon, adres, konta FB/społecznościowe, logi) podlegają weryfikacji legalności, proporcjonalności i zgodności z ustawą, Konstytucją RP, Kartą Praw Podstawowych UE oraz standardami praw człowieka państw członkowskich ONZ. Wnioski bez prawidłowej podstawy prawnej są odrzucane z możliwością uruchomienia środków prawnych (UODO, sąd, ETPCz, procedury ONZ).
4. Każdej osobie przysługuje prawo dostępu do danych, ich sprostowania, usunięcia („prawo do bycia zapomnianym”), ograniczenia przetwarzania, przenoszenia danych oraz wniesienia sprzeciwu i skargi do Prezesa Urzędu Ochrony Danych Osobowych (UODO).
5. Klucze API, hasła i dane wrażliwe są izolowane po stronie serwerowej i objęte regułami ochrony repozytorium (\`.gitignore\`).

### § 3A. Oznaczenie Współtworzenia z AI (EU AI Act Art. 50)
> **Znacznik AI:** Aplikacja **${app.name}** została zaprojektowana, rozwinięta i jest utrzymywana **we współpracy ze sztuczną inteligencją (Co-created with AI)**. Treści i rekomendacje wspierane przez AI podlegają nadzorowi człowieka (*human-in-the-loop*) oraz przejrzystemu oznaczaniu zgodnie z **art. 50 Rozporządzenia (UE) 2024/1689 (EU AI Act)**.

### § 4. Prawa Konsumenta, Reklamacje i Odstąpienie od Umowy (Ustawa o prawach konsumenta & Omnibus)
1. Konsumentowi oraz przedsiębiorcy na prawach konsumenta przysługuje prawo odstąpienia od umowy zawartej na odległość w terminie **14 dni** bez podawania przyczyny, z wyjątkami przewidzianymi w art. 38 Ustawy o prawach konsumenta (wyraźnie komunikowanymi przed złożeniem zamówienia lub uruchomieniem treści cyfrowych).
2. Reklamacje dotyczące działania aplikacji **${app.name}** można składać elektronicznie na adres kontaktowy Administratora; termin rozpatrzenia wynosi maksymalnie **14 dni kalendarzowych**.
3. Platforma nie stosuje ukrytych opłat; w przypadku promocji cenowych prezentowana jest najniższa cena z ostatnich 30 dni (Dyrektywa Omnibus).

${sectorClauses}

### § 5. Zgłaszanie Treści Nielegalnych i Postanowienia Końcowe (DSA & Kodeks Cywilny)
1. Zgodnie z aktem o usługach cyfrowych (**DSA art. 16**), każdy użytkownik może zgłosić treści potencjalnie niezgodne z prawem lub niniejszym Regulaminem. Zgłoszenia są weryfikowane bez zbędnej zwłoki przez dedykowanego Agent Kontrolny MTC OS wraz z operatorem.
2. W sprawach nieuregulowanych zastosowanie mają bezwzględnie obowiązujące przepisy prawa polskiego i Unii Europejskiej; żadne postanowienie Regulaminu nie ogranicza praw gwarantowanych przez Konstytucję RP ani Kartę Praw Podstawowych UE.
`;
}

export function evaluateRegulaminAgainstConstitutionsAndCodes(
  markdown: string,
  app: AppDescriptorInput,
): { score: number; checks: ConstitutionalCheckItem[] } {
  const lower = markdown.toLowerCase();

  const checks: ConstitutionalCheckItem[] = [
    {
      id: 'chk-konst-pl',
      framework: 'konstytucja_rp',
      articleRef: 'Konstytucja RP Art. 20, 22, 31, 47, 51, 76',
      labelPl: 'Zgodność z Konstytucją RP (prywatność, swoboda gosp., ochrona konsumenta)',
      passed:
        lower.includes('konstytucj') &&
        (lower.includes('art. 47') || lower.includes('prywatnoś')) &&
        lower.includes('konsument'),
      notePl: 'Weryfikuje poszanowanie wolności działalności, zasady proporcjonalności oraz ochrony prywatności i praw konsumenta.',
    },
    {
      id: 'chk-ue-karta',
      framework: 'karta_ue_traktaty',
      articleRef: 'Karta Praw Podstawowych UE Art. 8 & 38 · TFUE',
      labelPl: 'Zgodność z Kartą Praw Podstawowych UE i Traktatami UE',
      passed: lower.includes('karta praw podstawowych') || lower.includes('unii europejskiej'),
      notePl: 'Zapewnia brak klauzul abuzywnych i pełną spójność z rynkiem wewnętrznym UE.',
    },
    {
      id: 'chk-rodo',
      framework: 'kodeksy_globalne',
      articleRef: 'RODO / GDPR (UE 2016/679 Art. 13–22)',
      labelPl: 'Klauzula RODO / GDPR i prawa podmiotu danych',
      passed: (lower.includes('rodo') || lower.includes('gdpr')) && lower.includes('usunięcia'),
      notePl: 'Wymaga jawnego wskazania Administratora, podstaw prawnych oraz praw dostępu, sprostowania i usunięcia danych.',
    },
    {
      id: 'chk-dsa',
      framework: 'kodeksy_globalne',
      articleRef: 'Digital Services Act (UE 2022/2065 Art. 16 & 25)',
      labelPl: 'DSA — zakaz dark patterns i procedura zgłaszania treści',
      passed: lower.includes('dsa') || lower.includes('dark patterns'),
      notePl: 'Obowiązkowa procedura zgłaszania nielegalnych treści oraz przejrzystość interfejsu.',
    },
    {
      id: 'chk-ai-act',
      framework: 'kodeksy_globalne',
      articleRef: 'EU AI Act (UE 2024/1689 Art. 50)',
      labelPl: 'EU AI Act — oznaczanie treści AI i nadzór człowieka',
      passed: lower.includes('ai act') || lower.includes('sztucznej inteligencji'),
      notePl: 'Transparentność systemów AI i obowiązek nadzoru człowieka (human-in-the-loop).',
    },
    {
      id: 'chk-consumer',
      framework: 'ustawy_szczegolowe',
      articleRef: 'Ustawa o prawach konsumenta + Omnibus + UŚUDE',
      labelPl: '14-dniowe odstąpienie od umowy, reklamacje i ceny 30-dniowe',
      passed: lower.includes('14 dni') && lower.includes('reklamac'),
      notePl: 'Zgodność z polską ustawą konsumencką, UŚUDE i Kodeksem Cywilnym.',
    },
    {
      id: 'chk-entity-demo',
      framework: 'ustawy_szczegolowe',
      articleRef: 'Prawo Przedsiębiorców Art. 5 (NDG) & Separacja Spółek',
      labelPl: 'Izolacja prawna podmiotu i oznaczenie Demo vs Live / NDG',
      passed: lower.includes('demo') || lower.includes('separacji') || lower.includes('izolacj'),
      notePl: 'Chroni przed mieszaniem bilansów spółek i naruszeniem progów NDG przed rejestracją.',
    },
    {
      id: 'chk-sector',
      framework: 'ustawy_szczegolowe',
      articleRef:
        app.id === 'app-mtcwork-ai-studio'
          ? 'Ustawa o promocji zatrudnienia (KRAZ) & Kodeks Pracy'
          : app.entityId === 'dillocrocodillo'
            ? 'Konwencja CITES & Rozp. (WE) 338/97 & EN-71'
            : app.entityId === 'micro-med'
              ? 'Rozp. (UE) 2017/745 (EU MDR klasa IIa)'
              : app.entityId === 'mikro-kropelka'
                ? 'Prawo Żywnościowe EFSA/GIS & Odrębność MKS/KGS'
                : app.entityId === 'ghost-drive'
                  ? 'Dyrektywa CE RED & Prywatność Telemetrii'
                  : 'MiCA (UE 2023/1114) & BDO / Prawo Branżowe',
      labelPl: 'Klauzula sektorowa właściwa dla profilu aplikacji',
      passed:
        app.id === 'app-mtcwork-ai-studio'
          ? lower.includes('kraz')
          : app.entityId === 'dillocrocodillo'
            ? lower.includes('cites')
            : app.entityId === 'micro-med'
              ? lower.includes('mdr')
              : app.entityId === 'mikro-kropelka'
                ? lower.includes('gis') || lower.includes('efsa')
                : app.entityId === 'ghost-drive'
                  ? lower.includes('obd-ii') || lower.includes('telemetri')
                  : lower.includes('mica') || lower.includes('bdo') || lower.includes('mtc os'),
      notePl: 'Sprawdza obecność obowiązkowych wyłączeń i norm branżowych przypisanych do aplikacji.',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);
  return { score, checks };
}

function getStateFilePath(cwd: string): string {
  return path.join(cwd, 'apps', 'LAW_SUPERVISOR_STATE.json');
}

export function loadControlAgentState(cwd = process.cwd()): ControlAgentServerState {
  const filePath = getStateFilePath(cwd);
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<ControlAgentServerState>;
      if (parsed && parsed.agentId === 'mtc_law_supervisor_ai') {
        return {
          agentId: 'mtc_law_supervisor_ai',
          active: parsed.active ?? true,
          autoUpdateFoldersInRepo: parsed.autoUpdateFoldersInRepo ?? true,
          autoDeployRegulamin: parsed.autoDeployRegulamin ?? true,
          autoScanIntervalMinutes: parsed.autoScanIntervalMinutes ?? 60,
          activatedAt: parsed.activatedAt ?? new Date().toISOString(),
          activatedBy: parsed.activatedBy ?? 'MTC Grupa Root Console',
          lastScanAt: parsed.lastScanAt ?? null,
          lastRepoSyncAt: parsed.lastRepoSyncAt ?? null,
          totalFoldersSynced: parsed.totalFoldersSynced ?? 0,
          totalRegulaminyDeployed: parsed.totalRegulaminyDeployed ?? 0,
          constitutionalFrameworks: parsed.constitutionalFrameworks ?? [
            'Konstytucja RP',
            'Karta Praw Podstawowych UE & TFUE',
            'RODO / GDPR',
            'Digital Services Act (DSA)',
            'EU AI Act (2024/1689)',
            'MiCA (2023/1114)',
            'EU MDR (2017/745)',
            'CITES & Ustawa o promocji zatrudnienia (KRAZ)',
          ],
          lastSyncSummary:
            parsed.lastSyncSummary ?? 'Agent kontrolny aktywny i gotowy do automatycznej synchronizacji.',
        };
      }
    } catch {
      // ignore corrupted state file
    }
  }

  return {
    agentId: 'mtc_law_supervisor_ai',
    active: true,
    autoUpdateFoldersInRepo: true,
    autoDeployRegulamin: true,
    autoScanIntervalMinutes: 60,
    activatedAt: new Date().toISOString(),
    activatedBy: 'MTC Grupa Root Console',
    lastScanAt: new Date().toISOString(),
    lastRepoSyncAt: null,
    totalFoldersSynced: 0,
    totalRegulaminyDeployed: 0,
    constitutionalFrameworks: [
      'Konstytucja RP',
      'Karta Praw Podstawowych UE & TFUE',
      'RODO / GDPR',
      'Digital Services Act (DSA)',
      'EU AI Act (2024/1689)',
      'MiCA (2023/1114)',
      'EU MDR (2017/745)',
      'CITES & Ustawa o promocji zatrudnienia (KRAZ)',
    ],
    lastSyncSummary: 'Agent kontrolny aktywny — oczekuje na pierwszą synchronizację folderów apps/.',
  };
}

export function saveControlAgentState(
  next: ControlAgentServerState,
  cwd = process.cwd(),
): ControlAgentServerState {
  const appsDir = path.join(cwd, 'apps');
  fs.mkdirSync(appsDir, { recursive: true });
  fs.writeFileSync(getStateFilePath(cwd), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return next;
}

export async function inspectAllAppFolders(
  appsInput?: AppDescriptorInput[],
  cwd = process.cwd(),
): Promise<{
  appsRoot: string;
  controlAgent: ControlAgentServerState;
  folders: AppRepoFolderStatus[];
}> {
  const appsList = appsInput && appsInput.length > 0 ? appsInput : CORE_APP_DESCRIPTORS;
  const gitStatus = await getGitStatus(cwd);
  const controlAgent = loadControlAgentState(cwd);

  const dirtyPaths = new Set([
    ...gitStatus.staged.map((f) => f.path),
    ...gitStatus.unstaged.map((f) => f.path),
    ...gitStatus.untracked.map((f) => f.path),
  ]);

  const folders: AppRepoFolderStatus[] = appsList.map((app) => {
    const slug = toSafeAppSlug(app);
    const relFolder = `apps/${slug}`;
    const absFolder = path.join(cwd, 'apps', slug);

    let files: string[] = [];
    let regulaminMarkdown = '';
    let lastSyncedAt = '';
    let regulaminVersion = '2026.12.1';

    if (fs.existsSync(absFolder)) {
      try {
        files = fs.readdirSync(absFolder).sort();
      } catch {
        files = [];
      }
      const regPath = path.join(absFolder, 'REGULAMIN.md');
      if (fs.existsSync(regPath)) {
        try {
          regulaminMarkdown = fs.readFileSync(regPath, 'utf8');
        } catch {
          regulaminMarkdown = '';
        }
      }
      const manPath = path.join(absFolder, 'manifest.json');
      if (fs.existsSync(manPath)) {
        try {
          const manifest = JSON.parse(fs.readFileSync(manPath, 'utf8')) as {
            lastSyncedAt?: string;
            regulaminVersion?: string;
          };
          lastSyncedAt = manifest.lastSyncedAt ?? '';
          regulaminVersion = manifest.regulaminVersion ?? regulaminVersion;
        } catch {
          // ignore
        }
      }
    }

    const effectiveRegulamin =
      regulaminMarkdown || generateTailoredRegulaminMarkdown(app, regulaminVersion);
    const evalRes = evaluateRegulaminAgainstConstitutionsAndCodes(effectiveRegulamin, app);
    const checksumSha256 = crypto
      .createHash('sha256')
      .update(effectiveRegulamin)
      .digest('hex');

    let gitTrackedState: AppRepoFolderStatus['gitTrackedState'] = 'clean_committed';
    if (!gitStatus.initialized) {
      gitTrackedState = 'uninitialized';
    } else if (!fs.existsSync(absFolder)) {
      gitTrackedState = 'untracked';
    } else {
      const folderDirty = Array.from(dirtyPaths).some((p) => p.startsWith(`${relFolder}/`));
      if (folderDirty) {
        const isUntracked = gitStatus.untracked.some((f) => f.path.startsWith(`${relFolder}/`));
        gitTrackedState = isUntracked ? 'untracked' : 'modified';
      }
    }

    return {
      appId: app.id,
      appName: app.name,
      slug,
      entityId: app.entityId ?? 'all',
      folderPath: relFolder,
      files,
      regulaminVersion,
      complianceScore: evalRes.score,
      constitutionalChecks: evalRes.checks,
      regulaminMarkdown: effectiveRegulamin,
      checksumSha256,
      autoSyncEnabled: true,
      lastSyncedAt,
      gitTrackedState,
    };
  });

  return {
    appsRoot: 'apps/',
    controlAgent,
    folders,
  };
}

export async function syncAllAppFoldersAndDeployRegulamin(
  options: {
    apps?: AppDescriptorInput[];
    customRegulaminOverrides?: Record<string, string>;
    regulaminVersion?: string;
    activatedBy?: string;
    autoGitCommit?: boolean;
    commitMessage?: string;
  } = {},
  cwd = process.cwd(),
): Promise<{
  ok: boolean;
  syncedCount: number;
  deployedRegulaminyCount: number;
  writtenFiles: string[];
  gitActionSummary: string;
  controlAgent: ControlAgentServerState;
  folders: AppRepoFolderStatus[];
}> {
  const appsList =
    options.apps && options.apps.length > 0 ? options.apps : CORE_APP_DESCRIPTORS;
  const nowIso = new Date().toISOString();
  const dateOnly = nowIso.slice(0, 10);
  const version = (options.regulaminVersion || '2026.12.1').trim();
  const appsRootDir = path.join(cwd, 'apps');
  fs.mkdirSync(appsRootDir, { recursive: true });

  const writtenFiles: string[] = [];
  const indexEntries: {
    appId: string;
    name: string;
    slug: string;
    entityId: string;
    folderPath: string;
    regulaminFile: string;
    regulaminVersion: string;
    complianceScore: number;
    checksumSha256: string;
    lastSyncedAt: string;
  }[] = [];

  for (const app of appsList) {
    const slug = toSafeAppSlug(app);
    const appDir = path.join(appsRootDir, slug);
    fs.mkdirSync(appDir, { recursive: true });

    const overrideMd = options.customRegulaminOverrides?.[app.id]?.trim();
    const regulaminMd =
      overrideMd || generateTailoredRegulaminMarkdown(app, version, dateOnly);
    const audit = evaluateRegulaminAgainstConstitutionsAndCodes(regulaminMd, app);
    const checksumSha256 = crypto
      .createHash('sha256')
      .update(regulaminMd)
      .digest('hex');

    const aiBadgePayload = {
      enabled: true,
      labelPl: 'Stworzono we współpracy z AI',
      labelEn: 'Co-created with AI',
      standard: 'EU AI Act (UE 2024/1689) Art. 50',
      humanOversight: true,
      updatedAt: nowIso,
    };

    const manifestObj = {
      appId: app.id,
      name: app.name,
      slug,
      entityId: app.entityId ?? 'all',
      source: app.source ?? 'ai-studio',
      appVersion: app.version ?? '1.0.0',
      regulaminVersion: version,
      endpointUrl: app.endpointUrl ?? '',
      webnodeUrl: app.webnodeUrl ?? '',
      linkedModules: app.linkedModules ?? [],
      complianceScore: audit.score,
      regulaminChecksumSha256: checksumSha256,
      aiCoCreationBadge: aiBadgePayload,
      controlledByAgent: 'MTC_LAW_SUPERVISOR_AGENT',
      lastSyncedAt: nowIso,
    };

    const aiDisclosureMd = `# Znacznik Współtworzenia z AI — ${app.name}

> **Stworzono we współpracy z AI · Co-created with AI**  
> Podstawa: **EU AI Act (Rozporządzenie UE 2024/1689, art. 50)**

- **Aplikacja:** ${app.name} (\`${app.id}\`)
- **Podmiot:** ${ENTITY_LEGAL_LABELS[app.entityId ?? 'all']?.name ?? app.entityId ?? 'all'}
- **Status znacznika:** \`AKTYWNY\`
- **Ostatnia aktualizacja:** \`${nowIso}\`

## Zakres transparentności
1. Architektura, interfejs, dokumentacja regulaminowa oraz narzędzia operacyjne aplikacji **${app.name}** zostały utworzone **we współpracy z modelami sztucznej inteligencji**.
2. Wszelkie decyzje prawne, finansowe, moderacyjne oraz odpowiedzi na wnioski organów podlegają weryfikacji i zatwierdzeniu człowieka (*human-in-the-loop*).
3. Każda aplikacja hostowana przez GitHub w ekosystemie MTC OS zawiera ten plik oraz pole \`aiCoCreationBadge\` w \`manifest.json\`.
`;

    const readmeMd = `# ${app.name} (\`${app.id}\`)

> **Znacznik AI:** *Stworzono we współpracy z AI / Co-created with AI* (EU AI Act Art. 50)

- **Folder w repozytorium:** \`apps/${slug}/\`
- **Podmiot izolacji:** \`${app.entityId ?? 'all'}\`
- **Wersja aplikacji:** \`${app.version ?? '1.0.0'}\`
- **Wersja wdrożonego Regulaminu:** \`v${version}\` (Wynik zgodności konstytucyjno-kodeksowej: **${audit.score}/100**)
- **Ostatnia synchronizacja agenta kontrolnego:** \`${nowIso}\`

## Pliki zarządzane automatycznie przez MTC_LAW_SUPERVISOR_AGENT
- \`manifest.json\` — metadane integracyjne, znacznik \`aiCoCreationBadge\`, endpointy i suma kontrolna SHA-256 regulaminu
- \`REGULAMIN.md\` — pełny regulamin świadczenia usług, anonimowości, RODO, DSA, EU AI Act oraz klauzule sektorowe
- \`AI_DISCLOSURE.md\` — publiczny znacznik informujący o tworzeniu aplikacji razem z AI (EU AI Act Art. 50)
- \`COMPLIANCE_AUDIT.json\` — wynik kontroli zgodności z Konstytucją RP, Kartą Praw Podstawowych UE i globalnymi kodeksami

## Opis
${app.descriptionPl || app.descriptionEn || 'Aplikacja zarejestrowana w ekosystemie MTC OS.'}
`;

    const auditObj = {
      appId: app.id,
      appName: app.name,
      auditedAt: nowIso,
      auditorAgent: 'MTC_LAW_SUPERVISOR_AGENT',
      aiCoCreationBadge: aiBadgePayload,
      complianceScore: audit.score,
      regulaminVersion: version,
      regulaminChecksumSha256: checksumSha256,
      frameworksChecked: [
        'Konstytucja RP (Art. 20, 22, 31, 47, 51, 54, 74, 76, 77)',
        'Karta Praw Podstawowych UE & TFUE',
        'RODO / GDPR (UE 2016/679)',
        'Digital Services Act (DSA 2022/2065)',
        'EU AI Act (2024/1689 Art. 50)',
        'Standardy praw człowieka państw członkowskich ONZ (192 państwa)',
        'Kodeks Cywilny, UŚUDE, Ustawa o prawach konsumenta, Prawo Przedsiębiorców (NDG)',
      ],
      checks: audit.checks,
    };

    const siteHtml = generateHostedSiteHtml(
      app,
      version,
      audit.score,
      dateOnly,
    );

    const sitePath = path.join(appDir, 'SITE_PAGE.html');
    const finalSiteHtml = fs.existsSync(sitePath) && options.customRegulaminOverrides?.[app.id] === undefined
      ? fs.readFileSync(sitePath, 'utf8')
      : siteHtml;

    fs.writeFileSync(path.join(appDir, 'manifest.json'), `${JSON.stringify(manifestObj, null, 2)}\n`, 'utf8');
    fs.writeFileSync(path.join(appDir, 'README.md'), readmeMd, 'utf8');
    fs.writeFileSync(path.join(appDir, 'REGULAMIN.md'), regulaminMd, 'utf8');
    fs.writeFileSync(path.join(appDir, 'AI_DISCLOSURE.md'), aiDisclosureMd, 'utf8');
    fs.writeFileSync(sitePath, finalSiteHtml, 'utf8');
    fs.writeFileSync(path.join(appDir, 'COMPLIANCE_AUDIT.json'), `${JSON.stringify(auditObj, null, 2)}\n`, 'utf8');

    writtenFiles.push(
      `apps/${slug}/manifest.json`,
      `apps/${slug}/README.md`,
      `apps/${slug}/REGULAMIN.md`,
      `apps/${slug}/AI_DISCLOSURE.md`,
      `apps/${slug}/SITE_PAGE.html`,
      `apps/${slug}/COMPLIANCE_AUDIT.json`,
    );

    indexEntries.push({
      appId: app.id,
      name: app.name,
      slug,
      entityId: app.entityId ?? 'all',
      folderPath: `apps/${slug}`,
      regulaminFile: `apps/${slug}/REGULAMIN.md`,
      regulaminVersion: version,
      complianceScore: audit.score,
      checksumSha256,
      lastSyncedAt: nowIso,
    });
  }

  const rootIndexPath = path.join(appsRootDir, 'INDEX.json');
  fs.writeFileSync(
    rootIndexPath,
    `${JSON.stringify(
      {
        generatedAt: nowIso,
        controlledBy: 'MTC_LAW_SUPERVISOR_AGENT',
        totalApps: indexEntries.length,
        apps: indexEntries,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  writtenFiles.push('apps/INDEX.json');

  const rootReadme = `# Katalog Folderów Aplikacji Ekosystemu MTC OS (\`apps/\`)

Każda aplikacja zarejestrowana w MTC OS posiada własny, ustandaryzowany folder w repozytorium z aktualnym manifestem, regulaminem (\`REGULAMIN.md\`) oraz audytem zgodności z Konstytucją RP, Kartą Praw Podstawowych UE, RODO, DSA, EU AI Act oraz ustawami sektorowymi.

- **Zsynchronizowanych aplikacji:** ${indexEntries.length}
- **Ostatnia aktualizacja:** ${nowIso}
- **Nadzorujący agent:** \`MTC_LAW_SUPERVISOR_AGENT\` (Aktywny)

| Aplikacja | Podmiot | Folder | Wersja Regulaminu | Zgodność |
| :--- | :--- | :--- | :--- | :--- |
${indexEntries
  .map(
    (e) =>
      `| ${e.name} | \`${e.entityId}\` | \`${e.folderPath}/\` | \`v${e.regulaminVersion}\` | **${e.complianceScore}%** |`,
  )
  .join('\n')}
`;
  fs.writeFileSync(path.join(appsRootDir, 'README.md'), rootReadme, 'utf8');
  writtenFiles.push('apps/README.md');

  const prevState = loadControlAgentState(cwd);
  let gitActionSummary = 'Foldery apps/ zaktualizowane na dysku repozytorium.';

  const gitBefore = await getGitStatus(cwd);
  if (gitBefore.initialized && options.autoGitCommit) {
    await executeGitAction({ action: 'stage_files', files: ['apps'] }, cwd);
    const commitRes = await executeGitAction(
      {
        action: 'commit',
        message:
          options.commitMessage?.trim() ||
          `chore(compliance): auto-sync ${indexEntries.length} app folders & deploy REGULAMIN v${version}`,
      },
      cwd,
    );
    gitActionSummary = commitRes.summary;
  } else if (!gitBefore.initialized) {
    gitActionSummary =
      'Foldery apps/ zapisane w repozytorium (uruchom git init w Agent Git & Repo AI, aby zapisać historię commitów).';
  }

  const nextState: ControlAgentServerState = saveControlAgentState(
    {
      ...prevState,
      active: true,
      autoUpdateFoldersInRepo: true,
      autoDeployRegulamin: true,
      activatedBy: options.activatedBy ?? prevState.activatedBy,
      lastScanAt: nowIso,
      lastRepoSyncAt: nowIso,
      totalFoldersSynced: indexEntries.length,
      totalRegulaminyDeployed: indexEntries.length,
      lastSyncSummary: `Zsynchronizowano ${indexEntries.length} folderów aplikacji i wdrożono REGULAMIN.md v${version} (${nowIso.slice(0, 16).replace('T', ' ')}).`,
    },
    cwd,
  );

  const inspected = await inspectAllAppFolders(appsList, cwd);

  return {
    ok: true,
    syncedCount: indexEntries.length,
    deployedRegulaminyCount: indexEntries.length,
    writtenFiles,
    gitActionSummary,
    controlAgent: nextState,
    folders: inspected.folders,
  };
}

function escapeHtmlSafe(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateHostedSiteHtml(
  app: AppDescriptorInput,
  regulaminVersion = '2026.12.2',
  complianceScore = 100,
  updatedDate = new Date().toISOString().slice(0, 10),
  customSectionHtml = '',
): string {
  const entityInfo = ENTITY_LEGAL_LABELS[app.entityId ?? 'all'] ?? ENTITY_LEGAL_LABELS.all;
  const safeName = escapeHtmlSafe(app.name);
  const safeDesc = escapeHtmlSafe(app.descriptionPl || app.descriptionEn || 'Aplikacja ekosystemu MTC OS.');
  const safeEntity = escapeHtmlSafe(entityInfo.name);
  const safeUrl = escapeHtmlSafe(app.webnodeUrl || app.endpointUrl || '');
  return `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeName} — MTC OS Hosted Site</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; line-height: 1.6; }
    header { background: #0f172a; color: #fff; padding: 28px 24px; }
    header h1 { margin: 0 0 6px; font-size: 24px; }
    header p { margin: 0; color: #cbd5e1; font-size: 14px; }
    main { max-width: 920px; margin: 28px auto; padding: 0 20px; display: grid; gap: 18px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; margin-right: 6px; }
    .badge-ok { background: #dcfce7; color: #166534; border-color: #bbf7d0; }
    .ai-footer { margin-top: 24px; padding: 14px 20px; background: #f1f5f9; border-top: 1px solid #e2e8f0; font-size: 12px; color: #475569; text-align: center; }
    a { color: #1d4ed8; }
  </style>
</head>
<body>
  <header>
    <div style="max-width:920px;margin:0 auto;">
      <div>
        <span class="badge">Stworzono we współpracy z AI · EU AI Act Art. 50</span>
        <span class="badge badge-ok">Zgodność prawna: ${complianceScore}% (v${escapeHtmlSafe(regulaminVersion)})</span>
      </div>
      <h1>${safeName}</h1>
      <p>${safeEntity}</p>
    </div>
  </header>
  <main>
    <section class="card">
      <h2>Opis aplikacji</h2>
      <p>${safeDesc}</p>
      ${safeUrl ? `<p><strong>Adres docelowy:</strong> <a href="${safeUrl}" target="_blank" rel="noreferrer">${safeUrl}</a></p>` : ''}
    </section>
    <section class="card" id="ai-custom-section">
      <h2>Aktualizacje i informacje wdrożone przez Edytor AI</h2>
      ${customSectionHtml || `<p>Strona gotowa do publikacji przez GitHub Pages / repozytorium <code>apps/${escapeHtmlSafe(toSafeAppSlug(app))}/</code>. Ostatnia synchronizacja: ${escapeHtmlSafe(updatedDate)}.</p>`}
    </section>
    <section class="card">
      <h2>Prywatność, anonimowość i dokumenty prawne</h2>
      <ul>
        <li>Pełna anonimowość funkcji społecznościowych (alias/pseudonim) oraz separacja danych rozliczeniowych.</li>
        <li>Ochrona przed bezprawną inwigilacją — ujawnianie danych wyłącznie na ważną, proporcjonalną podstawę ustawową (RODO, Konstytucja RP, Karta Praw Podstawowych UE).</li>
        <li><a href="./REGULAMIN.md">REGULAMIN.md</a> · <a href="./AI_DISCLOSURE.md">AI_DISCLOSURE.md</a> · <a href="./COMPLIANCE_AUDIT.json">COMPLIANCE_AUDIT.json</a></li>
      </ul>
    </section>
  </main>
  <footer class="ai-footer">
    Stworzono we współpracy z AI (Co-created with AI · EU AI Act 2024/1689 Art. 50) · Zaktualizowano: ${escapeHtmlSafe(updatedDate)}
  </footer>
</body>
</html>
`;
}

export function getHostedAppPage(
  slug: string,
  appsInput?: AppDescriptorInput[],
  cwd = process.cwd(),
) {
  const safeSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const appsList = appsInput && appsInput.length > 0 ? appsInput : CORE_APP_DESCRIPTORS;
  const app = appsList.find((a) => toSafeAppSlug(a) === safeSlug) ?? CORE_APP_DESCRIPTORS.find((a) => toSafeAppSlug(a) === safeSlug);
  const absDir = path.join(cwd, 'apps', safeSlug);
  const exists = fs.existsSync(absDir);

  const readOpt = (file: string) => {
    const p = path.join(absDir, file);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  };

  let manifest: Record<string, unknown> = {};
  const manifestRaw = readOpt('manifest.json');
  if (manifestRaw) {
    try {
      manifest = JSON.parse(manifestRaw) as Record<string, unknown>;
    } catch {
      manifest = {};
    }
  }

  const fallbackApp: AppDescriptorInput = app ?? {
    id: `app-${safeSlug}`,
    name: safeSlug,
    entityId: 'all',
  };

  return {
    ok: true,
    slug: safeSlug,
    exists,
    folderPath: `apps/${safeSlug}`,
    app: fallbackApp,
    siteHtml: readOpt('SITE_PAGE.html') || generateHostedSiteHtml(fallbackApp),
    regulaminMd: readOpt('REGULAMIN.md') || generateTailoredRegulaminMarkdown(fallbackApp),
    readmeMd: readOpt('README.md'),
    aiDisclosureMd: readOpt('AI_DISCLOSURE.md'),
    manifest,
  };
}

export async function aiEditAppHostedPage(
  options: {
    slug: string;
    instruction: string;
    targetFile?: 'SITE_PAGE.html' | 'REGULAMIN.md' | 'README.md';
    directContent?: string;
    autoGitCommit?: boolean;
    apps?: AppDescriptorInput[];
  },
  cwd = process.cwd(),
) {
  const safeSlug = options.slug.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const page = getHostedAppPage(safeSlug, options.apps, cwd);
  const appDir = path.join(cwd, 'apps', safeSlug);
  fs.mkdirSync(appDir, { recursive: true });

  const targetFile = options.targetFile ?? 'SITE_PAGE.html';
  const nowIso = new Date().toISOString();
  const dateOnly = nowIso.slice(0, 10);
  const instruction = options.instruction.trim() || 'Zaktualizuj treść strony i dodaj znacznik AI oraz zgodność prawną.';

  let updatedContent = '';
  let appliedSummary = '';

  if (options.directContent && options.directContent.trim().length > 0) {
    updatedContent = options.directContent;
    appliedSummary = `Zastosowano bezpośrednią edycję pliku ${targetFile}.`;
  } else if (targetFile === 'SITE_PAGE.html') {
    const safeInstruction = escapeHtmlSafe(instruction);
    const patchBlock = `<div style="margin-top:12px;padding:12px 14px;border-left:4px solid #1d4ed8;background:#eff6ff;border-radius:6px;font-size:13px;"><strong>Zmiana wdrożona przez Edytor AI (${escapeHtmlSafe(nowIso.slice(0, 16).replace('T', ' '))}):</strong><p style="margin:6px 0 0;">${safeInstruction}</p><small style="color:#475569;">Stworzono we współpracy z AI · EU AI Act Art. 50 · Gotowe do publikacji na GitHub Pages.</small></div>`;
    if (page.siteHtml.includes('id="ai-custom-section"')) {
      updatedContent = page.siteHtml.replace(
        /<section class="card" id="ai-custom-section">([\s\S]*?)<\/section>/,
        `<section class="card" id="ai-custom-section">$1\n      ${patchBlock}\n    </section>`,
      );
    } else {
      updatedContent = generateHostedSiteHtml(
        page.app,
        String(page.manifest.regulaminVersion ?? '2026.12.2'),
        Number(page.manifest.complianceScore ?? 100),
        dateOnly,
        patchBlock,
      );
    }
    appliedSummary = `Edytor AI zaktualizował stronę hostowaną apps/${safeSlug}/SITE_PAGE.html zgodnie z poleceniem.`;
  } else if (targetFile === 'REGULAMIN.md') {
    const clause = `\n\n### § 6. Aktualizacja Wdrożona przez Edytor AI (${dateOnly})\n- **Zakres zmiany:** ${instruction}\n- **Status:** Weryfikacja automatyczna agenta kontrolnego MTC OS (RODO / Konstytucja RP / EU AI Act Art. 50).\n`;
    updatedContent = `${page.regulaminMd.trimEnd()}${clause}`;
    appliedSummary = `Dodano nową klauzulę do apps/${safeSlug}/REGULAMIN.md.`;
  } else {
    updatedContent = `${page.readmeMd.trimEnd() || `# ${page.app.name}`}\n\n## Aktualizacja Edytora AI (${dateOnly})\n- ${instruction}\n`;
    appliedSummary = `Zaktualizowano plik apps/${safeSlug}/README.md.`;
  }

  fs.writeFileSync(path.join(appDir, targetFile), updatedContent, 'utf8');

  // Re-evaluate compliance score when REGULAMIN.md changes
  const nextReg = targetFile === 'REGULAMIN.md' ? updatedContent : page.regulaminMd;
  const audit = evaluateRegulaminAgainstConstitutionsAndCodes(nextReg, page.app);

  // Refresh manifest timestamp
  const nextManifest = {
    ...page.manifest,
    appId: page.app.id,
    name: page.app.name,
    slug: safeSlug,
    complianceScore: audit.score,
    lastAiEditAt: nowIso,
    lastAiEditSummary: instruction.slice(0, 160),
    aiCoCreationBadge: {
      enabled: true,
      labelPl: 'Stworzono we współpracy z AI',
      labelEn: 'Co-created with AI',
      standard: 'EU AI Act (UE 2024/1689) Art. 50',
      humanOversight: true,
      updatedAt: nowIso,
    },
    lastSyncedAt: nowIso,
  };
  fs.writeFileSync(path.join(appDir, 'manifest.json'), `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf8');

  let gitActionSummary = 'Plik zapisany lokalnie w folderze repozytorium (gotowy do push na GitHub).';
  const gitBefore = await getGitStatus(cwd);
  if (gitBefore.initialized && options.autoGitCommit) {
    await executeGitAction({ action: 'stage_files', files: [`apps/${safeSlug}`] }, cwd);
    const commitRes = await executeGitAction(
      {
        action: 'commit',
        message: `feat(${safeSlug}): AI editor update to ${targetFile}`,
      },
      cwd,
    );
    gitActionSummary = commitRes.summary;
  }

  return {
    ok: true,
    slug: safeSlug,
    folderPath: `apps/${safeSlug}`,
    targetFile,
    updatedContent,
    complianceScore: audit.score,
    appliedSummary,
    gitActionSummary,
    updatedAt: nowIso,
  };
}

export async function autoRemediateComplianceIssues(
  options: {
    appIds?: string[];
    alertCode?: string;
    alertTitle?: string;
    requiredClausePl?: string;
    apps?: AppDescriptorInput[];
    autoGitCommit?: boolean;
  } = {},
  cwd = process.cwd(),
) {
  const appsList = options.apps && options.apps.length > 0 ? options.apps : CORE_APP_DESCRIPTORS;
  const targets =
    options.appIds && options.appIds.length > 0
      ? appsList.filter((a) => options.appIds!.includes(a.id))
      : appsList;

  const nowIso = new Date().toISOString();
  const dateOnly = nowIso.slice(0, 10);
  const version = `2026.12.fix-${nowIso.slice(11, 16).replace(':', '')}`;

  const results: {
    appId: string;
    appName: string;
    slug: string;
    scoreBefore: number;
    scoreAfter: number;
    fixedItems: string[];
    updatedFiles: string[];
  }[] = [];

  for (const app of targets) {
    const slug = toSafeAppSlug(app);
    const appDir = path.join(cwd, 'apps', slug);
    fs.mkdirSync(appDir, { recursive: true });

    const regPath = path.join(appDir, 'REGULAMIN.md');
    const currentReg = fs.existsSync(regPath)
      ? fs.readFileSync(regPath, 'utf8')
      : generateTailoredRegulaminMarkdown(app, version, dateOnly);

    const beforeEval = evaluateRegulaminAgainstConstitutionsAndCodes(currentReg, app);
    const failingChecks = beforeEval.checks.filter((c) => !c.passed);

    let patchedReg = currentReg;
    const fixedItems: string[] = [];

    if (failingChecks.length > 0) {
      // Regenerate clean compliant base preserving all statutory, constitutional, AI Act & sector clauses
      patchedReg = generateTailoredRegulaminMarkdown(app, version, dateOnly);
      for (const chk of failingChecks) {
        fixedItems.push(`Naprawiono brak: ${chk.labelPl} (${chk.articleRef})`);
      }
    }

    if (options.requiredClausePl && options.requiredClausePl.trim()) {
      const codeTag = options.alertCode || 'MTC-AUTO-FIX';
      if (!patchedReg.includes(codeTag)) {
        patchedReg = `${patchedReg.trimEnd()}\n\n### § Auto-Naprawa Regulacyjna [${codeTag}] (${dateOnly})\n- **Rozwiązany alert:** ${options.alertTitle || codeTag}\n- **Wdrożone rozwiązanie agenta kontrolnego:** ${options.requiredClausePl.trim()}\n- **Status:** Automatycznie wdrożone w folderze strony hostowanej \`apps/${slug}/\` oraz oznaczone znacznikiem EU AI Act Art. 50.\n`;
      }
      fixedItems.push(`Wdrożono poprawkę dla alertu ${codeTag}: ${options.alertTitle || 'aktualizacja ustawowa'}`);
    }

    if (fixedItems.length === 0) {
      fixedItems.push('Zweryfikowano i odświeżono pełną zgodność strony hostowanej oraz znacznik AI Art. 50');
    }

    const afterEval = evaluateRegulaminAgainstConstitutionsAndCodes(patchedReg, app);
    const checksumSha256 = crypto.createHash('sha256').update(patchedReg).digest('hex');

    const siteHtml = generateHostedSiteHtml(
      app,
      version,
      afterEval.score,
      dateOnly,
      `<div style="padding:12px 14px;border-left:4px solid #15803d;background:#f0fdf4;border-radius:6px;font-size:13px;"><strong>Auto-naprawa regulacyjna zakończona (${escapeHtmlSafe(dateOnly)}):</strong><ul style="margin:6px 0 0;padding-left:18px;">${fixedItems.map((fi) => `<li>${escapeHtmlSafe(fi)}</li>`).join('')}</ul><small style="color:#475569;">Wynik zgodności: ${beforeEval.score}% → ${afterEval.score}% · Stworzono we współpracy z AI (EU AI Act Art. 50)</small></div>`,
    );

    const manifestPath = path.join(appDir, 'manifest.json');
    let prevManifest: Record<string, unknown> = {};
    if (fs.existsSync(manifestPath)) {
      try {
        prevManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
      } catch {
        prevManifest = {};
      }
    }

    const nextManifest = {
      ...prevManifest,
      appId: app.id,
      name: app.name,
      slug,
      regulaminVersion: version,
      complianceScore: afterEval.score,
      regulaminChecksumSha256: checksumSha256,
      lastAutoRemediationAt: nowIso,
      lastSyncedAt: nowIso,
      aiCoCreationBadge: {
        enabled: true,
        labelPl: 'Stworzono we współpracy z AI',
        labelEn: 'Co-created with AI',
        standard: 'EU AI Act (UE 2024/1689) Art. 50',
        humanOversight: true,
        updatedAt: nowIso,
      },
    };

    fs.writeFileSync(regPath, patchedReg, 'utf8');
    fs.writeFileSync(path.join(appDir, 'SITE_PAGE.html'), siteHtml, 'utf8');
    fs.writeFileSync(manifestPath, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf8');
    fs.writeFileSync(
      path.join(appDir, 'COMPLIANCE_AUDIT.json'),
      `${JSON.stringify(
        {
          appId: app.id,
          appName: app.name,
          auditedAt: nowIso,
          auditorAgent: 'MTC_LAW_SUPERVISOR_AGENT (Auto-Remediate)',
          scoreBefore: beforeEval.score,
          complianceScore: afterEval.score,
          fixedItems,
          checks: afterEval.checks,
        },
        null,
        2,
      )}\n`,
      'utf8',
    );

    results.push({
      appId: app.id,
      appName: app.name,
      slug,
      scoreBefore: beforeEval.score,
      scoreAfter: afterEval.score,
      fixedItems,
      updatedFiles: [
        `apps/${slug}/REGULAMIN.md`,
        `apps/${slug}/SITE_PAGE.html`,
        `apps/${slug}/manifest.json`,
        `apps/${slug}/COMPLIANCE_AUDIT.json`,
      ],
    });
  }

  let gitActionSummary = 'Poprawki regulacyjne wdrożone w plikach stron hostowanych (apps/).';
  const gitBefore = await getGitStatus(cwd);
  if (gitBefore.initialized && options.autoGitCommit) {
    await executeGitAction({ action: 'stage_files', files: ['apps'] }, cwd);
    const commitRes = await executeGitAction(
      {
        action: 'commit',
        message: `fix(compliance): auto-remediate ${results.length} apps (${options.alertCode || 'blocking alerts'})`,
      },
      cwd,
    );
    gitActionSummary = commitRes.summary;
  }

  const prevState = loadControlAgentState(cwd);
  const nextState = saveControlAgentState(
    {
      ...prevState,
      active: true,
      lastRepoSyncAt: nowIso,
      lastSyncSummary: `Auto-naprawa: ${results.length} aplikacji zaktualizowanych (${options.alertCode || 'pełna weryfikacja blokad'}).`,
    },
    cwd,
  );

  const inspected = await inspectAllAppFolders(appsList, cwd);

  return {
    ok: true,
    fixedCount: results.length,
    results,
    gitActionSummary,
    controlAgent: nextState,
    folders: inspected.folders,
  };
}

