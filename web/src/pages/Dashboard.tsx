import React, { useState, useEffect, useCallback } from 'react';
import {
  QrCode,
  Barcode,
  CheckCircle2,
  Clock,
  ArrowRight,
  Download,
  Puzzle,
  Eye,
  Volume2,
  VolumeX,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocalization } from '../context/LocalizationContext';
import { useHammerPet } from '../context/HammerPetContext';
import { Hammer3DScene } from '../components/Hammer3DScene';
import { EmptyState } from '../components/EmptyState';
import { getTelemetry, resetTelemetry, type AriseTelemetry } from '../utils/telemetry';
import type { PageId } from '../App';

interface DashboardProps {
  onNavigate?: (page: PageId) => void;
}

export default function Dashboard({ onNavigate }: DashboardProps) {
  const { apiCall } = useAuth();
  const { t } = useLocalization();
  const { petVisible, setPetVisible, soundEnabled, setSoundEnabled, triggerPetReaction } = useHammerPet();

  const [telemetry, setTelemetry] = useState<AriseTelemetry>(() => getTelemetry());
  const [extensionVersion, setExtensionVersion] = useState<string>('1.3.0');
  const [recentBackendScans, setRecentBackendScans] = useState<
    Array<{ id: string; sku: string; scanned_at: string; is_valid: boolean }>
  >([]);

  const syncTelemetry = useCallback(() => {
    setTelemetry(getTelemetry());
  }, []);

  useEffect(() => {
    syncTelemetry();
    const onTelemetryUpdate = () => syncTelemetry();
    window.addEventListener('thor-arise-telemetry', onTelemetryUpdate);
    window.addEventListener('focus', syncTelemetry);

    apiCall('/scan/history?limit=6')
      .then((res) => {
        if (Array.isArray(res?.history)) {
          setRecentBackendScans(res.history);
        }
      })
      .catch(() => {
        // Optional backend sync; frontend telemetry continues independently
      });

    fetch('/downloads/extension-manifest.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((meta) => {
        if (meta?.version) setExtensionVersion(meta.version);
      })
      .catch(() => {
        // Keep default package version
      });

    return () => {
      window.removeEventListener('thor-arise-telemetry', onTelemetryUpdate);
      window.removeEventListener('focus', syncTelemetry);
    };
  }, [apiCall, syncTelemetry]);

  const handleOpenPage = (page: PageId) => {
    triggerPetReaction('surge');
    onNavigate?.(page);
  };

  const handleResetStats = () => {
    resetTelemetry();
    setTelemetry(getTelemetry());
  };

  const avgLatencyMs =
    telemetry.qrGenerated > 0
      ? Number((telemetry.qrTotalLatencyMs / telemetry.qrGenerated).toFixed(2))
      : 0;

  const maxActivityCount = Math.max(
    telemetry.qrGenerated,
    telemetry.barcodeLabelsGenerated,
    telemetry.qrVerified,
    1
  );

  const hasTelemetryActivity =
    telemetry.qrGenerated > 0 ||
    telemetry.barcodeLabelsGenerated > 0 ||
    telemetry.qrVerified > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Hero with Interactive 3D Hammer Pet */}
      <section className="arise-hero">
        <div
          className="arise-hero-grid"
          style={petVisible ? undefined : { gridTemplateColumns: '1fr' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '16px' }}>
            <div>
              <h2
                style={{
                  fontSize: 'clamp(1.6rem, 2.6vw, 2.25rem)',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  color: 'var(--text-primary)',
                  lineHeight: 1.15,
                }}
              >
                THOR ARISE
              </h2>
              <p
                style={{
                  marginTop: '10px',
                  fontSize: '14px',
                  color: 'var(--text-secondary)',
                  maxWidth: '520px',
                  lineHeight: 1.6,
                }}
              >
                Precision Smart QR Studio and A4 Batch Barcode Generation with real-time verification
                and offline-ready exports.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '4px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleOpenPage('qr')}
              >
                <QrCode size={16} />
                Open {t.common.qrGenerator}
                <ArrowRight size={14} />
              </button>

              <button
                type="button"
                className="btn btn-outline"
                onClick={() => handleOpenPage('barcode-sheet')}
              >
                <Barcode size={16} />
                Open {t.common.barcodeSheet}
              </button>
            </div>

            {/* Discreet Pet Audio & Visibility Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSoundEnabled(!soundEnabled)}
              >
                {soundEnabled ? <Volume2 size={14} color="var(--accent-gold)" /> : <VolumeX size={14} />}
                <span>Hammer Audio: {soundEnabled ? 'On' : 'Muted'}</span>
              </button>

              {!petVisible && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setPetVisible(true);
                    triggerPetReaction('awaken');
                  }}
                >
                  <Eye size={14} color="var(--accent-gold)" />
                  <span>Show 3D Hammer</span>
                </button>
              )}
            </div>
          </div>

          {petVisible && (
            <div style={{ minHeight: '280px' }}>
              <Hammer3DScene height={290} allowMinimize />
            </div>
          )}
        </div>
      </section>

      {/* Honest Session Metrics (from actual telemetry) */}
      <section className="kpi-grid" aria-label="Workspace telemetry">
        <div className="kpi-card">
          <div className="flex-between">
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>
              {t.dashboard.totalQrGenerated}
            </span>
            <div className="kpi-icon-wrapper">
              <QrCode size={16} color="var(--accent-gold)" />
            </div>
          </div>
          <div className="kpi-val">
            {telemetry.qrGenerated > 0 ? telemetry.qrGenerated : '—'}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Recorded in local session history</div>
        </div>

        <div className="kpi-card">
          <div className="flex-between">
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>
              {t.dashboard.barcodesGenerated}
            </span>
            <div className="kpi-icon-wrapper">
              <Barcode size={16} color="var(--accent-amber)" />
            </div>
          </div>
          <div className="kpi-val">
            {telemetry.barcodeLabelsGenerated > 0 ? telemetry.barcodeLabelsGenerated : '—'}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Batch labels generated</div>
        </div>

        <div className="kpi-card">
          <div className="flex-between">
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>
              {t.dashboard.verifiedChecks}
            </span>
            <div className="kpi-icon-wrapper">
              <CheckCircle2 size={16} color="var(--accent-emerald)" />
            </div>
          </div>
          <div className="kpi-val">
            {telemetry.qrVerified > 0 ? telemetry.qrVerified : '—'}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Decode passes verified</div>
        </div>

        <div className="kpi-card">
          <div className="flex-between">
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>
              {t.dashboard.avgLatency}
            </span>
            <div className="kpi-icon-wrapper">
              <Clock size={16} color="var(--accent-violet)" />
            </div>
          </div>
          <div className="kpi-val">
            {avgLatencyMs > 0 ? `${avgLatencyMs} ms` : '—'}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Measured QR encode & verify</div>
        </div>
      </section>

      {/* Activity Breakdown & Recent Events */}
      <section className="grid-2">
        <div className="glass-card">
          <div className="flex-between" style={{ marginBottom: '18px' }}>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {t.dashboard.activityTitle}
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Cumulative operations performed across Smart QR Studio and Barcode Generator
              </p>
            </div>
            {hasTelemetryActivity && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleResetStats}
                title="Clear local activity telemetry"
              >
                <RotateCcw size={13} />
                Reset
              </button>
            )}
          </div>

          {hasTelemetryActivity ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingTop: '6px' }}>
              {[
                {
                  label: 'QR Codes Encoded',
                  value: telemetry.qrGenerated,
                  color: 'var(--accent-violet)',
                },
                {
                  label: 'Barcode Labels Built',
                  value: telemetry.barcodeLabelsGenerated,
                  color: 'var(--accent-gold)',
                },
                {
                  label: 'Decode Checks Passed',
                  value: telemetry.qrVerified,
                  color: 'var(--accent-emerald)',
                },
              ].map((row) => {
                const widthPct = Math.max(4, Math.round((row.value / maxActivityCount) * 100));
                return (
                  <div key={row.label}>
                    <div className="flex-between" style={{ fontSize: '13px', marginBottom: '6px' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                        {row.value}
                      </span>
                    </div>
                    <div
                      style={{
                        height: '8px',
                        width: '100%',
                        background: 'var(--bg-obsidian)',
                        borderRadius: '999px',
                        overflow: 'hidden',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${widthPct}%`,
                          background: row.color,
                          borderRadius: '999px',
                          transition: 'width 0.35s ease',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="No generation activity recorded yet"
              description="Create a QR code or generate a barcode sheet to see measured verification timing and throughput here."
              actionLabel="Launch Smart QR Studio"
              onAction={() => handleOpenPage('qr')}
            />
          )}
        </div>

        {/* Recent Events */}
        <div className="glass-card">
          <div style={{ marginBottom: '16px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Recent Operations
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Latest verified QR payloads and barcode sheet batches
            </p>
          </div>

          {telemetry.recentEvents.length > 0 || recentBackendScans.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {telemetry.recentEvents.slice(0, 6).map((evt) => (
                <div
                  key={evt.id}
                  className="flex-between"
                  style={{
                    padding: '10px 12px',
                    background: 'var(--bg-obsidian)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    {evt.tool === 'qr' ? (
                      <QrCode size={15} color="var(--accent-violet)" />
                    ) : (
                      <Barcode size={15} color="var(--accent-gold)" />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '13px',
                          color: 'var(--text-primary)',
                          fontWeight: 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {evt.label}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                  <span className={`badge ${evt.verified ? 'badge-success' : 'badge-warning'}`}>
                    {evt.verified ? 'Verified' : 'Generated'}
                  </span>
                </div>
              ))}
              {telemetry.recentEvents.length === 0 &&
                recentBackendScans.map((scan) => (
                  <div
                    key={scan.id}
                    className="flex-between"
                    style={{
                      padding: '10px 12px',
                      background: 'var(--bg-obsidian)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <span style={{ fontSize: '13px', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                      {scan.sku}
                    </span>
                    <span className={`badge ${scan.is_valid ? 'badge-success' : 'badge-error'}`}>
                      {scan.is_valid ? 'Valid' : 'Invalid'}
                    </span>
                  </div>
                ))}
            </div>
          ) : (
            <EmptyState
              title="Ready when you are"
              description="Your recent QR decodes and barcode sheet runs appear here automatically."
              actionLabel="Open Barcode Generator"
              onAction={() => handleOpenPage('barcode-sheet')}
            />
          )}
        </div>
      </section>

      {/* Browser Extension Integration Card */}
      <section className="glass-card">
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-obsidian)',
                border: '1px solid var(--border-metallic)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Puzzle size={20} color="var(--accent-gold)" />
            </div>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                THOR ARISE Chrome Side-Panel Extension (v{extensionVersion})
              </h3>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                Right-click any webpage text, URL, or SKU to generate QR codes, scan images, or print barcodes
                directly in Chrome with the interactive 3D Hammer pet.
              </p>
            </div>
          </div>

          <a
            href={`/downloads/Thor-Arise-Extension-v${extensionVersion}.zip`}
            download
            className="btn btn-outline"
            style={{ textDecoration: 'none' }}
          >
            <Download size={15} />
            Download Extension Package
          </a>
        </div>
      </section>
    </div>
  );
}
