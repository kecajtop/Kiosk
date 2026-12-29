import { FontDefinition } from '../types/widgets';

export interface ResolvedFont {
  /** CSS font-family stack */
  fontFamily: string;
  /** Size in pixels */
  size: number;
  /** CSS font-weight (e.g. '400', '700') parsed from font file/spec */
  weight: string;
  /** CSS font-style ('normal' | 'italic') */
  italic: boolean;
  /** Whether this font includes icon glyphs (Material Icons / MDI / FontAwesome) */
  hasIcons: boolean;
}

const loadedLinks = new Set<string>();
const loadedFaces = new Set<string>();

function triggerFontLoad(family: string, weight = '400'): void {
  if (typeof document === 'undefined') return;
  const fontsApi = (document as any).fonts;
  if (!fontsApi || typeof fontsApi.load !== 'function') return;
  try {
    fontsApi.load(`${weight} 24px "${family}"`).catch(() => {});
  } catch { /* ignore */ }
}

function injectLink(href: string, preloadFamily?: string, preloadWeight = '400') {
  if (typeof document === 'undefined') return;
  if (loadedLinks.has(href)) {
    if (preloadFamily) triggerFontLoad(preloadFamily, preloadWeight);
    return;
  }
  loadedLinks.add(href);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  if (preloadFamily) {
    link.onload = () => triggerFontLoad(preloadFamily, preloadWeight);
  }
  document.head.appendChild(link);
}

/** Lazily load Google Font Montserrat for LVGL built-in `montserrat_*` fonts */
export function ensureMontserratLoaded(): void {
  injectLink('https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700&display=swap', 'Montserrat');
}

/** Lazily load authentic 8x8 bitmap pixel font for LVGL built-in `unscii_8` / `unscii_16` */
export function ensureUnsciiLoaded(): void {
  injectLink('https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap', 'Press Start 2P');
}

/** Lazily load Material Design Icons webfont when U+F0000–U+FFFFF glyphs appear */
export function ensureMdiLoaded(): void {
  injectLink('https://cdn.jsdelivr.net/npm/@mdi/font@7.4.47/css/materialdesignicons.min.css', 'Material Design Icons');
}

/** Lazily load FontAwesome 6 Free Solid for LVGL built-in symbols (U+F000–U+F8FF) */
export function ensureLvglSymbolsLoaded(): void {
  injectLink('https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.5.2/css/solid.min.css', 'Font Awesome 6 Free', '900');
  injectLink('https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.5.2/css/fontawesome.min.css');
}

/** Inspect rendered text and trigger lazy icon/symbol webfont loading if PUA glyphs exist */
export function ensureGlyphFontsForText(text: string): { hasMdi: boolean; hasLvglSymbol: boolean } {
  let hasMdi = false;
  let hasLvglSymbol = false;
  if (!text) return { hasMdi, hasLvglSymbol };
  for (let i = 0; i < text.length; i++) {
    const cp = text.codePointAt(i);
    if (cp === undefined) continue;
    if (cp > 0xffff) i++; // advance surrogate pair
    if (cp >= 0xf0000 && cp <= 0xfffff) {
      hasMdi = true;
    } else if (cp >= 0xf000 && cp <= 0xf8ff) {
      hasLvglSymbol = true;
    }
    if (hasMdi && hasLvglSymbol) break;
  }
  if (hasMdi) ensureMdiLoaded();
  if (hasLvglSymbol) ensureLvglSymbolsLoaded();
  return { hasMdi, hasLvglSymbol };
}

/** Register a local TTF/OTF/WOFF font served from /homeassistant/esphome via our add-on backend */
function injectLocalFontFace(familyName: string, relPath: string): void {
  if (typeof document === 'undefined') return;
  const clean = relPath.replace(/^\/+/, '').replace(/\\/g, '/');
  if (!/\.(ttf|otf|woff2?)$/i.test(clean)) return;
  const key = `${familyName}::${clean}`;
  if (loadedFaces.has(key)) return;
  loadedFaces.add(key);
  const encoded = clean.split('/').map(encodeURIComponent).join('/');
  const style = document.createElement('style');
  style.textContent = `@font-face { font-family: '${familyName}'; src: url('api/esphome/asset/${encoded}'); font-display: swap; }`;
  document.head.appendChild(style);
  triggerFontLoad(familyName);
}

/** Convert a gfonts:// family name to a Google Fonts CSS2 URL */
function gfontsUrl(family: string): string {
  const encoded = family.trim().replace(/ /g, '+');
  return `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700&display=swap`;
}

