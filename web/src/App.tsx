import React, { useState, useEffect, Suspense } from 'react';
import {
  LayoutDashboard,
  QrCode,
  Barcode,
  Download,
  Settings,
  ChevronLeft,
  ChevronRight,
  Lock,
  Command,
  Volume2,
  VolumeX,
} from 'lucide-react';
import extensionMeta from './extension-version.json';
import { useAuth } from './context/AuthContext';
import { useLocalization } from './context/LocalizationContext';
import { useHammerPet } from './context/HammerPetContext';
import { ThunderHammer } from './components/ThunderHammer';
import { BrandLoader } from './components/BrandLoader';
import { BrandFooter } from './components/BrandFooter';
import { OperatorAuthModal } from './components/OperatorAuthModal';
import { SettingsModal } from './components/SettingsModal';

const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const QRGenerator = React.lazy(() => import('./pages/QRGenerator'));
const BarcodeSheet = React.lazy(() => import('./pages/BarcodeSheet'));

export type PageId = 'dashboard' | 'qr' | 'barcode-sheet';

const VALID_PAGES: PageId[] = ['dashboard', 'qr', 'barcode-sheet'];

function resolvePageFromHash(): PageId {
  const raw = window.location.hash.replace('#', '') as PageId;
  return VALID_PAGES.includes(raw) ? raw : 'dashboard';
}

