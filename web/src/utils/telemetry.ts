/**
 * THOR ARISE — Real Local Operational Telemetry
 * Records actual QR generations, verification results, and Barcode batch exports.
 */

export interface ActivityEvent {
  id: string;
  tool: 'qr' | 'barcode';
  label: string;
  verified: boolean;
  latencyMs?: number;
  timestamp: string;
}

export interface AriseTelemetry {
  qrGenerated: number;
  qrVerified: number;
  qrFailed: number;
  qrTotalLatencyMs: number;
  barcodeSheetsExported: number;
  barcodeLabelsGenerated: number;
  recentEvents: ActivityEvent[];
}

const TELEMETRY_KEY = 'thor_arise_telemetry_v1';

const EMPTY_TELEMETRY: AriseTelemetry = {
  qrGenerated: 0,
  qrVerified: 0,
  qrFailed: 0,
  qrTotalLatencyMs: 0,
  barcodeSheetsExported: 0,
  barcodeLabelsGenerated: 0,
  recentEvents: [],
};

export function getTelemetry(): AriseTelemetry {
  try {
    const raw = localStorage.getItem(TELEMETRY_KEY);
    if (!raw) return { ...EMPTY_TELEMETRY };
    return { ...EMPTY_TELEMETRY, ...JSON.parse(raw) };
  } catch {
    return { ...EMPTY_TELEMETRY };
  }
}

export function recordQrTelemetry(label: string, verified: boolean, latencyMs: number) {
  const curr = getTelemetry();
  curr.qrGenerated += 1;
  if (verified) curr.qrVerified += 1;
  else curr.qrFailed += 1;
  curr.qrTotalLatencyMs += latencyMs;
  curr.recentEvents = [
    {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool: 'qr' as const,
      label: label.slice(0, 42),
      verified,
      latencyMs: Number(latencyMs.toFixed(2)),
      timestamp: new Date().toISOString(),
    },
    ...curr.recentEvents,
  ].slice(0, 20);
  try {
    localStorage.setItem(TELEMETRY_KEY, JSON.stringify(curr));
    window.dispatchEvent(new Event('thor-arise-telemetry'));
  } catch {}
}

export function recordBarcodeTelemetry(labelCount: number, formatLabel: string, verified: boolean) {
  const curr = getTelemetry();
  curr.barcodeSheetsExported += 1;
  curr.barcodeLabelsGenerated += labelCount;
  curr.recentEvents = [
    {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool: 'barcode' as const,
      label: `${labelCount} labels (${formatLabel})`,
      verified,
      timestamp: new Date().toISOString(),
    },
    ...curr.recentEvents,
  ].slice(0, 20);
  try {
    localStorage.setItem(TELEMETRY_KEY, JSON.stringify(curr));
    window.dispatchEvent(new Event('thor-arise-telemetry'));
  } catch {}
}


export function resetTelemetry() {
  try {
    localStorage.removeItem(TELEMETRY_KEY);
    window.dispatchEvent(new Event('thor-arise-telemetry'));
  } catch {}
}
