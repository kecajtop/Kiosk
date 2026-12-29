import React, { useMemo, useState } from 'react';
import {
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Monitor,
  Palette,
  FileCode,
  Copy,
  Download,
  Save,
  Sparkles,
  Wifi,
  Search,
  RotateCw,
  AlertCircle,
} from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { parseFullESPHomeFile } from '../utils/yamlConverter';
import { EXAMPLE_GROUPS, OFFICIAL_ESPHOME_EXAMPLES } from '../data/esphomeExamples';
import {
  BoardCategory,
  CustomChip,
  CustomDisplayDriver,
  CustomTouchDriver,
  DEFAULT_CUSTOM_HARDWARE,
  ESPHOME_BOARD_PRESETS,
  StarterTemplateId,
  WIZARD_THEMES,
  WizardProjectOptions,
  getEffectiveDimensions,
  generateEsphomeProjectYaml,
  sanitizeDeviceSlug,
} from '../data/esphomeBoards';

interface NewProjectWizardProps {
  onClose: () => void;
  onProjectCreated?: () => void;
}

const STEPS = [
  { id: 1, title: 'Urządzenie', icon: Wifi },
  { id: 2, title: 'Płytka i ekran', icon: Cpu },
  { id: 3, title: 'Szablon LVGL', icon: Palette },
  { id: 4, title: 'Podsumowanie', icon: FileCode },
] as const;

const BOARD_CATEGORIES: BoardCategory[] = [
  'Popularne (Sunton / CYD)',
  'Panele S3 / RGB',
  'Okrągłe i kompaktowe',
  'Własna płytka',
];

const QUICK_STARTERS: Array<{ id: StarterTemplateId; title: string; desc: string }> = [
  { id: 'smart_home', title: 'Panel Smart Home', desc: 'Responsywny GRID (zegar, temperatura, przyciski, suwak) dopasowany do ekranu' },
  { id: 'blank', title: 'Pusty ekran', desc: 'Czysta strona main_page z tłem wybranego motywu — gotowa pod własne widgety' },
  { id: 'clock', title: 'Zegar analogowy', desc: 'Oficjalny Cookbook ESPHome (meter + unscii_8 + skrypt aktualizacji czasu)' },
  { id: 'thermostat', title: 'Termostat / Klimat', desc: 'Półokrągły łuk temperatury, spinbox i przełącznik grzania' },
  { id: 'multipage', title: 'Wielostronicowy + top_layer', desc: '3 strony z górnym paskiem statusu i dolną nawigacją buttonmatrix' },
];

const CHIP_DEFAULTS: Record<CustomChip, string> = {
  ESP32: 'esp32dev',
  ESP32S3: 'esp32-s3-devkitc-1',
  ESP32C3: 'esp32-c3-devkitm-1',
  ESP32C6: 'esp32-c6-devkitc-1',
  ESP32P4: 'esp32-p4-evboard',
};

