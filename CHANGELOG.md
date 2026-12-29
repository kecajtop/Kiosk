# Zmiany

## 1.0.72 (2026-12-29)
- **Wyłączenie/restart komputera nigdy nie przerwie trwającej aktualizacji.** Nowa usługa systemd `kiosk-wait-update.service`, uruchamiana tuż przed każdym wyłączeniem albo restartem (zaplanowanym, ręcznym z panelu WWW, zdalnym z dodatku „Kioski”), wstrzymuje je, dopóki trwa instalacja aktualizacji kiosku (`kiosk-update-*`) lub systemu (`kiosk-osupgrade-*`) albo zajęte są blokady dpkg/apt — maksymalnie 15 minut, żeby nic nie zawiesić na zawsze w razie problemu. Nie chroni to przed odcięciem prądu z zewnątrz (np. inteligentne gniazdko sterowane z Home Assistant) — do tego dodano przykładową automatyzację HA w dodatku „Kioski”: `kiosk_manager/examples/home-assistant/kiosk-power-off-guard.yaml`.

## 1.0.71 (2026-12-29)
- **Krytyczna naprawa: formularz „Zapisz Meshtastic” w ogóle nie zapisywał ustawień.** Reorganizacja mobilnego interfejsu (1.0.63) skasowała cały kod JS obsługujący tę zakładkę: przycisk „Zapisz” nie wysyłał żądania do serwera, tylko przeładowywał stronę (dlatego dowolna zmiana — nie tylko wyłączenie Meshtastic — „wracała” do poprzedniej, zapisanej wcześniej wartości). Przywrócono zapis formularza (`POST /api/meshtastic`), przełącznik Sieć/USB, przycisk „Pokaż mapę na ekranie” (także w Pilocie) oraz przycisk „Zwolnij port 4403”.

## 1.0.70 (2026-12-29)
- **Odtwarzacz 8-bit/MS-DOS: pobieranie plików z zewnętrznych źródeł na żądanie.** Zamiast dołączać do repozytorium/pakietu cudzą (często chronioną prawem autorskim) muzykę demosceny, dodano w zakładce Retro sekcję **„Pobierz z internetu”** (tylko dla administratora): pole na adres URL pojedynczego pliku lub paczki `.zip` oraz przycisk pobierania, wraz z odnośnikami do znanych publicznych archiwów (HVSC/DeepSID, The Mod Archive, Zophar's Domain, VGMRips, Modland). Nowy endpoint `POST /api/retro/download` ściąga plik tymczasowo (limit 50 MB, tylko `http(s)://`) i dokłada go do biblioteki tym samym mechanizmem co ręczne wgrywanie — nic nie jest trzymane na stałe w repozytorium, dokładnie tak jak odtwarzanie YouTube czy pobieranie głosów Piper.
- **Naprawa: wbudowane utwory demo `.mod` odtwarzały się ułamek sekundy i odtwarzacz od razu przeskakiwał do kolejnego utworu w kółko.** Generator dźwięku (zarówno wbudowany syntezator Pythona, jak i natywne dekodery) liczył dźwięk szybciej niż czas jego rzeczywistego odtwarzania (nawet ~8× szybciej niż czas rzeczywisty), więc cały utwór trafiał do bufora `aplay` niemal natychmiast, a pętla odtwarzacza uznawała utwór za zakończony i — przy domyślnie włączonym zapętleniu — włączała kolejny, zanim poprzedni naprawdę się skończył. Dodano odtwarzanie w tempie rzeczywistym (dopasowanie do zegara) w obu ścieżkach dekodowania.

## 1.0.69 (2026-12-29)
- **Stonowana, nowoczesna kolorystyka panelu WWW (koniec z jaskrawym żółtym/pomarańczowym):**
  - Zastąpiono rażący neonowy bursztyn/żółć (`#F59E0B` / `#FB923C`) spokojnym, eleganckim błękitem łupkowym (`#2563EB` → `#3B82F6` z białym tekstem na przyciskach głównych i aktywnych zakładkach, stonowany `#60A5FA` na zaznaczeniach, suwakach i checkboxach).
  - Elementy `<code>` (adresy URL MJPEG / zrzutu ekranu / tematy MQTT) używają teraz czytelnego, delikatnego lodowego błękitu (`#93C5FD` w motywie ciemnym, `#1D4ED8` w jasnym) zamiast jaskrawej żółci.
  - Analogicznie ujednolicono paletę w dodatku Home Assistant **Kioski (`kiosk_manager 1.6.4`)**.

## 1.0.68 (2026-12-29)
- **Odtwarzacz starych formatów muzycznych 8-bit / MS-DOS (`SID`, `MOD`, `XM`, `S3M`, `IT`, `NSF`, `GBS`, `SPC`, `VGM`, `AY`, `SAP`, `AdLib OPL2/OPL3`, `MIDI`):**
  - **5 autentycznych skórek inspirowanych oryginalnymi odtwarzaczami MS-DOS i C64:** **Open Cubic Player (DOS 1994)**, **FastTracker II (DOS 1995)**, **Impulse Tracker (DOS 1996)**, **Commodore 64 SIDPLAY (64K RAM SYSTEM)** oraz **Scream Tracker 3 (CRT Zielony)** — z żywym 16-pasmowym analizatorem widma (peak-hold), oscyloskopem stereo PCM na żywo, listą sampli/kredytów z nagłówków binarnych (`.sid`, `.mod`, `.xm`, `.s3m`, `.it`, `.nsf`, `.sap`, `.spc`) oraz obsługą sub-utworów (`SUB - / SUB +`).
  - **Natywna pełnoekranowa aplikacja na ekran HDMI kiosku (`kiosk-retro`, tryb `retro`)** oraz **pełnoekranowy odtwarzacz WWW (`/retro`)** + nowa zakładka **Dźwięk → 🕹️ Retro 8-bit** (`#/retro`) i szybki przycisk na **Pilocie** z wgrywaniem plików pojedynczych oraz całych paczek `.zip`.
  - **Prawdziwe silniki dekodujące + natychmiastowe działanie od razu po instalacji:** obsługuje natywne `sidplayfp` (MOS 6581/8580), `openmpt123` (ProTracker/FT2/ST3/IT), `xmp`, `adplay` (AdLib/OPL2/OPL3), `opencubicplayer`, `timidity`, `sc68`, `ffmpeg`, ma przycisk 1-kliknięciowej instalacji silników w Panelu WWW oraz zawiera **3 wbudowane binarne utwory demo ProTracker `.mod`** i awaryjny syntezator `.mod` w czystym Pythonie.

## 1.0.67 (2026-12-29)
- **Krytyczna naprawa: panel WWW (`Ustawienia`/konfiguracja) potrafił zostać na „Ładowanie…” i nie działać wcale** (`Uncaught SyntaxError: Unexpected end of input` w konsoli przeglądarki). W funkcji `loadMesh()` (zakładka Meshtastic) brakowało jednej klamry zamykającej blok `if($('mhrelbtn')){…}` — kod obsługi przycisków głośności telefonu (`volkeys`) omyłkowo trafił do środka tego bloku, który nigdy się nie zamykał, więc cała reszta skryptu JS panelu (po funkcji `loadMesh`) stawała się częścią nigdy niezamkniętej funkcji i przeglądarka nie potrafiła sparsować całego pliku. Dodano brakującą `}` — panel znów się wczytuje.

## 1.0.66 (2026-12-29)
- **Odświeżone logo `kecaj` oraz ikony aplikacji (Kiosk Panel, Stream Live, PWA i Android):**
  - Zachowano oryginalny odręczny podpis **`kecaj`** z charakterystyczną strzałką spod litery `j`, wygładzono krawędzie w 3-krotnym nadpróbkowaniu, dodano subtelny gradient perłowo-srebrny z akcentem kolorystycznym na kropce `j` i strzałce oraz nowoczesne ciemne kafelki Obsidian Glass z poświatą (niebieski monitor w `logo-kiosk.png`, bursztynowy obiektyw z diodą REC w `logo-stream.png`) i czytelną typografię `KIOSK • PANEL` / `STREAM • LIVE`.
  - Odświeżono `icon-192.png`, `icon-512.png` oraz ikony `kiosk-android` (`mipmap-mdpi`..`xxxhdpi`): ciemne szkło Obsidian z bursztynowym monitorem, autentycznym odręcznym **`k`** z podpisu `kecaj` i świetlną diodą cyjanową.
  - Poprawiono widoczność logo w jasnym motywie panelu WWW (`kiosk-api` dodaje ciemną pigułkę pod logo w trybie jasnym).

## 1.0.65 (2026-12-29)
- **Dziennik wykrytych twarzy (rozpoznanych i nieznanych), zaszyfrowany na dysku.** Dotąd system rozpoznawania twarzy (`kiosk-faces-worker`) zapisywał wycinek wykrytej twarzy tylko tymczasowo w pamięci RAM (`/run`), nadpisywany przy każdej kolejnej detekcji — nic nie trafiało na dysk. Teraz każde nowe pojawienie się twarzy na kamerze (zarówno rozpoznanej osoby, jak i nieznanej) jest dopisywane do dziennika na dysku kiosku, do 500 wpisów (lub 500 MB).
  - **Zdjęcia w dzienniku są szyfrowane** kluczem losowanym raz na danym kiosku (`/etc/kiosk/faces.key`, tylko odczyt dla roota), strumieniem opartym o HMAC-SHA256 w trybie licznikowym z uwierzytelnieniem (szyfrowanie-potem-MAC) — bez nowych zależności pakietowych. Klucz nie wchodzi do kopii zapasowej ustawień (to dane, nie konfiguracja) i nigdzie się nie wysyła.
  - Nowa zakładka **„Dziennik wykrytych twarzy”** w Panelu WWW → Automatyka → Rozpoznawanie twarzy: miniatury z czasem, kamerą, imieniem (lub „nieznana”) i podobieństwem, usuwanie pojedynczego wpisu oraz czyszczenie całego dziennika. Funkcję można wyłączyć przełącznikiem „Zapisuj dziennik wykrytych twarzy” (domyślnie włączona, gdy rozpoznawanie twarzy jest aktywne).
  - Nowe, tylko administracyjne endpointy API: `GET /api/faces/log`, `GET /api/faces/log/<plik>` (zdjęcie po odszyfrowaniu), `DELETE /api/faces/log/<plik>`, `POST /api/faces/log/clear`.

## 1.0.62 (2026-12-29)
- **Naprawa: wysłanie timelapse'u (dodatek Timelapse RTSP) na ekran kiosku potrafiło nic nie pokazać.** Przy każdym przełączeniu zawartości ekranu (`kiosk-session`) stara zawartość dostawała tylko 1 s na czyste zamknięcie, zanim leciał `kill -KILL` na całą grupę procesów — za mało dla Chromium na wolniejszym sprzęcie, co zostawiało osieroconą blokadę profilu (`SingletonLock`) i nowe Chromium (z filmem z timelapse'u) mogło się nie uruchomić, dając czarny/pusty ekran bez żadnego błędu. Teraz kiosk-session odpytuje grupę procesów co 0,1 s przez maks. 2 s zamiast sztywnego 1 s przed `-KILL`.
- **Timelapse RTSP: strona odtwarzacza na ekranie kiosku (`/watch/<token>`) pokazuje teraz widocznie, co się dzieje**, zamiast cichego czarnego ekranu: wskaźnik ładowania/buforowania, do 5 automatycznych prób ponownego załadowania filmu po błędzie odtwarzania i czytelny komunikat diagnostyczny (z kodem błędu), jeśli film mimo to się nie uruchomi.

