import { OFFICIAL_ESPHOME_EXAMPLES } from './esphomeExamples';

export type BoardCategory = 'Popularne (Sunton / CYD)' | 'Panele S3 / RGB' | 'Okrągłe i kompaktowe' | 'Własna płytka';

export interface BoardPreset {
  id: string;
  name: string;
  shortDesc: string;
  category: BoardCategory;
  chip: string;
  displayDriver: string;
  touchDriver: string;
  width: number;
  height: number;
  round?: boolean;
  hasTouch: boolean;
  hasBacklight: boolean;
  hardwareYaml: (rotation: number) => string;
}

export type WizardThemeId = 'dark' | 'oled' | 'light';

export interface WizardTheme {
  id: WizardThemeId;
  name: string;
  bgHex: string;
  cardHex: string;
  borderHex: string;
  textHex: string;
  mutedHex: string;
  accentHex: string;
  swatchBg: string;
  swatchAccent: string;
}

export const WIZARD_THEMES: WizardTheme[] = [
  {
    id: 'dark',
    name: 'Ciemny nowoczesny',
    bgHex: '0x0f172a',
    cardHex: '0x1e293b',
    borderHex: '0x334155',
    textHex: '0xf8fafc',
    mutedHex: '0x94a3b8',
    accentHex: '0x38bdf8',
    swatchBg: '#0f172a',
    swatchAccent: '#38bdf8',
  },
  {
    id: 'oled',
    name: 'OLED Czarny',
    bgHex: '0x000000',
    cardHex: '0x111827',
    borderHex: '0x1f2937',
    textHex: '0xffffff',
    mutedHex: '0x9ca3af',
    accentHex: '0x22c55e',
    swatchBg: '#000000',
    swatchAccent: '#22c55e',
  },
  {
    id: 'light',
    name: 'Jasny klasyczny',
    bgHex: '0xf8fafc',
    cardHex: '0xffffff',
    borderHex: '0xcbd5e1',
    textHex: '0x0f172a',
    mutedHex: '0x475569',
    accentHex: '0x2563eb',
    swatchBg: '#f8fafc',
    swatchAccent: '#2563eb',
  },
];

export type CustomChip = 'ESP32' | 'ESP32S3' | 'ESP32C3' | 'ESP32C6' | 'ESP32P4';
export type CustomDisplayDriver = 'ili9xxx' | 'st7789v' | 'gc9a01a' | 'rpi_dpi_rgb' | 'mipi_spi';
export type CustomTouchDriver = 'none' | 'xpt2046' | 'gt911' | 'ft63x6' | 'cst816';

export interface CustomHardwareOptions {
  chip: CustomChip;
  boardName: string;
  psram: boolean;
  displayDriver: CustomDisplayDriver;
  width: number;
  height: number;
  touchDriver: CustomTouchDriver;
  backlightPin: string;
}

export const DEFAULT_CUSTOM_HARDWARE: CustomHardwareOptions = {
  chip: 'ESP32S3',
  boardName: 'esp32-s3-devkitc-1',
  psram: true,
  displayDriver: 'ili9xxx',
  width: 320,
  height: 240,
  touchDriver: 'xpt2046',
  backlightPin: 'GPIO21',
};

