import React, { useRef, useState } from 'react';
import { Copy, Printer, Download, Share2, Check } from 'lucide-react';

interface ResultCardProps {
  value: string;
  labelTitle: string;
  heading?: string;
  isDefaultPreview?: boolean;
  children?: React.ReactNode;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const ResultCard: React.FC<ResultCardProps> = ({
  value,
  labelTitle,
  heading = 'THOR CREATIONS WMS',
  isDefaultPreview = false,
  children,
}) => {
  const [copied, setCopied] = useState(false);
  const previewWrapRef = useRef<HTMLDivElement | null>(null);

  const getMediaCanvas = (): HTMLCanvasElement | null => {
    return (previewWrapRef.current?.querySelector('canvas') as HTMLCanvasElement | null) ?? null;
  };

  /** Builds a print-ready high-resolution composite PNG of the full white THOR CREATIONS WMS label card */
  const buildCompositePngDataUrl = (): string | null => {
    const srcCanvas = getMediaCanvas();
    if (!srcCanvas) return null;

    const scale = 2;
    const width = 340 * scale;
    const hasMedia = srcCanvas.width > 0 && srcCanvas.height > 0;
    const aspect = hasMedia ? srcCanvas.height / srcCanvas.width : 1;
    const drawMediaW = Math.min(230 * scale, aspect > 0.7 ? 210 * scale : 260 * scale);
    const drawMediaH = Math.round(drawMediaW * aspect);
    const height = (155 * scale) + drawMediaH;

    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3 * scale;
    ctx.strokeRect(6 * scale, 6 * scale, width - 12 * scale, height - 12 * scale);

    ctx.fillStyle = '#000000';
    ctx.font = `900 ${15 * scale}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(heading, width / 2, 34 * scale);

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.moveTo(22 * scale, 46 * scale);
    ctx.lineTo(width - 22 * scale, 46 * scale);
    ctx.stroke();

    if (hasMedia) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        srcCanvas,
        (width - drawMediaW) / 2,
        62 * scale,
        drawMediaW,
        drawMediaH
      );
    }

    const titleY = 86 * scale + drawMediaH;
    ctx.fillStyle = isDefaultPreview ? '#475569' : '#000000';
    ctx.font = `800 ${12 * scale}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(labelTitle.toUpperCase(), width / 2, titleY);

    const valueY = titleY + 28 * scale;
    const displayValue = isDefaultPreview ? 'Ready to scan or enter a value' : value;
    const clippedValue = displayValue.length > 42 ? `${displayValue.slice(0, 39)}...` : displayValue;
    ctx.fillStyle = isDefaultPreview ? '#64748b' : '#000000';
    ctx.font = isDefaultPreview
      ? `600 ${13 * scale}px Arial, Helvetica, sans-serif`
      : `800 ${displayValue.length > 22 ? 13 * scale : 16 * scale}px monospace`;
    ctx.fillText(clippedValue, width / 2, valueY);

    return out.toDataURL('image/png');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = value;
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {}
      document.body.removeChild(textArea);
    }
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const canvas = getMediaCanvas();
    const mediaHtml = canvas
      ? `<img src="${canvas.toDataURL('image/png')}" style="width: 196px; height: auto; max-width: 100%; display: block; margin: 14px auto; image-rendering: pixelated;" />`
      : '';

    const safeHeading = escapeHtml(heading);
    const safeTitle = escapeHtml(labelTitle.toUpperCase());
    const safeValue = escapeHtml(isDefaultPreview ? 'Ready to scan or enter a value' : value);

    printWindow.document.write(`
      <html>
        <head>
          <title>${safeHeading} - ${safeValue}</title>
          <style>
            @page { margin: 10mm; }
            body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 24px; text-align: center; background: #fff; color: #000; }
            .label { border: 2px solid #000; padding: 20px 22px; width: 290px; margin: 0 auto; border-radius: 10px; background: #fff; text-align: center; box-sizing: border-box; }
            .heading { font-size: 14px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; padding-bottom: 10px; border-bottom: 1.5px solid #000; margin: 0 auto; }
            .label-title { font-size: 11px; font-weight: 800; letter-spacing: 0.07em; text-transform: uppercase; color: #000; margin-top: 8px; }
            .value { font-family: 'Courier New', monospace; font-size: 16px; font-weight: 800; margin-top: 5px; word-break: break-word; color: #000; }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          <div class="label">
            <div class="heading">${safeHeading}</div>
            ${mediaHtml}
            <div class="label-title">${safeTitle}</div>
            <div class="value">${safeValue}</div>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleDownload = () => {
    const dataUrl = buildCompositePngDataUrl() || getMediaCanvas()?.toDataURL('image/png');
    if (!dataUrl) return;
    const safeSlug = value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'label';
    const link = document.createElement('a');
    link.download = `thor-wms-${safeSlug}.png`;
    link.href = dataUrl;
    link.click();
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${heading}: ${labelTitle}`,
          text: value,
        });
      } catch (err) {
        console.error('Error sharing', err);
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div className="glass-card" style={{ marginTop: '10px', padding: '12px' }}>
      {children ? (
        <div ref={previewWrapRef} className="qr-preview" style={{ marginBottom: '10px' }}>
          <div className="qr-preview-heading">{heading}</div>
          <div className="qr-preview-divider" />
          <div className="qr-preview-media">{children}</div>
          <div className="qr-preview-title">{labelTitle}</div>
          <div
            className="qr-preview-value"
            style={
              isDefaultPreview
                ? { color: '#64748b', fontWeight: 600, fontFamily: 'inherit', fontSize: '12px' }
                : undefined
            }
          >
            {isDefaultPreview ? 'Ready to scan or enter a value' : value}
          </div>
        </div>
      ) : (
        <div style={{ marginBottom: '12px', textAlign: 'center' }}>
          <div className="section-label">{labelTitle}</div>
          <div style={{ fontFamily: 'monospace', fontSize: '14px', fontWeight: 700, wordBreak: 'break-all' }}>{value}</div>
        </div>
      )}

      <div className="btn-row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleCopy}
          disabled={isDefaultPreview}
          style={{ flex: 1 }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
        {children && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleDownload}
            disabled={isDefaultPreview}
            title="Download Label PNG"
          >
            <Download size={13} /> PNG
          </button>
        )}
        <button
          type="button"
          className="btn btn-outline"
          onClick={handlePrint}
          disabled={isDefaultPreview}
          title="Print Label"
        >
          <Printer size={13} /> Print
        </button>
        <button
          type="button"
          className="btn btn-outline"
          onClick={handleShare}
          disabled={isDefaultPreview}
          title="Share"
        >
          <Share2 size={13} /> Share
        </button>
      </div>
    </div>
  );
};
