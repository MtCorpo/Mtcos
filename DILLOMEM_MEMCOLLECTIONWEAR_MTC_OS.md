# DILLOCROCODILLO (MTC OS) – SPECYFIKACJA, CENNIK LIMITÓW, REGULAMIN I POLECENIA WDROŻENIOWE (GENERATOR DILLOMEM & MEMCOLLECTIONWEAR)

> Dokument referencyjny dla repozytorium GitHub (`DILLOMEM_MEMCOLLECTIONWEAR_MTC_OS.md`) oraz folderu regulacji projektu **DilloCrocodillo** w systemie **MTC OS** (`apps/dillo-ecosystem/`).

---

## 1. ZADANIA WDROŻENIOWE DLA SYSTEMU MTC OS I DILLOCROCODILLO

* **Profil Admin – Publikacja w Marketplace:** Wdróż panel administracyjny `MemCollectionWear -> Marketplace` umożliwiający publikację zatwierdzonych projektów odzieży (koszulki, bluzy, czapki, akcesoria) na bazie najlepszych memów ze społeczności. Dostęp wyłącznie dla zweryfikowanego konta Admin; automatyczne przypisanie licencji, tantiem/odznaki dla twórcy mema oraz osobny regulamin transakcyjny Marketplace.
* **Katalog produktów MemCollectionWear:** Utwórz kartę produktu w Marketplace z podglądem nadruku na odzieży, wyborem rozmiarów/wariantów, ceną, statusem dostępności oraz informacją o pochodzeniu mema z kolekcji społeczności. Zachowanie pełnej separacji danych zakupowych i płatniczych od anonimowego profilu społecznościowego oraz historii rozmów.
* **Generator DilloMem – Silnik i Kategorie:** Zbuduj moduł Generator DilloMem z motywem krokodyli, wyborem kategorii (`Miłość`, `Cyberpunk`, `Techno`, `Losowy` oraz inne kategorie tematyczne) i generowaniem unikatowych grafik z opisem. Brak limitu generowania grafik dla użytkownika; każda kompozycja oparta na własnych zasobach graficznych bez naruszania praw osób trzecich.
* **Współwłasność praw autorskich:** Zaimplementuj w Generatorze DilloMem klauzulę podziału praw autorskich pomiędzy **DilloCrocodillo** (postacie, baza graficzna, marka) a **Użytkownikiem** (unikatowe zestawienie, tekst, kompozycja). Automatyczne dołączanie informacji o licencji i podziale praw przy zapisie oraz publikacji mema.
* **Limity publikacji i system dokupowania:** Wdróż licznik dziennych publikacji memów na profilu i w mediach społecznościowych: domyślnie **5 publikacji/dobę**, z bramką płatności do zakupu pakietów rozszerzających oraz trybem bez limitu dla Admina. Blokada publikacji po wyczerpaniu limitu dziennego do czasu dokupienia pakietu lub resetu dobowego (`00:00`); samo generowanie grafik pozostaje nielimitowane.
* **Blokada zrzutów ekranu (Anti-Screenshot):** Włącz mechanizm blokady zrzutów i nagrywania ekranu (`FLAG_SECURE` / ochrona widoku) dla zwykłych użytkowników w widokach Generatora DilloMem, wideo rozmów i treści chronionych, z wyjątkiem konta Admin. Zweryfikowany Admin zachowuje pełne uprawnienia do wykonywania zrzutów i zapisów do celów moderacyjnych, diagnostycznych oraz przygotowania kolekcji MemCollectionWear.
* **Selekcja do kolekcji odzieżowej:** Dodaj w panelu administracyjnym i społecznościowym workflow oznaczania memów kandydujących do kolejnych serii odzieżowych MemCollectionWear oraz powiadamiania autorów wybranych projektów. Integracja z regulaminem konkursu/kolekcji odzieżowej oraz polityką prywatności i nadzoru MTC OS.

---

## 2. CENNIK, OGRANICZENIA I OPCJE DO DOKUPIENIA (GENERATOR DILLOMEM)

