import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ThunderHammer } from './ThunderHammer';
import { Shield, KeyRound, Lock, X, CheckCircle, AlertCircle } from 'lucide-react';

interface OperatorAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OperatorAuthModal: React.FC<OperatorAuthModalProps> = ({ isOpen, onClose }) => {
  const { user, login, pinLogin, logout } = useAuth();
  const [mode, setMode] = useState<'password' | 'pin'>('password');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [status, setStatus] = useState<{ type: 'error' | 'success'; msg: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setSubmitting(true);

    const ok = mode === 'password'
      ? await login(username.trim(), password)
      : await pinLogin(username.trim(), pin.trim());

    setSubmitting(false);
    if (ok) {
      setStatus({ type: 'success', msg: 'Operator session authenticated.' });
      setTimeout(() => {
        setPassword('');
        setPin('');
        onClose();
      }, 800);
    } else {
      setStatus({ type: 'error', msg: 'Authentication failed or backend offline.' });
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="glass-card modal-content"
        style={{ maxWidth: '420px', padding: '28px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onClose}
          aria-label="Close operator authentication dialog"
          style={{ position: 'absolute', top: '14px', right: '14px', padding: '6px' }}
        >
          <X size={18} />
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '20px', textAlign: 'center' }}>
          <ThunderHammer size={72} />
          <h3 style={{ marginTop: '6px', letterSpacing: '0.08em' }}>THOR ARISE</h3>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Session: <strong style={{ color: 'var(--text-primary)' }}>{user?.full_name}</strong> ({user?.role})
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '16px' }}>
          <button
            type="button"
            className={`btn ${mode === 'password' ? 'btn-primary' : 'btn-outline'}`}
            style={{ fontSize: '12px', padding: '8px 12px' }}
            onClick={() => setMode('password')}
          >
            <Lock size={14} /> Password
          </button>
          <button
            type="button"
            className={`btn ${mode === 'pin' ? 'btn-primary' : 'btn-outline'}`}
            style={{ fontSize: '12px', padding: '8px 12px' }}
            onClick={() => setMode('pin')}
          >
            <KeyRound size={14} /> PIN
          </button>
        </div>

        {status && (
          <div
            className={`badge ${status.type === 'success' ? 'badge-success' : 'badge-error'}`}
            style={{
              width: '100%',
              justifyContent: 'flex-start',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 12px',
              marginBottom: '14px',
              fontSize: '12px',
            }}
          >
            {status.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
            <span>{status.msg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: '12px' }}>
            <label className="form-label">Username</label>
            <input
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          {mode === 'password' ? (
            <div className="form-group" style={{ marginBottom: '18px' }}>
              <label className="form-label">Password</label>
              <input
                type="password"
                className="form-input"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          ) : (
            <div className="form-group" style={{ marginBottom: '18px' }}>
              <label className="form-label">Security PIN</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                className="form-input"
                style={{ textAlign: 'center', letterSpacing: '0.5em', fontSize: '18px', fontWeight: 700, color: 'var(--accent-gold)' }}
                placeholder="••••"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                required
              />
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={submitting}>
              <Shield size={15} /> {submitting ? 'Authenticating...' : 'Authenticate'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                logout();
                setStatus({ type: 'success', msg: 'Reset to default Administrator session.' });
              }}
            >
              Reset
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
