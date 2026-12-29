// Zamienia aktualne drzewo widgetów edytora (strona + style_definitions + fonts) na płaski
// JSON, który "silnik" wasm/interpreter.c potrafi zbudować jako prawdziwe obiekty LVGL.
//
// To NIE jest pełne odwzorowanie schematu `lvgl:` ESPHome — tylko właściwości i typy
// widgetów, które interpreter.c faktycznie obsługuje (patrz komentarz na górze tego pliku
// w wasm/interpreter.c). Widgety/właściwości spoza tej listy są pomijane po cichu (silently
// dropped) zamiast psuć cały podgląd — realny LVGL pokaże wtedy mniej niż CSS-owy podgląd w
// CanvasWidget.tsx, co jest jawnie udokumentowane jako znane ograniczenie v1.
import { LVGLConfig, Widget } from '../types/widgets';
import { getFontRegistry } from './fontRegistry';
import { parseHexColor, colorToRgb, parseOpacity } from './colorUtils';
import { normalizeStyleNames } from './yamlConverter';

const SUPPORTED_FONT_SIZES = [12, 14, 16, 20, 24, 28, 32, 36, 40, 48];

function nearestSupportedFontSize(px: number): number {
  return SUPPORTED_FONT_SIZES.reduce((best, size) =>
    Math.abs(size - px) < Math.abs(best - px) ? size : best, SUPPORTED_FONT_SIZES[0]);
}

function toHex(color: unknown): string | undefined {
  if (color === undefined || color === null) return undefined;
  if (typeof color === 'object' && color !== null && 'r' in (color as any)) {
    const rgb = colorToRgb(color as any); // "rgb(r, g, b)"
    const m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(rgb);
    if (!m) return undefined;
    const hex = (n: string) => Number(n).toString(16).padStart(2, '0');
    return `#${hex(m[1])}${hex(m[2])}${hex(m[3])}`;
  }
  // parseHexColor() prepends its own '#' and assumes none is already present (it just
  // pads+prefixes) - stripping a leading '#' here avoids a "##rrggbb" result for values
  // that (unlike the Color-object case above) already come pre-formatted with one.
  const str = typeof color === 'string' ? color.replace(/^#/, '') : color;
  return parseHexColor(str as string | number);
}

/** Te same typy, które wasm/interpreter.c potrafi zbudować. Reszta (spinner, image,
 * msgbox, spinbox, buttonmatrix w pełni...) jest na razie pomijana. */
const SUPPORTED_TYPES = new Set([
  'obj', 'label', 'button', 'bar', 'slider', 'switch', 'checkbox', 'arc', 'led',
  'dropdown', 'roller', 'textarea', 'line', 'meter',
]);

function numOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && !Number.isNaN(v) ? v : fallback;
}

/** `radial_offset`/`length` wskazówki miernika bywają procentami promienia tarczy
 * (np. `length: 96%`, spotykane w prawdziwych configach zegara analogowego) zamiast
 * pikseli - promień jest znany dopiero w interpreterze C (dopiero tam mamy faktyczny
 * rozmiar wyrenderowanego widgetu), więc TU tylko przepuszczamy wartość 1:1 (liczbę albo
 * string "NN%"), a konwersję procent->piksele robi `jnum_or_pct()` w interpreter.c. */
function passThroughLenOrPct(v: unknown): number | string | undefined {
  if (typeof v === 'number' && !Number.isNaN(v)) return v;
  if (typeof v === 'string' && /^-?\d+(\.\d+)?%$/.test(v.trim())) return v.trim();
  return undefined;
}

/** Uśrednia dwa kolory #rrggbb - używane do przybliżenia `tick_style` (gradient
 * color_start -> color_end wzdłuż łuku) jednym kolorem pośrednim, patrz komentarz
 * przy `case 'meter'`. */
function averageHex(a: string, b: string): string {
  const pa = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(a);
  const pb = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(b);
  if (!pa || !pb) return a;
  const mix = (i: number) => {
    const av = parseInt(pa[i], 16);
    const bv = parseInt(pb[i], 16);
    return Math.round((av + bv) / 2).toString(16).padStart(2, '0');
  };
  return `#${mix(1)}${mix(2)}${mix(3)}`;
}

