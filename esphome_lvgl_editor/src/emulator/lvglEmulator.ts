// Pixel-accurate ESPHome LVGL Screen Emulator (HTML5 Canvas 2D)
// Renders the active page + top_layer directly onto a 1:1 device pixel buffer with:
// - True LVGL two-pass layout (SIZE_CONTENT, %, align, OUT_*, FLEX, GRID with FR()/CONTENT)
// - Full box model (bg_color, bg_grad_color/dir, bg_opa, border_*, radius/CIRCLE, shadow_*, outline_*, opa)
// - Global lvgl: theme:, style_definitions, color: map, UTF-8 / Polish text & Material/MDI icons
// - All 22 ESPHome LVGL widget types including meter (multi-scale, tick_style gradients, needles),
//   arc (angles/indicator/knob), buttonmatrix rows, tabview, tileview, qrcode, spinner animation, etc.
// - Interactive hit-testing boxes for live touch simulation and pixel inspection.

import { LVGLConfig, Widget } from '../types/widgets';
import { parseHexColor, hexToRgb, colorWithAlpha, parseOpacity } from '../utils/colorUtils';
import { getFontRegistry, ensureGlyphFontsForText } from '../utils/fontRegistry';
import { resolvePreviewFont } from '../utils/textMetrics';
import { normalizeStyleNames } from '../utils/yamlConverter';
import { parseLayoutInfo, resolveDimPx } from '../utils/lvglLayout';

export interface EmulatorRuntimeState {
  values: Record<string, number>;
  checked: Record<string, boolean>;
  selected: Record<string, number>;
  activeTab: Record<string, number>;
  activeTile: Record<string, number>;
  pressedKey: string | null;
  animTimeMs: number;
}

export interface HitRegion {
  key: string;
  widget: Widget;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Optional sub-action for buttonmatrix buttons, tabview tabs, or tileview tiles */
  subKind?: 'tab' | 'tile' | 'matrix_btn';
  subIndex?: number;
  subPayload?: any;
}

export interface EmulatorFrameResult {
  hits: HitRegion[];
  hasAnimations: boolean;
  widgetCount: number;
  screenBgHex: string;
  isDarkTheme: boolean;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface InheritedTextStyle {
  color?: string;
  fontId?: string;
  align?: string;
  letterSpace?: number;
  lineSpace?: number;
}

interface DrawEnv {
  ctx: CanvasRenderingContext2D;
  config: LVGLConfig;
  fontRegistry: ReturnType<typeof getFontRegistry>;
  runtime: EmulatorRuntimeState;
  hits: HitRegion[];
  isDark: boolean;
  hasAnimations: boolean;
  widgetCount: number;
  onAssetLoaded?: () => void;
}

// ------------------------------------------------------------------ image asset cache & helpers

interface CachedImageEntry {
  status: 'loading' | 'loaded' | 'error';
  img: HTMLImageElement;
  callbacks: Set<() => void>;
}

const IMAGE_CACHE = new Map<string, CachedImageEntry>();
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp)$/i;

export function resolveImageUrl(src: unknown, imagesMap?: Record<string, string>): string | null {
  if (typeof src !== 'string' || !src.trim()) return null;
  const raw = src.trim();
  const mapped = imagesMap?.[raw] ?? raw;
  if (/^(https?:\/\/|data:|blob:|\/)/i.test(mapped)) return mapped;
  // Local relative path from ESPHome config dir (e.g. "images/logo.png" or mapped from image: file:)
  if (imagesMap?.[raw] || IMAGE_EXT_RE.test(mapped)) {
    const clean = mapped.replace(/^\.?\//, '').replace(/\\/g, '/');
    const encoded = clean.split('/').filter(Boolean).map(encodeURIComponent).join('/');
    if (encoded) return `api/esphome/asset/${encoded}`;
  }
  return null;
}

function getCachedImage(src: unknown, imagesMap: Record<string, string> | undefined, onLoaded?: () => void): HTMLImageElement | null {
  const url = resolveImageUrl(src, imagesMap);
  if (!url || typeof Image === 'undefined') return null;

  const existing = IMAGE_CACHE.get(url);
  if (existing) {
    if (existing.status === 'loaded') return existing.img;
    if (existing.status === 'loading' && onLoaded) existing.callbacks.add(onLoaded);
    return null;
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  const entry: CachedImageEntry = {
    status: 'loading',
    img,
    callbacks: new Set(onLoaded ? [onLoaded] : []),
  };
  IMAGE_CACHE.set(url, entry);

  const notify = () => {
    const cbs = Array.from(entry.callbacks);
    entry.callbacks.clear();
    cbs.forEach((cb) => cb());
  };
  img.onload = () => {
    entry.status = 'loaded';
    notify();
  };
  img.onerror = () => {
    entry.status = 'error';
    entry.callbacks.clear();
  };
  img.src = url;
  return null;
}

export function isWidgetInitiallyChecked(w: any): boolean {
  if (!w) return false;
  if (w.checked === true) return true;
  if (w.state && typeof w.state === 'object' && w.state.checked === true) return true;
  if (typeof w.state === 'string' && w.state.toUpperCase().includes('CHECKED')) return true;
  return false;
}

const SHORT_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const SHORT_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function resolveRuntimePreviewValue(id: string | undefined, config: LVGLConfig): number | undefined {
  if (!id || !config.runtimePreview) return undefined;
  const b = config.runtimePreview[id];
  if (!b) return undefined;
  const now = new Date();
  switch (b.kind) {
    case 'minute': return now.getMinutes();
    case 'hour12_min': return (now.getHours() % 12) * 60 + now.getMinutes();
    case 'hour24': return now.getHours();
    case 'second': return now.getSeconds();
    default: return undefined;
  }
}

export function resolveRuntimePreviewText(id: string | undefined, config: LVGLConfig): string | undefined {
  if (!id || !config.runtimePreview) return undefined;
  const b = config.runtimePreview[id];
  if (!b) return undefined;
  const now = new Date();
  const pad2 = (n: number) => String(n).padStart(2, '0');
  switch (b.kind) {
    case 'day_name': return SHORT_DAYS[now.getDay()];
    case 'date_mon_day': return `${SHORT_MONTHS[now.getMonth()]} ${String(now.getDate()).padStart(2, ' ')}`;
    case 'time_hm': return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    case 'time_hms': return `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
    case 'static_text': return b.text;
    default: return undefined;
  }
}

export interface ArcGeometry {
  cx: number;
  cy: number;
  r: number;
}

export function computeArcGeometry(
  rect: { x: number; y: number; w: number; h: number },
  startDeg: number,
  sweep: number,
  strokeW: number
): ArcGeometry {
  const s = ((startDeg % 360) + 360) % 360;
  const pad = strokeW / 2 + 2;
  // Semicircle horizontal (e.g. width: 200, height: 100, start_angle: 180, end_angle: 360)
  if (rect.w > rect.h * 1.25 && sweep <= 205) {
    // Upper half (180..360)
    if (s >= 150 && s + sweep <= 390) {
      const r = Math.max(4, Math.min(rect.w / 2, rect.h) - pad);
      return { cx: rect.x + rect.w / 2, cy: rect.y + rect.h - pad, r };
    }
    // Lower half (0..180)
    if ((s <= 30 || s >= 330) && ((s >= 330 ? s - 360 : s) + sweep) <= 210) {
      const r = Math.max(4, Math.min(rect.w / 2, rect.h) - pad);
      return { cx: rect.x + rect.w / 2, cy: rect.y + pad, r };
    }
  }
  // Semicircle vertical (e.g. width: 100, height: 200)
  if (rect.h > rect.w * 1.25 && sweep <= 205) {
    // Left half (90..270)
    if (s >= 65 && s + sweep <= 295) {
      const r = Math.max(4, Math.min(rect.w, rect.h / 2) - pad);
      return { cx: rect.x + rect.w - pad, cy: rect.y + rect.h / 2, r };
    }
    // Right half (270..90)
    if (s >= 245 && s + sweep <= 475) {
      const r = Math.max(4, Math.min(rect.w, rect.h / 2) - pad);
      return { cx: rect.x + pad, cy: rect.y + rect.h / 2, r };
    }
  }
  return {
    cx: rect.x + rect.w / 2,
    cy: rect.y + rect.h / 2,
    r: Math.max(4, Math.min(rect.w, rect.h) / 2 - pad),
  };
}

function parseDurationMs(v: unknown, fallback: number): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    const m = /^(\d+(?:\.\d+)?)\s*(ms|s|min|m)?$/.exec(s);
    if (m) {
      const n = parseFloat(m[1]);
      const unit = m[2] || 'ms';
      if (unit === 's') return n * 1000;
      if (unit === 'min' || unit === 'm') return n * 60000;
      return n;
    }
  }
  return fallback;
}

// ------------------------------------------------------------------ helpers

function lumaOf(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function lerpHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(ca.r + (cb.r - ca.r) * k).toString(16).padStart(2, '0');
  const g = Math.round(ca.g + (cb.g - ca.g) * k).toString(16).padStart(2, '0');
  const bl = Math.round(ca.b + (cb.b - ca.b) * k).toString(16).padStart(2, '0');
  return `#${r}${g}${bl}`;
}

function numOr(v: unknown, fallback: number): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function parseRadiusPx(radius: unknown, w: number, h: number, fallback: number): number {
  const maxR = Math.min(w, h) / 2;
  if (radius === undefined || radius === null || radius === '') return Math.min(fallback, maxR);
  if (typeof radius === 'string') {
    const up = radius.trim().toUpperCase();
    if (up === 'CIRCLE' || up === 'LV_RADIUS_CIRCLE') return maxR;
    const n = parseFloat(up);
    if (Number.isFinite(n)) return n >= 32767 ? maxR : Math.min(Math.max(0, n), maxR);
    return Math.min(fallback, maxR);
  }
  if (typeof radius === 'number' && Number.isFinite(radius)) {
    return radius >= 32767 ? maxR : Math.min(Math.max(0, radius), maxR);
  }
  return Math.min(fallback, maxR);
}

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (rr <= 0.1) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function getMergedStyles(widget: Widget, config: LVGLConfig): Record<string, any> {
  const merged: Record<string, any> = {};
  const themeForType = config.theme?.[widget.type];
  if (themeForType && typeof themeForType === 'object') {
    Object.assign(merged, themeForType);
  }
  if (widget.styles && config.style_definitions) {
    for (const name of normalizeStyleNames(widget.styles)) {
      const def = config.style_definitions.find((s) => s.id === name);
      if (def) Object.assign(merged, def);
    }
  }
  return merged;
}

function getSidePad(w: any, styles: any, side: 'top' | 'right' | 'bottom' | 'left', defPad = 0): number {
  const k = `pad_${side}`;
  const axisKey = (side === 'top' || side === 'bottom') ? 'pad_ver' : 'pad_hor';
  const val = w?.[k] ?? styles?.[k] ?? w?.[axisKey] ?? styles?.[axisKey] ?? w?.pad_all ?? styles?.pad_all;
  return val !== undefined ? numOr(val, defPad) : defPad;
}

function resolveOffsetPx(val: unknown, parentDim: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const s = val.trim();
    if (s.endsWith('%')) {
      const pct = parseFloat(s.slice(0, -1));
      if (Number.isFinite(pct)) return (pct / 100) * parentDim;
    }
    const n = parseFloat(s);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function getMergedPart(w: any, styles: Record<string, any>, partKey: string, config: LVGLConfig): Record<string, any> {
  const merged: Record<string, any> = {};
  const fromStyle = styles?.[partKey];
  if (fromStyle && typeof fromStyle === 'object') {
    if (fromStyle.styles && config.style_definitions) {
      for (const sn of normalizeStyleNames(fromStyle.styles)) {
        const def = config.style_definitions.find((s) => s.id === sn);
        if (def) Object.assign(merged, def);
      }
    }
    Object.assign(merged, fromStyle);
  }
  const fromWidget = w?.[partKey];
  if (fromWidget && typeof fromWidget === 'object') {
    if (fromWidget.styles && config.style_definitions) {
      for (const sn of normalizeStyleNames(fromWidget.styles)) {
        const def = config.style_definitions.find((s) => s.id === sn);
        if (def) Object.assign(merged, def);
      }
    }
    Object.assign(merged, fromWidget);
  }
  return merged;
}

function hasButtonControlFlag(control: unknown, flag: string): boolean {
  if (!control) return false;
  const target = flag.toLowerCase();
  if (typeof control === 'object' && !Array.isArray(control)) {
    const obj = control as Record<string, any>;
    return obj[target] === true || obj[target.toUpperCase()] === true;
  }
  const items = Array.isArray(control) ? control : String(control).split(/[|,\s]+/);
  return items.some((tok) => String(tok).trim().toLowerCase() === target);
}

function resolveCanvasFont(fontId: string | undefined, env: DrawEnv, sampleText?: string): { sizePx: number; family: string; weight: string; italic: boolean; hasIcons: boolean; cssFont: string } {
  if (sampleText) ensureGlyphFontsForText(sampleText);
  if (fontId) {
    const entry = env.fontRegistry.get(fontId);
    if (entry) {
      const stylePrefix = entry.italic ? 'italic ' : '';
      return {
        sizePx: entry.size,
        family: entry.fontFamily,
        weight: entry.weight,
        italic: entry.italic,
        hasIcons: entry.hasIcons,
        cssFont: `${stylePrefix}${entry.weight} ${entry.size}px ${entry.fontFamily}`,
      };
    }
  }
  const fb = resolvePreviewFont(fontId, env.config.fonts);
  const stylePrefix = fb.fontStyle === 'italic' ? 'italic ' : '';
  return {
    sizePx: fb.fontSizePx,
    family: fb.fontFamily,
    weight: fb.fontWeight,
    italic: fb.fontStyle === 'italic',
    hasIcons: fb.hasIcons,
    cssFont: `${stylePrefix}${fb.fontWeight} ${fb.fontSizePx}px ${fb.fontFamily}`,
  };
}

function normalizeOptions(opts: unknown): string[] {
  if (Array.isArray(opts)) return opts.map(String);
  if (typeof opts === 'string') return opts.split('\n').filter((l) => l.length > 0);
  return [];
}

function parseMeterLen(val: unknown, fallback: number, radius: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const s = val.trim();
    if (s.endsWith('%')) {
      const pct = parseFloat(s.slice(0, -1));
      if (Number.isFinite(pct)) return (radius * pct) / 100;
    }
    const n = parseFloat(s);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

/** Parse LVGL recolor syntax `#RRGGBB text#` into colored runs */
interface TextRun {
  text: string;
  color?: string;
}

function parseRecolorRuns(line: string, recolorEnabled: boolean): TextRun[] {
  if (!recolorEnabled || !line.includes('#')) return [{ text: line }];
  const runs: TextRun[] = [];
  const re = /#([0-9a-fA-F]{6})\s+([^#]*)#/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    if (m.index > lastIdx) {
      runs.push({ text: line.slice(lastIdx, m.index) });
    }
    runs.push({ text: m[2], color: `#${m[1]}` });
    lastIdx = re.lastIndex;
  }
  if (lastIdx < line.length) {
    runs.push({ text: line.slice(lastIdx) });
  }
  return runs.length ? runs : [{ text: line }];
}

function measureRunWidth(ctx: CanvasRenderingContext2D, text: string, letterSpace: number): number {
  if (!text) return 0;
  return ctx.measureText(text).width + Math.max(0, text.length - 1) * letterSpace;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number | null,
  letterSpace: number
): string[] {
  const paragraphs = String(rawText ?? '').split('\n');
  if (maxWidth === null || maxWidth <= 0) return paragraphs;
  const out: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      out.push('');
      continue;
    }
    if (measureRunWidth(ctx, para, letterSpace) <= maxWidth) {
      out.push(para);
      continue;
    }
    const words = para.split(/(\s+)/);
    let current = '';
    for (const token of words) {
      const candidate = current + token;
      if (current && measureRunWidth(ctx, candidate, letterSpace) > maxWidth) {
        out.push(current.trimEnd());
        current = token.trimStart();
      } else {
        current = candidate;
      }
    }
    if (current) out.push(current);
  }
  return out.length ? out : [''];
}

function drawTextWithLetterSpace(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpace: number
): number {
  if (!text) return 0;
  if (!letterSpace) {
    ctx.fillText(text, x, y);
    return ctx.measureText(text).width;
  }
  let cx = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + (i < text.length - 1 ? letterSpace : 0);
  }
  return cx - x;
}

