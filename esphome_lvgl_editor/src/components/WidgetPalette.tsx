import React from 'react';
import { WIDGET_CONFIGS } from '../config/widgetConfigs';
import { WidgetPaletteItem } from './WidgetPaletteItem';

export const WidgetPalette: React.FC = () => {
  return (
    <div
      style={{
        width: '176px',
        flexShrink: 0,
        backgroundColor: '#1e1e1e',
        padding: '10px',
        overflowY: 'auto',
        borderRight: '1px solid #333'
      }}
    >
      <h3 style={{ color: '#fff', marginBottom: '10px', fontSize: '13px', fontWeight: 600 }}>Widgets</h3>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '6px'
        }}
      >
        {WIDGET_CONFIGS.map((config) => (
          <WidgetPaletteItem key={config.type} config={config} />
        ))}
      </div>
    </div>
  );
};
