import React, { createContext, useContext, useState } from 'react';

type Language = 'en' | 'te';

interface Translations {
  common: {
    brand: string;
    dashboard: string;
    qrGenerator: string;
    barcodeSheet: string;
    settings: string;
    signOut: string;
    save: string;
    cancel: string;
    search: string;
    export: string;
    online: string;
    offline: string;
    footerCredit: string;
  };
  dashboard: {
    title: string;
    totalQrGenerated: string;
    barcodesGenerated: string;
    verifiedChecks: string;
    avgLatency: string;
    quickActions: string;
    activityTitle: string;
  };
  settings: {
    title: string;
    language: string;
    theme: string;
    darkObsidian: string;
    highContrast: string;
    scannerBeep: string;
    hammerPet: string;
    showPet: string;
    petSounds: string;
    petVolume: string;
    testSound: string;
  };
}

const en: Translations = {
  common: {
    brand: 'THOR ARISE',
    dashboard: 'Dashboard',
    qrGenerator: 'Smart QR Studio',
    barcodeSheet: 'Barcode Generator',
    settings: 'Preferences',
    signOut: 'Lock Session',
    save: 'Save',
    cancel: 'Cancel',
    search: 'Search...',
    export: 'Export',
    online: 'Connected',
    offline: 'Local Mode',
    footerCredit: 'Designed & Developed by Bhanu Sahithi',
  },
  dashboard: {
    title: 'Dashboard',
    totalQrGenerated: 'QR Codes Generated',
    barcodesGenerated: 'Barcode Labels',
    verifiedChecks: 'Verified Passes',
    avgLatency: 'Avg Verification',
    quickActions: 'Quick Launch',
    activityTitle: 'Module Activity',
  },
  settings: {
    title: 'Preferences',
    language: 'Interface Language',
    theme: 'Dark Theme Profile',
    darkObsidian: 'Dark Obsidian',
    highContrast: 'High Contrast Dark',
    scannerBeep: 'Scanner Audio Cue',
    hammerPet: 'Interactive 3D Hammer Pet',
    showPet: 'Display 3D Hammer Pet',
    petSounds: 'Hammer Sound Effects',
    petVolume: 'Effect Volume',
    testSound: 'Test Sound',
  },
};

const te: Translations = {
  common: {
    brand: 'THOR ARISE',
    dashboard: 'డాష్‌బోర్డ్',
    qrGenerator: 'స్మార్ట్ QR స్టూడియో',
    barcodeSheet: 'బార్‌కోడ్ జనరేటర్',
    settings: 'ప్రాధాన్యతలు',
    signOut: 'సెషన్ లాక్',
    save: 'సేవ్',
    cancel: 'రద్దు',
    search: 'వెతకండి...',
    export: 'ఎగుమతి',
    online: 'కనెక్ట్ అయింది',
    offline: 'లోకల్ మోడ్',
    footerCredit: 'Designed & Developed by Bhanu Sahithi',
  },
  dashboard: {
    title: 'డాష్‌బోర్డ్',
    totalQrGenerated: 'రూపొందించిన QR కోడ్‌లు',
    barcodesGenerated: 'బార్‌కోడ్ లేబుల్స్',
    verifiedChecks: 'ధృవీకరించినవి',
    avgLatency: 'సగటు సమయం',
    quickActions: 'త్వరిత చర్యలు',
    activityTitle: 'మాడ్యూల్ కార్యాచరణ',
  },
  settings: {
    title: 'ప్రాధాన్యతలు',
    language: 'భాష',
    theme: 'డార్క్ థీమ్',
    darkObsidian: 'డార్క్ అబ్సిడియన్',
    highContrast: 'హై కాంట్రాస్ట్ డార్క్',
    scannerBeep: 'స్కానర్ శబ్దం',
    hammerPet: '3D హామర్ పెట్',
    showPet: '3D హామర్ చూపించు',
    petSounds: 'హామర్ సౌండ్ ఎఫెక్ట్స్',
    petVolume: 'శబ్ద స్థాయి',
    testSound: 'శబ్దం పరీక్షించు',
  },
};

interface LocalizationContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Translations;
}

const LocalizationContext = createContext<LocalizationContextType | undefined>(undefined);

export const LocalizationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('thor_arise_lang') || localStorage.getItem('thor_lang');
    return saved === 'te' ? 'te' : 'en';
  });

  const setLanguage = (lang: Language) => {
    localStorage.setItem('thor_arise_lang', lang);
    setLanguageState(lang);
  };

  const t = language === 'te' ? te : en;

  return (
    <LocalizationContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LocalizationContext.Provider>
  );
};

export const useLocalization = () => {
  const context = useContext(LocalizationContext);
  if (!context) {
    throw new Error('useLocalization must be used within a LocalizationProvider');
  }
  return context;
};