## 1.0.61 (2026-12-29)
- **Meshtastic: eliminacja zakleszczeń (deadlocków) i blokowania pojedynczego portu TCP 4403 na stacji:**
  - `MeshtasticBridge` nie wywołuje już blokującego `TCPInterface()` ani `iface.close()` z założoną blokadą `self.lock` — usuwa to zakleszczenie (gdy `close()` synchronicznie odpalało `_on_lost` na tym samym zamku albo wątek czytający pakiety węzłów wchodził w konflikt z `/api/status`).
  - **Koniec z „wojną o port 4403” (single-client TCP na ESP32):** po rozłączeniu kiosk stosuje wykładniczy backoff (`25 s → 50 s → 100 s → 120 s`) i nie łączy się natychmiast w 0 ms, a zapisy stanu do `/run/kiosk-mesh.json` przy napływie pakietów `node.updated` są ograniczane (throttling), dzięki czemu nie zapychają wątku odbiorczego.
  - Złagodzono TCP keepalive (`60 s / 15 s × 4` zamiast `15 s / 5 s`), co nie zrywa połączeń z węzłami ESP32 w trybie oszczędzania energii Wi-Fi.
  - Dodano przycisk **„🔓 Zwolnij port 4403 (5 min)”** (`POST /api/meshtastic/release`) w Panelu WWW → Połączenia → Meshtastic oraz dokładne logi czasu łączenia/rozłączeń/backoffu w Diagnostyce (`kiosk-api`).

## 1.0.60 (2026-12-29)
- **Mapa Meshtastic na ekranie: powrót do zwykłego widoku przyciskiem i (opcjonalnie) automatycznie po czasie.** W ustawieniach Meshtastic (panel WWW) doszło pole „Mapa na ekranie — automatyczny powrót po (minuty)” (0 = bez limitu, tylko ręczny powrót jak dotąd). Po włączeniu mapy z ustawionym limitem `kiosk-api` sam zaplanuje powrót do zwykłego widoku kiosku po zadanym czasie (`threading.Timer`), anulowany przy ręcznym powrocie lub ponownym włączeniu mapy.
- **Lista stacji na panelu bocznym mapy (`kiosk-mesh-map`) nie miga już przy każdym odświeżeniu (co 5 s).** Wiersze stacji są teraz aktualizowane w miejscu (tekst/kolory) zamiast być niszczone i tworzone od nowa — pełne przebudowanie następuje tylko wtedy, gdy faktycznie zmieni się zestaw widocznych stacji.
- **Twardszy TCP keepalive dla połączenia z węzłem Meshtastic po Wi-Fi/LAN.** Biblioteka `meshtastic` nie ustawia `SO_KEEPALIVE`, więc martwe połączenie (węzeł zgubił sieć bez czystego zamknięcia TCP) mogło wisieć przez wiele minut, zanim kiosk je wykrył i spróbował połączyć się ponownie. Teraz gniazdo dostaje agresywny keepalive (martwe łącze wykrywane w ~30-60 s), co powinno skrócić okresy „stacja czasem jest offline i nie można się do niej podłączyć”.

## 1.0.59 (2026-12-29)
- **Krytyczna naprawa: `kiosk-api` nie startował po aktualizacji do 1.0.58 (`SyntaxError: unterminated triple-quoted string literal`, pętla `activating (auto-restart)`).** Poprzedni commit przez pomyłkę obciął plik `kiosk-api` o ponad 1300 linii (reszta panelu WWW — JS automatyki/harmonogramu/ticker/aktualizacji, zamknięcie literału `PAGE = r"""…"""` i cały kod serwera po nim), a przy okazji usunął obsługę `POST /api/meshtastic/map` (przełącznik mapy Meshtastic). Plik odtworzono z ostatniej poprawnej wersji i ponownie naniesiono na niego tylko zamierzone zmiany z 1.0.58 (tryb ekranu `meshmap` oraz poprawkę uprawnień `/run/kiosk-alert.conf` przez `pwd.getpwnam`), z zachowaniem endpointu `/api/meshtastic/map`.
  - **Jeśli kiosk już nie odpowiada na porcie 8088 po aktualizacji do 1.0.58:** zaloguj się po SSH i uruchom `sudo kiosk-update git` (pobierze i zbuduje poprawiony kod z `main`) — nie wymaga działającego panelu WWW.

