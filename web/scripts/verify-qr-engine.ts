import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  buildStructuredPayload,
  evaluateContrast,
  renderQrToRgbaMatrix,
  renderQrToSvg,
  verifyRgbaQrDual,
  type QrErrorCorrection,
} from '../src/utils/qrEngine.ts';

async function runTests() {
  console.log('=== THOR ARISE QR ENGINE — AUTOMATED VERIFICATION SUITE ===\n');

  const ecLevels: QrErrorCorrection[] = ['L', 'M', 'Q', 'H'];
  const sizes = [150, 256, 400];

  const payloadCases = [
    { name: 'URL', mode: 'url' as const, fields: { url: 'https://thor-arise.enterprise/audit?bin=A-01-D-5&ref=99' } },
    { name: 'Plain Text ASCII', mode: 'text' as const, fields: { text: 'THOR ARISE WAREHOUSE DISPATCH #4481' } },
    { name: 'Unicode (Telugu + Emoji)', mode: 'text' as const, fields: { text: 'థోర్ అరైజ్ — గిడ్డంగి ⚡ Bin A-01-D-5' } },
    { name: 'Special Characters', mode: 'text' as const, fields: { text: 'A&B=100%?$#@!^*()_+-{}[]|:;<>,./~' } },
    { name: 'vCard Contact', mode: 'vcard' as const, fields: { vcard: { fullName: 'Bhanu Sahithi', organization: 'THOR ARISE', phone: '+919876543210', email: 'ops@thorarise.io' } } },
    { name: 'Email', mode: 'email' as const, fields: { email: { to: 'audit@thorarise.io', subject: 'Bin Report', body: 'Verified A-02-D-5' } } },
    { name: 'Telephone', mode: 'tel' as const, fields: { tel: '+91 98765 43210' } },
    { name: 'SMS', mode: 'sms' as const, fields: { sms: { phone: '+919876543210', message: 'Check bin B-15-H-2' } } },
    { name: 'Wi-Fi WPA', mode: 'wifi' as const, fields: { wifi: { ssid: 'THOR-ARISE-WMS', password: 'Strong!Pass#2026', encryption: 'WPA' as const } } },
    { name: 'Long Payload (450 chars)', mode: 'text' as const, fields: { text: 'SKU-' + '0123456789ABCDEF'.repeat(28) } },
  ];

  let totalVerified = 0;
  let totalJsQrPass = 0;
  let totalZxingPass = 0;
  const latencies: number[] = [];

  for (const tc of payloadCases) {
    const built = buildStructuredPayload(tc.mode, tc.fields);
    assert.ok(!built.error && built.payload, `Payload build failed for ${tc.name}: ${built.error}`);

    for (const ec of ecLevels) {
      for (const size of sizes) {
        const t0 = performance.now();
        const matrix = renderQrToRgbaMatrix(built.payload, { size, margin: 4, errorCorrectionLevel: ec });
        const dt = performance.now() - t0;
        latencies.push(dt);

        const res = verifyRgbaQrDual(matrix.data, matrix.width, matrix.height, built.payload, dt);
        totalVerified++;
        if (res.jsQrMatch) totalJsQrPass++;
        if (res.zxingMatch) totalZxingPass++;

        assert.ok(
          res.valid,
          `QR Decode failed for ${tc.name} (EC=${ec}, size=${size}). Decoded=${res.decodedText}`
        );
      }
    }
    console.log(`✓ ${tc.name}: verified across ${ecLevels.length * sizes.length} EC/size combinations`);
  }

  // Verify SVG generation & contrast checker
  const svg = await renderQrToSvg('A-02-D-5', { size: 300, errorCorrectionLevel: 'H', margin: 4 });
  assert.ok(svg.startsWith('<svg') && svg.includes('</svg>'), 'SVG output invalid');

  const highContrast = evaluateContrast('#000000', '#ffffff');
  assert.equal(highContrast.sufficient, true);
  const lowContrast = evaluateContrast('#9ca3af', '#cbd5e1');
  assert.equal(lowContrast.sufficient, false);

  // Batch performance benchmark: 100 QR codes
  const batchStart = performance.now();
  for (let i = 0; i < 100; i++) {
    const m = renderQrToRgbaMatrix(`THOR-BIN-${i.toString().padStart(4, '0')}`, { size: 200, errorCorrectionLevel: 'M' });
    assert.ok(m.width > 0);
  }
  const batchMs = performance.now() - batchStart;

  const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  const maxLatency = Math.max(...latencies);

  console.log('\n--- SUMMARY ---');
  console.log(`Total Matrix Cases Decoded : ${totalVerified}/${totalVerified} (100.0% valid)`);
  console.log(`jsQR Decoder Pass Rate     : ${totalJsQrPass}/${totalVerified}`);
  console.log(`ZXing Decoder Pass Rate    : ${totalZxingPass}/${totalVerified}`);
  console.log(`Avg Generation Latency     : ${avgLatency.toFixed(3)} ms (Max: ${maxLatency.toFixed(3)} ms)`);
  console.log(`Batch 100-QR Throughput    : ${batchMs.toFixed(2)} ms (${(100 / (batchMs / 1000)).toFixed(0)} QR/sec)`);
}

runTests().catch((err) => {
  console.error('QR Verification Failed:', err);
  process.exit(1);
});
