import React from 'react';
import { Volume2, VolumeX, Eye, EyeOff } from 'lucide-react';
import { ThunderHammer } from './ThunderHammer';

interface HeaderProps {
  petVisible: boolean;
  onTogglePet: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  petVisible,
  onTogglePet,
  soundEnabled,
  onToggleSound,
}) => {
  return (
    <header className="ext-header">
      <div className="ext-brand-row">
        <ThunderHammer size={28} animate />
        <h1 className="ext-header-title">THOR ARISE</h1>
      </div>
      <div className="ext-header-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleSound}
          title={soundEnabled ? 'Mute hammer sounds' : 'Unmute hammer sounds'}
          aria-label={soundEnabled ? 'Mute hammer sounds' : 'Unmute hammer sounds'}
        >
          {soundEnabled ? <Volume2 size={15} color="#d4b46a" /> : <VolumeX size={15} />}
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onTogglePet}
          title={petVisible ? 'Hide 3D hammer pet' : 'Show 3D hammer pet'}
          aria-label={petVisible ? 'Hide 3D hammer pet' : 'Show 3D hammer pet'}
        >
          {petVisible ? <Eye size={15} color="#d4b46a" /> : <EyeOff size={15} />}
        </button>
      </div>
    </header>
  );
};
