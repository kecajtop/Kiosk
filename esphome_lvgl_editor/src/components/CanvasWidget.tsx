import React, { useRef, useEffect, useLayoutEffect, useState } from 'react';
import { Widget } from '../types/widgets';
import { useEditorStore } from '../store/editorStore';
import { parseHexColor, parseOpacity, colorWithAlpha, parseRadiusCss } from '../utils/colorUtils';
import { getFontRegistry, ensureGlyphFontsForText } from '../utils/fontRegistry';
import { measurePreviewText, resolvePreviewFont } from '../utils/textMetrics';
import { normalizeStyleNames } from '../utils/yamlConverter';
import { LayoutMode, parseLayoutInfo, computeGridCellCss, resolveDimPx } from '../utils/lvglLayout';
import { resolveImageUrl, isWidgetInitiallyChecked, computeArcGeometry, resolveRuntimePreviewText, resolveRuntimePreviewValue } from '../emulator/lvglEmulator';

interface CanvasWidgetProps {
  widget: Widget;
  isSelected: boolean;
  isTopLayer?: boolean;
  widgetPath?: string;
  inLayoutMode?: LayoutMode;
  gridDefaultXAlign?: string;
  gridDefaultYAlign?: string;
  defaultTextColor?: string;
  defaultTextFont?: string;
  defaultTextAlign?: string;
  isDark?: boolean;
  parentBounds?: {
    width: number;
    height: number;
    offsetX?: number;
    offsetY?: number;
  };
}