| Pakiet / Opcja | Limit generowania memów | Limit publikacji dziennie (Profil + Social Media) | Cena jednorazowa (24h) | Cena subskrypcji (30 dni) | Dodatkowe funkcje i uprawnienia |
| --- | --- | --- | --- | --- | --- |
| **Pakiet Darmowy (Start)** | Bez limitu | **5 publikacji / dzień** | 0,00 zł (w cenie konta) | 0,00 zł (w cenie konta) | Dostęp do podstawowych kategorii (*Miłość, Cyberpunk, Techno, Losowy*). Zabezpieczenie prawne współwłasności. |
| **Pakiet Croco Plus** | Bez limitu | **15 publikacji / dzień** (+10 ekstra) | **4,99 zł** | **19,99 zł** | Wszystkie kategorie; publikacja w jakości HD bez dodatkowego znaku wodnego na social media. |
| **Pakiet Croco Pro** | Bez limitu | **55 publikacji / dzień** (+50 ekstra) | **19,99 zł** | **59,99 zł** | Priorytetowe tagowanie do konkursu odzieżowego *MemCollectionWear*; dostęp do unikatowych teł krokodyli. |
| **Pakiet Croco Unlimited** | Bez limitu | **Bez limitu** | **39,99 zł** | **119,99 zł** | Nielimitowana publikacja we wszystkich kategoriach VIP, odznaka VIP, najwyższy priorytet do kolekcji odzieżowej. |
| **Jednorazowe doładowanie (+5)** | — | **+5 dodatkowych publikacji** | **2,99 zł** *(jednorazowo)* | — | Szybkie doładowanie limitu po wyczerpaniu darmowej puli (ważne 24h od zakupu). |
| **Konto Admin (DilloCrocodillo)** | Bez limitu | **Bez limitu** | **0,00 zł** *(Uprawnienia systemowe)* | **0,00 zł** | Pełny dostęp administracyjny, zwolnienie z blokady zrzutów ekranu (`FLAG_SECURE`), publikacja kolekcji *MemCollectionWear* w Marketplace. |

### Zasady techniczne działania limitów

* **Reset limitów:** Następuje codziennie o godzinie `00:00` czasu serwera (UTC+1 / CET).
* **Brak limitu generacji:** Użytkownik może generować memy nieskończenie wiele razy, zanim zdecyduje się na ich zapisanie/opublikowanie. Licznik zmniejsza się wyłącznie w momencie użycia przycisku **„Publikuj na Profilu / Social Media”**.
* **Uprawnienia Admina:** Zweryfikowany identyfikator Admina w systemie MTC OS całkowicie omija bramki płatnicze oraz mechanizmy limitujące publikacje i blokadę ekranu.

---

## 3. REGULAMIN MODUŁU GENERATOR DILLOMEM, KOLEKCJI MEMCOLLECTIONWEAR ORAZ FUNKCJI SPOŁECZNOŚCIOWYCH DILLOCROCODILLO (MTC OS)

### § 1. Postanowienia ogólne i zakres regulaminu

1. Niniejszy regulamin określa zasady korzystania z modułu Generator DilloMem, publikacji treści w przestrzeni społecznościowej oraz zasad tworzenia i sprzedaży kolekcji odzieżowej MemCollectionWear w ramach platformy DilloCrocodillo i systemu nadrzędnego MTC OS.
2. Korzystanie z Generatora DilloMem jest równoznaczne z akceptacją postanowień niniejszego regulaminu, regulaminu głównego aplikacji DilloCrocodillo oraz Polityki Prywatności.

### § 2. Zasady działania Generatora DilloMem i limity publikacji

1. Użytkownik może bezpłatnie i bez limitu ilościowego generować grafiki i memy o tematyce krokodyli w ramach udostępnionych kategorii (m.in. Miłość, Cyberpunk, Techno, Losowy).
2. Bezpłatny limit publikacji wygenerowanych memów na profilu użytkownika oraz udostępniania ich bezpośrednio do zewnętrznych mediów społecznościowych wynosi **5 publikacji na dobę** (reset dobowy o godzinie 00:00).
3. Zwiększenie dziennego limitu publikacji jest możliwe poprzez wykupienie jednorazowych doładowań (+5 publikacji) lub czasowych pakietów subskrypcyjnych według aktualnego cennika w aplikacji.
4. Konto Administratora (Admin) nie podlega ograniczeniom dziennym ani limitom generowania i publikacji.

