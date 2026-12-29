import React, { useEffect, useCallback } from 'react';
import { useDrop } from 'react-dnd';
import { useEditorStore } from '../store/editorStore';
import { Widget, WidgetType } from '../types/widgets';
import { WidgetConfig } from '../types/widgets';
import { CanvasWidget } from './CanvasWidget';
import { parseOpacity, colorWithAlpha, parseHexColor, hexToRgb } from '../utils/colorUtils';
import { parseLayoutInfo } from '../utils/lvglLayout';

export const Canvas: React.FC = () => {
  const { displaySize, previewScale, addWidget, getCurrentPage, selectedWidgetId, selectedWidgetPath, selectWidget, config, previewMode, snapToGrid, snapSize, editMode, addTopLayerWidget, currentPageId, setCurrentPage } = useEditorStore();
  const currentPage = getCurrentPage();
  const topLayerWidgets = config.top_layer?.widgets || [];
  const pages = config.pages || [];
  const currentPageIndex = pages.findIndex(p => p.id === currentPageId);
  const scaleFactor = previewScale / 100;

  const goToPrevPage = useCallback(() => {
    if (currentPageIndex > 0) setCurrentPage(pages[currentPageIndex - 1].id);
  }, [currentPageIndex, pages, setCurrentPage]);

  const goToNextPage = useCallback(() => {
    if (currentPageIndex < pages.length - 1) setCurrentPage(pages[currentPageIndex + 1].id);
  }, [currentPageIndex, pages, setCurrentPage]);

  // Keyboard navigation: arrow keys for prev/next page (only when no widget is selected)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.closest('.monaco-editor')) return;
      const hasWidgetSelected = Boolean(selectedWidgetId || selectedWidgetPath);
      if (e.key === 'PageUp' || (!hasWidgetSelected && e.key === 'ArrowLeft')) { e.preventDefault(); goToPrevPage(); }
      if (e.key === 'PageDown' || (!hasWidgetSelected && e.key === 'ArrowRight')) { e.preventDefault(); goToNextPage(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goToPrevPage, goToNextPage, selectedWidgetId, selectedWidgetPath]);

  const [, drop] = useDrop(() => ({
    accept: 'widget',
    drop: (item: { config: WidgetConfig }, monitor) => {
      const offset = monitor.getClientOffset();
      if (offset) {
        const canvasElement = document.getElementById('canvas');
        if (canvasElement) {
          const canvasRect = canvasElement.getBoundingClientRect();
          // Calculate position relative to canvas
          let x = (offset.x - canvasRect.left) / scaleFactor;
          let y = (offset.y - canvasRect.top) / scaleFactor;
          
          // Ensure widget stays within canvas bounds
          const widgetWidth = typeof item.config.defaultProps.width === 'number' ? item.config.defaultProps.width : 100;
          const widgetHeight = typeof item.config.defaultProps.height === 'number' ? item.config.defaultProps.height : 50;
          x = Math.max(0, Math.min(x, displaySize.width - widgetWidth));
          y = Math.max(0, Math.min(y, displaySize.height - widgetHeight));

          // Generate meaningful ID
          const timestamp = Date.now();
          const widgetId = `${item.config.type}_${timestamp}`;

          const newWidget: Widget = {
            ...item.config.defaultProps,
            id: widgetId,
            type: item.config.type as WidgetType,
            x: Math.round(x),
            y: Math.round(y),
            ...(typeof item.config.defaultProps.width === 'number' ? { _explicitWidth: true } : {}),
            ...(typeof item.config.defaultProps.height === 'number' ? { _explicitHeight: true } : {})
          } as Widget;

          if (editMode === 'top_layer') {
            addTopLayerWidget(newWidget);
          } else {
            addWidget(newWidget);
          }
        }
      }
    },
  }), [displaySize, scaleFactor, editMode, addWidget, addTopLayerWidget]);

  const handleCanvasClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      selectWidget(null);
    }
  };

  // Get LVGL background color from current page, theme.page, bg_color, or legacy disp_bg_color
  const pageTheme = config.theme?.page || {};
  const rawScreenBg = currentPage?.bg_color !== undefined
    ? currentPage.bg_color
    : (pageTheme.bg_color !== undefined
      ? pageTheme.bg_color
      : (config.bg_color !== undefined ? config.bg_color : config.disp_bg_color));
  const screenBgAlpha = currentPage?.bg_opa !== undefined ? parseOpacity(currentPage.bg_opa) : 1;
  const screenBgHex = rawScreenBg !== undefined ? parseHexColor(rawScreenBg, config.colors) : '#ffffff';
  const screenRgb = hexToRgb(screenBgHex);
  const isDarkScreen = (0.299 * screenRgb.r + 0.587 * screenRgb.g + 0.114 * screenRgb.b) < 128;
  const bgColor = rawScreenBg !== undefined
    ? colorWithAlpha(rawScreenBg, screenBgAlpha, config.colors)
    : '#ffffff';

  const rawPageTextColor = currentPage?.text_color ?? pageTheme.text_color ?? config.text_color;
  const pageDefaultTextColor = rawPageTextColor !== undefined
    ? parseHexColor(rawPageTextColor, config.colors)
    : (isDarkScreen ? '#e6ebf2' : '#1a1a2e');
  const pageDefaultTextFont = currentPage?.text_font ?? pageTheme.text_font ?? config.text_font;
  const pageDefaultTextAlign = currentPage?.text_align ?? pageTheme.text_align;
  const topLayerTextColor = config.text_color !== undefined
    ? parseHexColor(config.text_color, config.colors)
    : (isDarkScreen ? '#e6ebf2' : '#1a1a2e');

  const pageLayout = parseLayoutInfo(currentPage, pageTheme);
  const pagePadTop = Number(currentPage?.pad_top ?? pageTheme.pad_top ?? currentPage?.pad_ver ?? pageTheme.pad_ver ?? currentPage?.pad_all ?? pageTheme.pad_all ?? 0);
  const pagePadRight = Number(currentPage?.pad_right ?? pageTheme.pad_right ?? currentPage?.pad_hor ?? pageTheme.pad_hor ?? currentPage?.pad_all ?? pageTheme.pad_all ?? 0);
  const pagePadBottom = Number(currentPage?.pad_bottom ?? pageTheme.pad_bottom ?? currentPage?.pad_ver ?? pageTheme.pad_ver ?? currentPage?.pad_all ?? pageTheme.pad_all ?? 0);
  const pagePadLeft = Number(currentPage?.pad_left ?? pageTheme.pad_left ?? currentPage?.pad_hor ?? pageTheme.pad_hor ?? currentPage?.pad_all ?? pageTheme.pad_all ?? 0);
  const pageInnerW = Math.max(0, displaySize.width - pagePadLeft - pagePadRight);
  const pageInnerH = Math.max(0, displaySize.height - pagePadTop - pagePadBottom);
  const navButtonStyle: React.CSSProperties = {
    position: 'absolute',
    top: '50%',
    transform: 'translateY(-50%)',
    zIndex: 500,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 30,
    height: 30,
    background: 'linear-gradient(180deg, rgba(15,23,34,0.88), rgba(10,15,23,0.78))',
    color: '#d8f0ff',
    cursor: 'pointer',
    borderRadius: '999px',
    fontSize: 18,
    fontWeight: 700,
    userSelect: 'none',
    border: '1px solid rgba(114, 181, 224, 0.28)',
    boxShadow: '0 8px 18px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.08)',
    opacity: 0.72,
    transition: 'opacity 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease'
  };

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: previewMode ? '#000' : '#252526',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      {/* Display size bar - non-overlapping header strip above the scrollable canvas */}
      {!previewMode && (
        <div style={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          padding: '5px 12px',
          backgroundColor: '#202022',
          borderBottom: '1px solid #333',
          fontSize: '12px',
          color: '#ccc'
        }}>
          <span style={{ fontWeight: 600, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>
            {displaySize.width} × {displaySize.height} px
          </span>
          <span style={{ color: '#666' }}>•</span>
          <span>{previewScale}%</span>
          {editMode === 'top_layer' && (
            <>
              <span style={{ color: '#666' }}>•</span>
              <span style={{ color: '#61dafb', fontWeight: 500 }}>Top Layer</span>
            </>
          )}
        </div>
      )}

      {/* Scrollable viewport: using margin: auto instead of flex center prevents clipping top/left on large/zoomed canvases */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: 'flex',
          overflow: 'auto',
          padding: previewMode ? '0' : '24px'
        }}
      >
        <div
          style={{
            width: displaySize.width * scaleFactor,
            height: displaySize.height * scaleFactor,
            position: 'relative',
            flexShrink: 0,
            margin: 'auto'
          }}
        >
        <div
          id="canvas"
          ref={drop}
          onClick={handleCanvasClick}
          style={{
            width: displaySize.width,
            height: displaySize.height,
            backgroundColor: bgColor,
            position: 'relative',
            border: previewMode ? 'none' : '2px solid #444',
            boxShadow: previewMode ? 'none' : '0 4px 20px rgba(0,0,0,0.5)',
            cursor: 'default',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
            overflow: 'hidden',
            transform: `scale(${scaleFactor})`,
            transformOrigin: 'top left'
          }}
        >
        
        {/* Show welcome message if no pages */}
        {(!config.pages || config.pages.length === 0 || !currentPage) && editMode === 'pages' && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            textAlign: 'center',
            color: '#888',
            fontSize: '16px',
            pointerEvents: 'none'
          }}>
            <div style={{ marginBottom: '20px', fontSize: '48px' }}>📄</div>
            <div style={{ marginBottom: '16px', fontWeight: 600, color: '#ccc' }}>
              No configuration loaded
            </div>
            <div style={{ marginBottom: '8px' }}>
              Click "Import YAML" in the toolbar to get started
            </div>
            <div style={{ fontSize: '14px', color: '#666' }}>
              or drag widgets from the palette to create a new design
            </div>
          </div>
        )}
        
        {/* Render page widgets when in pages mode */}
        {editMode === 'pages' && currentPage && (
          <div
            onClick={handleCanvasClick}
            style={{
              position: 'absolute',
              inset: 0,
              paddingTop: `${pagePadTop}px`,
              paddingRight: `${pagePadRight}px`,
              paddingBottom: `${pagePadBottom}px`,
              paddingLeft: `${pagePadLeft}px`,
              boxSizing: 'border-box',
              display: pageLayout.mode === 'grid' ? 'grid' : (pageLayout.mode === 'flex' ? 'flex' : 'block'),
              flexDirection: pageLayout.flexDirection,
              flexWrap: pageLayout.flexWrap,
              justifyContent: pageLayout.justifyContent,
              alignItems: pageLayout.alignItems,
              alignContent: pageLayout.alignContent,
              gridTemplateColumns: pageLayout.gridTemplateColumns,
              gridTemplateRows: pageLayout.gridTemplateRows,
              rowGap: pageLayout.mode ? `${pageLayout.rowGap}px` : undefined,
              columnGap: pageLayout.mode ? `${pageLayout.columnGap}px` : undefined,
            }}
          >
            {currentPage.widgets.map((widget, index) => (
              <CanvasWidget
                key={widget.id}
                widget={widget}
                widgetPath={`${index}`}
                inLayoutMode={pageLayout.mode}
                gridDefaultXAlign={pageLayout.gridDefaultXAlign}
                gridDefaultYAlign={pageLayout.gridDefaultYAlign}
                isDark={isDarkScreen}
                defaultTextColor={pageDefaultTextColor}
                defaultTextFont={pageDefaultTextFont}
                defaultTextAlign={pageDefaultTextAlign}
                parentBounds={{
                  width: pageInnerW,
                  height: pageInnerH,
                  offsetX: pagePadLeft,
                  offsetY: pagePadTop,
                }}
                isSelected={!previewMode && selectedWidgetPath === `${index}`}
              />
            ))}
          </div>
        )}
        
        {/* Top layer widgets - always rendered above page content, unaffected by page layout */}
        {topLayerWidgets.map((widget) => (
          <CanvasWidget
            key={widget.id}
            widget={widget}
            isSelected={!previewMode && editMode === 'top_layer' && widget.id === selectedWidgetId}
            isTopLayer={true}
            isDark={isDarkScreen}
            defaultTextColor={topLayerTextColor}
            defaultTextFont={config.text_font}
          />
        ))}

        {/* Page navigation overlay — prev/next arrows + page indicator */}
        {pages.length > 1 && (
          <>
            {/* Left arrow */}
            {currentPageIndex > 0 && (
              <div
                onClick={(e) => { e.stopPropagation(); goToPrevPage(); }}
                title="Previous page (←)"
                style={{
                  ...navButtonStyle,
                  left: 8,
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.opacity = '1';
                  e.currentTarget.style.transform = 'translateY(-50%) scale(1.04)';
                  e.currentTarget.style.boxShadow = '0 12px 24px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.1)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.opacity = '0.72';
                  e.currentTarget.style.transform = 'translateY(-50%) scale(1)';
                  e.currentTarget.style.boxShadow = '0 8px 18px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.08)';
                }}
              >‹</div>
            )}
            {/* Right arrow */}
            {currentPageIndex < pages.length - 1 && (
              <div
                onClick={(e) => { e.stopPropagation(); goToNextPage(); }}
                title="Next page (→)"
                style={{
                  ...navButtonStyle,
                  right: 8,
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.opacity = '1';
                  e.currentTarget.style.transform = 'translateY(-50%) scale(1.04)';
                  e.currentTarget.style.boxShadow = '0 12px 24px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.1)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.opacity = '0.72';
                  e.currentTarget.style.transform = 'translateY(-50%) scale(1)';
                  e.currentTarget.style.boxShadow = '0 8px 18px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.08)';
                }}
              >›</div>
            )}
            {/* Page indicator */}
            <div
              style={{
                position: 'absolute',
                top: 8,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 500,
                display: 'flex',
                gap: 6,
                pointerEvents: 'none',
                padding: '5px 10px',
                borderRadius: 999,
                background: 'linear-gradient(180deg, rgba(8,12,18,0.78), rgba(8,12,18,0.5))',
                border: '1px solid rgba(114, 181, 224, 0.18)',
                boxShadow: '0 10px 24px rgba(0,0,0,0.24)'
              }}
            >
              {pages.map((p, i) => (
                <div
                  key={p.id}
                  title={p.id}
                  style={{
                    width: i === currentPageIndex ? 18 : 7,
                    height: 7,
                    borderRadius: 999,
                    background: i === currentPageIndex
                      ? 'linear-gradient(90deg, #78d6ff, #2f8cd8)'
                      : 'rgba(255,255,255,0.26)',
                    boxShadow: i === currentPageIndex ? '0 0 10px rgba(68, 186, 255, 0.38)' : 'none',
                    transition: 'all 0.2s ease'
                  }}
                />
              ))}
            </div>
          </>
        )}
        
        {/* Grid overlay */}
        {!previewMode && snapToGrid && (
          <svg
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              opacity: 0.1
            }}
          >
            <defs>
              <pattern id="grid" width={snapSize} height={snapSize} patternUnits="userSpaceOnUse">
                <path d={`M ${snapSize} 0 L 0 0 0 ${snapSize}`} fill="none" stroke="#666" strokeWidth="0.5" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />
          </svg>
        )}
        </div>
        </div>
      </div>
    </div>
  );
};
