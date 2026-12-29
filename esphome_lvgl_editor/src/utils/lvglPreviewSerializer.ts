// Zamienia aktualne drzewo widgetów edytora (strona + top_layer + theme + style_definitions + fonts + colors)
// na płaski JSON dla silnika wasm/interpreter.c (prawdziwy LVGL v9 w WebAssembly).
//
// Rozwiązuje wymiary procentowe ("100%", "50%"), układy FLEX/GRID na piksele, globalny
// `theme:`, nazwane kolory (`color:` / CSS), `radius: CIRCLE` (32767), `top_layer` oraz
// pomija ukryte widgety (`hidden: true`) — dzięki czemu istniejący plik WASM wiernie
// odwzorowuje prawdziwy ekran urządzenia bez potrzeby rekompilacji C.
import { LVGLConfig, Widget } from '../types/widgets';
import { getFontRegistry } from './fontRegistry';
import { parseHexColor, parseOpacity } from './colorUtils';
import { normalizeStyleNames } from './yamlConverter';
import { parseLayoutInfo, resolveDimPx } from './lvglLayout';
import { isWidgetInitiallyChecked, resolveRuntimePreviewText, resolveRuntimePreviewValue } from '../emulator/lvglEmulator';

const SUPPORTED_FONT_SIZES = [12, 14, 16, 20, 24, 28, 32, 36, 40, 48];

function nearestSupportedFontSize(px: number): number {
  return SUPPORTED_FONT_SIZES.reduce((best, size) =>
    Math.abs(size - px) < Math.abs(best - px) ? size : best, SUPPORTED_FONT_SIZES[0]);
}

function toHex(color: unknown, colorMap?: Record<string, string>): string | undefined {
  if (color === undefined || color === null || color === '') return undefined;
  const resolved = parseHexColor(color as any, colorMap);
  return resolved === 'transparent' ? undefined : resolved;
}

const SUPPORTED_TYPES = new Set([
  'obj', 'label', 'button', 'bar', 'slider', 'switch', 'checkbox', 'arc', 'led',
  'dropdown', 'roller', 'textarea', 'line', 'meter', 'spinbox', 'buttonmatrix',
]);

function numOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && !Number.isNaN(v) ? v : fallback;
}

function passThroughLenOrPct(v: unknown): number | string | undefined {
  if (typeof v === 'number' && !Number.isNaN(v)) return v;
  if (typeof v === 'string' && /^-?\d+(\.\d+)?%$/.test(v.trim())) return v.trim();
  return undefined;
}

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

function resolveRadiusNum(radius: unknown): number | undefined {
  if (radius === undefined || radius === null || radius === '') return undefined;
  if (typeof radius === 'number' && Number.isFinite(radius)) return Math.round(radius);
  if (typeof radius === 'string') {
    const up = radius.trim().toUpperCase();
    if (up === 'CIRCLE' || up === 'LV_RADIUS_CIRCLE') return 32767;
    const n = parseFloat(up);
    if (Number.isFinite(n)) return Math.round(n);
  }
  return undefined;
}

function resolveFontPx(fontId: string | undefined, fontRegistry: ReturnType<typeof getFontRegistry>): number | undefined {
  if (!fontId) return undefined;
  const entry = fontRegistry.get(fontId);
  if (entry) return nearestSupportedFontSize(entry.size);
  // Built-in ESPHome LVGL font names like montserrat_24, unscii_16, etc.
  const m = /(\d+)$/.exec(fontId.trim());
  if (m) return nearestSupportedFontSize(parseInt(m[1], 10));
  return undefined;
}

function resolveDimensionOpt(dim: unknown, parentDim: number): number | undefined {
  if (dim === undefined || dim === null || dim === '' || dim === 'SIZE_CONTENT') return undefined;
  if (typeof dim === 'number' && Number.isFinite(dim)) return Math.round(dim);
  if (typeof dim === 'string') {
    const t = dim.trim();
    if (t.endsWith('%')) {
      const pct = parseFloat(t.slice(0, -1));
      if (Number.isFinite(pct)) return Math.max(0, Math.round((pct / 100) * parentDim));
    }
    const n = parseFloat(t);
    if (Number.isFinite(n)) return Math.round(n);
  }
  return undefined;
}