/** Parse CSS font-weight and italic from ESPHome font.file (string or object) */
export function parseFontStyleFromSpec(file: unknown): { weight: string; italic: boolean } {
  let weight = '400';
  let italic = false;

  if (file && typeof file === 'object') {
    const obj = file as Record<string, unknown>;
    if (obj.italic === true || obj.italic === 'true') italic = true;
    if (obj.weight !== undefined && obj.weight !== null) {
      const w = String(obj.weight).toLowerCase().trim();
      if (/^\d{3}$/.test(w)) weight = w;
      else if (w === 'thin') weight = '100';
      else if (w === 'extra-light' || w === 'extralight') weight = '200';
      else if (w === 'light') weight = '300';
      else if (w === 'regular' || w === 'normal') weight = '400';
      else if (w === 'medium') weight = '500';
      else if (w === 'semi-bold' || w === 'semibold') weight = '600';
      else if (w === 'bold') weight = '700';
      else if (w === 'extra-bold' || w === 'extrabold') weight = '800';
      else if (w === 'black') weight = '900';
    }
  }

  const str = resolveFontFileString(file);
  if (str) {
    const atMatch = /@(\d{3})/.exec(str);
    if (atMatch) weight = atMatch[1];
    const lower = str.toLowerCase();
    if (lower.includes('italic') || lower.includes('oblique')) italic = true;
    if (weight === '400') {
      if (lower.includes('extrabold') || lower.includes('extra_bold') || lower.includes('extra-bold')) weight = '800';
      else if (lower.includes('semibold') || lower.includes('semi_bold') || lower.includes('semi-bold')) weight = '600';
      else if (lower.includes('bold')) weight = '700';
      else if (lower.includes('black') || lower.includes('heavy')) weight = '900';
      else if (lower.includes('medium')) weight = '500';
      else if (lower.includes('extralight') || lower.includes('extra_light')) weight = '200';
      else if (lower.includes('light')) weight = '300';
      else if (lower.includes('thin')) weight = '100';
    }
  }

  return { weight, italic };
}

/** Guess a system/web font-family from a local TTF filename */
function familyFromFile(filePath: string): string {
  const name = filePath.split('/').pop()?.toLowerCase() || '';
  if (name.includes('arial')) return "'Arial', sans-serif";
  if (name.includes('roboto')) {
    injectLink(gfontsUrl('Roboto'));
    return "'Roboto', sans-serif";
  }
  if (name.includes('open_sans') || name.includes('opensans')) {
    injectLink(gfontsUrl('Open Sans'));
    return "'Open Sans', sans-serif";
  }
  if (name.includes('noto')) {
    injectLink(gfontsUrl('Noto Sans'));
    return "'Noto Sans', sans-serif";
  }
  if (name.includes('ubuntu')) {
    injectLink(gfontsUrl('Ubuntu'));
    return "'Ubuntu', sans-serif";
  }
  if (name.includes('lato')) {
    injectLink(gfontsUrl('Lato'));
    return "'Lato', sans-serif";
  }
  if (name.includes('inter')) {
    injectLink(gfontsUrl('Inter'));
    return "'Inter', sans-serif";
  }
  if (name.includes('montserrat')) {
    ensureMontserratLoaded();
    return "'Montserrat', sans-serif";
  }
  if (name.includes('materialdesignicons') || name.includes('mdi')) {
    ensureMdiLoaded();
    return "'Material Design Icons', sans-serif";
  }
  if (name.includes('material')) return "'Material Icons', sans-serif";
  return "'Montserrat', Arial, sans-serif";
}

/** Safely convert an ESPHome font.file (string or { type, family, path } object) to a string */
export function resolveFontFileString(file: unknown): string {
  if (typeof file === 'string') return file;
  if (file && typeof file === 'object') {
    const obj = file as Record<string, unknown>;
    if (obj.type === 'gfonts' && typeof obj.family === 'string') {
      const w = obj.weight !== undefined ? `@${obj.weight}` : '';
      return `gfonts://${obj.family}${w}`;
    }
    if (typeof obj.path === 'string') return obj.path;
    if (typeof obj.family === 'string') return `gfonts://${obj.family}`;
  }
  return '';
}

/** Check if a font file path is for an icon / glyph font */
function isIconFont(filePath: string): boolean {
  const name = filePath.toLowerCase();
  return name.includes('material') || name.includes('mdi') || name.includes('icons') ||
         name.includes('fontawesome') || name.includes('fa-') || name.includes('weather') ||
         name.includes('symbols');
}

const SYMBOL_FALLBACKS = ["'Font Awesome 6 Free'", "'Material Design Icons'", "'Material Icons'", 'sans-serif'];

