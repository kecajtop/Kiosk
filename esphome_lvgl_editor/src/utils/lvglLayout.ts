import React from 'react';
import { Widget } from '../types/widgets';

export type LayoutMode = 'flex' | 'grid' | null;

export interface ParsedLayout {
  mode: LayoutMode;
  flexDirection?: React.CSSProperties['flexDirection'];
  flexWrap?: React.CSSProperties['flexWrap'];
  justifyContent?: string;
  alignItems?: string;
  alignContent?: string;
  gridTemplateColumns?: string;
  gridTemplateRows?: string;
  gridColsRaw?: any[];
  gridRowsRaw?: any[];
  /** Parent-level default cell alignment in LVGL GRID (defaults to 'START') */
  gridDefaultXAlign?: string;
  gridDefaultYAlign?: string;
  rowGap: number;
  columnGap: number;
}

export const resolveDimPx = (dim: number | string | undefined, parentDim: number, fallback: number): number => {
  if (typeof dim === 'number' && Number.isFinite(dim)) return dim;
  if (typeof dim === 'string') {
    const trimmed = dim.trim();
    if (trimmed.endsWith('%')) {
      const pct = parseFloat(trimmed.slice(0, -1));
      if (Number.isFinite(pct)) return (pct / 100) * parentDim;
    }
    const num = parseFloat(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return fallback;
};

export const lvglFlexAlignToCss = (val: unknown, fallback = 'flex-start'): string => {
  const s = String(val || '').toUpperCase().trim();
  switch (s) {
    case 'START': return 'flex-start';
    case 'CENTER': return 'center';
    case 'END': return 'flex-end';
    case 'SPACE_BETWEEN': return 'space-between';
    case 'SPACE_AROUND': return 'space-around';
    case 'SPACE_EVENLY': return 'space-evenly';
    default: return fallback;
  }
};

export const lvglGridAlignToCss = (val: unknown, fallback = 'stretch'): string => {
  const s = String(val || '').toUpperCase().trim();
  switch (s) {
    case 'START': return 'start';
    case 'CENTER': return 'center';
    case 'END': return 'end';
    case 'STRETCH': return 'stretch';
    case 'SPACE_BETWEEN': return 'space-between';
    case 'SPACE_AROUND': return 'space-around';
    case 'SPACE_EVENLY': return 'space-evenly';
    default: return fallback;
  }
};

export const lvglTrackToCss = (track: unknown): string => {
  if (typeof track === 'number' && Number.isFinite(track)) return `${track}px`;
  const s = String(track ?? '').trim();
  const upper = s.toUpperCase();
  if (!upper || upper === 'CONTENT' || upper === 'SIZE_CONTENT') return 'auto';
  const frMatch = /^FR\(\s*(\d+(?:\.\d+)?)\s*\)$/.exec(upper);
  if (frMatch) return `${frMatch[1]}fr`;
  if (/^\d+(?:\.\d+)?%$/.test(s)) return s;
  const num = parseFloat(s);
  if (Number.isFinite(num)) return `${num}px`;
  return '1fr';
};

export const parseLayoutInfo = (source: any, fallbackStyles?: Record<string, any>): ParsedLayout => {
  const rawLayout = source?.layout ?? fallbackStyles?.layout;
  const layoutObj = (rawLayout && typeof rawLayout === 'object' && !Array.isArray(rawLayout)) ? rawLayout : null;
  const layoutType = typeof rawLayout === 'string'
    ? rawLayout.toUpperCase()
    : String(layoutObj?.type || '').toUpperCase();

  const isShorthandFlex = layoutType === 'VERTICAL' || layoutType === 'HORIZONTAL';
  const defaultGap = isShorthandFlex
    ? Number(source?.pad_all ?? fallbackStyles?.pad_all ?? 4)
    : 4;
  const rowGap = Number(source?.pad_row ?? layoutObj?.pad_row ?? fallbackStyles?.pad_row ?? defaultGap);
  const columnGap = Number(source?.pad_column ?? layoutObj?.pad_column ?? fallbackStyles?.pad_column ?? defaultGap);

  const gridShorthand = typeof rawLayout === 'string' ? /^(\d+)\s*[xX]\s*(\d+)$/.exec(rawLayout.trim()) : null;
  const gridCols = layoutObj?.grid_columns ?? layoutObj?.grid_cols ?? source?.grid_columns ?? source?.grid_cols;
  const gridRows = layoutObj?.grid_rows ?? source?.grid_rows;
  const isGrid = layoutType === 'GRID' || Boolean(gridShorthand) || (Array.isArray(gridCols) && gridCols.length > 0) || (Array.isArray(gridRows) && gridRows.length > 0);

  if (isGrid) {
    const colsArr = Array.isArray(gridCols) && gridCols.length > 0
      ? gridCols
      : (gridShorthand ? Array.from({ length: Math.max(1, parseInt(gridShorthand[2], 10)) }, () => 'FR(1)') : []);
    const rowsArr = Array.isArray(gridRows) && gridRows.length > 0
      ? gridRows
      : (gridShorthand ? Array.from({ length: Math.max(1, parseInt(gridShorthand[1], 10)) }, () => 'FR(1)') : []);
    const fallbackCellAlign = gridShorthand ? 'CENTER' : 'START';
    const defCellX = String(layoutObj?.grid_cell_x_align ?? source?.grid_cell_x_align ?? fallbackCellAlign).toUpperCase();
    const defCellY = String(layoutObj?.grid_cell_y_align ?? source?.grid_cell_y_align ?? fallbackCellAlign).toUpperCase();
    return {
      mode: 'grid',
      gridTemplateColumns: colsArr.length > 0 ? colsArr.map(lvglTrackToCss).join(' ') : undefined,
      gridTemplateRows: rowsArr.length > 0 ? rowsArr.map(lvglTrackToCss).join(' ') : undefined,
      gridColsRaw: colsArr,
      gridRowsRaw: rowsArr,
      gridDefaultXAlign: defCellX,
      gridDefaultYAlign: defCellY,
      justifyContent: lvglGridAlignToCss(layoutObj?.grid_column_align, 'stretch'),
      alignContent: lvglGridAlignToCss(layoutObj?.grid_row_align, 'stretch'),
      rowGap,
      columnGap,
    };
  }

  const rawFlexFlow = String(
    source?.flex_flow
    ?? layoutObj?.flex_flow
    ?? fallbackStyles?.flex_flow
    ?? (layoutType === 'VERTICAL' ? 'COLUMN' : (layoutType === 'HORIZONTAL' ? 'ROW' : ''))
  ).toUpperCase();
  const isFlex = layoutType === 'FLEX' || layoutType === 'VERTICAL' || layoutType === 'HORIZONTAL' || Boolean(rawFlexFlow);
  if (isFlex) {
    const flexDirection: React.CSSProperties['flexDirection'] =
      rawFlexFlow.startsWith('COLUMN_REVERSE') ? 'column-reverse' :
      rawFlexFlow.startsWith('COLUMN') ? 'column' :
      rawFlexFlow.startsWith('ROW_REVERSE') ? 'row-reverse' : 'row';
    const flexWrap: React.CSSProperties['flexWrap'] = rawFlexFlow.includes('WRAP') ? 'wrap' : 'nowrap';
    const mainAlign = source?.flex_align_main ?? source?.flex_align ?? layoutObj?.flex_align_main ?? 'START';
    const crossAlign = source?.flex_align_cross ?? layoutObj?.flex_align_cross ?? 'START';
    const trackAlign = source?.flex_align_track ?? layoutObj?.flex_align_track ?? 'START';
    return {
      mode: 'flex',
      flexDirection,
      flexWrap,
      justifyContent: lvglFlexAlignToCss(mainAlign, 'flex-start'),
      alignItems: lvglFlexAlignToCss(crossAlign, 'flex-start'),
      alignContent: lvglFlexAlignToCss(trackAlign, 'flex-start'),
      rowGap,
      columnGap,
    };
  }

  return { mode: null, rowGap, columnGap };
};

export const computeGridCellCss = (
  widget: Widget,
  defaultXAlign = 'START',
  defaultYAlign = 'START'
): React.CSSProperties => {
  const w = widget as any;
  const style: React.CSSProperties = {};
  if (typeof w.grid_cell_column_pos === 'number') {
    const span = typeof w.grid_cell_column_span === 'number' && w.grid_cell_column_span > 1 ? w.grid_cell_column_span : 1;
    style.gridColumn = `${w.grid_cell_column_pos + 1} / span ${span}`;
  } else if (typeof w.grid_cell_column_span === 'number' && w.grid_cell_column_span > 1) {
    style.gridColumn = `span ${w.grid_cell_column_span}`;
  }
  if (typeof w.grid_cell_row_pos === 'number') {
    const span = typeof w.grid_cell_row_span === 'number' && w.grid_cell_row_span > 1 ? w.grid_cell_row_span : 1;
    style.gridRow = `${w.grid_cell_row_pos + 1} / span ${span}`;
  } else if (typeof w.grid_cell_row_span === 'number' && w.grid_cell_row_span > 1) {
    style.gridRow = `span ${w.grid_cell_row_span}`;
  }
  style.justifySelf = lvglGridAlignToCss(w.grid_cell_x_align ?? defaultXAlign, 'start');
  style.alignSelf = lvglGridAlignToCss(w.grid_cell_y_align ?? defaultYAlign, 'start');
  return style;
};