/** Resolve LVGL grid track descriptors (FR(n), CONTENT, Npx, N%) into pixel sizes */
function resolveGridTracks(tracks: any[], totalPx: number, gapPx: number, countFallback: number): number[] {
  const list = tracks.length > 0 ? tracks : Array.from({ length: Math.max(1, countFallback) }, () => 'FR(1)');
  const totalGaps = Math.max(0, list.length - 1) * gapPx;
  const avail = Math.max(0, totalPx - totalGaps);
  let fixedSum = 0;
  let frSum = 0;
  const parsed = list.map((tr) => {
    if (typeof tr === 'number' && Number.isFinite(tr)) {
      fixedSum += tr;
      return { kind: 'px' as const, val: tr };
    }
    const s = String(tr ?? '').trim();
    const up = s.toUpperCase();
    const fr = /^FR\(\s*(\d+(?:\.\d+)?)\s*\)$/.exec(up);
    if (fr) {
      const v = parseFloat(fr[1]);
      frSum += v;
      return { kind: 'fr' as const, val: v };
    }
    if (s.endsWith('%')) {
      const px = (parseFloat(s.slice(0, -1)) / 100) * avail;
      fixedSum += px;
      return { kind: 'px' as const, val: px };
    }
    const n = parseFloat(s);
    if (Number.isFinite(n)) {
      fixedSum += n;
      return { kind: 'px' as const, val: n };
    }
    frSum += 1;
    return { kind: 'fr' as const, val: 1 };
  });
  const rem = Math.max(0, avail - fixedSum);
  return parsed.map((p) => (p.kind === 'px' ? p.val : (frSum > 0 ? (p.val / frSum) * rem : 0)));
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
  scales?: {
    range_from: number; range_to: number; angle_range: number; rotation: number;
    ticks?: {
      count: number; width: number; length: number; color: string;
      major?: { stride: number; width: number; length: number; color: string };
    };
    needles?: {
      width: number; color: string; value: number; rounded: boolean;
      r_mod?: number; radial_offset?: number | string; length?: number | string;
    }[];
    arcs?: { start_value: number; end_value: number; color: string; width: number }[];
    tick_style?: { start_value: number; end_value: number; color: string; width?: number }[];
  }[];
}

export interface PreviewScene {
  screen_bg_color?: string;
  widgets: PreviewNode[];
  skippedTypes?: string[];
}

function mergedStyles(widget: Widget, config: LVGLConfig): Record<string, any> {
  const merged: Record<string, any> = {};
  const themeForType = config.theme?.[widget.type];
  if (themeForType && typeof themeForType === 'object') {
    Object.assign(merged, themeForType);
  }
  if ((widget as any).styles && config.style_definitions) {
    const names = normalizeStyleNames((widget as any).styles);
    names.forEach(name => {
      const def = config.style_definitions?.find(s => s.id === name);
      if (def) Object.assign(merged, def);
    });
  }
  return merged;
}

function getPadSide(src: any, styles: any, side: 'top' | 'right' | 'bottom' | 'left'): number | undefined {
  const k = `pad_${side}`;
  const axis = (side === 'top' || side === 'bottom') ? 'pad_ver' : 'pad_hor';
  const val = src?.[k] ?? styles?.[k] ?? src?.[axis] ?? styles?.[axis] ?? src?.pad_all ?? styles?.pad_all;
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
}

