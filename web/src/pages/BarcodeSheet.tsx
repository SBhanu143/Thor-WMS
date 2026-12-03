import React, { useState, useRef, useEffect, useMemo } from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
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
import { verifyBarcodeValue } from '../utils/barcodeVerifier';
import { useHammerPet } from '../context/HammerPetContext';
import { recordBarcodeTelemetry } from '../utils/telemetry';

type BarcodeSymbology = 'CODE128' | 'CODE39' | 'EAN13' | 'UPC' | 'ITF14';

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

const PreviewBarcode: React.FC<{ value: string; format: BarcodeSymbology }> = React.memo(({ value, format }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawErr, setDrawErr] = useState(false);

  useEffect(() => {
    setDrawErr(false);
    if (canvasRef.current) {
      try {
        JsBarcode(canvasRef.current, value, {
          format,
          displayValue: false,
          width: 1.5,
          height: 40,
          margin: 0,
        });
      } catch {
        setDrawErr(true);
      }
    }
  }, [value, format]);

  if (drawErr) {
    return (
      <div style={{ fontSize: '9px', color: '#dc2626', fontWeight: 700, padding: '6px 0' }}>
        Invalid {format}
      </div>
    );
  }
  return <canvas ref={canvasRef} style={{ width: '100%', height: '36px' }} />;
});

const PreviewQR: React.FC<{ value: string }> = React.memo(({ value }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvasRef.current && value) {
      QRCode.toCanvas(canvasRef.current, value, {
        width: 120,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#ffffff' },
      }).catch((e) => console.error('Local QR draw error:', e));
    }
  }, [value]);

  return <canvas ref={canvasRef} style={{ width: '44px', height: '44px' }} />;
});

