/**
 * THOR ARISE Extension — Synchronous Integer-Pixel QR Encoder & Dual-Decoder Verifier
 * Uses QRCode.create + integer module scaling with ISO standard 4-module quiet zone,
 * verified deterministically with both jsQR and @zxing/library.
 */

import QRCodeNs from 'qrcode';
import jsQRNs from 'jsqr';
import * as ZXingNs from '@zxing/library';
import {
  formatBinLocation,
  formatBB,
  formatEmptyBin,
  validateBin,
  validateBB,
  validateEmptyBin,
} from './formatter.ts';

const QRCode = (QRCodeNs as unknown as { default?: typeof QRCodeNs }).default ?? QRCodeNs;
const jsQR = (jsQRNs as unknown as { default?: typeof jsQRNs }).default ?? jsQRNs;
const ZXing = (ZXingNs as unknown as { default?: typeof ZXingNs }).default ?? ZXingNs;

const {
  QRCodeReader,
  BinaryBitmap,
  HybridBinarizer,
  RGBLuminanceSource,
  DecodeHintType,
} = ZXing;

export interface LocalQrVerifyResult {
  valid: boolean;
  jsQrMatch: boolean;
  zxingMatch: boolean;
  decodedText: string | null;
}

/**
 * Generates an exact RGBA pixel buffer for `payload` using integer module scaling and a 4-module white quiet zone.
 */