## 1.0.58 (2026-12-29)
- **Mapa Meshtastic na ekranie kiosku: natywny pełnoekranowy widok `kiosk-mesh-map` (koniec z pustym ekranem z logo kecaj):**
  - Zastąpiono otwieranie mapy na ekranie kiosku przez `chromium-browser` (który potrafił nie wystartować w trybie RTSP albo po nagłym `kill -KILL` zostawiał blokadę profilu, pokazując samo logo kecaj i małą pigułkę na dole) dedykowanym, natywnym programem **`kiosk-mesh-map`** (Python + Tkinter, ten sam lekki silnik co `kiosk-clock` i `kiosk-photos` — zero zależności od Chromium, start w <0,5 s).
  - Pełnoekranowa mapa obsługuje kafelki OpenStreetMap (ciemne i jasne, z lokalnym cache i siatką awaryjną offline), przeciąganie/powiększanie, klikalne znaczniki stacji, linie bezpośrednich połączeń RF (`0 hop`) z dystansem i SNR, wysuwaną kartę telemetrii, panel boczny ze wszystkimi stacjami i ostatnimi wiadomościami oraz duży przycisk **`← Wróć do widoku`** w górnym pasku.
  - Schowano zdublowaną małą pigułkę `kiosk-status` na czas wyświetlania mapy, poprawiono uprawnienia `/run/kiosk-alert.conf` (`pwd.getpwnam`) oraz automatyczne czyszczenie osieroconych plików `SingletonLock` Chromium w `kiosk-layout`.

## 1.0.57 (2026-12-29)
- **Nowoczesny, odświeżony interfejs WWW wszystkich paneli (`kiosk-setup`, `Kioski`, `Dashboard RTSP`, `Timelapse RTSP`):**
  - Zastąpiono toporny, kanciasty styl oliwkowo-terminalowy (`4px`, wszędzie czcionka maszynowa i WIELKIE LITERY) nowoczesnym ciemnym motywem **Obsidian Glass** (`#0B0F17` z subtelną poświatą błękitno-bursztynową, półprzezroczyste karty `backdrop-filter: blur`, wyraźna głębia i cienie, zaokrąglone komponenty `10–16px`).
  - Nowoczesna typografia bezszeryfowa (`Inter` / system-ui) dla etykiet, nawigacji i przycisków, przy zachowaniu `IBM Plex Mono` dla adresów IP/URL, kodu i liczb telemetrii.
  - Gradientowe przyciski główne z subtelną poświatą i mikro-animacjami kliknięcia, segmentowane pigułki podsekcji (`.subnav`), zmodernizowana karta odtwarzacza w Pilocie (`.pnow`), zaokrąglone chipy statusu w nagłówku, szklany dolny pasek na telefonach oraz równie dopracowany **tryb jasny** w panelu kiosku.

## 1.0.56 (2026-12-29)
- **YouTube (live + VOD): całkowite usunięcie problemów z firewallem kiosku, `ffmpeg` na Ubuntu, Pythonem 3.8 i buforowaniem MPD:**
  - **Automatyczne przepuszczanie YouTube i radia przez zaporę (`kiosk-firewall allow-host`):** domyślnie włączony firewall kiosku blokował połączenia wychodzące do `youtube.com` i serwerów CDN `*.googlevideo.com` (w tym przekierowania). Nowa komenda `kiosk-firewall allow-host` (z pamięcią w RAM `/run/kiosk-fw-extra` przetrwającą godzinne `refresh`) automatycznie dopuszcza hosty YouTube/CDN i radia w momencie odtwarzania.
  - **Python pobiera segmenty HLS i podaje je przez `pipe:0` do `ffmpeg`:** usunięto problematyczną opcję `-rw_timeout` i bezpośrednie pobieranie HLS/HTTPS przez `ffmpeg` (źródło błędów i długiego buforowania w różnych wersjach `ffmpeg` na Ubuntu 20.04/22.04/24.04). Teraz `kiosk-api` sam pobiera playlistę `.m3u8` i strumieniuje segmenty `.ts` (ostatnie 2 segmenty = start w <1 s) z automatycznym odświeżaniem wygasającego manifestu dla transmisji 24/7.
  - **Zgodność z Pythonem 3.8 i stabilność MPD:** zastąpiono `.removesuffix(".mp3")` funkcją zgodną z Pythonem 3.8 (Ubuntu 20.04), dodano flagi czystego strumienia MP3 (`-write_xing 0 -id3v2_version 0 -flush_packets 1`), usunięto 30-sekundowy limit bezczynności gniazda (który zrywał VOD po zapełnieniu bufora MPD), wyeliminowano wyścig podwójnego połączenia MPD, dodano `mpc clearerror` i rzetelne raportowanie błędów po 12 s zamiast fałszywego komunikatu „Odtwarzam”.
  - **Szersze wsparcie linków i fallback:** rozpoznawane są też skrócone adresy kanałów (`youtube.com/NazwaKanalu`), `youtube-nocookie.com/embed/...`, klient `ANDROID_VR` jako 3. opcja InnerTube, preflight `Range` dla VOD oraz awaryjny potok `yt-dlp -o - | ffmpeg`.

## 1.0.55 (2026-12-29)
- **Wyświetlanie timelapse'ów i filmów MP4 na ekranie kiosku:**
  - Dodano `--autoplay-policy=no-user-gesture-required` w `kiosk-layout` dla bezproblemowego automatycznego startu pełnoekranowego odtwarzacza timelapse'ów z dodatku **Timelapse RTSP 1.5.0**.
  - Dodano obsługę parametru `video` w `/api/alert` oraz trybu `video` w `kiosk-layout` (płynne pełnoekranowe odtwarzanie wideo MP4 w pętli przez `mpv` ze sprzętowym dekodowaniem).

## 1.0.54 (2026-12-29)
- **YouTube VOD + Live: naprawa błędu `HTTP 403 Forbidden` na zwykłych filmach i szybszy start HLS w MPD.**
  - Zwykłe filmy YouTube (`watch?v=`, `youtu.be/`, `m.youtube.com`, `music.youtube.com`) potrafiły zwracać `HTTP 403 Forbidden`, gdy `ffmpeg` pobierał je zwykłym żądaniem `GET` bez nagłówka `Range:`. Lokalny relay pobiera teraz strumień VOD sekwencyjnie w blokach 512 KB (`Range: bytes=...`, preferując strumieniowy WebM/Opus `itag 251`) i podaje do `ffmpeg` przez `pipe:0` — eliminuje to błędy `403`.
  - Adres lokalnego relaya kończy się teraz na `.mp3` (`/internal/yt/<token>.mp3`), dodano szybkie próbkowanie (`-probesize 131072 -analyzeduration 1000000`), osobne czyste flagi dla HLS i wydłużone do 8 s okno weryfikacji startu MPD.
  - Czytelniejszy komunikat dla nieistniejącego kanału YouTube (HTTP 404).

