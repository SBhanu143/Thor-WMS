import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { verifyBarcodeValue, type BarcodeSymbology } from '../src/utils/barcodeVerifier.ts';

function runTests() {
  console.log('=== THOR ARISE BARCODE ENGINE — AUTOMATED VERIFICATION SUITE ===\n');

  const cases: Array<{ name: string; symbology: BarcodeSymbology; value: string }> = [
    { name: 'CODE128 Alphanumeric SKU', symbology: 'CODE128', value: 'THOR-SKU-89014' },
    { name: 'CODE128 Numeric Batch', symbology: 'CODE128', value: '890123456789' },
    { name: 'CODE39 Uppercase Asset', symbology: 'CODE39', value: 'ARISE-0429' },
    { name: 'EAN-13 (12 digits auto check)', symbology: 'EAN13', value: '890123456789' },
    { name: 'UPC-A (11 digits auto check)', symbology: 'UPC', value: '01234567890' },
    { name: 'ITF-14 Carton Code', symbology: 'ITF14', value: '10012345678902' },
  ];

  const latencies: number[] = [];
  for (const tc of cases) {
    const t0 = performance.now();
    const res = verifyBarcodeValue(tc.value, tc.symbology);
    const dt = performance.now() - t0;
    latencies.push(dt);
    assert.ok(
      res.valid,
      `Barcode verification failed for ${tc.name} (${tc.symbology}): decoded=${res.decodedText}, error=${res.error}`
    );
    console.log(`✓ ${tc.name} (${tc.symbology}) -> decoded "${res.decodedText}" in ${dt.toFixed(2)} ms`);
  }

  // Batch 100 CODE128 verifications
  const batchStart = performance.now();
  for (let i = 0; i < 100; i++) {
    const res = verifyBarcodeValue(`ARISE-${i.toString().padStart(5, '0')}`, 'CODE128');
    assert.ok(res.valid);
  }
  const batchMs = performance.now() - batchStart;
  const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;

  console.log('\n--- SUMMARY ---');
  console.log(`Verified Symbology Cases : ${cases.length}/${cases.length} passed`);
  console.log(`Avg Verify Latency       : ${avg.toFixed(2)} ms`);
  console.log(`Batch 100-Label Verify   : ${batchMs.toFixed(2)} ms`);
}

runTests();
