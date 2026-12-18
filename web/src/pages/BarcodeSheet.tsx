import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Download,
  Trash2,
  Printer,
  UploadCloud,
  AlertTriangle,
  CheckCircle2,
  Image as ImageIcon,
  Barcode as BarcodeIcon,
  FileCode2,
} from 'lucide-react';
import { verifyBarcodeValue, type BarcodeSymbology } from '../utils/barcodeVerifier';
import {
  buildA4PageSvgMarkup,
  buildA4PdfDocument,
  buildQrMatrix,
  renderA4PageToCanvas,
  type SheetLabelMode,
  type SheetLayoutConfig,
} from '../utils/labelSheetEngine';
import { useHammerPet } from '../context/HammerPetContext';
import { recordBarcodeTelemetry } from '../utils/telemetry';

function validateBarcodeValue(value: string, format: BarcodeSymbology): string | null {
  switch (format) {
    case 'CODE128':
      return /^[\x20-\x7E]+$/.test(value) ? null : 'CODE128 accepts standard ASCII characters.';
    case 'CODE39':
      return /^[0-9A-Z\-. $/+%]+$/.test(value.toUpperCase())
        ? null
        : 'CODE39 accepts A-Z, 0-9, space, and -.$/+%';
    case 'EAN13':
      return /^\d{12,13}$/.test(value) ? null : 'EAN-13 requires 12 or 13 numeric digits.';
    case 'UPC':
      return /^\d{11,12}$/.test(value) ? null : 'UPC-A requires 11 or 12 numeric digits.';
    case 'ITF14':
      return /^\d{13,14}$/.test(value) ? null : 'ITF-14 requires 13 or 14 numeric digits.';
  }
}

