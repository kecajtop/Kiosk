## 1.6.4
- **Stonowana, nowoczesna kolorystyka interfejsu:** zastąpiono jaskrawy żółto-pomarańczowy akcent (`#F59E0B` / `#FB923C`) spokojnym, eleganckim błękitem (`#2563EB` → `#3B82F6` z białym tekstem na przyciskach głównych i stonowanym `#60A5FA` na etykietach), spójnym z panelem `kiosk-setup 1:1.0.69`.

## 1.6.3
- **Informacje o dostępnych aktualizacjach systemu operacyjnego (apt), nie tylko o samej wersji kiosk-setup.** Każda karta kiosku pokazuje teraz w statystykach pozycję „System”: nie sprawdzono / aktualny / liczbę dostępnych aktualizacji (z listą pakietów po najechaniu). W sekcji „Więcej” doszły przyciski **„Sprawdź aktualizacje systemu”** i (gdy są dostępne) **„Zainstaluj aktualizacje systemu (N)”** — wywołują te same, istniejące już w `kiosk-api` punkty `/api/os/check` i `/api/os/upgrade` przez istniejący mostek `/k/<id>/…`, bez żadnych zmian w `kiosk-setup`.

## 1.6.2
- **Naprawa: „Najnowsze wydanie” w panelu potrafiło pokazywać wersję sprzed kilku poprzednich aktualizacji kiosk-setup (np. 1.0.59, gdy kiosk już miał 1.0.62).** Dwie przyczyny naraz: panel w przeglądarce wczytywał tę informację tylko raz, przy otwarciu strony, i trzymał ją bez odświeżania choćby karta stała otwarta cały dzień; a serwer dodatku cache'ował odpowiedź z GitHuba na całą godzinę i mógł też dostać starszą wersję pliku z CDN-a (`raw.githubusercontent.com`). Teraz: przeglądarka odświeża tę informację co 5 min (nie tylko przy starcie), serwer skraca cache do 10 min i dokleja znacznik czasu do adresu, żeby ominąć cache CDN-a, a chwilowy błąd pobierania nie zamazuje już poprzednich, dobrych danych.

## 1.6.1
- **Naprawa: dodatek sam nękał fałszywym powiadomieniem „Nowa wersja dodatku Kioski: 1.6.0 (masz 1.5.1)”, mimo że 1.6.0 był już zainstalowany.** Stała `ADDON_VERSION` w `server.py` nie została zaktualizowana przy wydaniu 1.6.0 (zostawała przy 1.5.1), więc panel porównywał najnowszą wersję z GitHuba z własną, nieaktualną stałą zamiast z faktycznie zainstalowaną wersją. Teraz dodatek pyta Supervisora HA (`/addons/self/info`) o naprawdę zainstalowaną wersję zamiast polegać na ręcznie synchronizowanej stałej — ten rodzaj rozjazdu nie powtórzy się przy kolejnych wydaniach.

## 1.6.0
- **Nowoczesny interfejs WWW (Obsidian Glass):** zastąpiono toporny styl oliwkowo-terminalowy zaokrąglonymi, półprzezroczystymi kartami z subtelną poświatą, czytelną typografią bezszeryfową (monospace tylko dla adresów/wersji), kafelkami telemetrii z paskiem statusu online/offline, gradientowymi przyciskami z mikro-animacjami oraz nowoczesnymi oknami dialogowymi z rozmytym tłem.

## 1.5.1
- **Nowa kolorowa ikona i logo dodatku (`icon.png` 256×256, `logo.png` 512×512)** — spójny, wyrazisty styl wizualny ze wszystkimi dodatkami z repozytorium Kiosk.

## 1.5.0
- **Harmonogram tygodniowy automatycznego włączania/wyłączania kiosków.** Nowy przycisk
  „Harmonogram” przy każdym kiosku (obok „Zasilanie…”) — dla każdego dnia tygodnia osobno
  można zaznaczyć, czy harmonogram ma działać tego dnia, i podać godzinę włączenia oraz
  wyłączenia. Wymaga wcześniej ustawionego zasilania (przekaźnik i/lub WOL) - bez tego
  harmonogram nie miałby czym włączyć urządzenia.
  - Działa dokładnie przez te same mechanizmy co ręczne przyciski „Włącz”/„Wyłącz” - WOL
    (adres MAC albo encja HA) i/lub przekaźnik (encja `switch`/`light`/`input_boolean`).
  - Sprawdzane w tle co 30 s; żeby nie odpalić wł./wył. dwa razy w tej samej minucie (albo
    ponownie po restarcie dodatku akurat w tej minucie), zapamiętywana jest data ostatniego
    zadziałania osobno dla wł. i wył.
  - Karta kiosku (gdy jest online) pokazuje teraz też „Harmonogram: najbliższa zmiana”
    (np. „włączenie: jutro 07:00”), wyliczaną po stronie dodatku z ustawionego harmonogramu.
  - Każda godzina („wł.”/„wył.”) to niezależny wyzwalacz o konkretnej porze w danym dniu
    tygodnia — typowo „wł.” rano, „wył.” wieczorem tego samego dnia, ale harmonogram
    przechodzący przez północ też działa: trzeba włączyć oba sąsiadujące dni (np.
    poniedziałek z godziną „wł.” wieczorem, wtorek z godziną „wył.” nad ranem).

