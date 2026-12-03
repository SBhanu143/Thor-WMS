import React, { useState } from 'react';
import { Copy, Printer, Download, Share2, Check } from 'lucide-react';

interface ResultCardProps {
  value: string;
  type: string;
  isDefaultPreview?: boolean;
  children?: React.ReactNode;
}

export const ResultCard: React.FC<ResultCardProps> = ({ value, type, isDefaultPreview = false, children }) => {
  const [copied, setCopied] = useState(false);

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

    let mediaHtml = '';
    if (children) {
      const canvas = document.querySelector('.qr-preview canvas') as HTMLCanvasElement;
      if (canvas) {
        mediaHtml = `<img src="${canvas.toDataURL('image/png')}" style="max-width: 100%; display: block; margin: 0 auto 10px;" />`;
      }
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>THOR ARISE Label - ${value}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 0; padding: 20px; text-align: center; background: #fff; color: #000; }
            .label { border: 2px solid #000; padding: 20px; display: inline-block; border-radius: 8px; }
            .header { font-size: 12px; font-weight: 900; letter-spacing: 0.1em; text-transform: uppercase; margin-bottom: 15px; border-bottom: 2px solid #000; padding-bottom: 5px; }
            .value { font-family: 'Courier New', monospace; font-size: 22px; font-weight: bold; margin-top: 10px; }
            .type { font-size: 10px; margin-top: 5px; font-weight: bold; }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          <div class="label">
            <div class="header">THOR ARISE</div>
            ${mediaHtml}
            <div class="value">${value}</div>
            <div class="type">${type}</div>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleDownload = () => {
    const canvas = document.querySelector('.qr-preview canvas') as HTMLCanvasElement;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `thor-arise-${type.toLowerCase().replace(/\s+/g, '-')}-${value}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `THOR ARISE: ${type}`,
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
    <div className="glass-card" style={{ marginTop: '12px' }}>
      {children ? (
        <div className="qr-preview" style={{ marginBottom: '12px' }}>
          <div className="qr-preview-header">
            {isDefaultPreview ? 'THOR CREATIONS WMS' : `THOR ARISE • ${type}`}
          </div>
          {children}
          <div
            className="qr-preview-value"
            style={isDefaultPreview ? { color: '#64748b', fontWeight: 600, fontFamily: 'inherit' } : undefined}
          >
            {isDefaultPreview ? 'Ready to scan or enter a value' : value}
          </div>
        </div>
      ) : (
        <div style={{ marginBottom: '12px' }}>
          <div className="section-label">{type}</div>
          <div style={{ fontFamily: 'monospace', fontSize: '14px', fontWeight: 700, wordBreak: 'break-all' }}>{value}</div>
        </div>
      )}

      <div className="btn-row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleCopy}
          style={{ flex: 1 }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
        {children && (
          <button type="button" className="btn btn-outline" onClick={handleDownload} title="Download PNG">
            <Download size={13} /> PNG
          </button>
        )}
        <button type="button" className="btn btn-outline" onClick={handlePrint} title="Print Label">
          <Printer size={13} /> Print
        </button>
        <button type="button" className="btn btn-outline" onClick={handleShare} title="Share">
          <Share2 size={13} /> Share
        </button>
      </div>
    </div>
  );
};
