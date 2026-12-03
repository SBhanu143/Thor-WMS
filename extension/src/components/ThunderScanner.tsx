import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/library';
import { Camera, StopCircle, Image as ImageIcon } from 'lucide-react';
import { playHammerSound } from '../utils/hammerSound';

interface ThunderScannerProps {
  onScanSuccess: (decodedText: string) => void;
  onScanError?: (errorMsg: string) => void;
  scannerBeep: boolean;
  autoStop: boolean;
  autoStart?: boolean;
  volume?: number;
}

export const ThunderScanner: React.FC<ThunderScannerProps> = ({
  onScanSuccess,
  onScanError,
  scannerBeep,
  autoStop,
  autoStart = false,
  volume = 0.35,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);

  const [scanning, setScanning] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('Initializing camera...');

  const stopCamera = useCallback(() => {
    try {
      readerRef.current?.reset();
    } catch {}
    const videoEl = videoRef.current;
    if (videoEl?.srcObject) {
      const stream = videoEl.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoEl.srcObject = null;
    }
    setScanning(false);
  }, []);

  const startCamera = useCallback(async (preferredDeviceId?: string) => {
    try {
      stopCamera();
      setStatusMsg('Requesting camera access...');
      const reader = new BrowserMultiFormatReader();
      readerRef.current = reader;

      const videoInputs = await reader.listVideoInputDevices();
      setDevices(videoInputs);

      const deviceId = preferredDeviceId || selectedDeviceId || videoInputs[0]?.deviceId;
      if (!deviceId) {
        const msg = 'No camera detected. Use manual input or upload an image.';
        setStatusMsg(msg);
        onScanError?.(msg);
        return;
      }

      setSelectedDeviceId(deviceId);
      setScanning(true);
      setStatusMsg('Align barcode or QR code inside frame');

      if (!videoRef.current) return;
      await reader.decodeFromVideoDevice(deviceId, videoRef.current, (result) => {
        if (result) {
          const text = result.getText();
          if (scannerBeep) {
            playHammerSound('success', true, volume);
          }
          onScanSuccess(text);
          setStatusMsg(`Scanned: ${text}`);
          if (autoStop) {
            stopCamera();
          }
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera permission denied';
      setStatusMsg(msg);
      setScanning(false);
      onScanError?.(msg);
    }
  }, [autoStop, onScanError, onScanSuccess, scannerBeep, selectedDeviceId, stopCamera, volume]);

  useEffect(() => {
    if (autoStart) {
      void startCamera();
    }
    return () => {
      stopCamera();
    };
    // Only trigger autoStart on mount or explicit autoStart toggle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new BrowserMultiFormatReader();
    const url = URL.createObjectURL(file);
    try {
      const result = await reader.decodeFromImageUrl(url);
      const text = result.getText();
      if (scannerBeep) {
        playHammerSound('success', true, volume);
      }
      setStatusMsg(`Decoded from image: ${text}`);
      onScanSuccess(text);
    } catch {
      const msg = 'Could not detect a readable QR or barcode in image.';
      setStatusMsg(msg);
      onScanError?.(msg);
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = '';
    }
  };

  return (
    <div className="glass-card" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div className="scanner-box">
        <video ref={videoRef} muted playsInline />
        {scanning && (
          <div className="scanner-reticle">
            <div className="scanner-laser" />
          </div>
        )}
        {!scanning && (
          <div style={{ position: 'absolute', textAlign: 'center', padding: '16px', color: 'var(--text-muted)', fontSize: '12px' }}>
            {statusMsg}
          </div>
        )}
      </div>

      {devices.length > 1 && (
        <select
          className="ext-select"
          value={selectedDeviceId}
          onChange={(e) => {
            const id = e.target.value;
            setSelectedDeviceId(id);
            if (scanning) void startCamera(id);
          }}
        >
          {devices.map((d, idx) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Camera ${idx + 1}`}
            </option>
          ))}
        </select>
      )}

      <div className="btn-row">
        {!scanning ? (
          <button type="button" className="btn btn-primary" onClick={() => void startCamera()} style={{ flex: 1 }}>
            <Camera size={14} /> Start Camera
          </button>
        ) : (
          <button type="button" className="btn btn-outline" onClick={stopCamera} style={{ flex: 1 }}>
            <StopCircle size={14} /> Stop Camera
          </button>
        )}

        <button
          type="button"
          className="btn btn-outline"
          onClick={() => fileInputRef.current?.click()}
        >
          <ImageIcon size={14} /> Upload Image
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleImageUpload}
        />
      </div>
    </div>
  );
};