function serializeChildrenWithLayout(
  children: Widget[],
  containerSource: any,
  containerStyles: Record<string, any>,
  innerW: number,
  innerH: number,
  config: LVGLConfig,
  fontRegistry: ReturnType<typeof getFontRegistry>,
  skipped: Set<string>,
  inherited?: { textColor?: string; textFont?: string }
): PreviewNode[] {
  const layout = parseLayoutInfo(containerSource, containerStyles);
  const visibleChildren = children.filter(c => !c.hidden);
  const flowChildren = layout.mode
    ? visibleChildren.filter(c => !(c as any).ignore_layout && !(c as any).floating)
    : visibleChildren;
  const floatingChildren = layout.mode
    ? visibleChildren.filter(c => Boolean((c as any).ignore_layout || (c as any).floating))
    : [];

  if (layout.mode === 'grid') {
    const colSizes = resolveGridTracks(layout.gridColsRaw || [], innerW, layout.columnGap, Math.max(1, flowChildren.length));
    const rowSizes = resolveGridTracks(layout.gridRowsRaw || [], innerH, layout.rowGap, Math.ceil(Math.max(1, flowChildren.length) / Math.max(1, colSizes.length)));
    const colOffsets: number[] = [];
    let cx = 0;
    for (const cw of colSizes) { colOffsets.push(cx); cx += cw + layout.columnGap; }
    const rowOffsets: number[] = [];
    let cy = 0;
    for (const rh of rowSizes) { rowOffsets.push(cy); cy += rh + layout.rowGap; }

    const gridNodes = flowChildren
      .map((child, idx) => {
        const cw = child as any;
        const colPos = typeof cw.grid_cell_column_pos === 'number' ? cw.grid_cell_column_pos : (idx % Math.max(1, colSizes.length));
        const rowPos = typeof cw.grid_cell_row_pos === 'number' ? cw.grid_cell_row_pos : Math.floor(idx / Math.max(1, colSizes.length));
        const colSpan = Math.max(1, Number(cw.grid_cell_column_span ?? 1));
        const rowSpan = Math.max(1, Number(cw.grid_cell_row_span ?? 1));
        let cellW = 0;
        for (let c = colPos; c < Math.min(colSizes.length, colPos + colSpan); c++) {
          cellW += colSizes[c] + (c > colPos ? layout.columnGap : 0);
        }
        let cellH = 0;
        for (let r = rowPos; r < Math.min(rowSizes.length, rowPos + rowSpan); r++) {
          cellH += rowSizes[r] + (r > rowPos ? layout.rowGap : 0);
        }
        const cellX = colOffsets[Math.min(colPos, Math.max(0, colOffsets.length - 1))] ?? 0;
        const cellY = rowOffsets[Math.min(rowPos, Math.max(0, rowOffsets.length - 1))] ?? 0;
        const xAlign = String(cw.grid_cell_x_align || layout.gridDefaultXAlign || 'START').toUpperCase();
        const yAlign = String(cw.grid_cell_y_align || layout.gridDefaultYAlign || 'START').toUpperCase();
        const node = serializeWidget(child, config, fontRegistry, Math.round(cellW), Math.round(cellH), skipped, inherited);
        if (!node) return null;
        node.x = Math.round(cellX);
        node.y = Math.round(cellY);
        delete node.align;
        if (node.width === undefined && xAlign === 'STRETCH' && cellW > 0) node.width = Math.round(cellW);
        if (node.height === undefined && yAlign === 'STRETCH' && cellH > 0) node.height = Math.round(cellH);
        return node;
      })
      .filter((n): n is PreviewNode => n !== null);
    const floatNodes = floatingChildren
      .map((child) => serializeWidget(child, config, fontRegistry, innerW, innerH, skipped, inherited))
      .filter((n): n is PreviewNode => n !== null);
    return [...gridNodes, ...floatNodes];
  }

  if (layout.mode === 'flex') {
    const isCol = layout.flexDirection === 'column' || layout.flexDirection === 'column-reverse';
    const gap = isCol ? layout.rowGap : layout.columnGap;
    const totalGap = Math.max(0, flowChildren.length - 1) * gap;
    const totalGrow = flowChildren.reduce((s, c) => s + (typeof (c as any).flex_grow === 'number' ? (c as any).flex_grow : 0), 0);

    // Pre-pass to measure explicit sizes along main axis
    const items = flowChildren.map((child) => {
      const cStyles = mergedStyles(child, config);
      const rawW = child.width ?? cStyles.width;
      const rawH = child.height ?? cStyles.height;
      const grow = typeof (child as any).flex_grow === 'number' ? (child as any).flex_grow : 0;
      const defMain = isCol ? 36 : Math.max(40, Math.floor((innerW - totalGap) / Math.max(1, flowChildren.length)));
      const mainPx = grow > 0 ? 0 : resolveDimPx(isCol ? rawH : rawW, isCol ? innerH : innerW, defMain);
      return { child, grow, mainPx };
    });
    const usedMain = items.reduce((s, it) => s + it.mainPx, 0) + totalGap;
    const remMain = Math.max(0, (isCol ? innerH : innerW) - usedMain);

    let cursor = 0;
    const totalPlaced = items.reduce((s, it) => s + (it.grow > 0 && totalGrow > 0 ? (it.grow / totalGrow) * remMain : it.mainPx), 0) + totalGap;
    const freeSpace = Math.max(0, (isCol ? innerH : innerW) - totalPlaced);
    let stepGap = gap;
    if (layout.justifyContent === 'center') cursor = freeSpace / 2;
    else if (layout.justifyContent === 'flex-end') cursor = freeSpace;
    else if (layout.justifyContent === 'space-between' && items.length > 1) stepGap = gap + freeSpace / (items.length - 1);
    else if (layout.justifyContent === 'space-evenly') { stepGap = gap + freeSpace / (items.length + 1); cursor = freeSpace / (items.length + 1); }
    else if (layout.justifyContent === 'space-around' && items.length > 0) { const s = freeSpace / items.length; cursor = s / 2; stepGap = gap + s; }

    const flexNodes = items
      .map((it) => {
        const mainSize = Math.round(it.grow > 0 && totalGrow > 0 ? (it.grow / totalGrow) * remMain : it.mainPx);
        const slotW = isCol ? innerW : mainSize;
        const slotH = isCol ? mainSize : innerH;
        const node = serializeWidget(it.child, config, fontRegistry, slotW, slotH, skipped, inherited);
        if (!node) return null;
        if (isCol) {
          node.y = Math.round(cursor);
          if (layout.alignItems === 'center') {
            node.x = Math.round(Math.max(0, (innerW - (node.width ?? slotW)) / 2));
          } else if (layout.alignItems === 'flex-end') {
            node.x = Math.round(Math.max(0, innerW - (node.width ?? slotW)));
          } else {
            node.x = 0;
          }
          if (it.grow > 0) node.height = mainSize;
        } else {
          node.x = Math.round(cursor);
          if (layout.alignItems === 'center') {
            node.y = Math.round(Math.max(0, (innerH - (node.height ?? slotH)) / 2));
          } else if (layout.alignItems === 'flex-end') {
            node.y = Math.round(Math.max(0, innerH - (node.height ?? slotH)));
          } else {
            node.y = 0;
          }
          if (it.grow > 0) node.width = mainSize;
        }
        delete node.align;
        cursor += mainSize + stepGap;
        return node;
      })
      .filter((n): n is PreviewNode => n !== null);
    const floatNodes = floatingChildren
      .map((child) => serializeWidget(child, config, fontRegistry, innerW, innerH, skipped, inherited))
      .filter((n): n is PreviewNode => n !== null);
    return [...flexNodes, ...floatNodes];
  }

  return visibleChildren
    .map((child) => serializeWidget(child, config, fontRegistry, innerW, innerH, skipped, inherited))
    .filter((n): n is PreviewNode => n !== null);
}

