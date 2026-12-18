import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, Suspense } from 'react';
import JsBarcode from 'jsbarcode';
import {
  QrCode,
  Barcode,
  History as HistoryIcon,
  Settings,
  Camera,
  Trash2,
  AlertTriangle,
  Sparkles,
  Keyboard,
  CheckCircle2,
  X,
} from 'lucide-react';
import { analyzeAndFormatScannerInput, renderAndVerifyCanvasQr } from '../utils/qrLocal';
import { Header } from '../components/Header';
import { ThunderHammer } from '../components/ThunderHammer';
import { ThunderScanner } from '../components/ThunderScanner';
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

function getLabelTitleForCategory(category: string | null): string {
  switch (category) {
    case 'BIN LOCATION':
      return 'STORAGE BIN CODE';
    case 'EMPTY BIN':
      return 'EMPTY STORAGE BIN';
    case 'BB BIN':
      return 'BB STORAGE BIN';
    case 'BARCODE':
      return 'PRODUCT SKU BARCODE';
    case 'URL':
      return 'URL QR CODE';
    default:
      return 'QR CODE';
  }
}

function getDetectedBannerText(category: string | null): string {
  switch (category) {
    case 'BIN LOCATION':
      return 'BIN LOCATION DETECTED';
    case 'EMPTY BIN':
      return 'EMPTY BIN DETECTED';
    case 'BB BIN':
      return 'BB BIN DETECTED';
    case 'BARCODE':
      return 'PRODUCT BARCODE DETECTED';
    case 'URL':
      return 'URL DETECTED';
    default:
      return 'CODE DETECTED';
  }
}

const QrLabelCanvas: React.FC<{
  payload: string;
  ecLevel: 'L' | 'M' | 'Q' | 'H';
  onVerify: (valid: boolean | null) => void;
}> = ({ payload, ecLevel, onVerify }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!payload) {
      canvas.width = 180;
      canvas.height = 140;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(18, 14, 144, 112);
        ctx.setLineDash([]);
        ctx.fillStyle = '#475569';
        ctx.font = '700 11px Arial, Helvetica, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('STANDBY', canvas.width / 2, 66);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 9.5px monospace';
        ctx.fillText('NO ACTIVE CODE', canvas.width / 2, 84);
      }
      onVerify(null);
      return;
    }

    try {
      const res = renderAndVerifyCanvasQr(canvas, payload, ecLevel, 212);
      onVerify(res.valid);
    } catch {
      onVerify(false);
    }
  }, [payload, ecLevel, onVerify]);

  return (
    <canvas
      ref={canvasRef}
      style={
        payload
          ? { width: '196px', height: '196px', display: 'block', imageRendering: 'pixelated' }
          : { width: '180px', height: '140px', display: 'block' }
      }
    />
  );
};