## 1.4.1
- **Naprawa: Sterowanie (VNC) przez panel dodatku nie działało.** Pośrednik dodatku (`/k/<kiosk>/...`)
  przekazywał zwykłe zapytania HTTP, ale nie umiał dogadać WebSocketu (brak nagłówków Upgrade/
  Connection i dwukierunkowego przesyłania bajtów po 101 Switching Protocols) — podgląd „Na żywo”
  (MJPEG, zwykłe żądanie HTTP) działał, ale włączenie „Sterowanie” wisiało bez końca na „Łączę
  sterowanie…”. Dodany osobny surowy tunel TCP do kiosku dla połączeń WebSocket.

## 1.4.0
- **Zdjęcia „to było w tym dniu”:** dodatek przeszukuje bibliotekę Media Home Assistant (`/media`)
  pod kątem zdjęć JPEG z datą EXIF i co dzień wysyła do kiosków z włączoną opcją (przycisk
  „Kalendarium” pod „Więcej”) zdjęcia zrobione tego samego dnia i miesiąca w którymkolwiek roku —
  do galerii kiosku (jak ręczne wgrywanie w panelu kiosku), bez dotykania zdjęć wgranych ręcznie.
  Sekcja „Wszystkie kioski naraz” pokazuje stan indeksu i przycisk „Odśwież indeks”.
- Wymaga dodania biblioteki Media w ustawieniach dodatku (mapowanie `media:ro`) — po aktualizacji
  dodatek może poprosić o ponowne uruchomienie, żeby to zastosować.

## 1.3.2
- Naprawa: pływający przycisk „Wszystkie kioski” (nad podglądem panelu kiosku) zasłaniał zakładkę
  „Ustawienia” na telefonie — podniesiony nad dolny pasek zakładek na wąskich ekranach.

## 1.3.1
- Przebudowany panel: na telefonie nic się już nie ucina (siatki nie wymuszały szerokości
  większej niż ekran). Karta kiosku pokazuje dane w dwukolumnowej tabeli zamiast ciasnych
  „chipów”, drugorzędne przyciski (zasilanie, wyłączanie, usuwanie) schowane pod „Więcej”,
  a sekcja „Wszystkie kioski naraz” jest zwijana i pogrupowana (komunikaty / widok / zasilanie
  / aktualizacja).

## 1.3.0
- **Zasilanie kiosków:** przy każdym kiosku „Ustaw zasilanie…” — przekaźnik (encja HA: switch/light/input_boolean,
  np. ESP32 / Sonoff) i Wake-on-LAN (adres MAC albo encja WOL). Przyciski **Włącz** (przekaźnik, potem pakiety WOL
  do skutku) i **Wyłącz** (kiosk zamyka system, potem przekaźnik odcina prąd); „Włącz / Wyłącz wszystkie”.
- MAC wpisuje się sam z kiosku (kiosk-setup 1.0.17+), zapamiętany do WOL, gdy kiosk jest wyłączony.
- Na karcie kiosku „Wyłączenie za …”, gdy zaplanowano automatyczne wyłączenie.
- Dodatek ma dostęp do API Home Assistant (`homeassistant_api`) — do przekaźników i WOL.

## 1.2.1
- Naprawa szukania w tle: token Supervisora czytany też z /run/s6/container_environment (s6-overlay nie przekazuje go do procesu), więc dodatek zna sieci HA i znajduje nowe kioski.
- Komunikat o braku tokenu tylko raz, a nie co 2 minuty.

## 1.2.0
- Parowanie bez tokenu: na kiosku „Paruj z HA” (kiosk-setup 1.0.15+), dodatek doda go sam.
- Szukanie kiosków w tle co 2 minuty; lista w panelu odświeża się sama.

## 1.1.0
- Wersje kiosków: przy każdym kiosku „aktualna” albo „↑ dostępna X” i przycisk „Aktualizuj do X” (z GitHuba).
- „Aktualizuj wszystkie z GitHuba” w sekcji Wszystkie kioski naraz.
- Pasek z informacją, gdy w repozytorium jest nowsza wersja dodatku.

## 1.0.1
- Pierwsze wydanie: lista kiosków z wyszukiwaniem w sieci, stan każdego kiosku, panel kiosku
  otwierany w Home Assistant (Ingress), akcje na wszystkie kioski naraz (komunikat, dymek, widok,
  ekrany, aktualizacja). Architektury aarch64 i amd64.
