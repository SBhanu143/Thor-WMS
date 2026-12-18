import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Printer,
  Copy,
  Share2,
  Download,
  Trash2,
  Camera,
  Check,
  AlertCircle,
  Star,
  Zap,
  X,
  RefreshCw,
  CheckCircle,
  FileText,
  HelpCircle,
  Mic,
  Link2,
  Type,
  Contact,
  Mail,
  Phone,
  MessageSquare,
  Wifi,
  Layers,
  ShieldCheck,
  Image as ImageIcon,
  FileCode2,
} from 'lucide-react';
import { formatSmartInput, detectInputType } from '../utils/formatter';
import type { WmsInputType } from '../utils/formatter';
import { BrowserMultiFormatReader, BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  buildStructuredPayload,
  evaluateContrast,
  renderQrToCanvas,
  renderQrToSvg,
  verifyCanvasQr,
} from '../utils/qrEngine';
import type { QrContentMode, QrErrorCorrection } from '../utils/qrEngine';
import { buildA4PdfDocument } from '../utils/labelSheetEngine';
import { useHammerPet } from '../context/HammerPetContext';
import { recordQrTelemetry } from '../utils/telemetry';

interface HistoryItem {
  id: string;
  type: WmsInputType | QrContentMode;
  rawInput: string;
  formattedInput: string;
  timestamp: string;
}

const CONTENT_TABS: { id: QrContentMode | 'batch'; label: string; icon: React.ReactNode }[] = [
  { id: 'smart', label: 'Smart Code', icon: <Zap size={14} /> },
  { id: 'url', label: 'URL', icon: <Link2 size={14} /> },
  { id: 'text', label: 'Text', icon: <Type size={14} /> },
  { id: 'vcard', label: 'Contact', icon: <Contact size={14} /> },
  { id: 'email', label: 'Email', icon: <Mail size={14} /> },
  { id: 'tel', label: 'Phone', icon: <Phone size={14} /> },
  { id: 'sms', label: 'SMS', icon: <MessageSquare size={14} /> },
  { id: 'wifi', label: 'Wi-Fi', icon: <Wifi size={14} /> },
  { id: 'batch', label: 'Batch QR', icon: <Layers size={14} /> },
];