export function buildCrispQrRgba(
  payload: string,
  targetSizePx = 216,
  ecLevel: 'L' | 'M' | 'Q' | 'H' = 'M',
  marginModules = 4
): { data: Uint8ClampedArray; width: number; height: number } {
  const qr = QRCode.create(payload, { errorCorrectionLevel: ecLevel });
  const modules = qr.modules;
  const count = modules.size;
  const totalModules = count + marginModules * 2;
  const scale = Math.max(2, Math.floor(targetSizePx / totalModules));
  const width = totalModules * scale;
  const height = width;
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (modules.get(r, c)) {
        const y0 = (r + marginModules) * scale;
        const x0 = (c + marginModules) * scale;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const idx = ((y0 + dy) * width + (x0 + dx)) * 4;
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
 * Independently verifies RGBA QR buffer against `expectedPayload` using jsQR + ZXing.
 */
export function verifyQrRgbaDual(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  expectedPayload: string
): LocalQrVerifyResult {
  const jsRes = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
  const jsQrMatch = jsRes?.data === expectedPayload;

  let zxingText: string | null = null;
  try {
    const lum = new Uint8ClampedArray(width * height);
    for (let i = 0; i < width * height; i++) {
      lum[i] = ((data[i * 4] + data[i * 4 + 1] * 2 + data[i * 4 + 2]) >> 2) & 0xff;
    }
    const source = new RGBLuminanceSource(lum, width, height);
    const bitmap = new BinaryBitmap(new HybridBinarizer(source));
    const hints = new Map();
    hints.set(DecodeHintType.TRY_HARDER, true);
    hints.set(DecodeHintType.CHARACTER_SET, 'UTF-8');
    zxingText = new QRCodeReader().decode(bitmap, hints).getText();
  } catch {
    zxingText = null;
  }

  const zxingMatch = zxingText === expectedPayload;
  return {
    valid: jsQrMatch || zxingMatch,
    jsQrMatch,
    zxingMatch,
    decodedText: jsRes?.data ?? zxingText,
  };
}

/**
 * Renders the crisp QR directly onto an HTMLCanvasElement synchronously and returns verification status.
 */
export function renderAndVerifyCanvasQr(
  canvas: HTMLCanvasElement,
  payload: string,
  ecLevel: 'L' | 'M' | 'Q' | 'H' = 'M',
  targetSizePx = 216
): LocalQrVerifyResult {
  const { data, width, height } = buildCrispQrRgba(payload, targetSizePx, ecLevel, 4);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { valid: false, jsQrMatch: false, zxingMatch: false, decodedText: null };
  }
  const imgData = new ImageData(new Uint8ClampedArray(data), width, height);
  ctx.putImageData(imgData, 0, 0);
  return verifyQrRgbaDual(data, width, height, payload);
}


export interface ScannerInputAnalysis {
  canonical: string;
  shouldRewriteInput: boolean;
  category: string | null;
  error: string | null;
}

/**
 * Classifies and canonically formats warehouse bin codes ONLY when the value
 * matches a recognized warehouse bin-location pattern, leaving non-bin barcodes,
 * SKUs, URLs, and arbitrary strings untouched.
 */
export function analyzeAndFormatScannerInput(
  raw: string,
  strictSubmit = false
): ScannerInputAnalysis {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      canonical: '',
      shouldRewriteInput: false,
      category: null,
      error: strictSubmit ? 'Invalid input: enter a barcode, URL, or bin code' : null,
    };
  }

  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(trimmed) || trimmed.length > 2048) {
    return {
      canonical: trimmed,
      shouldRewriteInput: false,
      category: null,
      error: 'Unsupported control characters or payload exceeds 2048 chars',
    };
  }

  // URLs: never rewrite
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return { canonical: trimmed, shouldRewriteInput: false, category: 'URL', error: null };
  }

  // Pure numeric barcodes (e.g. 890123456789): never rewrite
  if (/^\d+$/.test(trimmed)) {
    if (trimmed.length < 4 && strictSubmit) {
      return {
        canonical: trimmed,
        shouldRewriteInput: false,
        category: null,
        error: 'Barcode must be at least 4 digits',
      };
    }
    return { canonical: trimmed, shouldRewriteInput: false, category: 'BARCODE', error: null };
  }

  // Recognized warehouse bin location: <1-2 letters>[-]?<1-3 digits>[-]?<1-2 letters>[-]?<1-3 digits>
  // Matches a1b2, a01b2, a-1-b-2, A-01-B-2 -> canonical A-01-B-2
  if (/^([a-z]{1,2})-?(\d{1,3})-?([a-z]{1,2})-?(\d{1,3})$/i.test(trimmed)) {
    const formatted = formatBinLocation(trimmed);
    const check = validateBin(formatted);
    if (check.valid) {
      return {
        canonical: formatted,
        shouldRewriteInput: formatted !== raw,
        category: 'BIN LOCATION',
        error: null,
      };
    }
  }

  // Recognized BB location: BB + digits (e.g. bb1042 -> BB1042)
  if (/^bb-?\d+$/i.test(trimmed)) {
    const formatted = formatBB(trimmed);
    const check = validateBB(formatted);
    if (check.valid) {
      return {
        canonical: formatted,
        shouldRewriteInput: formatted !== raw,
        category: 'BB BIN',
        error: null,
      };
    }
  }

  // Recognized Empty Bin: 3 letters + digits (e.g. abc12 -> ABC-12)
  if (/^[a-z]{3}-?\d+$/i.test(trimmed)) {
    const formatted = formatEmptyBin(trimmed);
    const check = validateEmptyBin(formatted);
    if (check.valid) {
      return {
        canonical: formatted,
        shouldRewriteInput: formatted !== raw,
        category: 'EMPTY BIN',
        error: null,
      };
    }
  }

  // Incomplete trailing hyphen only flagged on explicit submit
  if (/^[a-z0-9]+-[a-z0-9-]*$/i.test(trimmed) && /-$/i.test(trimmed) && strictSubmit) {
    return {
      canonical: trimmed,
      shouldRewriteInput: false,
      category: null,
      error: 'Incomplete bin or SKU format (e.g. A-01-B-2 or ABC-123)',
    };
  }

  // Other alphanumeric barcodes/SKUs/text (e.g. THOR-ITEM-1001): preserve verbatim
  return { canonical: trimmed, shouldRewriteInput: false, category: 'CODE', error: null };
}