## 1.0.53 (2026-12-29)
- **Meshtastic: statystyki stacji online na ekranie i interaktywna mapa węzłów (jak w aplikacji Meshtastic).**
  - **Na ekranie kiosku (`kiosk-status`):** gdy Meshtastic jest włączony, obok ikon stanu wyświetla się kompaktowa pigułka z małymi ikonkami (ikona sieci LoRa, licznik stacji `online/wszystkie`, ikona pinu GPS z liczbą stacji z pozycją oraz klikalny przycisk **Mapa** / **Powrót**). Jedno dotknięcie/kliknięcie przełącza ekran na mapę i z powrotem.
  - **Widok mapy stacji (`/mesh-map`):** pełnoekranowa, ciemna/jasna mapa OpenStreetMap (z lokalnym cache kafelków `/var/cache/kiosk-maptiles` i siatką awaryjną offline), znaczniki węzłów z nazwą skróconą, ikoną roli (Router/Repeater, Tracker, Czujnik, Klient, Węzeł lokalny), wskaźnikiem baterii, liniami bezpośredniego połączenia RF (0 hop) z odległością i SNR, wysuwaną kartą szczegółów stacji (telemetria, napięcie, ChUtil, wysokość, temperatura/wilgotność), wyszukiwaną listą wszystkich stacji, podglądem ostatnich wiadomości oraz przyciskiem **„← Wróć do widoku”**.
  - **Panel WWW i Home Assistant (MQTT):** statystyki `online/total` oraz przycisk przełączania mapy na ekranie w Pilocie i zakładce Meshtastic, a w HA nowe encje: czujniki **„Meshtastic online”** i **„Meshtastic stacje”** oraz przełącznik **„Mapa Meshtastic”** (`<prefiks>/meshtastic/map/set`).

## 1.0.52 (2026-12-29)
- **YouTube (kanały, transmisje na żywo i filmy): niezawodne odtwarzanie bez błędów `This video is not available` i bez zrywania HLS w MPD.**
  - **Bezpośredni resolver InnerTube (ANDROID / IOS):** kiosk nie polega już w pierwszej kolejności na domyślnych klientach `yt-dlp` (`android_vr` / `tv`), które na systemie bez środowiska JS zwracały „This video is not available” nawet dla aktywnych transmisji (szczególnie na kanałach parafialnych oznaczonych jako „dla dzieci”). Linki do kanałów (w tym `/c/...`, `/user/...`, `/@uchwyt`, `/channel/ID` — również z `/live`, `/streams` czy `?si=...`) rozwiązywane są bezpośrednio przez HTTP + `/live` + awaryjnie `/streams`, a dopiero w razie niepowodzenia używany jest fallback `yt-dlp` z `player_client=android,ios,mweb,web`.
  - **Lokalny relay `ffmpeg → MP3` (`/internal/yt/<token>`, tylko `127.0.0.1`):** strumienie YouTube (szczególnie transmisje na żywo HLS `.m3u8` wybierane w najniższym bitrate wideo dla oszczędności pasma oraz podpisane linki `googlevideo` wymagające odpowiedniego `User-Agent`) są transkodowane w locie do czystego `audio/mpeg` (MP3 128 kbps) z automatycznym wznawianiem połączenia — dzięki czemu MPD odtwarza je płynnie i nie przerywa po kilku segmentach.
  - **Prawdziwy tytuł i kontrola startu:** `audio_play()` weryfikuje krótko, czy MPD i `ffmpeg` faktycznie ruszyły (zamiast cichego sukcesu przy błędzie), a karta „Teraz gra” / panel WWW / Home Assistant pokazują rzeczywisty tytuł transmisji/filmu z YouTube.

## 1.0.51 (2026-12-29)
- **Link do kanału YouTube: pewniejsze trafienie w aktualną transmisję.** Stare „zwyczajowe”
  adresy kanału (`.../c/nazwa`, `.../user/nazwa`) bywały zawodne przy dopisywaniu `/live` —
  yt-dlp potrafił trafić na nieaktualny/usunięty film zamiast bieżącej transmisji (stąd np.
  „This video is not available” mimo że kanał realnie nadaje). Kiosk rozwiązuje teraz taki
  adres najpierw do kanonicznego (`.../channel/ID` albo `.../@uchwyt`), pod którym `/live`
  działa pewnie — tak jak robią to dedykowane serwisy do transmisji Mszy.
- **Radio: „Do ulubionych” bez okienka `prompt()`.** Nazwa dla ulubionych to teraz zwykłe pole
  tekstowe obok przycisku, nie wyskakujące okienko przeglądarki — które w niektórych
  wbudowanych przeglądarkach (WebView) potrafiło się nie pokazać, przez co przycisk wyglądał
  na niedziałający.

## 1.0.50 (2026-12-29)
- **Jaśniejszy błąd dla linku do kanału YouTube bez aktywnej transmisji.** Gdy kanał
  (`.../c/nazwa`, `.../@nazwa` itd.) nie nadaje akurat na żywo, `/live` czasem przekierowuje
  na ostatnią (zakończoną/usuniętą/prywatną) transmisję zamiast wprost powiedzieć „nie ma teraz
  na żywo” — kiosk pokazywał wtedy surowy błąd yt-dlp w stylu „This video is not available”.
  Teraz w tym konkretnym przypadku komunikat mówi wprost: „ten kanał nie transmituje teraz na
  żywo (spróbuj ponownie w czasie transmisji)”.

## 1.0.49 (2026-12-29)
- **YouTube z Home Assistant bez zapisywania w ulubionych.** Nowa encja tekstowa
  „Odtwórz z adresu” (`<prefiks>/play/set`, auto-wykrycie MQTT) — wklej z karty encji
  w HA dowolny adres (w tym link YouTube: film, transmisja na żywo, kanał) i kiosk
  od razu go odtworzy, tak samo jak „Odtwórz z adresu” w panelu WWW.

## 1.0.48 (2026-12-29)
- **Meshtastic: automatyczne wyszukiwanie węzła w sieci.** Ustawienia → Meshtastic →
  przy adresie IP nowy przycisk **„Szukaj w sieci”** — przeszukuje lokalną sieć
  (port API 4403 oraz, dla pewności, stronę WWW węzła) i pokazuje znalezione węzły
  z przyciskiem „Użyj” (tak samo jak istniejące „Wykryj broker w sieci” dla MQTT).

## 1.0.47 (2026-12-29)
- **Aktualizacje systemu (apt) w panelu.** Panel → System → „Aktualizacje i kopia” →
  nowa sekcja **System operacyjny**: pokazuje nazwę i wersję Ubuntu/Debian
  (`/etc/os-release`) oraz pozwala sprawdzić (`apt-get update` + lista pakietów do
  aktualizacji z obecną/dostępną wersją) i zainstalować (`apt-get upgrade -y`, w tle)
  dostępne aktualizacje systemowe — niezależnie od aktualizacji samego kiosk-setup.
  Instalacja idzie przez `kiosk-ro run`, więc działa także przy włączonym trybie
  „dysk tylko do odczytu” (efekt widoczny po restarcie).

## 1.0.46 (2026-12-29)
- **Kompleksowy audyt i naprawa błędów** we wszystkich modułach projektu (kiosk-setup,
  dodatki HA kiosk_manager/kiosk_dashboard_rtsp/kiosk_timelapse, edytor LVGL, aplikacja
  Android) — pełny opis w commicie `a483943`. W samym kiosk-setup m.in.: naprawiony
  protokół debconf przy instalacji/przełączaniu edycji full↔light, `resolve_youtube()`
  z osobnym (krótkim) czasem ważności cache dla transmisji na żywo i oddzielonym stderr
  od wyniku, automatyczne ponawianie połączenia w `MeshtasticBridge` po jego utracie,
  poprawne działanie `Content-Range`/416 przy przewijaniu nagrań, naprawione duplikaty ID
  w formularzu WWW, krótsze trzymanie blokady w harmonogramie, usunięte wycieki plików
  tymczasowych i zombie-procesów `aplay`, oraz szereg mniejszych poprawek w skryptach
  (`kiosk-firewall`, `kiosk-clock`, `kiosk-ro`, `kiosk-photos` i innych).

## 1.0.45 (2026-12-29)
- **Meshtastic w Home Assistant (MQTT).** Kiosk zgłasza teraz w HA (przez auto-wykrycie MQTT):
  czujnik binarny „Meshtastic” (połączono/nie) oraz encję zdarzenia „Wiadomość Meshtastic”
  (typ zdarzenia `ogolna`/`prywatna`, z atrybutami nadawca i treść) — każda odebrana wiadomość
  trafia do HA od razu, więc można na niej budować automatyzacje (np. powiadomienie na telefon,
  zapis do loga, warunek w automatyzacji) niezależnie od dymka/głosu na samym kiosku.