export const QRGenerator: React.FC = () => {
  // Active content mode
  const [contentMode, setContentMode] = useState<QrContentMode | 'batch'>('smart');

  // Smart WMS input state
  const [smartInput, setSmartInput] = useState('');
  const [detectedType, setDetectedType] = useState<WmsInputType>('empty');
  const [validationError, setValidationError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Structured payload states
  const [urlInput, setUrlInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [vcard, setVcard] = useState({ fullName: '', organization: '', title: '', phone: '', email: '' });
  const [emailData, setEmailData] = useState({ to: '', subject: '', body: '' });
  const [telInput, setTelInput] = useState('');
  const [smsData, setSmsData] = useState({ phone: '', message: '' });
  const [wifiData, setWifiData] = useState<{ ssid: string; password: string; encryption: 'WPA' | 'WEP' | 'nopass'; hidden: boolean }>({
    ssid: '',
    password: '',
    encryption: 'WPA',
    hidden: false,
  });

  // QR Render & Accuracy customization options
  const [qrSize, setQrSize] = useState<number>(256);
  const [ecLevel, setEcLevel] = useState<QrErrorCorrection>('M');
  const [qrMargin, setQrMargin] = useState<number>(4);
  const [darkColor, setDarkColor] = useState<string>('#000000');
  const [lightColor, setLightColor] = useState<string>('#ffffff');
  const [logoOverlay, setLogoOverlay] = useState<'none' | 'thor' | 'custom'>('none');
  const [customLogoDataUrl, setCustomLogoDataUrl] = useState<string>('');
  const [showCustomize, setShowCustomize] = useState<boolean>(false);

  // Local canvas preview & live verification metrics
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [verifyMetrics, setVerifyMetrics] = useState<{ valid: boolean; ms: number; jsQr: boolean; zxing: boolean } | null>(null);
  const { triggerPetReaction } = useHammerPet();

  // Batch QR state
  const [batchText, setBatchText] = useState('');
  const [batchResults, setBatchResults] = useState<{ value: string; dataUrl: string; valid: boolean; title: string }[]>([]);
  const [batchProgress, setBatchProgress] = useState<{ running: boolean; done: number; total: number; totalMs: number }>({
    running: false,
    done: 0,
    total: 0,
    totalMs: 0,
  });

  // Camera Scanner states
  const [showScanner, setShowScanner] = useState(false);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [scannerError, setScannerError] = useState<string>('');
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const codeReaderRef = useRef<BrowserMultiFormatReader | null>(null);

  // History & Favorites
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [favorites, setFavorites] = useState<string[]>(['A-02-D-5', 'B-05-A-8', 'C-01-C-2', 'ABC-123']);

  const [btnStates, setBtnStates] = useState({
    copy: 'idle',
    copyImg: 'idle',
    print: 'idle',
    share: 'idle',
    download: 'idle',
    downloadSvg: 'idle',
    generate: 'idle',
  });

  const [isListeningVoice, setIsListeningVoice] = useState(false);

  useEffect(() => {
    const savedHistory = localStorage.getItem('thor_wms_qr_history');
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error(e);
      }
    }
    const savedFavs = localStorage.getItem('thor_wms_qr_favs');
    if (savedFavs) {
      try {
        setFavorites(JSON.parse(savedFavs));
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  const saveHistoryToLocal = (newHistory: HistoryItem[]) => {
    setHistory(newHistory);
    localStorage.setItem('thor_wms_qr_history', JSON.stringify(newHistory));
  };

  const saveFavoritesToLocal = (newFavs: string[]) => {
    setFavorites(newFavs);
    localStorage.setItem('thor_wms_qr_favs', JSON.stringify(newFavs));
  };

  // Compute active payload + validation error for current tab
  const payloadResolution = useMemo(() => {
    if (contentMode === 'batch') return { payload: '', error: undefined };
    if (contentMode === 'smart') {
      return { payload: smartInput, error: undefined };
    }
    return buildStructuredPayload(contentMode, {
      url: urlInput,
      text: textInput,
      vcard,
      email: emailData,
      tel: telInput,
      sms: smsData,
      wifi: wifiData,
    });
  }, [contentMode, smartInput, urlInput, textInput, vcard, emailData, telInput, smsData, wifiData]);

  const activePayload = payloadResolution.payload;
  const contrastReport = useMemo(() => evaluateContrast(darkColor, lightColor), [darkColor, lightColor]);

  // Render live local Canvas QR + verify readability automatically
  useEffect(() => {
    let cancelled = false;
    const canvas = previewCanvasRef.current;
    if (!canvas || !activePayload) {
      setVerifyMetrics(null);
      return;
    }

    (async () => {
      try {
        const { generationMs } = await renderQrToCanvas(canvas, activePayload, {
          size: Math.min(qrSize, 320),
          errorCorrectionLevel: ecLevel,
          margin: qrMargin,
          darkColor,
          lightColor,
          logoOverlay,
          customLogoDataUrl,
        });
        if (cancelled) return;
        const verified = verifyCanvasQr(canvas, activePayload, generationMs);
        if (!cancelled) {
          setVerifyMetrics({
            valid: verified.valid,
            ms: Number(verified.generationMs.toFixed(2)),
            jsQr: verified.jsQrMatch,
            zxing: verified.zxingMatch,
          });
        }
      } catch (err) {
        console.error('QR generation failed:', err);
        if (!cancelled) setVerifyMetrics(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activePayload, qrSize, ecLevel, qrMargin, darkColor, lightColor, logoOverlay, customLogoDataUrl]);

  const startVoiceInput = () => {
    const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Speech) {
      alert('Speech Recognition not supported in this browser.');
      return;
    }
    const rec = new Speech();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => setIsListeningVoice(true);
    rec.onend = () => setIsListeningVoice(false);
    rec.onerror = () => setIsListeningVoice(false);
    rec.onresult = (event: any) => {
      handleInputChange(event.results[0][0].transcript);
    };
    rec.start();
  };

  const handleInputChange = (val: string) => {
    setValidationError('');
    const { type, formatted } = formatSmartInput(val);
    setSmartInput(formatted);
    setDetectedType(type);
  };

  const validateInput = (): boolean => {
    if (contentMode !== 'smart') {
      if (payloadResolution.error) {
        setValidationError(payloadResolution.error);
        return false;
      }
      return Boolean(activePayload);
    }

    if (!smartInput) {
      setValidationError('Input cannot be empty.');
      return false;
    }
    if (detectedType === 'product' && (smartInput.length < 5 || smartInput.length > 16)) {
      setValidationError('Warning: Barcode length is non-standard (expect 5-16 digits).');
      return true;
    }
    if (detectedType === 'bin' && !/^[A-Z]+-\d+-[A-Z]+-\d+$/.test(smartInput)) {
      setValidationError('Format warning: Location code does not match standard pattern A-02-D-5.');
      return true;
    }
    if (detectedType === 'empty_bin' && !/^[A-Z]{3}-\d+$/.test(smartInput)) {
      setValidationError('Format warning: Empty bin code does not match standard pattern ABC-123.');
      return true;
    }
    return true;
  };

  const logToHistory = (type: WmsInputType | QrContentMode, data: string) => {
    if (!data || type === 'empty') return;
    const exists = history.slice(0, 3).some(item => item.formattedInput === data && item.type === type);
    if (exists) return;

    const newItem: HistoryItem = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      rawInput: data,
      formattedInput: data,
      timestamp: new Date().toLocaleTimeString(),
    };
    saveHistoryToLocal([newItem, ...history].slice(0, 50));
  };

  const triggerBtnState = (actionKey: string, successDuration = 1500) => {
    setBtnStates(prev => ({ ...prev, [actionKey]: 'success' }));
    setTimeout(() => {
      setBtnStates(prev => ({ ...prev, [actionKey]: 'idle' }));
    }, successDuration);
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateInput()) {
      triggerPetReaction('error');
      return;
    }
    setValidationError('');
    setBtnStates(prev => ({ ...prev, generate: 'loading' }));
    setTimeout(() => {
      const logType: WmsInputType | QrContentMode =
        contentMode === 'smart' ? detectedType : contentMode === 'batch' ? 'text' : contentMode;
      logToHistory(logType, activePayload);
      recordQrTelemetry(
        activePayload.slice(0, 40),
        Boolean(verifyMetrics?.valid ?? true),
        verifyMetrics?.ms ?? 1.0
      );
      triggerPetReaction(verifyMetrics && !verifyMetrics.valid ? 'error' : 'success');
      triggerBtnState('generate');
    }, 150);
  };

  const handleCopy = async () => {
    if (!activePayload) return;
    try {
      await navigator.clipboard.writeText(activePayload);
      triggerBtnState('copy');
    } catch (e) {
      console.error(e);
    }
  };

  const handleCopyImage = async () => {
    if (!activePayload) return;
    try {
      const hiResCanvas = document.createElement('canvas');
      await renderQrToCanvas(hiResCanvas, activePayload, {
        size: qrSize,
        errorCorrectionLevel: ecLevel,
        margin: qrMargin,
        darkColor,
        lightColor,
        logoOverlay,
        customLogoDataUrl,
      });
      hiResCanvas.toBlob(async (blob) => {
        if (blob && navigator.clipboard && 'ClipboardItem' in window) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          triggerBtnState('copyImg');
        }
      }, 'image/png');
    } catch (e) {
      console.error('Copy image failed:', e);
    }
  };

  const handlePrint = () => {
    triggerBtnState('print');
    setTimeout(() => window.print(), 150);
  };

  const handleShare = async () => {
    if (!activePayload) return;
    const title = contentMode === 'smart' && detectedType === 'product' ? 'THOR ARISE Product Label' : 'THOR ARISE QR Label';
    if (navigator.share) {
      try {
        await navigator.share({ title, text: activePayload });
        triggerBtnState('share');
      } catch (e) {
        console.error(e);
      }
    } else {
      await navigator.clipboard.writeText(activePayload);
      triggerBtnState('share');
    }
  };

  const handleDownloadPng = async () => {
    if (!activePayload) return;
    setBtnStates(prev => ({ ...prev, download: 'loading' }));
    try {
      const exportCanvas = document.createElement('canvas');
      await renderQrToCanvas(exportCanvas, activePayload, {
        size: qrSize,
        errorCorrectionLevel: ecLevel,
        margin: qrMargin,
        darkColor,
        lightColor,
        logoOverlay,
        customLogoDataUrl,
      });
      const url = exportCanvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      const safeName = activePayload.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'label';
      link.setAttribute('download', `thor-arise-qr-${safeName}-${qrSize}px.png`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      recordQrTelemetry(`${activePayload.slice(0, 32)} (PNG)`, Boolean(verifyMetrics?.valid ?? true), verifyMetrics?.ms ?? 1.0);
      triggerPetReaction('success');
      triggerBtnState('download');
    } catch (err) {
      console.error(err);
      setBtnStates(prev => ({ ...prev, download: 'idle' }));
    }
  };

  const handleDownloadSvg = async () => {
    if (!activePayload) return;
    setBtnStates(prev => ({ ...prev, downloadSvg: 'loading' }));
    try {
      const svg = await renderQrToSvg(activePayload, {
        size: qrSize,
        errorCorrectionLevel: ecLevel,
        margin: qrMargin,
        darkColor,
        lightColor,
      });
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const safeName = activePayload.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'label';
      link.setAttribute('download', `thor-arise-qr-${safeName}.svg`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      recordQrTelemetry(`${activePayload.slice(0, 32)} (SVG)`, Boolean(verifyMetrics?.valid ?? true), verifyMetrics?.ms ?? 1.0);
      triggerPetReaction('success');
      triggerBtnState('downloadSvg');
    } catch (err) {
      console.error(err);
      setBtnStates(prev => ({ ...prev, downloadSvg: 'idle' }));
    }
  };

  const handleCustomLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomLogoDataUrl(reader.result);
        setLogoOverlay('custom');
        if (ecLevel === 'L' || ecLevel === 'M') setEcLevel('H');
      }
    };
    reader.readAsDataURL(file);
  };

  // Non-blocking chunked Batch QR Generator (supports newlines, tabs, commas; isolated canvas per item)
  const handleRunBatch = async () => {
    const items = Array.from(
      new Set(
        batchText
          .split(/[\n\r\t,]+/)
          .map(s => s.trim())
          .filter(Boolean)
      )
    );
    if (items.length === 0) return;

    setBatchProgress({ running: true, done: 0, total: items.length, totalMs: 0 });
    const start = performance.now();
    const results: { value: string; dataUrl: string; valid: boolean; title: string }[] = [];

    for (let i = 0; i < items.length; i++) {
      const val = items[i];
      const itemCanvas = document.createElement('canvas');
      await renderQrToCanvas(itemCanvas, val, {
        size: 220,
        errorCorrectionLevel: ecLevel,
        margin: qrMargin,
        darkColor,
        lightColor,
      });
      const check = verifyCanvasQr(itemCanvas, val, 0);
      const kind = detectInputType(val);
      const title =
        kind === 'product'
          ? 'PRODUCT SKU BARCODE'
          : kind === 'empty_bin'
          ? 'EMPTY STORAGE BIN'
          : kind === 'bin'
          ? 'STORAGE BIN CODE'
          : 'QR CODE';
      results.push({ value: val, dataUrl: itemCanvas.toDataURL('image/png'), valid: check.valid, title });

      if (i % 10 === 0 || i === items.length - 1) {
        setBatchProgress({
          running: i < items.length - 1,
          done: i + 1,
          total: items.length,
          totalMs: performance.now() - start,
        });
        await new Promise(r => setTimeout(r, 0));
      }
    }
    setBatchResults(results);
    const allValid = results.every(r => r.valid);
    triggerPetReaction(allValid ? 'success' : 'error');
  };

  const handleDownloadBatchPdf = () => {
    if (batchResults.length === 0) return;
    const doc = buildA4PdfDocument(
      batchResults.map(r => r.value),
      {
        labelMode: 'qr',
        symbology: 'CODE128',
        showText: true,
        includeBrandHeader: true,
        brandHeading: 'THOR CREATIONS WMS',
      }
    );
    doc.save(`thor-wms-qr-batch-${Date.now()}.pdf`);
    triggerPetReaction('success');
  };

  const handleToggleFavorite = (code: string) => {
    if (favorites.includes(code)) saveFavoritesToLocal(favorites.filter(c => c !== code));
    else saveFavoritesToLocal([...favorites, code]);
  };

  const handleLoadCode = (code: string, forceType?: WmsInputType | QrContentMode) => {
    setContentMode('smart');
    if (forceType && (forceType === 'product' || forceType === 'bin' || forceType === 'empty_bin' || forceType === 'empty')) {
      setSmartInput(code);
      setDetectedType(forceType);
    } else {
      handleInputChange(code);
    }
    logToHistory(forceType || detectInputType(code), code);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleClear = () => {
    setSmartInput('');
    setDetectedType('empty');
    setValidationError('');
    setUrlInput('');
    setTextInput('');
    setTelInput('');
    setSmsData({ phone: '', message: '' });
    setEmailData({ to: '', subject: '', body: '' });
    setVcard({ fullName: '', organization: '', title: '', phone: '', email: '' });
    setWifiData({ ssid: '', password: '', encryption: 'WPA', hidden: false });
    inputRef.current?.focus();
  };

  const handleDeleteHistoryItem = (id: string) => {
    saveHistoryToLocal(history.filter(item => item.id !== id));
  };

  const handleClearAllHistory = () => {
    if (window.confirm('Clear all generated labels history?')) {
      saveHistoryToLocal([]);
    }
  };

  // Camera Scanner Logic (preserved)
  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(1000, audioCtx.currentTime);
      gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
      oscillator.start();
      setTimeout(() => {
        oscillator.stop();
        audioCtx.close();
      }, 150);
    } catch (e) {
      console.error('AudioContext beep failed:', e);
    }
  };

  const startScanning = async () => {
    setScannerError('');
    setTorchSupported(false);
    setTorchOn(false);
    try {
      await navigator.mediaDevices.getUserMedia({ video: true });
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.QR_CODE,
        BarcodeFormat.CODE_128,
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.CODE_39,
      ]);
      const reader = new BrowserMultiFormatReader(hints);
      codeReaderRef.current = reader;
      const devices = await reader.listVideoInputDevices();
      setCameras(devices);
      if (devices.length === 0) {
        setScannerError('No camera devices found.');
        return;
      }
      const rearCam = devices.find(
        d => d.label.toLowerCase().includes('back') || d.label.toLowerCase().includes('rear') || d.label.toLowerCase().includes('environment')
      );
      const initialCamera = rearCam || devices[0];
      setSelectedCameraId(initialCamera.deviceId);
      decodeDevice(initialCamera.deviceId, reader);
    } catch (err: any) {
      console.error('Camera access failed:', err);
      setScannerError('Camera access denied. Please grant camera permissions to utilize the live scanner.');
    }
  };

  const decodeDevice = (deviceId: string, reader: BrowserMultiFormatReader) => {
    if (!videoRef.current) return;
    reader.reset();
    reader.decodeFromVideoDevice(deviceId, videoRef.current, (result) => {
      if (result) {
        const scannedText = result.getText();
        if (navigator.vibrate) navigator.vibrate(200);
        playBeep();
        setContentMode('smart');
        handleInputChange(scannedText);
        logToHistory(detectInputType(scannedText), scannedText);
        stopScanning();
      }
    });
    setTimeout(() => {
      try {
        if (videoRef.current && videoRef.current.srcObject) {
          const stream = videoRef.current.srcObject as MediaStream;
          const track = stream.getVideoTracks()[0];
          const capabilities = track?.getCapabilities() as any;
          if (capabilities?.torch) setTorchSupported(true);
        }
      } catch (e) {
        console.warn('Torch check warning:', e);
      }
    }, 1000);
  };

  const stopScanning = () => {
    codeReaderRef.current?.reset();
    setShowScanner(false);
    setTorchOn(false);
    setTorchSupported(false);
  };

  const switchCamera = (deviceId: string) => {
    setSelectedCameraId(deviceId);
    if (codeReaderRef.current) decodeDevice(deviceId, codeReaderRef.current);
  };

  const toggleTorch = async () => {
    try {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        const track = stream.getVideoTracks()[0];
        if (track) {
          const nextTorch = !torchOn;
          await track.applyConstraints({ advanced: [{ torch: nextTorch }] } as any);
          setTorchOn(nextTorch);
        }
      }
    } catch (e) {
      console.error('Failed to toggle torch:', e);
    }
  };

  useEffect(() => {
    if (showScanner) startScanning();
    else codeReaderRef.current?.reset();
    return () => {
      codeReaderRef.current?.reset();
    };
  }, [showScanner]);

  const renderBtnText = (stateKey: string, label: string) => {
    const val = (btnStates as any)[stateKey];
    if (val === 'loading') {
      return (
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <RefreshCw size={14} className="loader" /> Working
        </span>
      );
    }
    if (val === 'success') {
      return (
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)' }}>
          <Check size={14} /> Done
        </span>
      );
    }
    return label;
  };

  return (
    <div className="sqr-mobile-container" style={{ paddingBottom: '60px', maxWidth: '940px', margin: '0 auto' }}>
      <style>{`
        .sqr-mobile-only { display: none !important; }
        @media (max-width: 767px) {
          .sqr-desktop-only { display: none !important; }
          .sqr-mobile-only { display: flex !important; }
          .sqr-mobile-only-block { display: block !important; }
          .sqr-mobile-container { padding-bottom: 120px !important; }
          .sqr-mobile-toolbar { flex-direction: column !important; align-items: flex-start !important; padding: 16px !important; }
          .sqr-mobile-toolbar-actions { width: 100% !important; display: grid !important; grid-template-columns: repeat(3, 1fr) !important; gap: 8px !important; margin-top: 12px !important; }
          .sqr-mobile-toolbar-actions > button { padding: 8px !important; font-size: 11px !important; white-space: nowrap !important; width: 100% !important; }
          .sqr-mobile-input-wrapper { flex-direction: column !important; align-items: stretch !important; }
          .sqr-mobile-input-box { width: 100% !important; }
          .sqr-mobile-input { width: 100% !important; font-size: 17px !important; padding: 14px 44px 14px 14px !important; box-sizing: border-box !important; }
          .sqr-mobile-mic-btn { position: absolute !important; right: 4px !important; top: 50% !important; transform: translateY(-50%) !important; width: 44px !important; height: 44px !important; margin: 0 !important; }
          .sqr-mobile-status-row { margin-top: 12px !important; }
          .sqr-mobile-status-row span.badge { font-size: 11px !important; padding: 6px 12px !important; height: 38px !important; }
          .sqr-mobile-qr-wrapper { margin-bottom: 20px !important; }
          .sqr-mobile-qr-card { width: 100% !important; max-width: 300px !important; padding: 16px !important; }
          .sqr-mobile-qr-title { font-size: 14px !important; }
          .sqr-mobile-qr-code { font-size: 16px !important; }
          .sqr-mobile-actions-grid { grid-template-columns: 1fr 1fr !important; gap: 8px !important; }
          .sqr-mobile-actions-grid > button { grid-column: span 1 !important; height: 46px !important; padding: 0 !important; }
          .sqr-mobile-actions-grid > .btn-generate { grid-column: span 2 !important; }
        }
      `}</style>

      {/* QUICK FLOATING ACTIONS */}
      <div
        className="glass-card sqr-mobile-toolbar"
        style={{
          position: 'sticky',
          top: '16px',
          zIndex: 500,
          padding: '12px 22px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '24px',
          boxShadow: '0 10px 32px rgba(0, 0, 0, 0.55)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Zap size={18} color="var(--accent-violet)" />
          <div>
            <div style={{ fontWeight: 800, fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              THOR ARISE — Smart QR Studio
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Zero-latency local encoding • Dual-verified readability • Multi-format payloads
            </div>
          </div>
        </div>
        <div className="sqr-mobile-toolbar-actions" style={{ display: 'flex', gap: '8px' }}>
          <button
            className="btn btn-outline"
            style={{ padding: '8px 14px', fontSize: '12px', borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
            onClick={() => setShowScanner(prev => !prev)}
          >
            <Camera size={14} /> <span className="sqr-desktop-only">Open</span> Scanner
          </button>
          <button
            className="btn btn-outline"
            style={{ padding: '8px 14px', fontSize: '12px' }}
            onClick={handlePrint}
            disabled={!activePayload}
          >
            <Printer size={14} /> Print
          </button>
          <button
            className="btn btn-outline"
            style={{ padding: '8px 14px', fontSize: '12px' }}
            onClick={handleClear}
          >
            Reset
          </button>
        </div>
      </div>

      {/* LIVE CAMERA SCANNER */}
      {showScanner && (
        <div className="glass-card" style={{ padding: '20px', marginBottom: '24px', border: '1px solid var(--accent-gold)' }}>
          <div className="flex-between" style={{ marginBottom: '16px' }}>
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Camera size={16} color="var(--accent-gold)" /> Live Barcode &amp; QR Scanner
            </h4>
            <button
              className="btn btn-outline"
              style={{ padding: '6px 12px', fontSize: '12px', borderColor: 'var(--error)', color: 'var(--error)' }}
              onClick={stopScanning}
            >
              Close Scanner
            </button>
          </div>

          {scannerError ? (
            <div style={{ textAlign: 'center', padding: '20px' }}>
              <div style={{ color: 'var(--error)', marginBottom: '14px', fontSize: '14px' }}>{scannerError}</div>
              <button className="btn btn-primary" onClick={startScanning}>Retry Permission / Open Camera</button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
              <div className="scanner-viewport">
                <video ref={videoRef} className="scanner-video" muted playsInline />
                <div className="scanner-overlay-box"><div className="scanner-laser-line" /></div>
              </div>
              <div style={{ display: 'flex', gap: '12px', width: '100%', maxWidth: '480px', justifyContent: 'center', flexWrap: 'wrap' }}>
                {cameras.length > 1 && (
                  <select
                    className="form-input"
                    style={{ flex: 1, maxWidth: '240px', padding: '8px 12px' }}
                    value={selectedCameraId}
                    onChange={e => switchCamera(e.target.value)}
                  >
                    {cameras.map((c, index) => (
                      <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${index + 1}`}</option>
                    ))}
                  </select>
                )}
                {torchSupported && (
                  <button
                    className={`btn ${torchOn ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '8px 16px', fontSize: '13px' }}
                    onClick={toggleTorch}
                  >
                    {torchOn ? 'Flashlight ON' : 'Flashlight OFF'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CONTENT TYPE SELECTOR */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '20px' }}>
        {CONTENT_TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            className={`btn ${contentMode === tab.id ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '7px 12px', fontSize: '12px' }}
            onClick={() => {
              setContentMode(tab.id);
              setValidationError('');
            }}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* BATCH QR GENERATOR MODE */}
      {contentMode === 'batch' ? (
        <div className="glass-card" style={{ marginBottom: '28px' }}>
          <div className="flex-between" style={{ marginBottom: '16px', flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={18} color="var(--accent-gold)" /> High-Speed Batch QR Generator
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Generate and automatically decode-verify dozens of QR codes locally without blocking the UI.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button className="btn btn-outline" onClick={() => { setBatchText(''); setBatchResults([]); }}>
                Clear
              </button>
              {batchResults.length > 0 && (
                <button className="btn btn-outline" onClick={handleDownloadBatchPdf}>
                  <Download size={14} /> Export A4 PDF
                </button>
              )}
              <button className="btn btn-primary" onClick={handleRunBatch} disabled={!batchText.trim() || batchProgress.running}>
                <Zap size={14} /> {batchProgress.running ? `Generating ${batchProgress.done}/${batchProgress.total}` : 'Generate Batch'}
              </button>
            </div>
          </div>

          <textarea
            className="form-input mono"
            rows={6}
            placeholder="Enter codes, URLs, or bin locations (one per line or comma-separated, e.g. A-01-B-2, A-01-B-3, THOR-ITEM-1001)..."
            value={batchText}
            onChange={e => setBatchText(e.target.value)}
            style={{ marginBottom: '16px', fontSize: '13px', lineHeight: 1.55 }}
          />

          {batchProgress.total > 0 && (
            <div style={{ marginBottom: '16px', fontSize: '12px', color: 'var(--accent-gold)', fontWeight: 600 }}>
              Generated &amp; verified {batchProgress.done}/{batchProgress.total} QR codes in {batchProgress.totalMs.toFixed(1)} ms
            </div>
          )}

          {batchResults.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '14px' }}>
              {batchResults.map((item, idx) => (
                <div
                  key={`${item.value}-${idx}`}
                  style={{
                    background: '#ffffff',
                    color: '#000000',
                    borderRadius: '10px',
                    padding: '12px',
                    textAlign: 'center',
                    border: '2px solid #000000',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.07em', borderBottom: '1.5px solid #000000', width: '100%', paddingBottom: '5px', marginBottom: '8px' }}>
                    THOR CREATIONS WMS
                  </div>
                  <img
                    src={item.dataUrl}
                    alt={item.value}
                    style={{ width: '116px', height: '116px', display: 'block', margin: '0 auto 8px', imageRendering: 'pixelated' }}
                  />
                  <div style={{ fontSize: '9px', fontWeight: 800, letterSpacing: '0.06em', color: '#000000' }}>
                    {item.title}
                  </div>
                  <div className="mono" style={{ fontSize: '11.5px', fontWeight: 800, wordBreak: 'break-word', marginTop: '2px' }}>
                    {item.value}
                  </div>
                  <div style={{ fontSize: '10px', fontWeight: 700, color: item.valid ? '#059669' : '#dc2626', marginTop: '4px' }}>
                    {item.valid ? '✓ Verified' : '✗ Check Contrast'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* SINGLE QR WORKFLOW CARD */
        <div className="glass-card" style={{ padding: '28px', marginBottom: '28px' }}>
          {/* INPUT CONTROLS BY CONTENT MODE */}
          {contentMode === 'smart' && (
            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label className="form-label" style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Scan Barcode or Type Warehouse Location / SKU
              </label>
              <div className="sqr-mobile-input-wrapper" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div className="sqr-mobile-input-box" style={{ position: 'relative', flex: 1 }}>
                  <input
                    ref={inputRef}
                    type="text"
                    className="form-input sqr-mobile-input mono"
                    style={{ fontSize: '22px', fontWeight: 700, padding: '15px 46px 15px 18px', letterSpacing: '0.05em', textAlign: 'center' }}
                    placeholder="Enter Barcode or Bin Code (e.g. 21134161789 or a2d5)"
                    value={smartInput}
                    onChange={e => handleInputChange(e.target.value)}
                  />
                  {smartInput && (
                    <>
                      <button
                        type="button"
                        className="sqr-desktop-only"
                        style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer' }}
                        onClick={handleClear}
                        aria-label="Clear input"
                      >
                        <X size={20} />
                      </button>
                      <button
                        type="button"
                        className="sqr-mobile-only"
                        style={{ position: 'absolute', right: '70px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px' }}
                        onClick={handleClear}
                        aria-label="Clear input"
                      >
                        <X size={20} />
                      </button>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  className={`voice-mic-btn sqr-mobile-mic-btn ${isListeningVoice ? 'listening' : ''}`}
                  style={{ width: '56px', height: '56px' }}
                  onClick={startVoiceInput}
                  title="Dictate code (Voice recognition)"
                >
                  <Mic size={20} />
                </button>
              </div>

              {/* DYNAMIC DETECTOR STATUS BADGE */}
              <div className="sqr-mobile-status-row" style={{ marginTop: '12px', display: 'flex', justifyContent: 'center' }}>
                {detectedType === 'product' && (
                  <span className="badge badge-info"><CheckCircle size={13} /> Product Barcode Detected</span>
                )}
                {detectedType === 'bin' && (
                  <span className="badge badge-success"><CheckCircle size={13} /> Bin Location Detected</span>
                )}
                {detectedType === 'empty_bin' && (
                  <span className="badge badge-warning"><CheckCircle size={13} /> Empty Bin Detected</span>
                )}
                {detectedType === 'empty' && (
                  <span className="badge" style={{ background: 'rgba(255,255,255,0.04)', color: 'var(--text-muted)' }}>
                    <HelpCircle size={13} /> Waiting for keyboard / scanner input...
                  </span>
                )}
              </div>
            </div>
          )}

          {contentMode === 'url' && (
            <div className="form-group">
              <label className="form-label">Destination URL</label>
              <input
                type="url"
                className="form-input"
                placeholder="https://thor-arise.io/warehouse/A-01-D-5"
                value={urlInput}
                onChange={e => setUrlInput(e.target.value)}
              />
            </div>
          )}

          {contentMode === 'text' && (
            <div className="form-group">
              <label className="form-label">Plain Text / Unicode Payload</label>
              <textarea
                className="form-input"
                rows={3}
                placeholder="Enter any text, Unicode, or structured notes..."
                value={textInput}
                onChange={e => setTextInput(e.target.value)}
              />
            </div>
          )}

          {contentMode === 'vcard' && (
            <div className="grid-2" style={{ gap: '12px', marginBottom: '18px' }}>
              <input className="form-input" placeholder="Full Name *" value={vcard.fullName} onChange={e => setVcard({ ...vcard, fullName: e.target.value })} />
              <input className="form-input" placeholder="Organization" value={vcard.organization} onChange={e => setVcard({ ...vcard, organization: e.target.value })} />
              <input className="form-input" placeholder="Job Title" value={vcard.title} onChange={e => setVcard({ ...vcard, title: e.target.value })} />
              <input className="form-input" placeholder="Phone (+91...)" value={vcard.phone} onChange={e => setVcard({ ...vcard, phone: e.target.value })} />
              <input className="form-input" style={{ gridColumn: 'span 2' }} placeholder="Email Address" value={vcard.email} onChange={e => setVcard({ ...vcard, email: e.target.value })} />
            </div>
          )}

          {contentMode === 'email' && (
            <div style={{ display: 'grid', gap: '10px', marginBottom: '18px' }}>
              <input className="form-input" type="email" placeholder="Recipient Email *" value={emailData.to} onChange={e => setEmailData({ ...emailData, to: e.target.value })} />
              <input className="form-input" placeholder="Subject" value={emailData.subject} onChange={e => setEmailData({ ...emailData, subject: e.target.value })} />
              <textarea className="form-input" rows={2} placeholder="Message body" value={emailData.body} onChange={e => setEmailData({ ...emailData, body: e.target.value })} />
            </div>
          )}

          {contentMode === 'tel' && (
            <div className="form-group">
              <label className="form-label">Telephone Number</label>
              <input className="form-input" placeholder="+91 98765 43210" value={telInput} onChange={e => setTelInput(e.target.value)} />
            </div>
          )}

          {contentMode === 'sms' && (
            <div style={{ display: 'grid', gap: '10px', marginBottom: '18px' }}>
              <input className="form-input" placeholder="Recipient Phone Number *" value={smsData.phone} onChange={e => setSmsData({ ...smsData, phone: e.target.value })} />
              <input className="form-input" placeholder="SMS Message" value={smsData.message} onChange={e => setSmsData({ ...smsData, message: e.target.value })} />
            </div>
          )}

          {contentMode === 'wifi' && (
            <div className="grid-2" style={{ gap: '12px', marginBottom: '18px' }}>
              <input className="form-input" placeholder="Wi-Fi Network Name (SSID) *" value={wifiData.ssid} onChange={e => setWifiData({ ...wifiData, ssid: e.target.value })} />
              <select
                className="form-input"
                value={wifiData.encryption}
                onChange={e => setWifiData({ ...wifiData, encryption: e.target.value as 'WPA' | 'WEP' | 'nopass' })}
              >
                <option value="WPA">WPA / WPA2 / WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">Open Network (No Password)</option>
              </select>
              {wifiData.encryption !== 'nopass' && (
                <input
                  className="form-input"
                  type="password"
                  placeholder="Wi-Fi Password *"
                  value={wifiData.password}
                  onChange={e => setWifiData({ ...wifiData, password: e.target.value })}
                />
              )}
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                <input type="checkbox" checked={wifiData.hidden} onChange={e => setWifiData({ ...wifiData, hidden: e.target.checked })} />
                Hidden SSID
              </label>
            </div>
          )}

          {/* VALIDATION / CONTRAST ALERTS */}
          {(validationError || (!contrastReport.sufficient && contrastReport.warning)) && (
            <div style={{ color: 'var(--warning)', fontSize: '12px', marginBottom: '14px', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              <AlertCircle size={14} /> {validationError || contrastReport.warning}
            </div>
          )}

          {/* ADVANCED ENCODING & APPEARANCE CONTROLS */}
          <div style={{ marginBottom: '20px' }}>
            <button
              type="button"
              className="btn btn-outline"
              style={{ fontSize: '12px', padding: '7px 12px' }}
              onClick={() => setShowCustomize(!showCustomize)}
            >
              <ShieldCheck size={14} color="var(--accent-gold)" />
              {showCustomize ? 'Hide Precision Controls' : 'Precision Controls (EC, Size, Quiet Zone, Colors, Logo)'}
            </button>

            {showCustomize && (
              <div
                style={{
                  marginTop: '12px',
                  padding: '16px',
                  background: 'rgba(255,255,255,0.02)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                  gap: '14px',
                }}
              >
                <div>
                  <label className="form-label">Error Correction</label>
                  <select className="form-input" value={ecLevel} onChange={e => setEcLevel(e.target.value as QrErrorCorrection)}>
                    <option value="L">L — 7% (Compact)</option>
                    <option value="M">M — 15% (Standard)</option>
                    <option value="Q">Q — 25% (Industrial)</option>
                    <option value="H">H — 30% (High / Logo Safe)</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Export Resolution</label>
                  <select className="form-input" value={qrSize} onChange={e => setQrSize(Number(e.target.value))}>
                    <option value={150}>150 × 150 px</option>
                    <option value={256}>256 × 256 px</option>
                    <option value={384}>384 × 384 px</option>
                    <option value={512}>512 × 512 px (HD)</option>
                    <option value={1024}>1024 × 1024 px (Print Ultra)</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Quiet Zone ({qrMargin} modules)</label>
                  <input type="range" min={1} max={6} value={qrMargin} onChange={e => setQrMargin(Number(e.target.value))} style={{ width: '100%' }} />
                </div>
                <div>
                  <label className="form-label">Foreground / Background</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input type="color" value={darkColor} onChange={e => setDarkColor(e.target.value)} title="Foreground Color" />
                    <input type="color" value={lightColor} onChange={e => setLightColor(e.target.value)} title="Background Color" />
                    <span className="mono" style={{ fontSize: '11px', color: contrastReport.sufficient ? 'var(--success)' : 'var(--warning)' }}>
                      {contrastReport.ratio}:1
                    </span>
                  </div>
                </div>
                <div>
                  <label className="form-label">Center Overlay</label>
                  <select
                    className="form-input"
                    value={logoOverlay}
                    onChange={e => {
                      const v = e.target.value as 'none' | 'thor' | 'custom';
                      setLogoOverlay(v);
                      if (v !== 'none' && (ecLevel === 'L' || ecLevel === 'M')) setEcLevel('H');
                    }}
                  >
                    <option value="none">None (Pure Matrix)</option>
                    <option value="thor">THOR ARISE Hammer</option>
                    <option value="custom">Custom Image...</option>
                  </select>
                </div>
                {logoOverlay === 'custom' && (
                  <div>
                    <label className="form-label">Upload Logo</label>
                    <input type="file" accept="image/*" onChange={handleCustomLogoUpload} style={{ fontSize: '11px', width: '100%' }} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* LIVE LOCAL QR LABEL CARD PREVIEW */}
          <div className="sqr-mobile-qr-wrapper" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '24px', gap: '10px' }}>
            <div
              id="printable-smart-label"
              className="sqr-mobile-qr-card"
              style={{
                background: '#ffffff',
                color: '#000000',
                width: '300px',
                padding: '20px 22px',
                borderRadius: '10px',
                border: '2px solid #000000',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
              }}
            >
              <div
                className="sqr-mobile-qr-title"
                style={{
                  fontSize: '13.5px',
                  fontWeight: 900,
                  borderBottom: '1.5px solid #000000',
                  width: '100%',
                  paddingBottom: '8px',
                  marginBottom: '14px',
                  letterSpacing: '0.09em',
                  color: '#000000',
                }}
              >
                THOR CREATIONS WMS
              </div>

              {activePayload ? (
                <>
                  <canvas
                    ref={previewCanvasRef}
                    style={{
                      width: '180px',
                      height: '180px',
                      display: 'block',
                      margin: '0 auto 12px',
                      imageRendering: 'pixelated',
                    }}
                  />
                  <div style={{ fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.07em', color: '#000000' }}>
                    {contentMode === 'smart'
                      ? detectedType === 'product'
                        ? 'PRODUCT SKU BARCODE'
                        : detectedType === 'empty_bin'
                          ? 'EMPTY STORAGE BIN'
                          : 'STORAGE BIN CODE'
                      : `${contentMode.toUpperCase()} QR CODE`}
                  </div>
                  <div
                    className="sqr-mobile-qr-code mono"
                    style={{
                      fontSize: '15px',
                      fontWeight: 800,
                      marginTop: '4px',
                      wordBreak: 'break-word',
                      color: '#000000',
                      lineHeight: 1.25,
                    }}
                  >
                    {activePayload.length > 64 ? activePayload.slice(0, 64) + '...' : activePayload}
                  </div>
                </>
              ) : (
                <div style={{ height: '180px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: '13px', gap: '6px' }}>
                  <span style={{ fontWeight: 700, color: '#475569' }}>STANDBY</span>
                  <span>Enter data to generate verified QR</span>
                </div>
              )}
            </div>

            {verifyMetrics && (
              <div className={`badge ${verifyMetrics.valid ? 'badge-success' : 'badge-error'}`} style={{ fontSize: '11px' }}>
                {verifyMetrics.valid ? <ShieldCheck size={13} /> : <AlertCircle size={13} />}
                {verifyMetrics.valid
                  ? `Verified Readable (${verifyMetrics.jsQr ? 'jsQR' : ''}${verifyMetrics.jsQr && verifyMetrics.zxing ? ' + ' : ''}${verifyMetrics.zxing ? 'ZXing' : ''}) • ${verifyMetrics.ms} ms`
                  : 'Decode verification failed — increase contrast or EC level'}
              </div>
            )}
          </div>

          {/* UNIFIED ACTIONS GRID */}
          <div className="sqr-mobile-actions-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '10px' }}>
            <button
              className="btn btn-primary btn-generate"
              style={{ gridColumn: 'span 6', padding: '12px' }}
              disabled={!activePayload}
              onClick={handleGenerate}
            >
              {renderBtnText('generate', 'Generate & Log Label')}
            </button>

            <button className="btn btn-outline" disabled={!activePayload} onClick={handlePrint}>
              <Printer size={14} /> Print
            </button>
            <button className="btn btn-outline" disabled={!activePayload} onClick={handleCopy}>
              <Copy size={14} /> {renderBtnText('copy', 'Copy Text')}
            </button>
            <button className="btn btn-outline" disabled={!activePayload} onClick={handleCopyImage}>
              <ImageIcon size={14} /> {renderBtnText('copyImg', 'Copy PNG')}
            </button>
            <button className="btn btn-outline" disabled={!activePayload} onClick={handleShare}>
              <Share2 size={14} /> {renderBtnText('share', 'Share')}
            </button>
            <button className="btn btn-outline" disabled={!activePayload} onClick={handleDownloadPng}>
              <Download size={14} /> {renderBtnText('download', 'PNG')}
            </button>
            <button className="btn btn-outline" disabled={!activePayload} onClick={handleDownloadSvg}>
              <FileCode2 size={14} /> {renderBtnText('downloadSvg', 'SVG')}
            </button>
          </div>
        </div>
      )}

      {/* DUAL FAVORITES AND HISTORY PANELS */}
      <div className="grid-2" style={{ gap: '24px' }}>
        <div className="glass-card">
          <div className="flex-between" style={{ marginBottom: '16px' }}>
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Star size={16} color="var(--warning)" fill="var(--warning)" /> Favorites Bin Pins
            </h4>
            {smartInput && (detectedType === 'bin' || detectedType === 'empty_bin') && (
              <button
                className="btn btn-outline"
                style={{ padding: '4px 8px', fontSize: '11px' }}
                onClick={() => handleToggleFavorite(smartInput)}
              >
                {favorites.includes(smartInput) ? 'Unpin' : '+ Pin Current'}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {favorites.map(fav => (
              <div
                key={fav}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 10px',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <span className="mono" style={{ fontWeight: 700, fontSize: '12px', cursor: 'pointer' }} onClick={() => handleLoadCode(fav, detectInputType(fav))}>
                  {fav}
                </span>
                <button
                  style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', padding: '1px' }}
                  onClick={() => handleToggleFavorite(fav)}
                  aria-label={`Remove ${fav}`}
                >
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card">
          <div className="flex-between" style={{ marginBottom: '16px' }}>
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <FileText size={16} color="var(--accent-gold)" /> Recent History Log
            </h4>
            {history.length > 0 && (
              <button
                className="btn btn-outline"
                style={{ padding: '4px 8px', fontSize: '11px', color: 'var(--error)', borderColor: 'var(--error)' }}
                onClick={handleClearAllHistory}
              >
                Clear
              </button>
            )}
          </div>
          <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
            {history.slice(0, 6).map(item => (
              <div key={item.id} className="flex-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border-subtle)', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                  <span className="badge badge-info" style={{ fontSize: '9px', padding: '2px 5px' }}>
                    {String(item.type).toUpperCase()}
                  </span>
                  <span
                    className="mono"
                    style={{ fontWeight: 600, fontSize: '12px', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    onClick={() => handleLoadCode(item.formattedInput, item.type)}
                  >
                    {item.formattedInput}
                  </span>
                </div>
                <button
                  className="btn btn-ghost"
                  style={{ padding: '4px', color: 'var(--text-muted)' }}
                  onClick={() => handleDeleteHistoryItem(item.id)}
                  aria-label="Delete history item"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            {history.length === 0 && (
              <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>No generated QR logs yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
export default QRGenerator;
