## 1.15.1
- **CYD 2.8" ESP32-S3 jako domyślna podstawa edytora i Kreatora projektu:**
  - Dodano dedykowany preset sprzętowy **`CYD 2.8" ESP32-S3 (320×240)`** (`esp32-s3-devkitc-1`, `variant: ESP32S3`, 16 MB Flash + Octal PSRAM, SPI `GPIO12/11/13`, `ILI9341`, podświetlenie PWM `GPIO45`, dotyk pojemnościowy `CST816` I2C `GPIO16/15/17/18`) i ustawiono go jako domyślną płytkę w Kreatorze nowego projektu oraz na liście presetów wyświetlacza w pasku głównym.
  - Klasyczna wersja `ESP32-2432S028 (CYD 2.8" ESP32)` pozostała dostępna zaraz poniżej jako osobny preset.

## 1.15.0
Nowy **Kreator projektu ESPHome LVGL („Nowy projekt”)** do szybkiego tworzenia kompletnej konfiguracji urządzenia z wyborem płytki, wyświetlacza, dotyku i szablonu:

- **4-krokowy kreator w pasku głównym (`Nowy projekt` → `NewProjectWizard.tsx`):**
  1. **Urządzenie i sieć:** nazwa przyjazna, automatyczny slug pliku `.yaml`, Wi-Fi (`!secret` lub ręczne SSID/hasło) oraz przełączniki modułów (`api:`, `ota:`, `captive_portal:`, `time: homeassistant`, `web_server:`).
  2. **Płytka i ekran (`esphomeBoards.ts`):** wyszukiwarka + **12 gotowych presetów sprzętowych** z pinami SPI/I2C/RGB, podświetleniem i dotykiem (**ESP32-2432S028 CYD 2.8"**, **ESP32-3248S035 Sunton 3.5"**, **ESP32-4848S040 Guition 4" 480×480**, **ESP32-8048S070 Sunton 7"**, **ESP32-8048S043 Sunton 4.3"**, **WT32-SC01 Plus**, **Elecrow CrowPanel 5"**, **Waveshare 1.28" okrągły GC9A01**, **ESP32-S3-BOX-3**, **M5Stack CoreS3**, **LilyGO T-Display-S3**) + tryb **Własna płytka (Custom ESP32/S3/C3/C6/P4)** oraz przełącznik obrotu ekranu (`0° / 90° / 180° / 270°`).
  3. **Szablon startowy i motyw:** 3 motywy kolorów (**Ciemny nowoczesny**, **OLED Czarny**, **Jasny klasyczny**), 5 szybkich szablonów (**Panel Smart Home** dopasowany do rozdzielczości i ekranów okrągłych, **Pusty ekran**, **Zegar analogowy**, **Termostat**, **Wielostronicowy + `top_layer`**) oraz wybór dowolnego z 22 oficjalnych przykładów `esphome.io`.
  4. **Podsumowanie i gotowy YAML:** podgląd wygenerowanego kompletnego pliku ESPHome, kopiowanie, pobieranie `.yaml`, natychmiastowe otwarcie w edytorze wizualnym/emulatorze (`Export Full`) albo bezpośredni zapis nowego pliku w folderze ESPHome Home Assistant.
- **Nowy bezpieczny endpoint `POST /api/esphome/create` w `server/index.js`:**
  - Tworzy nowy plik `<slug>.yaml` atomowo w katalogu ESPHome (z walidacją nazwy pliku i ochroną przed nadpisaniem istniejącego pliku `409 Conflict`), po czym automatycznie podpina go w edytorze pod przycisk `Save`.

## 1.14.0
Pełna biblioteka **22 oficjalnych przykładów ESPHome LVGL** z dokumentacji `esphome.io` (do testowania jednym kliknięciem zarówno w **Emulatorze ekranu**, jak i w **Edytorze wizualnym**):

- **Nowy moduł `esphomeExamples.ts` z pogrupowanym menu (`<optgroup>`) w pasku głównym i w Emulatorze:**
  - **Cookbook ESPHome (`esphome.io/cookbook/lvgl/`):** Zegar analogowy (`meter` + `unscii_8` + `script`), Prognoza pogody (`GRID` + ikony MDI 100 px), Barometr pogodowy (`meter` + 3 kolorowe łuki `arc`), Sterowanie oświetleniem (`switch` + `slider` + sceny), Termostat / Klimat (półokrągły `arc` + `spinbox`), Odtwarzacz multimedialny (ikony MDI + głośność), Panel wielostronicowy z `top_layer` (nawigacja `buttonmatrix` + 3 strony + pasek statusu) oraz Sterowanie roletą / bramą.
  - **Układy (`esphome.io/components/lvgl/layouts/`):** Minimalny „Hello World!”, układ `FLEX` (`ROW`, `ROW_WRAP`, `flex_grow`), Dashboard `GRID [CONTENT, FR(1)]` + `FLEX WRAP` oraz skrótowy układ `GRID` (`layout: 3x2`).
  - **Wszystkie widgety (`esphome.io/components/lvgl/widgets/`):** `arc` (`NORMAL`, `REVERSE`, `SYMMETRICAL` + półokrągły), `bar` + `slider` (poziome i pionowe), `button` + `style_definitions` + globalny `theme:`, `buttonmatrix` (klawiatura PIN + `control` + `recolor`), `switch` + `checkbox`, `meter` (prędkościomierz z gradientowym `tick_style`), `dropdown` + `roller` + `spinbox` + `textarea`, `spinner` (`2s`, `60deg`) + `qrcode` + `led` + `line`, `tabview` (zakładki) oraz `tileview` + `msgbox` (kafelki i okno dialogowe).
- **Usprawnienia parsera i układów odkryte podczas testów przykładów `esphome.io`:**
  - Obsługa skrótowego zapisu siatki **`layout: NxM`** (np. `layout: 3x2` → `3` wiersze × `2` kolumny `FR(1)`, domyślne centrowanie komórek) w `lvglLayout.ts`.
  - Zachowywanie właściwości `layout` i `pad_*` wewnątrz zakładek `tabview` oraz kafelków `tileview`, a także obsługa aliasu `body` i obiektowych przycisków w `msgbox` w `yamlConverter.ts`.

## 1.13.0
Wierne odwzorowanie kart **`GRID`** z ikonami **MDI 100 px** (np. oficjalny przykład `weather_forecast` z dokumentacji ESPHome):

- **Prawdziwe domyślne wyrównanie komórek `GRID` (`START` zamiast `STRETCH`):**
  - Zgodnie ze specyfikacją ESPHome LVGL, `grid_cell_x_align` i `grid_cell_y_align` domyślnie wynoszą teraz `START` (z obsługą domyślnych wartości ustawionych na kontenerze `layout:`), a rozciąganie do 100% następuje tylko przy jawnym `STRETCH`.
  - Naprawiono edytor wizualny (`CanvasWidget.tsx`), gdzie komórki `GRID` bez `width`/`height` zawsze rozciągały się na `100%` (psując `grid_cell_y_align: CENTER` obok dużej ikony pogody), a jednocześnie `label` z `grid_cell_x_align: STRETCH` i `text_align: RIGHT` miał `width: max-content` (przez co wartości `--.- °C` nie wyrównywały się do prawej krawędzi kolumny).
- **Domyślne obramowanie karty `obj` jak w motywie LVGL:**
  - Kontenery `obj` bez jawnego `border_width: 0` (i przy nieprzezroczystym tle) rysują teraz subtelne obramowanie `1 px` oraz zaokrąglenie `10 px` (zgodnie z domyślnym motywem LVGL), dzięki czemu białe karty na białym tle są poprawnie widoczne.
- **Natychmiastowe ładowanie fontów ikon na Canvas 2D i poprawna kolejność parsowania `font:`:**
  - `fontRegistry` jawnie wywołuje `document.fonts.load(...)` po wstrzyknięciu stylów (`Material Design Icons`, `Montserrat`, `Press Start 2P`, `Font Awesome 6 Free` i lokalnych `.ttf`), dzięki czemu duże ikony pogodowe `\U000F14E4` / `\U000F0597` natychmiast pojawiają się na `<canvas>` zamiast kwadracików `□`.
  - W `parseFullESPHomeFile` sekcja top-level `font:` jest teraz wczytywana **przed** parsowaniem widgetów `lvgl:`, dzięki czemu pomiary etykiet od razu znają prawdziwy rozmiar niestandardowych czcionek (również gdy ID fontu nie kończy się liczbą).
  - Dodano przykład **„Prognoza pogody (GRID + ikony MDI)”** do menu przykładów Emulatora oraz rozpoznawanie sekcji `text:` przy imporcie pełnego pliku ESPHome.

## 1.12.0
Wierne odwzorowanie zegara analogowego i widgetu **`meter`** z dokumentacji ESPHome (porównane 1:1 ze zrzutem z urządzenia):

- **Naprawa geometrii wskazówek `meter` (`radial_offset` i `length`):**
  - Zgodnie ze specyfikacją ESPHome LVGL, `radial_offset` to odległość od **środka tarczy na zewnątrz** (domyślnie `0`), a wskazówka biegnie od `innerR = radial_offset` do `outerR = radial_offset + length` (wcześniej wskazówki z `length: 70%` / `96%` były rysowane odwrotnie od brzegu tarczy, odrywały się od środka i traciły środkową kropkę osi!).
  - Poprawka zastosowana we wszystkich 3 silnikach: **Emulatorze Canvas 2D**, **edytorze wizualnym (CanvasWidget)** oraz **WASM LVGL v9** (`lvglPreviewSerializer.ts`).
- **Prawdziwa kolejność warstw, prostokątne podziałki i oś `meter`:**
  - 4-przebiegowe rysowanie zgodne z `lv_meter`: najpierw łuki tła wszystkich skal, potem podziałki (`lineCap: 'butt'` — ostre prostokątne kreski jak w LVGL) i etykiety liczbowe wszystkich skal, następnie wszystkie wskazówki (`lineCap: 'butt'` domyślnie, `'round'` tylko przy `rounded: true`) **NA WIERZCHU** podziałek/cyfr, a na końcu pełna kropka osi w środku.
  - Edytor wizualny (`CanvasWidget`) przelicza teraz `meter` w prawdziwych pikselach 1:1 (`viewBox="0 0 width height"`) zamiast w sztucznym `0..100`, co wcześniej ponad dwukrotnie pogrubiało podziałki i rozwalało odstępy etykiet (`label_gap`).
- **Czcionka pikselowa `unscii_8` / `unscii_16` i półprzezroczyste tło `label` (`bg_opa` bez `bg_color`):**
  - Wbudowane czcionki `unscii_*` ładują teraz prawdziwy pikselowy font bitmapowy (`Press Start 2P`) zamiast cienkiego Courier New.
  - Etykiety z `bg_opa: 60%` (bez jawnego `bg_color`, np. `date_style` pod `MON` / `APR 22`) rysują teraz półprzezroczyste tło za tekstem zgodnie z LVGL.
- **Podgląd na żywo skryptów zegara (`script:` / `time:` → `lvgl.indicator.update` / `lvgl.label.update`):**
  - Przy imporcie pełnego pliku ESPHome z `script:`/`time:` edytor automatycznie rozpoznaje dynamiczne aktualizacje wskazówek (`minute_hand`, `hour_hand`, `second_hand`) i etykiet daty/dnia (`day_label`, `date_label`) i pokazuje aktualny czas na żywo (bez modyfikowania eksportowanego YAML-a!).
  - Dodano oficjalny przykład **„Zegar analogowy (meter + script)”** do menu przykładów Emulatora.

## 1.11.0
Duży skok wierności odwzorowania LVGL — zarówno w **Emulatorze ekranu (Canvas 2D)**, w **edytorze wizualnym (Canvas)**, jak i w trybie **WASM LVGL v9**:

- **Prawdziwa kaskada i dziedziczenie stylów LVGL (`theme`, `page`, kontenery):**
  - Dziedziczenie `text_color`, `text_font`, `text_align`, `text_letter_space` i `text_line_space` od `lvgl:` → `theme.page` / `page` → `obj` / `button` / `arc` / `tabview` / `tileview` → dzieci (zamiast resetować kolor i font w zagnieżdżonych kontenerach).
  - Pełne scalanie części stylów z globalnego `theme:` i `style_definitions:` (`items` w `buttonmatrix`, `indicator` i `knob` w `arc`/`bar`/`slider`/`switch`/`checkbox`/`spinner`).
  - Pełna obsługa `pad_ver` i `pad_hor` na stronach, stylach i wszystkich widgetach oraz obsługa `ignore_layout: true` / `floating: true` (wyłączenie z przepływu `FLEX`/`GRID`) i procentowych przesunięć `x`/`y`.
- **Koniec ze sztucznymi wymiarami w parserze YAML (`obj`, `GRID STRETCH`, `SIZE_CONTENT`):**
  - `parseWidget` nie wpisuje już fałszywych domyślnych rozmiarów (`200×100` / `100×50`) na widgety bez jawnego `width`/`height` — dzięki temu `GRID STRETCH`, `SIZE_CONTENT`, `theme.*.width/height` i pełnoekranowe `tabview`/`tileview` działają zgodnie z LVGL (i nie powodują dryftu round-trip).
  - Dodano parsowanie i eksport dzieci `arc.widgets` (np. etykieta temperatury w środku łuku) oraz `label.long_mode` (`WRAP`, `DOT`, `CLIP`, `SCROLL`).
- **Dokładniejsze czcionki, wagi i ikony (Montserrat, MDI, symbole LVGL):**
  - Wbudowane czcionki LVGL (`montserrat_10`–`montserrat_48`) ładują teraz prawdziwego **Montserrata** zamiast Ariala, a `gfonts://Rodzina@700` poprawnie rozdziela nazwę i wagę.
  - Usunięto sztuczne pogrubianie (`fontWeight: 600`) wszystkich czcionek ≥22 px — waga (`300`–`900`) i kursywa są odczytywane z definicji fontu.
  - Automatyczne doładowywanie fontów **Material Design Icons** (`\U000Fxxxx`) oraz **FontAwesome Solid** dla wbudowanych symboli LVGL (`\uF000`–`\uF8FF`, np. Wi-Fi, bateria, domek) + natychmiastowe przerysowanie Emulatora po zdarzeniu `document.fonts` `loadingdone` (koniec z pustymi kwadracikami `□`).
  - Usunięto sztuczny margines szerokości (`+38 px` przy dużych zegarach) z `measurePreviewText`, dzięki czemu wyśrodkowane i wyrównane do prawej etykiety nie uciekają w lewo na płótnie.
- **Wierny `label` i `buttonmatrix` (paski nawigacji w `top_layer`):**
  - Usunięto sztuczny limit `16 px` na rozmiar czcionki/ikon w `buttonmatrix` w edytorze wizualnym oraz naprawiono ignorowanie `widget.pad_all`.
  - Pełna obsługa `buttonmatrix`: wieloliniowe etykiety `\n` (np. ikona + podpis), `recolor` (`#RRGGBB tekst#`), stany `items.checked` / `items.pressed` / `items.disabled`, flagi przycisków `control` (`checked`, `hidden`, `disabled`, `checkable`, `recolor`), `one_checked`, `selected_button`, gradienty, cienie i przezroczyste tło `bg_opa: TRANSP` bez narzuconych ramek.
  - `label`: `text_align` domyślnie `LEFT` (nie jest już mylnie zgadywany z `align` widgetu), tekst startuje od górnej krawędzi pola jak w LVGL, dodano `recolor` także w edytorze wizualnym oraz obsługę `long_mode: DOT/CLIP`.
- **Spójny ciemny motyw i brakujące widgety w edytorze wizualnym (`CanvasWidget`):**
  - Edytor wizualny rozpoznaje ciemne tło ekranu (np. `bg_color: 0x000000`) i nie wymusza już białych pól i ciemnego tekstu na `textarea`, `dropdown`, `roller`, `spinbox`, `msgbox` ani niebiesko-szarego `spinner`.
  - Dodano wizualny render `tabview` (wszystkie 4 krawędzie `TOP`/`BOTTOM`/`LEFT`/`RIGHT`), `tileview` i `qrcode` także na głównym płótnie edycji, poprawiono marginesy tarczy `meter` i naprawiono błąd przeciągania widgetów z `TOP_MID`/`BOTTOM_MID`.

## 1.10.1
- **Naprawa niezgodności testu round-trip YAML (`obj`, `buttonmatrix`, `meter`, zagnieżdżone style i wymiary):**
  - Symetryczna normalizacja kolorów szesnastkowych (`0xRRGGBB`) w obu kierunkach (`parseWidget` i `widgetToYaml`) dla `buttonmatrix.items`, `buttonmatrix.rows`, `meter.scales`, `indicator`, `knob`, `checked` i `pressed` — eliminuje rozjazd między cytowanym `"0x..."` a liczbą/małymi literami po eksporcie.
  - Zachowywanie wszystkich tekstowych wymiarów (`"content"`, `"44px"`, `"100%"`, `"SIZE_CONTENT"`) oraz standardowych właściwości ESPHome LVGL (`scrollable`, `scrollbar_mode`, `clickable`, `clip_corner`, `floating`, `ignore_layout`, `min_width`/`max_width`/`min_height`/`max_height`, `pad_ver`/`pad_hor`, `selected_button`).
  - Bezpieczne obliczanie domyślnej wysokości kontenera `obj` (bez `NaN`, gdy dziecko ma wysokość w `%` lub `SIZE_CONTENT`), usunięcie duplikatu eksportu `outline_width` w `buttonmatrix` oraz poprawka `widgetSignature` dla zagnieżdżonych zakładek `tabs`/`tiles`.
  - Raport walidacji round-trip wskazuje teraz dokładne nazwy i wartości zmienionych pól.

## 1.10.0
Zgodność emulatora i edytora wizualnego z oficjalnymi przykładami z dokumentacji `esphome.io/components/lvgl/`:

- **Prawdziwy dwuprzebiegowy układ `GRID` z torami `CONTENT`:** tory `grid_rows: [CONTENT, FR(1)]` i `grid_columns: [CONTENT, ...]` mierzą teraz rzeczywistą wysokość/szerokość swoich dzieci (z uwzględnieniem zawijanego tekstu) przed podziałem reszty miejsca na `FR(n)` zamiast traktować `CONTENT` jak `FR(1)`.
- **Wieloliniowe zawijanie `FLEX ROW_WRAP` / `COLUMN_WRAP`:** dzieci przekraczające szerokość/wysokość kontenera zawijają się teraz poprawnie do kolejnych wierszy/kolumn z obsługą `alignContent` (`flex_align_track`), `alignItems` i `pad_row`/`pad_column`, a skróty `layout: vertical` / `horizontal` dziedziczą `pad_all` jako domyślny odstęp.
- **Poprawna geometria półokrągłego `arc`:** łuki niekwadratowe (np. oficjalny przykład `width: 200, height: 100, start_angle: 180, end_angle: 360`) wypełniają teraz pełną szerokość ramki zarówno w Emulatorze, w edytorze wizualnym, jak i podczas przeciągania dotykiem.
- **Lokalne grafiki i czcionki z folderu `/homeassistant/esphome`:**
  - Nowy bezpieczny endpoint `GET /api/esphome/asset/<ścieżka>` (tylko odczyt, whitelista rozszerzeń obrazków i fontów `.png/.jpg/.svg/.webp/.ttf/.otf/.woff2`).
  - Renderowanie prawdziwych obrazków w widgecie `image` (ze wsparciem `image:` top-level, `scale`/`zoom`, `angle` oraz `image_recolor`/`image_recolor_opa`) oraz tła obrazkowego `bg_image_src`.
  - Ładowanie lokalnych plików czcionek `.ttf`/`.otf`/`.woff2` z sekcji `font:` przez `@font-face` (z zachowaniem fallbacków CDN dla fontów z sieci i ikon).
- **Wierniejsza obsługa składni ESPHome LVGL:**
  - `spinner.spin_time` obsługuje zapisy czasowe jak `"2s"` / `"500ms"` zamiast interpretować je jako 2 ms.
  - `spinbox` obsługuje `digits` (obok `digit_count`) i wizualnie zaznacza aktywną cyfrę `selected_digit`.
  - Obsługa stanów `state: { checked: true }`, bloków stylów `checked: { ... }` i `pressed: { ... }`, `indicator.checked.bg_color` na `switch`/`checkbox`, selektywnych krawędzi `border_side` (`TOP`/`BOTTOM`/`LEFT`/`RIGHT`) oraz czytelnego kontrastu domyślnej wskazówki `meter` na ciemnym ekranie.
- **Wbudowane „Przykłady ESPHome…” w Emulatorze:** menu szybkiego ładowania 4 oficjalnych wzorców (Termostat z półokrągłym `arc` i `spinbox`, Miernik `meter` 240×240, Dashboard `GRID [CONTENT, FR(1)]` + `FLEX ROW_WRAP`, Panel `tabview` + `buttonmatrix` + `spinner` + `qrcode`).

## 1.9.0
- **Nowy, interaktywny Emulator ekranu ESPHome LVGL (Canvas 2D, 1:1)** — zastępuje dotychczasowy ograniczony podgląd jako domyślny silnik pod przyciskiem **„Emulator ekranu”** (z możliwością przełączenia 1 kliknięciem na oryginalny silnik **WASM LVGL v9** do porównania):
  - **Dwuprzebiegowy silnik układów LVGL:** dokładne obliczanie `SIZE_CONTENT`, wymiarów procentowych `%`, wyrównań `align` (w tym `OUT_*`), `FLEX` (`ROW`/`COLUMN`/`WRAP`/`REVERSE`, `flex_grow`, wyrównania) oraz `GRID` (`FR()`, `CONTENT`, `grid_cell_*`), z warstwą `top_layer` zawsze na wierzchu.
  - **Wszystkie 22 widgety ESPHome LVGL:** `obj`, `label` (pełne UTF-8 / polskie znaki, ikony Material / MDI, wieloliniowe `\n`, zawijanie, `recolor` `#RRGGBB tekst#`), `button` (wszystkie zagnieżdżone dzieci i reakcja na wciśnięcie), `arc` (kąty `start_angle`/`end_angle`/`rotation`, tryby `NORMAL`/`REVERSE`/`SYMMETRICAL`, własne `arc_color`/`arc_width`/`indicator`/`knob`/`adjustable`), `meter` (wiele skal, podziałki z `radial_offset`, etykiety z `label_gap`, sekcje `arc`, płynny gradient `tick_style`, wiele wskazówek `line`), `bar`/`slider` (poziome i automatycznie pionowe z `indicator`/`knob`), `switch`, `checkbox`, `led`, `line`, `buttonmatrix` (prawdziwe wiersze i wagi przycisków zamiast atrap `Btn1..5`), `dropdown`, `roller`, `textarea` (`password_mode`, `one_line`), `spinbox`, animowany `spinner`, `msgbox`, `image`, a także nowe **`tabview`**, **`tileview`** i **`qrcode`**.
  - **Pełny model pudełkowy i motyw:** gradienty `bg_grad_color`/`bg_grad_dir`, `bg_opa`, `border_*`, `radius: CIRCLE`, cienie `shadow_*`, obrysy `outline_*`, `disp_bg_color`, globalny `lvgl: theme:`, automatyczne dopasowanie domyślnego kontrastu (jasny/ciemny ekran) oraz rozwiązywanie **`substitutions:` (`${var}`)** i bezpośredniego **`lvgl: widgets:`** bez sekcji `pages:`.
  - **Interaktywna symulacja dotyku i narzędzia sprzętowe:** klikanie przycisków (w tym przełączanie stron `lvgl.page.show`/`next`/`previous`), przełączanie `switch`/`checkbox`, przeciąganie `slider`/`arc`, przełączanie zakładek `tabview`/`tileview`, opcjonalna **Ramka** urządzenia, maska **Okrągły** (dla GC9A01 240×240 / 480×480), **Inspektor** pikseli i ramek widgetów po najechaniu oraz eksport zrzutu ekranu **PNG 1:1**.
  - Dodano nowe presety wyświetlaczy (`Round 240×240`, `Square 480×480`, `Sunton 800×480`, `Portrait 240×320`).

## 1.8.1
- **Nowa kolorowa ikona i logo dodatku (`icon.png` 256×256, `logo.png` 512×512)** — spójny, żywy styl ze wszystkimi dodatkami z repozytorium Kiosk.

## 1.8.0
Gruntowna poprawa wierności podglądu/emulacji względem rzeczywistego urządzenia ESPHome — zarówno na płótnie edycji (CSS), jak i w „Prawdziwym LVGL” (WASM):

- **Naprawa: `bg_opa: TRANSP` / `0%` / `0` na kontenerach `obj` ukrywało wszystkie dzieci!** Wcześniej `bg_opa` było stosowane jako CSS `opacity` na całym kontenerze zamiast na kanale alfa tła (`rgba`), przez co przezroczyste kontenery znikały razem ze swoją zawartością, a numeryczne `bg_opa: 0` i `bg_color: 0x000000` były gubione w parserze YAML.
- **Koniec ze sztywnym przeliczaniem procentów na `320×240` + autodetekcja rozdzielczości ekranu:**
  - Parser YAML (`yamlConverter.ts`) zachowuje teraz wymiary procentowe (`"100%"`, `"50%"`) bez zamieniania ich na `320`/`240`, dzięki czemu podgląd CSS i WASM przeliczają je względem rzeczywistego kontenera i rozdzielczości ekranu (naprawia też procentowe wymiary widgetu `meter` w WASM).
  - Otwarcie/import pełnego pliku ESPHome automatycznie odczytuje rozdzielczość z sekcji `display:` (`dimensions`, `width`/`height`, `rotation: 90/270`, `swap_xy`, popularne modele ekranów).
- **Pełniejsza obsługa prawdziwego schematu ESPHome LVGL:**
  - Obsługa globalnego `lvgl: theme:` (domyślne style per typ widgetu), nazwanych kolorów (`white`, `black`, `red`, `#fff` i top-level sekcji `color:`), właściwości stron (`page.bg_color`, `bg_opa`, `pad_*`, `layout`), `radius: CIRCLE` (32767), cieni (`shadow_*`), obrysów (`outline_*`) oraz `text_opa` / `border_opa` / `opa`.
  - Obsługa układu **`GRID`** (`layout: { type: GRID, grid_columns, grid_rows }` z `FR(n)`/`CONTENT`, `grid_cell_*`, `flex_grow`) na stronach, kontenerach `obj` i przyciskach — zarówno w CSS, jak i przeliczanego na piksele dla silnika WASM.
  - Wierniejsze widgety: `label` (tło, obramowanie, wieloliniowy tekst `\n`), `button` (renderowanie wszystkich dzieci, w tym ikon + etykiet i ich własnych czcionek/kolorów), `arc` (własne `arc_color`/`arc_width`/`indicator`/`knob`/`adjustable` i brak narzuconej fałszywej liczby na środku), `bar`/`slider`/`switch` (kolory `indicator`/`knob`), `meter` (brak narzuconego białego kółka przy przezroczystym/ciemnym tle, renderowanie `tick_style`), `buttonmatrix` (style z `items`).
- **Ulepszony „Prawdziwy LVGL” (WASM):** uwzględnia teraz `top_layer`, pomija ukryte widgety (`hidden: true`), respektuje `page.bg_color`, `theme:`, wbudowane czcionki (`montserrat_24` itd.), wymiary procentowe oraz układy `FLEX`/`GRID`, a jeśli na stronie są typy nieobsługiwane przez WASM, informuje o nich w czytelnym pasku.

## 1.7.1
Gruntowna poprawa układu interfejsu edytora oraz renderowania podglądu widgetów na płótnie (Canvas), żeby grafika przestała się rozjeżdżać w oknie Home Assistant (Ingress) i na mniejszych ekranach.

- **Naprawa układu całego okna i paska narzędzi:**
  - `Toolbar` nie rozpycha już okna na ponad 2000 px szerokości — przyciski mają jednolity kompaktowy styl (`.tb-btn`), poprawnie się zawijają (`flexWrap: wrap`), a `html, body, #root` blokują przypadkowe przewijanie całej strony.
  - `DebugConsole` nie jest już przyklejona na stałe (`position: fixed; height: 250px`) nad dolną częścią płótna i paneli — stała się zwykłym elementem flex, domyślnie zwiniętym do 30 px paska na dole.
  - Wszystkie panele boczne (`PageTree`, `WidgetPalette`, `PropertiesPanel`, `WidgetIdList`, `StylesPanel`) mają teraz `flexShrink: 0` i zoptymalizowane szerokości; panel `IDs` (dublujący `PageTree`) jest domyślnie schowany i przełączany przyciskiem w pasku narzędzi, podobnie jak paleta `Widgets`. W trybie `Split` podgląd i edytor YAML dzielą ekran równo (`flex: 1; minWidth: 0`).
  - Pasek rozdzielczości w `Canvas` i `RealLvglPreview` został przeniesiony nad obszar płótna (nie nachodzi już na podgląd), a centrowanie z `margin: auto` zamiast `justifyContent: center` nie ucina górnej i lewej krawędzi przy dużych ekranach i powiększeniu (zoom > 100%).
- **Naprawa renderowania i pozycjonowania widgetów na płótnie (`CanvasWidget.tsx`):**
  - Wewnętrzne kontenery widgetów wypełniają teraz 100% swojej ramki (`width: 100%; height: 100%`), a niezwymiarowane widgety (`switch`, `slider`, `bar`, `arc`, `meter`, `dropdown`, `roller` itd.) dostają swoje rzeczywiste domyślne rozmiary LVGL zamiast zapadać się do 20×20 px.
  - Poprawiono przeliczanie wymiarów procentowych (`"100%"`, `"50%"`) względem kontenera rodzica oraz pomiar rzeczywistego rozmiaru DOM (`useLayoutEffect`) dla wyrównań (`align: CENTER`, `RIGHT`, `BOTTOM`), w tym przy przeciąganiu i zmianie rozmiaru.
  - Dodano obsługę układu `FLEX` dla kontenerów `obj` (`layout: FLEX` / `flex_flow`), dzięki czemu dzieci układają się w wierszu/kolumnie zamiast nakładać się w punkcie `(0, 0)`.
  - Naprawiono rysowanie widgetów: `arc` (nowy render SVG z kątami `start_angle`/`end_angle`/`rotation` i zakresem `min_value`–`max_value`), `meter` (poprawna orientacja `0°` = godzina 3, obsługa `radial_offset`/`length` i pełnych łuków 360°), `slider`/`bar` (skala `min_value`–`max_value` i brak wystawania paska), `switch` (okrągła gałka `aspectRatio: 1/1`), `button` (respektowanie kolorów ze stylów), `dropdown`/`roller` (obsługa opcji rozdzielonych znakami nowej linii zamiast błędu).

## 1.7.0
Kolejny przegląd wszystkich widgetów (po 1.6.3/1.6.4), tym razem wywołany prawdziwymi
przykładami z configów ESPHome (manometr pogodowy z dwoma kolorowymi `arc`, zegar
analogowy z trzema nakładającymi się `scales`, miernik z gradientowym `tick_style`)
zamiast samodzielnie wymyślonych testów.

- **Naprawa: `image.src` i `spinner.arc_length`/`spin_time` nigdy nie były wczytywane
  z YAML** — ten sam wzorzec błędu co wcześniej naprawiony `textarea` (zabrakło całego
  `case` w `parseWidget()` w `yamlConverter.ts`). W CSS-owym podglądzie `image` zawsze
  pokazywał placeholder zamiast ścieżki, a w Panelu właściwości pola „Source”/„Arc
  Length”/„Spin Time” zawsze były puste mimo wczytanego pliku z prawdziwymi wartościami.
- **Naprawa: widget `line` był niewidoczny w „Prawdziwym LVGL”.** Dwa niezależne braki
  tego samego typu widgetu: `lvglPreviewSerializer.ts` w ogóle nie miał `case 'line':`
  (punkty/kolor/grubość linii nigdy nie trafiały do sceny JSON), a `interpreter.c`
  tworzył pusty `lv_line_create()` bez żadnych wywołanych punktów (`lv_line_set_points()`
  nigdy nie był wołany) — więc nawet gdyby dane dotarły, linia i tak nic by nie narysowała.
  Oba naprawione; widget `line` obsługuje teraz `points`/`line_color`/`line_width`/
  `line_rounded` w realnym podglądzie LVGL tak samo jak w CSS-owym.
- **Rozszerzenie `meter` o wiele skal na jednym widgecie (`scales[]` z więcej niż jednym
  wpisem).** Realne configi (zegar analogowy: osobna skala z podziałkami co minutę,
  osobna z etykietami godzin, osobna „ukryta” 0–720 tylko do policzenia kąta wskazówki
  godzinowej z rozdzielczością minutową) nakładają kilka `lv_scale` na ten sam obszar —
  v1/1.6.x budował wyłącznie pierwszą skalę z tablicy, reszta (w tym WSZYSTKIE
  wskazówki poza pierwszą) była po cichu ignorowana. „Pomocnicze” skale bez własnych
  podziałek dostają teraz jawnie wyłączone etykiety/podziałki — inaczej `lv_scale`
  domyślnie rysuje 11 podziałek Z LICZBAMI nawet gdy nikt tego nie skonfigurował, co
  objawiało się jako przypadkowe cyfry nałożone na właściwą tarczę.
- **Rozszerzenie `meter` o wskaźniki typu `arc` (kolorowe sekcje tła tarczy, np.
  czerwona/zielona połówka manometru) i `tick_style` (gradient kolorów wzdłuż
  podziałek — uproszczony tutaj do JEDNEGO koloru pośredniego między `color_start` i
  `color_end`, bo `lv_scale` nie ma gotowego gradientu wzdłuż łuku, a jeden kolorowy
  pasek w tym samym miejscu daje zbliżony efekt bez pisania własnego rysowania pikseli).
  Wcześniej oba typy wskaźników (co najmniej drugi, powszechny w prawdziwych configach
  manometrów/mierników pogody) były całkowicie pomijane.
- **Rozszerzenie wskazówki (`line` w `indicators`) o `radial_offset`/`length`** —
  realny sposób pozycjonowania krótkich wskazówek NIE dotykających środka tarczy
  (typowe dla manometrów), obok istniejącego `r_mod` (cała wskazówka od środka, metoda
  wbudowana w LVGL). Oba pola przyjmują teraz też wartości procentowe promienia
  (np. `length: 96%`, spotykane w configu zegara analogowego) — konwersję na piksele
  liczy dopiero `interpreter.c`, bo dopiero tam znany jest faktyczny rozmiar
  wyrenderowanego widgetu. Domyślny kolor wskazówki zmieniony z czerwonego na czarny
  (zgodnie z tym, co pokazują rzeczywiste przykłady gauge'y pogodowych/zegarów).
  Można teraz podać więcej niż jedną wskazówkę na jedną skalę (`needles[]`).
  - Wszystkie powyższe poprawki meter/line znalezione i zweryfikowane tą samą metodą
    co w 1.6.4: testowe pliki YAML odtwarzające prawdziwe przykłady (manometr z dwoma
    `arc`, zegar z trzema `scales`, miernik z `tick_style`), `scripts/extract-scenes.ts`
    do zrzutu sceny JSON, izolowany render WASM w przeglądarce (Playwright) do PNG i
    porównanie z oczekiwanym wyglądem.
  - Znana uproszczona granica v2: procentowe wymiary samego widgetu `meter`
    (`width: 100%`/`height: 100%`, używane np. gdy miernik wypełnia kontener) nie są
    jeszcze obsługiwane przez ten podgląd — widget dostaje wtedy domyślny rozmiar
    100×100px zamiast realnego rozmiaru kontenera. Tak samo `ticks.radial_offset`
    (przesunięcie samych podziałek od brzegu) nie ma jeszcze odpowiednika w kodzie.

## 1.6.4
- **Naprawa: pole `color` widgetu `led` było ignorowane w „Prawdziwym LVGL" — dioda
  zawsze wychodziła czerwona, niezależnie od skonfigurowanego koloru.** Znalezione przy
  przeglądowym teście wszystkich widgetów: `led` trzyma kolor we własnym polu `color`
  (nie w `bg_color`/`styles` jak reszta widgetów — tak samo czyta je zwykły CSS-owy
  podgląd w `CanvasWidget.tsx`), a `lvglPreviewSerializer.ts` tego pola w ogóle nie
  przepisywało do sceny dla WASM, więc `interpreter.c` zawsze dostawał pusty `bg_color`
  i używał swojej wartości domyślnej (czerwony).
- **Naprawa: pole `text` (i `placeholder`/`one_line`/`password_mode`/`max_length`)
  widgetu `textarea` nigdy nie było wczytywane z YAML — pole tekstowe zawsze wychodziło
  puste, w OBU podglądach (CSS i „Prawdziwy LVGL" czytają ten sam zparsowany model
  widgetu).** W `yamlConverter.ts` brakowało całego `case 'textarea':` w switchu, który
  wczytuje właściwości widgetu z pliku YAML do wewnętrznego modelu edytora — dla
  pozostałych widgetów (label, switch, bar/slider/arc, dropdown/roller, led, spinbox,
  msgbox, buttonmatrix, meter) taki `case` istniał, dla textarea go zabrakło.
  - Oba błędy znalezione i zweryfikowane tym samym sposobem: jedna testowa strona z
    wszystkimi obsługiwanymi widgetami naraz (`scripts/extract-scenes.ts` + izolowany
    render WASM + zrzut do PNG), porównanie oczekiwanych wartości z tym, co faktycznie
    wyszło w scenie JSON i na obrazku.

## 1.6.3
- **„Prawdziwy LVGL" obsługuje teraz widget `meter`** (zegary, manometry, obrotomierze —
  wszystko z tarczą i wskazówką). Zgłoszenie: podgląd dalej „nic nie pokazywał" mimo
  naprawy zawieszenia w 1.6.2 — przyczyna była inna: `meter` w ogóle nie był na liście
  obsługiwanych widgetów (`SUPPORTED_TYPES`), więc serializer po cichu go pomijał —
  strona składająca się głównie/wyłącznie z `meter` (jak w załączonym pliku urządzenia:
  `meter_page`, zegar na `clock_page`) wychodziła więc pusta, mimo że zwykły CSS-owy
  podgląd pokazywał ją poprawnie.
  - LVGL v9 usunęło stary widget `lv_meter` na rzecz `lv_scale` (ESPHome tłumaczy
    `meter:` na `lv_scale` pod spodem) — `wasm/interpreter.c` robi teraz to samo:
    `lv_scale_create` w trybie `LV_SCALE_MODE_ROUND_INNER`, zakres/kąt/obrót z pierwszej
    skali (`range_from`/`range_to`/`angle_range`/`rotation`), zwykłe i duże podziałki
    (`ticks`/`ticks.major`, ze stylami przez `LV_PART_ITEMS`/`LV_PART_INDICATOR`) i jedna
    wskazówka-linia (`lv_scale_set_line_needle_value`) z pierwszego wpisu `indicators`
    zawierającego `line`.
  - **Ograniczenie v1**: obsługiwana jest tylko PIERWSZA skala z `scales:` i co najwyżej
    JEDNA wskazówka — kolejne skale (np. osobny pierścień minut/godzin na zegarze),
    kolorowe sekcje (`tick_style`) i wskazówki typu `img`/`arc` są na razie pomijane po
    cichu, tak jak reszta nieobsługiwanych właściwości w tym pliku. Wystarcza to do
    podglądu typowej pojedynczej tarczy (manometr, zegar z jedną wskazówką), ale nie do
    pełnego odwzorowania złożonego zegara z wieloma pierścieniami na raz.
  - Zweryfikowane: `scripts/extract-scenes.ts` na załączonym pliku urządzenia (meter_page,
    clock_page) + izolowany test WASM (bez Reacta) renderujący obie sceny i porównujący
    liczbę nie-białych pikseli (dowód, że coś faktycznie się rysuje, nie pusty ekran) +
    zrzut do PNG potwierdzający wizualnie poprawną tarczę ze wskazówką i podziałkami +
    dwukrotny powtórzony render tej samej sceny (regresja do zawieszenia z 1.6.2) — bez
    błędów, każdy render < 10ms.

## 1.6.2
- **Naprawa: cała przeglądarka wisła po przełączeniu strony w „Prawdziwym LVGL"
  (nie tylko po pierwszym otwarciu, ale od DRUGIEGO renderu).** Sterownik
  wyświetlacza w `wasm/interpreter.c` miał `flush_cb` ustawione na `NULL` — LVGL
  normalnie czeka, aż sterownik potwierdzi (`lv_display_flush_ready`) skopiowanie
  klatki na ekran, zanim zacznie następne odświeżenie (na prawdziwym sprzęcie to
  przychodzi z przerwania DMA). Bez tego potwierdzenia **pierwszy** render działał
  (nic wcześniej nie czekało), ale **każdy kolejny** — czyli każda zmiana strony,
  każda edycja widgetu — wisiał w nieskończoność w `lv_refr_now()`, blokując cały
  wątek główny przeglądarki (stąd realne zawieszenie karty/okna, nie tylko
  komponentu). Naprawione przez `flush_cb`, który woła `lv_display_flush_ready()`
  natychmiast (bo tu nie ma żadnego faktycznego transferu do poczekania na niego —
  bufor czytany jest wprost z pamięci WASM).
  - Zweryfikowane end-to-end na realnym pliku urządzenia z wieloma stronami i
    widgetami (meter, buttonmatrix, spinbox, style_definitions) — dwa pełne
    przejścia po wszystkich stronach, każdy render < 1s, zero błędów; osobny test
    obciążeniowy: 200 renderów pod rząd w ~70ms bez spowolnienia czy wycieku.
- Nowy skrypt diagnostyczny `scripts/extract-scenes.ts` — zrzuca JSON „scen”
  (bez przeglądarki) dla każdej strony danego pliku YAML, do szybkiej diagnozy
  podobnych problemów w przyszłości bez klikania w całej aplikacji.

## 1.6.1
- **Naprawa: edytor wisnie/zawiesza się (biały ekran) po wczytaniu YAML, w którym
  widget ma `styles: [nazwa_stylu]` zapisane jako lista** (ESPHome dopuszcza zarówno
  `styles: nazwa`, `styles: "a b"`, jak i `styles: [a, b]` — importer zachowywał
  oryginalny kształt, ale kod renderujący podglądy (zwykły i „Prawdziwy LVGL") zakładał
  zawsze zwykły string i wołał na nim `.split(' ')`, co dla listy wyrzucało wyjątek i
  wysypywało cały interfejs (stąd wrażenie zawieszenia — aplikacja nie zamrażała się,
  tylko ubijał się komponent bez żadnego komunikatu). Naprawione przez użycie jednej,
  już istniejącej w kodzie funkcji normalizującej wszystkie trzy zapisy do tablicy,
  konsekwentnie w obu miejscach renderowania.
- Przy tej samej okazji: typ `styles` w widgetach poprawiony na `string | string[]`,
  zgodnie z tym, co faktycznie może tam wylądować po imporcie YAML.

## 1.6.0
- **Prawdziwy podgląd LVGL (krok 2 z 2 — kontynuacja 1.5.0).** Nowy przycisk w pasku
  narzędzi, **„Prawdziwy LVGL”**, pokazuje aktualną stronę wyrenderowaną przez
  **prawdziwą, skompilowaną do WebAssembly bibliotekę LVGL** (v9.1), a nie przez
  przybliżenie CSS z widoku edycji. Działa całkowicie w przeglądarce — bez instalacji
  czegokolwiek, bez przebudowy ESPHome, bez wysyłania niczego na serwer.
  - To widok tylko-do-podglądu w tej wersji: nie da się w nim jeszcze przeciągać/edytować
    widgetów — edycja zostaje w zwykłym widoku.
  - Zakres v1: obsługiwane typy — `obj, label, button, bar, slider, switch, checkbox,
    arc, led, dropdown, roller, textarea`. Jeszcze nieobsługiwane: `meter, spinner,
    image, msgbox`, pełny `buttonmatrix`, pełny `spinbox`. Widgety/właściwości spoza tej
    listy są pomijane po cichu (prawdziwy podgląd pokaże wtedy mniej niż CSS-owy) —
    pełny opis w `wasm/README.md`.
  - Dla deweloperów: `wasm/README.md` opisuje architekturę i instrukcję przebudowy
    silnika WASM.

## 1.5.0
- **Poprawiona trafność podglądu względem prawdziwego LVGL (pierwszy krok — pełna naprawa
  to osobny, większy projekt: prawdziwy render przez skompilowany LVGL/WebAssembly).**
  Dotychczas podgląd miał trzy duże rozjazdy z tym, jak naprawdę wygląda to na urządzeniu:
  - zwykły kontener (`obj`) bez jawnie ustawionego `bg_color` renderował się jako
    **całkowicie niewidzialny** (przezroczyste tło) — w prawdziwym LVGL (motyw domyślny)
    kontener ma nieprzezroczyste, jasne tło i jest widoczny,
  - tekst bez jawnie ustawionego `text_color` renderował się na **biało** — w motywie
    domyślnym LVGL tekst jest domyślnie ciemny; biały tekst na (dotychczas niewidzialnym,
    jasnym) tle był w praktyce nieczytelny,
  - prawie wszystkie widgety (kontenery, przyciski, paski, rozwijane listy, pola tekstowe)
    renderowały się z **ostrymi, kwadratowymi rogami** (promień 0), mimo że zaokrąglone rogi
    to jeden z charakterystycznych elementów domyślnego motywu LVGL.

  Te trzy wartości to najbardziej pewne, dobrze znane fakty o domyślnym motywie LVGL —
  dokładne liczby (promień w pikselach zależy m.in. od zadeklarowanego rozmiaru wyświetlacza
  w ESPHome) to nadal przybliżenie, nie 1:1 odwzorowanie. Pełne, dokładne „piksel w piksel”
  rozwiązanie wymaga uruchomienia prawdziwej, skompilowanej biblioteki LVGL (WebAssembly) —
  to osobny, większy projekt, zaplanowany jako kolejny krok.

## 1.4.0

- **Naprawa: pusty ekran po otwarciu dodatku.** Strona ładowała się przez Ingress Home Assistant pod
  adresem z losowym prefiksem (`/api/hassio_ingress/<token>/`), ale build Vite generował ścieżki do
  plików JS/CSS jako bezwzględne (`/assets/...`) — przeglądarka próbowała je wtedy wczytać z samego
  korzenia domeny HA, z pominięciem prefiksu Ingress, co kończyło się 404 i nigdy nie uruchamiającym się
  interfejsem. Przestawione na ścieżki względne (`base: './'` w `vite.config.ts`).
- Ten sam problem dotyczył wywołań do własnego backendu dodatku (`fetch('/api/esphome/...')`) — po
  naprawieniu ekranu te zapytania trafiałyby nie do backendu dodatku, a do API samego Home Assistant.
  Zmienione na względne (`fetch('api/esphome/...')`), tak jak ścieżki do plików statycznych.
- Usunięty martwy odnośnik do nieistniejącej ikonki `/vite.svg` (pozostałość po szablonie Vite).

## 1.3.0

- **Przycisk "Validate"** w pasku narzędzi: sprawdza na żywo, czy aktualny pulpit da się wyeksportować
  i wczytać ponownie bez strat — regeneruje YAML tak jak Export/Save, odczytuje go z powrotem i porównuje
  z tym, co jest aktualnie na ekranie, zgłaszając dokładnie który widżet/strona się rozjechała. Odświeża się
  automatycznie chwilę po każdej zmianie (zielony/żółty wskaźnik), więc nie trzeba czekać do zapisu, żeby
  zobaczyć, że coś się zepsuło.
- To samo sprawdzenie jest teraz twardą blokadą przy zapisie do pliku ESPHome (**Save**) — zapis jest
  odrzucany, jeśli bieżący stan edytora nie wczytałby się z powrotem identycznie, zamiast zapisywać
  uszkodzony plik.
- **Historia wersji** (przycisk **Versions** w pasku narzędzi): checkpointy całego pulpitu, zapisywane
  automatycznie przy otwarciu i zapisie pliku ESPHome oraz imporcie YAML/projektu, plus przycisk do
  zapisania checkpointu w każdej chwili. Przechowywane do 10 ostatnich, przetrwają odświeżenie strony
  (localStorage) — niezależnie od historii Undo/Redo (Ctrl+Z), która znika po przeładowaniu.
- Testy (`npm run fixtures:check`) rozszerzone o sprawdzenie nowego `selfTestRoundTrip`/`compareConfigsForDrift`
  na wszystkich przykładach, plus test wykrywający realny dryf (żeby sprawdzenie nie było atrapą, która
  zawsze przechodzi).

## 1.2.0

- **Ochrona przed niszczeniem plików przy zapisie:**
  - Przed każdym zapisem dodatek sam odczytuje plik z dysku i porównuje go z wersją, którą miał otwartą —
    jeśli coś zmieniło go w międzyczasie (np. własny edytor dodatku ESPHome albo edycja przez SSH), zapis
    jest przerywany z czytelnym komunikatem, zamiast nadpisać tę zmianę.
  - Zrekonstruowany YAML jest sprawdzany (poprawność składni, brak drastycznego skrócenia, obecność
    wszystkich sekcji najwyższego poziomu z oryginału) **przed** wysłaniem do zapisu — błędny wynik nigdy
    nie trafia na dysk.
  - Backend robi zapis atomowo (plik tymczasowy + zamiana, nie nadpisanie w miejscu) i przed każdym zapisem
    zachowuje kopię poprzedniej wersji pliku (`.lvgl_editor_backups/`, do 5 ostatnich wersji na plik).
  - Backend odrzuca też zapis pustej treści i nie pozwala stworzyć nowego pliku przez to API (tylko
    nadpisać istniejący, wcześniej wylistowany).
- **Znalezione i naprawione błędy utraty danych** przy imporcie/eksporcie pełnych plików ESPHome
  (wykryte testami na kilku pełnych przykładach, patrz `scripts/fixtures/` i `npm run fixtures:check`):
  - `styles:` podane jako lista (`styles: [a, b]`, poprawna składnia ESPHome) wywalało wyjątek i w efekcie
    gubiło całą zawartość strony — obsłużone teraz tak samo jak pojedynczy string czy lista rozdzielona
    spacjami.
  - Zdarzenia `on_click`, `on_value`, `on_press` i inne `on_*` były całkowicie gubione przy każdym
    imporcie/eksporcie (edytor ich po prostu nie wczytywał) — teraz przechodzą przez edytor niezmienione.
  - Tekst (`text:`) checkboksa był gubiony przy imporcie.
- Dodane testy: `npm run fixtures:check` (round-trip na kilku pełnych przykładach ESPHome+LVGL: proste
  jedno-stronicowe, wielostronicowe ze stylami/top_layer, z meter/keypad/i2c/sx1509/packages, oraz wariant
  CRLF) i `npm run backend:check` (API dodatku: listowanie, odczyt, zapis, atomowość, kopie zapasowe,
  odmowa zapisu poza folderem ESPHome, odmowa tworzenia nowych plików, wykrywanie zmiany pliku z zewnątrz).

## 1.1.0

- **Pliki ESPHome:** nowy przycisk **ESPHome Files** w pasku narzędzi — przegląda, otwiera i zapisuje pliki
  `.yaml` bezpośrednio z folderu `esphome` konfiguracji Home Assistant (mapowanie `homeassistant_config:rw`,
  ścieżka konfigurowalna opcją dodatku `esphome_path`). Otwarcie pliku ładuje go do edytora z natychmiastowym
  podglądem na płótnie; zapisuje się wyłącznie zmieniony blok `lvgl:`, reszta pliku (inne integracje,
  komentarze) zostaje nietknięta.
- Dodatek ma teraz mały, bezzależnościowy backend (Node, `server/index.js`) obsługujący tę funkcję; obraz
  Dockera nie używa już nginx, tylko samego Node do serwowania plików i API.

## 1.0.0

- Pierwsza wersja jako dodatek Home Assistant: panel otwierany z menu bocznego przez Ingress, build
  produkcyjny (Vite → statyczne pliki) serwowany przez nginx, zamiast serwera deweloperskiego Vite.