export const BarcodeSheet: React.FC = () => {
  const { triggerPetReaction } = useHammerPet();
  const [inputText, setInputText] = useState<string>('');
  const [labelMode, setLabelMode] = useState<'barcode' | 'qr' | 'both'>('barcode');
  const [symbology, setSymbology] = useState<BarcodeSymbology>('CODE128');
  const [includeBrandHeader, setIncludeBrandHeader] = useState<boolean>(false);
  const [showText, setShowText] = useState<boolean>(true);
  const [dragOver, setDragOver] = useState(false);
  const [activePagePreview, setActivePagePreview] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Deduplicate & preserve order cleanly via useMemo
  const labels = useMemo(() => {
    const rawLines = inputText.split(/[\n\r\t,]+/);
    const cleaned = rawLines.map(line => line.trim()).filter(Boolean);
    return Array.from(new Set(cleaned));
  }, [inputText]);

  const invalidEntries = useMemo(() => {
    if (labelMode === 'qr') return [];
    return labels
      .map(val => ({ val, err: validateBarcodeValue(val, symbology) }))
      .filter(x => x.err !== null);
  }, [labels, labelMode, symbology]);

  const decodeVerification = useMemo(() => {
    if (labels.length === 0 || labelMode === 'qr') {
      return { checked: 0, passed: 0, failed: 0 };
    }
    const sample = labels.slice(0, 30);
    let passed = 0;
    let failed = 0;
    for (const val of sample) {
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
    if (e.target.files && e.target.files.length > 0) parseFile(e.target.files[0]);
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
  };

  const getBarcodeBase64 = (val: string): string => {
    const canvas = document.createElement('canvas');
    try {
      JsBarcode(canvas, val, {
        format: symbology,
        displayValue: false,
        width: 2.4,
        height: 70,
        margin: 0,
      });
      return canvas.toDataURL('image/png');
    } catch {
      return '';
    }
  };

  const getQrBase64 = async (val: string): Promise<string> => {
    try {
      return await QRCode.toDataURL(val, {
        width: 180,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#ffffff' },
      });
    } catch {
      return '';
    }
  };

  // Generate High-Resolution A4 PDF (preserved 3 columns x 10 rows layout)
  const handleDownloadPdf = async () => {
    if (labels.length === 0) return;

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const labelsPerPage = 30;
    const marginLeft = 10;
    const marginTop = 12;
    const gapX = 4;
    const gapY = 3;
    const labelWidth = 61;
    const labelHeight = 25;

    for (let p = 0; p < totalPages; p++) {
      if (p > 0) doc.addPage();
      const start = p * labelsPerPage;
      const end = Math.min(start + labelsPerPage, labels.length);

      for (let i = start; i < end; i++) {
        const idxOnPage = i - start;
        const col = idxOnPage % 3;
        const row = Math.floor(idxOnPage / 3);
        const x = marginLeft + col * (labelWidth + gapX);
        const y = marginTop + row * (labelHeight + gapY);
        const val = labels[i];

        doc.setDrawColor(220, 226, 234);
        doc.setLineWidth(0.15);
        doc.rect(x, y, labelWidth, labelHeight);

        if (includeBrandHeader) {
          doc.setFont('Helvetica', 'bold');
          doc.setFontSize(5);
          doc.setTextColor(90, 90, 90);
          doc.text('THOR ARISE', x + 30.5, y + 2.8, { align: 'center' });
        }

        const topOffset = includeBrandHeader ? 3.5 : 2;
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(0, 0, 0);

        if (labelMode === 'qr') {
          const qrData = await getQrBase64(val);
          if (qrData) doc.addImage(qrData, 'PNG', x + 22, y + topOffset, 17, 17);
          if (showText) doc.text(val, x + 30.5, y + 23, { align: 'center' });
        } else if (labelMode === 'barcode') {
          const barcodeData = getBarcodeBase64(val);
          if (barcodeData) doc.addImage(barcodeData, 'PNG', x + 3.5, y + topOffset + 0.5, 54, 14.5);
          if (showText) doc.text(val, x + 30.5, y + 22.5, { align: 'center' });
        } else if (labelMode === 'both') {
          const qrData = await getQrBase64(val);
          const barcodeData = getBarcodeBase64(val);
          if (qrData) doc.addImage(qrData, 'PNG', x + 2.5, y + topOffset + 1, 14, 14);
          if (barcodeData) doc.addImage(barcodeData, 'PNG', x + 18.5, y + topOffset + 1, 40, 14);
          if (showText) doc.text(val, x + 30.5, y + 22.5, { align: 'center' });
        }
      }
    }
    doc.save(`thor-arise-barcodesheet-${Date.now()}.pdf`);
    const allOk = invalidEntries.length === 0 && decodeVerification.failed === 0;
    recordBarcodeTelemetry(labels.length, labelMode === 'qr' ? 'QR Sheet' : symbology, allOk);
    triggerPetReaction(allOk ? 'success' : 'error');
  };

  // High-resolution PNG sheet export (300 DPI equivalent canvas for current page)
  const handleDownloadSheetPng = async () => {
    if (labels.length === 0) return;
    const pageLabels = labels.slice(activePagePreview * 30, (activePagePreview + 1) * 30);
    const canvas = document.createElement('canvas');
    // 210mm x 297mm scaled at 8 px/mm = 1680 x 2376
    const scale = 8;
    canvas.width = 210 * scale;
    canvas.height = 297 * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < pageLabels.length; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = (10 + col * 65) * scale;
      const y = (12 + row * 28) * scale;
      const w = 61 * scale;
      const h = 25 * scale;
      const val = pageLabels[i];

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, h);

      if (labelMode === 'qr' || labelMode === 'both') {
        const qrUrl = await getQrBase64(val);
        if (qrUrl) {
          await new Promise<void>((res) => {
            const img = new Image();
            img.onload = () => {
              if (labelMode === 'qr') ctx.drawImage(img, x + 22 * scale, y + 2 * scale, 17 * scale, 17 * scale);
              else ctx.drawImage(img, x + 2.5 * scale, y + 3.5 * scale, 14 * scale, 14 * scale);
              res();
            };
            img.src = qrUrl;
          });
        }
      }
      if (labelMode === 'barcode' || labelMode === 'both') {
        const bcUrl = getBarcodeBase64(val);
        if (bcUrl) {
          await new Promise<void>((res) => {
            const img = new Image();
            img.onload = () => {
              if (labelMode === 'barcode') ctx.drawImage(img, x + 3.5 * scale, y + 2.5 * scale, 54 * scale, 15 * scale);
              else ctx.drawImage(img, x + 18.5 * scale, y + 3.5 * scale, 40 * scale, 14 * scale);
              res();
            };
            img.src = bcUrl;
          });
        }
      }
      if (showText) {
        ctx.fillStyle = '#000000';
        ctx.font = `bold ${2.8 * scale}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(val, x + w / 2, y + 22.5 * scale);
      }
    }

    const link = document.createElement('a');
    link.download = `thor-arise-sheet-p${activePagePreview + 1}-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    const allOk = invalidEntries.length === 0 && decodeVerification.failed === 0;
    recordBarcodeTelemetry(pageLabels.length, labelMode === 'qr' ? 'QR Sheet PNG' : `${symbology} PNG`, allOk);
    triggerPetReaction(allOk ? 'success' : 'error');
  };

  // Vector SVG A4 sheet export (current preview page)
  const handleDownloadSheetSvg = async () => {
    if (labels.length === 0) return;
    const pageLabels = labels.slice(activePagePreview * 30, (activePagePreview + 1) * 30);
    const parts: string[] = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297">`,
      `<rect width="210" height="297" fill="#ffffff" />`,
    ];

    const xmlNS = 'http://www.w3.org/2000/svg';
    const doc = document.implementation.createDocument(xmlNS, 'svg', null);

    for (let i = 0; i < pageLabels.length; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 10 + col * 65;
      const y = 12 + row * 28;
      const val = pageLabels[i];

      parts.push(`<rect x="${x}" y="${y}" width="61" height="25" rx="0.8" fill="none" stroke="#cbd5e1" stroke-width="0.25" />`);

      if (labelMode === 'qr' || labelMode === 'both') {
        try {
          const qrSvg = await QRCode.toString(val, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
          const inner = qrSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
          const vbMatch = qrSvg.match(/viewBox="0 0 (\d+) (\d+)"/);
          const vb = vbMatch ? `${vbMatch[1]} ${vbMatch[2]}` : '29 29';
          if (labelMode === 'qr') {
            parts.push(`<svg x="${x + 22}" y="${y + 2}" width="17" height="17" viewBox="0 0 ${vb}">${inner}</svg>`);
          } else {
            parts.push(`<svg x="${x + 2.5}" y="${y + 3.5}" width="14" height="14" viewBox="0 0 ${vb}">${inner}</svg>`);
          }
        } catch {}
      }

      if (labelMode === 'barcode' || labelMode === 'both') {
        try {
          const svgNode = doc.createElementNS(xmlNS, 'svg');
          JsBarcode(svgNode, val, { format: symbology, displayValue: false, width: 1.5, height: 40, margin: 0, xmlDocument: doc });
          const inner = new XMLSerializer().serializeToString(svgNode).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
          const wAttr = svgNode.getAttribute('width') || '120';
          const hAttr = svgNode.getAttribute('height') || '40';
          const bx = labelMode === 'barcode' ? x + 3.5 : x + 18.5;
          const bw = labelMode === 'barcode' ? 54 : 40;
          parts.push(`<svg x="${bx}" y="${y + 2.5}" width="${bw}" height="15" viewBox="0 0 ${parseFloat(wAttr)} ${parseFloat(hAttr)}" preserveAspectRatio="none">${inner}</svg>`);
        } catch {}
      }

      if (showText) {
        const escaped = val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        parts.push(`<text x="${x + 30.5}" y="${y + 22.8}" text-anchor="middle" font-family="monospace" font-size="2.7" font-weight="bold" fill="#000000">${escaped}</text>`);
      }
    }

    parts.push('</svg>');
    const blob = new Blob([parts.join('\n')], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `thor-arise-sheet-p${activePagePreview + 1}-${Date.now()}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    const allOk = invalidEntries.length === 0 && decodeVerification.failed === 0;
    recordBarcodeTelemetry(pageLabels.length, labelMode === 'qr' ? 'QR Sheet SVG' : `${symbology} SVG`, allOk);
    triggerPetReaction(allOk ? 'success' : 'error');
  };

  const handlePrint = () => window.print();

  return (
    <div style={{ paddingBottom: '60px' }}>
      {/* HEADER BAR */}
      <div className="flex-between" style={{ marginBottom: '28px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BarcodeIcon size={24} color="var(--accent-gold)" />
            THOR ARISE — Barcode Sheet Generator
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '13.5px', marginTop: '4px' }}>
            3 × 10 A4 batch labels • Multi-symbology validation • PDF, PNG &amp; Vector SVG
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={handleClear}>
            <Trash2 size={15} /> Clear All
          </button>
          <button className="btn btn-outline" onClick={handlePrint} disabled={labels.length === 0}>
            <Printer size={15} /> Print Sheet
          </button>
          <button className="btn btn-outline" onClick={handleDownloadSheetSvg} disabled={labels.length === 0}>
            <FileCode2 size={15} /> Export SVG
          </button>
          <button className="btn btn-outline" onClick={handleDownloadSheetPng} disabled={labels.length === 0}>
            <ImageIcon size={15} /> Export PNG
          </button>
          <button className="btn btn-primary" onClick={handleDownloadPdf} disabled={labels.length === 0}>
            <Download size={15} /> Download A4 PDF
          </button>
        </div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: '340px 1fr', alignItems: 'start', gap: '24px' }}>
        {/* INPUT SETTINGS CARD */}
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
            className={`dropzone ${dragOver ? 'dragover' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: `2px dashed ${dragOver ? 'var(--accent-gold)' : 'var(--border-metallic)'}`,
              borderRadius: 'var(--radius-md)',
              padding: '20px 14px',
              textAlign: 'center',
              cursor: 'pointer',
              background: dragOver ? 'rgba(212, 180, 106, 0.08)' : 'rgba(255,255,255,0.01)',
              transition: 'all 0.2s ease',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <UploadCloud size={24} color="var(--accent-gold)" />
            <span style={{ fontSize: '12px', fontWeight: 600 }}>Drop CSV / TXT or Click to upload</span>
            <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept=".csv,.txt" onChange={handleFileChange} />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Barcode List (newlines, commas, or Excel paste)</label>
            <textarea
              className="form-input mono"
              rows={9}
              style={{ resize: 'vertical', fontSize: '12.5px', lineHeight: 1.55 }}
              placeholder="Paste barcode values (one per line) or upload CSV/TXT..."
              value={inputText}
              onChange={e => setInputText(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Render Layout Mode</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              {[
                { id: 'barcode', label: 'Barcode Only' },
                { id: 'qr', label: 'QR Code Only (Fast Local Canvas)' },
                { id: 'both', label: 'Combined Barcode + QR Code' },
              ].map(m => (
                <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '9px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="radio" checked={labelMode === m.id} onChange={() => setLabelMode(m.id as any)} />
                  <span>{m.label}</span>
                </label>
              ))}
            </div>
          </div>

          {labelMode !== 'qr' && (
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Barcode Symbology</label>
              <select className="form-input" value={symbology} onChange={e => setSymbology(e.target.value as BarcodeSymbology)}>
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
              <input type="checkbox" checked={showText} onChange={e => setShowText(e.target.checked)} />
              <span>Print human-readable text below code</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input type="checkbox" checked={includeBrandHeader} onChange={e => setIncludeBrandHeader(e.target.checked)} />
              <span>Include THOR ARISE header on PDF labels</span>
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
                    ? `All ${labels.length} labels valid for QR`
                    : `Decode verified: ${decodeVerification.passed}/${decodeVerification.checked} (${symbology})`}
                </>
              ) : (
                <>
                  <AlertTriangle size={14} /> {invalidEntries.length} value(s) incompatible with {symbology}
                </>
              )}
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

        {/* PREVIEW CONTAINER */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="flex-between" style={{ flexWrap: 'wrap' }}>
            <h4 style={{ margin: 0, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>
              A4 Sheet Preview (3 × 10 Grid)
            </h4>
            {totalPages > 1 && (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                {Array.from({ length: totalPages }).map((_, idx) => (
                  <button
                    key={idx}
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
              Paste barcode values (one per line) or upload a CSV/TXT file to preview 30-up A4 sheets.
            </div>
          ) : (
            <div style={{ overflowX: 'auto', width: '100%' }}>
              <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px', fontWeight: 600 }}>
                  Page {activePagePreview + 1} of {totalPages}
                </div>
                <div
                  style={{
                    background: '#ffffff',
                    color: '#000000',
                    width: '210mm',
                    height: '297mm',
                    padding: '12mm 10mm',
                    boxShadow: '0 14px 44px rgba(0,0,0,0.55)',
                    margin: '0 auto',
                    boxSizing: 'border-box',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gridTemplateRows: 'repeat(10, 1fr)',
                    gap: '3mm 4mm',
                  }}
                >
                  {labels.slice(activePagePreview * 30, (activePagePreview + 1) * 30).map((val, idx) => (
                    <div
                      key={`${val}-${idx}`}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: '4px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '6px',
                        boxSizing: 'border-box',
                        height: '25mm',
                      }}
                    >
                      {labelMode === 'qr' && <PreviewQR value={val} />}
                      {labelMode === 'barcode' && (
                        <div style={{ width: '100%' }}>
                          <PreviewBarcode value={val} format={symbology} />
                        </div>
                      )}
                      {labelMode === 'both' && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '4px' }}>
                          <PreviewQR value={val} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <PreviewBarcode value={val} format={symbology} />
                          </div>
                        </div>
                      )}
                      {showText && (
                        <div
                          style={{
                            fontSize: '8px',
                            fontWeight: 'bold',
                            fontFamily: 'monospace',
                            marginTop: '3px',
                            letterSpacing: '0.05em',
                            wordBreak: 'break-all',
                            textAlign: 'center',
                            lineHeight: 1.1,
                          }}
                        >
                          {val}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PRINT-ONLY CSS CONTAINER */}
      <div id="printable-barcode-sheet" className="print-only">
        {labels.map((val, idx) => (
          <div key={idx} className="print-label-item">
            {labelMode === 'qr' && <PreviewQR value={val} />}
            {labelMode === 'barcode' && <PreviewBarcode value={val} format={symbology} />}
            {labelMode === 'both' && (
              <div style={{ display: 'flex', alignItems: 'center', width: '100%' }}>
                <PreviewQR value={val} />
                <PreviewBarcode value={val} format={symbology} />
              </div>
            )}
            {showText && <div className="print-label-text">{val}</div>}
          </div>
        ))}
      </div>
    </div>
  );
};
export default BarcodeSheet;