/**
 * Build a registry mapping font-id → ResolvedFont.
 * Side effect: injects CSS <link> tags to load remote fonts.
 */
export function buildFontRegistry(fonts: FontDefinition[]): Map<string, ResolvedFont> {
  const registry = new Map<string, ResolvedFont>();

  for (const font of fonts) {
    let baseFamilies: string[] = [];
    let hasIcons = false;
    const fileStr = resolveFontFileString(font.file);
    const { weight, italic } = parseFontStyleFromSpec(font.file);

    // ---- resolve base font ----
    if (fileStr.startsWith('gfonts://')) {
      const familyName = fileStr.replace('gfonts://', '').split('@')[0].trim();
      injectLink(gfontsUrl(familyName), familyName, weight);
      baseFamilies.push(`'${familyName}'`);
    } else if (isIconFont(fileStr)) {
      hasIcons = true;
      if (/\.(ttf|otf|woff2?)$/i.test(fileStr)) {
        const localFam = `esphome_font_${font.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
        injectLocalFontFace(localFam, fileStr);
        baseFamilies.push(`'${localFam}'`);
      }
      if (fileStr.toLowerCase().includes('mdi') || fileStr.toLowerCase().includes('materialdesignicons')) {
        ensureMdiLoaded();
        baseFamilies.push("'Material Design Icons'", "'Material Icons'");
      } else if (fileStr.toLowerCase().includes('fontawesome') || fileStr.toLowerCase().includes('fa-')) {
        ensureLvglSymbolsLoaded();
        baseFamilies.push("'Font Awesome 6 Free'");
      } else {
        injectLink('https://fonts.googleapis.com/icon?family=Material+Icons');
        baseFamilies.push("'Material Icons'");
      }
    } else {
      if (/\.(ttf|otf|woff2?)$/i.test(fileStr)) {
        const localFam = `esphome_font_${font.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
        injectLocalFontFace(localFam, fileStr);
        baseFamilies.push(`'${localFam}'`);
      }
      baseFamilies.push(familyFromFile(fileStr));
    }

    // ---- resolve extras (icon/glyph fonts) ----
    if (font.extras && font.extras.length > 0) {
      for (const extra of font.extras) {
        const extraFile = resolveFontFileString(extra?.file);
        if (!extraFile) continue;
        if (isIconFont(extraFile)) {
          hasIcons = true;
          const lowerExtra = extraFile.toLowerCase();
          if (/\.(ttf|otf|woff2?)$/i.test(extraFile)) {
            const localExtraFam = `esphome_extra_${font.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
            injectLocalFontFace(localExtraFam, extraFile);
            baseFamilies = [...baseFamilies, `'${localExtraFam}'`];
          }
          if (lowerExtra.includes('mdi') || lowerExtra.includes('materialdesignicons')) {
            ensureMdiLoaded();
            baseFamilies = [...baseFamilies, "'Material Design Icons'"];
          } else if (lowerExtra.includes('fontawesome') || lowerExtra.includes('fa-')) {
            ensureLvglSymbolsLoaded();
            baseFamilies = [...baseFamilies, "'Font Awesome 6 Free'"];
          } else if (lowerExtra.includes('material')) {
            injectLink('https://fonts.googleapis.com/icon?family=Material+Icons');
            baseFamilies = [...baseFamilies, "'Material Icons'"];
          }
        }
      }
    }

    // Append LVGL symbol / MDI fallbacks at the end so text uses the primary font first
    // and PUA icon codepoints automatically fall back to icon webfonts instead of tofu boxes.
    const seen = new Set<string>();
    const combined: string[] = [];
    for (const item of [...baseFamilies, ...SYMBOL_FALLBACKS]) {
      for (const part of item.split(',').map((s) => s.trim()).filter(Boolean)) {
        if (!seen.has(part)) {
          seen.add(part);
          combined.push(part);
        }
      }
    }

    registry.set(font.id, {
      fontFamily: combined.join(', '),
      size: font.size || 14,
      weight,
      italic,
      hasIcons,
    });
  }

  return registry;
}

/** Cached registry keyed by reference equality on the fonts array */
let cachedFonts: FontDefinition[] | null = null;
let cachedRegistry: Map<string, ResolvedFont> | null = null;

export function getFontRegistry(fonts: FontDefinition[] | undefined): Map<string, ResolvedFont> {
  if (!fonts || fonts.length === 0) return new Map();
  if (fonts === cachedFonts && cachedRegistry) return cachedRegistry;
  cachedFonts = fonts;
  cachedRegistry = buildFontRegistry(fonts);
  return cachedRegistry;
}