export const NewProjectWizard: React.FC<NewProjectWizardProps> = ({ onClose, onProjectCreated }) => {
  const {
    loadConfig,
    setDisplaySize,
    setRawEsphomeYaml,
    setLastImportIssues,
    setOpenEsphomePath,
    setOpenEsphomeOriginalContent,
    saveVersion,
  } = useEditorStore();

  const [step, setStep] = useState<number>(1);
  const [boardSearch, setBoardSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [savingToEsphome, setSavingToEsphome] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [opts, setOpts] = useState<WizardProjectOptions>({
    deviceSlug: 'panel-salon',
    friendlyName: 'Panel Salon',
    useSecrets: true,
    wifiSsid: '',
    wifiPassword: '',
    enableApi: true,
    enableOta: true,
    enableWebServer: false,
    enableCaptivePortal: true,
    enableHomeAssistantTime: true,
    boardId: 'esp32_2432s028',
    rotation: 0,
    customHw: { ...DEFAULT_CUSTOM_HARDWARE },
    themeId: 'dark',
    starterTemplate: 'smart_home',
  });

  const selectedBoard = useMemo(
    () => ESPHOME_BOARD_PRESETS.find((b) => b.id === opts.boardId) || ESPHOME_BOARD_PRESETS[0],
    [opts.boardId]
  );

  const effectiveDims = useMemo(
    () => getEffectiveDimensions(selectedBoard, opts.customHw, opts.rotation),
    [selectedBoard, opts.customHw, opts.rotation]
  );

  const generated = useMemo(() => generateEsphomeProjectYaml(opts), [opts]);

  const sanitizedSlug = sanitizeDeviceSlug(opts.deviceSlug);
  const isSlugValid = sanitizedSlug.length >= 2;

  const filteredBoards = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    if (!q) return ESPHOME_BOARD_PRESETS;
    return ESPHOME_BOARD_PRESETS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.shortDesc.toLowerCase().includes(q) ||
        b.chip.toLowerCase().includes(q) ||
        b.displayDriver.toLowerCase().includes(q) ||
        `${b.width}x${b.height}`.includes(q)
    );
  }, [boardSearch]);

  const updateOpts = <K extends keyof WizardProjectOptions>(key: K, value: WizardProjectOptions[K]) => {
    setErrorMsg(null);
    setOpts((prev) => ({ ...prev, [key]: value }));
  };

  const applyGeneratedToEditor = (savedPath: string | null) => {
    const parsed = parseFullESPHomeFile(generated.yaml);
    loadConfig(parsed.lvglConfig);
    setDisplaySize({ width: generated.width, height: generated.height });
    setRawEsphomeYaml(generated.yaml);
    setLastImportIssues(parsed.issues);
    setOpenEsphomePath(savedPath);
    setOpenEsphomeOriginalContent(savedPath ? generated.yaml : null);
    saveVersion(
      savedPath
        ? `Nowy projekt ESPHome: ${savedPath}`
        : `Nowy projekt: ${opts.friendlyName || sanitizedSlug} (${selectedBoard.name})`
    );
    if (onProjectCreated) onProjectCreated();
    onClose();
  };

  const handleOpenInEditor = () => {
    setErrorMsg(null);
    try {
      applyGeneratedToEditor(null);
    } catch (e) {
      setErrorMsg('Błąd parsowania wygenerowanego YAML: ' + (e instanceof Error ? e.message : String(e)));
    }
  };

  const handleCreateInEsphome = async () => {
    setErrorMsg(null);
    if (!isSlugValid) {
      setErrorMsg('Podaj poprawną nazwę urządzenia (min. 2 znaki: małe litery, cyfry, myślniki).');
      return;
    }
    setSavingToEsphome(true);
    try {
      const res = await fetch('api/esphome/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: generated.filename,
          content: generated.yaml,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Błąd serwera (${res.status})`);
      }
      applyGeneratedToEditor(data.path || generated.filename);
    } catch (e) {
      setErrorMsg(
        'Nie udało się utworzyć pliku w folderze ESPHome: ' +
          (e instanceof Error ? e.message : String(e)) +
          '. Możesz kliknąć „Utwórz w edytorze” lub pobrać plik .yaml.'
      );
    } finally {
      setSavingToEsphome(false);
    }
  };

  const handleCopyYaml = async () => {
    try {
      await navigator.clipboard.writeText(generated.yaml);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Przeglądarka zablokowała kopiowanie do schowka.');
    }
  };

  const handleDownloadYaml = () => {
    const blob = new Blob([generated.yaml], { type: 'text/yaml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = generated.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={headerIconWrap}>
              <Sparkles size={18} color="#61dafb" />
            </div>
            <div>
              <h2 style={{ margin: 0, color: '#fff', fontSize: '16px', fontWeight: 600 }}>
                Kreator nowego projektu ESPHome LVGL
              </h2>
              <div style={{ color: '#9ca3af', fontSize: '12px' }}>
                Wybierz płytkę, wyświetlacz, połączenie i szablon startowy — gotowy plik YAML dla Home Assistant
              </div>
            </div>
          </div>
          <button onClick={onClose} style={iconBtnStyle} title="Zamknij">
            <X size={18} />
          </button>
        </div>

        {/* Stepper */}
        <div style={stepperStyle}>
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                onClick={() => {
                  if (s.id === 1 || isSlugValid) setStep(s.id);
                }}
                style={{
                  ...stepPillStyle,
                  backgroundColor: active ? '#007acc' : done ? '#1e3a2f' : '#252526',
                  borderColor: active ? '#38bdf8' : done ? '#2e7d32' : '#3c3c3c',
                  color: active ? '#fff' : done ? '#86efac' : '#b0b0b0',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  {done ? <Check size={13} /> : <Icon size={13} />}
                  <span>
                    {s.id}. {s.title}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div style={bodyStyle}>
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={grid2Style}>
                <label style={fieldLabelStyle}>
                  <span>Nazwa przyjazna (Friendly Name)</span>
                  <input
                    type="text"
                    value={opts.friendlyName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOpts((prev) => {
                        const prevAuto = sanitizeDeviceSlug(prev.friendlyName);
                        const shouldSyncSlug = prev.deviceSlug === prevAuto || prev.deviceSlug === '';
                        return {
                          ...prev,
                          friendlyName: val,
                          deviceSlug: shouldSyncSlug ? sanitizeDeviceSlug(val) : prev.deviceSlug,
                        };
                      });
                    }}
                    placeholder="np. Panel Salon"
                    style={inputStyle}
                  />
                </label>

                <label style={fieldLabelStyle}>
                  <span>Nazwa urządzenia / pliku (slug ESPHome)</span>
                  <input
                    type="text"
                    value={opts.deviceSlug}
                    onChange={(e) => updateOpts('deviceSlug', e.target.value)}
                    placeholder="np. panel-salon"
                    style={{
                      ...inputStyle,
                      fontFamily: 'monospace',
                      borderColor: isSlugValid ? '#444' : '#ef4444',
                    }}
                  />
                  <span style={{ fontSize: '11px', color: isSlugValid ? '#9ca3af' : '#f87171' }}>
                    {isSlugValid
                      ? `Plik docelowy: ${generated.filename}`
                      : 'Minimum 2 znaki (a-z, 0-9, myślniki).'}
                  </span>
                </label>
              </div>

              <div style={sectionCardStyle}>
                <div style={sectionTitleStyle}>Sieć Wi-Fi</div>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: opts.useSecrets ? 0 : '10px' }}>
                  <label style={radioLabelStyle}>
                    <input
                      type="radio"
                      checked={opts.useSecrets}
                      onChange={() => updateOpts('useSecrets', true)}
                    />
                    Użyj <code>!secret wifi_ssid</code> / <code>!secret wifi_password</code> (zalecane)
                  </label>
                  <label style={radioLabelStyle}>
                    <input
                      type="radio"
                      checked={!opts.useSecrets}
                      onChange={() => updateOpts('useSecrets', false)}
                    />
                    Wpisz dane sieci ręcznie
                  </label>
                </div>

                {!opts.useSecrets && (
                  <div style={grid2Style}>
                    <label style={fieldLabelStyle}>
                      <span>SSID sieci Wi-Fi</span>
                      <input
                        type="text"
                        value={opts.wifiSsid}
                        onChange={(e) => updateOpts('wifiSsid', e.target.value)}
                        placeholder="Nazwa_WiFi"
                        style={inputStyle}
                      />
                    </label>
                    <label style={fieldLabelStyle}>
                      <span>Hasło Wi-Fi</span>
                      <input
                        type="password"
                        value={opts.wifiPassword}
                        onChange={(e) => updateOpts('wifiPassword', e.target.value)}
                        placeholder="Hasło"
                        style={inputStyle}
                      />
                    </label>
                  </div>
                )}
              </div>

              <div style={sectionCardStyle}>
                <div style={sectionTitleStyle}>Moduły bazowe ESPHome</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                  <label style={checkLabelStyle}>
                    <input
                      type="checkbox"
                      checked={opts.enableApi}
                      onChange={(e) => updateOpts('enableApi', e.target.checked)}
                    />
                    <span>Home Assistant API (<code>api:</code>)</span>
                  </label>
                  <label style={checkLabelStyle}>
                    <input
                      type="checkbox"
                      checked={opts.enableOta}
                      onChange={(e) => updateOpts('enableOta', e.target.checked)}
                    />
                    <span>Aktualizacje bezprzewodowe (<code>ota:</code>)</span>
                  </label>
                  <label style={checkLabelStyle}>
                    <input
                      type="checkbox"
                      checked={opts.enableCaptivePortal}
                      onChange={(e) => updateOpts('enableCaptivePortal', e.target.checked)}
                    />
                    <span>Tryb awaryjny AP (<code>captive_portal:</code>)</span>
                  </label>
                  <label style={checkLabelStyle}>
                    <input
                      type="checkbox"
                      checked={opts.enableHomeAssistantTime}
                      onChange={(e) => updateOpts('enableHomeAssistantTime', e.target.checked)}
                    />
                    <span>Czas z Home Assistant (<code>time:</code>)</span>
                  </label>
                  <label style={checkLabelStyle}>
                    <input
                      type="checkbox"
                      checked={opts.enableWebServer}
                      onChange={(e) => updateOpts('enableWebServer', e.target.checked)}
                    />
                    <span>Lokalny Web Server (<code>web_server:</code>)</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '360px' }}>
                  <Search size={14} color="#888" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    value={boardSearch}
                    onChange={(e) => setBoardSearch(e.target.value)}
                    placeholder="Szukaj płytki (np. CYD, 8048, S3, GC9A01, 480)..."
                    style={{ ...inputStyle, paddingLeft: '30px', width: '100%', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#ccc' }}>
                  <RotateCw size={14} color="#9ca3af" />
                  <span>Obrót:</span>
                  {[0, 90, 180, 270].map((deg) => (
                    <button
                      key={deg}
                      onClick={() => updateOpts('rotation', deg)}
                      style={{
                        ...chipBtnStyle,
                        backgroundColor: opts.rotation === deg ? '#007acc' : '#252526',
                        borderColor: opts.rotation === deg ? '#38bdf8' : '#444',
                        color: opts.rotation === deg ? '#fff' : '#ccc',
                      }}
                    >
                      {deg}°
                    </button>
                  ))}
                  <span style={{ color: '#61dafb', fontFamily: 'monospace', marginLeft: '4px' }}>
                    {effectiveDims.width}×{effectiveDims.height}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {BOARD_CATEGORIES.map((category) => {
                  const items = filteredBoards.filter((b) => b.category === category);
                  if (items.length === 0) return null;
                  return (
                    <div key={category}>
                      <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#8b949e', marginBottom: '6px', fontWeight: 600 }}>
                        {category}
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))', gap: '8px' }}>
                        {items.map((board) => {
                          const active = opts.boardId === board.id;
                          return (
                            <button
                              key={board.id}
                              onClick={() => updateOpts('boardId', board.id)}
                              style={{
                                ...boardCardStyle,
                                borderColor: active ? '#38bdf8' : '#38383d',
                                backgroundColor: active ? '#172536' : '#1e1f22',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                <span style={{ fontWeight: 600, color: '#fff', fontSize: '13px', textAlign: 'left' }}>
                                  {board.name}
                                </span>
                                <span style={resBadgeStyle}>
                                  {board.id === 'custom' ? 'Custom' : `${board.width}×${board.height}`}
                                </span>
                              </div>
                              <div style={{ color: '#9ca3af', fontSize: '11px', textAlign: 'left', lineHeight: 1.35 }}>
                                {board.shortDesc}
                              </div>
                              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginTop: '2px' }}>
                                <span style={metaTagStyle}>{board.chip}</span>
                                <span style={metaTagStyle}>{board.touchDriver}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {opts.boardId === 'custom' && (
                <div style={sectionCardStyle}>
                  <div style={sectionTitleStyle}>Konfiguracja własnej płytki i ekranu</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '10px' }}>
                    <label style={fieldLabelStyle}>
                      <span>Układ MCU</span>
                      <select
                        value={opts.customHw.chip}
                        onChange={(e) => {
                          const chip = e.target.value as CustomChip;
                          updateOpts('customHw', {
                            ...opts.customHw,
                            chip,
                            boardName: CHIP_DEFAULTS[chip],
                          });
                        }}
                        style={inputStyle}
                      >
                        <option value="ESP32">ESP32</option>
                        <option value="ESP32S3">ESP32-S3</option>
                        <option value="ESP32C3">ESP32-C3</option>
                        <option value="ESP32C6">ESP32-C6</option>
                        <option value="ESP32P4">ESP32-P4</option>
                      </select>
                    </label>

                    <label style={fieldLabelStyle}>
                      <span>Board (PlatformIO)</span>
                      <input
                        type="text"
                        value={opts.customHw.boardName}
                        onChange={(e) => updateOpts('customHw', { ...opts.customHw, boardName: e.target.value })}
                        style={{ ...inputStyle, fontFamily: 'monospace' }}
                      />
                    </label>

                    <label style={fieldLabelStyle}>
                      <span>Sterownik wyświetlacza</span>
                      <select
                        value={opts.customHw.displayDriver}
                        onChange={(e) =>
                          updateOpts('customHw', { ...opts.customHw, displayDriver: e.target.value as CustomDisplayDriver })
                        }
                        style={inputStyle}
                      >
                        <option value="ili9xxx">ili9xxx (ILI9341 / ST7796)</option>
                        <option value="st7789v">st7789v (SPI)</option>
                        <option value="gc9a01a">gc9a01a (Okrągły 240×240)</option>
                        <option value="mipi_spi">mipi_spi (nowy sterownik)</option>
                        <option value="rpi_dpi_rgb">rpi_dpi_rgb (panel RGB)</option>
                      </select>
                    </label>

                    <label style={fieldLabelStyle}>
                      <span>Panel dotykowy</span>
                      <select
                        value={opts.customHw.touchDriver}
                        onChange={(e) =>
                          updateOpts('customHw', { ...opts.customHw, touchDriver: e.target.value as CustomTouchDriver })
                        }
                        style={inputStyle}
                      >
                        <option value="xpt2046">XPT2046 (SPI rezystancyjny)</option>
                        <option value="gt911">GT911 (I2C pojemnościowy)</option>
                        <option value="ft63x6">FT63x6 (I2C pojemnościowy)</option>
                        <option value="cst816">CST816 (I2C okrągłe LCD)</option>
                        <option value="none">Brak dotyku</option>
                      </select>
                    </label>

                    <label style={fieldLabelStyle}>
                      <span>Szerokość (px)</span>
                      <input
                        type="number"
                        min={64}
                        max={2048}
                        value={opts.customHw.width}
                        onChange={(e) => updateOpts('customHw', { ...opts.customHw, width: parseInt(e.target.value, 10) || 320 })}
                        style={inputStyle}
                      />
                    </label>

                    <label style={fieldLabelStyle}>
                      <span>Wysokość (px)</span>
                      <input
                        type="number"
                        min={64}
                        max={2048}
                        value={opts.customHw.height}
                        onChange={(e) => updateOpts('customHw', { ...opts.customHw, height: parseInt(e.target.value, 10) || 240 })}
                        style={inputStyle}
                      />
                    </label>

                    <label style={fieldLabelStyle}>
                      <span>Pin podświetlenia (opcjonalnie)</span>
                      <input
                        type="text"
                        value={opts.customHw.backlightPin}
                        onChange={(e) => updateOpts('customHw', { ...opts.customHw, backlightPin: e.target.value })}
                        placeholder="np. GPIO21"
                        style={{ ...inputStyle, fontFamily: 'monospace' }}
                      />
                    </label>

                    <label style={{ ...checkLabelStyle, alignSelf: 'end', paddingBottom: '8px' }}>
                      <input
                        type="checkbox"
                        checked={opts.customHw.psram}
                        onChange={(e) => updateOpts('customHw', { ...opts.customHw, psram: e.target.checked })}
                      />
                      <span>Włącz PSRAM (Octal)</span>
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={sectionCardStyle}>
                <div style={sectionTitleStyle}>Motyw kolorystyczny (dla Panelu Smart Home i Pustego ekranu)</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                  {WIZARD_THEMES.map((t) => {
                    const active = opts.themeId === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => updateOpts('themeId', t.id)}
                        style={{
                          ...boardCardStyle,
                          borderColor: active ? '#38bdf8' : '#3c3c3c',
                          backgroundColor: active ? '#172536' : '#1e1f22',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            style={{
                              width: '26px',
                              height: '20px',
                              borderRadius: '4px',
                              backgroundColor: t.swatchBg,
                              border: `2px solid ${t.swatchAccent}`,
                              display: 'inline-block',
                              flexShrink: 0,
                            }}
                          />
                          <span style={{ color: '#fff', fontWeight: 600, fontSize: '13px' }}>{t.name}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={sectionCardStyle}>
                <div style={sectionTitleStyle}>Szablon ekranu startowego LVGL</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                  {QUICK_STARTERS.map((st) => {
                    const active = opts.starterTemplate === st.id;
                    return (
                      <button
                        key={st.id}
                        onClick={() => updateOpts('starterTemplate', st.id)}
                        style={{
                          ...boardCardStyle,
                          borderColor: active ? '#38bdf8' : '#3c3c3c',
                          backgroundColor: active ? '#172536' : '#1e1f22',
                        }}
                      >
                        <div style={{ color: '#fff', fontWeight: 600, fontSize: '13px', textAlign: 'left' }}>
                          {st.title}
                        </div>
                        <div style={{ color: '#9ca3af', fontSize: '11px', textAlign: 'left', lineHeight: 1.35 }}>
                          {st.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #333' }}>
                  <label style={fieldLabelStyle}>
                    <span>Lub użyj jednego z {OFFICIAL_ESPHOME_EXAMPLES.length} oficjalnych przykładów esphome.io jako bazy:</span>
                    <select
                      value={opts.starterTemplate.startsWith('example:') ? opts.starterTemplate : ''}
                      onChange={(e) => {
                        if (e.target.value) {
                          updateOpts('starterTemplate', e.target.value as StarterTemplateId);
                        }
                      }}
                      style={inputStyle}
                    >
                      <option value="">— Wybierz dowolny przykład z esphome.io —</option>
                      {EXAMPLE_GROUPS.map((grp) => (
                        <optgroup key={grp} label={grp}>
                          {OFFICIAL_ESPHOME_EXAMPLES.filter((ex) => ex.group === grp).map((ex) => (
                            <option key={ex.id} value={`example:${ex.id}`}>
                              {ex.label} ({ex.width}×{ex.height})
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: '8px' }}>
                <div style={summaryBoxStyle}>
                  <span style={summaryLabelStyle}>Plik ESPHome</span>
                  <span style={{ color: '#61dafb', fontFamily: 'monospace', fontSize: '13px', fontWeight: 600 }}>
                    {generated.filename}
                  </span>
                </div>
                <div style={summaryBoxStyle}>
                  <span style={summaryLabelStyle}>Płytka</span>
                  <span style={{ color: '#fff', fontSize: '13px', fontWeight: 600 }}>{selectedBoard.name}</span>
                </div>
                <div style={summaryBoxStyle}>
                  <span style={summaryLabelStyle}>Ekran i obrót</span>
                  <span style={{ color: '#fff', fontSize: '13px', fontWeight: 600 }}>
                    <Monitor size={12} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
                    {generated.width}×{generated.height} px ({opts.rotation}°)
                  </span>
                </div>
                <div style={summaryBoxStyle}>
                  <span style={summaryLabelStyle}>Funkcje</span>
                  <span style={{ color: '#86efac', fontSize: '12px' }}>
                    {[
                      opts.enableApi && 'API',
                      opts.enableOta && 'OTA',
                      opts.enableCaptivePortal && 'AP',
                      opts.enableHomeAssistantTime && 'Time',
                      opts.enableWebServer && 'Web',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Podstawowe'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', color: '#9ca3af', fontWeight: 600 }}>
                  Podgląd wygenerowanego pliku ESPHome YAML ({generated.yaml.split('\n').length} linii):
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button onClick={handleCopyYaml} className="tb-btn">
                    <Copy size={13} />
                    {copied ? 'Skopiowano!' : 'Kopiuj YAML'}
                  </button>
                  <button onClick={handleDownloadYaml} className="tb-btn">
                    <Download size={13} />
                    Pobierz .yaml
                  </button>
                </div>
              </div>

              <pre style={yamlPreStyle}>{generated.yaml}</pre>
            </div>
          )}

          {errorMsg && (
            <div style={errorBoxStyle}>
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={footerStyle}>
          <div>
            {step > 1 ? (
              <button onClick={() => setStep(step - 1)} className="tb-btn">
                <ChevronLeft size={14} />
                Wstecz
              </button>
            ) : (
              <button onClick={onClose} className="tb-btn">
                Anuluj
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {step < 4 ? (
              <button
                onClick={() => {
                  if (step === 1 && !isSlugValid) {
                    setErrorMsg('Podaj poprawną nazwę urządzenia (min. 2 znaki).');
                    return;
                  }
                  setStep(step + 1);
                }}
                className="tb-btn tb-btn-active"
              >
                Dalej
                <ChevronRight size={14} />
              </button>
            ) : (
              <>
                <button
                  onClick={handleCreateInEsphome}
                  disabled={savingToEsphome || !isSlugValid}
                  className="tb-btn tb-btn-ok"
                  title="Zapisuje nowy plik YAML bezpośrednio w folderze ESPHome Home Assistant i otwiera go w edytorze"
                >
                  <Save size={14} />
                  {savingToEsphome ? 'Zapisywanie…' : `Utwórz w ESPHome (${generated.filename})`}
                </button>
                <button
                  onClick={handleOpenInEditor}
                  className="tb-btn tb-btn-active"
                  title="Otwiera cały projekt w edytorze wizualnym i emulatorze (możesz później użyć Export Full)"
                >
                  <Sparkles size={14} />
                  Utwórz w edytorze
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(0, 0, 0, 0.78)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1100,
  padding: '16px',
};

const modalStyle: React.CSSProperties = {
  backgroundColor: '#1e1e1e',
  border: '1px solid #3c3c3c',
  borderRadius: '10px',
  width: '860px',
  maxWidth: '96vw',
  maxHeight: '90vh',
  display: 'flex',
  flexDirection: 'column',
  boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
  overflow: 'hidden',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '14px 18px',
  backgroundColor: '#252526',
  borderBottom: '1px solid #333',
};

const headerIconWrap: React.CSSProperties = {
  width: '34px',
  height: '34px',
  borderRadius: '8px',
  backgroundColor: 'rgba(97, 218, 251, 0.12)',
  border: '1px solid rgba(97, 218, 251, 0.25)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

const stepperStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(4, 1fr)',
  gap: '6px',
  padding: '10px 18px',
  backgroundColor: '#202022',
  borderBottom: '1px solid #333',
};

const stepPillStyle: React.CSSProperties = {
  border: '1px solid #3c3c3c',
  borderRadius: '6px',
  padding: '7px 10px',
  fontSize: '12px',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const bodyStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '16px 18px',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
};

const footerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '12px 18px',
  backgroundColor: '#252526',
  borderTop: '1px solid #333',
  gap: '10px',
};

const grid2Style: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
  gap: '12px',
};

const sectionCardStyle: React.CSSProperties = {
  backgroundColor: '#252526',
  border: '1px solid #343438',
  borderRadius: '8px',
  padding: '12px 14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
};

const sectionTitleStyle: React.CSSProperties = {
  color: '#e5e7eb',
  fontSize: '13px',
  fontWeight: 600,
};

const fieldLabelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
  color: '#d1d5db',
  fontSize: '12px',
};

const inputStyle: React.CSSProperties = {
  backgroundColor: '#141517',
  color: '#fff',
  border: '1px solid #444',
  borderRadius: '5px',
  padding: '7px 10px',
  fontSize: '13px',
  outline: 'none',
};

const radioLabelStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  color: '#d1d5db',
  fontSize: '12px',
  cursor: 'pointer',
};

const checkLabelStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '7px',
  color: '#d1d5db',
  fontSize: '12px',
  cursor: 'pointer',
};

const chipBtnStyle: React.CSSProperties = {
  border: '1px solid #444',
  borderRadius: '4px',
  padding: '4px 8px',
  fontSize: '12px',
  cursor: 'pointer',
};

const boardCardStyle: React.CSSProperties = {
  border: '1px solid #38383d',
  borderRadius: '8px',
  padding: '10px 12px',
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  cursor: 'pointer',
  transition: 'border-color 0.15s ease',
};

const resBadgeStyle: React.CSSProperties = {
  fontSize: '10px',
  fontFamily: 'monospace',
  color: '#61dafb',
  backgroundColor: 'rgba(97, 218, 251, 0.12)',
  padding: '2px 6px',
  borderRadius: '4px',
  whiteSpace: 'nowrap',
  flexShrink: 0,
};

const metaTagStyle: React.CSSProperties = {
  fontSize: '10px',
  color: '#9ca3af',
  backgroundColor: '#2a2b30',
  padding: '2px 6px',
  borderRadius: '4px',
};

const summaryBoxStyle: React.CSSProperties = {
  backgroundColor: '#252526',
  border: '1px solid #343438',
  borderRadius: '7px',
  padding: '9px 11px',
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
};

const summaryLabelStyle: React.CSSProperties = {
  fontSize: '10px',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: '#9ca3af',
};

const yamlPreStyle: React.CSSProperties = {
  margin: 0,
  backgroundColor: '#111317',
  border: '1px solid #333',
  borderRadius: '6px',
  padding: '12px',
  color: '#d4d4d4',
  fontSize: '12px',
  lineHeight: 1.45,
  fontFamily: 'monospace',
  maxHeight: '300px',
  overflow: 'auto',
  whiteSpace: 'pre',
};

const errorBoxStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '8px',
  backgroundColor: 'rgba(239, 68, 68, 0.12)',
  border: '1px solid rgba(239, 68, 68, 0.45)',
  color: '#fca5a5',
  borderRadius: '6px',
  padding: '9px 12px',
  fontSize: '12px',
};

const iconBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: '#9ca3af',
  cursor: 'pointer',
  padding: '4px',
  display: 'flex',
  alignItems: 'center',
};
