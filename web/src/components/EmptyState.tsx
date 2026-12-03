import React from 'react';
import { ThunderHammer } from './ThunderHammer';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
}) => {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '32px 20px',
        gap: '10px',
      }}
    >
      <ThunderHammer size={58} />
      <h4
        style={{
          fontSize: '14px',
          fontWeight: 700,
          color: 'var(--text-primary)',
          marginTop: '4px',
        }}
      >
        {title}
      </h4>
      <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '360px' }}>
        {description}
      </p>
      {actionLabel && onAction && (
        <button className="btn btn-primary" style={{ marginTop: '6px' }} onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
};
