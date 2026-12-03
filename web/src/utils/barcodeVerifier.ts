import JsBarcodeNs from 'jsbarcode';
import * as ZXingNs from '@zxing/library';

const JsBarcode = (JsBarcodeNs as unknown as { default?: typeof JsBarcodeNs }).default ?? JsBarcodeNs;
const ZXing = (ZXingNs as unknown as { default?: typeof ZXingNs }).default ?? ZXingNs;

const {
  MultiFormatReader,
  BinaryBitmap,
  HybridBinarizer,
  RGBLuminanceSource,
  DecodeHintType,
  BarcodeFormat,
} = ZXing;

export type BarcodeSymbology = 'CODE128' | 'CODE39' | 'EAN13' | 'UPC' | 'ITF14';

export interface BarcodeVerificationResult {
  valid: boolean;
  decodedText: string | null;
  symbology: BarcodeSymbology;
  error?: string;
}

const SYMBOLOGY_TO_ZXING_FORMAT: Record<BarcodeSymbology, number> = {
  CODE128: BarcodeFormat.CODE_128,
  CODE39: BarcodeFormat.CODE_39,
  EAN13: BarcodeFormat.EAN_13,
  UPC: BarcodeFormat.UPC_A,
  ITF14: BarcodeFormat.ITF,
};

/**
 * Renders a 1D barcode into an RGBA matrix via JsBarcode's pure-JS encoder
 * without requiring a DOM canvas (works both in Browser and Node verification scripts).
 */
export function renderBarcodeToRgbaMatrix(
  value: string,
  symbology: BarcodeSymbology,
  moduleWidth = 3,
  height = 84,
  quietZoneModules = 12
): { data: Uint8ClampedArray; width: number; height: number } {
  const carrier: { encodings: Array<{ data: string }> } = { encodings: [] };
  (JsBarcode as unknown as (el: unknown, text: string, opts: Record<string, unknown>) => void)(carrier, value, {
    format: symbology,
    valid: (isValid: boolean) => {
      if (!isValid) {
        throw new Error(`Value "${value}" is invalid for ${symbology}`);
      }
    },
  });

  const bitString = carrier.encodings.map((enc) => enc.data).join('');
  if (!bitString) {
    throw new Error(`No encoded bars generated for "${value}"`);
  }

  const totalModules = bitString.length + quietZoneModules * 2;
  const width = totalModules * moduleWidth;
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);

  for (let m = 0; m < bitString.length; m++) {
    if (bitString[m] === '1') {
      const startX = (m + quietZoneModules) * moduleWidth;
      for (let y = 8; y < height - 8; y++) {
        for (let dx = 0; dx < moduleWidth; dx++) {
          const idx = (y * width + (startX + dx)) * 4;
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 255;
        }
      }
    }
  }

  return { data, width, height };
}

function matchesDecodedBarcode(expected: string, decoded: string | null, symbology: BarcodeSymbology): boolean {
  if (!decoded) return false;
  if (decoded === expected) return true;
  if (symbology === 'EAN13' && expected.length === 12 && decoded.startsWith(expected) && decoded.length === 13) {
    return true;
  }
  if (symbology === 'UPC' && expected.length === 11 && decoded.startsWith(expected) && decoded.length === 12) {
    return true;
  }
  if (symbology === 'CODE39') {
    return decoded.replace(/^\*|\*$/g, '') === expected.toUpperCase();
  }
  return false;
}

export function verifyRgbaBarcode(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  expectedValue: string,
  symbology: BarcodeSymbology
): BarcodeVerificationResult {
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
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [SYMBOLOGY_TO_ZXING_FORMAT[symbology]]);

    const reader = new MultiFormatReader();
    reader.setHints(hints);
    const decoded = reader.decode(bitmap, hints);
    const decodedText = decoded.getText();
    return {
      valid: matchesDecodedBarcode(expectedValue, decodedText, symbology),
      decodedText,
      symbology,
    };
  } catch (err) {
    return {
      valid: false,
      decodedText: null,
      symbology,
      error: err instanceof Error ? err.message : 'Decode failed',
    };
  }
}

export function verifyBarcodeValue(value: string, symbology: BarcodeSymbology): BarcodeVerificationResult {
  try {
    const { data, width, height } = renderBarcodeToRgbaMatrix(value, symbology);
    return verifyRgbaBarcode(data, width, height, value, symbology);
  } catch (err) {
    return {
      valid: false,
      decodedText: null,
      symbology,
      error: err instanceof Error ? err.message : 'Encoding failed',
    };
  }
}
