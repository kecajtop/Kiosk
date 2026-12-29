# Kioski

Jeden panel do wszystkich kiosków z pakietem **kiosk-setup**, w menu bocznym Home Assistant.

## Co potrafi

- Lista kiosków ze stanem: co wyświetlają, monitor, kamery, czas pracy, dysk tylko do odczytu.
- **Otwórz panel** — pełny panel wybranego kiosku wewnątrz Home Assistant, bez osobnego logowania. Kiosk musi mieć kiosk-setup **1.0.1 lub nowszy**.
- Na wszystkich kioskach naraz: komunikat głosowy, dymek, widok, włączenie/wyłączenie ekranów, odświeżenie, aktualizacja z pliku `.deb`.
- **Szukaj w sieci** — znajduje kioski w sieci lokalnej Home Assistant.
- **Aktualizacje kiosków:** przy każdym kiosku widać, czy ma najnowszą wersję („↑ dostępna X”, przycisk
  „Aktualizuj do X”), a „Aktualizuj wszystkie z GitHuba” aktualizuje wszystkie naraz. Każdy kiosk ma też w HA
  encję „Aktualizacja” (Ustawienia → Aktualizacje) i przełącznik „Automatyczne aktualizacje”.

## Zasilanie: przekaźnik i Wake-on-LAN

Przy kiosku kliknij **Ustaw zasilanie…**:

- **Przekaźnik** — encja HA, która daje kioskowi prąd (np. ESP32 / Sonoff `switch.…_relay`).
- **Wake-on-LAN** — adres MAC kiosku albo encja WOL (np. `switch.…_wol` z integracji Wake on LAN). Włączony kiosk
  z kiosk-setup 1.0.17+ podaje swój MAC sam. WOL wymaga kabla (Wi-Fi zwykle nie budzi) i włączenia w BIOS.

**Włącz**: przekaźnik, po ~8 s pakiety WOL, aż kiosk odpowie (do ~1 min). **Wyłącz**: kiosk zamyka system,
a gdy przestanie odpowiadać — przekaźnik odcina prąd. Tip: w BIOS ustaw „Power on after AC loss”, wtedy
sam przekaźnik włącza kiosk. Przekaźnik sterowany też przez termostat (np. Sonoff THR320D) — wyłącz termostat
(`climate` → off), inaczej może sam odciąć kiosk.

Jeśli masz **własną** automatyzację odcinającą prąd (np. po czasie bezczynności, niezależnie od tego
dodatku) — zabezpiecz ją przed odcięciem kiosku w trakcie instalacji aktualizacji; przykład:
[`examples/home-assistant/kiosk-power-off-guard.yaml`](examples/home-assistant/kiosk-power-off-guard.yaml).

## Zdjęcia „to było w tym dniu”

Dodatek może codziennie wysyłać do wybranych kiosków zdjęcia zrobione tego samego dnia i miesiąca
w którymkolwiek roku — jak elektroniczna ramka ze wspomnieniami — korzystając z biblioteki **Media**
Home Assistant (Ustawienia → System → Storage → Media, albo folder podpięty pod `/media` w HA).

1. Umieść zdjęcia (JPEG z datą EXIF — tak zapisują telefony i aparaty) w bibliotece Media, w dowolnych
   podfolderach.
2. Przy kiosku, pod **Więcej**, włącz **Kalendarium**.
3. Co dzień (sprawdzane co 10 minut) dodatek podmienia w galerii tego kiosku zestaw dzisiejszych zdjęć —
   widać je w trybie **Zdjęcia** (panel kiosku → Ustawienia → Zdjęcia, albo automatycznie, gdy nikogo
   nie ma). Zdjęcia wgrane ręcznie w panelu kiosku zostają nietknięte.
4. Sekcja **Wszystkie kioski naraz** pokazuje, ile zdjęć ma datę i ile pasuje na dziś, oraz przycisk
   **Odśwież indeks** (po dodaniu nowych zdjęć do biblioteki Media nie trzeba czekać na automatyczne
   przeskanowanie co 6 h).

Współrzędne GPS zapisane w zdjęciu zostają nietknięte — jeśli kiosk ma zainstalowaną odpowiednią wersję
kiosk-setup, pokaże przy takim zdjęciu małą mapkę w rogu.

Pierwszy raz po aktualizacji dodatku: jeśli biblioteka Media nie była wcześniej podpięta, włącz ją
w ustawieniach dodatku (Dodatki → Kioski → Konfiguracja → dostęp do danych → Media) i uruchom dodatek
ponownie.

## Aktualizacja samego dodatku

Nowe wersje dodatku Home Assistant pokazuje w Ustawienia → Aktualizacje (po odświeżeniu sklepu dodatków).
Na karcie dodatku (Ustawienia → Dodatki → Kioski) możesz włączyć **Automatyczne aktualizacje** — wtedy HA
instaluje nowe wersje sam. Dodatek pokazuje też pasek, gdy w repozytorium jest nowsza wersja.

## Dodanie kiosku

**Parowanie (bez SSH, kiosk-setup 1.0.15 lub nowszy):** w panelu kiosku otwórz **MQTT i Home Assistant** →
**Paruj z HA**. Przez 5 minut kiosk czeka na dodatek — dodatek szuka kiosków w tle co 2 minuty i doda go sam
(od razu: **Szukaj w sieci**). Jedno kliknięcie pozwala na jedno sparowanie.

**Ręcznie, tokenem:**

1. Na kiosku (SSH) wypisz token: `sudo kiosk-mode api-token`.
2. W panelu **Kioski** kliknij **Szukaj w sieci** → **Dodaj** przy kiosku (albo **Dodaj kiosk** i wpisz adres).
3. Wklej token. Dodatek sprawdzi go i zapamięta.

Tokeny są zapisane tylko w dodatku (`/data/kiosks.json`, w kopii zapasowej HA). Dostęp do panelu mają użytkownicy Home Assistant z uprawnieniami administratora (jak do innych dodatków).

## Sieć

Dodatek łączy się z kioskami na porcie **8088** (HTTP w sieci lokalnej). Wyszukiwanie sprawdza sieci, w których jest Home Assistant (maks. /22); inną sieć wpisz ręcznie, np. `192.168.3.0/24`.
