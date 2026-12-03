import React from 'react';
import { X, Volume2, VolumeX, Eye, EyeOff, Contrast, Globe, Radio } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLocalization } from '../context/LocalizationContext';
import { useHammerPet } from '../context/HammerPetContext';
import { useAuth } from '../context/AuthContext';
import { playHammerSound } from '../utils/hammerSound';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose }) => {
  const { theme, setTheme } = useTheme();
  const { language, setLanguage, t } = useLocalization();
  const { petVisible, setPetVisible, soundEnabled, setSoundEnabled, volume, setVolume } = useHammerPet();
  const { settings, updateSettings } = useAuth();

  if (!open) return null;

  const scannerBeep = settings?.scanner_beep ?? true;

  const handleTestSound = () => {
    playHammerSound('awaken', true, volume);
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t.settings.title}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '520px',
          padding: '24px',
        }}
      >
        <div className="flex-between" style={{ marginBottom: '20px', paddingBottom: '14px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
              {t.settings.title}
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              THOR ARISE Workspace Controls
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close settings">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Interactive 3D Hammer Pet Controls */}
          <div style={{ padding: '14px', background: 'var(--bg-obsidian)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--accent-gold)', marginBottom: '12px' }}>
              {t.settings.hammerPet}
            </div>

            <div className="flex-between" style={{ marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-primary)' }}>
                {petVisible ? <Eye size={15} color="var(--accent-gold)" /> : <EyeOff size={15} color="var(--text-muted)" />}
                <span>{t.settings.showPet}</span>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${petVisible ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setPetVisible(!petVisible)}
              >
                {petVisible ? 'Visible' : 'Hidden'}
              </button>
            </div>

            <div className="flex-between" style={{ marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-primary)' }}>
                {soundEnabled ? <Volume2 size={15} color="var(--accent-gold)" /> : <VolumeX size={15} color="var(--text-muted)" />}
                <span>{t.settings.petSounds}</span>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${soundEnabled ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) playHammerSound('wake', true, volume);
                }}
              >
                {soundEnabled ? 'Enabled' : 'Muted'}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)', minWidth: '88px' }}>
                {t.settings.petVolume} ({Math.round(volume * 100)}%)
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => setVolume(Number(e.target.value) / 100)}
                style={{ flex: 1, accentColor: 'var(--accent-gold)' }}
              />
              <button type="button" className="btn btn-outline btn-sm" onClick={handleTestSound}>
                {t.settings.testSound}
              </button>
            </div>
          </div>

          {/* Theme Contrast */}
          <div className="flex-between">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-primary)' }}>
              <Contrast size={15} color="var(--accent-silver)" />
              <span>{t.settings.theme}</span>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className={`btn btn-sm ${theme === 'dark' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setTheme('dark')}
              >
                {t.settings.darkObsidian}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${theme === 'high_contrast' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setTheme('high_contrast')}
              >
                {t.settings.highContrast}
              </button>
            </div>
          </div>

          {/* Language */}
          <div className="flex-between">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-primary)' }}>
              <Globe size={15} color="var(--accent-silver)" />
              <span>{t.settings.language}</span>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className={`btn btn-sm ${language === 'en' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setLanguage('en')}
              >
                English
              </button>
              <button
                type="button"
                className={`btn btn-sm ${language === 'te' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setLanguage('te')}
              >
                తెలుగు
              </button>
            </div>
          </div>

          {/* Scanner Audio Cue */}
          <div className="flex-between">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-primary)' }}>
              <Radio size={15} color="var(--accent-silver)" />
              <span>{t.settings.scannerBeep}</span>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${scannerBeep ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => void updateSettings({ scanner_beep: !scannerBeep })}
            >
              {scannerBeep ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
