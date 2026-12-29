import React, { useState, useRef } from 'react';
import { Save, Upload, Download, Monitor, Code, Eye, FileJson, Clipboard, Undo, Redo, Layers, List, AlertTriangle, Info, AlertCircle, X, Scan, Tag, LayoutGrid, FilePlus } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { configToPagesYaml, parseFullESPHomeFile, reconstructFullESPHomeYaml } from '../utils/yamlConverter';
import { DISPLAY_PRESETS } from '../config/widgetConfigs';
import { EXAMPLE_GROUPS, OFFICIAL_ESPHOME_EXAMPLES } from '../data/esphomeExamples';
import { EsphomeFileBrowser } from './EsphomeFileBrowser';
import { NewProjectWizard } from './NewProjectWizard';
import { ValidationStatus } from './ValidationStatus';
import { VersionHistory } from './VersionHistory';

interface ToolbarProps {
  viewMode: 'visual' | 'code' | 'split';
  onViewModeChange: (mode: 'visual' | 'code' | 'split') => void;
  showStylesPanel?: boolean;
  onShowStylesPanel?: () => void;
  showRealPreview?: boolean;
  onToggleRealPreview?: () => void;
  showWidgetIds?: boolean;
  onToggleWidgetIds?: () => void;
  showPalette?: boolean;
  onTogglePalette?: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  viewMode,
  onViewModeChange,
  showStylesPanel,
  onShowStylesPanel,
  showRealPreview,
  onToggleRealPreview,
  showWidgetIds,
  onToggleWidgetIds,
  showPalette,
  onTogglePalette
}) => {
  const { config, loadConfig, displaySize, previewScale, setDisplaySize, setPreviewScale, undo, redo, canUndo, canRedo, snapToGrid, setSnapToGrid, previewMode, setPreviewMode, showPageTree, setShowPageTree, rawEsphomeYaml, setRawEsphomeYaml, lastImportIssues, setLastImportIssues, setOpenEsphomePath, setOpenEsphomeOriginalContent, saveVersion } = useEditorStore();
  const [displayPreset, setDisplayPreset] = useState<keyof typeof DISPLAY_PRESETS>('CYD 2.8" ESP32-S3');
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [showIssuesModal, setShowIssuesModal] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const pasteTextAreaRef = useRef<HTMLTextAreaElement>(null);

  const handleExport = () => {
    let content: string;
    let filename: string;
    if (rawEsphomeYaml) {
      content = reconstructFullESPHomeYaml(rawEsphomeYaml, config);
      filename = 'esphome-device.yaml';
    } else {
      content = configToPagesYaml(config);
      filename = 'esphome-lvgl-config.yaml';
    }
    const blob = new Blob([content], { type: 'text/yaml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveProject = () => {
    const projectData = {
      version: '1.0',
      config,
      displaySize,
      timestamp: new Date().toISOString()
    };
    const json = JSON.stringify(projectData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lvgl-project.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadProject = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          try {
            const projectData = JSON.parse(event.target?.result as string);
            if (projectData.config) {
              loadConfig(projectData.config);
              setOpenEsphomePath(null);
              setOpenEsphomeOriginalContent(null);
              saveVersion('Loaded project file');
              if (projectData.displaySize) {
                setDisplaySize(projectData.displaySize);
                setDisplayPreset('Custom');
              }
            }
          } catch (error) {
            alert('Error loading project file: ' + error);
          }
        };
        reader.readAsText(file);
      }
    };
    input.click();
  };

  const applyYamlImport = (yamlCode: string) => {
    const result = parseFullESPHomeFile(yamlCode);
    loadConfig(result.lvglConfig);
    if (result.detectedDisplaySize) {
      setDisplaySize(result.detectedDisplaySize);
      setDisplayPreset('Custom');
    }
    setRawEsphomeYaml(result.isFullFile ? yamlCode : null);
    setLastImportIssues(result.issues);
    setOpenEsphomePath(null);
    setOpenEsphomeOriginalContent(null);
    saveVersion(`Imported ${result.isFullFile ? 'full ESPHome file' : 'LVGL YAML'}`);
    if (result.issues.length > 0) setShowIssuesModal(true);
  };

  const handleLoadExample = (exampleId: string) => {
    const ex = OFFICIAL_ESPHOME_EXAMPLES.find((e) => e.id === exampleId);
    if (!ex) return;
    try {
      const result = parseFullESPHomeFile(ex.yaml);
      loadConfig(result.lvglConfig);
      setDisplaySize({ width: ex.width, height: ex.height });
      setDisplayPreset('Custom');
      setRawEsphomeYaml(null);
      setLastImportIssues(result.issues);
      setOpenEsphomePath(null);
      setOpenEsphomeOriginalContent(null);
      saveVersion(`Przykład ESPHome: ${ex.label}`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      alert('Błąd ładowania przykładu:\n\n' + errorMsg);
    }
  };

  const handlePasteCode = () => {
    setShowPasteModal(true);
  };

  const handlePasteSubmit = () => {
    const yamlCode = pasteTextAreaRef.current?.value;
    if (yamlCode) {
      try {
        applyYamlImport(yamlCode);
        setShowPasteModal(false);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        alert('Error parsing YAML:\n\n' + errorMsg + '\n\nPlease check your YAML syntax.');
      }
    }
  };


  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.yaml,.yml';
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          try {
            const yamlText = event.target?.result as string;
            applyYamlImport(yamlText);
          } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            alert('Error loading YAML file:\n\n' + errorMsg + '\n\nPlease check your YAML syntax.');
          }
        };
        reader.readAsText(file);
      }
    };
    input.click();
  };

  const handleDisplayPresetChange = (preset: keyof typeof DISPLAY_PRESETS) => {
    setDisplayPreset(preset);
    if (preset !== 'Custom') {
      setDisplaySize(DISPLAY_PRESETS[preset]);
    }
  };

  const handleCustomSize = () => {
    const width = prompt('Enter display width:', displaySize.width.toString());
    const height = prompt('Enter display height:', displaySize.height.toString());
    if (width && height) {
      const w = parseInt(width, 10);
      const h = parseInt(height, 10);
      if (!Number.isInteger(w) || !Number.isInteger(h) || w < 32 || w > 4096 || h < 32 || h > 4096) {
        alert('Invalid display size. Width and height must be integers between 32 and 4096.');
        return;
      }
      setDisplaySize({ width: w, height: h });
      setDisplayPreset('Custom');
    }
  };

  return (
    <div
      style={{
        minHeight: '44px',
        flexShrink: 0,
        backgroundColor: '#252526',
        borderBottom: '1px solid #3c3c3c',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        padding: '6px 12px',
        gap: '6px 10px',
        justifyContent: 'space-between'
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', minWidth: 0 }}>
        <h1 style={{ color: '#61dafb', margin: '0 4px 0 0', fontSize: '15px', fontWeight: 600, whiteSpace: 'nowrap' }}>
          ESPHome LVGL
        </h1>
        
        <div className="tb-sep" />
        
        <button
          onClick={undo}
          disabled={!canUndo()}
          title="Undo (Ctrl+Z)"
          className="tb-btn"
          style={{ padding: '4px 7px' }}
        >
          <Undo size={14} />
        </button>
        
        <button
          onClick={redo}
          disabled={!canRedo()}
          title="Redo (Ctrl+Y)"
          className="tb-btn"
          style={{ padding: '4px 7px' }}
        >
          <Redo size={14} />
        </button>
        
        <div className="tb-sep" />
        
        <button
          onClick={() => setShowWizard(true)}
          title="Kreator nowego projektu ESPHome LVGL (wybór płytki, ekranu, Wi-Fi i szablonu)"
          className="tb-btn tb-btn-active"
        >
          <FilePlus size={14} />
          Nowy projekt
        </button>

        <button onClick={handleLoadProject} title="Load JSON project" className="tb-btn">
          <FileJson size={14} />
          Load
        </button>
        
        <button onClick={handleSaveProject} title="Save JSON project" className="tb-btn">
          <Save size={14} />
          Save
        </button>
        
        <div className="tb-sep" />
        
        <button onClick={handleImport} title="Import YAML file" className="tb-btn">
          <Upload size={14} />
          Import
        </button>
        
        <button
          onClick={handleExport}
          className={rawEsphomeYaml ? 'tb-btn tb-btn-ok' : 'tb-btn'}
          title={rawEsphomeYaml ? 'Export full ESPHome file with updated LVGL section' : 'Export LVGL YAML'}
        >
          <Download size={14} />
          {rawEsphomeYaml ? 'Export Full' : 'Export'}
        </button>

        <button onClick={handlePasteCode} title="Paste YAML code" className="tb-btn">
          <Clipboard size={14} />
          Paste
        </button>

        <select
          className="tb-select"
          value=""
          onChange={(e) => {
            if (e.target.value) handleLoadExample(e.target.value);
          }}
          title="Załaduj oficjalny przykład z esphome.io (Cookbook, Układy, Widgety)"
          style={{ maxWidth: '185px' }}
        >
          <option value="">Przykłady ESPHome ({OFFICIAL_ESPHOME_EXAMPLES.length})…</option>
          {EXAMPLE_GROUPS.map((group) => (
            <optgroup key={group} label={group}>
              {OFFICIAL_ESPHOME_EXAMPLES.filter((ex) => ex.group === group).map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.label} ({ex.width}×{ex.height})
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        <EsphomeFileBrowser />
        <ValidationStatus />
        <VersionHistory />

        {lastImportIssues.length > 0 && (
          <button
            onClick={() => setShowIssuesModal(true)}
            title="Show compatibility issues from last import"
            className="tb-btn tb-btn-warn"
          >
            <AlertTriangle size={14} />
            {lastImportIssues.length}
          </button>
        )}
        
        <div className="tb-sep" />
        
        {onShowStylesPanel && (
          <button
            onClick={onShowStylesPanel}
            title="Manage Styles"
            className={showStylesPanel ? 'tb-btn tb-btn-active' : 'tb-btn'}
          >
            <Layers size={14} />
            Styles
          </button>
        )}

        <button
          onClick={() => setShowPageTree(!showPageTree)}
          title="Toggle Page Structure panel"
          className={showPageTree ? 'tb-btn tb-btn-active' : 'tb-btn'}
        >
          <List size={14} />
          Pages
        </button>

        {onTogglePalette && (
          <button
            onClick={onTogglePalette}
            title="Toggle Widgets palette"
            className={showPalette ? 'tb-btn tb-btn-active' : 'tb-btn'}
          >
            <LayoutGrid size={14} />
            Widgets
          </button>
        )}

        {onToggleWidgetIds && (
          <button
            onClick={onToggleWidgetIds}
            title="Toggle Widget IDs panel"
            className={showWidgetIds ? 'tb-btn tb-btn-active' : 'tb-btn'}
          >
            <Tag size={14} />
            IDs
          </button>
        )}
        
        <div className="tb-sep" />
        
        <label style={{ 
          display: 'inline-flex', 
          alignItems: 'center', 
          gap: '5px', 
          cursor: 'pointer',
          color: '#ccc',
          fontSize: '12px',
          whiteSpace: 'nowrap'
        }}>
          <input
            type="checkbox"
            checked={snapToGrid}
            onChange={(e) => setSnapToGrid(e.target.checked)}
            style={{ width: '14px', height: '14px', cursor: 'pointer' }}
          />
          Snap
        </label>

        <button
          onClick={() => setPreviewMode(!previewMode)}
          className={previewMode ? 'tb-btn tb-btn-active' : 'tb-btn'}
          title="Toggle clean preview mode"
        >
          <Eye size={14} />
          {previewMode ? 'Exit Preview' : 'Preview'}
        </button>

        {onToggleRealPreview && (
          <button
            onClick={onToggleRealPreview}
            title="Otwórz interaktywny emulator ekranu urządzenia ESPHome LVGL (1:1 + porównanie z WASM)"
            className={showRealPreview ? 'tb-btn tb-btn-active' : 'tb-btn'}
          >
            <Scan size={14} />
            {showRealPreview ? 'Edycja' : 'Emulator ekranu'}
          </button>
        )}
        
        <div className="tb-sep" />
        
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
          <Monitor size={14} color="#aaa" />
          <select
            value={displayPreset}
            onChange={(e) => handleDisplayPresetChange(e.target.value as keyof typeof DISPLAY_PRESETS)}
            style={{
              backgroundColor: '#333',
              color: '#fff',
              border: '1px solid #4d4d50',
              borderRadius: '4px',
              padding: '3px 6px',
              height: '28px',
              fontSize: '12px',
              cursor: 'pointer',
              maxWidth: '210px'
            }}
          >
            {Object.keys(DISPLAY_PRESETS).map((preset) => (
              <option key={preset} value={preset}>
                {preset} ({DISPLAY_PRESETS[preset as keyof typeof DISPLAY_PRESETS].width}×
                {DISPLAY_PRESETS[preset as keyof typeof DISPLAY_PRESETS].height})
              </option>
            ))}
          </select>
          {displayPreset === 'Custom' && (
            <button onClick={handleCustomSize} className="tb-btn">
              Size
            </button>
          )}
        </div>

        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          color: '#ccc',
          fontSize: '12px',
          whiteSpace: 'nowrap',
          flexShrink: 0
        }}>
          <input
            type="range"
            min={100}
            max={200}
            step={10}
            value={previewScale}
            onChange={(e) => setPreviewScale(parseInt(e.target.value, 10))}
            style={{ width: '76px', cursor: 'pointer' }}
            title="Preview scale from 100% to 200%"
          />
          <span style={{ minWidth: '34px', color: '#fff', fontVariantNumeric: 'tabular-nums' }}>
            {previewScale}%
          </span>
        </label>
      </div>

      <div
        style={{
          display: 'inline-flex',
          backgroundColor: '#1e1e1e',
          border: '1px solid #3c3c3c',
          borderRadius: '5px',
          padding: '2px',
          gap: '2px',
          flexShrink: 0
        }}
      >
        <button
          onClick={() => onViewModeChange('visual')}
          style={{
            backgroundColor: viewMode === 'visual' ? '#61dafb' : 'transparent',
            color: viewMode === 'visual' ? '#000' : '#ccc',
            border: 'none',
            borderRadius: '3px',
            padding: '4px 9px',
            height: '24px',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '12px',
            fontWeight: viewMode === 'visual' ? 600 : 400,
            whiteSpace: 'nowrap'
          }}
        >
          <Eye size={13} />
          Visual
        </button>
        <button
          onClick={() => onViewModeChange('code')}
          style={{
            backgroundColor: viewMode === 'code' ? '#61dafb' : 'transparent',
            color: viewMode === 'code' ? '#000' : '#ccc',
            border: 'none',
            borderRadius: '3px',
            padding: '4px 9px',
            height: '24px',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '12px',
            fontWeight: viewMode === 'code' ? 600 : 400,
            whiteSpace: 'nowrap'
          }}
        >
          <Code size={13} />
          Code
        </button>
        <button
          onClick={() => onViewModeChange('split')}
          style={{
            backgroundColor: viewMode === 'split' ? '#61dafb' : 'transparent',
            color: viewMode === 'split' ? '#000' : '#ccc',
            border: 'none',
            borderRadius: '3px',
            padding: '4px 9px',
            height: '24px',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '12px',
            fontWeight: viewMode === 'split' ? 600 : 400,
            whiteSpace: 'nowrap'
          }}
        >
          Split
        </button>
      </div>

      {/* Paste Code Modal */}
      {showPasteModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
          onClick={() => setShowPasteModal(false)}
        >
          <div
            style={{
              backgroundColor: '#2c2c2c',
              borderRadius: '8px',
              padding: '24px',
              width: '600px',
              maxWidth: '90vw',
              maxHeight: '80vh',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: 0, color: '#fff', fontSize: '18px' }}>Paste LVGL YAML Code</h2>
            <p style={{ margin: 0, color: '#aaa', fontSize: '14px' }}>
              Paste your ESPHome LVGL YAML configuration below
            </p>
            <textarea
              ref={pasteTextAreaRef}
              placeholder="pages:\n  - id: main_page\n    widgets:\n      - label:\n          id: my_label\n          text: 'Hello'\n          x: 10\n          y: 20"
              style={{
                flex: 1,
                minHeight: '300px',
                backgroundColor: '#1e1e1e',
                border: '1px solid #444',
                borderRadius: '4px',
                color: '#fff',
                padding: '12px',
                fontSize: '14px',
                fontFamily: 'monospace',
                resize: 'vertical'
              }}
            />
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setShowPasteModal(false)}
                style={{
                  backgroundColor: '#444',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '8px 16px',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handlePasteSubmit}
                style={{
                  backgroundColor: '#61dafb',
                  color: '#000',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '8px 16px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: 600
                }}
              >
                Parse & Load
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incompatibility Issues Modal */}
      {showIssuesModal && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000
        }}>
          <div style={{
            backgroundColor: '#1e1e1e', border: '1px solid #555', borderRadius: '8px',
            padding: '24px', width: '680px', maxWidth: '95vw', maxHeight: '80vh',
            display: 'flex', flexDirection: 'column', gap: '16px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlertTriangle size={20} color='#f0a500' />
                <span style={{ color: '#fff', fontWeight: 700, fontSize: '16px' }}>
                  Compatibility Report
                </span>
              </div>
              {rawEsphomeYaml && (
                <span style={{ fontSize: '12px', color: '#4ec94e', background: '#1a3a1a', padding: '2px 10px', borderRadius: '12px' }}>
                  ✓ Full ESPHome file detected – export will reconstruct the complete YAML
                </span>
              )}
              <button onClick={() => setShowIssuesModal(false)} style={{ background:'none', border:'none', cursor:'pointer', color:'#888' }}>
                <X size={18} />
              </button>
            </div>

            <p style={{ margin: 0, color: '#aaa', fontSize: '13px' }}>
              The following features in the imported file are{' '}
              <strong style={{ color: '#fff' }}>preserved on export</strong> but cannot be edited visually:
            </p>

            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '50vh' }}>
              {lastImportIssues.map((issue, i) => {
                const color = issue.severity === 'error' ? '#ff6b6b' : issue.severity === 'warning' ? '#f0a500' : '#6cb6ff';
                const Icon = issue.severity === 'error' ? AlertCircle : issue.severity === 'warning' ? AlertTriangle : Info;
                return (
                  <div key={i} style={{
                    display: 'flex', gap: '10px', alignItems: 'flex-start',
                    background: '#2a2a2a', borderRadius: '6px', padding: '8px 12px',
                    borderLeft: `3px solid ${color}`
                  }}>
                    <Icon size={14} color={color} style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        {issue.category}
                      </span>
                      <span style={{ color: '#e0e0e0', fontSize: '13px' }}>{issue.message}</span>
                      {issue.detail && <span style={{ color: '#888', fontSize: '12px' }}>{issue.detail}</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              {rawEsphomeYaml && (
                <button
                  onClick={() => { setRawEsphomeYaml(null); setShowIssuesModal(false); }}
                  style={{ background: '#3a2a2a', color: '#ff9999', border: '1px solid #664444',
                    borderRadius: '4px', padding: '7px 14px', cursor: 'pointer', fontSize: '13px' }}
                >
                  Discard non-LVGL sections
                </button>
              )}
              <button
                onClick={() => setShowIssuesModal(false)}
                style={{ background: '#61dafb', color: '#000', border: 'none',
                  borderRadius: '4px', padding: '7px 18px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}
              >
                OK, Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {showWizard && (
        <NewProjectWizard
          onClose={() => setShowWizard(false)}
          onProjectCreated={() => setDisplayPreset('Custom')}
        />
      )}
    </div>
  );
};
