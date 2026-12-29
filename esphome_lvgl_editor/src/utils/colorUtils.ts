// Utility functions for LVGL / ESPHome color and opacity handling

const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  lime: '#00ff00',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  cyan: '#00ffff',
  aqua: '#00ffff',
  magenta: '#ff00ff',
  fuchsia: '#ff00ff',
  silver: '#c0c0c0',
  gray: '#808080',
  grey: '#808080',
  maroon: '#800000',
  olive: '#808000',
  purple: '#800080',
  teal: '#008080',
  navy: '#000080',
  orange: '#ffa500',
  pink: '#ffc0cb',
  brown: '#a52a2a',
  gold: '#ffd700',
  indigo: '#4b0082',
  violet: '#ee82ee',
  darkgray: '#a9a9a9',
  darkgrey: '#a9a9a9',
  lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3',
  darkred: '#8b0000',
  darkgreen: '#006400',
  darkblue: '#00008b',
  darkorange: '#ff8c00',
  lightblue: '#add8e6',
  lightgreen: '#90ee90',
  skyblue: '#87ceeb',
  steelblue: '#4682b4',
  dodgerblue: '#1e90ff',
  tomato: '#ff6347',
  coral: '#ff7f50',
  crimson: '#dc143c',
  khaki: '#f0e68c',
  turquoise: '#40e0d0',
  slateblue: '#6a5acd',
  transparent: 'transparent',
};

