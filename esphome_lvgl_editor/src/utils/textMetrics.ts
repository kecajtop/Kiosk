import { FontDefinition } from '../types/widgets';
import {
  resolveFontFileString,
  parseFontStyleFromSpec,
  ensureMontserratLoaded,
  ensureUnsciiLoaded,
  ensureGlyphFontsForText,
  getFontRegistry,
} from './fontRegistry';

export interface ResolvedPreviewFont {
  fontSizePx: number;
  fontSize: string;
  fontFamily: string;
  fontWeight: string;
  fontStyle: 'normal' | 'italic';
  hasIcons: boolean;
}

export interface PreviewTextMeasureOptions {
  text: string;
  fontId?: string;
  fonts?: FontDefinition[];
  textLetterSpace?: number;
  textLineSpace?: number;
  padAll?: number;
  padVer?: number;
  padHor?: number;
  padTop?: number;
  padRight?: number;
  padBottom?: number;
  padLeft?: number;
  extraHorizontalPadding?: number;
  extraVerticalPadding?: number;
  minWidth?: number;
  minHeight?: number;
  forceUppercase?: boolean;
}

export interface PreviewTextMetrics extends ResolvedPreviewFont {
  width: number;
  height: number;
  lineHeight: number;
  letterSpace: number;
  lineSpace: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
}

const DEFAULT_LVGL_FAMILY = "'Montserrat', 'Font Awesome 6 Free', 'Material Design Icons', 'Material Icons', sans-serif";

const resolveFontFamilyFromFile = (filePath: string): string => {
  const name = filePath.split('/').pop()?.toLowerCase() || '';
  if (name.includes('arial')) return "'Arial', 'Font Awesome 6 Free', 'Material Design Icons', sans-serif";
  if (name.includes('roboto')) return "'Roboto', 'Font Awesome 6 Free', 'Material Design Icons', sans-serif";
  if (name.includes('open_sans') || name.includes('opensans')) return "'Open Sans', 'Font Awesome 6 Free', 'Material Design Icons', sans-serif";
  if (name.includes('noto')) return "'Noto Sans', 'Font Awesome 6 Free', 'Material Design Icons', sans-serif";
  if (name.includes('ubuntu')) return "'Ubuntu', 'Font Awesome 6 Free', 'Material Design Icons', sans-serif";
  if (name.includes('lato')) return "'Lato', 'Font Awesome 6 Free', 'Material Design Icons', sans-serif";
  if (name.includes('inter')) return "'Inter', 'Font Awesome 6 Free', 'Material Design Icons', sans-serif";
  if (name.includes('montserrat')) {
    ensureMontserratLoaded();
    return DEFAULT_LVGL_FAMILY;
  }
  if (name.includes('materialdesignicons') || name.includes('mdi')) return "'Material Design Icons', 'Material Icons', sans-serif";
  if (name.includes('material')) return "'Material Icons', sans-serif";
  return DEFAULT_LVGL_FAMILY;
};

export const resolvePreviewFont = (fontId: string | undefined, fonts?: FontDefinition[]): ResolvedPreviewFont => {
  if (fontId && fonts && fonts.length > 0) {
    const registry = getFontRegistry(fonts);
    const regEntry = registry.get(fontId);
    if (regEntry) {
      return {
        fontSizePx: regEntry.size,
        fontSize: `${regEntry.size}px`,
        fontFamily: regEntry.fontFamily,
        fontWeight: regEntry.weight,
        fontStyle: regEntry.italic ? 'italic' : 'normal',
        hasIcons: regEntry.hasIcons,
      };
    }

    const font = fonts.find(entry => entry.id === fontId);
    if (font) {
      const fileStr = resolveFontFileString(font.file);
      const { weight, italic } = parseFontStyleFromSpec(font.file);
      const cleanGfont = fileStr.startsWith('gfonts://')
        ? fileStr.replace('gfonts://', '').split('@')[0].trim()
        : '';
      return {
        fontSizePx: font.size || 14,
        fontSize: `${font.size || 14}px`,
        fontFamily: cleanGfont
          ? `'${cleanGfont}', 'Font Awesome 6 Free', 'Material Design Icons', sans-serif`
          : resolveFontFamilyFromFile(fileStr),
        fontWeight: weight,
        fontStyle: italic ? 'italic' : 'normal',
        hasIcons: false,
      };
    }
  }

  // Built-in ESPHome LVGL fonts (`montserrat_10`..`montserrat_48`, `unscii_8`, `unscii_16`, `simsun_16_cjk`, etc.)
  let size = 14;
  let family = DEFAULT_LVGL_FAMILY;
  let weight = '400';

  if (fontId) {
    const lower = fontId.trim().toLowerCase();
    if (lower.startsWith('unscii')) {
      ensureUnsciiLoaded();
      family = "'Press Start 2P', 'Courier New', monospace";
    } else if (lower.startsWith('montserrat') || !lower) {
      ensureMontserratLoaded();
      family = DEFAULT_LVGL_FAMILY;
    } else {
      ensureMontserratLoaded();
    }
    if (lower.includes('bold')) weight = '700';
    else if (lower.includes('semibold')) weight = '600';
    else if (lower.includes('medium')) weight = '500';
    else if (lower.includes('light')) weight = '300';

    const match = lower.match(/(\d+)$/);
    if (match) {
      size = parseInt(match[1], 10);
    } else if (lower.includes('large') || lower.includes('big')) {
      size = 32;
    } else if (lower.includes('medium')) {
      size = 20;
    } else if (lower.includes('small') || lower.includes('tiny') || lower.includes('_sm')) {
      size = 12;
    }
  } else {
    // LVGL default font is lv_font_montserrat_14
    ensureMontserratLoaded();
  }

  return {
    fontSizePx: size,
    fontSize: `${size}px`,
    fontFamily: family,
    fontWeight: weight,
    fontStyle: 'normal',
    hasIcons: false,
  };
};

