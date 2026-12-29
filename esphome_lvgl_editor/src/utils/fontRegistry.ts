import { FontDefinition } from '../types/widgets';

export interface ResolvedFont {
  /** CSS font-family stack */
  fontFamily: string;
  /** Size in pixels */
  size: number;
  /** Whether this font includes icon glyphs (Material Icons etc.) */
  hasIcons: boolean;
}

const loadedLinks = new Set<string>();
const loadedFaces = new Set<string>();

function injectLink(href: string) {
  if (typeof document === 'undefined' || loadedLinks.has(href)) return;
  loadedLinks.add(href);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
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
}

/** Convert a gfonts:// family name to a Google Fonts CSS2 URL */
function gfontsUrl(family: string): string {
  const encoded = family.replace(/ /g, '+');
  return `https://fonts.googleapis.com/css2?family=${encoded}:wght@400;600;700&display=swap`;
}

/** Guess a system/web font-family from a local TTF filename */
function familyFromFile(filePath: string): string {
  const name = filePath.split('/').pop()?.toLowerCase() || '';
  if (name.includes('arial')) return "'Arial', sans-serif";
  if (name.includes('roboto')) return "'Roboto', sans-serif";
  if (name.includes('open_sans') || name.includes('opensans')) return "'Open Sans', sans-serif";
  if (name.includes('noto')) return "'Noto Sans', sans-serif";
  if (name.includes('ubuntu')) return "'Ubuntu', sans-serif";
  if (name.includes('lato')) return "'Lato', sans-serif";
  if (name.includes('montserrat')) return "'Montserrat', sans-serif";
  if (name.includes('material')) return "'Material Icons', sans-serif";
  return "Arial, sans-serif";
}

/** Safely convert an ESPHome font.file (string or { type, family, path } object) to a string */
export function resolveFontFileString(file: unknown): string {
  if (typeof file === 'string') return file;
  if (file && typeof file === 'object') {
    const obj = file as Record<string, unknown>;
    if (obj.type === 'gfonts' && typeof obj.family === 'string') {
      return `gfonts://${obj.family}`;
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
         name.includes('fontawesome') || name.includes('fa-');
}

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

    // ---- resolve base font ----
    if (fileStr.startsWith('gfonts://')) {
      const familyName = fileStr.replace('gfonts://', '').split('@')[0];
      injectLink(gfontsUrl(familyName));
      baseFamilies.push(`'${familyName}'`, 'sans-serif');
    } else if (isIconFont(fileStr)) {
      hasIcons = true;
      if (/\.(ttf|otf|woff2?)$/i.test(fileStr)) {
        const localFam = `esphome_font_${font.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
        injectLocalFontFace(localFam, fileStr);
        baseFamilies.push(`'${localFam}'`);
      }
      if (fileStr.toLowerCase().includes('mdi') || fileStr.toLowerCase().includes('materialdesignicons')) {
        injectLink('https://cdn.jsdelivr.net/npm/@mdi/font@7.4.47/css/materialdesignicons.min.css');
        baseFamilies.push("'Material Design Icons'", "'Material Icons'", 'sans-serif');
      } else {
        injectLink('https://fonts.googleapis.com/icon?family=Material+Icons');
        baseFamilies.push("'Material Icons'", 'sans-serif');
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
            baseFamilies = [`'${localExtraFam}'`, ...baseFamilies];
          }
          if (lowerExtra.includes('mdi') || lowerExtra.includes('materialdesignicons')) {
            injectLink('https://cdn.jsdelivr.net/npm/@mdi/font@7.4.47/css/materialdesignicons.min.css');
            baseFamilies = ["'Material Design Icons'", ...baseFamilies];
          } else if (lowerExtra.includes('material')) {
            injectLink('https://fonts.googleapis.com/icon?family=Material+Icons');
            baseFamilies = ["'Material Icons'", ...baseFamilies];
          }
        }
      }
    }

    registry.set(font.id, {
      fontFamily: baseFamilies.join(', '),
      size: font.size || 14,
      hasIcons,
    });
  }

  return registry;
}

/** Cached registry keyed by a JSON fingerprint of the fonts array */
let cachedFonts: FontDefinition[] | null = null;
let cachedRegistry: Map<string, ResolvedFont> | null = null;

export function getFontRegistry(fonts: FontDefinition[] | undefined): Map<string, ResolvedFont> {
  if (!fonts || fonts.length === 0) return new Map();
  // cheap reference equality check — rebuild only when config.fonts changes
  if (fonts === cachedFonts && cachedRegistry) return cachedRegistry;
  cachedFonts = fonts;
  cachedRegistry = buildFontRegistry(fonts);
  return cachedRegistry;
}