export const parseHexColor = (
  hexValue: string | number | { r: number; g: number; b: number } | undefined,
  colorMap?: Record<string, string>
): string => {
  if (hexValue === undefined || hexValue === null || hexValue === '') return '#000000';

  if (typeof hexValue === 'object' && 'r' in hexValue) {
    const r = Math.max(0, Math.min(255, Math.round(hexValue.r || 0))).toString(16).padStart(2, '0');
    const g = Math.max(0, Math.min(255, Math.round(hexValue.g || 0))).toString(16).padStart(2, '0');
    const b = Math.max(0, Math.min(255, Math.round(hexValue.b || 0))).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }

  if (typeof hexValue === 'number') {
    const clamped = Math.max(0, Math.min(0xffffff, Math.round(hexValue)));
    return `#${clamped.toString(16).padStart(6, '0')}`;
  }

  const trimmed = hexValue.toString().trim();
  if (!trimmed) return '#000000';

  // Lookup in ESPHome `color:` definitions (case-sensitive then case-insensitive)
  if (colorMap) {
    if (colorMap[trimmed]) return colorMap[trimmed];
    const lowerKey = trimmed.toLowerCase();
    if (colorMap[lowerKey]) return colorMap[lowerKey];
  }

  // Named CSS / ESPHome colors (e.g. "white", "black", "red", "gray")
  const named = NAMED_COLORS[trimmed.toLowerCase()];
  if (named) return named;

  // rgb(...) or rgba(...) passthrough
  if (/^rgba?\(/i.test(trimmed)) return trimmed;

  // Hex (#RGB, #RRGGBB, 0xRRGGBB, RRGGBB)
  const rawHex = trimmed.replace(/^(#|0x)/i, '');
  if (/^[0-9a-f]{3}$/i.test(rawHex)) {
    const expanded = rawHex.split('').map(c => c + c).join('');
    return `#${expanded.toLowerCase()}`;
  }
  if (/^[0-9a-f]{1,6}$/i.test(rawHex)) {
    return `#${rawHex.padStart(6, '0').toLowerCase()}`;
  }
  if (/^[0-9a-f]{8}$/i.test(rawHex)) {
    return `#${rawHex.slice(0, 6).toLowerCase()}`;
  }

  return '#000000';
};

export const colorToRgb = (color: { r: number; g: number; b: number } | undefined): string => {
  if (!color) return 'rgb(0, 0, 0)';
  return `rgb(${color.r}, ${color.g}, ${color.b})`;
};

// Convert hex color to RGB object
export const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
  const normalized = parseHexColor(hex);
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(normalized);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 0, g: 0, b: 0 };
};

/** Apply an alpha (0..1) to any color value without affecting child element opacity */
export const colorWithAlpha = (
  color: string | number | { r: number; g: number; b: number } | undefined,
  alpha: number,
  colorMap?: Record<string, string>
): string => {
  const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
  if (a <= 0) return 'transparent';
  if (color === undefined || color === null || color === '') return 'transparent';
  const hex = parseHexColor(color, colorMap);
  if (hex === 'transparent') return 'transparent';
  if (a >= 0.999) return hex;
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
};

// Darken a color by a percentage (for gradients)
export const darkenColor = (rgb: { r: number; g: number; b: number }, percent: number): string => {
  const r = Math.max(0, Math.floor(rgb.r * (1 - percent)));
  const g = Math.max(0, Math.floor(rgb.g * (1 - percent)));
  const b = Math.max(0, Math.floor(rgb.b * (1 - percent)));
  return `rgb(${r}, ${g}, ${b})`;
};

// Lighten a color by a percentage
export const lightenColor = (rgb: { r: number; g: number; b: number }, percent: number): string => {
  const r = Math.min(255, Math.floor(rgb.r + (255 - rgb.r) * percent));
  const g = Math.min(255, Math.floor(rgb.g + (255 - rgb.g) * percent));
  const b = Math.min(255, Math.floor(rgb.b + (255 - rgb.b) * percent));
  return `rgb(${r}, ${g}, ${b})`;
};

// Get LVGL opacity value (0-255, 0%-100%, TRANSP/COVER/OPA_*) to 0-1
export const parseOpacity = (opa: string | number | undefined): number => {
  if (opa === undefined || opa === null || opa === '') return 1;

  if (typeof opa === 'string') {
    const upper = opa.trim().toUpperCase().replace(/^LV_/, '');
    if (upper.endsWith('%')) {
      const pct = parseFloat(upper.slice(0, -1));
      if (!Number.isNaN(pct)) return Math.min(1, Math.max(0, pct / 100));
    }
    switch (upper) {
      case 'TRANSP':
      case 'OPA_TRANSP':
      case 'OPA_0':
      case '0':
        return 0;
      case 'COVER':
      case 'OPA_COVER':
      case 'OPA_100':
        return 1;
      case 'OPA_10': return 0.1;
      case 'OPA_20': return 0.2;
      case 'OPA_30': return 0.3;
      case 'OPA_40': return 0.4;
      case 'OPA_50': return 0.5;
      case 'OPA_60': return 0.6;
      case 'OPA_70': return 0.7;
      case 'OPA_80': return 0.8;
      case 'OPA_90': return 0.9;
      default: {
        const num = Number(upper);
        if (!Number.isNaN(num)) {
          return Math.min(1, Math.max(0, num <= 1 && upper.includes('.') ? num : num / 255));
        }
        return 1;
      }
    }
  }

  if (typeof opa === 'number') {
    if (opa <= 0) return 0;
    if (opa <= 1 && !Number.isInteger(opa)) return opa;
    return Math.min(1, Math.max(0, opa / 255));
  }

  return 1;
};

/** Resolve LVGL radius (number, "CIRCLE", 0x7FFF / 32767) to CSS borderRadius string */
export const parseRadiusCss = (radius: string | number | undefined, fallbackPx = 0): string => {
  if (radius === undefined || radius === null || radius === '') {
    return `${fallbackPx}px`;
  }
  if (typeof radius === 'string') {
    const upper = radius.trim().toUpperCase();
    if (upper === 'CIRCLE' || upper === 'LV_RADIUS_CIRCLE') return '9999px';
    const num = parseFloat(upper);
    if (Number.isFinite(num)) return num >= 32767 ? '9999px' : `${num}px`;
    return `${fallbackPx}px`;
  }
  if (typeof radius === 'number' && Number.isFinite(radius)) {
    return radius >= 32767 ? '9999px' : `${radius}px`;
  }
  return `${fallbackPx}px`;
};