// ------------------------------------------------------------------ sizing & layout

function clampDim(val: number, minRaw: unknown, maxRaw: unknown, parentDim: number): number {
  let out = val;
  if (minRaw !== undefined && minRaw !== 'SIZE_CONTENT') {
    const mn = resolveDimPx(minRaw as any, parentDim, -1);
    if (mn >= 0) out = Math.max(out, mn);
  }
  if (maxRaw !== undefined && maxRaw !== 'SIZE_CONTENT') {
    const mx = resolveDimPx(maxRaw as any, parentDim, -1);
    if (mx >= 0) out = Math.min(out, mx);
  }
  return out;
}

function intrinsicSize(
  widget: Widget,
  parentW: number,
  parentH: number,
  env: DrawEnv,
  inherited?: InheritedTextStyle
): { w: number; h: number } {
  const w = widget as any;
  const styles = getMergedStyles(widget, env.config);
  const rawW = w.width !== undefined ? w.width : styles.width;
  const rawH = w.height !== undefined ? w.height : styles.height;
  const explicitW = rawW !== undefined && rawW !== 'SIZE_CONTENT' ? resolveDimPx(rawW, parentW, -1) : -1;
  const explicitH = rawH !== undefined && rawH !== 'SIZE_CONTENT' ? resolveDimPx(rawH, parentH, -1) : -1;

  const minW = w.min_width ?? styles.min_width;
  const maxW = w.max_width ?? styles.max_width;
  const minH = w.min_height ?? styles.min_height;
  const maxH = w.max_height ?? styles.max_height;

  if (explicitW >= 0 && explicitH >= 0) {
    return {
      w: clampDim(explicitW, minW, maxW, parentW),
      h: clampDim(explicitH, minH, maxH, parentH),
    };
  }

  const padL = getSidePad(w, styles, 'left', 0);
  const padR = getSidePad(w, styles, 'right', 0);
  const padT = getSidePad(w, styles, 'top', 0);
  const padB = getSidePad(w, styles, 'bottom', 0);
  const borderW = numOr(w.border_width ?? styles.border_width, 0);

  let defW = 100;
  let defH = 44;

  switch (widget.type) {
    case 'label': {
      const fontId = w.text_font || styles.text_font || inherited?.fontId;
      const previewTxt = (w.text !== undefined && w.text !== '') ? String(w.text) : (resolveRuntimePreviewText(w.id, env.config) ?? '');
      const font = resolveCanvasFont(fontId, env, previewTxt);
      const letterSpace = numOr(w.text_letter_space ?? styles.text_letter_space ?? inherited?.letterSpace, 0);
      const lineSpace = numOr(w.text_line_space ?? styles.text_line_space ?? inherited?.lineSpace, 0);
      env.ctx.save();
      env.ctx.font = font.cssFont;
      const cleanText = (w.recolor || styles.recolor) ? previewTxt.replace(/#[0-9a-fA-F]{6}\s+([^#]*)#/g, '$1') : previewTxt;
      const wrapMax = explicitW >= 0 ? Math.max(8, explicitW - padL - padR - borderW * 2) : null;
      const lines = wrapTextLines(env.ctx, cleanText || ' ', wrapMax, letterSpace);
      const maxLineW = lines.reduce((m, ln) => Math.max(m, measureRunWidth(env.ctx, ln, letterSpace)), 0);
      env.ctx.restore();
      const lineH = Math.ceil(font.sizePx * (font.hasIcons ? 1.05 : 1.24));
      defW = Math.ceil(maxLineW) + padL + padR + borderW * 2 + 2;
      defH = lines.length * lineH + Math.max(0, lines.length - 1) * lineSpace + padT + padB + borderW * 2;
      break;
    }
    case 'button': {
      const children = (w.widgets || []) as Widget[];
      const childInh: InheritedTextStyle = {
        ...inherited,
        fontId: w.text_font || styles.text_font || inherited?.fontId,
      };
      if (children.length === 1 && children[0].type === 'label') {
        const ls = intrinsicSize(children[0], parentW, parentH, env, childInh);
        defW = Math.max(64, ls.w + Math.max(padL, 12) + Math.max(padR, 12) + borderW * 2);
        defH = Math.max(36, ls.h + Math.max(padT, 8) + Math.max(padB, 8) + borderW * 2);
      } else {
        defW = 110;
        defH = 42;
      }
      break;
    }
    case 'slider':
      defW = 180;
      defH = 16;
      break;
    case 'bar':
      defW = 180;
      defH = 18;
      break;
    case 'switch':
      defW = 54;
      defH = 28;
      break;
    case 'checkbox': {
      const font = resolveCanvasFont(w.text_font || styles.text_font || inherited?.fontId, env, String(w.text || ''));
      env.ctx.save();
      env.ctx.font = font.cssFont;
      const tw = w.text ? Math.ceil(env.ctx.measureText(String(w.text)).width) : 0;
      env.ctx.restore();
      defW = 24 + (tw ? 8 + tw : 0);
      defH = Math.max(24, Math.ceil(font.sizePx * 1.3));
      break;
    }
    case 'arc':
      defW = 100;
      defH = 100;
      break;
    case 'meter':
      defW = Math.min(parentW, parentH, 200);
      defH = defW;
      break;
    case 'led':
      defW = 26;
      defH = 26;
      break;
    case 'spinner':
      defW = 48;
      defH = 48;
      break;
    case 'line':
      defW = parentW;
      defH = parentH;
      break;
    case 'dropdown':
      defW = 150;
      defH = 38;
      break;
    case 'roller':
      defW = 110;
      defH = 116;
      break;
    case 'textarea':
      defW = 200;
      defH = 96;
      break;
    case 'spinbox':
      defW = 110;
      defH = 38;
      break;
    case 'msgbox':
      defW = Math.min(parentW - 24, 240);
      defH = 140;
      break;
    case 'buttonmatrix': {
      const rows = (w.rows || []) as Array<{ buttons?: any[] }>;
      const maxCols = rows.reduce((m, r) => Math.max(m, r.buttons?.length || 0), 1);
      defW = Math.min(parentW, Math.max(140, maxCols * 72));
      defH = Math.max(44, Math.max(1, rows.length) * 38);
      break;
    }
    case 'image':
      defW = 96;
      defH = 96;
      break;
    case 'qrcode':
      defW = numOr(w.size, 110);
      defH = defW;
      break;
    case 'tabview':
    case 'tileview':
      defW = parentW;
      defH = parentH;
      break;
    case 'obj': {
      const children = (w.widgets || []) as Widget[];
      if (children.length === 0) {
        defW = 160;
        defH = 100;
      } else {
        const objChildInh: InheritedTextStyle = {
          ...inherited,
          fontId: w.text_font || styles.text_font || inherited?.fontId,
          align: w.text_align || styles.text_align || inherited?.align,
          letterSpace: w.text_letter_space ?? styles.text_letter_space ?? inherited?.letterSpace,
          lineSpace: w.text_line_space ?? styles.text_line_space ?? inherited?.lineSpace,
        };
        const layout = parseLayoutInfo(w, styles);
        const availW = explicitW >= 0 ? Math.max(0, explicitW - padL - padR - borderW * 2) : Math.max(0, parentW - padL - padR - borderW * 2);
        const availH = explicitH >= 0 ? Math.max(0, explicitH - padT - padB - borderW * 2) : Math.max(0, parentH - padT - padB - borderW * 2);
        if (layout.mode === 'flex') {
          const isCol = layout.flexDirection === 'column' || layout.flexDirection === 'column-reverse';
          const isWrap = layout.flexWrap === 'wrap' || layout.flexWrap === 'wrap-reverse';
          const vis = children.filter(c => !c.hidden && !(c as any).ignore_layout && !(c as any).floating);
          if (isWrap && !isCol && availW > 0) {
            let lineW = 0;
            let lineH = 0;
            let totalH = 0;
            let maxLineW = 0;
            for (const c of vis) {
              const cs = intrinsicSize(c, availW, availH, env, objChildInh);
              if (lineW > 0 && lineW + layout.columnGap + cs.w > availW) {
                maxLineW = Math.max(maxLineW, lineW);
                totalH += (totalH > 0 ? layout.rowGap : 0) + lineH;
                lineW = cs.w;
                lineH = cs.h;
              } else {
                lineW += (lineW > 0 ? layout.columnGap : 0) + cs.w;
                lineH = Math.max(lineH, cs.h);
              }
            }
            if (lineW > 0) {
              maxLineW = Math.max(maxLineW, lineW);
              totalH += (totalH > 0 ? layout.rowGap : 0) + lineH;
            }
            defW = maxLineW + padL + padR + borderW * 2;
            defH = totalH + padT + padB + borderW * 2;
          } else {
            let sumMain = 0;
            let maxCross = 0;
            vis.forEach((c, i) => {
              const cs = intrinsicSize(c, availW, availH, env, objChildInh);
              if (isCol) {
                sumMain += cs.h + (i > 0 ? layout.rowGap : 0);
                maxCross = Math.max(maxCross, cs.w);
              } else {
                sumMain += cs.w + (i > 0 ? layout.columnGap : 0);
                maxCross = Math.max(maxCross, cs.h);
              }
            });
            defW = (isCol ? maxCross : sumMain) + padL + padR + borderW * 2;
            defH = (isCol ? sumMain : maxCross) + padT + padB + borderW * 2;
          }
        } else if (layout.mode === 'grid') {
          const vis = children.filter(c => !c.hidden && !(c as any).ignore_layout && !(c as any).floating);
          const colCount = Math.max(1, layout.gridColsRaw?.length || Math.max(1, vis.length));
          const rowCount = Math.max(1, layout.gridRowsRaw?.length || Math.ceil(Math.max(1, vis.length) / colCount));
          const colMax = new Array(colCount).fill(0);
          const rowMax = new Array(rowCount).fill(0);
          vis.forEach((c, idx) => {
            const cw = c as any;
            const colPos = typeof cw.grid_cell_column_pos === 'number' ? cw.grid_cell_column_pos : (idx % colCount);
            const rowPos = typeof cw.grid_cell_row_pos === 'number' ? cw.grid_cell_row_pos : Math.floor(idx / colCount);
            const cs = intrinsicSize(c, availW, availH, env, objChildInh);
            if (colPos < colCount) colMax[colPos] = Math.max(colMax[colPos], cs.w);
            if (rowPos < rowCount) rowMax[rowPos] = Math.max(rowMax[rowPos], cs.h);
          });
          defW = colMax.reduce((a, b) => a + b, 0) + Math.max(0, colCount - 1) * layout.columnGap + padL + padR + borderW * 2;
          defH = rowMax.reduce((a, b) => a + b, 0) + Math.max(0, rowCount - 1) * layout.rowGap + padT + padB + borderW * 2;
        } else {
          let maxX = 0;
          let maxY = 0;
          for (const c of children) {
            if (c.hidden) continue;
            const cs = intrinsicSize(c, availW, availH, env, objChildInh);
            maxX = Math.max(maxX, resolveOffsetPx((c as any).x, availW) + cs.w);
            maxY = Math.max(maxY, resolveOffsetPx((c as any).y, availH) + cs.h);
          }
          defW = Math.max(40, maxX + padL + padR + borderW * 2);
          defH = Math.max(24, maxY + padT + padB + borderW * 2);
        }
      }
      break;
    }
  }

  return {
    w: clampDim(explicitW >= 0 ? explicitW : defW, minW, maxW, parentW),
    h: clampDim(explicitH >= 0 ? explicitH : defH, minH, maxH, parentH),
  };
}

function alignRect(parent: Rect, w: number, h: number, widget: Widget, fallbackAlign?: string): Rect {
  if (widget.type === 'line') {
    return { x: parent.x, y: parent.y, w: parent.w, h: parent.h };
  }
  const ox = resolveOffsetPx((widget as any).x, parent.w);
  const oy = resolveOffsetPx((widget as any).y, parent.h);
  let left = ox;
  let top = oy;

  const rawAlign = widget.align || fallbackAlign;
  if (rawAlign) {
    const a = rawAlign.toUpperCase();
    // Horizontal
    if (a.includes('OUT_LEFT')) {
      left = -w + ox;
    } else if (a.includes('OUT_RIGHT')) {
      left = parent.w + ox;
    } else if (a.includes('RIGHT')) {
      left = parent.w - w + ox;
    } else if (a === 'CENTER' || a.includes('_MID') || a.includes('TOP_MID') || a.includes('BOTTOM_MID')) {
      if (!a.includes('LEFT') && !a.includes('RIGHT')) {
        left = (parent.w - w) / 2 + ox;
      }
    }

    // Vertical
    if (a.includes('OUT_TOP')) {
      top = -h + oy;
    } else if (a.includes('OUT_BOTTOM')) {
      top = parent.h + oy;
    } else if (a.includes('BOTTOM')) {
      top = parent.h - h + oy;
    } else if (a === 'CENTER' || a === 'LEFT_MID' || a === 'RIGHT_MID' || (a.includes('MID') && !a.includes('TOP') && !a.includes('BOTTOM'))) {
      top = (parent.h - h) / 2 + oy;
    }
  }

  return { x: parent.x + left, y: parent.y + top, w, h };
}

function resolveGridTracks(
  tracks: any[],
  totalPx: number,
  gapPx: number,
  countFallback: number,
  contentSizes?: number[]
): number[] {
  const list = tracks.length > 0 ? tracks : Array.from({ length: Math.max(1, countFallback) }, () => 'FR(1)');
  const totalGaps = Math.max(0, list.length - 1) * gapPx;
  const avail = Math.max(0, totalPx - totalGaps);
  let fixedSum = 0;
  let frSum = 0;
  const parsed = list.map((tr, idx) => {
    if (typeof tr === 'number' && Number.isFinite(tr)) {
      fixedSum += tr;
      return { kind: 'px' as const, val: tr };
    }
    const s = String(tr ?? '').trim();
    const up = s.toUpperCase();
    if (up === 'CONTENT' || up === 'LV_GRID_CONTENT' || up === 'AUTO') {
      const px = Math.max(0, contentSizes?.[idx] ?? 0);
      fixedSum += px;
      return { kind: 'px' as const, val: px };
    }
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

function layoutAndDrawChildren(
  children: Widget[],
  containerSource: any,
  containerStyles: Record<string, any>,
  innerRect: Rect,
  pathPrefix: string,
  env: DrawEnv,
  inherited?: InheritedTextStyle
): void {
  const visible = children
    .map((child, idx) => ({ child, idx }))
    .filter(({ child }) => !child.hidden);
  if (!visible.length) return;

  const layout = parseLayoutInfo(containerSource, containerStyles);
  const flowVisible = layout.mode
    ? visible.filter(({ child }) => !(child as any).ignore_layout && !(child as any).floating)
    : visible;
  const floatingVisible = layout.mode
    ? visible.filter(({ child }) => Boolean((child as any).ignore_layout || (child as any).floating))
    : [];

  if (layout.mode === 'grid') {
    const rawCols = layout.gridColsRaw || [];
    const rawRows = layout.gridRowsRaw || [];
    const colCount = Math.max(1, rawCols.length || Math.max(1, flowVisible.length));
    const rowCount = Math.max(1, rawRows.length || Math.ceil(Math.max(1, flowVisible.length) / colCount));

    const placed = flowVisible.map(({ child, idx }, vIdx) => {
      const cw = child as any;
      const colPos = typeof cw.grid_cell_column_pos === 'number' ? cw.grid_cell_column_pos : (vIdx % colCount);
      const rowPos = typeof cw.grid_cell_row_pos === 'number' ? cw.grid_cell_row_pos : Math.floor(vIdx / colCount);
      const colSpan = Math.max(1, numOr(cw.grid_cell_column_span, 1));
      const rowSpan = Math.max(1, numOr(cw.grid_cell_row_span, 1));
      return { child, idx, colPos, rowPos, colSpan, rowSpan };
    });

    // Pass 1: measure CONTENT columns from single-span children
    const colContentMax = new Array(colCount).fill(0);
    for (const p of placed) {
      if (p.colSpan === 1 && p.colPos >= 0 && p.colPos < colCount) {
        const tr = String(rawCols[p.colPos] ?? '').trim().toUpperCase();
        if (tr === 'CONTENT' || tr === 'LV_GRID_CONTENT' || tr === 'AUTO') {
          const sz = intrinsicSize(p.child, innerRect.w, innerRect.h, env, inherited);
          colContentMax[p.colPos] = Math.max(colContentMax[p.colPos], sz.w);
        }
      }
    }
    const colSizes = resolveGridTracks(rawCols, innerRect.w, layout.columnGap, colCount, colContentMax);

    // Pass 2: measure CONTENT rows using resolved column widths (handles text wrapping accurately!)
    const rowContentMax = new Array(rowCount).fill(0);
    for (const p of placed) {
      if (p.rowSpan === 1 && p.rowPos >= 0 && p.rowPos < rowCount) {
        const tr = String(rawRows[p.rowPos] ?? '').trim().toUpperCase();
        if (tr === 'CONTENT' || tr === 'LV_GRID_CONTENT' || tr === 'AUTO') {
          let spanW = 0;
          for (let c = p.colPos; c < Math.min(colSizes.length, p.colPos + p.colSpan); c++) {
            spanW += colSizes[c] + (c > p.colPos ? layout.columnGap : 0);
          }
          const sz = intrinsicSize(p.child, Math.max(1, spanW), innerRect.h, env, inherited);
          rowContentMax[p.rowPos] = Math.max(rowContentMax[p.rowPos], sz.h);
        }
      }
    }
    const rowSizes = resolveGridTracks(rawRows, innerRect.h, layout.rowGap, rowCount, rowContentMax);

    const colOffsets: number[] = [];
    let cx = innerRect.x;
    for (const cw of colSizes) { colOffsets.push(cx); cx += cw + layout.columnGap; }
    const rowOffsets: number[] = [];
    let cy = innerRect.y;
    for (const rh of rowSizes) { rowOffsets.push(cy); cy += rh + layout.rowGap; }

    for (const { child, idx, colPos, rowPos, colSpan, rowSpan } of placed) {
      const cw = child as any;
      let cellW = 0;
      for (let c = colPos; c < Math.min(colSizes.length, colPos + colSpan); c++) {
        cellW += colSizes[c] + (c > colPos ? layout.columnGap : 0);
      }
      let cellH = 0;
      for (let r = rowPos; r < Math.min(rowSizes.length, rowPos + rowSpan); r++) {
        cellH += rowSizes[r] + (r > rowPos ? layout.rowGap : 0);
      }
      const cellX = colOffsets[Math.min(colPos, Math.max(0, colOffsets.length - 1))] ?? innerRect.x;
      const cellY = rowOffsets[Math.min(rowPos, Math.max(0, rowOffsets.length - 1))] ?? innerRect.y;

      const styles = getMergedStyles(child, env.config);
      const rawW = cw.width ?? styles.width;
      const rawH = cw.height ?? styles.height;
      const xAlign = String(cw.grid_cell_x_align || layout.gridDefaultXAlign || 'START').toUpperCase();
      const yAlign = String(cw.grid_cell_y_align || layout.gridDefaultYAlign || 'START').toUpperCase();
      const sz = intrinsicSize(child, cellW, cellH, env, inherited);
      const w = (rawW === undefined && xAlign === 'STRETCH') ? cellW : sz.w;
      const h = (rawH === undefined && yAlign === 'STRETCH') ? cellH : sz.h;

      let x = cellX;
      if (xAlign === 'CENTER') x = cellX + (cellW - w) / 2;
      else if (xAlign === 'END') x = cellX + (cellW - w);
      let y = cellY;
      if (yAlign === 'CENTER') y = cellY + (cellH - h) / 2;
      else if (yAlign === 'END') y = cellY + (cellH - h);

      drawWidget(child, { x, y, w, h }, `${pathPrefix}.${idx}`, env, inherited);
    }
    for (const { child, idx } of floatingVisible) {
      const sz = intrinsicSize(child, innerRect.w, innerRect.h, env, inherited);
      const r = alignRect(innerRect, sz.w, sz.h, child);
      drawWidget(child, r, `${pathPrefix}.${idx}`, env, inherited);
    }
    return;
  }

  if (layout.mode === 'flex') {
    const isCol = layout.flexDirection === 'column' || layout.flexDirection === 'column-reverse';
    const isReverse = layout.flexDirection === 'column-reverse' || layout.flexDirection === 'row-reverse';
    const isWrap = layout.flexWrap === 'wrap' || layout.flexWrap === 'wrap-reverse';
    const ordered = isReverse ? [...flowVisible].reverse() : flowVisible;
    const mainGap = isCol ? layout.rowGap : layout.columnGap;
    const crossGap = isCol ? layout.columnGap : layout.rowGap;
    const containerMain = isCol ? innerRect.h : innerRect.w;
    const containerCross = isCol ? innerRect.w : innerRect.h;

    const measured = ordered.map(({ child, idx }) => {
      const grow = typeof (child as any).flex_grow === 'number' ? (child as any).flex_grow : 0;
      const sz = intrinsicSize(child, innerRect.w, innerRect.h, env, inherited);
      return { child, idx, grow, sz };
    });

    // Partition into lines (1 line when nowrap; multi-line when ROW_WRAP / COLUMN_WRAP)
    type FlexItem = typeof measured[number];
    const lines: FlexItem[][] = [];
    if (!isWrap) {
      lines.push(measured);
    } else {
      let curLine: FlexItem[] = [];
      let curMain = 0;
      for (const item of measured) {
        const itemMain = isCol ? item.sz.h : item.sz.w;
        const needed = curLine.length > 0 ? mainGap + itemMain : itemMain;
        if (curLine.length > 0 && curMain + needed > containerMain + 0.5) {
          lines.push(curLine);
          curLine = [item];
          curMain = itemMain;
        } else {
          curLine.push(item);
          curMain += needed;
        }
      }
      if (curLine.length > 0) lines.push(curLine);
    }

    const lineCrossSizes = lines.map((line) => {
      if (lines.length === 1) return containerCross;
      return line.reduce((m, it) => Math.max(m, isCol ? it.sz.w : it.sz.h), 0);
    });
    const totalCrossUsed = lineCrossSizes.reduce((a, b) => a + b, 0) + Math.max(0, lines.length - 1) * crossGap;
    const freeCross = Math.max(0, containerCross - totalCrossUsed);

    let crossCursor = isCol ? innerRect.x : innerRect.y;
    let stepCrossGap = crossGap;
    if (lines.length > 1) {
      if (layout.alignContent === 'center') crossCursor += freeCross / 2;
      else if (layout.alignContent === 'flex-end') crossCursor += freeCross;
      else if (layout.alignContent === 'space-between') stepCrossGap = crossGap + freeCross / (lines.length - 1);
      else if (layout.alignContent === 'space-evenly') {
        const s = freeCross / (lines.length + 1);
        crossCursor += s;
        stepCrossGap = crossGap + s;
      } else if (layout.alignContent === 'space-around') {
        const s = freeCross / lines.length;
        crossCursor += s / 2;
        stepCrossGap = crossGap + s;
      }
    }

    lines.forEach((line, lIdx) => {
      const lineCross = lineCrossSizes[lIdx];
      const totalGap = Math.max(0, line.length - 1) * mainGap;
      const totalGrow = line.reduce((s, it) => s + it.grow, 0);
      const usedMain = line.reduce((s, it) => s + (it.grow > 0 ? 0 : (isCol ? it.sz.h : it.sz.w)), 0) + totalGap;
      const remMain = Math.max(0, containerMain - usedMain);
      const totalPlaced = line.reduce((s, it) => s + (it.grow > 0 && totalGrow > 0 ? (it.grow / totalGrow) * remMain : (isCol ? it.sz.h : it.sz.w)), 0) + totalGap;
      const freeSpace = Math.max(0, containerMain - totalPlaced);

      let cursor = isCol ? innerRect.y : innerRect.x;
      let stepGap = mainGap;
      if (layout.justifyContent === 'center') cursor += freeSpace / 2;
      else if (layout.justifyContent === 'flex-end') cursor += freeSpace;
      else if (layout.justifyContent === 'space-between' && line.length > 1) stepGap = mainGap + freeSpace / (line.length - 1);
      else if (layout.justifyContent === 'space-evenly') {
        const s = freeSpace / (line.length + 1);
        cursor += s;
        stepGap = mainGap + s;
      } else if (layout.justifyContent === 'space-around' && line.length > 0) {
        const s = freeSpace / line.length;
        cursor += s / 2;
        stepGap = mainGap + s;
      }

      for (const item of line) {
        const mainSize = item.grow > 0 && totalGrow > 0
          ? (item.grow / totalGrow) * remMain
          : (isCol ? item.sz.h : item.sz.w);
        const w = isCol ? item.sz.w : mainSize;
        const h = isCol ? mainSize : item.sz.h;
        let x = isCol ? crossCursor : cursor;
        let y = isCol ? cursor : crossCursor;

        if (isCol) {
          if (layout.alignItems === 'center') x = crossCursor + (lineCross - w) / 2;
          else if (layout.alignItems === 'flex-end') x = crossCursor + (lineCross - w);
        } else {
          if (layout.alignItems === 'center') y = crossCursor + (lineCross - h) / 2;
          else if (layout.alignItems === 'flex-end') y = crossCursor + (lineCross - h);
        }

        drawWidget(item.child, { x, y, w, h }, `${pathPrefix}.${item.idx}`, env, inherited);
        cursor += mainSize + stepGap;
      }
      crossCursor += lineCross + stepCrossGap;
    });
    for (const { child, idx } of floatingVisible) {
      const sz = intrinsicSize(child, innerRect.w, innerRect.h, env, inherited);
      const r = alignRect(innerRect, sz.w, sz.h, child);
      drawWidget(child, r, `${pathPrefix}.${idx}`, env, inherited);
    }
    return;
  }

  // Standard absolute / aligned children
  for (const { child, idx } of visible) {
    const sz = intrinsicSize(child, innerRect.w, innerRect.h, env, inherited);
    const cStyles = getMergedStyles(child, env.config);
    const r = alignRect(innerRect, sz.w, sz.h, child, cStyles.align);
    drawWidget(child, r, `${pathPrefix}.${idx}`, env, inherited);
  }
}

// ------------------------------------------------------------------ widget renderers

function parseBorderSides(side: unknown): { top: boolean; right: boolean; bottom: boolean; left: boolean; all: boolean } {
  if (side === undefined || side === null || side === '') {
    return { top: true, right: true, bottom: true, left: true, all: true };
  }
  const tokens = (Array.isArray(side) ? side : String(side).split(/[|,\s]+/))
    .map((s) => String(s).trim().toUpperCase())
    .filter(Boolean);
  if (!tokens.length || tokens.includes('FULL') || tokens.includes('ALL')) {
    return { top: true, right: true, bottom: true, left: true, all: true };
  }
  if (tokens.includes('NONE')) {
    return { top: false, right: false, bottom: false, left: false, all: false };
  }
  const top = tokens.includes('TOP');
  const right = tokens.includes('RIGHT');
  const bottom = tokens.includes('BOTTOM');
  const left = tokens.includes('LEFT');
  return { top, right, bottom, left, all: top && right && bottom && left };
}

function drawBoxChrome(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  radius: number,
  bgColor: string | null,
  bgGradColor: string | null,
  bgGradDir: string | undefined,
  borderWidth: number,
  borderColor: string,
  shadow: { blur: number; color: string; ofsX: number; ofsY: number } | null,
  outline: { width: number; color: string; pad: number } | null,
  borderSide?: unknown,
  bgImage?: HTMLImageElement | null
): void {
  const { x, y, w, h } = rect;

  if (bgColor && bgColor !== 'transparent') {
    ctx.save();
    if (shadow && shadow.blur > 0) {
      ctx.shadowBlur = shadow.blur;
      ctx.shadowColor = shadow.color;
      ctx.shadowOffsetX = shadow.ofsX;
      ctx.shadowOffsetY = shadow.ofsY;
    }
    roundedRectPath(ctx, x, y, w, h, radius);
    if (bgGradColor && bgGradColor !== 'transparent') {
      const grad = bgGradDir === 'HOR'
        ? ctx.createLinearGradient(x, y, x + w, y)
        : ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, bgColor);
      grad.addColorStop(1, bgGradColor);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = bgColor;
    }
    ctx.fill();
    ctx.restore();
  }

  if (bgImage && bgImage.naturalWidth > 0 && bgImage.naturalHeight > 0) {
    ctx.save();
    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
    const scale = Math.max(w / bgImage.naturalWidth, h / bgImage.naturalHeight);
    const dw = bgImage.naturalWidth * scale;
    const dh = bgImage.naturalHeight * scale;
    ctx.drawImage(bgImage, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  }

  if (borderWidth > 0 && borderColor !== 'transparent') {
    const sides = parseBorderSides(borderSide);
    if (sides.all) {
      ctx.save();
      const inset = borderWidth / 2;
      roundedRectPath(ctx, x + inset, y + inset, Math.max(0, w - borderWidth), Math.max(0, h - borderWidth), Math.max(0, radius - inset));
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = borderWidth;
      ctx.stroke();
      ctx.restore();
    } else if (sides.top || sides.right || sides.bottom || sides.left) {
      ctx.save();
      const inset = borderWidth / 2;
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = borderWidth;
      ctx.beginPath();
      if (sides.top) { ctx.moveTo(x, y + inset); ctx.lineTo(x + w, y + inset); }
      if (sides.right) { ctx.moveTo(x + w - inset, y); ctx.lineTo(x + w - inset, y + h); }
      if (sides.bottom) { ctx.moveTo(x, y + h - inset); ctx.lineTo(x + w, y + h - inset); }
      if (sides.left) { ctx.moveTo(x + inset, y); ctx.lineTo(x + inset, y + h); }
      ctx.stroke();
      ctx.restore();
    }
  }

  if (outline && outline.width > 0 && outline.color !== 'transparent') {
    ctx.save();
    const pad = outline.pad + outline.width / 2;
    roundedRectPath(ctx, x - pad, y - pad, w + pad * 2, h + pad * 2, radius + pad);
    ctx.strokeStyle = outline.color;
    ctx.lineWidth = outline.width;
    ctx.stroke();
    ctx.restore();
  }
}

function drawMeterWidget(widget: Widget, rect: Rect, styles: any, env: DrawEnv, bgColor: string, borderWidth: number, borderColor: string, textColor: string): void {
  const { ctx } = env;
  const meter = widget as any;
  const scales = Array.isArray(meter.scales) ? meter.scales : [];
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const dialR = Math.max(8, Math.min(rect.w, rect.h) / 2 - 1);
  let hasCenterNeedle = false;

  // Dial background (only if non-transparent)
  if (bgColor !== 'transparent') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, dialR, 0, Math.PI * 2);
    ctx.fillStyle = bgColor;
    ctx.fill();
    if (borderWidth > 0 && borderColor !== 'transparent') {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = borderWidth;
      ctx.stroke();
    }
    ctx.restore();
  } else if (borderWidth > 0 && borderColor !== 'transparent') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, dialR, 0, Math.PI * 2);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
    ctx.restore();
  }

  const font = resolveCanvasFont(meter.text_font || styles.text_font, env);
  const labelFontSize = Math.max(8, font.sizePx);

  const angleFor = (scale: any, value: number): number => {
    const from = numOr(scale?.range_from, 0);
    const to = numOr(scale?.range_to, 100);
    const rot = numOr(scale?.rotation, 135);
    const range = numOr(scale?.angle_range, 270);
    if (to === from) return rot;
    return rot + ((value - from) / (to - from)) * range;
  };

  // Pass 1: Arc background sections & smooth tick_style gradients (all scales)
  for (const scale of scales) {
    const from = numOr(scale?.range_from, 0);
    const to = numOr(scale?.range_to, 100);
    const indicators = Array.isArray(scale?.indicators) ? scale.indicators : [];
    for (const ind of indicators) {
      if (ind?.arc) {
        const arc = ind.arc;
        const a0 = angleFor(scale, numOr(arc.start_value, from));
        const a1 = angleFor(scale, numOr(arc.end_value ?? arc.value, to));
        const aw = Math.max(1, numOr(arc.width, 4));
        const rMod = numOr(arc.r_mod, 0);
        const rad = Math.max(4, dialR - aw / 2 - 1 + rMod);
        const startRad = (Math.min(a0, a1) * Math.PI) / 180;
        const endRad = (Math.max(a0, a1) * Math.PI) / 180;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, rad, startRad, endRad);
        ctx.strokeStyle = parseHexColor(arc.color || '#2f95e9', env.config.colors);
        ctx.lineWidth = aw;
        ctx.lineCap = 'butt';
        ctx.stroke();
        ctx.restore();
      }
      if (ind?.tick_style) {
        const ts = ind.tick_style;
        const a0 = angleFor(scale, numOr(ts.start_value, from));
        const a1 = angleFor(scale, numOr(ts.end_value, to));
        const cStart = parseHexColor(ts.color_start || '#2f95e9', env.config.colors);
        const cEnd = parseHexColor(ts.color_end || cStart, env.config.colors);
        const aw = Math.max(2, numOr(ts.width, 6));
        const rad = Math.max(4, dialR - aw / 2 - 1);
        const steps = 28;
        ctx.save();
        ctx.lineWidth = aw;
        ctx.lineCap = 'butt';
        for (let s = 0; s < steps; s++) {
          const t0 = s / steps;
          const t1 = (s + 1.04) / steps;
          const segStart = ((a0 + (a1 - a0) * t0) * Math.PI) / 180;
          const segEnd = ((a0 + (a1 - a0) * Math.min(1, t1)) * Math.PI) / 180;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, Math.min(segStart, segEnd), Math.max(segStart, segEnd));
          ctx.strokeStyle = lerpHex(cStart, cEnd, (t0 + t1) / 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // Pass 2: Minor & major ticks + numeric labels (all scales, drawn under needles like LVGL)
  for (const scale of scales) {
    const from = numOr(scale?.range_from, 0);
    const to = numOr(scale?.range_to, 100);
    const indicators = Array.isArray(scale?.indicators) ? scale.indicators : [];
    const ticks = scale?.ticks;
    const tickCount = numOr(ticks?.count, 0);
    if (tickCount <= 0) continue;

    const majorStride = Math.max(1, numOr(ticks?.major?.stride, 1));
    const tickRadOffset = parseMeterLen(ticks?.radial_offset, 0, dialR);
    const minorLen = numOr(ticks?.length, 6);
    const majorLen = numOr(ticks?.major?.length, Math.max(minorLen + 4, 10));
    const minorW = numOr(ticks?.width, 1);
    const majorW = numOr(ticks?.major?.width, Math.max(minorW, 2));
    const minorColor = parseHexColor(ticks?.color || (env.isDark ? '#88929e' : '#6c757d'), env.config.colors);
    const majorColor = parseHexColor(ticks?.major?.color || minorColor, env.config.colors);
    const hasLabels = Boolean(ticks?.major && (ticks.major.label_gap !== undefined || ticks.major.stride !== undefined));
    const labelGap = numOr(ticks?.major?.label_gap, 12);
    const tickStyleInds = indicators.filter((i: any) => i && i.tick_style).map((i: any) => i.tick_style);

    for (let i = 0; i < tickCount; i++) {
      const val = tickCount <= 1 ? from : from + ((to - from) * i) / (tickCount - 1);
      const deg = angleFor(scale, val);
      const rad = (deg * Math.PI) / 180;
      const isMajor = Boolean(ticks?.major) && i % majorStride === 0;
      const len = isMajor ? majorLen : minorLen;
      const outerR = Math.max(2, dialR - 1 - tickRadOffset);
      const innerR = Math.max(0, outerR - len);

      let strokeColor = isMajor ? majorColor : minorColor;
      for (const ts of tickStyleInds) {
        const sv = numOr(ts.start_value, from);
        const ev = numOr(ts.end_value, to);
        const lo = Math.min(sv, ev);
        const hi = Math.max(sv, ev);
        if (val >= lo && val <= hi && hi > lo) {
          const c0 = parseHexColor(ts.color_start || strokeColor, env.config.colors);
          const c1 = parseHexColor(ts.color_end || c0, env.config.colors);
          strokeColor = lerpHex(c0, c1, (val - sv) / (ev - sv));
        }
      }

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = isMajor ? majorW : minorW;
      ctx.lineCap = 'butt';
      ctx.stroke();
      ctx.restore();

      if (isMajor && hasLabels && ticks?.major?.label_gap !== undefined) {
        const angleRange = numOr(scale?.angle_range, 270);
        if (angleRange >= 359 && i === tickCount - 1) continue;
        const lr = Math.max(4, outerR - majorLen - labelGap);
        const lx = cx + Math.cos(rad) * lr;
        const ly = cy + Math.sin(rad) * lr;
        const labelStr = Number.isInteger(val) ? String(val) : val.toFixed(1);
        ctx.save();
        ctx.font = `400 ${labelFontSize}px ${font.family}`;
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelStr, lx, ly);
        ctx.restore();
      }
    }
  }

  // Pass 3: Line needles across all scales (drawn ON TOP of ticks & labels, center-outward per ESPHome spec)
  for (const scale of scales) {
    const from = numOr(scale?.range_from, 0);
    const to = numOr(scale?.range_to, 100);
    const indicators = Array.isArray(scale?.indicators) ? scale.indicators : [];
    for (const ind of indicators) {
      if (!ind?.line) continue;
      const line = ind.line;
      const rtVal = resolveRuntimePreviewValue(line.id, env.config);
      if (rtVal !== undefined) env.hasAnimations = true;
      const val = rtVal !== undefined ? rtVal : numOr(line.value, (from + to) / 2);
      const deg = angleFor(scale, val);
      const rad = (deg * Math.PI) / 180;
      let outerR: number;
      let innerR: number;
      if (line.radial_offset !== undefined || line.length !== undefined) {
        innerR = Math.max(0, parseMeterLen(line.radial_offset, 0, dialR));
        const len = parseMeterLen(line.length, dialR * 0.85, dialR);
        outerR = innerR + len;
      } else {
        innerR = 0;
        outerR = Math.max(6, dialR + numOr(line.r_mod, -10));
      }
      if (innerR <= 4) hasCenterNeedle = true;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
      ctx.strokeStyle = parseHexColor(line.color || (env.isDark ? '#ffffff' : '#111111'), env.config.colors);
      ctx.lineWidth = Math.max(1, numOr(line.width, 3));
      ctx.lineCap = line.rounded === true ? 'round' : 'butt';
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pass 4: Center pivot cap ON TOP of needles (matches LVGL lv_meter LV_PART_INDICATOR)
  if (hasCenterNeedle) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(5, Math.min(8, dialR * 0.072)), 0, Math.PI * 2);
    ctx.fillStyle = textColor || (env.isDark ? '#e0e6ed' : '#1c1c1c');
    ctx.fill();
    ctx.restore();
  }
}

function drawQrCode(ctx: CanvasRenderingContext2D, rect: Rect, text: string, darkColor: string, lightColor: string): void {
  const size = Math.min(rect.w, rect.h);
  const ox = rect.x + (rect.w - size) / 2;
  const oy = rect.y + (rect.h - size) / 2;
  const modules = 21;
  const cell = size / modules;

  ctx.save();
  ctx.fillStyle = lightColor;
  ctx.fillRect(ox, oy, size, size);
  ctx.fillStyle = darkColor;

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const edge = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        if (edge || inner) {
          ctx.fillRect(ox + (c0 + c) * cell, oy + (r0 + r) * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, modules - 7);
  drawFinder(modules - 7, 0);

  // Deterministic pseudo-data hash from text
  let seed = 2166136261;
  for (let i = 0; i < text.length; i++) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const inFinder = (r: number, c: number) =>
    (r < 8 && c < 8) || (r < 8 && c >= modules - 8) || (r >= modules - 8 && c < 8);
  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if (inFinder(r, c)) continue;
      if (r === 6 || c === 6) {
        if ((r + c) % 2 === 0) ctx.fillRect(ox + c * cell, oy + r * cell, Math.ceil(cell), Math.ceil(cell));
        continue;
      }
      seed = Math.imul(seed ^ (r * 31 + c * 17), 1664525) + 1013904223;
      if ((seed >>> 28) & 1) {
        ctx.fillRect(ox + c * cell, oy + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
  ctx.restore();
}

function drawWidget(
  widget: Widget,
  rect: Rect,
  pathKey: string,
  env: DrawEnv,
  inherited?: InheritedTextStyle
): void {
  if (widget.hidden) return;
  env.widgetCount += 1;

  const { ctx, config, runtime } = env;
  const w = widget as any;
  const styles = getMergedStyles(widget, config);
  const colorMap = config.colors;
  const widgetKey = widget.id || pathKey;

  // Apply ESPHome state style overrides (`checked: { ... }` and `pressed: { ... }`)
  const isWidgetChecked = widgetKey in runtime.checked
    ? runtime.checked[widgetKey]
    : isWidgetInitiallyChecked(w);
  const isWidgetPressed = runtime.pressedKey === widgetKey;
  if (isWidgetChecked && w.checked && typeof w.checked === 'object') {
    Object.assign(styles, w.checked);
  }
  if (isWidgetPressed && w.pressed && typeof w.pressed === 'object') {
    Object.assign(styles, w.pressed);
  }

  // Record hit region for interactive touch & hover pixel inspector
  env.hits.push({ key: widgetKey, widget, x: rect.x, y: rect.y, w: rect.w, h: rect.h });

  const BOX_LIKE = new Set(['obj', 'msgbox', 'tabview', 'tileview']);
  const ROUNDED_DEFAULT = new Set(['obj', 'msgbox', 'button', 'bar', 'dropdown', 'textarea', 'spinbox', 'roller']);

  const stateStyle = (key: string) => {
    if (isWidgetPressed && w.pressed && typeof w.pressed === 'object' && w.pressed[key] !== undefined) return w.pressed[key];
    if (isWidgetChecked && w.checked && typeof w.checked === 'object' && w.checked[key] !== undefined) return w.checked[key];
    return w[key] !== undefined ? w[key] : styles[key];
  };

  const effectiveBgColor = stateStyle('bg_color');
  const effectiveBgGradColor = stateStyle('bg_grad_color');
  const effectiveBgGradDir = stateStyle('bg_grad_dir');
  const effectiveBgOpa = stateStyle('bg_opa');
  const effectiveBorderColor = stateStyle('border_color');
  const effectiveBorderWidth = stateStyle('border_width');
  const effectiveBorderOpa = stateStyle('border_opa');
  const effectiveBorderSide = stateStyle('border_side');
  const effectiveRadius = stateStyle('radius');
  const effectiveTextColor = stateStyle('text_color');
  const effectiveTextOpa = stateStyle('text_opa');
  const effectiveWholeOpa = w.opa !== undefined ? w.opa : (w.opacity !== undefined ? w.opacity : styles.opa);
  const effectiveFontId = stateStyle('text_font') ?? inherited?.fontId;
  const effectiveTextAlign = stateStyle('text_align') ?? inherited?.align;
  const effectiveLetterSpace = stateStyle('text_letter_space') ?? inherited?.letterSpace;
  const effectiveLineSpace = stateStyle('text_line_space') ?? inherited?.lineSpace;
  const effectiveBgImageSrc = stateStyle('bg_image_src');
  const effectiveBgImg = effectiveBgImageSrc ? getCachedImage(effectiveBgImageSrc, config.images, env.onAssetLoaded) : null;

  const bgAlpha = effectiveBgOpa !== undefined
    ? parseOpacity(effectiveBgOpa)
    : (effectiveBgColor !== undefined || BOX_LIKE.has(widget.type) ? 1 : 0);
  const borderAlpha = effectiveBorderOpa !== undefined ? parseOpacity(effectiveBorderOpa) : 1;
  const textAlpha = effectiveTextOpa !== undefined ? parseOpacity(effectiveTextOpa) : 1;
  const wholeAlpha = effectiveWholeOpa !== undefined ? parseOpacity(effectiveWholeOpa) : 1;

  const defaultBoxBg = env.isDark ? '#1e2228' : '#ffffff';
  const defaultBorderCol = env.isDark ? '#3a414c' : '#d6dae0';
  const defaultTextCol = inherited?.color ?? (widget.type === 'button' ? '#ffffff' : (env.isDark ? '#e6ebf2' : '#1a1a2e'));

  const bgColor = effectiveBgColor !== undefined
    ? colorWithAlpha(effectiveBgColor, bgAlpha, colorMap)
    : (BOX_LIKE.has(widget.type) && bgAlpha > 0 ? colorWithAlpha(defaultBoxBg, bgAlpha, colorMap) : 'transparent');
  const bgGradColor = effectiveBgGradColor !== undefined && bgAlpha > 0
    ? colorWithAlpha(effectiveBgGradColor, bgAlpha, colorMap)
    : null;
  const borderColor = colorWithAlpha(effectiveBorderColor ?? defaultBorderCol, borderAlpha, colorMap);
  const borderWidth = effectiveBorderWidth !== undefined
    ? numOr(effectiveBorderWidth, 0)
    : (widget.type === 'obj' && bgAlpha > 0 ? 1 : 0);
  const textColor = colorWithAlpha(effectiveTextColor ?? defaultTextCol, textAlpha, colorMap);
  const radius = parseRadiusPx(effectiveRadius, rect.w, rect.h, widget.type === 'obj' ? 10 : (ROUNDED_DEFAULT.has(widget.type) ? 8 : 0));

  const childInherited: InheritedTextStyle = {
    color: effectiveTextColor !== undefined ? textColor : (widget.type === 'button' ? textColor : inherited?.color),
    fontId: effectiveFontId,
    align: effectiveTextAlign,
    letterSpace: effectiveLetterSpace !== undefined ? numOr(effectiveLetterSpace, 0) : undefined,
    lineSpace: effectiveLineSpace !== undefined ? numOr(effectiveLineSpace, 0) : undefined,
  };

  const shadowW = numOr(w.shadow_width ?? styles.shadow_width, 0);
  const shadow = shadowW > 0
    ? {
        blur: shadowW,
        color: colorWithAlpha(w.shadow_color ?? styles.shadow_color ?? '#000000', parseOpacity(w.shadow_opa ?? styles.shadow_opa ?? 0.35), colorMap),
        ofsX: numOr(w.shadow_ofs_x ?? styles.shadow_ofs_x, 0),
        ofsY: numOr(w.shadow_ofs_y ?? styles.shadow_ofs_y, 0),
      }
    : null;

  const outlineW = numOr(w.outline_width ?? styles.outline_width, 0);
  const outline = outlineW > 0
    ? {
        width: outlineW,
        color: parseHexColor(w.outline_color ?? styles.outline_color ?? '#2f95e9', colorMap),
        pad: numOr(w.outline_pad ?? styles.outline_pad, 0),
      }
    : null;

  const padL = getSidePad(w, styles, 'left', 0);
  const padR = getSidePad(w, styles, 'right', 0);
  const padT = getSidePad(w, styles, 'top', 0);
  const padB = getSidePad(w, styles, 'bottom', 0);
  const innerRect: Rect = {
    x: rect.x + padL + borderWidth,
    y: rect.y + padT + borderWidth,
    w: Math.max(0, rect.w - padL - padR - borderWidth * 2),
    h: Math.max(0, rect.h - padT - padB - borderWidth * 2),
  };

  ctx.save();
  if (wholeAlpha < 0.999) ctx.globalAlpha *= wholeAlpha;

  switch (widget.type) {
    case 'obj': {
      drawBoxChrome(ctx, rect, radius, bgColor, bgGradColor, effectiveBgGradDir, borderWidth, borderColor, shadow, outline, effectiveBorderSide, effectiveBgImg);
      if (Array.isArray(w.widgets) && w.widgets.length > 0) {
        ctx.save();
        if (w.clip_corner === true || styles.clip_corner === true || radius > 0) {
          roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
          ctx.clip();
        }
        layoutAndDrawChildren(w.widgets, w, styles, innerRect, pathKey, env, childInherited);
        ctx.restore();
      }
      break;
    }

    case 'label': {
      const hasBg = ((effectiveBgColor !== undefined || effectiveBgOpa !== undefined) && bgAlpha > 0) || Boolean(effectiveBgImg);
      const labelBgColor = effectiveBgColor !== undefined
        ? bgColor
        : (hasBg && bgAlpha > 0 ? colorWithAlpha(defaultBoxBg, bgAlpha, colorMap) : null);
      if (hasBg || borderWidth > 0 || outline) {
        drawBoxChrome(ctx, rect, radius, labelBgColor, hasBg ? bgGradColor : null, effectiveBgGradDir, borderWidth, borderColor, shadow, outline, effectiveBorderSide, effectiveBgImg);
      }
      const rtText = (w.text === undefined || w.text === '') ? resolveRuntimePreviewText(w.id, env.config) : undefined;
      if (rtText !== undefined) env.hasAnimations = true;
      const rawText = String((w.text !== undefined && w.text !== '') ? w.text : (rtText ?? ''));
      const font = resolveCanvasFont(effectiveFontId, env, rawText);
      const letterSpace = numOr(effectiveLetterSpace, 0);
      const lineSpace = numOr(effectiveLineSpace, 0);
      const recolor = Boolean(w.recolor || styles.recolor);
      const longMode = String(w.long_mode ?? styles.long_mode ?? 'WRAP').toUpperCase();

      ctx.save();
      ctx.font = font.cssFont;
      ctx.textBaseline = 'top';
      const hasExplicitW = (w.width !== undefined && w.width !== 'SIZE_CONTENT') || (styles.width !== undefined && styles.width !== 'SIZE_CONTENT');
      const shouldWrap = hasExplicitW && (longMode === 'WRAP' || longMode === '');
      let lines = wrapTextLines(ctx, rawText, shouldWrap ? innerRect.w : null, letterSpace);
      const lineH = Math.ceil(font.sizePx * (font.hasIcons ? 1.05 : 1.24));

      // Handle LVGL long_mode: DOT (truncate with ellipsis)
      if (hasExplicitW && longMode === 'DOT' && lines.length > 0) {
        const maxLines = Math.max(1, Math.floor((innerRect.h + lineSpace) / Math.max(1, lineH + lineSpace)));
        if (lines.length > maxLines) {
          lines = lines.slice(0, maxLines);
        }
        lines = lines.map((ln) => {
          if (measureRunWidth(ctx, ln, letterSpace) <= innerRect.w) return ln;
          let cut = ln;
          while (cut.length > 0 && measureRunWidth(ctx, `${cut}…`, letterSpace) > innerRect.w) {
            cut = cut.slice(0, -1);
          }
          return `${cut}…`;
        });
      }

      // True LVGL text_align: defaults to LEFT (AUTO for LTR), NEVER inferred from widget.align!
      const textAlignRaw = String(effectiveTextAlign ?? '').toUpperCase();
      let hAlign: 'left' | 'center' | 'right' = 'left';
      if (textAlignRaw === 'CENTER') hAlign = 'center';
      else if (textAlignRaw === 'RIGHT') hAlign = 'right';

      // In LVGL, text starts at the top of the label's content area (innerRect.y)
      const startY = innerRect.y;

      if (hasExplicitW || longMode === 'CLIP' || longMode.startsWith('SCROLL')) {
        ctx.beginPath();
        ctx.rect(rect.x, rect.y, rect.w, rect.h);
        ctx.clip();
      }

      lines.forEach((line, idx) => {
        const runs = parseRecolorRuns(line, recolor);
        const lineW = runs.reduce((acc, run) => acc + measureRunWidth(ctx, run.text, letterSpace), 0);
        let cursorX = innerRect.x;
        if (hAlign === 'center') cursorX = innerRect.x + (innerRect.w - lineW) / 2;
        else if (hAlign === 'right') cursorX = innerRect.x + (innerRect.w - lineW);
        const y = startY + idx * (lineH + lineSpace);
        for (const run of runs) {
          ctx.fillStyle = run.color ? colorWithAlpha(run.color, textAlpha, colorMap) : textColor;
          cursorX += drawTextWithLetterSpace(ctx, run.text, cursorX, y, letterSpace);
        }
      });
      ctx.restore();
      break;
    }

    case 'button': {
      const isPressed = isWidgetPressed;
      const baseBtnBg = effectiveBgColor !== undefined
        ? bgColor
        : (bgAlpha > 0 ? colorWithAlpha('#2196f3', bgAlpha, colorMap) : 'transparent');
      const btnShadow = shadow ?? (bgAlpha > 0 ? { blur: 6, color: 'rgba(0,0,0,0.28)', ofsX: 0, ofsY: 2 } : null);
      drawBoxChrome(ctx, rect, radius, baseBtnBg, bgGradColor, effectiveBgGradDir, borderWidth, borderColor, btnShadow, outline, effectiveBorderSide, effectiveBgImg);
      if (isPressed && bgAlpha > 0) {
        ctx.save();
        roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fill();
        ctx.restore();
      }
      const children = (w.widgets || []) as Widget[];
      if (children.length > 0) {
        ctx.save();
        roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
        ctx.clip();
        const btnLayout = parseLayoutInfo(w, styles);
        const normalizedChildren = children.map((ch) => {
          if (!btnLayout.mode && children.length === 1 && !ch.align && ch.x === undefined && ch.y === undefined) {
            return { ...ch, align: 'CENTER' };
          }
          return ch;
        });
        layoutAndDrawChildren(normalizedChildren, w, styles, innerRect, pathKey, env, childInherited);
        ctx.restore();
      }
      break;
    }

    case 'bar':
    case 'slider': {
      const minVal = numOr(w.min_value, 0);
      const maxVal = numOr(w.max_value, 100);
      const curVal = widgetKey in runtime.values ? runtime.values[widgetKey] : numOr(w.value, minVal);
      const ratio = maxVal > minVal ? Math.max(0, Math.min(1, (curVal - minVal) / (maxVal - minVal))) : 0;
      const isVertical = rect.h > rect.w * 1.4;
      const ind = getMergedPart(w, styles, 'indicator', config);
      const kn = getMergedPart(w, styles, 'knob', config);

      const trackBg = effectiveBgColor !== undefined ? bgColor : (env.isDark ? '#2c3540' : '#cfe8f7');
      const trackR = parseRadiusPx(effectiveRadius, rect.w, rect.h, Math.min(rect.w, rect.h) / 2);
      drawBoxChrome(ctx, rect, trackR, trackBg, bgGradColor, effectiveBgGradDir, borderWidth, borderColor, shadow, outline);

      const indOpa = ind.bg_opa !== undefined ? parseOpacity(ind.bg_opa) : 1;
      const indColor = colorWithAlpha(ind.bg_color ?? '#2196f3', indOpa, colorMap);
      const indGrad = ind.bg_grad_color ? colorWithAlpha(ind.bg_grad_color, indOpa, colorMap) : null;
      const indR = parseRadiusPx(ind.radius, rect.w, rect.h, trackR);
      const fillRect: Rect = isVertical
        ? { x: rect.x, y: rect.y + rect.h * (1 - ratio), w: rect.w, h: rect.h * ratio }
        : { x: rect.x, y: rect.y, w: rect.w * ratio, h: rect.h };
      if (indOpa > 0 && fillRect.w > 0.5 && fillRect.h > 0.5) {
        ctx.save();
        roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, trackR);
        ctx.clip();
        drawBoxChrome(ctx, fillRect, indR, indColor, indGrad, ind.bg_grad_dir ?? (isVertical ? 'VER' : 'HOR'), 0, 'transparent', null, null);
        ctx.restore();
      }

      if (widget.type === 'slider') {
        const knobOpa = kn.bg_opa !== undefined ? parseOpacity(kn.bg_opa) : 1;
        if (knobOpa > 0) {
          const knobPad = numOr(kn.pad_all, 0);
          const knobR = Math.max(6, Math.min(rect.w, rect.h) * 0.65 + knobPad);
          const kx = isVertical ? rect.x + rect.w / 2 : rect.x + rect.w * ratio;
          const ky = isVertical ? rect.y + rect.h * (1 - ratio) : rect.y + rect.h / 2;
          ctx.save();
          ctx.shadowBlur = 5;
          ctx.shadowColor = 'rgba(0,0,0,0.4)';
          ctx.shadowOffsetY = 1;
          ctx.beginPath();
          ctx.arc(kx, ky, knobR, 0, Math.PI * 2);
          ctx.fillStyle = colorWithAlpha(kn.bg_color ?? ind.bg_color ?? '#2196f3', knobOpa, colorMap);
          ctx.fill();
          const knBorderW = kn.border_width !== undefined ? numOr(kn.border_width, 0) : 2;
          if (knBorderW > 0) {
            ctx.lineWidth = knBorderW;
            ctx.strokeStyle = parseHexColor(kn.border_color ?? '#ffffff', colorMap);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
      break;
    }

    case 'switch': {
      const isChecked = isWidgetChecked;
      const ind = getMergedPart(w, styles, 'indicator', config);
      const indChecked = ind.checked && typeof ind.checked === 'object' ? ind.checked : {};
      const kn = getMergedPart(w, styles, 'knob', config);
      const trackR = Math.min(rect.w, rect.h) / 2;
      const onBg = parseHexColor(indChecked.bg_color ?? ind.bg_color ?? '#2196f3', colorMap);
      const offBg = effectiveBgColor !== undefined ? bgColor : (env.isDark ? '#3a424d' : '#cfd6de');
      drawBoxChrome(ctx, rect, trackR, isChecked ? onBg : offBg, null, undefined, borderWidth, borderColor, shadow, outline);

      const pad = Math.max(2, Math.round(rect.h * 0.11));
      const knobR = Math.max(4, (rect.h - pad * 2) / 2);
      const kx = isChecked ? rect.x + rect.w - pad - knobR : rect.x + pad + knobR;
      const ky = rect.y + rect.h / 2;
      ctx.save();
      ctx.shadowBlur = 3;
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowOffsetY = 1;
      ctx.beginPath();
      ctx.arc(kx, ky, knobR, 0, Math.PI * 2);
      ctx.fillStyle = parseHexColor(kn.bg_color ?? '#ffffff', colorMap);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'checkbox': {
      const isChecked = isWidgetChecked;
      const ind = getMergedPart(w, styles, 'indicator', config);
      const indChecked = ind.checked && typeof ind.checked === 'object' ? ind.checked : {};
      const boxSize = Math.min(22, Math.max(16, rect.h - 4));
      const bx = rect.x;
      const by = rect.y + (rect.h - boxSize) / 2;
      const activeCol = parseHexColor(indChecked.bg_color ?? ind.bg_color ?? '#2196f3', colorMap);
      drawBoxChrome(
        ctx,
        { x: bx, y: by, w: boxSize, h: boxSize },
        4,
        isChecked ? activeCol : (env.isDark ? '#1e2228' : '#ffffff'),
        null,
        undefined,
        2,
        isChecked ? activeCol : (env.isDark ? '#5a6473' : '#b8c0cc'),
        null,
        null
      );
      if (isChecked) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(bx + boxSize * 0.24, by + boxSize * 0.52);
        ctx.lineTo(bx + boxSize * 0.44, by + boxSize * 0.72);
        ctx.lineTo(bx + boxSize * 0.78, by + boxSize * 0.30);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }
      if (w.text) {
        const font = resolveCanvasFont(effectiveFontId, env, String(w.text));
        ctx.save();
        ctx.font = font.cssFont;
        ctx.fillStyle = textColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(w.text), bx + boxSize + 8, rect.y + rect.h / 2);
        ctx.restore();
      }
      break;
    }

    case 'arc': {
      if (effectiveBgColor !== undefined && bgAlpha > 0) {
        drawBoxChrome(ctx, rect, radius, bgColor, bgGradColor, effectiveBgGradDir, borderWidth, borderColor, shadow, outline);
      }
      const aMin = numOr(w.min_value, 0);
      const aMax = numOr(w.max_value, 100);
      const aVal = widgetKey in runtime.values ? runtime.values[widgetKey] : numOr(w.value, aMin);
      const ratio = aMax > aMin ? Math.max(0, Math.min(1, (aVal - aMin) / (aMax - aMin))) : 0;
      const rot = numOr(w.rotation ?? styles.rotation, 0);
      const startDeg = numOr(w.start_angle ?? w.bg_start_angle ?? styles.start_angle, 135) + rot;
      const endDeg = numOr(w.end_angle ?? w.bg_end_angle ?? styles.end_angle, 45) + rot;
      const sweep = ((endDeg - startDeg) % 360 + 360) % 360 || 360;
      const mode = String(w.mode || styles.mode || 'NORMAL').toUpperCase();

      const ind = getMergedPart(w, styles, 'indicator', config);
      const kn = getMergedPart(w, styles, 'knob', config);
      const trackW = Math.max(1, numOr(w.arc_width ?? styles.arc_width, 10));
      const indW = Math.max(1, numOr(ind.arc_width, trackW));
      const arcBounds = (padL || padR || padT || padB) ? innerRect : rect;
      const { cx, cy, r } = computeArcGeometry(arcBounds, startDeg, sweep, Math.max(trackW, indW));

      const trackAlpha = (w.arc_opa ?? styles.arc_opa) !== undefined ? parseOpacity(w.arc_opa ?? styles.arc_opa) : 1;
      const trackColor = colorWithAlpha(w.arc_color ?? styles.arc_color ?? (env.isDark ? '#2c3540' : '#d9dee3'), trackAlpha, colorMap);
      const indAlpha = ind.arc_opa !== undefined ? parseOpacity(ind.arc_opa) : 1;
      const indColor = colorWithAlpha(ind.arc_color ?? ind.bg_color ?? '#2196f3', indAlpha, colorMap);
      const trackCap: CanvasLineCap = (w.arc_rounded ?? styles.arc_rounded) === false ? 'butt' : 'round';
      const indCap: CanvasLineCap = ind.arc_rounded === false ? 'butt' : trackCap;

      if (trackAlpha > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, (startDeg * Math.PI) / 180, ((startDeg + sweep) * Math.PI) / 180);
        ctx.strokeStyle = trackColor;
        ctx.lineWidth = trackW;
        ctx.lineCap = trackCap;
        ctx.stroke();
        ctx.restore();
      }

      let indStartDeg = startDeg;
      let indEndDeg = startDeg + sweep * ratio;
      let knobDeg = indEndDeg;
      if (mode === 'REVERSE') {
        indStartDeg = startDeg + sweep * (1 - ratio);
        indEndDeg = startDeg + sweep;
        knobDeg = indStartDeg;
      } else if (mode === 'SYMMETRICAL') {
        const midDeg = startDeg + sweep / 2;
        knobDeg = startDeg + sweep * ratio;
        indStartDeg = Math.min(midDeg, knobDeg);
        indEndDeg = Math.max(midDeg, knobDeg);
      }

      if (indAlpha > 0 && Math.abs(indEndDeg - indStartDeg) > 0.2) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, (indStartDeg * Math.PI) / 180, (indEndDeg * Math.PI) / 180);
        ctx.strokeStyle = indColor;
        ctx.lineWidth = indW;
        ctx.lineCap = indCap;
        ctx.stroke();
        ctx.restore();
      }

      const knobOpa = kn.bg_opa !== undefined ? parseOpacity(kn.bg_opa) : ((w.adjustable ?? styles.adjustable) === false ? 0 : 1);
      if (knobOpa > 0) {
        const kRad = (knobDeg * Math.PI) / 180;
        const kx = cx + Math.cos(kRad) * r;
        const ky = cy + Math.sin(kRad) * r;
        const knobRadius = Math.max(4, indW * 0.6 + numOr(kn.pad_all, 1));
        ctx.save();
        ctx.shadowBlur = 4;
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(kx, ky, knobRadius, 0, Math.PI * 2);
        ctx.fillStyle = colorWithAlpha(kn.bg_color ?? ind.arc_color ?? '#2196f3', knobOpa, colorMap);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();
      }

      if (Array.isArray(w.widgets) && w.widgets.length > 0) {
        layoutAndDrawChildren(w.widgets, w, styles, innerRect, pathKey, env, childInherited);
      }
      break;
    }

    case 'meter': {
      const meterBg = effectiveBgOpa !== undefined
        ? colorWithAlpha(effectiveBgColor ?? (env.isDark ? '#181c22' : '#ffffff'), parseOpacity(effectiveBgOpa), colorMap)
        : (effectiveBgColor !== undefined ? bgColor : (env.isDark ? '#181c22' : '#ffffff'));
      const meterBorderW = effectiveBorderWidth !== undefined ? numOr(effectiveBorderWidth, 0) : (meterBg === 'transparent' ? 0 : 1);
      const meterBorderC = effectiveBorderColor !== undefined ? borderColor : defaultBorderCol;
      const meterRect = (padL || padR || padT || padB) ? innerRect : rect;
      drawMeterWidget(widget, meterRect, styles, env, meterBg, meterBorderW, meterBorderC, textColor);
      break;
    }

    case 'led': {
      const ledColor = parseHexColor(w.color ?? effectiveBgColor ?? '#50ff78', colorMap);
      const bright = Math.max(0.15, Math.min(1, numOr(w.brightness, 255) / 255));
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      const r = Math.max(4, Math.min(rect.w, rect.h) / 2 - 1);
      ctx.save();
      ctx.globalAlpha *= bright;
      ctx.shadowBlur = r * 0.9;
      ctx.shadowColor = ledColor;
      const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, ledColor);
      grad.addColorStop(1, lerpHex(ledColor, '#000000', 0.45));
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'line': {
      const pts: Array<[number, number]> = Array.isArray(w.points) && w.points.length >= 2 ? w.points : [[0, 0], [100, 0]];
      const lineColor = parseHexColor(w.line_color ?? (env.isDark ? '#ffffff' : '#000000'), colorMap);
      const lineW = Math.max(1, numOr(w.line_width, 2));
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const px = rect.x + numOr(p?.[0], 0);
        const py = rect.y + numOr(p?.[1], 0);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = lineW;
      ctx.lineCap = w.line_rounded ? 'round' : 'butt';
      ctx.lineJoin = w.line_rounded ? 'round' : 'miter';
      if (w.line_dash_width !== undefined && w.line_dash_gap !== undefined) {
        ctx.setLineDash([numOr(w.line_dash_width, 4), numOr(w.line_dash_gap, 4)]);
      }
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'spinner': {
      env.hasAnimations = true;
      const ind = getMergedPart(w, styles, 'indicator', config);
      const arcLenDeg = numOr(w.arc_length ?? styles.arc_length, 60);
      const spinTimeMs = Math.max(200, parseDurationMs(w.spin_time ?? styles.spin_time, 1000));
      const angleDeg = ((runtime.animTimeMs % spinTimeMs) / spinTimeMs) * 360 - 90;
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      const strokeW = Math.max(2, numOr(w.arc_width ?? styles.arc_width, Math.min(rect.w, rect.h) * 0.14));
      const indW = Math.max(2, numOr(ind.arc_width, strokeW));
      const r = Math.max(4, Math.min(rect.w, rect.h) / 2 - Math.max(strokeW, indW) / 2 - 1);
      const cap: CanvasLineCap = (w.arc_rounded ?? styles.arc_rounded) === false ? 'butt' : 'round';
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = parseHexColor(w.arc_color ?? styles.arc_color ?? (env.isDark ? '#2c3540' : '#e4e8ee'), colorMap);
      ctx.lineWidth = strokeW;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r, (angleDeg * Math.PI) / 180, ((angleDeg + arcLenDeg) * Math.PI) / 180);
      ctx.strokeStyle = parseHexColor(ind.arc_color ?? '#2196f3', colorMap);
      ctx.lineWidth = indW;
      ctx.lineCap = cap;
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'dropdown': {
      const opts = normalizeOptions(w.options);
      const sel = widgetKey in runtime.selected ? runtime.selected[widgetKey] : numOr(w.selected, 0);
      const ddBg = effectiveBgColor !== undefined ? bgColor : defaultBoxBg;
      const ddBorderW = effectiveBorderWidth !== undefined ? borderWidth : 1;
      drawBoxChrome(ctx, rect, radius, ddBg, bgGradColor, effectiveBgGradDir, ddBorderW, borderColor, shadow, outline);
      const font = resolveCanvasFont(effectiveFontId, env);
      ctx.save();
      ctx.font = font.cssFont;
      ctx.fillStyle = textColor;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.beginPath();
      ctx.rect(rect.x + 8, rect.y, Math.max(0, rect.w - 28), rect.h);
      ctx.clip();
      ctx.fillText(opts[sel] || opts[0] || 'Select', rect.x + 10, rect.y + rect.h / 2);
      ctx.restore();
      // Chevron
      ctx.save();
      const cx = rect.x + rect.w - 14;
      const cy = rect.y + rect.h / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy - 2);
      ctx.lineTo(cx + 4, cy - 2);
      ctx.lineTo(cx, cy + 3);
      ctx.closePath();
      ctx.fillStyle = textColor;
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'roller': {
      const opts = normalizeOptions(w.options);
      const visCount = Math.max(1, numOr(w.visible_row_count, 3));
      const sel = widgetKey in runtime.selected
        ? runtime.selected[widgetKey]
        : Math.min(Math.max(0, opts.length - 1), numOr(w.selected, 0));
      const rBg = effectiveBgColor !== undefined ? bgColor : defaultBoxBg;
      const rBorderW = effectiveBorderWidth !== undefined ? borderWidth : 1;
      drawBoxChrome(ctx, rect, radius, rBg, bgGradColor, effectiveBgGradDir, rBorderW, borderColor, shadow, outline);

      const rowH = rect.h / visCount;
      const centerRow = Math.floor(visCount / 2);
      const selBandY = rect.y + centerRow * rowH;
      const selPart = (w.selected && typeof w.selected === 'object') ? w.selected : (styles.selected && typeof styles.selected === 'object' ? styles.selected : {});
      const selBg = parseHexColor(selPart.bg_color ?? w.selected_bg_color ?? '#2196f3', colorMap);
      const selTextCol = parseHexColor(selPart.text_color ?? '#ffffff', colorMap);

      ctx.save();
      roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
      ctx.clip();
      ctx.fillStyle = selBg;
      ctx.fillRect(rect.x + 1, selBandY, rect.w - 2, rowH);

      const font = resolveCanvasFont(effectiveFontId, env, opts.join(' '));
      ctx.font = font.cssFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let slot = 0; slot < visCount; slot++) {
        const optIdx = sel + (slot - centerRow);
        if (optIdx < 0 || optIdx >= opts.length) continue;
        const isMid = slot === centerRow;
        ctx.fillStyle = isMid ? selTextCol : colorWithAlpha(textColor, 0.52, colorMap);
        ctx.fillText(opts[optIdx], rect.x + rect.w / 2, rect.y + (slot + 0.5) * rowH);
      }
      ctx.restore();
      break;
    }

    case 'textarea': {
      const taBg = effectiveBgColor !== undefined ? bgColor : defaultBoxBg;
      const taBorderW = effectiveBorderWidth !== undefined ? borderWidth : 1;
      drawBoxChrome(ctx, rect, radius, taBg, bgGradColor, effectiveBgGradDir, taBorderW, borderColor, shadow, outline);
      const raw = String(w.text || '');
      const isPlaceholder = !raw && Boolean(w.placeholder);
      const display = raw
        ? (w.password_mode ? '•'.repeat(raw.length) : raw)
        : String(w.placeholder || '');
      const font = resolveCanvasFont(effectiveFontId, env);
      ctx.save();
      roundedRectPath(ctx, rect.x + 6, rect.y + 4, Math.max(0, rect.w - 12), Math.max(0, rect.h - 8), 2);
      ctx.clip();
      ctx.font = font.cssFont;
      ctx.fillStyle = isPlaceholder ? colorWithAlpha(textColor, 0.45, colorMap) : textColor;
      ctx.textBaseline = 'top';
      const lines = w.one_line ? [display.replace(/\n/g, ' ')] : wrapTextLines(ctx, display, Math.max(10, rect.w - 16), 0);
      const lineH = Math.ceil(font.sizePx * 1.25);
      const y0 = w.one_line ? rect.y + (rect.h - lineH) / 2 : rect.y + 7;
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, rect.x + 8, y0 + idx * lineH);
      });
      ctx.restore();
      break;
    }

    case 'spinbox': {
      const sbBg = effectiveBgColor !== undefined ? bgColor : defaultBoxBg;
      const sbBorderW = effectiveBorderWidth !== undefined ? borderWidth : 1;
      drawBoxChrome(ctx, rect, radius, sbBg, bgGradColor, effectiveBgGradDir, sbBorderW, borderColor, shadow, outline, effectiveBorderSide);
      const val = widgetKey in runtime.values ? runtime.values[widgetKey] : numOr(w.value, 0);
      const digits = Math.max(1, numOr(w.digits ?? w.digit_count, 3));
      const dec = Math.max(0, numOr(w.decimal_places, 0));
      const totalChars = digits + (dec > 0 ? dec + 1 : 0);
      const formatted = val.toFixed(dec).padStart(totalChars, '0');
      const font = resolveCanvasFont(effectiveFontId, env);
      const fontPx = Math.max(14, font.sizePx);
      ctx.save();
      ctx.font = `600 ${fontPx}px monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const totalW = ctx.measureText(formatted).width;
      const startX = rect.x + (rect.w - totalW) / 2;
      const midY = rect.y + rect.h / 2;
      // Highlight active selected_digit (0 = rightmost digit in ESPHome LVGL)
      const selDigit = numOr(w.selected_digit, 0);
      const digitIndices: number[] = [];
      for (let i = 0; i < formatted.length; i++) {
        if (formatted[i] >= '0' && formatted[i] <= '9') digitIndices.push(i);
      }
      const highlightIdx = digitIndices.length > 0
        ? digitIndices[Math.max(0, digitIndices.length - 1 - selDigit)]
        : -1;
      let cx = startX;
      for (let i = 0; i < formatted.length; i++) {
        const ch = formatted[i];
        const cw = ctx.measureText(ch).width;
        if (i === highlightIdx) {
          ctx.fillStyle = 'rgba(33, 150, 243, 0.22)';
          ctx.fillRect(cx - 1, midY - fontPx * 0.62, cw + 2, fontPx * 1.24);
          ctx.fillStyle = '#2196f3';
          ctx.fillRect(cx - 1, midY + fontPx * 0.56, cw + 2, 2);
        }
        ctx.fillStyle = textColor;
        ctx.fillText(ch, cx, midY);
        cx += cw;
      }
      ctx.restore();
      break;
    }

    case 'buttonmatrix': {
      drawBoxChrome(ctx, rect, radius, bgColor, bgGradColor, effectiveBgGradDir, borderWidth, borderColor, shadow, outline, effectiveBorderSide, effectiveBgImg);
      const rows = (w.rows || []) as Array<{ buttons?: any[] }>;
      if (!rows.length) break;
      const itemMerged = getMergedPart(w, styles, 'items', config);
      const itemChecked = (itemMerged.checked && typeof itemMerged.checked === 'object') ? itemMerged.checked : {};
      const itemPressed = (itemMerged.pressed && typeof itemMerged.pressed === 'object') ? itemMerged.pressed : {};
      const itemDisabled = (itemMerged.disabled && typeof itemMerged.disabled === 'object') ? itemMerged.disabled : {};

      const itemHasExplicitStyle = itemMerged.bg_color !== undefined || itemMerged.bg_opa !== undefined;
      const rowGap = numOr(w.pad_row ?? styles.pad_row, 6);
      const colGap = numOr(w.pad_column ?? styles.pad_column, 6);
      const matrixRecolor = Boolean(w.recolor || styles.recolor);

      const rowH = Math.max(8, (innerRect.h - Math.max(0, rows.length - 1) * rowGap) / rows.length);
      let btnGlobalIdx = 0;
      rows.forEach((row, rIdx) => {
        const btns = row.buttons || [];
        if (!btns.length) return;
        const totalWeight = btns.reduce((s, b) => s + Math.max(1, numOr(b?.width, 1)), 0);
        const availW = Math.max(0, innerRect.w - Math.max(0, btns.length - 1) * colGap);
        let bx = innerRect.x;
        const by = innerRect.y + rIdx * (rowH + rowGap);
        btns.forEach((btn) => {
          const bw = (Math.max(1, numOr(btn?.width, 1)) / totalWeight) * availW;
          const bKey = `${widgetKey}:bm:${btnGlobalIdx}`;
          const ctrl = btn?.control;
          const isHidden = hasButtonControlFlag(ctrl, 'hidden');
          const isDisabled = hasButtonControlFlag(ctrl, 'disabled');
          const initChecked = hasButtonControlFlag(ctrl, 'checked')
            || (typeof w.selected_button === 'number' && w.selected_button === btnGlobalIdx);
          const isChecked = bKey in runtime.checked ? runtime.checked[bKey] : initChecked;
          const isPressed = !isDisabled && runtime.pressedKey === bKey;
          const btnRecolor = matrixRecolor || hasButtonControlFlag(ctrl, 'recolor');

          if (!isHidden) {
            const pickItem = (prop: string) => {
              if (isDisabled && itemDisabled[prop] !== undefined) return itemDisabled[prop];
              if (isPressed && itemPressed[prop] !== undefined) return itemPressed[prop];
              if (isChecked && itemChecked[prop] !== undefined) return itemChecked[prop];
              return itemMerged[prop];
            };

            const effBgOpa = pickItem('bg_opa');
            const bBgOpa = effBgOpa !== undefined ? parseOpacity(effBgOpa) : 1;
            const effBgCol = pickItem('bg_color');
            const effBgGrad = pickItem('bg_grad_color');
            const effBgGradDir = pickItem('bg_grad_dir');
            const bBg = isPressed && itemPressed.bg_color === undefined
              ? colorWithAlpha('#2196f3', Math.max(0.25, bBgOpa), colorMap)
              : isChecked && itemChecked.bg_color === undefined
                ? colorWithAlpha('#2196f3', Math.max(0.25, bBgOpa), colorMap)
                : (effBgCol !== undefined
                  ? colorWithAlpha(effBgCol, bBgOpa, colorMap)
                  : (bBgOpa > 0 ? colorWithAlpha(env.isDark ? '#2a313b' : '#eef2f6', bBgOpa, colorMap) : 'transparent'));
            const bGrad = effBgGrad !== undefined && bBgOpa > 0
              ? colorWithAlpha(effBgGrad, bBgOpa, colorMap)
              : null;

            const effTextOpa = pickItem('text_opa');
            const bTextAlpha = (effTextOpa !== undefined ? parseOpacity(effTextOpa) : 1) * (isDisabled ? 0.45 : 1);
            const effTextCol = pickItem('text_color');
            const bTextCol = isPressed && itemPressed.text_color === undefined
              ? '#ffffff'
              : isChecked && itemChecked.text_color === undefined
                ? '#ffffff'
                : colorWithAlpha(effTextCol ?? textColor, bTextAlpha, colorMap);

            const effBdrW = pickItem('border_width');
            const bBorderW = effBdrW !== undefined ? numOr(effBdrW, 0) : (itemHasExplicitStyle ? 0 : 1);
            const effBdrOpa = pickItem('border_opa');
            const bBorderC = colorWithAlpha(pickItem('border_color') ?? defaultBorderCol, effBdrOpa !== undefined ? parseOpacity(effBdrOpa) : 1, colorMap);
            const bBorderSide = pickItem('border_side');
            const bRad = parseRadiusPx(pickItem('radius') ?? effectiveRadius, bw, rowH, 6);

            const bShadowW = numOr(pickItem('shadow_width'), 0);
            const bShadow = bShadowW > 0
              ? {
                  blur: bShadowW,
                  color: colorWithAlpha(pickItem('shadow_color') ?? '#000000', parseOpacity(pickItem('shadow_opa') ?? 0.3), colorMap),
                  ofsX: numOr(pickItem('shadow_ofs_x'), 0),
                  ofsY: numOr(pickItem('shadow_ofs_y'), 0),
                }
              : null;
            const bOutlineW = numOr(pickItem('outline_width'), 0);
            const bOutline = bOutlineW > 0
              ? {
                  width: bOutlineW,
                  color: parseHexColor(pickItem('outline_color') ?? '#2f95e9', colorMap),
                  pad: numOr(pickItem('outline_pad'), 0),
                }
              : null;

            drawBoxChrome(
              ctx,
              { x: bx, y: by, w: bw, h: rowH },
              bRad,
              bBg,
              bGrad,
              effBgGradDir,
              bBorderW,
              bBorderC,
              bShadow,
              bOutline,
              bBorderSide
            );

            const btnText = String(btn?.text ?? '');
            const bFont = resolveCanvasFont(pickItem('text_font') || effectiveFontId, env, btnText);
            const bLetterSpace = numOr(pickItem('text_letter_space') ?? effectiveLetterSpace, 0);
            const bLineSpace = numOr(pickItem('text_line_space') ?? effectiveLineSpace, 0);

            ctx.save();
            ctx.font = bFont.cssFont;
            ctx.textBaseline = 'top';
            ctx.beginPath();
            ctx.rect(bx + 2, by + 1, Math.max(0, bw - 4), Math.max(0, rowH - 2));
            ctx.clip();

            const btnLines = btnText.split('\n');
            const lineH = Math.ceil(bFont.sizePx * (bFont.hasIcons ? 1.05 : 1.2));
            const totalH = btnLines.length * lineH + Math.max(0, btnLines.length - 1) * bLineSpace;
            const startY = by + (rowH - totalH) / 2;

            btnLines.forEach((ln, lIdx) => {
              const runs = parseRecolorRuns(ln, btnRecolor);
              const lnW = runs.reduce((acc, run) => acc + measureRunWidth(ctx, run.text, bLetterSpace), 0);
              let cx = bx + (bw - lnW) / 2;
              const ly = startY + lIdx * (lineH + bLineSpace);
              for (const run of runs) {
                ctx.fillStyle = run.color ? colorWithAlpha(run.color, bTextAlpha, colorMap) : bTextCol;
                cx += drawTextWithLetterSpace(ctx, run.text, cx, ly, bLetterSpace);
              }
            });
            ctx.restore();

            if (!isDisabled) {
              env.hits.push({
                key: bKey,
                widget,
                x: bx,
                y: by,
                w: bw,
                h: rowH,
                subKind: 'matrix_btn',
                subIndex: btnGlobalIdx,
                subPayload: btn,
              });
            }
          }
          bx += bw + colGap;
          btnGlobalIdx += 1;
        });
      });
      break;
    }

    case 'msgbox': {
      const mbBg = effectiveBgColor !== undefined ? bgColor : defaultBoxBg;
      const mbShadow = shadow ?? { blur: 16, color: 'rgba(0,0,0,0.45)', ofsX: 0, ofsY: 6 };
      drawBoxChrome(ctx, rect, radius, mbBg, bgGradColor, effectiveBgGradDir, Math.max(1, borderWidth), borderColor, mbShadow, outline);
      const font = resolveCanvasFont(effectiveFontId, env);
      ctx.save();
      ctx.font = `600 ${font.sizePx + 1}px ${font.family}`;
      ctx.fillStyle = textColor;
      ctx.textBaseline = 'top';
      ctx.fillText(String(w.title || 'Message'), rect.x + 12, rect.y + 10);
      if (w.close_button !== false) {
        ctx.beginPath();
        ctx.arc(rect.x + rect.w - 18, rect.y + 18, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#2196f3';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('×', rect.x + rect.w - 18, rect.y + 18);
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = font.cssFont;
      ctx.fillStyle = colorWithAlpha(textColor, 0.85, colorMap);
      const bodyLines = wrapTextLines(ctx, String(w.text || ''), Math.max(20, rect.w - 24), 0);
      const lh = Math.ceil(font.sizePx * 1.25);
      bodyLines.slice(0, 4).forEach((ln, i) => ctx.fillText(ln, rect.x + 12, rect.y + 34 + i * lh));

      const btns: string[] = Array.isArray(w.buttons) && w.buttons.length ? w.buttons : ['OK'];
      const bw = (rect.w - 24 - (btns.length - 1) * 8) / btns.length;
      const by = rect.y + rect.h - 36;
      btns.forEach((lbl, idx) => {
        const bx = rect.x + 12 + idx * (bw + 8);
        drawBoxChrome(ctx, { x: bx, y: by, w: bw, h: 26 }, 5, env.isDark ? '#2a313b' : '#efefef', null, undefined, 1, defaultBorderCol, null, null);
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, bx + bw / 2, by + 13);
      });
      ctx.restore();
      break;
    }

    case 'tabview': {
      drawBoxChrome(ctx, rect, radius, bgColor, bgGradColor, effectiveBgGradDir, borderWidth, borderColor, shadow, outline);
      const tabs = (w.tabs || []) as Array<{ id?: string; name?: string; widgets?: Widget[] }>;
      if (!tabs.length) break;
      const activeIdx = Math.min(tabs.length - 1, Math.max(0, runtime.activeTab[widgetKey] ?? 0));
      const pos = String(w.position || 'TOP').toUpperCase();
      const isVerticalBar = pos === 'LEFT' || pos === 'RIGHT';
      const isEnd = pos === 'BOTTOM' || pos === 'RIGHT';
      const barSize = isVerticalBar
        ? Math.min(Math.max(48, resolveDimPx(w.size, rect.w, 80)), rect.w * 0.45)
        : Math.min(Math.max(28, resolveDimPx(w.size, rect.h, 36)), rect.h * 0.4);
      const barRect: Rect = isVerticalBar
        ? (isEnd
          ? { x: rect.x + rect.w - barSize, y: rect.y, w: barSize, h: rect.h }
          : { x: rect.x, y: rect.y, w: barSize, h: rect.h })
        : (isEnd
          ? { x: rect.x, y: rect.y + rect.h - barSize, w: rect.w, h: barSize }
          : { x: rect.x, y: rect.y, w: rect.w, h: barSize });
      const bodyRect: Rect = isVerticalBar
        ? (isEnd
          ? { x: rect.x, y: rect.y, w: Math.max(0, rect.w - barSize), h: rect.h }
          : { x: rect.x + barSize, y: rect.y, w: Math.max(0, rect.w - barSize), h: rect.h })
        : (isEnd
          ? { x: rect.x, y: rect.y, w: rect.w, h: Math.max(0, rect.h - barSize) }
          : { x: rect.x, y: rect.y + barSize, w: rect.w, h: Math.max(0, rect.h - barSize) });

      // Tab bar background
      ctx.save();
      ctx.fillStyle = env.isDark ? '#181c22' : '#f1f4f8';
      ctx.fillRect(barRect.x, barRect.y, barRect.w, barRect.h);
      const font = resolveCanvasFont(effectiveFontId, env);
      ctx.font = font.cssFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      tabs.forEach((tab, idx) => {
        const tw = isVerticalBar ? barRect.w : barRect.w / tabs.length;
        const th = isVerticalBar ? barRect.h / tabs.length : barRect.h;
        const tx = isVerticalBar ? barRect.x : barRect.x + idx * tw;
        const ty = isVerticalBar ? barRect.y + idx * th : barRect.y;
        const isAct = idx === activeIdx;
        if (isAct) {
          ctx.fillStyle = env.isDark ? 'rgba(33,150,243,0.18)' : 'rgba(33,150,243,0.12)';
          ctx.fillRect(tx, ty, tw, th);
          ctx.fillStyle = '#2196f3';
          if (isVerticalBar) {
            ctx.fillRect(isEnd ? tx : tx + tw - 3, ty, 3, th);
          } else {
            ctx.fillRect(tx, isEnd ? ty : ty + th - 3, tw, 3);
          }
        }
        ctx.fillStyle = isAct ? '#2196f3' : colorWithAlpha(textColor, 0.72, colorMap);
        ctx.fillText(tab.name || tab.id || `Tab ${idx + 1}`, tx + tw / 2, ty + th / 2);
        env.hits.push({
          key: `${widgetKey}:tab:${idx}`,
          widget,
          x: tx,
          y: ty,
          w: tw,
          h: th,
          subKind: 'tab',
          subIndex: idx,
        });
      });
      ctx.restore();

      const activeTab = tabs[activeIdx];
      if (activeTab && Array.isArray(activeTab.widgets) && activeTab.widgets.length > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(bodyRect.x, bodyRect.y, bodyRect.w, bodyRect.h);
        ctx.clip();
        layoutAndDrawChildren(activeTab.widgets, activeTab, styles, bodyRect, `${pathKey}.tab${activeIdx}`, env, childInherited);
        ctx.restore();
      }
      break;
    }

    case 'tileview': {
      drawBoxChrome(ctx, rect, radius, bgColor, bgGradColor, effectiveBgGradDir, borderWidth, borderColor, shadow, outline);
      const tiles = (w.tiles || []) as Array<{ id?: string; row?: number; column?: number; widgets?: Widget[] }>;
      if (!tiles.length) break;
      const activeIdx = Math.min(tiles.length - 1, Math.max(0, runtime.activeTile[widgetKey] ?? 0));
      const tile = tiles[activeIdx];
      if (tile && Array.isArray(tile.widgets) && tile.widgets.length > 0) {
        ctx.save();
        roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
        ctx.clip();
        layoutAndDrawChildren(tile.widgets, tile, styles, innerRect, `${pathKey}.tile${activeIdx}`, env, childInherited);
        ctx.restore();
      }
      if (tiles.length > 1) {
        // Subtle interactive tile switcher dots at bottom
        const dotGap = 12;
        const totalW = (tiles.length - 1) * dotGap;
        const startX = rect.x + rect.w / 2 - totalW / 2;
        const dotY = rect.y + rect.h - 10;
        tiles.forEach((_, idx) => {
          const dx = startX + idx * dotGap;
          ctx.save();
          ctx.beginPath();
          ctx.arc(dx, dotY, idx === activeIdx ? 4 : 3, 0, Math.PI * 2);
          ctx.fillStyle = idx === activeIdx ? '#2196f3' : 'rgba(150,160,175,0.55)';
          ctx.fill();
          ctx.restore();
          env.hits.push({
            key: `${widgetKey}:tile:${idx}`,
            widget,
            x: dx - 6,
            y: dotY - 6,
            w: 12,
            h: 12,
            subKind: 'tile',
            subIndex: idx,
          });
        });
      }
      break;
    }

    case 'image': {
      const img = getCachedImage(w.src, config.images, env.onAssetLoaded);
      if (effectiveBgColor !== undefined && bgAlpha > 0) {
        drawBoxChrome(ctx, rect, radius, bgColor, bgGradColor, effectiveBgGradDir, borderWidth, borderColor, shadow, outline, effectiveBorderSide);
      }
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        ctx.save();
        if (radius > 0) {
          roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
          ctx.clip();
        }
        const rawScale = w.scale ?? w.zoom;
        const lvglScale = rawScale !== undefined ? Math.max(0.05, numOr(rawScale, 256) / 256) : 1;
        const angleDeg = w.angle !== undefined ? numOr(w.angle, 0) / 10 : 0;
        const fit = Math.min(rect.w / img.naturalWidth, rect.h / img.naturalHeight);
        const drawW = img.naturalWidth * fit * lvglScale;
        const drawH = img.naturalHeight * fit * lvglScale;
        const cx = rect.x + rect.w / 2;
        const cy = rect.y + rect.h / 2;

        ctx.translate(cx, cy);
        if (angleDeg) ctx.rotate((angleDeg * Math.PI) / 180);

        const recolor = w.image_recolor ?? styles.image_recolor;
        const recolorOpa = w.image_recolor_opa !== undefined
          ? parseOpacity(w.image_recolor_opa)
          : (recolor !== undefined ? 1 : 0);

        if (recolor !== undefined && recolorOpa > 0 && typeof document !== 'undefined') {
          const off = document.createElement('canvas');
          off.width = Math.max(1, Math.round(drawW));
          off.height = Math.max(1, Math.round(drawH));
          const octx = off.getContext('2d');
          if (octx) {
            octx.drawImage(img, 0, 0, off.width, off.height);
            octx.globalCompositeOperation = 'source-atop';
            octx.fillStyle = colorWithAlpha(recolor, recolorOpa, colorMap);
            octx.fillRect(0, 0, off.width, off.height);
            ctx.drawImage(off, -drawW / 2, -drawH / 2, drawW, drawH);
          } else {
            ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
          }
        } else {
          ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        }
        ctx.restore();
        if (borderWidth > 0 && borderColor !== 'transparent') {
          drawBoxChrome(ctx, rect, radius, null, null, undefined, borderWidth, borderColor, null, outline, effectiveBorderSide);
        }
      } else {
        drawBoxChrome(ctx, rect, radius, env.isDark ? '#1a1e24' : '#eef1f5', null, undefined, Math.max(1, borderWidth), defaultBorderCol, shadow, outline, effectiveBorderSide);
        ctx.save();
        ctx.strokeStyle = '#6b7280';
        ctx.lineWidth = 1.5;
        const cx = rect.x + rect.w / 2;
        const cy = rect.y + rect.h / 2 - 6;
        ctx.strokeRect(cx - 14, cy - 10, 28, 20);
        ctx.beginPath();
        ctx.moveTo(cx - 12, cy + 8);
        ctx.lineTo(cx - 3, cy - 2);
        ctx.lineTo(cx + 4, cy + 5);
        ctx.lineTo(cx + 8, cy + 1);
        ctx.lineTo(cx + 12, cy + 8);
        ctx.stroke();
        ctx.font = '10px monospace';
        ctx.fillStyle = '#9aa3af';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(String(w.src || 'image'), cx, cy + 14);
        ctx.restore();
      }
      break;
    }

    case 'qrcode': {
      const darkCol = parseHexColor(w.dark_color ?? '#000000', colorMap);
      const lightCol = parseHexColor(w.light_color ?? '#ffffff', colorMap);
      drawQrCode(ctx, rect, String(w.text || 'ESPHome LVGL'), darkCol, lightCol);
      break;
    }

    default: {
      drawBoxChrome(ctx, rect, radius, bgColor, bgGradColor, effectiveBgGradDir, borderWidth || 1, borderColor, shadow, outline);
      break;
    }
  }

  ctx.restore();
}

// ------------------------------------------------------------------ main entry point

export function renderEmulatedScreen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: LVGLConfig,
  pageId: string,
  runtime: EmulatorRuntimeState,
  options?: { onAssetLoaded?: () => void }
): EmulatorFrameResult {
  const page = config.pages.find((p) => p.id === pageId) || config.pages[0];
  const pageTheme = config.theme?.page || {};
  const rawScreenBg = page?.bg_color !== undefined
    ? page.bg_color
    : (pageTheme.bg_color !== undefined
      ? pageTheme.bg_color
      : (config.bg_color !== undefined ? config.bg_color : config.disp_bg_color));
  const screenBgHex = rawScreenBg !== undefined
    ? parseHexColor(rawScreenBg, config.colors)
    : '#ffffff';
  const isDark = lumaOf(screenBgHex) < 128;

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = screenBgHex;
  ctx.fillRect(0, 0, width, height);

  const env: DrawEnv = {
    ctx,
    config,
    fontRegistry: getFontRegistry(config.fonts),
    runtime,
    hits: [],
    isDark,
    hasAnimations: false,
    widgetCount: 0,
    onAssetLoaded: options?.onAssetLoaded,
  };

  const rootInherited: InheritedTextStyle = {
    color: config.text_color !== undefined ? parseHexColor(config.text_color, config.colors) : undefined,
    fontId: config.text_font,
  };

  if (page && Array.isArray(page.widgets)) {
    const padL = getSidePad(page, pageTheme, 'left', 0);
    const padR = getSidePad(page, pageTheme, 'right', 0);
    const padT = getSidePad(page, pageTheme, 'top', 0);
    const padB = getSidePad(page, pageTheme, 'bottom', 0);
    const pageInner: Rect = {
      x: padL,
      y: padT,
      w: Math.max(0, width - padL - padR),
      h: Math.max(0, height - padT - padB),
    };
    const rawPageTextColor = page.text_color ?? pageTheme.text_color ?? config.text_color;
    const pageInherited: InheritedTextStyle = {
      color: rawPageTextColor !== undefined ? parseHexColor(rawPageTextColor, config.colors) : undefined,
      fontId: page.text_font ?? pageTheme.text_font ?? config.text_font,
      align: page.text_align ?? pageTheme.text_align,
    };
    layoutAndDrawChildren(page.widgets, page, pageTheme, pageInner, 'p', env, pageInherited);
  }

  // Render top_layer above page content (always full-screen bounds, matches LVGL lv_layer_top)
  if (config.top_layer && Array.isArray(config.top_layer.widgets)) {
    layoutAndDrawChildren(
      config.top_layer.widgets,
      {},
      {},
      { x: 0, y: 0, w: width, h: height },
      'top',
      env,
      rootInherited
    );
  }

  ctx.restore();

  return {
    hits: env.hits,
    hasAnimations: env.hasAnimations,
    widgetCount: env.widgetCount,
    screenBgHex,
    isDarkTheme: isDark,
  };
}