const getPaddingValue = (specific: number | undefined, axis: number | undefined, all: number | undefined) =>
  specific ?? axis ?? all ?? 0;

export const measurePreviewText = (options: PreviewTextMeasureOptions): PreviewTextMetrics => {
  const rawText = String(options.text ?? '');
  const text = options.forceUppercase ? rawText.toUpperCase() : rawText;
  ensureGlyphFontsForText(text);
  const font = resolvePreviewFont(options.fontId, options.fonts);
  const letterSpace = options.textLetterSpace ?? 0;
  const lineSpace = options.textLineSpace ?? 0;
  const paddingTop = getPaddingValue(options.padTop, options.padVer, options.padAll);
  const paddingRight = getPaddingValue(options.padRight, options.padHor, options.padAll);
  const paddingBottom = getPaddingValue(options.padBottom, options.padVer, options.padAll);
  const paddingLeft = getPaddingValue(options.padLeft, options.padHor, options.padAll);
  const lines = String(text || ' ').split('\n');
  const estimatedLineHeight = Math.ceil(font.fontSizePx * (font.hasIcons ? 1.05 : 1.24));
  const averageCharWidth = Math.ceil(font.fontSizePx * 0.62);
  const extraHorizontalPadding = options.extraHorizontalPadding ?? 0;
  const extraVerticalPadding = options.extraVerticalPadding ?? 0;

  const estimateWidth = () => {
    const widestLine = lines.reduce((max, line) => {
      const glyphWidth = Math.ceil(line.length * averageCharWidth);
      const spacingWidth = Math.max(0, line.length - 1) * letterSpace;
      return Math.max(max, glyphWidth + spacingWidth);
    }, 0);
    return Math.max(
      options.minWidth ?? 0,
      widestLine + paddingLeft + paddingRight + extraHorizontalPadding + 2,
    );
  };

  const estimateHeight = () => Math.max(
    options.minHeight ?? 0,
    lines.length * estimatedLineHeight + Math.max(0, lines.length - 1) * lineSpace + paddingTop + paddingBottom + extraVerticalPadding,
    estimatedLineHeight + paddingTop + paddingBottom,
  );

  if (typeof document === 'undefined') {
    return {
      ...font,
      width: estimateWidth(),
      height: estimateHeight(),
      lineHeight: estimatedLineHeight,
      letterSpace,
      lineSpace,
      paddingTop,
      paddingRight,
      paddingBottom,
      paddingLeft,
    };
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    return {
      ...font,
      width: estimateWidth(),
      height: estimateHeight(),
      lineHeight: estimatedLineHeight,
      letterSpace,
      lineSpace,
      paddingTop,
      paddingRight,
      paddingBottom,
      paddingLeft,
    };
  }

  context.font = `${font.fontStyle} ${font.fontWeight} ${font.fontSizePx}px ${font.fontFamily}`;
  const measuredLines = lines.map(line => {
    const metrics = context.measureText(line || ' ');
    return {
      width: Math.ceil(metrics.width + Math.max(0, line.length - 1) * letterSpace),
      height: Math.ceil(
        (metrics.actualBoundingBoxAscent || font.fontSizePx * 0.85) +
        (metrics.actualBoundingBoxDescent || font.fontSizePx * 0.22),
      ),
    };
  });
  const lineHeight = Math.max(...measuredLines.map(line => line.height), estimatedLineHeight);
  const textWidth = measuredLines.reduce((max, line) => Math.max(max, line.width), 0);
  const textHeight = lines.length * lineHeight + Math.max(0, lines.length - 1) * lineSpace;

  return {
    ...font,
    width: Math.max(options.minWidth ?? 0, textWidth + paddingLeft + paddingRight + extraHorizontalPadding + 2),
    height: Math.max(options.minHeight ?? 0, textHeight + paddingTop + paddingBottom + extraVerticalPadding),
    lineHeight,
    letterSpace,
    lineSpace,
    paddingTop,
    paddingRight,
    paddingBottom,
    paddingLeft,
  };
};
