import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { playHammerSound } from '../utils/hammerSound';

export type HammerReaction = 'idle' | 'awaken' | 'surge' | 'success' | 'error';

interface HammerPetContextType {
  petVisible: boolean;
  setPetVisible: (visible: boolean) => void;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  volume: number;
  setVolume: (vol: number) => void;
  lastReaction: { type: HammerReaction; id: number } | null;
  triggerPetReaction: (type: Exclude<HammerReaction, 'idle'>) => void;
}

const STORAGE_KEY = 'thor_arise_pet_prefs';
const HammerPetContext = createContext<HammerPetContextType | undefined>(undefined);

export const HammerPetProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [petVisible, setPetVisibleState] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw).petVisible !== false;
    } catch {}
    return true;
  });

  // Sound is muted by default until user enables it
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return Boolean(JSON.parse(raw).soundEnabled);
    } catch {}
    return false;
  });

  const [volume, setVolumeState] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw && typeof JSON.parse(raw).volume === 'number') return JSON.parse(raw).volume;
    } catch {}
    return 0.5;
  });

  const [lastReaction, setLastReaction] = useState<{ type: HammerReaction; id: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ petVisible, soundEnabled, volume }));
    } catch {}
  }, [petVisible, soundEnabled, volume]);

  const setPetVisible = useCallback((v: boolean) => setPetVisibleState(v), []);
  const setSoundEnabled = useCallback((s: boolean) => setSoundEnabledState(s), []);
  const setVolume = useCallback((vol: number) => setVolumeState(Math.min(1, Math.max(0, vol))), []);

  const triggerPetReaction = useCallback(
    (type: Exclude<HammerReaction, 'idle'>) => {
      setLastReaction({ type, id: Date.now() + Math.random() });
      playHammerSound(type, soundEnabled, volume);
    },
    [soundEnabled, volume]
  );

  return (
    <HammerPetContext.Provider
      value={{
        petVisible,
        setPetVisible,
        soundEnabled,
        setSoundEnabled,
        volume,
        setVolume,
        lastReaction,
        triggerPetReaction,
      }}
    >
      {children}
    </HammerPetContext.Provider>
  );
};

export const useHammerPet = () => {
  const ctx = useContext(HammerPetContext);
  if (!ctx) throw new Error('useHammerPet must be used within HammerPetProvider');
  return ctx;
};
