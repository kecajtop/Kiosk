import React, { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { serializePageForPreview } from '../utils/lvglPreviewSerializer';
import { renderLvglScene } from '../wasm/lvglPreview';
import { parseHexColor } from '../utils/colorUtils';

// Pokazuje stronę renderowaną przez PRAWDZIWY LVGL (skompilowany do WebAssembly, patrz
// wasm/README.md), a nie przez przybliżenie CSS używane w CanvasWidget.tsx. To widok
// tylko-do-podglądu w v1: nie da się w nim przeciągać/edytować widgetów (edycja zostaje
// w zwykłym Canvas.tsx) — to jedyny sposób, żeby sprawdzić, jak layout faktycznie wygląda
// w realnym LVGL, bez przebudowy ESPHome.
export const RealLvglPreview: React.FC = () => {
  const { displaySize, previewScale, config, currentPageId } = useEditorStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [skippedTypes, setSkippedTypes] = useState<string[]>([]);
  const [rendering, setRendering] = useState(false);
  const scaleFactor = previewScale / 100;
  const currentPage = config.pages.find(p => p.id === currentPageId);
  const rawBg = currentPage?.bg_color !== undefined ? currentPage.bg_color : config.bg_color;
  const bgColor = rawBg !== undefined ? parseHexColor(rawBg, config.colors) : '#ffffff';

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setRendering(true);
      const scene = serializePageForPreview(config, currentPageId, displaySize);
      setSkippedTypes(scene.skippedTypes || []);
      renderLvglScene(displaySize.width, displaySize.height, scene)
        .then((rgba) => {
          if (cancelled) return;
          setError(null);
          const canvas = canvasRef.current;
          if (!canvas) return;
          canvas.width = displaySize.width;
          canvas.height = displaySize.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          // TS 5.7+ zapożycza generyczny typ `Uint8ClampedArray<ArrayBufferLike>` z HEAPU8
          // (bufor WASM może być `SharedArrayBuffer` przy ALLOW_MEMORY_GROWTH), ale w runtime
          // to zwykła, świeżo zaalokowana tablica — rzutowanie jest tu bezpieczne.
          const imageData = new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, displaySize.width, displaySize.height);
          ctx.putImageData(imageData, 0, 0);
        })
        .catch((err) => {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          if (!cancelled) setRendering(false);
        });
    }, 150); // debounce - unikamy przerenderowania przy każdym pojedynczym znaku wpisywanym w polu

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [config, currentPageId, displaySize.width, displaySize.height]);

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#252526',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      <div style={{
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        padding: '5px 12px',
        backgroundColor: '#202022',
        borderBottom: '1px solid #333',
        fontSize: '12px',
        color: '#fff',
        fontWeight: 500
      }}>
        <span>🔍 Prawdziwy podgląd LVGL</span>
        <span style={{ color: '#666' }}>•</span>
        <span style={{ color: '#ccc', fontVariantNumeric: 'tabular-nums' }}>
          {displaySize.width} × {displaySize.height} px ({previewScale}%)
        </span>
        {rendering && <span style={{ color: '#888' }}>renderowanie…</span>}
      </div>

      <div
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'auto',
          padding: '24px'
        }}
      >
        <div
          style={{
            margin: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}
        >
          <div
            style={{
              width: displaySize.width * scaleFactor,
              height: displaySize.height * scaleFactor,
              position: 'relative',
              flexShrink: 0
            }}
          >
            <canvas
              ref={canvasRef}
              style={{
                width: displaySize.width,
                height: displaySize.height,
                backgroundColor: bgColor,
                border: '2px solid #444',
                boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
                transform: `scale(${scaleFactor})`,
                transformOrigin: 'top left',
                imageRendering: 'pixelated'
              }}
            />
          </div>

          {error && (
            <div style={{
              marginTop: '16px',
              maxWidth: '480px',
              color: '#ff8080',
              fontSize: '13px',
              textAlign: 'center',
              backgroundColor: '#2c1a1a',
              border: '1px solid #663333',
              borderRadius: '4px',
              padding: '10px 14px'
            }}>
              Błąd renderowania podglądu LVGL: {error}
            </div>
          )}

          {skippedTypes.length > 0 && (
            <div style={{
              marginTop: '12px',
              maxWidth: '480px',
              color: '#f2b035',
              fontSize: '12px',
              textAlign: 'center',
              backgroundColor: '#2d2312',
              border: '1px solid #6b4e1f',
              borderRadius: '4px',
              padding: '7px 12px'
            }}>
              Pominięte w silniku WASM (widoczne w trybie Edycja): {skippedTypes.join(', ')}
            </div>
          )}

          <p style={{ marginTop: '14px', fontSize: '12px', color: '#888', maxWidth: '480px', textAlign: 'center' }}>
            Ten widok renderuje stronę przez prawdziwą bibliotekę LVGL (WebAssembly) z obsługą
            wymiarów %, <code>top_layer</code>, <code>theme</code> oraz układów FLEX/GRID. Edycja
            działa w widoku „Edycja”.
          </p>
        </div>
      </div>
    </div>
  );
};