export default function App() {
  const { user, isLoading } = useAuth();
  const { t } = useLocalization();
  const { soundEnabled, setSoundEnabled, triggerPetReaction } = useHammerPet();

  const [activePage, setActivePage] = useState<PageId>(resolvePageFromHash);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [extActive, setExtActive] = useState(false);

  const extensionVersion = extensionMeta?.version || '1.3.0';
  const extensionZipName = `Thor-Arise-Extension-v${extensionVersion}.zip`;
  const extensionZipHref = `/downloads/${extensionZipName}`;

  const handleExtensionClick = () => {
    setExtActive(true);
    window.setTimeout(() => setExtActive(false), 1800);
  };

  const navigate = (page: PageId) => {
    setActivePage(page);
    window.location.hash = page;
  };

  useEffect(() => {
    const onHashChange = () => setActivePage(resolvePageFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        setCommandQuery('');
        return;
      }
      if (e.key === 'Escape') {
        setCommandOpen(false);
        setSettingsOpen(false);
        setAuthModalOpen(false);
        return;
      }
      if (e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'd') {
          e.preventDefault();
          navigate('dashboard');
        } else if (key === 'q') {
          e.preventDefault();
          navigate('qr');
        } else if (key === 'b') {
          e.preventDefault();
          navigate('barcode-sheet');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (isLoading) {
    return <BrandLoader />;
  }

  const navItems: Array<{
    id: PageId;
    label: string;
    shortcut: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'dashboard',
      label: t.common.dashboard,
      shortcut: 'Alt+D',
      icon: <LayoutDashboard size={17} />,
    },
    {
      id: 'qr',
      label: t.common.qrGenerator,
      shortcut: 'Alt+Q',
      icon: <QrCode size={17} />,
    },
    {
      id: 'barcode-sheet',
      label: t.common.barcodeSheet,
      shortcut: 'Alt+B',
      icon: <Barcode size={17} />,
    },
  ];

  const commandActions = [
    ...navItems.map((item) => ({
      id: item.id,
      label: item.label,
      hint: item.shortcut,
      action: () => {
        navigate(item.id);
        setCommandOpen(false);
      },
    })),
    {
      id: 'settings',
      label: t.common.settings,
      hint: 'Preferences',
      action: () => {
        setCommandOpen(false);
        setSettingsOpen(true);
      },
    },
    {
      id: 'auth',
      label: t.common.signOut,
      hint: 'Operator Access',
      action: () => {
        setCommandOpen(false);
        setAuthModalOpen(true);
      },
    },
  ].filter((item) => item.label.toLowerCase().includes(commandQuery.trim().toLowerCase()));

  const activeNav = navItems.find((item) => item.id === activePage) ?? navItems[0];

  return (
    <div className="app-container">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="logo-container" onClick={() => navigate('dashboard')} style={{ cursor: 'pointer' }}>
          <ThunderHammer
            size={32}
            interactive
            onActivate={() => triggerPetReaction('surge')}
          />
          {!sidebarCollapsed && <span className="logo-text">THOR ARISE</span>}
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={(e) => {
              e.stopPropagation();
              setSidebarCollapsed((c) => !c);
            }}
            title={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            aria-label={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          >
            {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '8px' }}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`menu-item ${activePage === item.id ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
              title={sidebarCollapsed ? `${item.label} (${item.shortcut})` : undefined}
              style={{ border: 'none', background: activePage === item.id ? undefined : 'transparent', textAlign: 'left', width: '100%' }}
            >
              {item.icon}
              {!sidebarCollapsed && <span>{item.label}</span>}
            </button>
          ))}

          <a
            href={extensionZipHref}
            download={extensionZipName}
            className={`menu-item menu-item-extension ${extActive ? 'active' : ''}`}
            onClick={handleExtensionClick}
            title={sidebarCollapsed ? `Download Extension (v${extensionVersion})` : `Download THOR ARISE Chrome Extension v${extensionVersion}`}
          >
            <Download size={17} />
            {!sidebarCollapsed && <span>Extension</span>}
          </a>
        </nav>

        <div className="menu-footer">
          <button
            type="button"
            className="menu-item"
            onClick={() => setSettingsOpen(true)}
            title={t.common.settings}
            style={{ border: 'none', background: 'transparent', textAlign: 'left', width: '100%' }}
          >
            <Settings size={16} />
            {!sidebarCollapsed && <span>{t.common.settings}</span>}
          </button>

          <button
            type="button"
            className="menu-item"
            onClick={() => setAuthModalOpen(true)}
            title={user?.full_name || 'Operator Access'}
            style={{ border: 'none', background: 'transparent', textAlign: 'left', width: '100%' }}
          >
            <Lock size={16} />
            {!sidebarCollapsed && <span style={{ fontSize: '12px' }}>{user?.username || 'admin'}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className={`main-content ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        <header
          className="flex-between"
          style={{
            marginBottom: '22px',
            paddingBottom: '14px',
            borderBottom: '1px solid var(--border-subtle)',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h1 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>{activeNav.label}</h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setCommandOpen(true);
                setCommandQuery('');
              }}
              aria-label="Quick navigation"
            >
              <Command size={13} />
              <span>Quick Jump</span>
              <span className="command-palette-shortcut">Ctrl+K</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Mute 3D Hammer sound effects' : 'Enable 3D Hammer sound effects'}
              aria-label={soundEnabled ? 'Mute 3D Hammer sound effects' : 'Enable 3D Hammer sound effects'}
            >
              {soundEnabled ? <Volume2 size={15} color="var(--accent-gold)" /> : <VolumeX size={15} />}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSettingsOpen(true)}
              title={t.common.settings}
              aria-label={t.common.settings}
            >
              <Settings size={15} />
            </button>
          </div>
        </header>

        <div className="main-view-body">
          <Suspense fallback={<BrandLoader compact />}>
            {activePage === 'dashboard' && <Dashboard onNavigate={navigate} />}
            {activePage === 'qr' && <QRGenerator />}
            {activePage === 'barcode-sheet' && <BarcodeSheet />}
          </Suspense>
        </div>

        <BrandFooter />
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activePage === item.id ? 'active' : ''}`}
            onClick={() => navigate(item.id)}
            style={{ background: 'transparent', border: 'none' }}
          >
            {item.icon}
            <span>{item.id === 'dashboard' ? 'Home' : item.id === 'qr' ? 'QR Studio' : 'Barcodes'}</span>
          </button>
        ))}
        <button
          type="button"
          className="nav-item"
          onClick={() => setSettingsOpen(true)}
          style={{ background: 'transparent', border: 'none' }}
        >
          <Settings size={17} />
          <span>Settings</span>
        </button>
      </nav>

      {/* Command Palette */}
      {commandOpen && (
        <div
          className="command-palette-overlay"
          onClick={() => setCommandOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <div className="command-palette" onClick={(e) => e.stopPropagation()}>
            <input
              type="text"
              className="command-palette-input"
              placeholder="Jump to module or preference..."
              value={commandQuery}
              onChange={(e) => setCommandQuery(e.target.value)}
              autoFocus
            />
            <div className="command-palette-results">
              {commandActions.map((cmd) => (
                <button
                  key={cmd.id}
                  type="button"
                  className="command-palette-item"
                  onClick={cmd.action}
                  style={{ width: '100%', border: 'none', background: 'transparent', textAlign: 'left' }}
                >
                  <span style={{ color: 'var(--text-primary)', fontSize: '13.5px', fontWeight: 500 }}>{cmd.label}</span>
                  <span className="command-palette-shortcut">{cmd.hint}</span>
                </button>
              ))}
              {commandActions.length === 0 && (
                <div style={{ padding: '14px 16px', fontSize: '13px', color: 'var(--text-muted)' }}>
                  No matching action.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <OperatorAuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
