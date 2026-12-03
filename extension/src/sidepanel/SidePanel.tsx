import React, { useState, useEffect, useRef, Suspense } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { QRCodeReader, BinaryBitmap, HybridBinarizer, RGBLuminanceSource, DecodeHintType } from '@zxing/library';
import {
  QrCode,
  Barcode,
  History as HistoryIcon,
  Settings,
  Trash2,
  AlertTriangle,
  Sparkles,
  Keyboard,
  X,
} from 'lucide-react';
import {
  formatBinLocation,
  formatBB,
  formatEmptyBin,
  validateBin,
  validateBB,
  validateEmptyBin,
} from '../utils/formatter';
import { Header } from '../components/Header';
import { ThunderHammer } from '../components/ThunderHammer';
import { ResultCard } from '../components/ResultCard';
import { Toast, useToast } from '../components/Toast';
import { playHammerSound } from '../utils/hammerSound';
import {
  addHistoryItem,
  clearHistory,
  DEFAULT_SETTINGS,
  getHistory,
  getSettings,
  saveSettings,
  type ExtensionSettings,
  type HistoryItem,
} from '../utils/storage';
import type { ExtHammerReaction } from '../components/HammerPet3D';

const HammerPet3D = React.lazy(() =>
  import('../components/HammerPet3D').then((m) => ({ default: m.HammerPet3D }))
);

type TabId = 'qr' | 'barcode' | 'history' | 'settings';
type BarcodeSymbology = 'CODE128' | 'CODE39' | 'EAN13' | 'UPC' | 'ITF14';

function validateBarcode(value: string, format: BarcodeSymbology): string | null {
  if (!value.trim()) return 'Enter a barcode value';
  switch (format) {
    case 'CODE128':
      return /^[\x20-\x7E]+$/.test(value) ? null : 'CODE128 supports ASCII characters only';
    case 'CODE39':
      return /^[0-9A-Z\-. $/+%]+$/.test(value.toUpperCase())
        ? null
        : 'CODE39 supports 0-9, A-Z, - . space $ / + %';
    case 'EAN13':
      return /^\d{12,13}$/.test(value) ? null : 'EAN-13 requires 12 or 13 digits';
    case 'UPC':
      return /^\d{11,12}$/.test(value) ? null : 'UPC-A requires 11 or 12 digits';
    case 'ITF14':
      return /^\d{14}$/.test(value) ? null : 'ITF-14 requires 14 digits';
  }
}

function analyzeScannerValue(
  raw: string,
  strictSubmit = false
): { normalized: string; category: string | null; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      normalized: '',
      category: null,
      error: strictSubmit ? 'Invalid input: enter a barcode, URL, or bin code' : null,
    };
  }
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(trimmed) || trimmed.length > 2048) {
    return {
      normalized: trimmed,
      category: null,
      error: 'Unsupported control characters or payload exceeds 2048 chars',
    };
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return { normalized: trimmed, category: 'URL', error: null };
  }
  if (/^\d+$/.test(trimmed)) {
    if (trimmed.length < 4 && strictSubmit) {
      return { normalized: trimmed, category: null, error: 'Barcode must be at least 4 digits' };
    }
    return { normalized: trimmed, category: 'BARCODE', error: null };
  }
  if (/^bb/i.test(trimmed) && !/\s/.test(trimmed) && /^[a-z0-9-]+$/i.test(trimmed)) {
    const formatted = formatBB(trimmed);
    const check = validateBB(formatted);
    if (check.valid) return { normalized: formatted, category: 'BB BIN', error: null };
    return {
      normalized: strictSubmit ? formatted : trimmed,
      category: null,
      error: strictSubmit ? check.error || 'Invalid BB code' : null,
    };
  }
  if (/^[a-z]{3}-?\d+$/i.test(trimmed)) {
    const formatted = formatEmptyBin(trimmed);
    const check = validateEmptyBin(formatted);
    if (check.valid) return { normalized: formatted, category: 'EMPTY BIN', error: null };
  }
  if (/^[a-z]+-?\d+-?[a-z]+-?\d+$/i.test(trimmed)) {
    const formatted = formatBinLocation(trimmed);
    const check = validateBin(formatted);
    if (check.valid) return { normalized: formatted, category: 'BIN LOCATION', error: null };
  }
  if (/^[a-z0-9]+-[a-z0-9-]*$/i.test(trimmed) && /-$/i.test(trimmed) && strictSubmit) {
    return {
      normalized: trimmed,
      category: null,
      error: 'Incomplete bin or SKU format (e.g. A-01-D-5 or ABC-123)',
    };
  }
  return { normalized: trimmed, category: 'CODE', error: null };
}