function serializeWidget(
  widget: Widget,
  config: LVGLConfig,
  fontRegistry: ReturnType<typeof getFontRegistry>,
  parentWidth: number,
  parentHeight: number,
  skipped: Set<string>,
  inherited?: { textColor?: string; textFont?: string }
): PreviewNode | null {
  if (widget.hidden) return null;
  if (!SUPPORTED_TYPES.has(widget.type)) {
    skipped.add(widget.type);
    return null;
  }

  const styles = mergedStyles(widget, config);
  const colorMap = config.colors;
  const w = widget as any;
  const node: PreviewNode = { type: widget.type };

  if (typeof w.x === 'number') node.x = Math.round(w.x);
  if (typeof w.y === 'number') node.y = Math.round(w.y);

  const rawW = w.width !== undefined ? w.width : styles.width;
  const rawH = w.height !== undefined ? w.height : styles.height;
  const resolvedW = resolveDimensionOpt(rawW, parentWidth);
  const resolvedH = resolveDimensionOpt(rawH, parentHeight);
  if (resolvedW !== undefined) node.width = resolvedW;
  if (resolvedH !== undefined) node.height = resolvedH;

  if (w.align) node.align = String(w.align).toUpperCase();

  const bg = w.bg_color ?? styles.bg_color;
  if (bg !== undefined) {
    const hex = toHex(bg, colorMap);
    if (hex) node.bg_color = hex;
  }
  const opa = w.bg_opa !== undefined ? w.bg_opa : styles.bg_opa;
  if (opa !== undefined) {
    node.bg_opa = Math.round(parseOpacity(opa) * 255);
  }
  const textColor = w.text_color ?? styles.text_color ?? inherited?.textColor;
  if (textColor !== undefined) {
    const hex = toHex(textColor, colorMap);
    if (hex) node.text_color = hex;
  }

  const borderColor = w.border_color ?? styles.border_color;
  const borderWidth = w.border_width !== undefined ? w.border_width : styles.border_width;
  if (borderWidth !== undefined) {
    node.border_width = borderWidth;
    node.border_color = toHex(borderColor, colorMap) ?? '#555555';
  }

  const radius = resolveRadiusNum(w.radius !== undefined ? w.radius : styles.radius);
  if (radius !== undefined) node.radius = radius;

  const padAll = w.pad_all !== undefined ? w.pad_all : styles.pad_all;
  if (padAll !== undefined) node.pad_all = padAll;
  (['top', 'right', 'bottom', 'left'] as const).forEach(side => {
    const key = `pad_${side}` as const;
    const value = getPadSide(w, styles, side);
    if (value !== undefined) (node as any)[key] = value;
  });

  const fontId = w.text_font || styles.text_font || inherited?.textFont;
  const fontPx = resolveFontPx(fontId, fontRegistry);
  if (fontPx !== undefined) node.text_font = fontPx;

  switch (widget.type) {
    case 'label':
      node.text = w.text || resolveRuntimePreviewText(w.id, config) || '';
      break;
    case 'button': {
      const child = w.widgets?.[0];
      node.text = child && 'text' in child ? (child.text || '') : '';
      if (child && !node.text_color && (child as any).text_color) {
        const cHex = toHex((child as any).text_color, colorMap);
        if (cHex) node.text_color = cHex;
      }
      if (child && !node.text_font && (child as any).text_font) {
        const cFont = resolveFontPx((child as any).text_font, fontRegistry);
        if (cFont !== undefined) node.text_font = cFont;
      }
      break;
    }
    case 'checkbox':
      node.text = w.text || '';
      node.checked = isWidgetInitiallyChecked(w);
      break;
    case 'switch':
      node.checked = isWidgetInitiallyChecked(w);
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
      const ledColor = toHex(w.color, colorMap);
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
      if (Array.isArray(w.points) && w.points.length) {
        node.points = w.points.map((p: [number, number]) => [numOr(p?.[0], 0), numOr(p?.[1], 0)]);
      }
      node.line_color = toHex(w.line_color, colorMap) ?? '#000000';
      node.line_width = numOr(w.line_width, 2);
      if (w.line_rounded !== undefined) node.line_rounded = Boolean(w.line_rounded);
      break;
    }
    case 'meter': {
      // Ensure meter receives concrete size in WASM when using % dimensions
      if (node.width === undefined) node.width = Math.min(parentWidth, parentHeight, 180);
      if (node.height === undefined) node.height = node.width;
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
            color: toHex(ticks.color, colorMap) ?? '#000000',
          };
          if (ticks.major) {
            s.ticks.major = {
              stride: numOr(ticks.major.stride, 5),
              width: numOr(ticks.major.width, 2),
              length: numOr(ticks.major.length, 12),
              color: toHex(ticks.major.color, colorMap) ?? '#000000',
            };
          }
        }
        const indicators = Array.isArray(scale.indicators) ? scale.indicators : [];
        const dialR = Math.max(8, Math.min(node.width ?? 180, node.height ?? 180) / 2);
        const toPx = (v: unknown, fb: number): number => {
          if (typeof v === 'number' && Number.isFinite(v)) return v;
          if (typeof v === 'string') {
            const st = v.trim();
            if (st.endsWith('%')) {
              const p = parseFloat(st.slice(0, -1));
              if (Number.isFinite(p)) return (dialR * p) / 100;
            }
            const parsed = parseFloat(st);
            if (Number.isFinite(parsed)) return parsed;
          }
          return fb;
        };
        const needles = indicators
          .filter((i: any) => i && i.line)
          .map((i: any) => {
            const line = i.line;
            const rtVal = resolveRuntimePreviewValue(line.id, config);
            const n: any = {
              width: numOr(line.width, 3),
              color: toHex(line.color, colorMap) ?? '#000000',
              value: rtVal !== undefined ? rtVal : numOr(line.value, (s.range_from + s.range_to) / 2),
              rounded: line.rounded === true,
            };
            const radialOffset = passThroughLenOrPct(line.radial_offset);
            const length = passThroughLenOrPct(line.length);
            if (radialOffset !== undefined || length !== undefined) {
              // Translate ESPHome center-outward (innerR=radial_offset, outerR=innerR+length)
              // into interpreter.c's edge-inward (outer_r = dialR - radial_offset, inner_r = outer_r - length)
              const innerPx = Math.max(0, toPx(radialOffset, 0));
              const lenPx = toPx(length, dialR * 0.85);
              const outerPx = innerPx + lenPx;
              n.radial_offset = Math.round((dialR - outerPx) * 10) / 10;
              n.length = Math.round(lenPx * 10) / 10;
            } else if (line.r_mod !== undefined) {
              n.r_mod = numOr(line.r_mod, -10);
            } else {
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
            color: toHex(i.arc.color, colorMap) ?? '#0000ff',
            width: numOr(i.arc.width, 4),
          }));
        const tickStyles = indicators
          .filter((i: any) => i && i.tick_style)
          .map((i: any) => {
            const ts = i.tick_style;
            const startHex = toHex(ts.color_start, colorMap) ?? '#0000ff';
            const endHex = toHex(ts.color_end, colorMap) ?? startHex;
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

  if ((widget.type === 'obj' || widget.type === 'arc') && Array.isArray(w.widgets)) {
    const padL = node.pad_left ?? node.pad_all ?? 0;
    const padR = node.pad_right ?? node.pad_all ?? 0;
    const padT = node.pad_top ?? node.pad_all ?? 0;
    const padB = node.pad_bottom ?? node.pad_all ?? 0;
    const bdr = node.border_width ?? 0;
    const objInnerW = Math.max(0, (node.width ?? parentWidth) - padL - padR - bdr * 2);
    const objInnerH = Math.max(0, (node.height ?? parentHeight) - padT - padB - bdr * 2);
    const childInh = {
      textColor: node.text_color ?? inherited?.textColor,
      textFont: fontId,
    };
    const children = serializeChildrenWithLayout(
      w.widgets,
      w,
      styles,
      objInnerW,
      objInnerH,
      config,
      fontRegistry,
      skipped,
      childInh
    );
    if (children.length) node.children = children;
  }

  return node;
}

export function serializePageForPreview(
  config: LVGLConfig,
  pageId: string,
  displaySize: { width: number; height: number } = { width: 320, height: 240 }
): PreviewScene {
  const page = config.pages.find(p => p.id === pageId);
  const pageTheme = config.theme?.page || {};
  const fontRegistry = getFontRegistry(config.fonts);
  const skipped = new Set<string>();

  const padL = getPadSide(page, pageTheme, 'left') ?? 0;
  const padR = getPadSide(page, pageTheme, 'right') ?? 0;
  const padT = getPadSide(page, pageTheme, 'top') ?? 0;
  const padB = getPadSide(page, pageTheme, 'bottom') ?? 0;
  const innerW = Math.max(0, displaySize.width - padL - padR);
  const innerH = Math.max(0, displaySize.height - padT - padB);

  const pageInh = {
    textColor: toHex(page?.text_color ?? pageTheme.text_color ?? config.text_color, config.colors),
    textFont: page?.text_font ?? pageTheme.text_font ?? config.text_font,
  };
  const topInh = {
    textColor: toHex(config.text_color, config.colors),
    textFont: config.text_font,
  };

  const pageWidgets = serializeChildrenWithLayout(
    page?.widgets || [],
    page || {},
    pageTheme,
    innerW,
    innerH,
    config,
    fontRegistry,
    skipped,
    pageInh
  );
  // Apply page padding offset to top-level page widgets if page has explicit padding
  if (padL || padT) {
    pageWidgets.forEach((n) => {
      if (!n.align) {
        n.x = (n.x ?? 0) + padL;
        n.y = (n.y ?? 0) + padT;
      }
    });
  }

  // Include top_layer widgets rendered above the page (matches LVGL lv_layer_top)
  const topLayerWidgets = (config.top_layer?.widgets || [])
    .map(w => serializeWidget(w, config, fontRegistry, displaySize.width, displaySize.height, skipped, topInh))
    .filter((n): n is PreviewNode => n !== null);

  const rawBg = page?.bg_color !== undefined
    ? page.bg_color
    : (pageTheme.bg_color !== undefined
      ? pageTheme.bg_color
      : (config.bg_color !== undefined ? config.bg_color : config.disp_bg_color));
  return {
    screen_bg_color: toHex(rawBg, config.colors) ?? '#ffffff',
    widgets: [...pageWidgets, ...topLayerWidgets],
    skippedTypes: skipped.size > 0 ? Array.from(skipped) : undefined,
  };
}