## 1.0.44 (2026-12-29)
- **Radio i muzyka: obsługa linków YouTube.** W „Odtwórz z adresu” i w ulubionych stacjach
  można teraz podać zwykły link YouTube — do filmu, do transmisji na żywo (`.../live`) albo
  sam link do kanału (`youtube.com/@nazwa`, `.../c/nazwa`, `.../channel/ID`) — z kanału kiosk
  sam weźmie jego aktualną transmisję na żywo (dopisuje `/live`). Kiosk pobiera z takiego
  linku bezpośredni strumień audio przez **yt-dlp** (doinstalowywany automatycznie przy
  pierwszym użyciu, bez twardej zależności pakietu — rzadko potrzebny, spory download).
  Link YouTube w ulubionych nie wygasa (linki ze strumieniem są podpisane i wygasają po
  kilku godzinach — kiosk rozwiązuje je na nowo przy każdym odtworzeniu).
  - Znane ograniczenie: transmisja na żywo to dla MPD plik manifestu HLS (`.m3u8`) —
    zagra go tylko MPD zbudowany z obsługą HLS (wtyczka ffmpeg); jeśli nie, przy próbie
    grania pojawi się błąd.
- **Nowa integracja: Meshtastic (LoRa).** Panel WWW → Ustawienia → **Meshtastic**: kiosk
  łączy się z węzłem Meshtastic po sieci (Wi-Fi/LAN, port API) albo po USB i pokazuje
  przychodzące wiadomości tekstowe dymkiem na ekranie i/lub czyta je na głos — osobno
  konfigurowalne dla wiadomości **ogólnych** (kanał/rozgłoszeniowych) i **prywatnych**
  (do tego węzła): każda kategoria ma własny przełącznik włącz/wyłącz, „pokaż dymkiem”
  i „czytaj na głos”. Biblioteka `meshtastic` (pip) doinstalowywana automatycznie przy
  pierwszym włączeniu integracji. Na razie tylko odbiór — kiosk nie wysyła wiadomości.
- Nowa zależność pakietu: `python3-pip` (potrzebny do doinstalowania yt-dlp/meshtastic
  przy pierwszym użyciu tych dwu nowych funkcji — nie było to wcześniej gwarantowane).

## 1.0.43 (2026-11-29)
- **Automatyczna aktualizacja kiosku także przy uruchomieniu**, nie tylko co noc o 3:30.
  `kiosk-update.timer` dostał drugi wyzwalacz (`OnBootSec=3min`) — kilka minut po każdym
  starcie/restarcie kiosku sprawdza i instaluje nowszą wersję z ustawionego adresu, dokładnie
  tak samo jak dotychczasowe nocne sprawdzanie (respektuje przełącznik „Aktualizuj
  automatycznie” w panelu → System — nic się nie zmienia, jeśli jest wyłączony).

## 1.0.42 (2026-11-01)
- **Naprawa:** usługa VNC (x11vnc) czasem w ogóle nie startowała po wolniejszym rozruchu systemu —
  systemd ubijał oczekiwanie na gniazdo X11 po domyślnym limicie 90 s (`start-pre operation timed
  out`), a VNC wracało dopiero przy kolejnym automatycznym restarcie usługi. Limit startu podniesiony
  do 300 s. Objawy u użytkownika: „Łączę sterowanie…” w przeglądarce wisi bez końca tuż po starcie
  kiosku, mimo że inne funkcje panelu działają.

## 1.0.41 (2026-10-30)
- Panel → System → **Cockpit**: opcjonalna instalacja ogólnego panelu administracyjnego Debiana/
  Ubuntu (CPU/RAM/dysk/sieć, usługi, konta, terminal w przeglądarce), osobnego od panelu kiosku.
  Nie instalowany domyślnie — przycisk „Zainstaluj” (port 9090, chroniony tymi samymi regułami co
  SSH/VNC/panel).
- Podgląd „Na żywo” / Sterowanie: przycisk **⛶ Pełny ekran**.
- Instalator (.deb): opcjonalne pytania o **konto administratora panelu WWW** (nazwa + hasło) —
  pozwala zalogować się do panelu od razu po instalacji, bez losowego klucza API. Puste hasło =
  bez zmian (bez tworzenia konta albo bez zmiany istniejącego). Konto i hasło można też dodać/
  zmienić później w panelu (Ustawienia → Konta) lub przez `sudo dpkg-reconfigure kiosk-setup`.
- **Aplikacja Kiosk na Androida 1.6** (`releases/kiosk-android-1.6.apk`): naprawiono pełny ekran
  (⛶) podglądu/sterowania i zoom (pinch) ekranu kiosku — nie działały we wbudowanym WebView
  aplikacji (brak obsługi HTML5 fullscreen i wyłączony domyślnie pinch-zoom). Aktualizacja
  w aplikacji sama to wykryje.

## 1.0.40 (2026-10-30)
- Podgląd „Na żywo” (Kamery): przełącznik **„Wolne łącze (VPN, zdalnie)”** — mniejsza
  rozdzielczość i mniej klatek/s strumienia MJPEG, dla łączy (np. VPN), na których pełna jakość
  (do 1200 px, 10 kl./s) powodowała czarny ekran. Dłuższy limit zapisu strumienia (90 s zamiast
  30 s) dla wolniejszych/opóźnionych łączy.

## 1.0.39 (2026-10-30)
- Panel → Debug → Statystyki: prawdziwa historia obciążenia kiosku w bazie RRD (rrdtool) —
  CPU, pamięć RAM, dysk, temperatura i sieć, próbkowane co minutę. Wykresy 24 godziny/7 dni/
  30 dni/rok, z malejącą rozdzielczością jak w klasycznym MRTG/Cacti.

## 1.0.38 (2026-10-28)
- Pokaz zdjęć: zdjęcia ze współrzędnymi GPS w EXIF dostają małą mapkę OpenStreetMap w rogu,
  pokazującą miejsce zrobienia zdjęcia (kafelki pobrane raz, trzymane w pamięci na dysku —
  bez internetu albo z zablokowanym firewallem po prostu nie widać mapki, samo zdjęcie i tak
  się wyświetla). Firewall kiosku (gdy włączony) wpuszcza serwery kafelków sam.

## 1.0.37 (2026-10-25)
- Zmiana widoku jest teraz dużo szybsza, gdy układ ekranu zostaje taki sam (ten sam tryb, podział
  mix, zegar) i zmienia się tylko adres strony (web/mix) i/lub treść kamer (rtsp/mix, bez zmiany
  ich liczby): zamiast przeładowywać cały ekran, kiosk podmienia adres w już działającym
  Chromium (przez lokalny port debugowania, 127.0.0.1) i/lub źródło w już działającym mpv
  (przez jego gniazdo IPC) — bez zabijania i restartu procesów. Każda inna zmiana (tryb, podział,
  zegar, liczba kamer) działa jak dotychczas (pełne przeładowanie).

## 1.0.36 (2026-10-25)
- Panel → Ekran: przyciski do odsłuchania dźwięków zegara na żądanie — klik lampy Nixie, syrena
  zegara-bomby i kurant Westminster zegara kukułka — bez czekania na pełną minutę/godzinę.

## 1.0.35 (2026-10-25)
- Zegar słowny (**words_pl** / **words_en**): nowo zapalane litery przy zmianie minuty przez chwilę
  przewijają się po przypadkowych literach alfabetu — jak dekodowanie hasła — zanim ustawią się
  na właściwej literze.

## 1.0.34 (2026-10-25)
- Karta „Plan dnia” (kalendarz) dostała trzeci styl: **Lampy Nixie** — każdy znak jako świecąca
  pomarańczowa lampa. Ustawienia → Kalendarz → Styl karty.

