/**
 * THOR ARISE — High-Speed Standards-Compliant QR Engine & Dual-Verifier
 * Zero external network calls. Local deterministic encoding + contrast & readability checks.
 */

import QRCode from 'qrcode';
import jsQR from 'jsqr';
import * as ZXingNs from '@zxing/library';

const ZXing = (ZXingNs as unknown as { default?: typeof ZXingNs }).default ?? ZXingNs;

const {
  QRCodeReader,
  BinaryBitmap,
  HybridBinarizer,
  RGBLuminanceSource,
  DecodeHintType,
} = ZXing;

export type QrContentMode = 'smart' | 'url' | 'text' | 'vcard' | 'email' | 'tel' | 'sms' | 'wifi';
export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';

export interface QrVCardData {
  fullName: string;
  phone?: string;
  email?: string;
  organization?: string;
  title?: string;
}

export interface QrWifiData {
  ssid: string;
  password?: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
}

export interface QrEmailData {
  to: string;
  subject?: string;
  body?: string;
}

export interface QrSmsData {
  phone: string;
  message?: string;
}

export interface QrRenderOptions {
  size?: number;
  errorCorrectionLevel?: QrErrorCorrection;
  margin?: number;
  darkColor?: string;
  lightColor?: string;
  logoOverlay?: 'none' | 'thor' | 'custom';
  customLogoDataUrl?: string;
  logoScale?: number; // 0.12 - 0.22 (safe max 22%)
}

export interface QrContrastReport {
  ratio: number;
  sufficient: boolean;
  warning?: string;
}

export interface QrVerificationResult {
  valid: boolean;
  jsQrMatch: boolean;
  zxingMatch: boolean;
  decodedText: string | null;
  generationMs: number;
}

// Small LRU cache for instant preview reuse without memory bloat
const svgCache = new Map<string, string>();
const MAX_CACHE = 120;

function cacheKey(payload: string, opts: QrRenderOptions): string {
  return JSON.stringify([
    payload,
    opts.size ?? 256,
    opts.errorCorrectionLevel ?? 'M',
    opts.margin ?? 4,
    opts.darkColor ?? '#000000',
    opts.lightColor ?? '#ffffff',
  ]);
}

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