### § 3. Współwłasność praw autorskich i licencje

1. Wszelkie postacie krokodyli, szablony graficzne, logotypy, tła oraz kod generatora stanowią wyłączną własność intelektualną marki **DilloCrocodillo / MTC OS**.
2. Z chwilą wygenerowania i zapisania unikatowego mema dochodzi do powstania utworu o charakterze współautorskim / zależnym pomiędzy DilloCrocodillo (dostawca bazy graficznej i postaci) a Użytkownikiem (twórca unikatowej kompozycji, tekstu i doboru elementów).
3. Użytkownik zachowuje prawo do niekomercyjnego udostępniania swoich memów z poszanowaniem oznaczeń marki DilloCrocodillo. Wykorzystanie komercyjne wygenerowanych grafik poza platformą przez Użytkownika wymaga odrębnej pisemnej zgody Administratora.
4. Użytkownik udziela DilloCrocodillo / MTC OS niewyłącznej, bezterminowej i nieodpłatnej (z zastrzeżeniem zasad sekcji o MemCollectionWear) licencji na wyświetlanie, promowanie i powielanie opublikowanych memów w obrębie ekosystemu oraz w oficjalnych mediach społecznościowych projektu.

### § 4. Ochrona treści i blokada zrzutów ekranu

1. W celu ochrony prywatności użytkowników, bezpieczeństwa wideo rozmów oraz zapobiegania nieautoryzowanemu kopiowaniu nieopublikowanych zasobów generatora, aplikacja wymusza techniczną blokadę wykonywania zrzutów ekranu i nagrywania obrazu (`FLAG_SECURE` / blokada przechwytywania widoku) dla standardowych kont użytkowników.
2. Próby ominięcia zabezpieczeń technicznych mogą skutkować zablokowaniem konta.
3. Jedynym wyjątkiem od blokady zrzutów ekranu jest zweryfikowane konto **Admin**, które zachowuje możliwość wykonywania zrzutów i zapisów wyłącznie w celach administracyjnych, moderacyjnych, technicznych oraz selekcji projektów do kolekcji MemCollectionWear.

### § 5. Kolekcja odzieżowa MemCollectionWear i Marketplace

1. Administrator może wytypować najwyżej oceniane lub najciekawsze memy stworzone przez społeczność do oficjalnych, limitowanych serii odzieży oraz akcesoriów marki **MemCollectionWear** (koszulki, bluzy, czapki, akcesoria).
2. Wybór mema do produkcji i sprzedaży w Marketplace przez Admina odbywa się za powiadomieniem autora projektu, któremu system przypisuje dedykowaną odznakę twórcy oraz ustalone w regulaminie kolekcji warunki udziału/tantiem (określone indywidualnie w powiadomieniu o wyborze lub karcie akcji).
3. Zakupy produktów MemCollectionWear w Marketplace podlegają osobnemu regulaminowi sprzedaży i płatności, z zachowaniem rozdziału danych bilingowych od anonimowego profilu społecznościowego.

---

## 4. POLITYKA PRYWATNOŚCI I NADZORU SYSTEMU MTC OS (WYCIĄG DLA DILLOCROCODILLO)

1. **Anonimowość w społeczności:** Profil społecznościowy, udział w pokojach, komentarze oraz generator DilloMem działają pod pseudonimem (aliasem) bez eksponowania prawdziwych danych osobowych i płatniczych innym użytkownikom.
2. **Separacja danych Marketplace:** Dane rozliczeniowe, adresy dostawy oraz historia płatności z tytułu zakupu produktów *MemCollectionWear* lub pakietów zwiększających limit publikacji są przetwarzane wyłącznie w odseparowanym module transakcyjnym i nigdy nie są łączone z publiczną historią memów ani prywatnych czatów.
3. **Bezpieczeństwo wizualne i moderacja:** System MTC OS przetwarza zdarzenia techniczne związane z limitami, uprawnieniami Admina i próbami naruszenia blokady zrzutów ekranu w celach utrzymania integralności oraz ochrony własności intelektualnej twórców i DilloCrocodillo.