## 1.0.33 (2026-10-25)
- Nowy wygląd zegara: **flux** — panel retro sci-fi z trzema świecącymi ramionami zbiegającymi się
  w rdzeniu i czerwonym cyfrowym wyświetlaczem czasu (oryginalna grafika). Ustawienia → Ekran → Wygląd zegara.

## 1.0.32 (2026-10-25)
- Karta „Plan dnia” (kalendarz) dostała opcjonalny styl **tablica (split-flap)** — jak dworcowa/lotniskowa
  tablica odjazdów, każdy znak jako osobna klapka. Ustawienia → Kalendarz → Styl karty.

## 1.0.31 (2026-10-25)
- Zegar **kukulka** dostał kurant w stylu Westminster (jak Big Ben): krótka melodia o :15/:30/:45 oraz
  pełna melodia z uderzeniami godzin o pełnej godzinie.

## 1.0.30 (2026-10-25)
- Nowy wygląd zegara: **flipdot** — żółta tablica z obracającymi się krążkami (jak dworcowa tablica
  odjazdów). Krążki, które zmieniają stan przy zmianie minuty, animują przez chwilę "obrót na boku".
  Ustawienia → Ekran → Wygląd zegara.

## 1.0.29 (2026-10-25)
- Zegar **nixie**: bardziej realistyczna grafika — miękka, rozmyta poświata katody (bez "schodków"),
  siateczka anody (sześciokątne oczka jak na prawdziwych lampach), połysk szkła i delikatna winieta
  wewnątrz tuby.

## 1.0.28 (2026-10-25)
- Nowy wygląd zegara: **nuklearny** (żart) — zielony wyświetlacz jak w panelu reaktora, żółto-czarne pasy
  ostrzegawcze i znak radioaktywny. Ustawienia → Ekran → Wygląd zegara.
- Zegar **nixie** dostał delikatne kliknięcie przy zmianie minuty (jak przełączenie prawdziwej lampki).
- Zegar **bomba** dostał syrenę alarmową, odtwarzaną raz przy wyborze tego wyglądu.

## 1.0.27 (2026-10-25)
- Dwa nowe wyglądy zegara: **kukulka** (drewniana szafka z wahadłem i ciężarkami-szyszkami) i **bomba**
  (żartobliwy zegar z czerwonymi cyframi i wiązką dynamitu). Ustawienia → Ekran → Wygląd zegara.
- Nowa funkcja: **minutnik**. Ustawienia → Automatyka → Minutnik — proste odliczanie (minuty/sekundy,
  opcjonalna nazwa), karta z czasem w prawym dolnym rogu ekranu, dźwięk i dymek po zakończeniu.

## 1.0.26 (2026-10-25)
- Nowy wygląd zegara: **nixie** — szklane lampy Nixie ze świecącymi pomarańczowymi cyframi (retro
  elektronika lat 60.). Ustawienia → Ekran → Wygląd zegara.

## 1.0.25 (2026-10-25)
- Panel WWW pokazuje teraz wersję zainstalowanego oprogramowania w nagłówku (przy nazwie kiosku i godzinie),
  widoczną dla każdego, bez wchodzenia w Ustawienia → System.

## 1.0.24 (2026-10-25)
- Naprawa: na telefonie zapis ustawień kalendarza (np. przełączenie „Kalendarz włączony”) mógł wyczyścić
  wpisany link iCal, jeśli w międzyczasie panel odświeżył pola z serwera. Teraz panel nie nadpisuje pól
  kalendarza, dopóki nie zapiszesz zmian (albo nie przeładujesz strony).
- Sprawdzanie kalendarzy (encje Home Assistant i linki iCal) działa częściej — co 90 s zamiast co 5 minut.

## 1.0.23 (2026-10-25)
- Naprawa: pojedyncze (niecykliczne) wydarzenia z linków iCal (.ics) pokazywały się na kiosku nawet jeśli były
  dawno w przeszłości — brakowało filtrowania po zakresie dat (działało ono tylko dla wydarzeń cyklicznych).
  Teraz liczy się tylko „ile dni do przodu” ustawione w Kalendarzu, tak jak dla encji Home Assistant.
- Data wydarzenia w agendzie (karta w rogu, pasek) pokazuje teraz dzień tygodnia, np. „czw 29.10” zamiast
  samej daty (dla dni innych niż dziś/jutro).

## 1.0.22 (2026-10-25)
- **Ekran kiosku jako kamera RTSP:** Ustawienia → MQTT i integracje → „Ekran jako kamera RTSP”. Dla Frigate,
  go2rtc i NVR-ów, które potrzebują RTSP zamiast dotychczasowego MJPEG. Adres: `rtsp://<kiosk>:8554/kiosk`.
  Serwer (ffmpeg x11grab → h264, tryb nasłuchu) obsługuje jednego widza na raz i wznawia się automatycznie po
  rozłączeniu. Port 8554 dodany do firewalla kiosku.

## 1.0.21 (2026-10-25)
- **Kalendarz bez Home Assistant:** Ustawienia → Kalendarz — nowe pole na tajne linki iCal (.ics), np. z Google
  Calendar (Ustawienia kalendarza → Scalanie kalendarza → Tajny adres w formacie iCal). Kiosk pobiera je
  bezpośrednio, bez żadnej integracji w Home Assistant i bez konta dewelopera Google. Do 5 linków naraz, można
  łączyć z encjami `calendar.*` z HA. Obsługiwane są też wydarzenia cykliczne (RRULE: codziennie/co tydzień/co
  miesiąc/co rok) i wyjątki (EXDATE). Plik z linkami zapisywany teraz z uprawnieniami 600 (tylko root), bo
  zawiera tajne adresy.

## 1.0.20 (2026-10-18)
- Naprawa: gdy dpkg zostało przerwane wcześniej (np. restart w trakcie instalacji), każda kolejna aktualizacja
  kończyła się błędem „dpkg został przerwany, należy wykonać ręcznie dpkg --configure -a”, mimo ponawiania
  próby. `kiosk-update` wykrywa teraz taki stan (`dpkg --audit`) i sam kończy przerwaną konfigurację przed
  ponowną próbą instalacji.

## 1.0.19 (2026-10-18)
- Naprawa: kiosk po aktualizacji pokazywał pustą wersję (ping, panel, dodatek Kioski, encja „Aktualizacja” w HA bez
  zainstalowanej wersji). postinst restartuje kiosk-api, gdy dpkg ma pakiet jeszcze jako „half-configured” — teraz
  ta wersja też się liczy.

## 1.0.18 (2026-10-18)
- **Automatyczna jasność wg położenia słońca:** Ustawienia → Jasność i wyłączanie. Jasność rośnie o świcie i
  maleje o zmierzchu; wysokość słońca z encji `sun.sun` w Home Assistant, a bez HA — obliczona z
  szerokości/długości geograficznej (Automatyka → Pogoda). Ustawiane: jasność w nocy i w dzień (%).
- **Panel kiosku, porządek na telefonie:** opis każdej sekcji (np. „Widoki”, „Harmonogram”) schowany pod
  „ⓘ Co to jest” zamiast zajmować miejsce na stałe; w Pilocie drugorzędne przyciski ekranu (Noc teraz / wg
  godzin / Odśwież / Zakończ alarm, jasność) schowane pod „Więcej”; mniejsze przyciski pilota i kafelków radia
  na wąskim ekranie. Na karcie Kamery „Na żywo” i „Odśwież” to teraz małe przyciski z ikoną (▶ / ⟳) zamiast
  szerokich przycisków z tekstem.
- Dodatek Kioski 1.3.1: ten sam porządek w panelu dodatku — karta kiosku pokazuje dane w dwukolumnowej tabeli,
  drugorzędne przyciski (zasilanie, wyłączanie, usuwanie) pod „Więcej”, a „Wszystkie kioski naraz” jest zwijane.
  Naprawiony też błąd układu: siatki wymuszały szerokość większą niż ekran telefonu, więc tekst się ucinał.