export const CanvasWidget: React.FC<CanvasWidgetProps> = ({
  widget,
  isSelected,
  isTopLayer = false,
  widgetPath,
  inLayoutMode = null,
  gridDefaultXAlign = 'START',
  gridDefaultYAlign = 'START',
  defaultTextColor,
  defaultTextFont,
  defaultTextAlign,
  isDark = false,
  parentBounds
}) => {
  const { updateWidget, updateNestedWidget, selectWidget, selectWidgetByPath, selectedWidgetPath, displaySize, previewScale, previewMode, updateTopLayerWidget, snapToGrid, snapSize, config, editMode, currentPageId, setCurrentPage } = useEditorStore();
  const scaleFactor = previewScale / 100;
  const boundsWidth = parentBounds?.width ?? displaySize.width;
  const boundsHeight = parentBounds?.height ?? displaySize.height;
  const boundsOffsetX = parentBounds?.offsetX ?? 0;
  const boundsOffsetY = parentBounds?.offsetY ?? 0;

  // Execute an lvgl action object from on_press/on_click
  const executePageAction = (then: any) => {
    if (!then) return;
    const actions = Array.isArray(then) ? then : [then];
    for (const action of actions) {
      if (!action || typeof action !== 'object') continue;
      if ('lvgl.page.show' in action) {
        const target = action['lvgl.page.show'];
        if (target && config.pages.find(p => p.id === target)) setCurrentPage(target);
      } else if ('lvgl.page.next' in action) {
        const pages = config.pages;
        const idx = pages.findIndex(p => p.id === currentPageId);
        if (idx < pages.length - 1) setCurrentPage(pages[idx + 1].id);
      } else if ('lvgl.page.previous' in action) {
        const pages = config.pages;
        const idx = pages.findIndex(p => p.id === currentPageId);
        if (idx > 0) setCurrentPage(pages[idx - 1].id);
      }
    }
  };
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [resizeDirection, setResizeDirection] = useState<string>('');
  const [dragStart, setDragStart] = useState({ x: 0, y: 0, width: 0, height: 0, origX: 0, origY: 0 });
  const [measuredBox, setMeasuredBox] = useState<{ width: number; height: number } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [(widget as any).src]);

  const normalizeOptions = (opts: unknown): string[] => {
    if (Array.isArray(opts)) return opts.map(String);
    if (typeof opts === 'string') return opts.split('\n').filter((line) => line.length > 0);
    return [];
  };

  useLayoutEffect(() => {
    const el = widgetRef.current;
    if (!el || inLayoutMode || !widget.align || widget.type === 'line') return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (w > 0 && h > 0) {
      setMeasuredBox((prev) =>
        prev && Math.abs(prev.width - w) < 0.5 && Math.abs(prev.height - h) < 0.5
          ? prev
          : { width: w, height: h }
      );
    }
  }, [widget, boundsWidth, boundsHeight, scaleFactor, inLayoutMode]);
  
  // Only allow interaction if we're in the correct edit mode
  const isInteractive = isTopLayer ? editMode === 'top_layer' : editMode === 'pages';
  const isHiddenInPreview = Boolean(widget.hidden && previewMode);
  const showHiddenGhost = Boolean(widget.hidden && !previewMode);

  if (isHiddenInPreview) {
    return null;
  }

  const getMergedStylesForWidget = (targetWidget: Widget) => {
    const mergedStyles: any = {};
    const themeForType = config.theme?.[targetWidget.type];
    if (themeForType && typeof themeForType === 'object') {
      Object.assign(mergedStyles, themeForType);
    }
    if (targetWidget.styles && config.style_definitions) {
      const styleNames = normalizeStyleNames(targetWidget.styles);
      styleNames.forEach(styleName => {
        const styleDef = config.style_definitions?.find(s => s.id === styleName);
        if (styleDef) Object.assign(mergedStyles, styleDef);
      });
    }
    return mergedStyles;
  };

  const appliedStyles = getMergedStylesForWidget(widget);

  // Font registry (rebuilt only when config.fonts changes)
  const fontRegistry = getFontRegistry(config.fonts);

  /** Resolve a font-id to CSS-ready { fontSize, fontFamily, fontWeight, fontStyle, hasIcons } */
  const resolveFont = (fontId: string | undefined): { fontSize: string; fontFamily: string; fontWeight: string; fontStyle: 'normal' | 'italic'; hasIcons: boolean } => {
    if (fontId) {
      const entry = fontRegistry.get(fontId);
      if (entry) {
        return {
          fontSize: `${entry.size}px`,
          fontFamily: entry.fontFamily,
          fontWeight: entry.weight,
          fontStyle: entry.italic ? 'italic' : 'normal',
          hasIcons: entry.hasIcons,
        };
      }
    }
    const fallback = resolvePreviewFont(fontId, config.fonts);
    return {
      fontSize: fallback.fontSize,
      fontFamily: fallback.fontFamily,
      fontWeight: fallback.fontWeight,
      fontStyle: fallback.fontStyle,
      hasIcons: fallback.hasIcons,
    };
  };

  const getMergedPart = (partKey: string): Record<string, any> => {
    const merged: Record<string, any> = {};
    const fromStyle = appliedStyles[partKey];
    if (fromStyle && typeof fromStyle === 'object') {
      if (fromStyle.styles && config.style_definitions) {
        normalizeStyleNames(fromStyle.styles).forEach((sn) => {
          const def = config.style_definitions?.find((s) => s.id === sn);
          if (def) Object.assign(merged, def);
        });
      }
      Object.assign(merged, fromStyle);
    }
    const fromWidget = (widget as any)[partKey];
    if (fromWidget && typeof fromWidget === 'object') {
      if (fromWidget.styles && config.style_definitions) {
        normalizeStyleNames(fromWidget.styles).forEach((sn) => {
          const def = config.style_definitions?.find((s) => s.id === sn);
          if (def) Object.assign(merged, def);
        });
      }
      Object.assign(merged, fromWidget);
    }
    return merged;
  };

  const hasBtnCtrl = (control: unknown, flag: string): boolean => {
    if (!control) return false;
    const target = flag.toLowerCase();
    if (typeof control === 'object' && !Array.isArray(control)) {
      const obj = control as Record<string, any>;
      return obj[target] === true || obj[target.toUpperCase()] === true;
    }
    const items = Array.isArray(control) ? control : String(control).split(/[|,\s]+/);
    return items.some((tok) => String(tok).trim().toLowerCase() === target);
  };

  const renderRecolorText = (rawText: string, recolorOn: boolean, textAlpha: number): React.ReactNode => {
    if (!recolorOn || !rawText.includes('#')) return rawText;
    const parts: React.ReactNode[] = [];
    const re = /#([0-9a-fA-F]{6})\s+([^#]*)#/g;
    let last = 0;
    let m: RegExpExecArray | null;
    let key = 0;
    while ((m = re.exec(rawText)) !== null) {
      if (m.index > last) parts.push(rawText.slice(last, m.index));
      parts.push(
        <span key={key++} style={{ color: colorWithAlpha(`#${m[1]}`, textAlpha, config.colors) }}>
          {m[2]}
        </span>
      );
      last = re.lastIndex;
    }
    if (last < rawText.length) parts.push(rawText.slice(last));
    return parts.length ? parts : rawText;
  };

  const getSidePadding = (side: 'top' | 'right' | 'bottom' | 'left') => {
    const specificKey = `pad_${side}`;
    const axisKey = (side === 'top' || side === 'bottom') ? 'pad_ver' : 'pad_hor';
    return (widget as any)[specificKey]
      ?? appliedStyles[specificKey]
      ?? (widget as any)[axisKey]
      ?? appliedStyles[axisKey]
      ?? (widget as any).pad_all
      ?? appliedStyles.pad_all
      ?? 0;
  };

  const getPaddingStyle = () => ({
    paddingTop: `${getSidePadding('top')}px`,
    paddingRight: `${getSidePadding('right')}px`,
    paddingBottom: `${getSidePadding('bottom')}px`,
    paddingLeft: `${getSidePadding('left')}px`,
  });

  const measureTextBlock = (text: string, fontId: string | undefined, extraPadding = { x: 0, y: 0 }, forceUppercase = false) => measurePreviewText({
    text,
    fontId,
    fonts: config.fonts,
    textLetterSpace: (widget as any).text_letter_space ?? appliedStyles.text_letter_space,
    textLineSpace: (widget as any).text_line_space ?? appliedStyles.text_line_space,
    padAll: (widget as any).pad_all ?? appliedStyles.pad_all,
    padVer: (widget as any).pad_ver ?? appliedStyles.pad_ver,
    padHor: (widget as any).pad_hor ?? appliedStyles.pad_hor,
    padTop: (widget as any).pad_top ?? appliedStyles.pad_top,
    padRight: (widget as any).pad_right ?? appliedStyles.pad_right,
    padBottom: (widget as any).pad_bottom ?? appliedStyles.pad_bottom,
    padLeft: (widget as any).pad_left ?? appliedStyles.pad_left,
    extraHorizontalPadding: extraPadding.x,
    extraVerticalPadding: extraPadding.y,
    forceUppercase,
  });

  const getWidgetSidePadding = (targetWidget: Widget, targetStyles: any, side: 'top' | 'right' | 'bottom' | 'left') => {
    const specificKey = `pad_${side}`;
    const axisKey = (side === 'top' || side === 'bottom') ? 'pad_ver' : 'pad_hor';
    return (targetWidget as any)[specificKey]
      ?? targetStyles[specificKey]
      ?? (targetWidget as any)[axisKey]
      ?? targetStyles[axisKey]
      ?? (targetWidget as any).pad_all
      ?? targetStyles.pad_all
      ?? 0;
  };

  const measureTextBlockForWidget = (targetWidget: Widget, text: string, fontId: string | undefined, extraPadding = { x: 0, y: 0 }, forceUppercase = false) => {
    const targetStyles = getMergedStylesForWidget(targetWidget);
    return measurePreviewText({
      text,
      fontId,
      fonts: config.fonts,
      textLetterSpace: (targetWidget as any).text_letter_space ?? targetStyles.text_letter_space,
      textLineSpace: (targetWidget as any).text_line_space ?? targetStyles.text_line_space,
      padAll: (targetWidget as any).pad_all ?? targetStyles.pad_all,
      padVer: (targetWidget as any).pad_ver ?? targetStyles.pad_ver,
      padHor: (targetWidget as any).pad_hor ?? targetStyles.pad_hor,
      padTop: (targetWidget as any).pad_top ?? targetStyles.pad_top,
      padRight: (targetWidget as any).pad_right ?? targetStyles.pad_right,
      padBottom: (targetWidget as any).pad_bottom ?? targetStyles.pad_bottom,
      padLeft: (targetWidget as any).pad_left ?? targetStyles.pad_left,
      extraHorizontalPadding: extraPadding.x,
      extraVerticalPadding: extraPadding.y,
      forceUppercase,
    });
  };

  const estimateWidgetSize = (targetWidget: Widget): { width: number; height: number } => {
    const targetStyles = getMergedStylesForWidget(targetWidget);

    const measuredWidth = (targetWidget as any)._measuredWidth;
    const measuredHeight = (targetWidget as any)._measuredHeight;
    const explicitWidth = typeof targetWidget.width === 'number' ? targetWidget.width : undefined;
    const explicitHeight = typeof targetWidget.height === 'number' ? targetWidget.height : undefined;

    if (explicitWidth && explicitHeight) {
      return { width: explicitWidth, height: explicitHeight };
    }

    switch (targetWidget.type) {
      case 'label': {
        const effTxt = targetWidget.text || resolveRuntimePreviewText(targetWidget.id, config) || '';
        const metrics = measureTextBlockForWidget(targetWidget, effTxt, targetWidget.text_font || targetStyles.text_font || defaultTextFont, { x: 0, y: 0 });
        return {
          width: explicitWidth ?? metrics.width ?? measuredWidth,
          height: explicitHeight ?? metrics.height ?? measuredHeight,
        };
      }
      case 'button': {
        const buttonText = targetWidget.widgets?.[0] && 'text' in targetWidget.widgets[0] ? (targetWidget.widgets[0].text || 'BUTTON') : 'BUTTON';
        const metrics = measureTextBlockForWidget(targetWidget, buttonText, targetStyles.text_font || targetWidget.text_font, { x: 36, y: 16 }, true);
        return {
          width: explicitWidth ?? measuredWidth ?? metrics.width,
          height: explicitHeight ?? measuredHeight ?? Math.max(metrics.height, 36),
        };
      }
      case 'meter':
        return { width: explicitWidth ?? 180, height: explicitHeight ?? 180 };
      case 'buttonmatrix': {
        const rows = ((targetWidget as any).rows || []) as Array<{ buttons?: Array<{ text?: string }> }>;
        const widestRow = rows.reduce((max, row) => Math.max(max, row.buttons?.length || 0), 1);
        const rowCount = Math.max(rows.length, 1);
        return {
          width: explicitWidth ?? Math.max(120, widestRow * 68),
          height: explicitHeight ?? Math.max(32, rowCount * 28 + (rowCount - 1) * 2),
        };
      }
      case 'line': {
        const points = targetWidget.points || [[0, 0], [100, 0]];
        const xs = points.map(point => point[0]);
        const ys = points.map(point => point[1]);
        return {
          width: explicitWidth ?? Math.max(...xs) - Math.min(...xs),
          height: explicitHeight ?? Math.max(...ys) - Math.min(...ys),
        };
      }
      case 'slider':
        return { width: explicitWidth ?? 200, height: explicitHeight ?? 20 };
      case 'switch':
        return { width: explicitWidth ?? 52, height: explicitHeight ?? 28 };
      case 'checkbox':
        return {
          width: explicitWidth ?? Math.max(24, targetWidget.text ? measureTextBlockForWidget(targetWidget, targetWidget.text, targetStyles.text_font || targetWidget.text_font, { x: 32, y: 4 }).width : 24),
          height: explicitHeight ?? 24,
        };
      case 'bar':
        return { width: explicitWidth ?? 180, height: explicitHeight ?? 22 };
      case 'led':
        return { width: explicitWidth ?? 24, height: explicitHeight ?? 24 };
      case 'arc':
        return { width: explicitWidth ?? 100, height: explicitHeight ?? 100 };
      case 'spinner':
        return { width: explicitWidth ?? 42, height: explicitHeight ?? 42 };
      case 'image':
        return { width: explicitWidth ?? 96, height: explicitHeight ?? 96 };
      case 'textarea':
        return { width: explicitWidth ?? 200, height: explicitHeight ?? 100 };
      case 'spinbox':
        return { width: explicitWidth ?? 110, height: explicitHeight ?? 36 };
      case 'msgbox':
        return { width: explicitWidth ?? 180, height: explicitHeight ?? 120 };
      case 'dropdown':
        return { width: explicitWidth ?? 150, height: explicitHeight ?? 38 };
      case 'roller':
        return { width: explicitWidth ?? 100, height: explicitHeight ?? 120 };
      case 'obj': {
        const children = targetWidget.widgets || [];
        const padLeft = getWidgetSidePadding(targetWidget, targetStyles, 'left');
        const padRight = getWidgetSidePadding(targetWidget, targetStyles, 'right');
        const padTop = getWidgetSidePadding(targetWidget, targetStyles, 'top');
        const padBottom = getWidgetSidePadding(targetWidget, targetStyles, 'bottom');

        const childBounds = children.reduce((acc, child) => {
          const childSize = estimateWidgetSize(child);
          const childAlign = child.align?.toUpperCase() || '';
          const x = child.x || 0;
          const y = child.y || 0;

          let extentWidth = x + childSize.width;
          let extentHeight = y + childSize.height;

          if (childAlign.includes('CENTER') || childAlign.includes('_MID')) {
            extentWidth = Math.max(extentWidth, childSize.width + Math.abs(x) * 2);
          }
          if (childAlign === 'CENTER' || (childAlign.includes('MID') && !childAlign.includes('TOP') && !childAlign.includes('BOTTOM')) || childAlign.includes('_LEFT') || childAlign.includes('_RIGHT')) {
            extentHeight = Math.max(extentHeight, childSize.height + Math.abs(y) * 2);
          }
          if (childAlign.includes('RIGHT')) {
            extentWidth = Math.max(extentWidth, childSize.width + Math.abs(x));
          }
          if (childAlign.includes('BOTTOM')) {
            extentHeight = Math.max(extentHeight, childSize.height + Math.abs(y));
          }

          return {
            width: Math.max(acc.width, extentWidth),
            height: Math.max(acc.height, extentHeight),
          };
        }, { width: 0, height: 0 });

        return {
          width: explicitWidth ?? Math.max(40, childBounds.width + padLeft + padRight),
          height: explicitHeight ?? Math.max(20, childBounds.height + padTop + padBottom),
        };
      }
      default:
        return { width: explicitWidth ?? 100, height: explicitHeight ?? 50 };
    }
  };

  const renderMeterPreview = (dialBg: string, dialBorderColor: string, dialBorderWidth: number, dialTextColor: string, fontFamily: string, fontSizePx: number) => {
    const meter = widget as any;
    const scales = Array.isArray(meter.scales) ? meter.scales : [];
    const autoSz = getAutoWidgetSize();
    const meterW = Math.max(40, resolveDimPx(autoSz.width, boundsWidth, 180));
    const meterH = Math.max(40, resolveDimPx(autoSz.height, boundsHeight, 180));
    const cx = meterW / 2;
    const cy = meterH / 2;
    const dialR = Math.max(8, Math.min(meterW, meterH) / 2 - 1);
    const labelColor = dialTextColor;
    let hasCenterNeedle = false;

    const polar = (angleDeg: number, radius: number) => {
      const angle = (angleDeg * Math.PI) / 180;
      return {
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      };
    };

    const parseMeterLen = (val: unknown, fallback: number, radius: number): number => {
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
    };

    const getAngle = (scale: any, value: number) => {
      const from = Number(scale?.range_from ?? 0);
      const to = Number(scale?.range_to ?? 100);
      const rotation = Number(scale?.rotation ?? 270);
      const range = Number(scale?.angle_range ?? 360);
      if (to === from) return rotation;
      return rotation + ((value - from) / (to - from)) * range;
    };

    const getValueAtTick = (scale: any, tickIndex: number, tickCount: number) => {
      const from = Number(scale?.range_from ?? 0);
      const to = Number(scale?.range_to ?? tickCount - 1);
      if (tickCount <= 1) return from;
      return from + ((to - from) * tickIndex) / (tickCount - 1);
    };

    const arcParts: React.ReactNode[] = [];
    const tickParts: React.ReactNode[] = [];
    const needleParts: React.ReactNode[] = [];

    const pushArcPath = (key: string, startAngle: number, endAngle: number, radius: number, color: string, width: number) => {
      const span = Math.abs(endAngle - startAngle);
      if (span >= 359.5) {
        arcParts.push(
          <circle key={key} cx={cx} cy={cy} r={radius} stroke={color} strokeWidth={width} fill="none" />
        );
      } else {
        const a0 = Math.min(startAngle, endAngle);
        const a1 = Math.max(startAngle, endAngle);
        const start = polar(a0, radius);
        const end = polar(a1, radius);
        const delta = ((a1 - a0) % 360 + 360) % 360;
        const largeArc = delta > 180 ? 1 : 0;
        arcParts.push(
          <path
            key={key}
            d={`M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`}
            stroke={color}
            strokeWidth={width}
            fill="none"
            strokeLinecap="butt"
          />
        );
      }
    };

    scales.forEach((scale: any, scaleIndex: number) => {
      const ticks = scale?.ticks;
      const tickCount = Number(ticks?.count ?? 0);
      const majorStride = Math.max(1, Number(ticks?.major?.stride ?? 1));
      const tickRadOffset = parseMeterLen(ticks?.radial_offset, 0, dialR);
      const minorLength = Number(ticks?.length ?? 6);
      const majorLength = Number(ticks?.major?.length ?? Math.max(minorLength + 4, 10));
      const minorWidth = Number(ticks?.width ?? 1);
      const majorWidth = Number(ticks?.major?.width ?? Math.max(minorWidth, 2));
      const minorColor = parseHexColor(ticks?.color || '#9da3aa', config.colors);
      const majorColor = parseHexColor(ticks?.major?.color || minorColor, config.colors);
      const labelGap = Number(ticks?.major?.label_gap ?? 12);

      if (tickCount > 0) {
        for (let index = 0; index < tickCount; index += 1) {
          const isMajor = Boolean(ticks?.major) && index % majorStride === 0;
          const angle = getAngle(scale, getValueAtTick(scale, index, tickCount));
          const outerR = Math.max(2, dialR - 1 - tickRadOffset);
          const outer = polar(angle, outerR);
          const inner = polar(angle, Math.max(0, outerR - (isMajor ? majorLength : minorLength)));
          tickParts.push(
            <line
              key={`tick-${scaleIndex}-${index}`}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke={isMajor ? majorColor : minorColor}
              strokeWidth={isMajor ? majorWidth : minorWidth}
              strokeLinecap="butt"
            />
          );

          if (isMajor && ticks?.major?.label_gap !== undefined) {
            const angleRange = Number(scale?.angle_range ?? 360);
            if (angleRange >= 359 && index === tickCount - 1) continue;
            const labelPoint = polar(angle, Math.max(6, outerR - majorLength - labelGap));
            const labelValue = getValueAtTick(scale, index, tickCount);
            const labelText = Number.isInteger(labelValue) ? `${labelValue}` : labelValue.toFixed(1);
            tickParts.push(
              <text
                key={`label-${scaleIndex}-${index}`}
                x={labelPoint.x}
                y={labelPoint.y}
                fill={labelColor}
                fontFamily={fontFamily}
                fontSize={Math.max(8, fontSizePx)}
                fontWeight="400"
                textAnchor="middle"
                dominantBaseline="central"
              >
                {labelText}
              </text>
            );
          }
        }
      }

      (scale?.indicators || []).forEach((indicator: any, indicatorIndex: number) => {
        if (indicator?.arc) {
          const arc = indicator.arc;
          const aw = Number(arc.width) || 4;
          const startAngle = getAngle(scale, Number(arc.start_value ?? scale?.range_from ?? 0));
          const endAngle = getAngle(scale, Number(arc.end_value ?? arc.value ?? scale?.range_to ?? 100));
          const radius = Math.max(6, dialR - aw / 2 - 1 + Number(arc.r_mod ?? 0));
          pushArcPath(
            `arc-indicator-${scaleIndex}-${indicatorIndex}`,
            startAngle,
            endAngle,
            radius,
            parseHexColor(arc.color || '#2f95e9', config.colors),
            aw
          );
        }

        if (indicator?.tick_style) {
          const ts = indicator.tick_style;
          const aw = Number(ts.width) || 6;
          const startAngle = getAngle(scale, Number(ts.start_value ?? scale?.range_from ?? 0));
          const endAngle = getAngle(scale, Number(ts.end_value ?? scale?.range_to ?? 100));
          const cStart = parseHexColor(ts.color_start || '#2f95e9', config.colors);
          const cEnd = parseHexColor(ts.color_end || cStart, config.colors);
          const midAngle = (startAngle + endAngle) / 2;
          const rad = Math.max(6, dialR - aw / 2 - 1);
          pushArcPath(`ts-a-${scaleIndex}-${indicatorIndex}`, startAngle, midAngle, rad, cStart, aw);
          pushArcPath(`ts-b-${scaleIndex}-${indicatorIndex}`, midAngle, endAngle, rad, cEnd, aw);
        }

        if (indicator?.line) {
          const line = indicator.line;
          const rtVal = resolveRuntimePreviewValue(line.id, config);
          const val = rtVal !== undefined ? rtVal : Number(line.value ?? 0);
          const angle = getAngle(scale, val);
          let outerR: number;
          let innerR: number;
          if (line.radial_offset !== undefined || line.length !== undefined) {
            innerR = Math.max(0, parseMeterLen(line.radial_offset, 0, dialR));
            const len = parseMeterLen(line.length, dialR * 0.85, dialR);
            outerR = innerR + len;
          } else {
            innerR = 0;
            outerR = Math.max(6, dialR + Number(line.r_mod ?? -10));
          }
          if (innerR <= 4) hasCenterNeedle = true;
          const startPt = polar(angle, innerR);
          const endPt = polar(angle, outerR);
          needleParts.push(
            <line
              key={`line-indicator-${scaleIndex}-${indicatorIndex}`}
              x1={startPt.x}
              y1={startPt.y}
              x2={endPt.x}
              y2={endPt.y}
              stroke={parseHexColor(line.color || '#000000', config.colors)}
              strokeWidth={Number(line.width) || 3}
              strokeLinecap={line.rounded === true ? 'round' : 'butt'}
            />
          );
        }
      });
    });

    const pivotR = Math.max(5, Math.min(8, dialR * 0.072));
    return (
      <div ref={contentRef} style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        overflow: 'visible',
        boxSizing: 'border-box'
      }}>
        <svg viewBox={`0 0 ${meterW} ${meterH}`} style={{ width: '100%', height: '100%', overflow: 'visible' }}>
          {dialBg !== 'transparent' && (
            <circle
              cx={cx}
              cy={cy}
              r={dialR}
              fill={dialBg}
              stroke={dialBorderWidth > 0 ? dialBorderColor : 'none'}
              strokeWidth={dialBorderWidth > 0 ? dialBorderWidth : 0}
            />
          )}
          {dialBg === 'transparent' && dialBorderWidth > 0 && (
            <circle cx={cx} cy={cy} r={dialR} fill="none" stroke={dialBorderColor} strokeWidth={dialBorderWidth} />
          )}
          {arcParts}
          {tickParts}
          {needleParts}
          {hasCenterNeedle && <circle cx={cx} cy={cy} r={pivotR} fill={dialTextColor || '#1c1c1c'} />}
        </svg>
      </div>
    );
  };

  const getAutoWidgetSize = () => {
    const styleApplied = new Set<string>((widget as any)._styleApplied || []);
    const hasExplicitWidth = Boolean((widget as any)._explicitWidth || (typeof widget.width === 'string' && !styleApplied.has('width')));
    const hasExplicitHeight = Boolean((widget as any)._explicitHeight || (typeof widget.height === 'string' && !styleApplied.has('height')));
    const measuredWidth = (widget as any)._measuredWidth;
    const measuredHeight = (widget as any)._measuredHeight;

    if (widget.type === 'label') {
      const effTxt = widget.text || resolveRuntimePreviewText(widget.id, config) || '';
      const measured = measureTextBlock(effTxt, widget.text_font || appliedStyles.text_font || defaultTextFont, { x: 0, y: 0 });
      return {
        width: hasExplicitWidth ? widget.width : (measured.width || measuredWidth),
        height: hasExplicitHeight ? widget.height : (measured.height || measuredHeight),
      };
    }

    if (widget.type === 'button') {
      const buttonText: string = widget.widgets?.[0] && 'text' in widget.widgets[0] ? (widget.widgets[0].text || 'BUTTON') : 'BUTTON';
      const measured = measureTextBlock(buttonText, widget.text_font || appliedStyles.text_font || defaultTextFont, { x: 24, y: 12 }, false);
      return {
        width: hasExplicitWidth ? widget.width : (measuredWidth ?? measured.width),
        height: hasExplicitHeight ? widget.height : Math.max(measuredHeight ?? measured.height, 36),
      };
    }

    if (widget.type === 'obj') {
      const children = widget.widgets || [];
      const padLeft = getSidePadding('left');
      const padRight = getSidePadding('right');
      const padTop = getSidePadding('top');
      const padBottom = getSidePadding('bottom');

      const childBounds = children.reduce((acc, child) => {
        const childSize = estimateWidgetSize(child);
        const childWidth = childSize.width;
        const childHeight = childSize.height;
        const childAlign = child.align?.toUpperCase() || '';
        const x = child.x || 0;
        const y = child.y || 0;

        let extentWidth = x + childWidth;
        let extentHeight = y + childHeight;

        if (childAlign.includes('CENTER') || childAlign.includes('_MID')) {
          extentWidth = Math.max(extentWidth, childWidth + Math.abs(x) * 2);
        }
        if (childAlign === 'CENTER' || (childAlign.includes('MID') && !childAlign.includes('TOP') && !childAlign.includes('BOTTOM')) || childAlign.includes('_LEFT') || childAlign.includes('_RIGHT')) {
          extentHeight = Math.max(extentHeight, childHeight + Math.abs(y) * 2);
        }
        if (childAlign.includes('RIGHT')) {
          extentWidth = Math.max(extentWidth, childWidth + Math.abs(x));
        }
        if (childAlign.includes('BOTTOM')) {
          extentHeight = Math.max(extentHeight, childHeight + Math.abs(y));
        }

        return {
          width: Math.max(acc.width, extentWidth),
          height: Math.max(acc.height, extentHeight),
        };
      }, { width: 0, height: 0 });

      const autoWidth = childBounds.width > 0 ? childBounds.width + padLeft + padRight : undefined;
      const autoHeight = childBounds.height > 0 ? childBounds.height + padTop + padBottom : undefined;

      return {
        width: hasExplicitWidth && widget.width !== 'SIZE_CONTENT' ? widget.width : (autoWidth ?? widget.width),
        height: hasExplicitHeight && widget.height !== 'SIZE_CONTENT' ? widget.height : (autoHeight ?? widget.height),
      };
    }

    return {
      width: widget.width,
      height: widget.height,
    };
  };

  const updateCurrentWidget = (updates: Partial<Widget>) => {
    if (widgetPath && !isTopLayer) {
      updateNestedWidget(widgetPath, updates);
      return;
    }

    const updateFn = isTopLayer ? updateTopLayerWidget : updateWidget;
    updateFn(widget.id || '', updates);
  };

  const snapValue = (value: number, axis?: 'x' | 'y', currentSize: number = 0) => {
    if (!snapToGrid) return value;
    
    // Snap to edges with higher priority (within 10px threshold)
    const edgeThreshold = 10;
    
    if (axis) {
      // Snap to left/top edge (0)
      if (Math.abs(value) < edgeThreshold) return 0;
      
      // Snap to right/bottom edge (bounds - widget size)
      const maxPosition = (axis === 'x' ? boundsWidth : boundsHeight) - currentSize;
      if (Math.abs(value - maxPosition) < edgeThreshold) return maxPosition;
    }
    
    // Regular grid snapping
    return Math.round(value / snapSize) * snapSize;
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!isInteractive) return;
    // Line widgets can't be dragged - they're positioned by their points
    if (widget.type === 'line') {
      e.stopPropagation();
      if (widgetPath && !isTopLayer) selectWidgetByPath(widgetPath);
      else selectWidget(widget.id || '');
      return;
    }
    e.stopPropagation();
    if (widgetPath && !isTopLayer) selectWidgetByPath(widgetPath);
    else selectWidget(widget.id || '');
    setIsDragging(true);
    const autoSize = getAutoWidgetSize();
    const estSize = estimateWidgetSize(widget);
    const width = resolveDimPx(autoSize.width, boundsWidth, measuredBox?.width ?? estSize.width);
    const height = resolveDimPx(autoSize.height, boundsHeight, measuredBox?.height ?? estSize.height);
    setDragStart({
      x: e.clientX,
      y: e.clientY,
      width,
      height,
      origX: widget.x ?? 0,
      origY: widget.y ?? 0
    });
  };

  const handleResizeStart = (e: React.MouseEvent, direction: string) => {
    if (!isInteractive) return;
    e.stopPropagation();
    setIsResizing(true);
    setResizeDirection(direction);
    const autoSize = getAutoWidgetSize();
    const estSize = estimateWidgetSize(widget);
    const width = resolveDimPx(autoSize.width, boundsWidth, measuredBox?.width ?? estSize.width);
    const height = resolveDimPx(autoSize.height, boundsHeight, measuredBox?.height ?? estSize.height);
    setDragStart({
      x: e.clientX,
      y: e.clientY,
      width,
      height,
      origX: widget.x ?? 0,
      origY: widget.y ?? 0
    });
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging && !isResizing) {
        const canvas = document.getElementById('canvas');
        if (canvas) {
          const canvasRect = canvas.getBoundingClientRect();
          
          // Calculate cumulative offset from mousedown so grid snapping never stalls slow drags
          const deltaX = (e.clientX - dragStart.x) / scaleFactor;
          const deltaY = (e.clientY - dragStart.y) / scaleFactor;
          const canvasWidth = parentBounds?.width ?? (canvasRect.width / scaleFactor);
          const canvasHeight = parentBounds?.height ?? (canvasRect.height / scaleFactor);
          
          // Get current alignment
          const align = widget.align?.toUpperCase() || '';
          const autoSize = getAutoWidgetSize();
          const estSize = estimateWidgetSize(widget);
          const widgetWidth = resolveDimPx(autoSize.width, canvasWidth, measuredBox?.width ?? estSize.width);
          const widgetHeight = resolveDimPx(autoSize.height, canvasHeight, measuredBox?.height ?? estSize.height);
          
          // Calculate new position based on alignment
          let newX = dragStart.origX + deltaX;
          let newY = dragStart.origY + deltaY;
          
          // For RIGHT alignment, x is offset from right edge (typically negative)
          if (align.includes('RIGHT')) {
            const currentLeft = canvasWidth - widgetWidth + dragStart.origX;
            const newLeft = currentLeft + deltaX;
            newX = newLeft - (canvasWidth - widgetWidth);
          }
          // For CENTER/_MID horizontal alignment, x is offset from center
          else if (align.includes('CENTER') || align.includes('_MID')) {
            const currentLeft = (canvasWidth - widgetWidth) / 2 + dragStart.origX;
            const newLeft = currentLeft + deltaX;
            newX = newLeft - (canvasWidth - widgetWidth) / 2;
          }
          
          // For BOTTOM alignment, y is offset from bottom edge
          if (align.includes('BOTTOM')) {
            const currentTop = canvasHeight - widgetHeight + dragStart.origY;
            const newTop = currentTop + deltaY;
            newY = newTop - (canvasHeight - widgetHeight);
          }
          // For vertical MID/CENTER alignment (exclude TOP_MID / BOTTOM_MID / OUT_*)
          else if ((align === 'CENTER' || (align.includes('MID') && !align.includes('TOP') && !align.includes('BOTTOM'))) && !align.includes('OUT_')) {
            const currentTop = (canvasHeight - widgetHeight) / 2 + dragStart.origY;
            const newTop = currentTop + deltaY;
            newY = newTop - (canvasHeight - widgetHeight) / 2;
          }
          
          updateCurrentWidget({
            x: snapValue(newX, 'x', widgetWidth),
            y: snapValue(newY, 'y', widgetHeight)
          });
        }
      } else if (isResizing) {
        const deltaX = (e.clientX - dragStart.x) / scaleFactor;
        const deltaY = (e.clientY - dragStart.y) / scaleFactor;
        
        let newWidth = dragStart.width;
        let newHeight = dragStart.height;
        let newX = dragStart.origX;
        let newY = dragStart.origY;
        
        if (resizeDirection.includes('e')) {
          newWidth = Math.max(20, dragStart.width + deltaX);
        }
        if (resizeDirection.includes('w')) {
          newWidth = Math.max(20, dragStart.width - deltaX);
          newX = dragStart.origX + (dragStart.width - newWidth);
        }
        if (resizeDirection.includes('s')) {
          newHeight = Math.max(20, dragStart.height + deltaY);
        }
        if (resizeDirection.includes('n')) {
          newHeight = Math.max(20, dragStart.height - deltaY);
          newY = dragStart.origY + (dragStart.height - newHeight);
        }
        
        updateCurrentWidget({
          width: snapValue(newWidth),
          height: snapValue(newHeight),
          x: snapValue(newX, 'x', newWidth),
          y: snapValue(newY, 'y', newHeight)
        });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setIsResizing(false);
      setResizeDirection('');
    };

    if (isDragging || isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isResizing, resizeDirection, dragStart, widget.id, widget.x, widget.y, widget.width, widget.height, scaleFactor, parentBounds, updateWidget, updateNestedWidget, updateTopLayerWidget]);

  const renderWidget = () => {
    // Merge widget properties with applied styles and lvgl theme defaults
    const effectiveBgColor = widget.bg_color ?? appliedStyles.bg_color;
    const effectiveTextColor = ('text_color' in widget ? widget.text_color : undefined) ?? appliedStyles.text_color;
    const effectiveBorderColor = widget.border_color ?? appliedStyles.border_color;
    const effectiveBorderWidth = widget.border_width ?? appliedStyles.border_width;
    const effectiveBorderOpa = (widget as any).border_opa ?? appliedStyles.border_opa;
    const effectiveRadius = widget.radius ?? appliedStyles.radius;
    const effectiveTextFont = widget.text_font || appliedStyles.text_font || defaultTextFont;
    const effectiveTextAlign = widget.text_align ?? appliedStyles.text_align ?? defaultTextAlign;
    const effectiveBgGradColor = (widget as any).bg_grad_color ?? appliedStyles.bg_grad_color;
    const effectiveBgGradDir = (widget as any).bg_grad_dir ?? appliedStyles.bg_grad_dir;
    const effectiveBgOpa = (widget as any).bg_opa ?? appliedStyles.bg_opa;
    const effectiveTextOpa = (widget as any).text_opa ?? appliedStyles.text_opa;
    const effectiveWholeOpa = (widget as any).opa ?? widget.opacity ?? appliedStyles.opa;
    const resolvedFont = resolveFont(effectiveTextFont);
    const usesIconFont = resolvedFont.hasIcons;

    const BOX_LIKE_TYPES = new Set(['obj', 'msgbox', 'tabview', 'tileview']);
    const LIGHT_TEXT_ON_DEFAULT_BG_TYPES = new Set(['button']);
    const ROUNDED_BY_DEFAULT_TYPES = new Set(['obj', 'msgbox', 'button', 'bar', 'dropdown', 'textarea', 'spinbox', 'roller']);

    // CRITICAL LVGL SEMANTICS:
    // `bg_opa` ONLY controls the background alpha (rgba), NEVER the opacity of child widgets!
    // `opa` / `opacity` controls the whole widget CSS opacity.
    const bgAlpha = effectiveBgOpa !== undefined
      ? parseOpacity(effectiveBgOpa)
      : (effectiveBgColor !== undefined || BOX_LIKE_TYPES.has(widget.type) ? 1 : 0);
    const borderAlpha = effectiveBorderOpa !== undefined ? parseOpacity(effectiveBorderOpa) : 1;
    const textAlpha = effectiveTextOpa !== undefined ? parseOpacity(effectiveTextOpa) : 1;
    const wholeWidgetOpacity = effectiveWholeOpa !== undefined ? parseOpacity(effectiveWholeOpa) : 1;

    const defaultBoxBg = isDark ? '#1e2228' : '#ffffff';
    const defaultBorderCol = isDark ? '#3a414c' : '#d6dae0';
    const defaultFallbackText = isDark ? '#e6ebf2' : '#1a1a2e';

    const rawBgBase = effectiveBgColor !== undefined
      ? effectiveBgColor
      : (BOX_LIKE_TYPES.has(widget.type) ? defaultBoxBg : undefined);
    const bgColorStr = rawBgBase !== undefined
      ? colorWithAlpha(rawBgBase, bgAlpha, config.colors)
      : 'transparent';

    const rawTextBase = effectiveTextColor !== undefined
      ? effectiveTextColor
      : (LIGHT_TEXT_ON_DEFAULT_BG_TYPES.has(widget.type) ? '#ffffff' : (defaultTextColor ?? defaultFallbackText));
    const textColorStr = colorWithAlpha(rawTextBase, textAlpha, config.colors);
    const childDefaultTextColor = effectiveTextColor !== undefined
      ? textColorStr
      : (widget.type === 'button' ? textColorStr : defaultTextColor);

    const borderColorStr = colorWithAlpha(
      effectiveBorderColor !== undefined ? effectiveBorderColor : defaultBorderCol,
      borderAlpha,
      config.colors
    );

    const resolvedBorderWidth = effectiveBorderWidth !== undefined
      ? Number(effectiveBorderWidth)
      : (widget.type === 'obj' && bgAlpha > 0 ? 1 : 0);

    const radiusCss = parseRadiusCss(effectiveRadius, widget.type === 'obj' ? 10 : (ROUNDED_BY_DEFAULT_TYPES.has(widget.type) ? 8 : 0));

    // Handle gradient with bgAlpha applied properly
    let backgroundStyle = bgColorStr;
    if (effectiveBgGradColor !== undefined && bgAlpha > 0) {
      const gradColorStr = colorWithAlpha(effectiveBgGradColor, bgAlpha, config.colors);
      const direction = effectiveBgGradDir === 'HOR' ? 'to right' : 'to bottom';
      backgroundStyle = `linear-gradient(${direction}, ${bgColorStr}, ${gradColorStr})`;
    }

    // Optional LVGL shadow & outline
    const shadowW = Number((widget as any).shadow_width ?? appliedStyles.shadow_width ?? 0);
    const shadowOpa = parseOpacity((widget as any).shadow_opa ?? appliedStyles.shadow_opa ?? 0.35);
    const shadowColor = colorWithAlpha((widget as any).shadow_color ?? appliedStyles.shadow_color ?? '#000000', shadowOpa, config.colors);
    const shadowX = Number((widget as any).shadow_ofs_x ?? appliedStyles.shadow_ofs_x ?? 0);
    const shadowY = Number((widget as any).shadow_ofs_y ?? appliedStyles.shadow_ofs_y ?? 0);
    const boxShadowCss = shadowW > 0 ? `${shadowX}px ${shadowY}px ${shadowW}px ${shadowColor}` : undefined;

    const outlineW = Number((widget as any).outline_width ?? appliedStyles.outline_width ?? 0);
    const outlinePad = Number((widget as any).outline_pad ?? appliedStyles.outline_pad ?? 0);
    const outlineColor = parseHexColor((widget as any).outline_color ?? appliedStyles.outline_color ?? '#61dafb', config.colors);

    const effectiveBorderSide = (widget as any).border_side ?? appliedStyles.border_side;
    const buildBorderCss = (): React.CSSProperties => {
      if (!resolvedBorderWidth) return { border: 'none' };
      const line = `${resolvedBorderWidth}px solid ${borderColorStr}`;
      if (!effectiveBorderSide) return { border: line };
      const tokens = (Array.isArray(effectiveBorderSide) ? effectiveBorderSide : String(effectiveBorderSide).split(/[|,\s]+/))
        .map((s) => String(s).trim().toUpperCase())
        .filter(Boolean);
      if (!tokens.length || tokens.includes('FULL') || tokens.includes('ALL')) return { border: line };
      if (tokens.includes('NONE')) return { border: 'none' };
      return {
        borderTop: tokens.includes('TOP') ? line : 'none',
        borderRight: tokens.includes('RIGHT') ? line : 'none',
        borderBottom: tokens.includes('BOTTOM') ? line : 'none',
        borderLeft: tokens.includes('LEFT') ? line : 'none',
      };
    };

    const bgImgUrl = resolveImageUrl((widget as any).bg_image_src ?? appliedStyles.bg_image_src, config.images);

    const commonStyle: React.CSSProperties = {
      width: '100%',
      height: '100%',
      backgroundColor: bgColorStr,
      background: bgImgUrl ? `url("${bgImgUrl}") center / cover no-repeat, ${backgroundStyle}` : backgroundStyle,
      borderRadius: radiusCss,
      ...buildBorderCss(),
      boxShadow: boxShadowCss,
      outline: outlineW > 0 ? `${outlineW}px solid ${outlineColor}` : undefined,
      outlineOffset: outlineW > 0 ? `${outlinePad}px` : undefined,
      opacity: wholeWidgetOpacity,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: textColorStr,
      fontSize: resolveFont(effectiveTextFont).fontSize,
      fontFamily: resolveFont(effectiveTextFont).fontFamily,
      overflow: 'hidden',
      ...getPaddingStyle(),
      boxSizing: 'border-box'
    };

    switch (widget.type) {
      case 'label': {
        const labelText = widget.text || resolveRuntimePreviewText(widget.id, config) || '';
        ensureGlyphFontsForText(labelText);
        const labelMetrics = measureTextBlock(labelText, effectiveTextFont, { x: 0, y: 0 });
        const { fontSize, fontFamily: labelFontFamily, fontWeight, fontStyle, lineHeight, letterSpace } = labelMetrics;
        const recolorOn = Boolean((widget as any).recolor || appliedStyles.recolor);
        const longMode = String((widget as any).long_mode ?? appliedStyles.long_mode ?? 'WRAP').toUpperCase();

        // True LVGL text_align: defaults to LEFT (AUTO), NEVER inferred from widget.align!
        const textAlignLower = effectiveTextAlign?.toLowerCase();
        const textAlign: 'left' | 'center' | 'right' =
          textAlignLower === 'right' ? 'right' :
          textAlignLower === 'center' ? 'center' : 'left';
        const horizontalAlign =
          textAlign === 'right' ? 'flex-end' :
          textAlign === 'center' ? 'center' : 'flex-start';

        const styleApplied = new Set<string>((widget as any)._styleApplied || []);
        const hasExplicitW = Boolean((widget as any)._explicitWidth || (typeof widget.width === 'string' && widget.width !== 'SIZE_CONTENT' && !styleApplied.has('width')));
        const hasExplicitH = Boolean((widget as any)._explicitHeight || (typeof widget.height === 'string' && widget.height !== 'SIZE_CONTENT' && !styleApplied.has('height')));
        const gridCellX = String((widget as any).grid_cell_x_align || gridDefaultXAlign || 'START').toUpperCase();
        const gridCellY = String((widget as any).grid_cell_y_align || gridDefaultYAlign || 'START').toUpperCase();
        const isInGridFlow = inLayoutMode === 'grid' && !(widget as any).ignore_layout && !(widget as any).floating;
        const fillW = hasExplicitW || (isInGridFlow && gridCellX === 'STRETCH');
        const fillH = hasExplicitH || (isInGridFlow && gridCellY === 'STRETCH');
        const hasLabelBg = (effectiveBgColor !== undefined || effectiveBgOpa !== undefined) && bgAlpha > 0;
        const labelBgStr = effectiveBgColor !== undefined
          ? bgColorStr
          : (hasLabelBg ? colorWithAlpha(defaultBoxBg, bgAlpha, config.colors) : 'transparent');
        const labelBgFinal = effectiveBgGradColor !== undefined && hasLabelBg ? backgroundStyle : labelBgStr;
        const isSingleLineClip = longMode === 'DOT' || longMode === 'CLIP' || longMode.startsWith('SCROLL');
        return (
          <div ref={contentRef} style={{
            backgroundColor: labelBgStr,
            background: labelBgFinal,
            borderRadius: (hasLabelBg || effectiveBorderWidth) ? radiusCss : undefined,
            border: effectiveBorderWidth ? `${effectiveBorderWidth}px solid ${borderColorStr}` : 'none',
            boxShadow: boxShadowCss,
            opacity: wholeWidgetOpacity,
            display: 'flex',
            justifyContent: horizontalAlign,
            alignItems: 'flex-start',
            ...getPaddingStyle(),
            color: textColorStr,
            fontWeight,
            fontStyle,
            fontSize,
            fontFamily: labelFontFamily,
            lineHeight: usesIconFont ? '1.05' : `${lineHeight}px`,
            letterSpacing: usesIconFont ? '0px' : `${letterSpace}px`,
            textAlign,
            whiteSpace: fillW && !isSingleLineClip ? 'pre-wrap' : 'pre',
            wordBreak: fillW && !isSingleLineClip ? 'break-word' : 'normal',
            overflow: (fillW || isSingleLineClip) ? 'hidden' : 'visible',
            textOverflow: longMode === 'DOT' ? 'ellipsis' : undefined,
            width: fillW ? '100%' : 'max-content',
            height: fillH ? '100%' : 'max-content',
            boxSizing: 'border-box',
            textRendering: 'geometricPrecision',
            WebkitFontSmoothing: 'antialiased',
          }}>
            <span style={{ display: 'block', width: fillW ? '100%' : 'auto', overflow: longMode === 'DOT' ? 'hidden' : undefined, textOverflow: longMode === 'DOT' ? 'ellipsis' : undefined }}>
              {renderRecolorText(labelText, recolorOn, textAlpha)}
            </span>
          </div>
        );
      }

      case 'button': {
        const btnPadLeft = getSidePadding('left');
        const btnPadRight = getSidePadding('right');
        const btnPadTop = getSidePadding('top');
        const btnPadBottom = getSidePadding('bottom');
        const btnBorder = Number(effectiveBorderWidth || 0);
        const btnAutoSize = getAutoWidgetSize();
        const btnEst = estimateWidgetSize(widget);
        const btnW = resolveDimPx(btnAutoSize.width, boundsWidth, btnEst.width);
        const btnH = resolveDimPx(btnAutoSize.height, boundsHeight, btnEst.height);
        const btnInnerW = Math.max(0, btnW - btnPadLeft - btnPadRight - btnBorder * 2);
        const btnInnerH = Math.max(0, btnH - btnPadTop - btnPadBottom - btnBorder * 2);
        const btnLayout = parseLayoutInfo(widget, appliedStyles);
        const btnChildren = widget.widgets || [];
        const hasCustomChildren = btnChildren.length > 0;
        const btnDefaultBg = bgAlpha > 0
          ? (effectiveBgColor !== undefined ? backgroundStyle : colorWithAlpha('#2f95e9', bgAlpha, config.colors))
          : 'transparent';

        return (
          <div
            ref={contentRef}
            onClick={(e) => {
              e.stopPropagation();
              const then = (widget as any).on_click?.then ?? (widget as any).on_press?.then;
              if (then) executePageAction(then);
            }}
            style={{
              ...commonStyle,
              position: 'relative',
              cursor: 'pointer',
              background: btnDefaultBg,
              backgroundColor: btnDefaultBg,
              border: effectiveBorderWidth
                ? `${effectiveBorderWidth}px solid ${borderColorStr}`
                : (bgAlpha > 0 ? '1px solid rgba(0,0,0,0.08)' : 'none'),
              boxShadow: boxShadowCss ?? (bgAlpha > 0 ? '0 1px 2px rgba(0,0,0,0.16)' : undefined),
              display: btnLayout.mode === 'grid' ? 'grid' : 'flex',
              flexDirection: btnLayout.flexDirection,
              flexWrap: btnLayout.flexWrap,
              justifyContent: btnLayout.mode ? btnLayout.justifyContent : 'center',
              alignItems: btnLayout.mode ? btnLayout.alignItems : 'center',
              alignContent: btnLayout.alignContent,
              gridTemplateColumns: btnLayout.gridTemplateColumns,
              gridTemplateRows: btnLayout.gridTemplateRows,
              rowGap: btnLayout.mode ? `${btnLayout.rowGap}px` : undefined,
              columnGap: btnLayout.mode ? `${btnLayout.columnGap}px` : undefined,
              userSelect: 'none'
            }}
          >
            {hasCustomChildren ? (
              btnChildren.map((childWidget, idx) => {
                const childPath = widgetPath && !isTopLayer ? `${widgetPath}.${idx}` : undefined;
                // In LVGL, a single label inside a button with no explicit pos/align is centered
                const needsCenter = !btnLayout.mode && btnChildren.length === 1 && !childWidget.align && childWidget.x === undefined && childWidget.y === undefined;
                const effectiveChild = needsCenter ? { ...childWidget, align: 'CENTER' } : childWidget;
                return (
                  <CanvasWidget
                    key={childWidget.id || idx}
                    widget={effectiveChild}
                    widgetPath={childPath}
                    isTopLayer={isTopLayer}
                    inLayoutMode={btnLayout.mode}
                    gridDefaultXAlign={btnLayout.gridDefaultXAlign}
                    gridDefaultYAlign={btnLayout.gridDefaultYAlign}
                    isDark={isDark}
                    defaultTextColor={childDefaultTextColor}
                    defaultTextFont={effectiveTextFont}
                    defaultTextAlign={effectiveTextAlign}
                    isSelected={!previewMode && Boolean(childPath) && selectedWidgetPath === childPath}
                    parentBounds={{
                      width: btnInnerW,
                      height: btnInnerH,
                      offsetX: btnPadLeft,
                      offsetY: btnPadTop,
                    }}
                  />
                );
              })
            ) : null}
          </div>
        );
      }

      case 'slider': {
        const sMin = widget.min_value ?? 0;
        const sMax = widget.max_value ?? 100;
        const sVal = widget.value ?? sMin;
        const sliderValue = sMax > sMin ? Math.max(0, Math.min(100, ((sVal - sMin) / (sMax - sMin)) * 100)) : 0;
        const ind = getMergedPart('indicator');
        const kn = getMergedPart('knob');
        const trackBg = effectiveBgColor !== undefined ? backgroundStyle : (isDark ? '#2c3540' : '#cfe8f7');
        const indColor = ind.bg_color !== undefined ? parseHexColor(ind.bg_color, config.colors) : '#2f95e9';
        const knobOpa = kn.bg_opa !== undefined ? parseOpacity(kn.bg_opa) : 1;
        const knobColor = kn.bg_color !== undefined ? parseHexColor(kn.bg_color, config.colors) : indColor;
        return (
          <div
            onClick={(e) => {
              e.stopPropagation();
              const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              const newVal = Math.round(sMin + ratio * (sMax - sMin));
              updateCurrentWidget({ value: newVal } as any);
            }}
            style={{
              ...commonStyle,
              position: 'relative',
              padding: 0,
              overflow: 'visible',
              background: trackBg,
              border: effectiveBorderWidth ? `${effectiveBorderWidth}px solid ${borderColorStr}` : 'none',
              borderRadius: effectiveRadius !== undefined ? radiusCss : '999px',
              cursor: 'pointer'
            }}
          >
            <div style={{ position: 'absolute', inset: 2, borderRadius: 'inherit', overflow: 'hidden' }}>
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${sliderValue}%`,
                  background: indColor,
                  borderRadius: 'inherit'
                }}
              />
            </div>
            {knobOpa > 0 && (
              <div
                style={{
                  position: 'absolute',
                  left: `${sliderValue}%`,
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '16px',
                  height: '16px',
                  background: knobColor,
                  opacity: knobOpa,
                  borderRadius: '50%',
                  border: '2px solid #ffffff',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.35)'
                }}
              />
            )}
          </div>
        );
      }

      case 'switch': {
        const isOn = isWidgetInitiallyChecked(widget);
        const ind = getMergedPart('indicator');
        const indChecked = ind.checked && typeof ind.checked === 'object' ? ind.checked : {};
        const kn = getMergedPart('knob');
        const activeColor = (indChecked.bg_color ?? ind.bg_color) !== undefined
          ? parseHexColor(indChecked.bg_color ?? ind.bg_color, config.colors)
          : '#2f95e9';
        const offColor = effectiveBgColor !== undefined ? bgColorStr : (isDark ? '#3a424d' : '#d5dbe1');
        const knobColor = kn.bg_color !== undefined ? parseHexColor(kn.bg_color, config.colors) : '#ffffff';
        return (
          <div
            onClick={(e) => {
              e.stopPropagation();
              updateCurrentWidget({ checked: !isOn } as any);
            }}
            style={{
              ...commonStyle,
              position: 'relative',
              background: isOn ? activeColor : offColor,
              transition: 'background-color 0.2s ease',
              borderRadius: '999px',
              cursor: 'pointer',
              padding: 0
            }}
          >
            <div
              style={{
                position: 'absolute',
                height: '78%',
                aspectRatio: '1 / 1',
                top: '11%',
                background: knobColor,
                borderRadius: '50%',
                left: isOn ? 'auto' : '4px',
                right: isOn ? '4px' : 'auto',
                boxShadow: '0 1px 2px rgba(0,0,0,0.22)'
              }}
            />
          </div>
        );
      }
      
      case 'checkbox': {
        const isChecked = isWidgetInitiallyChecked(widget);
        const ind = getMergedPart('indicator');
        const indChecked = ind.checked && typeof ind.checked === 'object' ? ind.checked : {};
        const activeCbCol = (indChecked.bg_color ?? ind.bg_color) !== undefined
          ? parseHexColor(indChecked.bg_color ?? ind.bg_color, config.colors)
          : '#2f95e9';
        const checkboxText = widget.text || '';
        return (
          <div
            onClick={(e) => {
              e.stopPropagation();
              updateCurrentWidget({ checked: !isChecked } as any);
            }}
            style={{
              ...commonStyle,
              background: 'transparent',
              border: 'none',
              justifyContent: 'flex-start',
              gap: '8px',
              fontSize: resolveFont(effectiveTextFont).fontSize,
              fontFamily: resolveFont(effectiveTextFont).fontFamily,
              color: textColorStr || '#1f1f1f',
              cursor: 'pointer',
              padding: 0
            }}
          >
            <div style={{
              width: 20,
              height: 20,
              borderRadius: 4,
              border: `1px solid ${isChecked ? activeCbCol : '#c8ccd1'}`,
              background: isChecked ? activeCbCol : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 700,
              flexShrink: 0
            }}>
              {isChecked ? '✓' : ''}
            </div>
            {checkboxText && <span>{checkboxText}</span>}
          </div>
        );
      }
      
      case 'bar': {
        const bMin = widget.min_value ?? 0;
        const bMax = widget.max_value ?? 100;
        const bVal = widget.value ?? bMin;
        const barValue = bMax > bMin ? Math.max(0, Math.min(100, ((bVal - bMin) / (bMax - bMin)) * 100)) : 0;
        const ind = getMergedPart('indicator');
        const trackBg = effectiveBgColor !== undefined ? backgroundStyle : (isDark ? '#2c3540' : '#cfe8f7');
        const indColor = ind.bg_color !== undefined ? parseHexColor(ind.bg_color, config.colors) : '#2f95e9';
        const indGrad = ind.bg_grad_color !== undefined
          ? `linear-gradient(${ind.bg_grad_dir === 'VER' ? 'to bottom' : 'to right'}, ${indColor}, ${parseHexColor(ind.bg_grad_color, config.colors)})`
          : indColor;
        return (
          <div style={{
            ...commonStyle,
            position: 'relative',
            padding: 0,
            background: trackBg,
            border: effectiveBorderWidth ? `${effectiveBorderWidth}px solid ${borderColorStr}` : 'none',
            borderRadius: effectiveRadius !== undefined ? radiusCss : '999px'
          }}>
            <div style={{ position: 'absolute', inset: 2, borderRadius: 'inherit', overflow: 'hidden' }}>
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${barValue}%`,
                  background: indGrad,
                  borderRadius: 'inherit'
                }}
              />
            </div>
          </div>
        );
      }

      case 'led': {
        const ledColorValue = (widget as any).color || widget.bg_color || { r: 80, g: 255, b: 120 };
        const ledColor = parseHexColor(ledColorValue, config.colors);
        const ledBrightness = Math.max(0.18, Math.min(1, (((widget as any).brightness ?? 255) / 255)));
        return (
          <div style={{
            ...commonStyle,
            borderRadius: '50%',
            border: '1px solid rgba(0,0,0,0.08)',
            background: `radial-gradient(circle at 35% 35%, rgba(255,255,255,0.95), ${ledColor} 38%, rgba(0,0,0,0.22) 100%)`,
            boxShadow: `0 0 10px ${ledColor}`,
            opacity: ledBrightness * wholeWidgetOpacity,
            padding: 0
          }} />
        );
      }

      case 'arc': {
        const aMin = widget.min_value ?? 0;
        const aMax = widget.max_value ?? 100;
        const aVal = widget.value ?? aMin;
        const ratio = aMax > aMin ? Math.max(0, Math.min(1, (aVal - aMin) / (aMax - aMin))) : 0;
        const rot = widget.rotation ?? 0;
        const startDeg = (widget.start_angle ?? 135) + rot;
        const endDeg = (widget.end_angle ?? 45) + rot;
        const sweep = ((endDeg - startDeg) % 360 + 360) % 360 || 360;
        const valDeg = startDeg + sweep * ratio;
        const ind = getMergedPart('indicator');
        const kn = getMergedPart('knob');
        const arcW = Math.max(24, resolveDimPx(getAutoWidgetSize().width, boundsWidth, 100));
        const arcH = Math.max(24, resolveDimPx(getAutoWidgetSize().height, boundsHeight, 100));
        const rawTrackW = Math.max(1, Number(widget.arc_width ?? appliedStyles.arc_width ?? 10));
        const rawIndW = Math.max(1, Number(ind.arc_width ?? rawTrackW));
        const { cx, cy, r } = computeArcGeometry({ x: 0, y: 0, w: arcW, h: arcH }, startDeg, sweep, Math.max(rawTrackW, rawIndW));
        const trackAlpha = widget.arc_opa !== undefined ? parseOpacity(widget.arc_opa) : 1;
        const trackColor = colorWithAlpha(widget.arc_color ?? appliedStyles.arc_color ?? (isDark ? '#2c3540' : '#d9dee3'), trackAlpha, config.colors);
        const indAlpha = ind.arc_opa !== undefined ? parseOpacity(ind.arc_opa) : 1;
        const indColor = colorWithAlpha(ind.arc_color ?? ind.bg_color ?? '#2f95e9', indAlpha, config.colors);
        const trackCap = widget.arc_rounded === false ? 'butt' : 'round';
        const indCap = ind.arc_rounded === false ? 'butt' : trackCap;
        const knobOpa = kn.bg_opa !== undefined ? parseOpacity(kn.bg_opa) : (widget.adjustable === false ? 0 : 1);
        const knobColor = parseHexColor(kn.bg_color ?? ind.arc_color ?? '#2f95e9', config.colors);

        const pt = (deg: number) => {
          const rad = (deg * Math.PI) / 180;
          return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
        };
        const arcPath = (a0: number, span: number) => {
          if (span <= 0.1) return '';
          if (span >= 359.5) return `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy}`;
          const p0 = pt(a0);
          const p1 = pt(a0 + span);
          return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${p1.x} ${p1.y}`;
        };
        const knob = pt(valDeg);
        const arcChildren = (widget as any).widgets as Widget[] | undefined;
        return (
          <div style={{
            ...commonStyle,
            background: effectiveBgColor !== undefined ? backgroundStyle : 'transparent',
            border: effectiveBorderWidth ? `${effectiveBorderWidth}px solid ${borderColorStr}` : 'none',
            padding: 0,
            position: 'relative',
            overflow: 'visible'
          }}>
            <svg viewBox={`0 0 ${arcW} ${arcH}`} style={{ width: '100%', height: '100%', overflow: 'visible' }}>
              {trackAlpha > 0 && (
                <path d={arcPath(startDeg, sweep)} fill="none" stroke={trackColor} strokeWidth={rawTrackW} strokeLinecap={trackCap} />
              )}
              {ratio > 0 && indAlpha > 0 && (
                <path d={arcPath(startDeg, sweep * ratio)} fill="none" stroke={indColor} strokeWidth={rawIndW} strokeLinecap={indCap} />
              )}
              {knobOpa > 0 && (
                <circle cx={knob.x} cy={knob.y} r={Math.max(4, rawIndW * 0.6)} fill={knobColor} fillOpacity={knobOpa} stroke="#ffffff" strokeWidth="1.5" />
              )}
            </svg>
            {arcChildren && arcChildren.map((childWidget, idx) => {
              const childPath = widgetPath && !isTopLayer ? `${widgetPath}.${idx}` : undefined;
              return (
                <CanvasWidget
                  key={childWidget.id || idx}
                  widget={childWidget}
                  widgetPath={childPath}
                  isTopLayer={isTopLayer}
                  isDark={isDark}
                  defaultTextColor={childDefaultTextColor}
                  defaultTextFont={effectiveTextFont}
                  defaultTextAlign={effectiveTextAlign}
                  isSelected={!previewMode && Boolean(childPath) && selectedWidgetPath === childPath}
                  parentBounds={{ width: arcW, height: arcH, offsetX: 0, offsetY: 0 }}
                />
              );
            })}
          </div>
        );
      }

      case 'spinner': {
        const spInd = getMergedPart('indicator');
        const spTrack = parseHexColor((widget as any).arc_color ?? appliedStyles.arc_color ?? (isDark ? '#2c3540' : '#e6e9ed'), config.colors);
        const spActive = parseHexColor(spInd.arc_color ?? '#2f95e9', config.colors);
        const spW = Math.max(2, Number((widget as any).arc_width ?? appliedStyles.arc_width ?? 4));
        return (
          <div style={{
            ...commonStyle,
            border: `${spW}px solid ${spTrack}`,
            borderTop: `${spW}px solid ${spActive}`,
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
            background: 'transparent',
            padding: 0
          }}>
            <style>{`
              @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
              }
            `}</style>
          </div>
        );
      }

      case 'meter': {
        const meterBg = effectiveBgOpa !== undefined
          ? colorWithAlpha(effectiveBgColor ?? (isDark ? '#181c22' : '#ffffff'), parseOpacity(effectiveBgOpa), config.colors)
          : (effectiveBgColor !== undefined ? bgColorStr : (isDark ? '#181c22' : '#ffffff'));
        const meterBorderW = effectiveBorderWidth !== undefined ? Number(effectiveBorderWidth) : (meterBg === 'transparent' ? 0 : 1);
        const meterBorderC = effectiveBorderColor !== undefined ? borderColorStr : defaultBorderCol;
        const mFontPx = parseFloat(resolvedFont.fontSize) || 14;
        return renderMeterPreview(meterBg, meterBorderC, meterBorderW, textColorStr, resolvedFont.fontFamily, mFontPx);
      }

      case 'line': {
        const linePoints = widget.points || [[0, 0], [100, 0]];
        const lineColor = widget.line_color !== undefined
          ? parseHexColor(widget.line_color, config.colors)
          : '#ffffff';
        const lineWidth = widget.line_width || 2;
        const lineDashWidth = (widget as any).line_dash_width;
        const lineDashGap = (widget as any).line_dash_gap;
        const lineRounded = (widget as any).line_rounded;
        
        // Build stroke dash array if dashes are specified
        const strokeDashArray = (lineDashWidth !== undefined && lineDashGap !== undefined) 
          ? `${lineDashWidth} ${lineDashGap}` 
          : undefined;
        
        // Convert points to SVG path
        const pathData = linePoints.map((point, idx) => 
          `${idx === 0 ? 'M' : 'L'} ${point[0]} ${point[1]}`
        ).join(' ');
        
        // Add padding to viewBox to prevent stroke clipping
        const strokePadding = Math.ceil(lineWidth / 2) + 1;
        const viewBoxWidth = boundsWidth + (strokePadding * 2);
        const viewBoxHeight = boundsHeight + (strokePadding * 2);
        
        // Render SVG with absolute coordinates (1:1 mapping with canvas pixels)
        return (
          <svg
            style={{
              position: 'absolute',
              top: -strokePadding,
              left: -strokePadding,
              width: boundsWidth + (strokePadding * 2),
              height: boundsHeight + (strokePadding * 2),
              overflow: 'visible',
              pointerEvents: 'none'
            }}
            viewBox={`${-strokePadding} ${-strokePadding} ${viewBoxWidth} ${viewBoxHeight}`}
            preserveAspectRatio="xMidYMid meet"
          >
            <path
              d={pathData}
              stroke={lineColor}
              strokeWidth={lineWidth}
              strokeDasharray={strokeDashArray}
              fill="none"
              strokeLinecap={lineRounded ? "round" : "square"}
              strokeLinejoin={lineRounded ? "round" : "miter"}
              style={{ pointerEvents: 'stroke' }}
            />
          </svg>
        );
      }
      
      case 'obj': {
        const objPadLeft = getSidePadding('left');
        const objPadRight = getSidePadding('right');
        const objPadTop = getSidePadding('top');
        const objPadBottom = getSidePadding('bottom');
        const objBorder = resolvedBorderWidth;
        const objAutoSize = getAutoWidgetSize();
        const objWidth = resolveDimPx(objAutoSize.width, boundsWidth, boundsWidth);
        const objHeight = resolveDimPx(objAutoSize.height, boundsHeight, boundsHeight);
        const contentWidth = Math.max(0, objWidth - objPadLeft - objPadRight - objBorder * 2);
        const contentHeight = Math.max(0, objHeight - objPadTop - objPadBottom - objBorder * 2);
        const objLayout = parseLayoutInfo(widget, appliedStyles);
        return (
          <div ref={contentRef} style={{
            ...commonStyle,
            display: objLayout.mode === 'grid' ? 'grid' : 'flex',
            flexDirection: objLayout.mode === 'flex' ? objLayout.flexDirection : 'column',
            flexWrap: objLayout.mode === 'flex' ? objLayout.flexWrap : 'nowrap',
            alignItems: objLayout.mode === 'flex' ? objLayout.alignItems : 'flex-start',
            justifyContent: objLayout.mode ? objLayout.justifyContent : 'flex-start',
            alignContent: objLayout.alignContent,
            gridTemplateColumns: objLayout.gridTemplateColumns,
            gridTemplateRows: objLayout.gridTemplateRows,
            rowGap: objLayout.mode ? `${objLayout.rowGap}px` : undefined,
            columnGap: objLayout.mode ? `${objLayout.columnGap}px` : undefined,
            position: 'relative'
          }}>
            {widget.widgets && widget.widgets.length > 0 ? (
              widget.widgets.map((childWidget, idx) => {
                const childPath = widgetPath && !isTopLayer ? `${widgetPath}.${idx}` : undefined;
                return (
                  <CanvasWidget
                    key={childWidget.id || idx}
                    widget={childWidget}
                    widgetPath={childPath}
                    isTopLayer={isTopLayer}
                    inLayoutMode={objLayout.mode}
                    gridDefaultXAlign={objLayout.gridDefaultXAlign}
                    gridDefaultYAlign={objLayout.gridDefaultYAlign}
                    isDark={isDark}
                    defaultTextColor={childDefaultTextColor}
                    defaultTextFont={effectiveTextFont}
                    defaultTextAlign={effectiveTextAlign}
                    isSelected={!previewMode && Boolean(childPath) && selectedWidgetPath === childPath}
                    parentBounds={{
                      width: contentWidth,
                      height: contentHeight,
                      offsetX: objPadLeft,
                      offsetY: objPadTop,
                    }}
                  />
                );
              })
            ) : (
              !previewMode && bgAlpha === 0 && !effectiveBorderWidth ? (
                <div style={{ fontSize: '10px', color: 'rgba(136,136,136,0.55)', margin: 'auto', pointerEvents: 'none' }}>
                  obj
                </div>
              ) : null
            )}
          </div>
        );
      }
      
      case 'image': {
        const imgUrl = !imgFailed ? resolveImageUrl(widget.src, config.images) : null;
        const rawScale = (widget as any).scale ?? (widget as any).zoom;
        const scaleRatio = rawScale !== undefined ? Math.max(0.05, Number(rawScale) / 256) : 1;
        const angleDeg = (widget as any).angle !== undefined ? Number((widget as any).angle) / 10 : 0;
        const transformStr = (scaleRatio !== 1 || angleDeg !== 0)
          ? `scale(${scaleRatio}) rotate(${angleDeg}deg)`
          : undefined;
        if (imgUrl) {
          return (
            <div style={{
              ...commonStyle,
              background: effectiveBgColor !== undefined ? backgroundStyle : 'transparent',
              padding: 0
            }}>
              <img
                src={imgUrl}
                alt={widget.src || 'image'}
                onError={() => setImgFailed(true)}
                draggable={false}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  transform: transformStr,
                  display: 'block'
                }}
              />
            </div>
          );
        }
        return (
          <div style={{
            ...commonStyle,
            backgroundColor: '#1a1a1a',
            border: '1px dashed #555',
            flexDirection: 'column',
            gap: '4px',
            fontSize: '32px',
            color: '#666'
          }}>
            🖼️
            <span style={{ fontSize: '10px', color: '#888' }}>
              {widget.src || 'image'}
            </span>
          </div>
        );
      }
      
      case 'textarea': {
        const taBg = effectiveBgColor !== undefined ? backgroundStyle : defaultBoxBg;
        const taBorderW = effectiveBorderWidth !== undefined ? Number(effectiveBorderWidth) : 1;
        return (
          <div style={{
            ...commonStyle,
            padding: '8px',
            alignItems: 'flex-start',
            justifyContent: 'flex-start',
            fontSize: resolvedFont.fontSize,
            fontFamily: resolvedFont.fontFamily,
            fontWeight: resolvedFont.fontWeight,
            background: taBg,
            color: textColorStr,
            textAlign: 'left',
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            border: taBorderW > 0 ? `${taBorderW}px solid ${borderColorStr}` : 'none'
          }}>
            {widget.text || (
              <span style={{ opacity: 0.45 }}>{widget.placeholder || 'Text Area...'}</span>
            )}
          </div>
        );
      }

      case 'spinbox': {
        const spinbox = widget as any;
        const spinboxValue = Number(spinbox.value ?? 0);
        const digitCount = Math.max(1, Number(spinbox.digits ?? spinbox.digit_count ?? 3));
        const decimalPlaces = Math.max(0, Number(spinbox.decimal_places ?? 0));
        const spinboxWidth = digitCount + (decimalPlaces > 0 ? decimalPlaces + 1 : 0);
        const spinboxDisplay = spinboxValue.toFixed(decimalPlaces).padStart(spinboxWidth, '0');
        const sbBg = effectiveBgColor !== undefined ? backgroundStyle : defaultBoxBg;
        const sbBorderW = effectiveBorderWidth !== undefined ? Number(effectiveBorderWidth) : 1;
        return (
          <div style={{
            ...commonStyle,
            justifyContent: 'center',
            padding: '0 10px',
            background: sbBg,
            border: sbBorderW > 0 ? `${sbBorderW}px solid ${borderColorStr}` : 'none',
            borderRadius: radiusCss,
            fontFamily: resolvedFont.fontFamily,
            fontSize: resolvedFont.fontSize,
            fontWeight: 500,
            letterSpacing: '0.01em',
            color: textColorStr
          }}>
            <span>{spinboxDisplay}</span>
          </div>
        );
      }

      case 'msgbox': {
        const msgbox = widget as any;
        const mbBg = effectiveBgColor !== undefined ? backgroundStyle : defaultBoxBg;
        const mbBorderW = effectiveBorderWidth !== undefined ? Number(effectiveBorderWidth) : 1;
        return (
          <div style={{
            ...commonStyle,
            flexDirection: 'column',
            alignItems: 'stretch',
            justifyContent: 'flex-start',
            background: mbBg,
            color: textColorStr,
            border: mbBorderW > 0 ? `${mbBorderW}px solid ${borderColorStr}` : 'none',
            borderRadius: radiusCss,
            boxShadow: boxShadowCss ?? '0 6px 18px rgba(0,0,0,0.28)',
            padding: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontWeight: 500 }}>{msgbox.title || 'Messagebox'}</span>
              {msgbox.close_button !== false && (
                <span style={{
                  width: 22,
                  height: 22,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  background: '#2f95e9',
                  color: '#ffffff',
                  fontWeight: 700,
                  flexShrink: 0
                }}>
                  ×
                </span>
              )}
            </div>
            <div style={{
              fontSize: '13px',
              lineHeight: 1.25,
              marginBottom: '12px',
              whiteSpace: 'pre-wrap',
              color: textColorStr,
              opacity: 0.85,
              flex: 1
            }}>
              {msgbox.text || 'This is a sample messagebox.'}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {(msgbox.buttons || ['Apply']).slice(0, 2).map((buttonLabel: string, buttonIndex: number) => (
                <div
                  key={`${buttonLabel}-${buttonIndex}`}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: '6px 8px',
                    background: isDark ? '#2a313b' : (buttonIndex === 0 ? '#efefef' : '#f6f6f6'),
                    border: `1px solid ${defaultBorderCol}`,
                    borderRadius: '6px',
                    textAlign: 'center',
                    fontSize: '12px',
                    color: textColorStr
                  }}
                >
                  {buttonLabel}
                </div>
              ))}
            </div>
          </div>
        );
      }
      
      case 'dropdown': {
        const ddOpts = normalizeOptions(widget.options);
        const selIdx = widget.selected || 0;
        const ddBg = effectiveBgColor !== undefined ? backgroundStyle : defaultBoxBg;
        const ddBorderW = effectiveBorderWidth !== undefined ? Number(effectiveBorderWidth) : 1;
        return (
          <div style={{
            ...commonStyle,
            justifyContent: 'space-between',
            padding: '0 10px 0 12px',
            background: ddBg,
            fontSize: resolvedFont.fontSize,
            fontFamily: resolvedFont.fontFamily,
            fontWeight: resolvedFont.fontWeight,
            color: textColorStr,
            border: ddBorderW > 0 ? `${ddBorderW}px solid ${borderColorStr}` : 'none',
            borderRadius: radiusCss
          }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {ddOpts[selIdx] || 'Select'}
            </span>
            <span style={{ fontSize: '10px', opacity: 0.75, color: textColorStr, flexShrink: 0 }}>▼</span>
          </div>
        );
      }
      
      case 'roller': {
        const rollerOpts = normalizeOptions(widget.options);
        const visCount = widget.visible_row_count || 3;
        const activeIdx = Math.min(rollerOpts.length - 1, Math.max(0, widget.selected ?? Math.floor(visCount / 2)));
        const rBg = effectiveBgColor !== undefined ? backgroundStyle : defaultBoxBg;
        const rBorderW = effectiveBorderWidth !== undefined ? Number(effectiveBorderWidth) : 1;
        const selPart = (widget as any).selected && typeof (widget as any).selected === 'object' ? (widget as any).selected : {};
        const selBandBg = parseHexColor(selPart.bg_color ?? (widget as any).selected_bg_color ?? '#2f95e9', config.colors);
        const selBandText = parseHexColor(selPart.text_color ?? '#ffffff', config.colors);
        return (
          <div style={{
            ...commonStyle,
            flexDirection: 'column',
            fontSize: resolvedFont.fontSize,
            fontFamily: resolvedFont.fontFamily,
            fontWeight: resolvedFont.fontWeight,
            padding: '6px',
            background: rBg,
            border: rBorderW > 0 ? `${rBorderW}px solid ${borderColorStr}` : 'none',
            color: textColorStr,
            position: 'relative'
          }}>
            <div style={{
              position: 'absolute',
              left: 4,
              right: 4,
              top: '50%',
              height: `${100 / Math.max(1, visCount)}%`,
              transform: 'translateY(-50%)',
              borderRadius: 2,
              background: selBandBg
            }} />
            {rollerOpts.slice(0, visCount).map((opt, idx) => (
              <div
                key={idx}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  opacity: idx === activeIdx ? 1 : 0.45,
                  padding: '2px 0',
                  fontWeight: idx === activeIdx ? '500' : '400',
                  color: idx === activeIdx ? selBandText : textColorStr
                }}
              >
                {opt}
              </div>
            ))}
          </div>
        );
      }
      
      case 'buttonmatrix': {
        const btnMatrix = widget as any;
        const rows = btnMatrix.rows || [];
        const itemMerged = getMergedPart('items');
        const itemChecked = (itemMerged.checked && typeof itemMerged.checked === 'object') ? itemMerged.checked : {};
        const itemDisabled = (itemMerged.disabled && typeof itemMerged.disabled === 'object') ? itemMerged.disabled : {};
        const itemHasExplicitStyle = itemMerged.bg_color !== undefined || itemMerged.bg_opa !== undefined;
        const bmRowGap = Number((widget as any).pad_row ?? appliedStyles.pad_row ?? 6);
        const bmColGap = Number((widget as any).pad_column ?? appliedStyles.pad_column ?? 6);
        const matrixRecolor = Boolean((widget as any).recolor || appliedStyles.recolor);
        let btnGlobalIdx = 0;
        return (
          <div style={{
            ...commonStyle,
            flexDirection: 'column',
            ...getPaddingStyle(),
            gap: `${bmRowGap}px`,
            alignItems: 'stretch',
            backgroundColor: bgColorStr,
            background: backgroundStyle,
            overflow: 'hidden'
          }}>
            {rows.map((row: any, rowIdx: number) => (
              <div
                key={rowIdx}
                style={{
                  display: 'flex',
                  gap: `${bmColGap}px`,
                  flex: 1,
                  width: '100%',
                  minWidth: 0
                }}
              >
                {row.buttons?.map((btn: any, btnIdx: number) => {
                  const thisIdx = btnGlobalIdx++;
                  const ctrl = btn?.control;
                  const isHidden = hasBtnCtrl(ctrl, 'hidden');
                  const isDisabled = hasBtnCtrl(ctrl, 'disabled');
                  const isChecked = hasBtnCtrl(ctrl, 'checked')
                    || (typeof btnMatrix.selected_button === 'number' && btnMatrix.selected_button === thisIdx);
                  const btnRecolor = matrixRecolor || hasBtnCtrl(ctrl, 'recolor');
                  const pickItem = (prop: string) => {
                    if (isDisabled && itemDisabled[prop] !== undefined) return itemDisabled[prop];
                    if (isChecked && itemChecked[prop] !== undefined) return itemChecked[prop];
                    return itemMerged[prop];
                  };
                  const bBgOpa = pickItem('bg_opa') !== undefined ? parseOpacity(pickItem('bg_opa')) : 1;
                  const bBgCol = pickItem('bg_color');
                  const bBg = isChecked && itemChecked.bg_color === undefined
                    ? colorWithAlpha('#2196f3', Math.max(0.25, bBgOpa), config.colors)
                    : (bBgCol !== undefined
                      ? colorWithAlpha(bBgCol, bBgOpa, config.colors)
                      : (bBgOpa > 0 ? colorWithAlpha(isDark ? '#2a313b' : '#eef2f6', bBgOpa, config.colors) : 'transparent'));
                  const bTextAlpha = (pickItem('text_opa') !== undefined ? parseOpacity(pickItem('text_opa')) : 1) * (isDisabled ? 0.45 : 1);
                  const bTextCol = isChecked && itemChecked.text_color === undefined
                    ? '#ffffff'
                    : colorWithAlpha(pickItem('text_color') ?? textColorStr, bTextAlpha, config.colors);
                  const bBorderW = pickItem('border_width') !== undefined ? Number(pickItem('border_width')) : (itemHasExplicitStyle ? 0 : 1);
                  const bBorderC = parseHexColor(pickItem('border_color') ?? defaultBorderCol, config.colors);
                  const bRadius = parseRadiusCss(pickItem('radius') ?? effectiveRadius, 6);
                  const bFont = resolveFont(pickItem('text_font') || effectiveTextFont);
                  const btnText = String(btn?.text ?? '');
                  ensureGlyphFontsForText(btnText);

                  if (isHidden) {
                    return <div key={btnIdx} style={{ flex: btn.width || 1, minWidth: 0, visibility: 'hidden' }} />;
                  }

                  return (
                    <div
                      key={btnIdx}
                      onClick={(e) => {
                        e.stopPropagation();
                        const then = btn.on_press?.then ?? btn.on_click?.then;
                        if (then) executePageAction(then);
                        else if (btn.on_press) executePageAction(btn.on_press);
                      }}
                      style={{
                        flex: btn.width || 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: bBg,
                        border: bBorderW > 0 ? `${bBorderW}px solid ${bBorderC}` : 'none',
                        borderRadius: bRadius,
                        padding: '2px 4px',
                        minWidth: 0,
                        fontSize: bFont.fontSize,
                        fontFamily: bFont.fontFamily,
                        fontWeight: bFont.fontWeight,
                        fontStyle: bFont.fontStyle,
                        color: bTextCol,
                        cursor: isDisabled ? 'default' : 'pointer',
                        overflow: 'hidden',
                        whiteSpace: 'pre-wrap',
                        textAlign: 'center',
                        lineHeight: bFont.hasIcons ? 1.05 : 1.2,
                        userSelect: 'none'
                      }}
                    >
                      {renderRecolorText(btnText, btnRecolor, bTextAlpha)}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        );
      }

      case 'tabview': {
        const tv = widget as any;
        const tabs = (tv.tabs || []) as Array<{ id?: string; name?: string; widgets?: Widget[] }>;
        const pos = String(tv.position || 'TOP').toUpperCase();
        const isVert = pos === 'LEFT' || pos === 'RIGHT';
        const isEnd = pos === 'BOTTOM' || pos === 'RIGHT';
        const tvW = resolveDimPx(getAutoWidgetSize().width, boundsWidth, boundsWidth);
        const tvH = resolveDimPx(getAutoWidgetSize().height, boundsHeight, boundsHeight);
        const barSize = isVert
          ? Math.min(Math.max(48, resolveDimPx(tv.size, tvW, 80)), tvW * 0.45)
          : Math.min(Math.max(28, resolveDimPx(tv.size, tvH, 36)), tvH * 0.4);
        const bodyW = isVert ? Math.max(0, tvW - barSize) : tvW;
        const bodyH = isVert ? tvH : Math.max(0, tvH - barSize);
        const activeTab = tabs[0];
        const barEl = (
          <div style={{
            display: 'flex',
            flexDirection: isVert ? 'column' : 'row',
            width: isVert ? barSize : '100%',
            height: isVert ? '100%' : barSize,
            flexShrink: 0,
            background: isDark ? '#181c22' : '#f1f4f8',
          }}>
            {tabs.map((tab, idx) => (
              <div key={tab.id || idx} style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: resolvedFont.fontSize,
                fontFamily: resolvedFont.fontFamily,
                color: idx === 0 ? '#2196f3' : textColorStr,
                opacity: idx === 0 ? 1 : 0.72,
                background: idx === 0 ? 'rgba(33,150,243,0.14)' : 'transparent',
                borderBottom: !isVert && !isEnd && idx === 0 ? '3px solid #2196f3' : 'none',
                borderTop: !isVert && isEnd && idx === 0 ? '3px solid #2196f3' : 'none',
                borderRight: isVert && !isEnd && idx === 0 ? '3px solid #2196f3' : 'none',
                borderLeft: isVert && isEnd && idx === 0 ? '3px solid #2196f3' : 'none',
              }}>
                {tab.name || tab.id || `Tab ${idx + 1}`}
              </div>
            ))}
          </div>
        );
        return (
          <div style={{
            ...commonStyle,
            padding: 0,
            flexDirection: isVert ? 'row' : 'column',
            alignItems: 'stretch',
            justifyContent: 'flex-start',
          }}>
            {!isEnd && barEl}
            <div style={{ position: 'relative', flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
              {activeTab?.widgets?.map((cw, idx) => (
                <CanvasWidget
                  key={cw.id || idx}
                  widget={cw}
                  isTopLayer={isTopLayer}
                  isDark={isDark}
                  defaultTextColor={childDefaultTextColor}
                  defaultTextFont={effectiveTextFont}
                  defaultTextAlign={effectiveTextAlign}
                  isSelected={false}
                  parentBounds={{ width: bodyW, height: bodyH, offsetX: 0, offsetY: 0 }}
                />
              ))}
            </div>
            {isEnd && barEl}
          </div>
        );
      }

      case 'tileview': {
        const tiles = ((widget as any).tiles || []) as Array<{ id?: string; widgets?: Widget[] }>;
        const firstTile = tiles[0];
        const tlW = resolveDimPx(getAutoWidgetSize().width, boundsWidth, boundsWidth);
        const tlH = resolveDimPx(getAutoWidgetSize().height, boundsHeight, boundsHeight);
        return (
          <div style={{ ...commonStyle, position: 'relative', alignItems: 'flex-start', justifyContent: 'flex-start' }}>
            {firstTile?.widgets?.map((cw, idx) => (
              <CanvasWidget
                key={cw.id || idx}
                widget={cw}
                isTopLayer={isTopLayer}
                isDark={isDark}
                defaultTextColor={childDefaultTextColor}
                defaultTextFont={effectiveTextFont}
                defaultTextAlign={effectiveTextAlign}
                isSelected={false}
                parentBounds={{ width: tlW, height: tlH, offsetX: 0, offsetY: 0 }}
              />
            ))}
          </div>
        );
      }

      case 'qrcode': {
        const darkCol = parseHexColor((widget as any).dark_color ?? '#000000', config.colors);
        const lightCol = parseHexColor((widget as any).light_color ?? '#ffffff', config.colors);
        return (
          <div style={{ ...commonStyle, padding: 4, background: lightCol, color: darkCol }}>
            <svg viewBox="0 0 21 21" style={{ width: '100%', height: '100%' }}>
              <rect width="21" height="21" fill={lightCol} />
              <path d="M0,0h7v7h-7z M1,1v5h5v-5z M2,2h3v3h-3z M14,0h7v7h-7z M15,1v5h5v-5z M16,2h3v3h-3z M0,14h7v7h-7z M1,15v5h5v-5z M2,16h3v3h-3z M9,2h2v2h-2z M9,6h2v4h-2z M11,9h3v2h-3z M9,13h3v3h-3z M14,13h2v2h-2z M17,15h3v3h-3z M13,17h2v3h-2z" fill={darkCol} fillRule="evenodd" />
            </svg>
          </div>
        );
      }
      
      default:
        return (
          <div style={{
            ...commonStyle,
            fontSize: '11px',
            color: '#888'
          }}>
            {(widget as any).type}
          </div>
        );
    }
  };

  // Calculate position based on alignment
  const getAlignedPosition = () => {
    // Line widgets use points for positioning, not x/y/width/height
    if (widget.type === 'line') {
      return { left: boundsOffsetX, top: boundsOffsetY };
    }
    
    const parentWidth = boundsWidth;
    const parentHeight = boundsHeight;
    const autoSize = getAutoWidgetSize();
    const estSize = estimateWidgetSize(widget);
    
    // Resolve explicit/percentage width & height accurately on first render, falling back to measured DOM box
    let widgetWidth = resolveDimPx(autoSize.width, parentWidth, measuredBox?.width ?? estSize.width);
    let widgetHeight = resolveDimPx(autoSize.height, parentHeight, measuredBox?.height ?? estSize.height);
    if (measuredBox && (!autoSize.width || autoSize.width === 'SIZE_CONTENT')) {
      widgetWidth = measuredBox.width;
    }
    if (measuredBox && (!autoSize.height || autoSize.height === 'SIZE_CONTENT')) {
      widgetHeight = measuredBox.height;
    }
    
    const resolveOff = (val: unknown, pDim: number) => {
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (typeof val === 'string') {
        const s = val.trim();
        if (s.endsWith('%')) {
          const pct = parseFloat(s.slice(0, -1));
          if (Number.isFinite(pct)) return (pct / 100) * pDim;
        }
        const n = parseFloat(s);
        if (Number.isFinite(n)) return n;
      }
      return 0;
    };

    const ox = resolveOff((widget as any).x, parentWidth);
    const oy = resolveOff((widget as any).y, parentHeight);
    let left = ox;
    let top = oy;

    const effectiveAlign = widget.align || appliedStyles.align;
    if (effectiveAlign) {
      const align = String(effectiveAlign).toUpperCase();
      
      // Horizontal alignment
      if (align.includes('LEFT') && !align.includes('OUT_')) {
        left = ox;
      } else if (align.includes('RIGHT')) {
        if (align.includes('OUT_')) {
          left = parentWidth + ox;
        } else {
          left = parentWidth - widgetWidth + ox;
        }
      } else if (align.includes('CENTER') || align.includes('_MID')) {
        left = (parentWidth - widgetWidth) / 2 + ox;
      }
      
      // Vertical alignment
      if (align.includes('TOP') && !align.includes('OUT_')) {
        top = oy;
      } else if (align.includes('BOTTOM')) {
        if (align.includes('OUT_')) {
          top = parentHeight + oy;
        } else {
          top = parentHeight - widgetHeight + oy;
        }
      } else if (align === 'CENTER' || (align.includes('MID') && !align.includes('TOP') && !align.includes('BOTTOM'))) {
        if (!align.includes('OUT_')) {
          top = (parentHeight - widgetHeight) / 2 + oy;
        }
      }
      
      // Special cases for OUT_ alignments
      if (align.includes('OUT_TOP') && !align.includes('BOTTOM')) {
        top = -(widgetHeight) + oy;
      } else if (align.includes('OUT_LEFT') && !align.includes('RIGHT')) {
        left = -(widgetWidth) + ox;
      }
    }

    return { left: left + boundsOffsetX, top: top + boundsOffsetY };
  };

  const isFlowLayout = Boolean(inLayoutMode) && !(widget as any).ignore_layout && !(widget as any).floating;
  const { left, top } = getAlignedPosition();
  const autoSize = getAutoWidgetSize();
  const estSize = estimateWidgetSize(widget);
  const contentDrivenSize = widget.type === 'label' || widget.type === 'checkbox';
  const resolvedOuterW = widget.type === 'line'
    ? boundsWidth
    : (autoSize.width && autoSize.width !== 'SIZE_CONTENT'
      ? (typeof autoSize.width === 'number' ? autoSize.width : resolveDimPx(autoSize.width, boundsWidth, estSize.width))
      : (contentDrivenSize ? 'max-content' : estSize.width));
  const resolvedOuterH = widget.type === 'line'
    ? boundsHeight
    : (autoSize.height && autoSize.height !== 'SIZE_CONTENT'
      ? (typeof autoSize.height === 'number' ? autoSize.height : resolveDimPx(autoSize.height, boundsHeight, estSize.height))
      : (contentDrivenSize ? 'max-content' : estSize.height));

  const resizeHandleStyle: React.CSSProperties = {
    position: 'absolute',
    width: '8px',
    height: '8px',
    backgroundColor: '#61dafb',
    border: '1px solid #fff',
    borderRadius: '2px',
    zIndex: 10,
    boxShadow: '0 0 3px rgba(0,0,0,0.5)'
  };

  const effGridX = String((widget as any).grid_cell_x_align || gridDefaultXAlign || 'START').toUpperCase();
  const effGridY = String((widget as any).grid_cell_y_align || gridDefaultYAlign || 'START').toUpperCase();
  const gridCellStyle = isFlowLayout && inLayoutMode === 'grid'
    ? computeGridCellCss(widget, gridDefaultXAlign, gridDefaultYAlign)
    : undefined;
  const flexGrowVal = isFlowLayout && inLayoutMode === 'flex' && typeof (widget as any).flex_grow === 'number'
    ? (widget as any).flex_grow
    : undefined;
  const effectiveOuterW = isFlowLayout && inLayoutMode === 'grid' && (!autoSize.width || autoSize.width === '100%') && effGridX === 'STRETCH'
    ? '100%'
    : resolvedOuterW;
  const effectiveOuterH = isFlowLayout && inLayoutMode === 'grid' && (!autoSize.height || autoSize.height === '100%') && effGridY === 'STRETCH'
    ? '100%'
    : resolvedOuterH;

  return (
    <div
      ref={widgetRef}
      onMouseDown={handleMouseDown}
      style={{
        position: isFlowLayout ? 'relative' : 'absolute',
        left: isFlowLayout ? undefined : left,
        top: isFlowLayout ? undefined : top,
        flexShrink: isFlowLayout && inLayoutMode === 'flex' && !flexGrowVal ? 0 : undefined,
        flexGrow: flexGrowVal,
        ...(gridCellStyle || {}),
        width: effectiveOuterW,
        height: effectiveOuterH,
        minWidth: (widget.type === 'line' || widget.type === 'label' || autoSize.width || (isFlowLayout && inLayoutMode === 'grid')) ? undefined : '20px',
        minHeight: (widget.type === 'line' || widget.type === 'label' || autoSize.height || (isFlowLayout && inLayoutMode === 'grid')) ? undefined : '20px',
        cursor: widget.type === 'line' ? 'default' : (isDragging ? 'grabbing' : 'grab'),
        outline: isSelected ? '2px solid #61dafb' : 'none',
        outlineOffset: '2px',
        opacity: showHiddenGhost ? 0.45 : 1,
        filter: showHiddenGhost ? 'grayscale(0.18)' : 'none',
        boxSizing: 'border-box',
        transition: isDragging || isResizing ? 'none' : 'outline 0.15s ease'
      }}
      title={showHiddenGhost ? 'Hidden widget' : undefined}
    >
      {showHiddenGhost && (
        <div style={{
          position: 'absolute',
          inset: 0,
          border: '1px dashed rgba(255,255,255,0.45)',
          borderRadius: 'inherit',
          pointerEvents: 'none',
          zIndex: 2
        }} />
      )}
      {renderWidget()}
      
      {isSelected && (
        <>
          {/* Alignment anchor point crosshair */}
          {widget.align && widget.type !== 'line' && (() => {
            const align = widget.align.toUpperCase();
            let anchorX = '0%';
            let anchorY = '0%';
            
            // Horizontal anchor position
            if (align.includes('LEFT')) {
              anchorX = '0%';
            } else if (align.includes('RIGHT')) {
              anchorX = '100%';
            } else if (align.includes('CENTER') || align.includes('_MID')) {
              anchorX = '50%';
            }
            
            // Vertical anchor position
            if (align.includes('TOP')) {
              anchorY = '0%';
            } else if (align.includes('BOTTOM')) {
              anchorY = '100%';
            } else if (align === 'CENTER' || align.includes('MID') && !align.includes('TOP') && !align.includes('BOTTOM')) {
              anchorY = '50%';
            }
            
            return (
              <div style={{
                position: 'absolute',
                left: anchorX,
                top: anchorY,
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'none',
                zIndex: 20
              }}>
                {/* Crosshair */}
                <div style={{
                  position: 'absolute',
                  width: '12px',
                  height: '1px',
                  backgroundColor: '#ff4444',
                  left: '-6px',
                  top: '0'
                }} />
                <div style={{
                  position: 'absolute',
                  width: '1px',
                  height: '12px',
                  backgroundColor: '#ff4444',
                  left: '0',
                  top: '-6px'
                }} />
                {/* Center dot */}
                <div style={{
                  position: 'absolute',
                  width: '3px',
                  height: '3px',
                  backgroundColor: '#ff4444',
                  borderRadius: '50%',
                  left: '-1.5px',
                  top: '-1.5px'
                }} />
              </div>
            );
          })()}

          {/* Position indicator */}
          {widget.type !== 'line' && (
            <div
              style={{
                position: 'absolute',
                bottom: -22,
                right: 0,
                fontSize: '10px',
                color: '#61dafb',
                backgroundColor: '#1e1e1e',
                padding: '2px 6px',
                borderRadius: '3px',
                whiteSpace: 'nowrap',
                border: '1px solid #61dafb',
                boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
              }}
            >
              {widget.align 
                ? `${widget.align} (${widget.x || 0}, ${widget.y || 0}) → [${Math.round(left)}, ${Math.round(top)}]` 
                : `${widget.x || 0}, ${widget.y || 0}`}
            </div>
          )}

          {/* Size indicator */}
          {widget.type !== 'line' && (
            <div
              style={{
                position: 'absolute',
                top: -22,
                left: 0,
                fontSize: '10px',
                color: '#61dafb',
                backgroundColor: '#1e1e1e',
                padding: '2px 6px',
                borderRadius: '3px',
                whiteSpace: 'nowrap',
                border: '1px solid #61dafb',
                boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
              }}
            >
              {widget.width ?? (typeof resolvedOuterW === 'number' ? Math.round(resolvedOuterW) : (measuredBox ? Math.round(measuredBox.width) : 'auto'))}×{widget.height ?? (typeof resolvedOuterH === 'number' ? Math.round(resolvedOuterH) : (measuredBox ? Math.round(measuredBox.height) : 'auto'))}
            </div>
          )}

          {/* Resize handles - not for line widgets */}
          {widget.type !== 'line' && (
            <>
              {/* Top-left */}
              <div
                onMouseDown={(e) => handleResizeStart(e, 'nw')}
                style={{ ...resizeHandleStyle, top: -4, left: -4, cursor: 'nw-resize' }}
              />
              {/* Top */}
              <div
                onMouseDown={(e) => handleResizeStart(e, 'n')}
                style={{ ...resizeHandleStyle, top: -4, left: '50%', transform: 'translateX(-50%)', cursor: 'n-resize' }}
              />
              {/* Top-right */}
              <div
                onMouseDown={(e) => handleResizeStart(e, 'ne')}
                style={{ ...resizeHandleStyle, top: -4, right: -4, cursor: 'ne-resize' }}
              />
              {/* Right */}
              <div
                onMouseDown={(e) => handleResizeStart(e, 'e')}
                style={{ ...resizeHandleStyle, top: '50%', right: -4, transform: 'translateY(-50%)', cursor: 'e-resize' }}
              />
              {/* Bottom-right */}
              <div
                onMouseDown={(e) => handleResizeStart(e, 'se')}
                style={{ ...resizeHandleStyle, bottom: -4, right: -4, cursor: 'se-resize' }}
              />
              {/* Bottom */}
              <div
                onMouseDown={(e) => handleResizeStart(e, 's')}
                style={{ ...resizeHandleStyle, bottom: -4, left: '50%', transform: 'translateX(-50%)', cursor: 's-resize' }}
              />
              {/* Bottom-left */}
              <div
                onMouseDown={(e) => handleResizeStart(e, 'sw')}
                style={{ ...resizeHandleStyle, bottom: -4, left: -4, cursor: 'sw-resize' }}
              />
              {/* Left */}
              <div
                onMouseDown={(e) => handleResizeStart(e, 'w')}
                style={{ ...resizeHandleStyle, top: '50%', left: -4, transform: 'translateY(-50%)', cursor: 'w-resize' }}
              />
            </>
          )}
        </>
      )}
    </div>
  );
};
