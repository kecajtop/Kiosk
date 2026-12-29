import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useEditorStore } from '../store/editorStore';
import { serializePageForPreview } from '../utils/lvglPreviewSerializer';
import { renderLvglScene } from '../wasm/lvglPreview';
import { parseHexColor } from '../utils/colorUtils';
import {
  renderEmulatedScreen,
  EmulatorRuntimeState,
  HitRegion,
  computeArcGeometry,
  isWidgetInitiallyChecked
} from '../emulator/lvglEmulator';
import { parseFullESPHomeFile } from '../utils/yamlConverter';

type EngineMode = 'emulator' | 'wasm';

interface OfficialExample {
  id: string;
  label: string;
  width: number;
  height: number;
  yaml: string;
}

const OFFICIAL_ESPHOME_EXAMPLES: OfficialExample[] = [
  {
    id: 'analog_clock',
    label: 'Zegar analogowy (meter + script)',
    width: 240,
    height: 240,
    yaml: `lvgl:
  style_definitions:
    - id: date_style
      text_font: unscii_8
      align: center
      text_color: 0x000000
      bg_opa: 60%
      radius: 4
      pad_all: 2
  pages:
    - id: clock_page
      widgets:
        - obj:
            height: SIZE_CONTENT
            width: 240
            align: CENTER
            pad_all: 0
            border_width: 0
            bg_color: 0xFFFFFF
            widgets:
              - meter:
                  height: 220
                  width: 220
                  align: CENTER
                  bg_opa: TRANSP
                  border_width: 0
                  text_color: 0x000000
                  scales:
                    - range_from: 0
                      range_to: 60
                      angle_range: 360
                      rotation: 270
                      ticks:
                        width: 1
                        count: 61
                        length: 10
                        color: 0x000000
                      indicators:
                        - line:
                            id: minute_hand
                            width: 3
                            color: 0xa6a6a6
                            length: 96%
                            value: 0
                    - range_from: 1
                      range_to: 12
                      angle_range: 330
                      rotation: 300
                      ticks:
                        width: 1
                        count: 12
                        length: 1
                        major:
                          stride: 1
                          width: 4
                          length: 10
                          color: 0xC0C0C0
                          label_gap: 12
                    - range_from: 0
                      range_to: 720
                      angle_range: 360
                      rotation: 270
                      indicators:
                        - line:
                            id: hour_hand
                            width: 5
                            color: 0xa6a6a6
                            length: 70%
                            value: 0
              - label:
                  styles: date_style
                  id: day_label
                  y: -30
              - label:
                  id: date_label
                  styles: date_style
                  y: 30

time:
  - platform: homeassistant
    id: time_comp
    on_time:
      - minutes: '*'
        seconds: 0
        then:
          - script.execute: time_update

script:
  - id: time_update
    then:
      - lvgl.indicator.update:
          id: minute_hand
          value: !lambda |-
            return id(time_comp).now().minute;
      - lvgl.indicator.update:
          id: hour_hand
          value: !lambda |-
            auto now = id(time_comp).now();
            return std::fmod(now.hour, 12) * 60 + now.minute;
      - lvgl.label.update:
          id: date_label
          text: !lambda |-
            static const char * const mon_names[] = {"JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"};
            static char date_buf[8];
            auto now = id(time_comp).now();
            snprintf(date_buf, sizeof(date_buf), "%s %2d", mon_names[now.month-1], now.day_of_month);
            return date_buf;
      - lvgl.label.update:
          id: day_label
          text: !lambda |-
            static const char * const day_names[] = {"SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"};
            return day_names[id(time_comp).now().day_of_week - 1];
`
  },
  {
    id: 'weather_forecast',
    label: 'Prognoza pogody (GRID + ikony MDI)',
    width: 240,
    height: 280,
    yaml: `font:
  - file: "fonts/materialdesignicons-webfont.ttf"
    id: icons_100
    size: 100
    bpp: 4
    glyphs:
      - "\\U000F0597"
      - "\\U000F14E4"

lvgl:
  pages:
    - id: weather_forecast
      widgets:
        - obj:
            align: CENTER
            width: 228
            height: 250
            pad_all: 10
            layout:
              pad_column: 0
              type: GRID
              grid_rows: [FR(48), FR(13), FR(13), FR(13), FR(13)]
              grid_columns: [FR(10), FR(40), FR(40), FR(10)]
            widgets:
              - label:
                  text: "\\U000F0597"
                  id: lbl_weather_forecast_condition_icon
                  text_font: icons_100
                  text_align: CENTER
                  grid_cell_row_pos: 0
                  grid_cell_column_pos: 0
                  grid_cell_column_span: 2
                  grid_cell_x_align: CENTER
                  grid_cell_y_align: START
              - label:
                  text: "Rainy"
                  id: lbl_weather_forecast_condition_name
                  text_font: montserrat_24
                  text_align: CENTER
                  grid_cell_row_pos: 0
                  grid_cell_column_pos: 2
                  grid_cell_column_span: 2
                  grid_cell_x_align: STRETCH
                  grid_cell_y_align: CENTER
              - label:
                  text: "Feels like:"
                  grid_cell_row_pos: 1
                  grid_cell_column_pos: 1
              - label:
                  text: "21.7 °C"
                  id: lbl_weather_forecast_tempap
                  text_align: RIGHT
                  grid_cell_row_pos: 1
                  grid_cell_column_pos: 2
                  grid_cell_x_align: STRETCH
              - label:
                  text: "Maximum:"
                  grid_cell_row_pos: 2
                  grid_cell_column_pos: 1
              - label:
                  text: "21.9 °C"
                  id: lbl_weather_forecast_temphi
                  text_align: RIGHT
                  grid_cell_row_pos: 2
                  grid_cell_column_pos: 2
                  grid_cell_x_align: STRETCH
              - label:
                  text: "Minimum:"
                  grid_cell_row_pos: 3
                  grid_cell_column_pos: 1
              - label:
                  text: "15.3 °C"
                  id: lbl_weather_forecast_templo
                  text_align: RIGHT
                  grid_cell_row_pos: 3
                  grid_cell_column_pos: 2
                  grid_cell_x_align: STRETCH
              - label:
                  text: "Now:"
                  grid_cell_row_pos: 4
                  grid_cell_column_pos: 1
              - label:
                  text: "22.9 °C"
                  id: lbl_weather_outdnoor_now
                  text_align: RIGHT
                  grid_cell_row_pos: 4
                  grid_cell_column_pos: 2
                  grid_cell_x_align: STRETCH
`
  },
  {
    id: 'thermostat',
    label: 'Termostat (półokrągły arc + spinbox)',
    width: 320,
    height: 240,
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: thermostat_page
      bg_color: 0x0f172a
      pad_all: 12
      widgets:
        - label:
            id: title_lbl
            text: "SALON · TERMOSTAT"
            align: TOP_MID
            y: 2
            text_color: 0x94a3b8
            text_font: montserrat_14
        - arc:
            id: temp_arc
            align: CENTER
            y: -14
            width: 220
            height: 110
            start_angle: 180
            end_angle: 360
            min_value: 15
            max_value: 30
            value: 22
            arc_width: 16
            arc_color: 0x1e293b
            indicator:
              arc_color: 0xf97316
              arc_width: 16
            knob:
              bg_color: 0xffffff
            widgets:
              - label:
                  text: "22.5°C"
                  align: BOTTOM_MID
                  y: -12
                  text_color: 0xf8fafc
                  text_font: montserrat_32
        - obj:
            align: BOTTOM_MID
            width: 100%
            height: 62
            bg_color: 0x1e293b
            radius: 12
            pad_all: 8
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - spinbox:
                  id: target_spinbox
                  width: 112
                  height: 40
                  value: 225
                  digits: 3
                  decimal_places: 1
                  selected_digit: 1
                  bg_color: 0x0f172a
                  border_color: 0x334155
                  text_color: 0x38bdf8
              - label:
                  text: "Grzanie"
                  text_color: 0xe2e8f0
                  text_font: montserrat_14
              - switch:
                  id: heat_switch
                  state:
                    checked: true
                  indicator:
                    checked:
                      bg_color: 0x22c55e
`
  },
  {
    id: 'meter_round',
    label: 'Miernik + Zegar (meter 240×240)',
    width: 240,
    height: 240,
    yaml: `lvgl:
  bg_color: 0x0b1016
  pages:
    - id: gauge_page
      bg_color: 0x0b1016
      widgets:
        - meter:
            id: speed_meter
            align: CENTER
            width: 224
            height: 224
            bg_color: 0x131a24
            border_color: 0x2b3648
            border_width: 2
            text_color: 0xcbd5e1
            scales:
              - range_from: 0
                range_to: 100
                angle_range: 270
                rotation: 135
                ticks:
                  count: 41
                  width: 2
                  length: 8
                  color: 0x475569
                  major:
                    stride: 8
                    width: 3
                    length: 14
                    color: 0xf8fafc
                    label_gap: 12
                indicators:
                  - tick_style:
                      start_value: 0
                      end_value: 60
                      color_start: 0x22c55e
                      color_end: 0xeab308
                      width: 6
                  - tick_style:
                      start_value: 60
                      end_value: 100
                      color_start: 0xeab308
                      color_end: 0xef4444
                      width: 6
                  - line:
                      value: 68
                      width: 4
                      color: 0xf97316
                      r_mod: -14
                      rounded: true
        - label:
            text: "68%"
            align: BOTTOM_MID
            y: -30
            text_color: 0xf8fafc
            text_font: montserrat_22
        - label:
            text: "MOC"
            align: BOTTOM_MID
            y: -12
            text_color: 0x94a3b8
            text_font: montserrat_12
`
  },
  {
    id: 'grid_flex',
    label: 'Dashboard GRID [CONTENT, FR(1)] + FLEX WRAP',
    width: 480,
    height: 320,
    yaml: `lvgl:
  bg_color: 0x0d1117
  pages:
    - id: dashboard_page
      bg_color: 0x0d1117
      pad_all: 10
      layout:
        type: GRID
        grid_columns: [FR(1), FR(1)]
        grid_rows: [CONTENT, FR(1), CONTENT]
        grid_cell_x_align: STRETCH
        grid_cell_y_align: STRETCH
        pad_row: 10
        pad_column: 10
      widgets:
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 0
            grid_cell_column_span: 2
            height: 40
            bg_color: 0x161b22
            border_color: 0x30363d
            border_width: 1
            border_side: BOTTOM
            radius: 8
            pad_left: 12
            pad_right: 12
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - label:
                  text: "Dom Inteligentny · Parter"
                  text_color: 0xf0f6fc
                  text_font: montserrat_16
              - label:
                  text: "14:32"
                  text_color: 0x58a6ff
                  text_font: montserrat_16
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 1
            bg_color: 0x161b22
            border_color: 0x30363d
            border_width: 1
            radius: 10
            pad_all: 12
            layout:
              type: FLEX
              flex_flow: COLUMN
              flex_align_main: SPACE_BETWEEN
            widgets:
              - label:
                  text: "Klimat"
                  text_color: 0x8b949e
                  text_font: montserrat_14
              - label:
                  text: "21.8°C"
                  text_color: 0x3fb950
                  text_font: montserrat_32
              - bar:
                  width: 100%
                  height: 12
                  value: 54
                  bg_color: 0x21262d
                  indicator:
                    bg_color: 0x3fb950
                    bg_grad_color: 0x58a6ff
                    bg_grad_dir: HOR
              - label:
                  text: "Wilgotność: 54%"
                  text_color: 0xc9d1d9
                  text_font: montserrat_14
        - obj:
            grid_cell_column_pos: 1
            grid_cell_row_pos: 1
            bg_color: 0x161b22
            border_color: 0x30363d
            border_width: 1
            radius: 10
            pad_all: 10
            layout:
              type: FLEX
              flex_flow: ROW_WRAP
              flex_align_main: START
              flex_align_cross: START
              pad_row: 8
              pad_column: 8
            widgets:
              - button:
                  width: 96
                  height: 52
                  bg_color: 0x238636
                  radius: 8
                  widgets:
                    - label:
                        text: "Salon"
              - button:
                  width: 96
                  height: 52
                  bg_color: 0x1f6feb
                  radius: 8
                  widgets:
                    - label:
                        text: "Kuchnia"
              - button:
                  width: 96
                  height: 52
                  bg_color: 0x30363d
                  radius: 8
                  widgets:
                    - label:
                        text: "Brama"
              - button:
                  width: 96
                  height: 52
                  bg_color: 0x8957e5
                  radius: 8
                  widgets:
                    - label:
                        text: "Scena Noc"
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 2
            grid_cell_column_span: 2
            height: 44
            bg_color: 0x161b22
            radius: 8
            pad_left: 14
            pad_right: 14
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - label:
                  text: "Jasność ekranu"
                  text_color: 0xc9d1d9
                  text_font: montserrat_14
              - slider:
                  width: 220
                  height: 14
                  value: 75
                  indicator:
                    bg_color: 0x58a6ff
              - led:
                  color: 0x3fb950
                  width: 18
                  height: 18
`
  },
  {
    id: 'tabview_controls',
    label: 'Zakładki Tabview + Buttonmatrix + QR',
    width: 480,
    height: 320,
    yaml: `lvgl:
  bg_color: 0x111827
  pages:
    - id: tabs_page
      bg_color: 0x111827
      widgets:
        - tabview:
            id: main_tabs
            width: 100%
            height: 100%
            position: TOP
            size: 42
            bg_color: 0x111827
            text_color: 0xf1f5f9
            tabs:
              - id: tab_pad
                name: "Klawiatura"
                widgets:
                  - buttonmatrix:
                      align: CENTER
                      width: 92%
                      height: 86%
                      bg_opa: TRANSP
                      pad_row: 8
                      pad_column: 8
                      items:
                        bg_color: 0x1f2937
                        text_color: 0xf9fafb
                        border_color: 0x374151
                        radius: 8
                      rows:
                        - buttons:
                            - text: "1"
                            - text: "2"
                            - text: "3"
                        - buttons:
                            - text: "4"
                            - text: "5"
                            - text: "6"
                        - buttons:
                            - text: "7"
                            - text: "8"
                            - text: "9"
                        - buttons:
                            - text: "Anuluj"
                            - text: "0"
                            - text: "OK"
              - id: tab_status
                name: "Status"
                widgets:
                  - spinner:
                      align: LEFT_MID
                      x: 42
                      width: 64
                      height: 64
                      spin_time: "2s"
                      arc_length: 90
                      indicator:
                        arc_color: 0x38bdf8
                  - roller:
                      align: CENTER
                      width: 140
                      height: 130
                      visible_row_count: 3
                      selected: 1
                      bg_color: 0x1f2937
                      text_color: 0xf1f5f9
                      options:
                        - "Auto"
                        - "Komfort"
                        - "Eko"
                        - "Urlop"
                  - qrcode:
                      align: RIGHT_MID
                      x: -28
                      size: 116
                      text: "https://esphome.io/components/lvgl/"
                      dark_color: 0x0f172a
                      light_color: 0xf8fafc
`
  }
];

const INITIAL_RUNTIME: EmulatorRuntimeState = {
  values: {},
  checked: {},
  selected: {},
  activeTab: {},
  activeTile: {},
  pressedKey: null,
  animTimeMs: 0,
};

// Interaktywny emulator ekranu ESPHome LVGL (Canvas 2D) z opcją przełączenia na surowy
// silnik WASM LVGL v9. Renderuje wszystkie 22 widgety ESPHome (w tym arc z kątami/indicator/knob,
// meter z wieloma skalami i gradientowym tick_style, buttonmatrix, tabview, tileview, qrcode,
// spinner, polskie znaki i ikony MDI/Material, FLEX/GRID, theme, top_layer) oraz obsługuje dotyk.
export const RealLvglPreview: React.FC = () => {
  const { displaySize, previewScale, config, currentPageId, setCurrentPage, loadConfig, setDisplaySize, setRawEsphomeYaml } = useEditorStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitsRef = useRef<HitRegion[]>([]);
  const draggingRef = useRef<HitRegion | null>(null);

  const [engine, setEngine] = useState<EngineMode>('emulator');
  const [showBezel, setShowBezel] = useState(true);
  const [roundMask, setRoundMask] = useState(false);
  const [inspectorOn, setInspectorOn] = useState(false);
  const [runtime, setRuntime] = useState<EmulatorRuntimeState>(INITIAL_RUNTIME);
  const [hoverInfo, setHoverInfo] = useState<{ px: number; py: number; hit: HitRegion | null } | null>(null);
  const [widgetCount, setWidgetCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [skippedTypes, setSkippedTypes] = useState<string[]>([]);
  const [rendering, setRendering] = useState(false);
  const [fontTick, setFontTick] = useState(0);
  const [assetTick, setAssetTick] = useState(0);

  const scaleFactor = previewScale / 100;
  const pages = config.pages || [];
  const currentPageIndex = pages.findIndex(p => p.id === currentPageId);
  const currentPage = pages[currentPageIndex] || pages[0];
  const rawBg = currentPage?.bg_color !== undefined
    ? currentPage.bg_color
    : (config.bg_color !== undefined ? config.bg_color : config.disp_bg_color);
  const bgColor = rawBg !== undefined ? parseHexColor(rawBg, config.colors) : '#ffffff';

  // Auto-enable round mask hint when display is 240x240 (GC9A01)
  useEffect(() => {
    if (displaySize.width === 240 && displaySize.height === 240) {
      setRoundMask(true);
    } else if (displaySize.width !== displaySize.height) {
      setRoundMask(false);
    }
  }, [displaySize.width, displaySize.height]);

  // Re-render automatically once async web fonts (Google Fonts / Montserrat / Material / MDI / FA / local TTF) finish loading
  useEffect(() => {
    const fonts = (document as any).fonts;
    if (!fonts) return;
    let alive = true;
    const bump = () => { if (alive) setFontTick((t) => t + 1); };
    if (fonts.ready) fonts.ready.then(bump);
    if (typeof fonts.addEventListener === 'function') {
      fonts.addEventListener('loadingdone', bump);
    }
    return () => {
      alive = false;
      if (typeof fonts.removeEventListener === 'function') {
        fonts.removeEventListener('loadingdone', bump);
      }
    };
  }, [config.fonts, currentPageId]);

  // Render in Emulator (Canvas 2D) mode
  useEffect(() => {
    if (engine !== 'emulator') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = displaySize.width;
    canvas.height = displaySize.height;
    setError(null);
    setSkippedTypes([]);

    let rafId = 0;
    let alive = true;
    const startTs = performance.now();

    const drawFrame = (nowTs: number) => {
      if (!alive) return;
      const frame = renderEmulatedScreen(
        ctx,
        displaySize.width,
        displaySize.height,
        config,
        currentPageId,
        { ...runtime, animTimeMs: nowTs - startTs },
        { onAssetLoaded: () => { if (alive) setAssetTick((t) => t + 1); } }
      );
      hitsRef.current = frame.hits;
      setWidgetCount(frame.widgetCount);

      // Draw inspector highlight box if active
      if (inspectorOn && hoverInfo?.hit) {
        const h = hoverInfo.hit;
        ctx.save();
        ctx.strokeStyle = '#61dafb';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(h.x + 0.5, h.y + 0.5, Math.max(1, h.w - 1), Math.max(1, h.h - 1));
        ctx.restore();
      }

      if (frame.hasAnimations) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame(startTs);
    return () => {
      alive = false;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [engine, config, currentPageId, displaySize.width, displaySize.height, runtime, inspectorOn, hoverInfo, fontTick, assetTick]);

  // Render in WASM LVGL v9 mode
  useEffect(() => {
    if (engine !== 'wasm') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setRendering(true);
      const scene = serializePageForPreview(config, currentPageId, {
        width: displaySize.width,
        height: displaySize.height,
      });
      setSkippedTypes(scene.skippedTypes || []);
      setWidgetCount(scene.widgets.length);
      renderLvglScene(displaySize.width, displaySize.height, scene)
        .then((rgba) => {
          if (cancelled) return;
          setError(null);
          const canvas = canvasRef.current;
          if (!canvas) return;
          canvas.width = displaySize.width;
          canvas.height = displaySize.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const imageData = new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, displaySize.width, displaySize.height);
          ctx.putImageData(imageData, 0, 0);
        })
        .catch((err) => {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          if (!cancelled) setRendering(false);
        });
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [engine, config, currentPageId, displaySize.width, displaySize.height]);

  const executePageAction = useCallback((then: any) => {
    if (!then) return;
    const actions = Array.isArray(then) ? then : [then];
    for (const action of actions) {
      if (!action || typeof action !== 'object') continue;
      if ('lvgl.page.show' in action) {
        const target = action['lvgl.page.show'];
        if (target && pages.find((p) => p.id === target)) setCurrentPage(target);
      } else if ('lvgl.page.next' in action && currentPageIndex < pages.length - 1) {
        setCurrentPage(pages[currentPageIndex + 1].id);
      } else if ('lvgl.page.previous' in action && currentPageIndex > 0) {
        setCurrentPage(pages[currentPageIndex - 1].id);
      }
    }
  }, [pages, currentPageIndex, setCurrentPage]);

  const clientToDevicePx = (e: React.MouseEvent<HTMLCanvasElement>): { px: number; py: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { px: 0, py: 0 };
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * displaySize.width;
    const py = ((e.clientY - rect.top) / rect.height) * displaySize.height;
    return { px, py };
  };

  const findTopHit = (px: number, py: number, preferInteractive: boolean): HitRegion | null => {
    const hits = hitsRef.current;
    const interactiveTypes = new Set(['button', 'slider', 'switch', 'checkbox', 'arc', 'dropdown', 'roller', 'buttonmatrix', 'tabview', 'tileview']);
    if (preferInteractive) {
      for (let i = hits.length - 1; i >= 0; i--) {
        const h = hits[i];
        if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) {
          if (h.subKind || interactiveTypes.has(h.widget.type)) return h;
        }
      }
    }
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) return h;
    }
    return null;
  };

  const updateRangeFromPointer = (hit: HitRegion, px: number, py: number) => {
    const w = hit.widget as any;
    const minV = typeof w.min_value === 'number' ? w.min_value : 0;
    const maxV = typeof w.max_value === 'number' ? w.max_value : 100;
    if (hit.widget.type === 'slider') {
      const isVertical = hit.h > hit.w * 1.4;
      const ratio = isVertical
        ? 1 - (py - hit.y) / Math.max(1, hit.h)
        : (px - hit.x) / Math.max(1, hit.w);
      const clamped = Math.max(0, Math.min(1, ratio));
      const val = Math.round(minV + clamped * (maxV - minV));
      setRuntime((prev) => ({ ...prev, values: { ...prev.values, [hit.key]: val } }));
    } else if (hit.widget.type === 'arc' && w.adjustable !== false) {
      const rot = typeof w.rotation === 'number' ? w.rotation : 0;
      const startDegRaw = (typeof w.start_angle === 'number' ? w.start_angle : 135) + rot;
      const endDegRaw = (typeof w.end_angle === 'number' ? w.end_angle : 45) + rot;
      const startDeg = ((startDegRaw % 360) + 360) % 360;
      const endDeg = ((endDegRaw % 360) + 360) % 360;
      const sweep = ((endDeg - startDeg) % 360 + 360) % 360 || 360;
      const strokeW = typeof w.arc_width === 'number' ? w.arc_width : 10;
      const { cx, cy } = computeArcGeometry({ x: hit.x, y: hit.y, w: hit.w, h: hit.h }, startDegRaw, sweep, strokeW);
      let deg = (Math.atan2(py - cy, px - cx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      const rel = ((deg - startDeg) % 360 + 360) % 360;
      const ratio = rel <= sweep ? rel / sweep : (rel - sweep < (360 - sweep) / 2 ? 1 : 0);
      const val = Math.round(minV + Math.max(0, Math.min(1, ratio)) * (maxV - minV));
      setRuntime((prev) => ({ ...prev, values: { ...prev.values, [hit.key]: val } }));
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (engine !== 'emulator') return;
    const { px, py } = clientToDevicePx(e);
    const hit = findTopHit(px, py, true);
    if (!hit) return;

    if (hit.subKind === 'tab' && hit.subIndex !== undefined) {
      const parentKey = hit.key.split(':tab:')[0];
      setRuntime((prev) => ({ ...prev, activeTab: { ...prev.activeTab, [parentKey]: hit.subIndex! } }));
      return;
    }
    if (hit.subKind === 'tile' && hit.subIndex !== undefined) {
      const parentKey = hit.key.split(':tile:')[0];
      setRuntime((prev) => ({ ...prev, activeTile: { ...prev.activeTile, [parentKey]: hit.subIndex! } }));
      return;
    }
    if (hit.subKind === 'matrix_btn') {
      const bm = hit.widget as any;
      const btn = hit.subPayload;
      const ctrl = btn?.control;
      const isCheckable = Boolean(
        bm.one_checked ||
        (ctrl && typeof ctrl === 'object' && (ctrl.checkable || ctrl.checked)) ||
        (typeof ctrl === 'string' && /checkable|checked/i.test(ctrl))
      );
      setRuntime((prev) => {
        const nextChecked = { ...prev.checked };
        if (isCheckable) {
          const prefix = `${hit.key.split(':bm:')[0]}:bm:`;
          if (bm.one_checked) {
            const totalBtns = (bm.rows || []).reduce((n: number, r: any) => n + (r?.buttons?.length || 0), 0);
            for (let i = 0; i < totalBtns; i++) nextChecked[`${prefix}${i}`] = false;
            nextChecked[hit.key] = true;
          } else {
            const cur = hit.key in prev.checked ? prev.checked[hit.key] : Boolean(ctrl && typeof ctrl === 'object' && ctrl.checked);
            nextChecked[hit.key] = !cur;
          }
        }
        return { ...prev, pressedKey: hit.key, checked: nextChecked };
      });
      const then = btn?.on_press?.then ?? btn?.on_click?.then ?? btn?.on_press;
      if (then) executePageAction(then);
      return;
    }

    const w = hit.widget as any;
    if (hit.widget.type === 'button') {
      setRuntime((prev) => ({ ...prev, pressedKey: hit.key }));
      const then = w.on_click?.then ?? w.on_press?.then ?? w.on_click ?? w.on_press;
      if (then) executePageAction(then);
    } else if (hit.widget.type === 'switch' || hit.widget.type === 'checkbox') {
      setRuntime((prev) => {
        const cur = hit.key in prev.checked ? prev.checked[hit.key] : isWidgetInitiallyChecked(w);
        return { ...prev, checked: { ...prev.checked, [hit.key]: !cur } };
      });
    } else if (hit.widget.type === 'slider' || hit.widget.type === 'arc') {
      draggingRef.current = hit;
      updateRangeFromPointer(hit, px, py);
    } else if (hit.widget.type === 'dropdown' || hit.widget.type === 'roller') {
      const opts = Array.isArray(w.options) ? w.options : String(w.options || '').split('\n').filter(Boolean);
      if (opts.length > 1) {
        setRuntime((prev) => {
          const cur = hit.key in prev.selected ? prev.selected[hit.key] : (w.selected || 0);
          return { ...prev, selected: { ...prev.selected, [hit.key]: (cur + 1) % opts.length } };
        });
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (engine !== 'emulator') return;
    const { px, py } = clientToDevicePx(e);
    if (draggingRef.current) {
      updateRangeFromPointer(draggingRef.current, px, py);
    }
    if (inspectorOn) {
      const hit = findTopHit(px, py, false);
      setHoverInfo({ px: Math.round(px), py: Math.round(py), hit });
    }
  };

  const handleMouseUp = () => {
    draggingRef.current = null;
    if (runtime.pressedKey !== null) {
      setRuntime((prev) => ({ ...prev, pressedKey: null }));
    }
  };

  const handleDownloadScreenshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `lvgl-${currentPageId || 'screen'}-${displaySize.width}x${displaySize.height}.png`;
    a.click();
  };

  const handleLoadExample = (exampleId: string) => {
    const ex = OFFICIAL_ESPHOME_EXAMPLES.find((e) => e.id === exampleId);
    if (!ex) return;
    try {
      const parsed = parseFullESPHomeFile(ex.yaml);
      setRawEsphomeYaml(null);
      setDisplaySize({ width: ex.width, height: ex.height });
      loadConfig(parsed.lvglConfig);
      setRuntime(INITIAL_RUNTIME);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#1b1d21',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      {/* Emulator header strip */}
      <div style={{
        flexShrink: 0,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        padding: '6px 12px',
        backgroundColor: '#202226',
        borderBottom: '1px solid #333',
        fontSize: '12px',
        color: '#ddd'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{
            display: 'inline-flex',
            backgroundColor: '#141619',
            border: '1px solid #3c3c3c',
            borderRadius: '5px',
            padding: '2px',
            gap: '2px'
          }}>
            <button
              onClick={() => setEngine('emulator')}
              style={{
                backgroundColor: engine === 'emulator' ? '#007acc' : 'transparent',
                color: engine === 'emulator' ? '#fff' : '#aaa',
                border: 'none',
                borderRadius: '3px',
                padding: '3px 9px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: engine === 'emulator' ? 600 : 400
              }}
              title="Pełny emulator ekranu ESPHome LVGL (wszystkie widgety, czcionki, ikony, dotyk, FLEX/GRID)"
            >
              Emulator ESPHome
            </button>
            <button
              onClick={() => setEngine('wasm')}
              style={{
                backgroundColor: engine === 'wasm' ? '#007acc' : 'transparent',
                color: engine === 'wasm' ? '#fff' : '#aaa',
                border: 'none',
                borderRadius: '3px',
                padding: '3px 9px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: engine === 'wasm' ? 600 : 400
              }}
              title="Surowy silnik LVGL v9 WebAssembly (ograniczony zestaw widgetów i czcionek)"
            >
              WASM LVGL v9
            </button>
          </div>

          <span style={{ color: '#ccc', fontVariantNumeric: 'tabular-nums' }}>
            {displaySize.width} × {displaySize.height} px ({previewScale}%) · {widgetCount} elem.
          </span>
          {rendering && <span style={{ color: '#61dafb' }}>renderowanie…</span>}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {pages.length > 1 && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <button
                className="tb-btn"
                disabled={currentPageIndex <= 0}
                onClick={() => currentPageIndex > 0 && setCurrentPage(pages[currentPageIndex - 1].id)}
                title="Poprzednia strona"
                style={{ padding: '4px 7px' }}
              >
                ‹
              </button>
              <span style={{ color: '#61dafb', fontWeight: 600, padding: '0 4px' }}>
                {currentPage?.id || 'main'} ({currentPageIndex + 1}/{pages.length})
              </span>
              <button
                className="tb-btn"
                disabled={currentPageIndex >= pages.length - 1}
                onClick={() => currentPageIndex < pages.length - 1 && setCurrentPage(pages[currentPageIndex + 1].id)}
                title="Następna strona"
                style={{ padding: '4px 7px' }}
              >
                ›
              </button>
            </div>
          )}

          <select
            className="tb-select"
            value=""
            onChange={(e) => {
              if (e.target.value) handleLoadExample(e.target.value);
            }}
            title="Załaduj oficjalny przykład ESPHome LVGL (esphome.io/components/lvgl/)"
            style={{ maxWidth: '175px' }}
          >
            <option value="">Przykłady ESPHome…</option>
            {OFFICIAL_ESPHOME_EXAMPLES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.label}
              </option>
            ))}
          </select>

          <button
            className={showBezel ? 'tb-btn tb-btn-active' : 'tb-btn'}
            onClick={() => setShowBezel(!showBezel)}
            title="Pokaż/ukryj realistyczną ramkę wyświetlacza"
          >
            Ramka
          </button>
          <button
            className={roundMask ? 'tb-btn tb-btn-active' : 'tb-btn'}
            onClick={() => setRoundMask(!roundMask)}
            title="Maska okrągłego ekranu (np. GC9A01 240×240 / 480×480)"
          >
            Okrągły
          </button>
          {engine === 'emulator' && (
            <>
              <button
                className={inspectorOn ? 'tb-btn tb-btn-active' : 'tb-btn'}
                onClick={() => { setInspectorOn(!inspectorOn); setHoverInfo(null); }}
                title="Inspektor pikseli i ramek widgetów po najechaniu kursorem"
              >
                Inspektor
              </button>
              <button
                className="tb-btn"
                onClick={() => setRuntime(INITIAL_RUNTIME)}
                title="Przywróć wartości przełączników/suwaków/zakładek do stanu z YAML"
              >
                Resetuj stan
              </button>
            </>
          )}
          <button
            className="tb-btn"
            onClick={handleDownloadScreenshot}
            title="Zapisz zrzut ekranu urządzenia jako PNG (1:1)"
          >
            PNG
          </button>
        </div>
      </div>

      {/* Scrollable centered device stage */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'auto',
          padding: '24px'
        }}
      >
        <div
          style={{
            margin: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}
        >
          {/* Optional realistic hardware bezel */}
          <div
            style={{
              padding: showBezel ? '16px' : '0',
              borderRadius: roundMask ? '50%' : (showBezel ? '18px' : '0'),
              background: showBezel
                ? 'linear-gradient(145deg, #2b2f36 0%, #14161a 55%, #0c0d10 100%)'
                : 'transparent',
              border: showBezel ? '2px solid #3c424d' : 'none',
              boxShadow: showBezel
                ? '0 18px 46px rgba(0,0,0,0.68), inset 0 1px 0 rgba(255,255,255,0.12)'
                : 'none'
            }}
          >
            <div
              style={{
                width: displaySize.width * scaleFactor,
                height: displaySize.height * scaleFactor,
                position: 'relative',
                flexShrink: 0,
                borderRadius: roundMask ? '50%' : '4px',
                overflow: 'hidden',
                border: showBezel ? '1px solid #000' : '2px solid #444',
                boxShadow: showBezel ? 'inset 0 0 0 1px rgba(255,255,255,0.06)' : '0 4px 20px rgba(0,0,0,0.5)'
              }}
            >
              <canvas
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={() => { handleMouseUp(); setHoverInfo(null); }}
                style={{
                  width: displaySize.width,
                  height: displaySize.height,
                  backgroundColor: bgColor,
                  transform: `scale(${scaleFactor})`,
                  transformOrigin: 'top left',
                  imageRendering: previewScale >= 150 ? 'pixelated' : 'auto',
                  cursor: engine === 'emulator' ? (inspectorOn ? 'crosshair' : 'pointer') : 'default',
                  display: 'block'
                }}
              />
            </div>
          </div>

          {inspectorOn && hoverInfo && (
            <div style={{
              marginTop: '12px',
              padding: '5px 12px',
              borderRadius: '6px',
              backgroundColor: '#14171c',
              border: '1px solid #334155',
              fontSize: '12px',
              color: '#cbd5e1',
              fontFamily: 'monospace'
            }}>
              px: ({hoverInfo.px}, {hoverInfo.py})
              {hoverInfo.hit ? (
                <>
                  {' · '}
                  <strong style={{ color: '#61dafb' }}>{hoverInfo.hit.widget.type}</strong>
                  {hoverInfo.hit.widget.id ? ` #${hoverInfo.hit.widget.id}` : ''}
                  {` [${Math.round(hoverInfo.hit.x)}, ${Math.round(hoverInfo.hit.y)}, ${Math.round(hoverInfo.hit.w)}×${Math.round(hoverInfo.hit.h)}]`}
                </>
              ) : ' · tło ekranu'}
            </div>
          )}

          {error && (
            <div style={{
              marginTop: '14px',
              maxWidth: '520px',
              color: '#ff8080',
              fontSize: '13px',
              textAlign: 'center',
              backgroundColor: '#2c1a1a',
              border: '1px solid #663333',
              borderRadius: '6px',
              padding: '10px 14px'
            }}>
              Błąd renderowania podglądu: {error}
            </div>
          )}

          {engine === 'wasm' && skippedTypes.length > 0 && (
            <div style={{
              marginTop: '12px',
              maxWidth: '520px',
              color: '#f2b035',
              fontSize: '12px',
              textAlign: 'center',
              backgroundColor: '#2d2312',
              border: '1px solid #6b4e1f',
              borderRadius: '6px',
              padding: '7px 12px'
            }}>
              Pominięte przez silnik WASM (w pełni widoczne w trybie „Emulator ESPHome”): {skippedTypes.join(', ')}
            </div>
          )}

          <p style={{ marginTop: '12px', fontSize: '12px', color: '#8a929e', maxWidth: '540px', textAlign: 'center' }}>
            {engine === 'emulator'
              ? 'Interaktywny emulator ekranu ESPHome LVGL (1:1): klikaj przyciski, przełączniki, suwaki, łuki i zakładki jak na prawdziwym urządzeniu.'
              : 'Surowy silnik LVGL v9 WebAssembly (ograniczony do podstawowych widgetów i fontów Montserrat bez polskich znaków/ikon).'}
          </p>
        </div>
      </div>
    </div>
  );
};