- Gotowe pakiety: `releases/kiosk-setup_1.0.18_amd64.deb`, `releases/kiosk-setup-light_1.0.18_amd64.deb`.

## 1.0.17 (2026-10-18)
- **MAC i Wake-on-LAN w stanie kiosku:** `GET /api/status` → `network_hw` (interfejs trasy domyślnej, MAC, Wi-Fi,
  WOL z `ethtool`); w panelu kafelek „MAC”, w HA sensor diagnostyczny „Adres MAC”. Dodatek Kioski 1.3.0 bierze
  z niego adres do WOL.
- **Czas do automatycznego wyłączenia:** `shutdown_in_s` w `/api/status`, w panelu „Wyłączenie … (za X h Y min)”,
  w HA sensor „Do wyłączenia” (min).
- `ethtool` w Recommends (stan WOL karty sieciowej).
- **Dodatek Kioski 1.3.0:** włączanie i wyłączanie kiosków przekaźnikiem z HA i przez Wake-on-LAN (pojedynczo
  i wszystkie naraz); 1.2.1 — poprawione szukanie kiosków w tle (token Supervisora).
- Gotowe pakiety: `releases/kiosk-setup_1.0.17_amd64.deb`, `releases/kiosk-setup-light_1.0.17_amd64.deb`.

## 1.0.16 (2026-10-18) · aplikacja Kiosk 1.5
- **Odtwarzacz w Androidzie (aplikacja 1.5):** powiadomienie z okładką, tytułem i stacją, przyciski ⏮ ⏯ ⏭ — także na
  ekranie blokady, w słuchawkach i na zegarku. Głośność kiosku z przycisków telefonu działa też w tle i przy
  zablokowanym ekranie (jak przy Chromecaście). Włączane w ustawieniach aplikacji („Odtwarzacz w powiadomieniu”).
- **Pilot w panelu jak odtwarzacz:** okładka, tytuł, wykonawca i stacja, przyciski ⏮ ⏯ ⏭ i głośność −/+.
- **API:** `POST /api/audio/toggle` (graj/pauza — wznawia ostatnią stację), `POST /api/radio/step {"dir": 1|-1}`
  (następna/poprzednia ulubiona), `GET /api/nowplaying/art` (okładka); MQTT `radio_next/set`, `radio_prev/set`
  i przyciski „Następna stacja” / „Poprzednia stacja” w HA. Dostępne też dla kont domowników.
- Gotowe pakiety: `releases/kiosk-setup_1.0.16_amd64.deb`, `releases/kiosk-setup-light_1.0.16_amd64.deb`,
  `releases/kiosk-android-1.5.apk`.

## 1.0.15 (2026-10-18) · dodatek Kioski 1.2.0
- **Paruj z HA:** przycisk w panelu kiosku (MQTT i Home Assistant) otwiera parowanie na 5 minut — dodatek Kioski
  sam znajduje kiosk w sieci i dodaje go do listy, bez SSH i przepisywania tokenu. Jedno kliknięcie = jedno
  sparowanie; `/api/ping` mówi, czy parowanie jest otwarte. API: `POST /api/pair/open` (administrator),
  `POST /api/pair/claim` (bez logowania, tylko w otwartym oknie).
- **Dodatek Kioski 1.2.0:** szukanie kiosków w tle co 2 minuty i automatyczne parowanie.
- Gotowe pakiety: `releases/kiosk-setup_1.0.15_amd64.deb`, `releases/kiosk-setup-light_1.0.15_amd64.deb`.

## 1.0.14 (2026-10-18) · dodatek Kioski 1.1.0 · aplikacja Kiosk 1.4
- **Aktualizacje kiosku w Home Assistant:** encja „Aktualizacja” (zainstalowana i dostępna wersja, opis, postęp,
  przycisk „Zainstaluj” — kiosk widać w Ustawienia → Aktualizacje), przełącznik „Automatyczne aktualizacje”
  (nocne) i przycisk „Sprawdź aktualizacje”. Kiosk sprawdza dostępną wersję co 6 godzin. MQTT: `update/set` = `install`,
  `auto_update/set` = `ON`/`OFF`, `update_check/set`.
- **Podgląd ekranu w Home Assistant:** w panelu (Połączenia → MQTT i Home Assistant) gotowe adresy dla integracji
  MJPEG IP Camera — ekran kiosku na żywo jako kamera w HA.
- **Dodatek Kioski 1.1.0:** przy każdym kiosku „aktualna” albo „↑ dostępna X” i przycisk „Aktualizuj do X”,
  „Aktualizuj wszystkie z GitHuba”; pasek, gdy w repozytorium jest nowsza wersja samego dodatku.
- **Aplikacja Kiosk 1.4:** „Aktualizuj aplikację automatycznie” (domyślnie włączone) — nowa wersja instaluje się
  sama przy codziennym sprawdzeniu (Android 12+ bez pytania, gdy system na to pozwala).
- Gotowe pakiety: `releases/kiosk-setup_1.0.14_amd64.deb`, `releases/kiosk-setup-light_1.0.14_amd64.deb`,
  `releases/kiosk-android-1.4.apk`.

## 1.0.13 (2026-10-18)
- **Szybki podgląd ekranu na żywo:** Kamery → „▶ Na żywo” pokazuje teraz strumień wideo ekranu kiosku (MJPEG z ffmpeg,
  ok. 10 klatek/s, obraz dopasowany do telefonu, ok. 20% jednego rdzenia tylko podczas oglądania) zamiast wolnego VNC.
  „Sterowanie” przełącza na VNC (z mocniejszą kompresją) do klikania i pisania. Podgląd dostępny też dla domowników.
- Gotowe pakiety: `releases/kiosk-setup_1.0.13_amd64.deb`, `releases/kiosk-setup-light_1.0.13_amd64.deb`.

## 1.0.12 (2026-10-18)
- **Ekran kiosku na żywo (VNC w panelu):** Kamery → „▶ Na żywo” — płynny podgląd ekranu kiosku w przeglądarce
  i w aplikacji, bez osobnego programu VNC. Domyślnie tylko podgląd; „Sterowanie” pozwala klikać i pisać na kiosku.
  noVNC 1.7.0 w panelu, połączenie WebSocket → x11vnc (127.0.0.1:5900) z jednorazowym biletem (tylko administrator),
  działa też przez HTTPS. „Wstecz” w telefonie zamyka podgląd.
- Gotowe pakiety: `releases/kiosk-setup_1.0.12_amd64.deb`, `releases/kiosk-setup-light_1.0.12_amd64.deb`.

## Aplikacja Kiosk 1.3 (2026-10-18)
- **Aktualizacja aplikacji z GitHuba:** aplikacja raz dziennie sprawdza `android.json` w repozytorium (i przyciskiem
  „Sprawdź aktualizację aplikacji” w jej ustawieniach), pobiera nowy APK, sprawdza SHA-256 i uruchamia systemową
  instalację. Gdy instalacja się nie uda — otwiera pobieranie w przeglądarce. Wersję 1.3 trzeba zainstalować raz ręcznie.

## 1.0.11 (2026-10-18)
- **Nowy układ panelu:** strona główna to **Pilot** — „Teraz gra”, głośność −/+ i stop, kafelki ulubionych stacji,
  widoki i ekran, „Powiedz”, jasność. Nowa zakładka **Kamery**: podgląd ekranu kiosku i kamery na żądanie.
- **Na telefonie:** trzy zakładki na dole (Pilot, Kamery, Ustawienia) zamiast dwóch przewijanych pasków u góry;
  **Ustawienia** to jedna lista sekcji (jak w Androidzie) z paskiem „‹ Ustawienia” w każdej pozycji; jedna warstwa ramek,
  krótszy nagłówek.
- **Aplikacja Kiosk 1.2** (`releases/kiosk-android-1.2.apk`): otwiera się na Pilocie (radio i głośność na górze);
  w ustawieniach aplikacji widok po otwarciu: Pilot, Kamery, Radio i muzyka, Ustawienia.
