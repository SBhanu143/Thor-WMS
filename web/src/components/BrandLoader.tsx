import React from 'react';
import { ThunderHammer } from './ThunderHammer';

interface BrandLoaderProps {
  compact?: boolean;
}

export const BrandLoader: React.FC<BrandLoaderProps> = ({ compact = false }) => {
  return (
    <div
      className="loading-screen"
      style={{ minHeight: compact ? '240px' : '55vh' }}
      role="status"
      aria-live="polite"
    >
      <div className="loading-content">
        <ThunderHammer size={compact ? 72 : 96} />
        <div className="loading-bar">
          <div className="loading-progress" />
        </div>
      </div>
    </div>
  );
};