export const ESPHOME_BOARD_PRESETS: BoardPreset[] = [
  {
    id: 'cyd_28_s3',
    name: 'CYD 2.8" ESP32-S3 (320×240)',
    shortDesc: 'Domyślna podstawa · ESP32-S3 + PSRAM · ILI9341/ST7789 SPI + dotyk CST816/XPT2046',
    category: 'Popularne (Sunton / CYD)',
    chip: 'ESP32-S3 + PSRAM',
    displayDriver: 'ili9xxx (ILI9341 / ST7789)',
    touchDriver: 'CST816 (I2C)',
    width: 320,
    height: 240,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32-s3-devkitc-1
  variant: ESP32S3
  flash_size: 16MB
  framework:
    type: esp-idf

psram:
  mode: octal
  speed: 80MHz

spi:
  id: lcd_spi
  clk_pin: GPIO12
  mosi_pin: GPIO11
  miso_pin: GPIO13

i2c:
  id: touch_i2c
  sda: GPIO16
  scl: GPIO15
  scan: true

output:
  - platform: ledc
    pin: GPIO45
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: ili9xxx
    id: my_display
    model: ILI9341
    spi_id: lcd_spi
    cs_pin: GPIO10
    dc_pin: GPIO46
    invert_colors: false
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: cst816
    id: my_touch
    i2c_id: touch_i2c
    display: my_display
    interrupt_pin: GPIO17
    reset_pin: GPIO18`,
  },
  {
    id: 'esp32_2432s028',
    name: 'ESP32-2432S028 (CYD 2.8" ESP32)',
    shortDesc: 'Cheap Yellow Display · ILI9341 SPI + dotyk XPT2046',
    category: 'Popularne (Sunton / CYD)',
    chip: 'ESP32',
    displayDriver: 'ili9xxx (ILI9341)',
    touchDriver: 'XPT2046 (SPI)',
    width: 320,
    height: 240,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32dev
  framework:
    type: esp-idf

spi:
  - id: lcd_spi
    clk_pin: GPIO14
    mosi_pin: GPIO13
    miso_pin: GPIO12
  - id: touch_spi
    clk_pin: GPIO25
    mosi_pin: GPIO32
    miso_pin: GPIO39

output:
  - platform: ledc
    pin: GPIO21
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: ili9xxx
    id: my_display
    model: ILI9341
    spi_id: lcd_spi
    cs_pin: GPIO15
    dc_pin: GPIO2
    invert_colors: false
    color_palette: 8BIT
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: xpt2046
    id: my_touch
    display: my_display
    spi_id: touch_spi
    cs_pin: GPIO33
    interrupt_pin: GPIO36
    threshold: 400
    calibration:
      x_min: 280
      x_max: 3860
      y_min: 340
      y_max: 3860`,
  },
  {
    id: 'esp32_3248s035',
    name: 'ESP32-3248S035 (Sunton 3.5")',
    shortDesc: '3.5" 480×320 · ST7796 SPI + dotyk GT911 (I2C)',
    category: 'Popularne (Sunton / CYD)',
    chip: 'ESP32',
    displayDriver: 'ili9xxx (ST7796)',
    touchDriver: 'GT911 (I2C)',
    width: 480,
    height: 320,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32dev
  framework:
    type: esp-idf

spi:
  clk_pin: GPIO14
  mosi_pin: GPIO13
  miso_pin: GPIO12

i2c:
  sda: GPIO33
  scl: GPIO32
  scan: true

output:
  - platform: ledc
    pin: GPIO27
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: ili9xxx
    id: my_display
    model: ST7796
    cs_pin: GPIO15
    dc_pin: GPIO2
    rotation: ${rotation}
    invert_colors: false
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: gt911
    id: my_touch
    display: my_display
    interrupt_pin: GPIO21
    reset_pin: GPIO25`,
  },
  {
    id: 'esp32_4848s040',
    name: 'ESP32-4848S040 (Guition 4.0")',
    shortDesc: 'Kwadratowy 480×480 RGB · ESP32-S3 + PSRAM + GT911',
    category: 'Panele S3 / RGB',
    chip: 'ESP32-S3 + PSRAM',
    displayDriver: 'st7701s (RGB)',
    touchDriver: 'GT911 (I2C)',
    width: 480,
    height: 480,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32-s3-devkitc-1
  flash_size: 16MB
  framework:
    type: esp-idf

psram:
  mode: octal
  speed: 80MHz

i2c:
  sda: GPIO19
  scl: GPIO45
  scan: true

output:
  - platform: ledc
    pin: GPIO38
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: rpi_dpi_rgb
    id: my_display
    color_order: RGB
    dimensions:
      width: 480
      height: 480
    rotation: ${rotation}
    de_pin: GPIO18
    hsync_pin: GPIO16
    vsync_pin: GPIO17
    pclk_pin: GPIO21
    pclk_frequency: 12MHz
    data_pins:
      red: [GPIO11, GPIO12, GPIO13, GPIO14, GPIO0]
      green: [GPIO8, GPIO20, GPIO3, GPIO46, GPIO9, GPIO10]
      blue: [GPIO4, GPIO5, GPIO6, GPIO7, GPIO15]
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: gt911
    id: my_touch
    display: my_display`,
  },
  {
    id: 'esp32_8048s070',
    name: 'ESP32-8048S070 (Sunton 7.0")',
    shortDesc: 'Duży panel 7" 800×480 RGB · ESP32-S3 + PSRAM + GT911',
    category: 'Panele S3 / RGB',
    chip: 'ESP32-S3 + PSRAM',
    displayDriver: 'rpi_dpi_rgb (800×480)',
    touchDriver: 'GT911 (I2C)',
    width: 800,
    height: 480,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32-s3-devkitc-1
  flash_size: 16MB
  framework:
    type: esp-idf

psram:
  mode: octal
  speed: 80MHz

i2c:
  sda: GPIO19
  scl: GPIO20
  scan: true

output:
  - platform: ledc
    pin: GPIO2
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: rpi_dpi_rgb
    id: my_display
    color_order: RGB
    dimensions:
      width: 800
      height: 480
    rotation: ${rotation}
    pclk_frequency: 16MHz
    de_pin: GPIO41
    hsync_pin: GPIO39
    vsync_pin: GPIO40
    pclk_pin: GPIO42
    data_pins:
      red: [GPIO14, GPIO21, GPIO47, GPIO48, GPIO45]
      green: [GPIO9, GPIO46, GPIO3, GPIO8, GPIO16, GPIO1]
      blue: [GPIO15, GPIO7, GPIO6, GPIO5, GPIO4]
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: gt911
    id: my_touch
    display: my_display
    reset_pin: GPIO38`,
  },
  {
    id: 'esp32_8048s043',
    name: 'ESP32-8048S043 (Sunton 4.3")',
    shortDesc: '4.3" 800×480 RGB · ESP32-S3 + PSRAM + GT911',
    category: 'Panele S3 / RGB',
    chip: 'ESP32-S3 + PSRAM',
    displayDriver: 'rpi_dpi_rgb (800×480)',
    touchDriver: 'GT911 (I2C)',
    width: 800,
    height: 480,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32-s3-devkitc-1
  flash_size: 16MB
  framework:
    type: esp-idf

psram:
  mode: octal
  speed: 80MHz

i2c:
  sda: GPIO19
  scl: GPIO20
  scan: true

output:
  - platform: ledc
    pin: GPIO2
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: rpi_dpi_rgb
    id: my_display
    color_order: RGB
    dimensions:
      width: 800
      height: 480
    rotation: ${rotation}
    pclk_frequency: 16MHz
    de_pin: GPIO40
    hsync_pin: GPIO39
    vsync_pin: GPIO41
    pclk_pin: GPIO42
    data_pins:
      red: [GPIO45, GPIO48, GPIO47, GPIO21, GPIO14]
      green: [GPIO5, GPIO6, GPIO7, GPIO15, GPIO16, GPIO4]
      blue: [GPIO8, GPIO3, GPIO46, GPIO9, GPIO1]
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: gt911
    id: my_touch
    display: my_display
    reset_pin: GPIO38`,
  },
  {
    id: 'wt32_sc01_plus',
    name: 'WT32-SC01 Plus (3.5")',
    shortDesc: '3.5" 480×320 · ESP32-S3 + ST7796 + FT63x6',
    category: 'Popularne (Sunton / CYD)',
    chip: 'ESP32-S3 + PSRAM',
    displayDriver: 'ili9xxx (ST7796)',
    touchDriver: 'FT63x6 (I2C)',
    width: 480,
    height: 320,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32-s3-devkitc-1
  framework:
    type: esp-idf

psram:
  mode: quad
  speed: 80MHz

i2c:
  sda: GPIO6
  scl: GPIO5
  scan: true

output:
  - platform: ledc
    pin: GPIO45
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: ili9xxx
    id: my_display
    model: ST7796
    dimensions:
      width: 480
      height: 320
    rotation: ${rotation}
    dc_pin: GPIO0
    reset_pin: GPIO4
    invert_colors: true
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: ft63x6
    id: my_touch
    display: my_display
    interrupt_pin: GPIO7`,
  },
  {
    id: 'crowpanel_5',
    name: 'Elecrow CrowPanel 5.0" (800×480)',
    shortDesc: '5.0" 800×480 RGB · ESP32-S3 + PSRAM + GT911',
    category: 'Panele S3 / RGB',
    chip: 'ESP32-S3 + PSRAM',
    displayDriver: 'rpi_dpi_rgb (800×480)',
    touchDriver: 'GT911 (I2C)',
    width: 800,
    height: 480,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32-s3-devkitc-1
  flash_size: 4MB
  framework:
    type: esp-idf

psram:
  mode: octal
  speed: 80MHz

i2c:
  sda: GPIO19
  scl: GPIO20
  scan: true

output:
  - platform: ledc
    pin: GPIO2
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: rpi_dpi_rgb
    id: my_display
    color_order: RGB
    dimensions:
      width: 800
      height: 480
    rotation: ${rotation}
    pclk_frequency: 14MHz
    de_pin: GPIO40
    hsync_pin: GPIO39
    vsync_pin: GPIO41
    pclk_pin: GPIO0
    data_pins:
      red: [GPIO14, GPIO21, GPIO47, GPIO48, GPIO45]
      green: [GPIO9, GPIO46, GPIO3, GPIO8, GPIO16, GPIO1]
      blue: [GPIO15, GPIO7, GPIO6, GPIO5, GPIO4]
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: gt911
    id: my_touch
    display: my_display`,
  },
  {
    id: 'waveshare_round_128',
    name: 'Waveshare 1.28" Okrągły (GC9A01)',
    shortDesc: 'Okrągły 240×240 · ESP32-S3 + GC9A01A + CST816',
    category: 'Okrągłe i kompaktowe',
    chip: 'ESP32-S3',
    displayDriver: 'ili9xxx (GC9A01A)',
    touchDriver: 'CST816 (I2C)',
    width: 240,
    height: 240,
    round: true,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32-s3-devkitc-1
  framework:
    type: esp-idf

spi:
  clk_pin: GPIO10
  mosi_pin: GPIO11

i2c:
  sda: GPIO6
  scl: GPIO7
  scan: true

output:
  - platform: ledc
    pin: GPIO2
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: ili9xxx
    id: my_display
    model: GC9A01A
    cs_pin: GPIO9
    dc_pin: GPIO8
    reset_pin: GPIO14
    invert_colors: true
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: cst816
    id: my_touch
    display: my_display
    interrupt_pin: GPIO5
    reset_pin: GPIO13`,
  },
  {
    id: 'esp32_s3_box3',
    name: 'ESP32-S3-BOX-3 (2.4" 320×240)',
    shortDesc: 'Asystent głosowy / panel · ILI9342C + GT911',
    category: 'Popularne (Sunton / CYD)',
    chip: 'ESP32-S3 + PSRAM',
    displayDriver: 'ili9xxx (S3BOX)',
    touchDriver: 'GT911 (I2C)',
    width: 320,
    height: 240,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32s3box
  flash_size: 16MB
  framework:
    type: esp-idf

psram:
  mode: octal
  speed: 80MHz

spi:
  clk_pin: GPIO7
  mosi_pin: GPIO6

i2c:
  sda: GPIO8
  scl: GPIO18
  scan: true

output:
  - platform: ledc
    pin: GPIO47
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: ili9xxx
    id: my_display
    model: S3BOX
    cs_pin: GPIO5
    dc_pin: GPIO4
    reset_pin: GPIO48
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: gt911
    id: my_touch
    display: my_display
    interrupt_pin: GPIO3`,
  },
  {
    id: 'm5stack_cores3',
    name: 'M5Stack CoreS3 (2.0" 320×240)',
    shortDesc: 'Kompaktowy moduł 2.0" · ESP32-S3 + ILI9342C + FT63x6',
    category: 'Okrągłe i kompaktowe',
    chip: 'ESP32-S3 + PSRAM',
    displayDriver: 'ili9xxx (M5STACK)',
    touchDriver: 'FT63x6 (I2C)',
    width: 320,
    height: 240,
    hasTouch: true,
    hasBacklight: false,
    hardwareYaml: (rotation) => `esp32:
  board: esp32-s3-devkitc-1
  flash_size: 16MB
  framework:
    type: esp-idf

psram:
  mode: quad
  speed: 80MHz

spi:
  clk_pin: GPIO36
  mosi_pin: GPIO37
  miso_pin: GPIO35

i2c:
  sda: GPIO12
  scl: GPIO11
  scan: true

display:
  - platform: ili9xxx
    id: my_display
    model: M5STACK
    cs_pin: GPIO3
    dc_pin: GPIO35
    invert_colors: true
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never

touchscreen:
  - platform: ft63x6
    id: my_touch
    display: my_display`,
  },
  {
    id: 'lilygo_t_display_s3',
    name: 'LilyGO T-Display-S3 (1.9" 320×170)',
    shortDesc: 'Mini ekran 320×170 · ESP32-S3 + ST7789 + przyciski',
    category: 'Okrągłe i kompaktowe',
    chip: 'ESP32-S3 + PSRAM',
    displayDriver: 'st7789v (320×170)',
    touchDriver: 'Brak (2 przyciski)',
    width: 320,
    height: 170,
    hasTouch: false,
    hasBacklight: true,
    hardwareYaml: (rotation) => `esp32:
  board: esp32-s3-devkitc-1
  flash_size: 16MB
  framework:
    type: esp-idf

psram:
  mode: octal
  speed: 80MHz

output:
  - platform: ledc
    pin: GPIO38
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON

display:
  - platform: st7789v
    id: my_display
    model: Custom
    width: 170
    height: 320
    offset_height: 0
    offset_width: 35
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never`,
  },
  {
    id: 'custom',
    name: 'Własna płytka (Custom ESPHome)',
    shortDesc: 'Wybierz własny układ (ESP32/S3/C6), sterownik ekranu i rozdzielczość',
    category: 'Własna płytka',
    chip: 'Dowolny ESP32',
    displayDriver: 'Konfigurowalny',
    touchDriver: 'Opcjonalny',
    width: 320,
    height: 240,
    hasTouch: true,
    hasBacklight: true,
    hardwareYaml: () => '',
  },
];