export function buildStructuredPayload(
  mode: QrContentMode,
  fields: {
    raw?: string;
    url?: string;
    text?: string;
    vcard?: QrVCardData;
    email?: QrEmailData;
    tel?: string;
    sms?: QrSmsData;
    wifi?: QrWifiData;
  }
): { payload: string; error?: string } {
  switch (mode) {
    case 'smart':
    case 'text': {
      const val = (mode === 'smart' ? fields.raw : fields.text) ?? '';
      if (!val.trim()) return { payload: '', error: 'Input cannot be empty.' };
      if (new TextEncoder().encode(val).length > 2900) {
        return { payload: '', error: 'Input exceeds QR byte capacity (~2,900 UTF-8 bytes).' };
      }
      return { payload: val };
    }

    case 'url': {
      const rawUrl = (fields.url ?? '').trim();
      if (!rawUrl) return { payload: '', error: 'URL cannot be empty.' };
      const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      try {
        const parsed = new URL(normalized);
        return { payload: parsed.toString() };
      } catch {
        return { payload: '', error: 'Enter a valid URL (e.g., https://thor-arise.io).' };
      }
    }

    case 'vcard': {
      const vc = fields.vcard;
      if (!vc || !vc.fullName.trim()) {
        return { payload: '', error: 'Contact full name is required for vCard.' };
      }
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${vc.fullName.trim()}`,
        vc.organization?.trim() ? `ORG:${vc.organization.trim()}` : '',
        vc.title?.trim() ? `TITLE:${vc.title.trim()}` : '',
        vc.phone?.trim() ? `TEL;TYPE=CELL:${vc.phone.trim()}` : '',
        vc.email?.trim() ? `EMAIL:${vc.email.trim()}` : '',
        'END:VCARD',
      ].filter(Boolean);
      return { payload: lines.join('\n') };
    }

    case 'email': {
      const em = fields.email;
      if (!em || !em.to.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.to.trim())) {
        return { payload: '', error: 'Enter a valid recipient email address.' };
      }
      const params = new URLSearchParams();
      if (em.subject?.trim()) params.set('subject', em.subject.trim());
      if (em.body?.trim()) params.set('body', em.body.trim());
      const query = params.toString();
      return { payload: `mailto:${em.to.trim()}${query ? `?${query}` : ''}` };
    }

    case 'tel': {
      const phone = (fields.tel ?? '').trim();
      if (!phone || !/^[+\d\s\-()]{3,24}$/.test(phone)) {
        return { payload: '', error: 'Enter a valid telephone number.' };
      }
      return { payload: `tel:${phone.replace(/\s+/g, '')}` };
    }

    case 'sms': {
      const sms = fields.sms;
      if (!sms || !sms.phone.trim()) {
        return { payload: '', error: 'Recipient phone number is required for SMS.' };
      }
      const msg = sms.message?.trim() ?? '';
      return { payload: `SMSTO:${sms.phone.trim()}:${msg}` };
    }

    case 'wifi': {
      const wifi = fields.wifi;
      if (!wifi || !wifi.ssid.trim()) {
        return { payload: '', error: 'Wi-Fi SSID network name is required.' };
      }
      if (wifi.encryption !== 'nopass' && !(wifi.password ?? '').trim()) {
        return { payload: '', error: 'Password is required for WPA/WEP networks.' };
      }
      const ssid = escapeWifiField(wifi.ssid.trim());
      const pass = wifi.encryption === 'nopass' ? '' : escapeWifiField(wifi.password ?? '');
      const hidden = wifi.hidden ? 'H:true;' : '';
      return { payload: `WIFI:T:${wifi.encryption};S:${ssid};P:${pass};${hidden};` };
    }
  }
}

function parseHexLuminance(hex: string): number | null {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = [r, g, b].map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function evaluateContrast(darkColor = '#000000', lightColor = '#ffffff'): QrContrastReport {
  const l1 = parseHexLuminance(darkColor);
  const l2 = parseHexLuminance(lightColor);
  if (l1 === null || l2 === null) {
    return { ratio: 21, sufficient: true };
  }
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const ratio = Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
  if (ratio < 3.0) {
    return {
      ratio,
      sufficient: false,
      warning: `Low contrast (${ratio}:1). Scanners require at least 3.0:1 and darker foreground than background.`,
    };
  }
  if (l1 > l2) {
    return {
      ratio,
      sufficient: false,
      warning: 'Inverted colors detected (foreground lighter than background) — some hardware scanners may fail.',
    };
  }
  return { ratio, sufficient: true };
}

export async function renderQrToSvg(payload: string, opts: QrRenderOptions = {}): Promise<string> {
  if (!payload) return '';
  const key = cacheKey(payload, opts);
  const cached = svgCache.get(key);
  if (cached) return cached;

  const effectiveEc: QrErrorCorrection =
    opts.logoOverlay && opts.logoOverlay !== 'none' && (!opts.errorCorrectionLevel || opts.errorCorrectionLevel === 'L' || opts.errorCorrectionLevel === 'M')
      ? 'H'
      : opts.errorCorrectionLevel ?? 'M';

  const svg = await QRCode.toString(payload, {
    type: 'svg',
    width: opts.size ?? 256,
    margin: opts.margin ?? 4,
    errorCorrectionLevel: effectiveEc,
    color: {
      dark: opts.darkColor ?? '#000000',
      light: opts.lightColor ?? '#ffffff',
    },
  });

  if (svgCache.size >= MAX_CACHE) {
    const firstKey = svgCache.keys().next().value;
    if (firstKey !== undefined) svgCache.delete(firstKey);
  }
  svgCache.set(key, svg);
  return svg;
}

function drawThorOverlay(ctx: CanvasRenderingContext2D, cx: number, cy: number, boxSize: number, lightColor: string) {
  const pad = Math.max(4, Math.round(boxSize * 0.14));
  const total = boxSize + pad * 2;
  const r = Math.max(6, Math.round(total * 0.22));
  const x = cx - total / 2;
  const y = cy - total / 2;

  // Rounded quiet badge backing
  ctx.save();
  ctx.fillStyle = lightColor;
  ctx.beginPath();
  ctx.roundRect(x, y, total, total, r);
  ctx.fill();

  // Dark obsidian shield inside
  const inner = total - 6;
  const ix = cx - inner / 2;
  const iy = cy - inner / 2;
  ctx.fillStyle = '#060a12';
  ctx.beginPath();
  ctx.roundRect(ix, iy, inner, inner, Math.max(4, r - 2));
  ctx.fill();

  // Electric cyan hammer silhouette
  ctx.strokeStyle = '#00e5ff';
  ctx.fillStyle = '#00e5ff';
  ctx.lineWidth = Math.max(1.5, inner * 0.06);
  const hw = inner * 0.56;
  const hh = inner * 0.26;
  ctx.fillRect(cx - hw / 2, cy - hh * 0.9, hw, hh);
  ctx.fillRect(cx - inner * 0.08, cy - hh * 0.1, inner * 0.16, inner * 0.44);
  ctx.restore();
}

export async function renderQrToCanvas(
  canvas: HTMLCanvasElement,
  payload: string,
  opts: QrRenderOptions = {}
): Promise<{ generationMs: number; effectiveEc: QrErrorCorrection }> {
  const start = performance.now();
  const size = opts.size ?? 256;
  const margin = opts.margin ?? 4;
  const lightColor = opts.lightColor ?? '#ffffff';
  const darkColor = opts.darkColor ?? '#000000';
  const effectiveEc: QrErrorCorrection =
    opts.logoOverlay && opts.logoOverlay !== 'none' && (opts.errorCorrectionLevel === 'L' || opts.errorCorrectionLevel === 'M')
      ? 'H'
      : opts.errorCorrectionLevel ?? 'M';

  await QRCode.toCanvas(canvas, payload, {
    width: size,
    margin,
    errorCorrectionLevel: effectiveEc,
    color: {
      dark: darkColor,
      light: lightColor,
    },
  });

  if (opts.logoOverlay && opts.logoOverlay !== 'none') {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const scale = Math.min(0.22, Math.max(0.12, opts.logoScale ?? 0.18));
      const boxSize = Math.round(canvas.width * scale);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;

      if (opts.logoOverlay === 'custom' && opts.customLogoDataUrl) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            const pad = Math.max(4, Math.round(boxSize * 0.14));
            ctx.fillStyle = lightColor;
            ctx.beginPath();
            ctx.roundRect(cx - (boxSize + pad * 2) / 2, cy - (boxSize + pad * 2) / 2, boxSize + pad * 2, boxSize + pad * 2, 6);
            ctx.fill();
            ctx.drawImage(img, cx - boxSize / 2, cy - boxSize / 2, boxSize, boxSize);
            resolve();
          };
          img.onerror = () => {
            drawThorOverlay(ctx, cx, cy, boxSize, lightColor);
            resolve();
          };
          img.src = opts.customLogoDataUrl!;
        });
      } else {
        drawThorOverlay(ctx, cx, cy, boxSize, lightColor);
      }
    }
  }

  return { generationMs: performance.now() - start, effectiveEc };
}

/**
 * Pure pixel-buffer renderer (works identically in Browser ImageData & Node headless tests)
 */
export function renderQrToRgbaMatrix(
  payload: string,
  opts: { size?: number; margin?: number; errorCorrectionLevel?: QrErrorCorrection } = {}
): { data: Uint8ClampedArray; width: number; height: number } {
  const qr = QRCode.create(payload, { errorCorrectionLevel: opts.errorCorrectionLevel ?? 'M' });
  const modules = qr.modules;
  const moduleCount = modules.size;
  const margin = opts.margin ?? 4;
  const targetSize = opts.size ?? 256;
  const totalModules = moduleCount + margin * 2;
  const scale = Math.max(1, Math.floor(targetSize / totalModules));
  const width = totalModules * scale;
  const height = width;
  const data = new Uint8ClampedArray(width * height * 4);

  // Fill white background
  data.fill(255);

  for (let r = 0; r < moduleCount; r++) {
    for (let c = 0; c < moduleCount; c++) {
      if (modules.get(r, c)) {
        const startY = (r + margin) * scale;
        const startX = (c + margin) * scale;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const idx = ((startY + dy) * width + (startX + dx)) * 4;
            data[idx] = 0;
            data[idx + 1] = 0;
            data[idx + 2] = 0;
            data[idx + 3] = 255;
          }
        }
      }
    }
  }

  return { data, width, height };
}

/**
 * Dual-engine decoder verification using BOTH jsQR AND @zxing/library
 */
export function verifyRgbaQrDual(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  expectedPayload: string,
  generationMs = 0
): QrVerificationResult {
  // Engine 1: jsQR
  const jsQrResult = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
  const jsQrMatch = jsQrResult?.data === expectedPayload;

  // Engine 2: ZXing QRCodeReader
  let zxingText: string | null = null;
  try {
    const luminanceData = new Uint8ClampedArray(width * height);
    for (let i = 0; i < width * height; i++) {
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      luminanceData[i] = ((r + g * 2 + b) >> 2) & 0xff;
    }
    const source = new RGBLuminanceSource(luminanceData, width, height);
    const bitmap = new BinaryBitmap(new HybridBinarizer(source));
    const hints = new Map();
    hints.set(DecodeHintType.TRY_HARDER, true);
    hints.set(DecodeHintType.CHARACTER_SET, 'UTF-8');
    const reader = new QRCodeReader();
    const decoded = reader.decode(bitmap, hints);
    zxingText = decoded.getText();
  } catch {
    zxingText = null;
  }

  const zxingMatch = zxingText === expectedPayload;
  return {
    valid: jsQrMatch || zxingMatch,
    jsQrMatch,
    zxingMatch,
    decodedText: jsQrResult?.data ?? zxingText,
    generationMs,
  };
}

export function verifyCanvasQr(canvas: HTMLCanvasElement, expectedPayload: string, generationMs = 0): QrVerificationResult {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { valid: false, jsQrMatch: false, zxingMatch: false, decodedText: null, generationMs };
  }
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return verifyRgbaQrDual(imageData.data, canvas.width, canvas.height, expectedPayload, generationMs);
}