- Gotowe pakiety: `releases/kiosk-setup_1.0.11_amd64.deb`, `releases/kiosk-setup-light_1.0.11_amd64.deb`.

## 1.0.10 (2026-10-18)
- **Aplikacja Kiosk 1.1** (`releases/kiosk-android-1.1.apk`): otwiera się od razu na sterowaniu radiem; w ustawieniach
  aplikacji wybór widoku po otwarciu (Radio, Start, Głośność, Co wyświetla kiosk). Instaluje się na wersję 1.0.
- **Radio w panelu:** „Teraz gra” (stacja i utwór) i duże kafelki ulubionych stacji — stuknięcie gra, ponowne zatrzymuje;
  na telefonie lista rozwijana chowa się, gdy są kafelki.
- Gotowe pakiety: `releases/kiosk-setup_1.0.10_amd64.deb`, `releases/kiosk-setup-light_1.0.10_amd64.deb`.

## 1.0.9 (2026-10-18)
- **Aplikacja na Androida** (`releases/kiosk-android-1.0.apk`, kod w `kiosk-android/`): panel kiosku na pełnym
  ekranie, fizyczne przyciski głośności telefonu sterują głośnością kiosku, wyszukiwanie kiosków w sieci,
  zapamiętany token, HTTPS kiosku z potwierdzeniem odcisku certyfikatu, przycisk „wstecz” cofa zakładki.
- **Panel na telefonie:** pasek pilota na dole (głośność −/+, stop, ekran wł./wył.), większe pola dotyku,
  instalacja na ekranie głównym (manifest aplikacji, ikona, kolor paska), przyciski −/+ przy głośności.
- **Przyciski głośności w przeglądarce:** gdy przeglądarka je przekazuje (klawiatury, część przeglądarek),
  sterują głośnością kiosku; API `{"volume_step": 5}` w `POST /api/audio` i MQTT `volume/step`.
- Gotowe pakiety: `releases/kiosk-setup_1.0.9_amd64.deb`, `releases/kiosk-setup-light_1.0.9_amd64.deb`.

## 1.0.8 (2026-10-18)
- **Rozpoznawanie twarzy (lokalnie):** Automatyka → Rozpoznawanie twarzy. Kiosk wykrywa twarze na wybranych kamerach
  (YuNet) i rozpoznaje dodane osoby (SFace, OpenCV) — bez chmury. Osoby: zdjęcia albo zapis twarzy prosto z kamery.
  W HA: czujniki „Twarze kamera N”, „Osoba kamera N” i zdarzenie „Twarz” (rozpoznana / nieznana). Reakcje: powitanie
  głosem („Cześć, {imie}!”), alarm z kamerą i nagranie przy nieznanej osobie. Instalacja na żądanie
  (`sudo kiosk-faces install`, ok. 100 MB z internetu, ok. 300 MB na dysku); działa też w wersji light (bez powitania).
- **Szybsze aktualizacje:** `update-grub` i `update-initramfs` uruchamiają się tylko po zmianie linii startowej
  albo motywu startowego (logo); wymuszenie: `sudo kiosk-bootlogo initramfs --force`.
- Gotowe pakiety: `releases/kiosk-setup_1.0.8_amd64.deb`, `releases/kiosk-setup-light_1.0.8_amd64.deb`.

## 1.0.7 (2026-10-18)
- **Przełączanie edycji:** System → Aktualizacje → „Przełącz na wersję light” / „Przełącz na wersję pełną” —
  kiosk pobiera z GitHuba pakiet drugiej edycji, instaluje go (ustawienia zostają) i przestawia adres
  aktualizacji na `update.json` albo `update-light.json`. W terminalu: `sudo kiosk-update switch light|full`.
- **Aktualizacja przez panel WWW:** wgrywanie pakietu działa też przy przesyłaniu porcjami (chunked) i przyjmuje
  pakiet light; „Jaka wersja jest dostępna?” i „Aktualizuj z GitHuba” zapisują adres same (bez „Zapisz”);
  panel pokazuje błąd aktualizacji zamiast komunikatu o sukcesie i „Brak nowszej wersji”, gdy nic nie zainstalowano;
  przy nieudanej instalacji kiosk odświeża listy pakietów (`apt-get update`) i próbuje ponownie (nowe zależności).
- **Pasek informacyjny:** przewijany tekst nie zapętla się już po lewej stronie — krótki tekst wychodzi w całości
  za lewą krawędź i wjeżdża z prawej, długi płynie w dwóch kopiach z odstępem.
- Gotowe pakiety: `releases/kiosk-setup_1.0.7_amd64.deb`, `releases/kiosk-setup-light_1.0.7_amd64.deb`.

## 1.0.6 (2026-10-17)
- **Wi-Fi:** zakładka Połączenia → Wi-Fi i sieć — stan kart, skanowanie sieci, połączenie (DHCP albo stały adres)
  z automatycznym cofnięciem po 2 min bez potwierdzenia; oszczędzanie energii Wi-Fi wyłączone (kiosk zawsze
  osiągalny); `wpasupplicant` i `iw` w zależnościach; stan Wi-Fi w Diagnostyce.
- **Aktualizacje:** „Aktualizuj z GitHuba (wydanie)” bez ustawiania adresu oraz „Aktualizuj z gita (najnowszy kod)” —
  kiosk pobiera kod z gałęzi main, sam buduje pakiet swojej edycji i instaluje (`kiosk-update github`, `kiosk-update git`).
- Gotowe pakiety: `releases/kiosk-setup_1.0.6_amd64.deb`, `releases/kiosk-setup-light_1.0.6_amd64.deb`.

## 1.0.5 (2026-10-16)
- **Wersja light** — pakiet `kiosk-setup-light` (ok. 0,3 MB): ekran (Chromium, kamery RTSP, USB), wszystkie
  zegary i widoki, panel WWW, MQTT/Home Assistant, automatyka ekranu, aktualizacje i muzyka (MPD, radio, DLNA).
  Bez mowy (Piper, espeak), mówiącego zegara, interkomu i asystenta głosowego. Zastępuje pełny pakiet i odwrotnie.
- Aktualizacje z GitHuba osobno dla każdej edycji: `update.json` (pełna) i `update-light.json` (light);
  kiosk nie zmienia edycji automatycznie.

## 1.0.4 (2026-10-16)
- **Mimika oczu:** słownik ok. 350 słów i fraz po polsku i angielsku (powitania, posiłki, pogoda, alarmy,
  goście i przesyłki, przypomnienia, pora snu, upomnienia). Dopasowanie od początku słowa, wygrywa nastrój
  z największą liczbą trafień.

## 1.0.3 (2026-10-16)
- **Nowe wyglądy zegara:** Oczy robota z zegarem, Same oczy robota, Zegar słowny (PL), Zegar słowny (EN),
  Zegar radiowy (LCD), Kod czasu DCF77, LED z pierścieniem.
- **Mimika podczas mowy:** gdy kiosk mówi, oczy patrzą na rozmówcę, pulsują w rytm głosu i przybierają
  wyraz pasujący do treści komunikatu.

## 1.0.2 (2026-10-16)
- **kiosk-setup 1:1.0.2** — nowe wyglądy zegara: **Oczy z zegarem** (para oczu rozgląda się, mruga
  i zerka na godzinę przy zmianie minuty) i **Same oczy** (bez godziny).

## 1.0.1 (2026-10-16)
Pierwsze wydanie.

- **kiosk-setup 1:1.0.1** — wszystkie funkcje kiosku opisane w [docs/DOKUMENTACJA.md](docs/DOKUMENTACJA.md),
  w tym aktualizacje z GitHuba (`update.json` z wersją, adresem i sumą SHA-256).
- **Dodatek HA „Kioski” 1.0.1** — panel wszystkich kiosków w Home Assistant.