export type StarterTemplateId =
  | 'smart_home'
  | 'blank'
  | 'clock'
  | 'thermostat'
  | 'multipage'
  | `example:${string}`;

export interface WizardProjectOptions {
  deviceSlug: string;
  friendlyName: string;
  useSecrets: boolean;
  wifiSsid: string;
  wifiPassword: string;
  enableApi: boolean;
  enableOta: boolean;
  enableWebServer: boolean;
  enableCaptivePortal: boolean;
  enableHomeAssistantTime: boolean;
  boardId: string;
  rotation: number;
  customHw: CustomHardwareOptions;
  themeId: WizardThemeId;
  starterTemplate: StarterTemplateId;
}

export function sanitizeDeviceSlug(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function getEffectiveDimensions(
  board: BoardPreset,
  customHw: CustomHardwareOptions,
  rotation: number
): { width: number; height: number } {
  const baseW = board.id === 'custom' ? Math.max(64, Math.min(2048, customHw.width || 320)) : board.width;
  const baseH = board.id === 'custom' ? Math.max(64, Math.min(2048, customHw.height || 240)) : board.height;
  if (rotation === 90 || rotation === 270) {
    return { width: baseH, height: baseW };
  }
  return { width: baseW, height: baseH };
}

function buildCustomHardwareYaml(hw: CustomHardwareOptions, rotation: number): string {
  const lines: string[] = [];
  const variant = hw.chip === 'ESP32' ? '' : `\n  variant: ${hw.chip}`;
  lines.push(`esp32:
  board: ${hw.boardName || 'esp32dev'}${variant}
  framework:
    type: esp-idf`);

  if (hw.psram && (hw.chip === 'ESP32S3' || hw.chip === 'ESP32' || hw.chip === 'ESP32P4')) {
    lines.push(`psram:
  mode: octal
  speed: 80MHz`);
  }

  if (hw.displayDriver !== 'rpi_dpi_rgb') {
    lines.push(`spi:
  clk_pin: GPIO14
  mosi_pin: GPIO13
  miso_pin: GPIO12`);
  }

  if (hw.touchDriver === 'gt911' || hw.touchDriver === 'ft63x6' || hw.touchDriver === 'cst816') {
    lines.push(`i2c:
  sda: GPIO19
  scl: GPIO20
  scan: true`);
  }

  if (hw.backlightPin.trim()) {
    lines.push(`output:
  - platform: ledc
    pin: ${hw.backlightPin.trim()}
    id: backlight_pwm

light:
  - platform: monochromatic
    output: backlight_pwm
    name: "Podświetlenie ekranu"
    id: display_backlight
    restore_mode: ALWAYS_ON`);
  }

  if (hw.displayDriver === 'rpi_dpi_rgb') {
    lines.push(`display:
  - platform: rpi_dpi_rgb
    id: my_display
    dimensions:
      width: ${hw.width}
      height: ${hw.height}
    rotation: ${rotation}
    # Uzupełnij piny RGB swojej płytki (de_pin, hsync_pin, vsync_pin, pclk_pin, data_pins)
    auto_clear_enabled: false
    update_interval: never`);
  } else if (hw.displayDriver === 'gc9a01a') {
    lines.push(`display:
  - platform: ili9xxx
    id: my_display
    model: GC9A01A
    cs_pin: GPIO15
    dc_pin: GPIO2
    invert_colors: true
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never`);
  } else if (hw.displayDriver === 'st7789v') {
    lines.push(`display:
  - platform: st7789v
    id: my_display
    model: Custom
    width: ${hw.width}
    height: ${hw.height}
    cs_pin: GPIO15
    dc_pin: GPIO2
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never`);
  } else if (hw.displayDriver === 'mipi_spi') {
    lines.push(`display:
  - platform: mipi_spi
    id: my_display
    model: ST7789V
    dimensions:
      width: ${hw.width}
      height: ${hw.height}
    cs_pin: GPIO15
    dc_pin: GPIO2
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never`);
  } else {
    lines.push(`display:
  - platform: ili9xxx
    id: my_display
    model: ILI9341
    dimensions:
      width: ${hw.width}
      height: ${hw.height}
    cs_pin: GPIO15
    dc_pin: GPIO2
    rotation: ${rotation}
    auto_clear_enabled: false
    update_interval: never`);
  }

  if (hw.touchDriver === 'xpt2046') {
    lines.push(`touchscreen:
  - platform: xpt2046
    id: my_touch
    display: my_display
    cs_pin: GPIO33
    interrupt_pin: GPIO36`);
  } else if (hw.touchDriver !== 'none') {
    lines.push(`touchscreen:
  - platform: ${hw.touchDriver}
    id: my_touch
    display: my_display`);
  }

  return lines.join('\n\n');
}

function buildStarterLvglSection(
  template: StarterTemplateId,
  theme: WizardTheme,
  friendlyName: string,
  hasTouch: boolean,
  isRound: boolean,
  width: number,
  height: number
): { lvglAndExtras: string; includesTime: boolean } {
  const hwRefs = hasTouch
    ? `  displays:\n    - my_display\n  touchscreens:\n    - my_touch`
    : `  displays:\n    - my_display`;

  if (template.startsWith('example:')) {
    const exId = template.slice('example:'.length);
    const ex = OFFICIAL_ESPHOME_EXAMPLES.find((e) => e.id === exId);
    if (ex) {
      const injected = ex.yaml.replace(/^lvgl:\s*$/m, `lvgl:\n${hwRefs}`);
      return {
        lvglAndExtras: injected.trimEnd(),
        includesTime: /^time:\s*$/m.test(ex.yaml),
      };
    }
  }

  if (template === 'clock') {
    const clockEx = OFFICIAL_ESPHOME_EXAMPLES.find((e) => e.id === 'analog_clock');
    if (clockEx) {
      return {
        lvglAndExtras: clockEx.yaml.replace(/^lvgl:\s*$/m, `lvgl:\n${hwRefs}`).trimEnd(),
        includesTime: true,
      };
    }
  }

  if (template === 'thermostat') {
    const thermEx = OFFICIAL_ESPHOME_EXAMPLES.find((e) => e.id === 'thermostat');
    if (thermEx) {
      return {
        lvglAndExtras: thermEx.yaml.replace(/^lvgl:\s*$/m, `lvgl:\n${hwRefs}`).trimEnd(),
        includesTime: false,
      };
    }
  }

  if (template === 'multipage') {
    const multiEx = OFFICIAL_ESPHOME_EXAMPLES.find((e) => e.id === 'page_nav_footer');
    if (multiEx) {
      return {
        lvglAndExtras: multiEx.yaml.replace(/^lvgl:\s*$/m, `lvgl:\n${hwRefs}`).trimEnd(),
        includesTime: false,
      };
    }
  }

  if (template === 'blank') {
    return {
      includesTime: false,
      lvglAndExtras: `lvgl:
${hwRefs}
  bg_color: ${theme.bgHex}
  text_color: ${theme.textHex}
  pages:
    - id: main_page
      bg_color: ${theme.bgHex}
      widgets:
        - label:
            id: title_label
            align: CENTER
            text: "${friendlyName}"
            text_color: ${theme.textHex}
            text_font: montserrat_20`,
    };
  }

  // Default: responsive "smart_home" starter adapted to round / compact / wide displays
  if (isRound || (width <= 240 && height <= 240)) {
    return {
      includesTime: false,
      lvglAndExtras: `lvgl:
${hwRefs}
  bg_color: ${theme.bgHex}
  text_color: ${theme.textHex}
  pages:
    - id: main_page
      bg_color: ${theme.bgHex}
      widgets:
        - arc:
            id: main_arc
            align: CENTER
            width: 210
            height: 210
            min_value: 0
            max_value: 100
            value: 68
            arc_width: 14
            arc_color: ${theme.cardHex}
            indicator:
              arc_color: ${theme.accentHex}
              arc_width: 14
            widgets:
              - label:
                  align: CENTER
                  y: -18
                  text: "21.8°C"
                  text_color: ${theme.textHex}
                  text_font: montserrat_28
              - label:
                  align: CENTER
                  y: 16
                  text: "${friendlyName}"
                  text_color: ${theme.mutedHex}
                  text_font: montserrat_12
        - button:
            id: main_toggle_btn
            align: BOTTOM_MID
            y: -18
            width: 96
            height: 34
            radius: 17
            bg_color: ${theme.accentHex}
            checkable: true
            widgets:
              - label:
                  align: CENTER
                  text: "Światło"
                  text_color: 0xffffff`,
    };
  }

  const compact = height <= 190;
  return {
    includesTime: false,
    lvglAndExtras: `lvgl:
${hwRefs}
  bg_color: ${theme.bgHex}
  text_color: ${theme.textHex}
  pages:
    - id: main_page
      bg_color: ${theme.bgHex}
      pad_all: ${compact ? 8 : 12}
      layout:
        type: GRID
        grid_columns: [FR(1), FR(1)]
        grid_rows: ${compact ? '[CONTENT, FR(1)]' : '[CONTENT, FR(1), CONTENT]'}
        grid_cell_x_align: STRETCH
        grid_cell_y_align: STRETCH
        pad_row: ${compact ? 6 : 10}
        pad_column: ${compact ? 6 : 10}
      widgets:
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 0
            grid_cell_column_span: 2
            height: ${compact ? 32 : 40}
            bg_color: ${theme.cardHex}
            border_color: ${theme.borderHex}
            border_width: 1
            radius: 8
            pad_hor: 12
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - label:
                  text: "${friendlyName}"
                  text_color: ${theme.textHex}
                  text_font: montserrat_16
              - label:
                  id: clock_label
                  text: "12:00"
                  text_color: ${theme.accentHex}
                  text_font: montserrat_16
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 1
            bg_color: ${theme.cardHex}
            border_color: ${theme.borderHex}
            border_width: 1
            radius: 10
            pad_all: 10
            layout:
              type: FLEX
              flex_flow: COLUMN
              flex_align_main: SPACE_BETWEEN
            widgets:
              - label:
                  text: "Temperatura"
                  text_color: ${theme.mutedHex}
                  text_font: montserrat_12
              - label:
                  id: temp_value_label
                  text: "21.8 °C"
                  text_color: ${theme.accentHex}
                  text_font: ${compact ? 'montserrat_22' : 'montserrat_28'}
              - bar:
                  width: 100%
                  height: 10
                  value: 58
                  bg_color: ${theme.bgHex}
                  indicator:
                    bg_color: ${theme.accentHex}
        - obj:
            grid_cell_column_pos: 1
            grid_cell_row_pos: 1
            bg_color: ${theme.cardHex}
            border_color: ${theme.borderHex}
            border_width: 1
            radius: 10
            pad_all: 10
            layout:
              type: FLEX
              flex_flow: COLUMN
              flex_align_main: SPACE_EVENLY
              pad_row: 8
            widgets:
              - button:
                  id: btn_light_1
                  width: 100%
                  flex_grow: 1
                  bg_color: ${theme.accentHex}
                  radius: 8
                  checkable: true
                  widgets:
                    - label:
                        align: CENTER
                        text: "Oświetlenie"
                        text_color: 0xffffff
              - button:
                  id: btn_scene_1
                  width: 100%
                  flex_grow: 1
                  bg_color: ${theme.borderHex}
                  radius: 8
                  widgets:
                    - label:
                        align: CENTER
                        text: "Scena Noc"
                        text_color: ${theme.textHex}${compact ? '' : `
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 2
            grid_cell_column_span: 2
            height: 44
            bg_color: ${theme.cardHex}
            border_color: ${theme.borderHex}
            border_width: 1
            radius: 8
            pad_hor: 12
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
              pad_column: 12
            widgets:
              - label:
                  text: "Jasność"
                  text_color: ${theme.mutedHex}
                  text_font: montserrat_14
              - slider:
                  id: brightness_slider
                  flex_grow: 1
                  height: 14
                  value: 80
                  bg_color: ${theme.bgHex}
                  indicator:
                    bg_color: ${theme.accentHex}`}`,
  };
}

export function generateEsphomeProjectYaml(opts: WizardProjectOptions): {
  yaml: string;
  width: number;
  height: number;
  filename: string;
} {
  const slug = sanitizeDeviceSlug(opts.deviceSlug) || 'lvgl-panel';
  const friendlyName = (opts.friendlyName || slug).trim().replace(/"/g, '\\"');
  const board = ESPHOME_BOARD_PRESETS.find((b) => b.id === opts.boardId) || ESPHOME_BOARD_PRESETS[0];
  const theme = WIZARD_THEMES.find((t) => t.id === opts.themeId) || WIZARD_THEMES[0];
  const dims = getEffectiveDimensions(board, opts.customHw, opts.rotation);
  const hasTouch = board.id === 'custom' ? opts.customHw.touchDriver !== 'none' : board.hasTouch;

  const sections: string[] = [];

  sections.push(`# Wygenerowano w Kreatorze projektu ESPHome LVGL
# Płytka: ${board.name} (${dims.width}×${dims.height} px)
esphome:
  name: ${slug}
  friendly_name: "${friendlyName}"`);

  const hwYaml = board.id === 'custom'
    ? buildCustomHardwareYaml(opts.customHw, opts.rotation)
    : board.hardwareYaml(opts.rotation);
  sections.push(hwYaml.trim());

  sections.push(`logger:`);

  if (opts.enableApi) {
    sections.push(`api:
  encryption:
    key: !secret api_encryption_key`);
  }

  if (opts.enableOta) {
    sections.push(`ota:
  - platform: esphome
    password: !secret ota_password`);
  }

  const wifiSsidLine = opts.useSecrets
    ? '  ssid: !secret wifi_ssid'
    : `  ssid: "${(opts.wifiSsid || 'MyWiFi').replace(/"/g, '\\"')}"`;
  const wifiPassLine = opts.useSecrets
    ? '  password: !secret wifi_password'
    : `  password: "${(opts.wifiPassword || 'MyPassword').replace(/"/g, '\\"')}"`;
  const apBlock = opts.enableCaptivePortal
    ? `\n  ap:\n    ssid: "${slug}-fallback"`
    : '';
  sections.push(`wifi:\n${wifiSsidLine}\n${wifiPassLine}${apBlock}`);

  if (opts.enableCaptivePortal) {
    sections.push(`captive_portal:`);
  }

  if (opts.enableWebServer) {
    sections.push(`web_server:\n  port: 80`);
  }

  const starter = buildStarterLvglSection(
    opts.starterTemplate,
    theme,
    friendlyName,
    hasTouch,
    Boolean(board.round),
    dims.width,
    dims.height
  );

  if (opts.enableHomeAssistantTime && !starter.includesTime) {
    sections.push(`time:
  - platform: homeassistant
    id: homeassistant_time`);
  }

  sections.push(starter.lvglAndExtras.trim());

  return {
    yaml: sections.join('\n\n') + '\n',
    width: dims.width,
    height: dims.height,
    filename: `${slug}.yaml`,
  };
}