export interface PreviewNode {
  type: string;
  x?: number; y?: number; width?: number; height?: number; align?: string;
  bg_color?: string; bg_opa?: number;
  text_color?: string;
  border_color?: string; border_width?: number;
  radius?: number;
  pad_all?: number; pad_top?: number; pad_right?: number; pad_bottom?: number; pad_left?: number;
  text_font?: number;
  text?: string;
  value?: number; min?: number; max?: number;
  checked?: boolean;
  options?: string;
  children?: PreviewNode[];
  points?: [number, number][];
  line_color?: string; line_width?: number; line_rounded?: boolean;
  /** v2: TABLICA skal (ESPHome `meter.scales[]` - jeden widget `meter` może mieć kilka
   * nakładających się na siebie "tarcz" o różnych zakresach/kątach, np. osobna skala do
   * cyferblatu zegara i osobna, "zagęszczona" skala tylko do policzenia kąta wskazówki -
   * patrz prawdziwe przykłady ESPHome z zegarem analogowym). v1 budował tylko `scales[0]`. */
  scales?: {
    range_from: number; range_to: number; angle_range: number; rotation: number;
    ticks?: {
      count: number; width: number; length: number; color: string;
      major?: { stride: number; width: number; length: number; color: string };
    };
    /** `line:` wskaźniki (wskazówki) tej skali - może być ich kilka (godzinowa+minutowa). */
    needles?: {
      width: number; color: string; value: number; rounded: boolean;
      r_mod?: number; radial_offset?: number | string; length?: number | string;
    }[];
    /** `arc:` wskaźniki - kolorowe sekcje tła tarczy (np. czerwona/zielona połówka manometru). */
    arcs?: { start_value: number; end_value: number; color: string; width: number }[];
    /** `tick_style:` wskaźnik - przebarwia podziałki w zakresie na gradient (uproszczone
     * tutaj do jednego koloru pośredniego, bo lv_scale nie ma gotowego gradientu wzdłuż łuku). */
    tick_style?: { start_value: number; end_value: number; color: string; width?: number }[];
  }[];
}

export interface PreviewScene {
  screen_bg_color?: string;
  widgets: PreviewNode[];
}

function mergedStyles(widget: Widget, config: LVGLConfig): Record<string, any> {
  if (!(widget as any).styles || !config.style_definitions) return {};
  const names = normalizeStyleNames((widget as any).styles);
  const merged: Record<string, any> = {};
  names.forEach(name => {
    const def = config.style_definitions?.find(s => s.id === name);
    if (def) Object.assign(merged, def);
  });
  return merged;
}