export const BarcodeSheet: React.FC = () => {
  const { triggerPetReaction } = useHammerPet();
  const [inputText, setInputText] = useState<string>('');
  const [labelMode, setLabelMode] = useState<SheetLabelMode>('barcode');
  const [symbology, setSymbology] = useState<BarcodeSymbology>('CODE128');
  const [includeBrandHeader, setIncludeBrandHeader] = useState<boolean>(true);
  const [showText, setShowText] = useState<boolean>(true);
  const [dragOver, setDragOver] = useState(false);
  const [activePagePreview, setActivePagePreview] = useState<number>(0);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Deduplicate & preserve input order across newlines, tabs, and commas (large batch safe)
  const labels = useMemo(() => {
    const rawLines = inputText.split(/[\n\r\t,]+/);
    const cleaned = rawLines.map((line) => line.trim()).filter(Boolean);
    return Array.from(new Set(cleaned));
  }, [inputText]);

  const invalidEntries = useMemo(() => {
    if (labelMode === 'qr') {
      return labels
        .map((val) => ({ val, err: buildQrMatrix(val, 'M') ? null : 'Value exceeds QR capacity' }))
        .filter((x) => x.err !== null);
    }
    return labels
      .map((val) => ({ val, err: validateBarcodeValue(val, symbology) }))
      .filter((x) => x.err !== null);
  }, [labels, labelMode, symbology]);

  const decodeVerification = useMemo(() => {
    if (labels.length === 0) {
      return { checked: 0, passed: 0, failed: 0 };
    }
    const sample = labels.slice(0, 60);
    let passed = 0;
    let failed = 0;
    for (const val of sample) {
      if (labelMode === 'qr') {
        if (buildQrMatrix(val, 'M')) passed++;
        else failed++;
        continue;
      }
      if (validateBarcodeValue(val, symbology) !== null) {
        failed++;
        continue;
      }
      const res = verifyBarcodeValue(val, symbology);
      if (res.valid) passed++;
      else failed++;
    }
    return { checked: sample.length, passed, failed };
  }, [labels, labelMode, symbology]);

  const totalPages = Math.ceil(labels.length / 30);

  useEffect(() => {
    if (activePagePreview >= totalPages && totalPages > 0) {
      setActivePagePreview(0);
    }
  }, [totalPages, activePagePreview]);

  const layoutConfig: SheetLayoutConfig = useMemo(
    () => ({
      labelMode,
      symbology,
      showText,
      includeBrandHeader,
      brandHeading: 'THOR CREATIONS WMS',
    }),
    [labelMode, symbology, showText, includeBrandHeader]
  );

  // Page chunks for multi-page print & preview
  const pageChunks = useMemo(() => {
    const chunks: string[][] = [];
    for (let i = 0; i < labels.length; i += 30) {
      chunks.push(labels.slice(i, i + 30));
    }
    return chunks;
  }, [labels]);

  const currentPageLabels = useMemo(
    () => pageChunks[activePagePreview] ?? [],
    [pageChunks, activePagePreview]
  );

  const previewSvgMarkup = useMemo(() => {
    if (currentPageLabels.length === 0) return '';
    return buildA4PageSvgMarkup(currentPageLabels, layoutConfig, { standalone: false });
  }, [currentPageLabels, layoutConfig]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => setDragOver(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) parseFile(e.dataTransfer.files[0]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      parseFile(e.target.files[0]);
      e.target.value = '';
    }
  };

  const parseFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) setInputText(text);
    };
    reader.readAsText(file);
  };

  const handleClear = () => {
    setInputText('');
    setActivePagePreview(0);
    setExportStatus(null);
  };

  // Pure-Vector A4 PDF Export (exact 1:1 coordinate parity with A4 Preview)
  const handleDownloadPdf = () => {
    if (labels.length === 0) return;
    setExportStatus('Building vector A4 PDF...');
    const doc = buildA4PdfDocument(labels, layoutConfig);
    doc.save(`thor-arise-barcodesheet-${Date.now()}.pdf`);
    const allOk = invalidEntries.length === 0 && decodeVerification.failed === 0;
    recordBarcodeTelemetry(labels.length, labelMode === 'qr' ? 'QR Sheet' : symbology, allOk);
    triggerPetReaction(allOk ? 'success' : 'error');
    setExportStatus(`Exported ${totalPages} page(s) • ${labels.length} label(s) to PDF`);
  };

  // High-resolution PNG sheet export (current preview page, synchronous 10 px/mm = 2100x2970)
  const handleDownloadSheetPng = () => {
    if (currentPageLabels.length === 0) return;
    const canvas = renderA4PageToCanvas(currentPageLabels, layoutConfig, 10);
    const link = document.createElement('a');
    link.download = `thor-arise-sheet-p${activePagePreview + 1}-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    const allOk = invalidEntries.length === 0 && decodeVerification.failed === 0;
    recordBarcodeTelemetry(
      currentPageLabels.length,
      labelMode === 'qr' ? 'QR Sheet PNG' : `${symbology} PNG`,
      allOk
    );
    triggerPetReaction(allOk ? 'success' : 'error');
    setExportStatus(`Exported Page ${activePagePreview + 1} (${currentPageLabels.length} labels) to PNG`);
  };

  // Pure-Vector SVG A4 sheet export (current preview page)
  const handleDownloadSheetSvg = () => {
    if (currentPageLabels.length === 0) return;
    const svg = buildA4PageSvgMarkup(currentPageLabels, layoutConfig, { standalone: true });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `thor-arise-sheet-p${activePagePreview + 1}-${Date.now()}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    const allOk = invalidEntries.length === 0 && decodeVerification.failed === 0;
    recordBarcodeTelemetry(
      currentPageLabels.length,
      labelMode === 'qr' ? 'QR Sheet SVG' : `${symbology} SVG`,
      allOk
    );
    triggerPetReaction(allOk ? 'success' : 'error');
    setExportStatus(`Exported Page ${activePagePreview + 1} (${currentPageLabels.length} labels) to SVG`);
  };

  const handlePrint = () => {
    if (labels.length === 0) return;
    window.print();
  };

  return (
    <div style={{ paddingBottom: '60px' }}>
      {/* HEADER BAR */}
      <div className="flex-between" style={{ marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BarcodeIcon size={24} color="var(--accent-gold)" />
            THOR ARISE — Barcode Sheet Generator
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '13.5px', marginTop: '4px' }}>
            3 × 10 A4 batch labels • Synchronized Preview, Vector PDF, PNG, SVG &amp; Print
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={handleClear}>
            <Trash2 size={15} /> Clear All
          </button>
          <button type="button" className="btn btn-outline" onClick={handlePrint} disabled={labels.length === 0}>
            <Printer size={15} /> Print Sheet
          </button>
          <button type="button" className="btn btn-outline" onClick={handleDownloadSheetSvg} disabled={labels.length === 0}>
            <FileCode2 size={15} /> Export SVG
          </button>
          <button type="button" className="btn btn-outline" onClick={handleDownloadSheetPng} disabled={labels.length === 0}>
            <ImageIcon size={15} /> Export PNG
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDownloadPdf} disabled={labels.length === 0}>
            <Download size={15} /> Download A4 PDF
          </button>
        </div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: '360px 1fr', alignItems: 'start', gap: '24px' }}>
        {/* INPUT SETTINGS CARD */}
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            className={`dropzone ${dragOver ? 'dragover' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: `2px dashed ${dragOver ? 'var(--accent-gold)' : 'var(--border-metallic)'}`,
              borderRadius: 'var(--radius-md)',
              padding: '18px 14px',
              textAlign: 'center',
              cursor: 'pointer',
              background: dragOver ? 'rgba(212, 180, 106, 0.08)' : 'rgba(255,255,255,0.01)',
              transition: 'all 0.2s ease',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <UploadCloud size={22} color="var(--accent-gold)" />
            <span style={{ fontSize: '12px', fontWeight: 600 }}>Drop CSV / TXT or Click to upload</span>
            <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept=".csv,.txt" onChange={handleFileChange} />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <div className="flex-between" style={{ marginBottom: '6px' }}>
              <label htmlFor="barcode-list-input" className="form-label" style={{ margin: 0 }}>
                Barcode List (newlines, commas, or Excel paste)
              </label>
              {labels.length > 0 && (
                <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-gold)' }}>
                  {labels.length} unique
                </span>
              )}
            </div>
            <textarea
              id="barcode-list-input"
              className="form-input mono"
              rows={11}
              style={{
                resize: 'vertical',
                minHeight: '220px',
                fontSize: '12.5px',
                lineHeight: 1.55,
                padding: '11px 12px',
              }}
              placeholder={'Paste barcode or bin values (one per line or comma-separated):\nA-01-B-2\nA-01-B-3\nTHOR-ITEM-1001'}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Render Layout Mode</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              {[
                { id: 'barcode', label: 'Barcode Only' },
                { id: 'qr', label: 'QR Code Only (Synchronized Vector)' },
                { id: 'both', label: 'Combined Barcode + QR Code' },
              ].map((m) => (
                <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '9px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="radio" checked={labelMode === m.id} onChange={() => setLabelMode(m.id as SheetLabelMode)} />
                  <span>{m.label}</span>
                </label>
              ))}
            </div>
          </div>

          {labelMode !== 'qr' && (
            <div className="form-group" style={{ margin: 0 }}>
              <label htmlFor="symbology-select" className="form-label">Barcode Symbology</label>
              <select
                id="symbology-select"
                className="form-input"
                value={symbology}
                onChange={(e) => setSymbology(e.target.value as BarcodeSymbology)}
              >
                <option value="CODE128">CODE 128 (Alphanumeric WMS Standard)</option>
                <option value="CODE39">CODE 39 (Industrial Uppercase)</option>
                <option value="EAN13">EAN-13 (12–13 Digits Retail)</option>
                <option value="UPC">UPC-A (11–12 Digits)</option>
                <option value="ITF14">ITF-14 (14 Digits Carton/Case)</option>
              </select>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12.5px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} />
              <span>Print human-readable text below code</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeBrandHeader}
                onChange={(e) => setIncludeBrandHeader(e.target.checked)}
              />
              <span>Include THOR CREATIONS WMS header on labels</span>
            </label>
          </div>

          {/* VALIDATION STATUS */}
          {labels.length > 0 && (
            <div
              className={`badge ${invalidEntries.length === 0 && decodeVerification.failed === 0 ? 'badge-success' : 'badge-warning'}`}
              style={{ width: '100%', justifyContent: 'flex-start', borderRadius: 'var(--radius-sm)', padding: '9px 12px', textTransform: 'none' }}
            >
              {invalidEntries.length === 0 ? (
                <>
                  <CheckCircle2 size={14} />{' '}
                  {labelMode === 'qr'
                    ? `QR Matrix Verified: ${decodeVerification.passed}/${decodeVerification.checked}`
                    : `Decode verified: ${decodeVerification.passed}/${decodeVerification.checked} (${symbology})`}
                </>
              ) : (
                <>
                  <AlertTriangle size={14} /> {invalidEntries.length} value(s) incompatible with {labelMode === 'qr' ? 'QR' : symbology}
                </>
              )}
            </div>
          )}

          {exportStatus && (
            <div style={{ fontSize: '11.5px', color: 'var(--accent-gold)', fontWeight: 600 }}>
              {exportStatus}
            </div>
          )}

          {/* STATS */}
          <div
            style={{
              background: 'rgba(255,255,255,0.02)',
              padding: '12px 14px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-subtle)',
              fontSize: '13px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Unique Labels:</span>
              <span style={{ fontWeight: 700, color: 'var(--accent-gold)' }}>{labels.length}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Total A4 Pages (3×10):</span>
              <span style={{ fontWeight: 700 }}>{totalPages}</span>
            </div>
          </div>
        </div>

        {/* SYNCHRONIZED A4 VECTOR PREVIEW CONTAINER */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <h4 style={{ margin: 0, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>
              A4 Sheet Preview (3 × 10 Grid)
            </h4>
            {totalPages > 1 && (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                {Array.from({ length: totalPages }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`btn ${activePagePreview === idx ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '4px 10px', fontSize: '11px' }}
                    onClick={() => setActivePagePreview(idx)}
                  >
                    Page {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          {labels.length === 0 ? (
            <div className="glass-card" style={{ padding: '64px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
              Paste barcode or bin values (one per line or comma-separated) or upload a CSV/TXT file to preview 30-up A4 sheets.
            </div>
          ) : (
            <div style={{ overflowX: 'auto', width: '100%' }}>
              <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px', fontWeight: 600 }}>
                  Page {activePagePreview + 1} of {totalPages} • Showing {currentPageLabels.length} label(s)
                </div>
                <div
                  style={{
                    background: '#ffffff',
                    width: 'min(210mm, 100%)',
                    aspectRatio: '210 / 297',
                    boxShadow: '0 14px 44px rgba(0,0,0,0.55)',
                    margin: '0 auto',
                    borderRadius: '4px',
                    overflow: 'hidden',
                  }}
                  dangerouslySetInnerHTML={{ __html: previewSvgMarkup }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PRINT-ONLY MULTI-PAGE VECTOR A4 CONTAINER */}
      <div id="printable-barcode-sheet" className="print-only">
        {pageChunks.map((chunk, pageIdx) => (
          <div
            key={`print-page-${pageIdx}`}
            className="print-a4-page"
            dangerouslySetInnerHTML={{
              __html: buildA4PageSvgMarkup(chunk, layoutConfig, { standalone: false }),
            }}
          />
        ))}
      </div>
    </div>
  );
};
export default BarcodeSheet;