export const SidePanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('qr');
  const [qrInput, setQrInput] = useState<string>('');
  const [ecLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [qrVerified, setQrVerified] = useState<boolean | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [decodedMeta, setDecodedMeta] = useState<string | null>(null);

  const [barcodeInput, setBarcodeInput] = useState<string>('THOR-SKU-8901');
  const [symbology, setSymbology] = useState<BarcodeSymbology>('CODE128');

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [reaction, setReaction] = useState<{ type: ExtHammerReaction; id: number } | null>(null);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const toast = useToast();

  const triggerReaction = (type: Exclude<ExtHammerReaction, 'idle'>) => {
    setReaction({ type, id: Date.now() + Math.random() });
  };

  useEffect(() => {
    getSettings().then(setSettings);
    getHistory().then(setHistory);

    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get('thor_pending_input', (res) => {
        if (typeof res?.thor_pending_input === 'string' && res.thor_pending_input.trim()) {
          setQrInput(res.thor_pending_input.trim());
          chrome.storage.local.remove('thor_pending_input');
        }
      });
    }
  }, []);

  const persistSettings = (next: ExtensionSettings) => {
    setSettings(next);
    void saveSettings(next);
  };

  // Render & decode-verify live QR Canvas (with immediate THOR CREATIONS WMS standby preview)
  useEffect(() => {
    if (activeTab !== 'qr' || !qrCanvasRef.current) {
      setQrVerified(null);
      return;
    }

    const canvas = qrCanvasRef.current;
    const analysis = analyzeScannerValue(qrInput);
    const payload = !scannerError ? (analysis.normalized || qrInput.trim()) : '';

    if (!payload) {
      canvas.width = 196;
      canvas.height = 148;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(24, 16, 148, 116);
        ctx.setLineDash([]);
        ctx.fillStyle = '#64748b';
        ctx.font = '700 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('THOR CREATIONS WMS', canvas.width / 2, 68);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 10px monospace';
        ctx.fillText('READY FOR SCAN', canvas.width / 2, 86);
      }
      setQrVerified(null);
      return;
    }

    QRCode.toCanvas(
      canvas,
      payload,
      {
        width: 196,
        margin: 2,
        errorCorrectionLevel: ecLevel,
        color: { dark: '#090a0f', light: '#ffffff' },
      },
      (err) => {
        if (err) {
          setQrVerified(false);
          return;
        }
        try {
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const lum = new Uint8ClampedArray(canvas.width * canvas.height);
          for (let i = 0; i < lum.length; i++) {
            lum[i] = ((imgData.data[i * 4] + imgData.data[i * 4 + 1] * 2 + imgData.data[i * 4 + 2]) >> 2) & 0xff;
          }
          const src = new RGBLuminanceSource(lum, canvas.width, canvas.height);
          const bmp = new BinaryBitmap(new HybridBinarizer(src));
          const hints = new Map();
          hints.set(DecodeHintType.TRY_HARDER, true);
          const decoded = new QRCodeReader().decode(bmp, hints).getText();
          setQrVerified(decoded === payload);
        } catch {
          setQrVerified(false);
        }
      }
    );
  }, [activeTab, qrInput, ecLevel, scannerError]);

  // Render live Barcode Canvas
  const barcodeError = validateBarcode(barcodeInput.trim(), symbology);
  useEffect(() => {
    if (activeTab !== 'barcode' || barcodeError || !barcodeCanvasRef.current) return;
    try {
      JsBarcode(barcodeCanvasRef.current, barcodeInput.trim(), {
        format: symbology,
        lineColor: '#090a0f',
        background: '#ffffff',
        width: 2,
        height: 58,
        displayValue: false,
        margin: 6,
      });
    } catch {}
  }, [activeTab, barcodeInput, symbology, barcodeError]);

  const commitScannerCode = async (rawValue: string, source: 'camera' | 'keyboard' | 'manual') => {
    const res = analyzeScannerValue(rawValue, true);
    if (res.error) {
      setScannerError(res.error);
      setDecodedMeta(null);
      triggerReaction('error');
      toast.showToast(res.error, 'error');
      return;
    }

    setScannerError(null);
    setQrInput(res.normalized);
    setDecodedMeta(`${res.category || 'CODE'} • ${source.toUpperCase()}`);
    await addHistoryItem({ type: res.category === 'BARCODE' ? 'barcode' : 'qr', value: res.normalized });
    setHistory(await getHistory());
    triggerReaction('success');
    toast.showToast(`Decoded: ${res.normalized.slice(0, 32)}`, 'success');
  };

  // Global physical HID barcode scanner keyboard wedge capture on QR/Scanner tab
  useEffect(() => {
    if (activeTab !== 'qr') return;
    let buffer = '';
    let lastKeyTime = 0;

    const onWindowKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isEditable || e.ctrlKey || e.metaKey || e.altKey) return;

      const now = performance.now();
      if (now - lastKeyTime > 80) {
        buffer = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter' && buffer.length >= 4) {
        e.preventDefault();
        const captured = buffer;
        buffer = '';
        void commitScannerCode(captured, 'keyboard');
      } else if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleScannerInputChange = (val: string) => {
    setQrInput(val);
    const analysis = analyzeScannerValue(val, false);
    setScannerError(analysis.error);
    setDecodedMeta(analysis.category ? `${analysis.category}${qrVerified ? ' • VERIFIED' : ''}` : null);
  };

  const handleScannerInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void commitScannerCode(qrInput, 'manual');
    }
  };

  const handleSaveBarcodeHistory = async () => {
    const val = barcodeInput.trim();
    if (barcodeError) {
      triggerReaction('error');
      toast.showToast(barcodeError, 'error');
      return;
    }
    await addHistoryItem({ type: 'barcode', value: val });
    setHistory(await getHistory());
    triggerReaction('success');
    toast.showToast(`${symbology} label saved`, 'success');
  };

  return (
    <>
      <Header
        petVisible={settings.petVisible}
        onTogglePet={() => persistSettings({ ...settings, petVisible: !settings.petVisible })}
        soundEnabled={settings.soundEnabled}
        onToggleSound={() => {
          const nextSound = !settings.soundEnabled;
          persistSettings({ ...settings, soundEnabled: nextSound });
          if (nextSound) playHammerSound('wake', true, settings.petVolume);
        }}
      />

      {settings.petVisible && (
        <Suspense
          fallback={
            <div className="ext-pet-stage" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '160px' }}>
              <ThunderHammer size={64} animate />
            </div>
          }
        >
          <HammerPet3D
            soundEnabled={settings.soundEnabled}
            volume={settings.petVolume}
            reducedMotion={settings.reducedMotion}
            reaction={reaction}
          />
        </Suspense>
      )}

      <nav className="ext-tabs" aria-label="Extension sections">
        {[
          { id: 'qr' as TabId, label: 'QR & Scan', icon: <QrCode size={14} /> },
          { id: 'barcode' as TabId, label: 'Barcode', icon: <Barcode size={14} /> },
          { id: 'history' as TabId, label: 'History', icon: <HistoryIcon size={14} /> },
          { id: 'settings' as TabId, label: 'Settings', icon: <Settings size={14} /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`ext-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      <main className="ext-body">
        {activeTab === 'qr' && (
          <>
            <div className="thunder-scanner-card">
              {/* Scanner Header */}
              <div className="scanner-header-row">
                <div>
                  <div className="scanner-brand-title">THOR ARISE</div>
                  <div className="scanner-brand-sub">THUNDER SCANNER</div>
                </div>
                <div className={`scanner-status-pill ${scannerError ? 'is-error' : ''}`}>
                  <span className="scanner-status-dot" />
                  <span>{scannerError ? 'INVALID' : 'READY'}</span>
                </div>
              </div>

              {/* Barcode / Location String Input */}
              <div className="scanner-input-group">
                <label htmlFor="thunder-scanner-input" className="scanner-input-heading">
                  SCAN BARCODE OR TYPE LOCATION STRING
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    id="thunder-scanner-input"
                    type="text"
                    className="ext-input mono"
                    value={qrInput}
                    onChange={(e) => handleScannerInputChange(e.target.value)}
                    onKeyDown={handleScannerInputKeyDown}
                    placeholder="Enter Barcode or Bin Code"
                    style={{ paddingRight: qrInput ? '30px' : undefined }}
                  />
                  {qrInput && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => {
                        setQrInput('');
                        setScannerError(null);
                        setDecodedMeta(null);
                      }}
                      aria-label="Clear scanner input"
                      style={{ position: 'absolute', right: '4px', width: '24px', height: '24px' }}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div
                  className={`scanner-wait-bar ${
                    scannerError ? 'is-error' : decodedMeta ? 'is-valid' : ''
                  }`}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Keyboard size={12} />
                    <span>
                      {scannerError
                        ? scannerError
                        : decodedMeta
                        ? `DECODED • ${decodedMeta}`
                        : 'WAITING FOR KEYBOARD / SCANNER INPUT'}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {(() => {
              const analysis = analyzeScannerValue(qrInput);
              const activeVal = !scannerError ? (analysis.normalized || qrInput.trim()) : '';
              const isDefault = !activeVal;
              return (
                <ResultCard
                  value={isDefault ? 'Ready to scan or enter a value' : activeVal}
                  type={isDefault ? 'THOR CREATIONS WMS' : (analysis.category || `QR (${ecLevel})`)}
                  isDefaultPreview={isDefault}
                >
                  <canvas ref={qrCanvasRef} />
                </ResultCard>
              );
            })()}
          </>
        )}

        {activeTab === 'barcode' && (
          <>
            <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label className="section-label" style={{ margin: 0 }}>Symbology & Value</label>
              <select
                className="ext-select"
                value={symbology}
                onChange={(e) => setSymbology(e.target.value as BarcodeSymbology)}
              >
                <option value="CODE128">CODE 128</option>
                <option value="CODE39">CODE 39</option>
                <option value="EAN13">EAN-13 (12–13 digits)</option>
                <option value="UPC">UPC-A (11–12 digits)</option>
                <option value="ITF14">ITF-14 (14 digits)</option>
              </select>

              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="ext-input mono"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Enter code..."
                />
                <button type="button" className="btn btn-primary" onClick={handleSaveBarcodeHistory}>
                  Save
                </button>
              </div>

              {barcodeError && (
                <div className="badge badge-error" style={{ borderRadius: 'var(--radius-sm)' }}>
                  <AlertTriangle size={12} /> {barcodeError}
                </div>
              )}
            </div>

            {!barcodeError && barcodeInput.trim() && (
              <ResultCard value={barcodeInput.trim()} type={symbology}>
                <canvas ref={barcodeCanvasRef} style={{ maxWidth: '100%' }} />
              </ResultCard>
            )}
          </>
        )}

        {activeTab === 'history' && (
          <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="section-label" style={{ margin: 0 }}>Recent Items ({history.length})</span>
              {history.length > 0 && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={async () => {
                    await clearHistory();
                    setHistory([]);
                    toast.showToast('History cleared', 'info');
                  }}
                >
                  <Trash2 size={13} /> Clear
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px 10px', color: 'var(--text-muted)', fontSize: '12px' }}>
                No saved QR or barcode history yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="history-item"
                    onClick={() => {
                      if (item.type === 'barcode') {
                        setBarcodeInput(item.value);
                        setActiveTab('barcode');
                      } else {
                        setQrInput(item.value);
                        setActiveTab('qr');
                      }
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontFamily: 'monospace', fontSize: '12.5px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.value}
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <span className="badge badge-gold">{item.type.toUpperCase()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div className="section-label" style={{ marginBottom: '4px' }}>Extension Preferences</div>

            <div className="setting-row">
              <span>Show 3D Hammer Pet</span>
              <button
                type="button"
                className={`btn ${settings.petVisible ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => persistSettings({ ...settings, petVisible: !settings.petVisible })}
              >
                {settings.petVisible ? 'Visible' : 'Hidden'}
              </button>
            </div>

            <div className="setting-row">
              <span>Hammer Sound Effects</span>
              <button
                type="button"
                className={`btn ${settings.soundEnabled ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => {
                  const nextSound = !settings.soundEnabled;
                  persistSettings({ ...settings, soundEnabled: nextSound });
                  if (nextSound) playHammerSound('wake', true, settings.petVolume);
                }}
              >
                {settings.soundEnabled ? 'Enabled' : 'Muted'}
              </button>
            </div>

            <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span>Sound Volume ({Math.round(settings.petVolume * 100)}%)</span>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '4px 8px', fontSize: '11px' }}
                  onClick={() => {
                    playHammerSound('awaken', true, settings.petVolume);
                    triggerReaction('awaken');
                  }}
                >
                  <Sparkles size={11} /> Test
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.petVolume * 100)}
                onChange={(e) => persistSettings({ ...settings, petVolume: Number(e.target.value) / 100 })}
                style={{ accentColor: '#d4b46a' }}
              />
            </div>

            <div className="setting-row">
              <span>Scanner Audio Cue</span>
              <button
                type="button"
                className={`btn ${settings.scannerBeep ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => persistSettings({ ...settings, scannerBeep: !settings.scannerBeep })}
              >
                {settings.scannerBeep ? 'On' : 'Off'}
              </button>
            </div>

            <div className="setting-row">
              <span>Auto-Stop After Scan</span>
              <button
                type="button"
                className={`btn ${settings.autoStopScanner ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => persistSettings({ ...settings, autoStopScanner: !settings.autoStopScanner })}
              >
                {settings.autoStopScanner ? 'On' : 'Off'}
              </button>
            </div>

            <div className="setting-row">
              <span>Motion</span>
              <select
                className="ext-select"
                style={{ width: 'auto' }}
                value={settings.reducedMotion}
                onChange={(e) =>
                  persistSettings({ ...settings, reducedMotion: e.target.value as 'auto' | 'on' | 'off' })
                }
              >
                <option value="auto">System</option>
                <option value="off">Full 3D</option>
                <option value="on">Reduced</option>
              </select>
            </div>
          </div>
        )}
      </main>

      <footer className="ext-credit">
        THOR ARISE • Designed &amp; Developed by Bhanu Sahithi
      </footer>

      <Toast visible={toast.visible} message={toast.message} type={toast.type} onClose={toast.hideToast} />
    </>
  );
};