function serializeWidget(widget: Widget, config: LVGLConfig, fontRegistry: ReturnType<typeof getFontRegistry>): PreviewNode | null {
  if (!SUPPORTED_TYPES.has(widget.type)) return null;

  const styles = mergedStyles(widget, config);
  const w = widget as any;
  const node: PreviewNode = { type: widget.type };

  if (typeof w.x === 'number') node.x = w.x;
  if (typeof w.y === 'number') node.y = w.y;
  if (typeof w.width === 'number') node.width = w.width;
  if (typeof w.height === 'number') node.height = w.height;
  if (w.align) node.align = String(w.align).toUpperCase();

  const bg = w.bg_color ?? styles.bg_color;
  if (bg !== undefined) {
    node.bg_color = toHex(bg);
  }
  const opa = w.bg_opa ?? w.opacity ?? styles.bg_opa;
  if (opa !== undefined) {
    node.bg_opa = Math.round(parseOpacity(opa) * 255);
  }
  const textColor = w.text_color ?? styles.text_color;
  if (textColor !== undefined) node.text_color = toHex(textColor);

  const borderColor = w.border_color ?? styles.border_color;
  const borderWidth = w.border_width ?? styles.border_width;
  if (borderWidth !== undefined) {
    node.border_width = borderWidth;
    node.border_color = toHex(borderColor) ?? '#555555';
  }

  const radius = w.radius ?? styles.radius;
  if (radius !== undefined) node.radius = radius;

  const padAll = w.pad_all ?? styles.pad_all;
  if (padAll !== undefined) node.pad_all = padAll;
  (['top', 'right', 'bottom', 'left'] as const).forEach(side => {
    const key = `pad_${side}` as const;
    const value = w[key] ?? styles[key];
    if (value !== undefined) (node as any)[key] = value;
  });

  const fontId = w.text_font || styles.text_font;
  if (fontId) {
    const entry = fontRegistry.get(fontId);
    if (entry) node.text_font = nearestSupportedFontSize(entry.size);
  }

  switch (widget.type) {
    case 'label':
      node.text = w.text || '';
      break;
    case 'button': {
      const child = w.widgets?.[0];
      node.text = child && 'text' in child ? (child.text || 'BUTTON') : 'BUTTON';
      break;
    }
    case 'checkbox':
      node.text = w.text || '';
      node.checked = Boolean(w.checked);
      break;
    case 'switch':
      node.checked = Boolean(w.checked);
      break;
    case 'bar':
    case 'slider':
      node.min = w.min_value ?? 0;
      node.max = w.max_value ?? 100;
      node.value = w.value ?? 0;
      break;
    case 'arc':
      node.min = w.min_value ?? 0;
      node.max = w.max_value ?? 100;
      node.value = w.value ?? 0;
      break;
    case 'led': {
      node.checked = w.checked !== false;
      // LED koloru NIE trzyma w `bg_color`/`styles` jak inne widgety - ma własne,
      // dedykowane pole `color` (patrz LedWidget w types/widgets.ts, tak samo czyta je
      // CSS-owy podgląd w CanvasWidget.tsx) - bez tego interpreter.c zawsze dostawał
      // pusty node.bg_color i renderował diodę w domyślnym czerwonym kolorze,
      // niezależnie od tego, co użytkownik faktycznie skonfigurował.
      const ledColor = toHex(w.color);
      if (ledColor) node.bg_color = ledColor;
      break;
    }
    case 'dropdown':
    case 'roller':
      node.options = Array.isArray(w.options) ? w.options.join('\n') : (w.options || 'Opcja 1\nOpcja 2');
      break;
    case 'textarea':
      node.text = w.text || '';
      break;
    case 'line': {
      // Zgubiony case (błąd v1): parseWidget() w yamlConverter.ts poprawnie wypełnia
      // widget.points/line_color/line_width, ale ten switch nigdy ich nie przepisywał do
      // PreviewNode - w realnym podglądzie LVGL widget `line` wychodził jako pusty prostokąt
      // bez narysowanej linii (interpreter.c też nic z tym nie robił, patrz tam).
      if (Array.isArray(w.points) && w.points.length) {
        node.points = w.points.map((p: [number, number]) => [numOr(p?.[0], 0), numOr(p?.[1], 0)]);
      }
      node.line_color = toHex(w.line_color) ?? '#000000';
      node.line_width = numOr(w.line_width, 2);
      if (w.line_rounded !== undefined) node.line_rounded = Boolean(w.line_rounded);
      break;
    }
    case 'meter': {
      // interpreter.c buduje to przez lv_scale (LVGL v9 nie ma już lv_meter - ESPHome samo
      // tłumaczy `meter:` na lv_scale pod spodem). v2: WSZYSTKIE skale z `scales[]` (realne
      // configi nakładają kilka skal o różnych zakresach/kątach na ten sam widget, np. osobna
      // skala do cyferblatu zegara i osobna "zagęszczona" skala tylko do policzenia kąta
      // wskazówki godzinowej), WSZYSTKIE wskaźniki `line` (kilka wskazówek) i `arc` (kolorowe
      // sekcje tła, np. czerwona/zielona połówka manometru). `tick_style` (przebarwienie
      // podziałek gradientem) jest tu uproszczone do JEDNEGO koloru pośredniego i dorzucone
      // do tej samej listy `arcs` - lv_scale nie ma gotowego gradientu wzdłuż łuku, a jeden
      // kolorowy pasek w tym samym miejscu daje zbliżony efekt wizualny bez pisania
      // własnego rysowania pikseli.
      const scales = Array.isArray(w.scales) ? w.scales : [];
      const outScales = scales.map((scale: any) => {
        const s: any = {
          range_from: numOr(scale.range_from, 0),
          range_to: numOr(scale.range_to, 100),
          angle_range: numOr(scale.angle_range, 270),
          rotation: numOr(scale.rotation, 135),
        };
        const ticks = scale.ticks;
        if (ticks) {
          s.ticks = {
            count: numOr(ticks.count, 11),
            width: numOr(ticks.width, 1),
            length: numOr(ticks.length, 8),
            color: toHex(ticks.color) ?? '#000000',
          };
          if (ticks.major) {
            s.ticks.major = {
              stride: numOr(ticks.major.stride, 5),
              width: numOr(ticks.major.width, 2),
              length: numOr(ticks.major.length, 12),
              color: toHex(ticks.major.color) ?? '#000000',
            };
          }
        }
        const indicators = Array.isArray(scale.indicators) ? scale.indicators : [];
        const needles = indicators
          .filter((i: any) => i && i.line)
          .map((i: any) => {
            const line = i.line;
            const n: any = {
              width: numOr(line.width, 3),
              color: toHex(line.color) ?? '#000000',
              value: numOr(line.value, (s.range_from + s.range_to) / 2),
              rounded: line.rounded !== false,
            };
            // `radial_offset`/`length` (odcinek NIE od środka, typowy dla krótkich
            // wskazówek blisko brzegu tarczy) mają pierwszeństwo nad starszym `r_mod`
            // (cała wskazówka od środka) - patrz interpreter.c::add_needle. Oba pola mogą
            // być liczbą (px) albo procentem promienia (np. "96%").
            const radialOffset = passThroughLenOrPct(line.radial_offset);
            const length = passThroughLenOrPct(line.length);
            if (radialOffset !== undefined) n.radial_offset = radialOffset;
            if (length !== undefined) n.length = length;
            if (line.r_mod !== undefined) n.r_mod = numOr(line.r_mod, -10);
            if (n.radial_offset === undefined && n.length === undefined && n.r_mod === undefined) {
              n.r_mod = -10;
            }
            return n;
          });
        if (needles.length) s.needles = needles;

        const arcs = indicators
          .filter((i: any) => i && i.arc)
          .map((i: any) => ({
            start_value: numOr(i.arc.start_value, s.range_from),
            end_value: numOr(i.arc.end_value, s.range_to),
            color: toHex(i.arc.color) ?? '#0000ff',
            width: numOr(i.arc.width, 4),
          }));
        const tickStyles = indicators
          .filter((i: any) => i && i.tick_style)
          .map((i: any) => {
            const ts = i.tick_style;
            const startHex = toHex(ts.color_start) ?? '#0000ff';
            const endHex = toHex(ts.color_end) ?? startHex;
            return {
              start_value: numOr(ts.start_value, s.range_from),
              end_value: numOr(ts.end_value, s.range_to),
              color: averageHex(startHex, endHex),
              width: numOr(ts.width, 6),
            };
          });
        if (arcs.length || tickStyles.length) s.arcs = [...arcs, ...tickStyles];
        return s;
      });
      if (outScales.length) node.scales = outScales;
      break;
    }
  }

  if (widget.type === 'obj' && Array.isArray(w.widgets)) {
    const children = w.widgets
      .map((child: Widget) => serializeWidget(child, config, fontRegistry))
      .filter((n: PreviewNode | null): n is PreviewNode => n !== null);
    if (children.length) node.children = children;
  }

  return node;
}

export function serializePageForPreview(config: LVGLConfig, pageId: string): PreviewScene {
  const page = config.pages.find(p => p.id === pageId);
  const fontRegistry = getFontRegistry(config.fonts);
  const widgets = (page?.widgets || [])
    .map(widget => serializeWidget(widget, config, fontRegistry))
    .filter((n): n is PreviewNode => n !== null);

  return {
    screen_bg_color: toHex(config.bg_color) ?? '#ffffff',
    widgets,
  };
}