export const SidePanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('qr');
  const [qrInput, setQrInput] = useState<string>('');
  const [ecLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [qrVerified, setQrVerified] = useState<boolean | null>(null);
  const [scannerOpen, setScannerOpen] = useState<boolean>(false);
  const [scannerError, setScannerError] = useState<string | null>(null);

  const [barcodeInput, setBarcodeInput] = useState<string>('THOR-SKU-8901');
  const [symbology, setSymbology] = useState<BarcodeSymbology>('CODE128');

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [reaction, setReaction] = useState<{ type: ExtHammerReaction; id: number } | null>(null);

  const scannerInputRef = useRef<HTMLInputElement | null>(null);
  const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const toast = useToast();

  const triggerReaction = (type: Exclude<ExtHammerReaction, 'idle'>) => {
    setReaction({ type, id: Date.now() + Math.random() });
  };

  const handleQrVerified = useCallback((valid: boolean | null) => {
    setQrVerified(valid);
  }, []);

  useEffect(() => {
    getSettings().then(setSettings);
    getHistory().then(setHistory);

    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get('thor_pending_input', (res) => {
        if (typeof res?.thor_pending_input === 'string' && res.thor_pending_input.trim()) {
          const formatted = analyzeAndFormatScannerInput(res.thor_pending_input.trim(), false);
          setQrInput(formatted.shouldRewriteInput ? formatted.canonical : res.thor_pending_input.trim());
          chrome.storage.local.remove('thor_pending_input');
        }
      });
    }
  }, []);

  const persistSettings = (next: ExtensionSettings) => {
    setSettings(next);
    void saveSettings(next);
  };

  // Reset verification cleanly when input empties
  useEffect(() => {
    if (!qrInput.trim()) {
      setQrVerified(null);
    }
  }, [qrInput]);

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
    const res = analyzeAndFormatScannerInput(rawValue, true);
    if (res.error) {
      setScannerError(res.error);
      setQrVerified(false);
      triggerReaction('error');
      toast.showToast(res.error, 'error');
      return;
    }

    setScannerError(null);
    setQrInput(res.canonical);
    await addHistoryItem({ type: res.category === 'BARCODE' ? 'barcode' : 'qr', value: res.canonical });
    setHistory(await getHistory());
    triggerReaction('success');
    toast.showToast(
      source === 'camera'
        ? `Camera decoded: ${res.canonical.slice(0, 28)}`
        : source === 'keyboard'
        ? `Scanner decoded: ${res.canonical.slice(0, 28)}`
        : `Encoded: ${res.canonical.slice(0, 28)}`,
      'success'
    );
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

  const handleScannerInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const cursorPos = e.target.selectionStart ?? raw.length;
    const analysis = analyzeAndFormatScannerInput(raw, false);

    setScannerError(analysis.error);
    if (!raw.trim()) {
      setQrInput('');
      setQrVerified(null);
      return;
    }

    if (analysis.shouldRewriteInput) {
      const alnumBeforeCursor = raw.slice(0, cursorPos).replace(/[^a-zA-Z0-9]/g, '').length;
      const nextVal = analysis.canonical;
      setQrInput(nextVal);
      requestAnimationFrame(() => {
        const inputEl = scannerInputRef.current;
        if (!inputEl) return;
        let alnumCount = 0;
        let targetPos = nextVal.length;
        for (let i = 0; i < nextVal.length; i++) {
          if (/[a-zA-Z0-9]/.test(nextVal[i])) {
            alnumCount++;
          }
          if (alnumCount >= alnumBeforeCursor) {
            targetPos = i + 1;
            break;
          }
        }
        if (cursorPos >= raw.length) targetPos = nextVal.length;
        inputEl.setSelectionRange(targetPos, targetPos);
      });
    } else {
      setQrInput(raw);
    }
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
        {activeTab === 'qr' && (() => {
          const analysis = analyzeAndFormatScannerInput(qrInput, false);
          const hasInput = qrInput.trim().length > 0;
          const activeVal = !scannerError ? analysis.canonical : '';
          const isValidDetected = Boolean(activeVal) && !scannerError && qrVerified !== false;
          const isStandby = !activeVal || Boolean(scannerError);

          return (
            <>
              <div className="thunder-scanner-card">
                {/* Scanner Header */}
                <div className="scanner-header-row">
                  <div>
                    <div className="scanner-brand-title">THOR ARISE</div>
                    <div className="scanner-brand-sub">THUNDER SCANNER</div>
                  </div>
                  <div
                    className={`scanner-status-pill ${
                      scannerError || (hasInput && qrVerified === false)
                        ? 'is-error'
                        : scannerOpen
                        ? 'is-active'
                        : ''
                    }`}
                  >
                    <span className="scanner-status-dot" />
                    <span>
                      {scannerError || (hasInput && qrVerified === false)
                        ? 'INVALID'
                        : scannerOpen
                        ? 'SCANNING'
                        : isValidDetected
                        ? 'DECODED'
                        : 'READY'}
                    </span>
                  </div>
                </div>

                {/* Full-Width OPEN SCANNER Action */}
                <button
                  type="button"
                  className={`scanner-open-btn ${scannerOpen ? 'is-open' : ''}`}
                  onClick={() => setScannerOpen((v) => !v)}
                >
                  <Camera size={16} />
                  <span>{scannerOpen ? 'CLOSE SCANNER' : 'OPEN SCANNER'}</span>
                </button>

                {scannerOpen && (
                  <ThunderScanner
                    autoStart
                    scannerBeep={settings.scannerBeep}
                    autoStop={settings.autoStopScanner}
                    volume={settings.petVolume}
                    onScanSuccess={async (decoded) => {
                      await commitScannerCode(decoded, 'camera');
                      if (settings.autoStopScanner) setScannerOpen(false);
                    }}
                    onScanError={(msg) => {
                      setScannerError(msg);
                      triggerReaction('error');
                      toast.showToast(msg, 'error');
                    }}
                  />
                )}

                {/* Wide Centered Barcode / Location String Input */}
                <div className="scanner-input-group">
                  <label htmlFor="thunder-scanner-input" className="scanner-input-heading">
                    SCAN BARCODE OR TYPE LOCATION STRING
                  </label>
                  <div className="scanner-input-wrap">
                    <input
                      ref={scannerInputRef}
                      id="thunder-scanner-input"
                      type="text"
                      className="scanner-hero-input"
                      value={qrInput}
                      onChange={handleScannerInputChange}
                      onKeyDown={handleScannerInputKeyDown}
                      placeholder="Enter Barcode or Bin Code"
                    />
                    {qrInput && (
                      <button
                        type="button"
                        className="scanner-clear-btn"
                        onClick={() => {
                          setQrInput('');
                          setScannerError(null);
                          setQrVerified(null);
                        }}
                        aria-label="Clear scanner input"
                        title="Clear input"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {/* Verification / Waiting State Indicator */}
                  {scannerError ? (
                    <div className="scanner-wait-bar is-error">
                      <AlertTriangle size={14} />
                      <span>{scannerError}</span>
                    </div>
                  ) : hasInput && qrVerified === false ? (
                    <div className="scanner-wait-bar is-error">
                      <AlertTriangle size={14} />
                      <span>QR ENCODING VERIFICATION FAILED</span>
                    </div>
                  ) : isValidDetected ? (
                    <div className="scanner-wait-bar is-valid">
                      <CheckCircle2 size={14} />
                      <span>{getDetectedBannerText(analysis.category)}</span>
                    </div>
                  ) : (
                    <div className="scanner-wait-bar">
                      <Keyboard size={13} />
                      <span>WAITING FOR KEYBOARD / SCANNER INPUT</span>
                    </div>
                  )}
                </div>
              </div>

              {/* CARD 2: Permanently Visible White QR Preview Card (Standby or Decoded) */}
              <ResultCard
                value={isStandby ? 'Ready to scan or enter a value' : activeVal}
                labelTitle={isStandby ? 'SCANNER STANDBY' : getLabelTitleForCategory(analysis.category)}
                heading="THOR CREATIONS WMS"
                isDefaultPreview={isStandby}
              >
                <QrLabelCanvas
                  payload={isStandby ? '' : activeVal}
                  ecLevel={ecLevel}
                  onVerify={handleQrVerified}
                />
              </ResultCard>
            </>
          );
        })()}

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
              <ResultCard
                value={barcodeInput.trim()}
                labelTitle={symbology}
                heading="THOR CREATIONS WMS"
              >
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
