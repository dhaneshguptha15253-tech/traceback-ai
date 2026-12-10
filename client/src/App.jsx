import { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Search,
  PlusCircle,
  GitCompare,
  ShieldCheck,
  PackageCheck,
  Activity,
  Bell,
  Menu,
  X,
  Compass,
  Sparkles,
} from 'lucide-react';
import { api } from './services/api';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GuidedDemoModal } from './components/GuidedDemoModal';
import { OverviewPage } from './pages/OverviewPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { ReportPage } from './pages/ReportPage';
import { InvestigationsPage } from './pages/InvestigationsPage';
import { VerificationPage } from './pages/VerificationPage';
import { RecoveryPage } from './pages/RecoveryPage';
import { AiActivityPage } from './pages/AiActivityPage';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'discover', label: 'Discover Items', icon: Search },
  { id: 'report', label: 'Report an Item', icon: PlusCircle },
  { id: 'investigations', label: 'Investigations', icon: GitCompare },
  { id: 'verification', label: 'Verification', icon: ShieldCheck },
  { id: 'recovery', label: 'Recovery Center', icon: PackageCheck },
  { id: 'activity', label: 'AI Activity', icon: Activity },
];

export default function App() {
  const [activePage, setActivePage] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  const [discoverSearch, setDiscoverSearch] = useState('');
  const [reportInitialType, setReportInitialType] = useState('lost');
  const [selectedMatchId, setSelectedMatchId] = useState('');

  const [reports, setReports] = useState([]);
  const [matches, setMatches] = useState([]);
  const [recoveries, setRecoveries] = useState([]);
  const [logs, setLogs] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [bootError, setBootError] = useState('');

  const refreshCoreData = useCallback(async () => {
    try {
      setBootError('');
      const [repRes, matchRes, recRes, invRes, notifRes] = await Promise.all([
        api.getReports(),
        api.getMatches(),
        api.getRecoveries(),
        api.getInvestigations(),
        api.getNotifications(),
      ]);
      setReports(repRes.reports || []);
      const loadedMatches = matchRes.matches || [];
      setMatches(loadedMatches);
      if (!selectedMatchId && loadedMatches.length > 0) {
        setSelectedMatchId(loadedMatches[0].id);
      }
      setRecoveries(recRes.cases || []);
      setLogs(invRes.logs || []);
      setNotifications(notifRes.notifications || []);
    } catch (err) {
      setBootError(err.message || 'Unable to connect to TRACEBACK AI backend.');
    }
  }, [selectedMatchId]);

  useEffect(() => {
    refreshCoreData();
  }, [refreshCoreData]);

  const navigateTo = (page) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    refreshCoreData();
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkRead = async (id) => {
    await api.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  const handleResetDemo = async () => {
    setResettingDemo(true);
    try {
      await api.resetDemo();
      await refreshCoreData();
    } finally {
      setResettingDemo(false);
    }
  };

  const navCounts = {
    discover: reports.length,
    investigations: matches.length,
    recovery: recoveries.length,
  };

  const renderSidebarNav = () => (
    <>
      <div className="brand-lockup">
        <div className="brand-mark">
          <Compass size={19} />
        </div>
        <div>
          <div className="brand-title">TRACEBACK AI</div>
          <div className="brand-sub">Proof-of-Ownership</div>
        </div>
      </div>

      <nav className="nav-list" aria-label="Primary Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const count = navCounts[item.id];
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              onClick={() => navigateTo(item.id)}
            >
              <span className="nav-item-main">
                <Icon size={17} />
                <span>{item.label}</span>
              </span>
              {typeof count === 'number' && count > 0 && <span className="nav-count">{count}</span>}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div>
          <strong>Campus Pilot Network</strong>
          <div>Every lost item has a way back home.</div>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setDemoModalOpen(true)}
        >
          <Sparkles size={14} />
          Judge Demo Guide
        </button>
      </div>
    </>
  );

  return (
    <ErrorBoundary onReset={() => navigateTo('overview')}>
      <div className="app-shell">
        <aside className="sidebar">{renderSidebarNav()}</aside>

        <div className="main-area">
          {/* Mobile Bar */}
          <header className="mobile-nav-bar">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>TRACEBACK AI</strong>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
            >
              <Bell size={16} />
              {unreadCount > 0 && <span>({unreadCount})</span>}
            </button>
          </header>

          {/* Desktop Topbar */}
          <header className="topbar">
            <div className="topbar-context">
              <span>Campus Lost &amp; Found Network</span>
              <span>&middot;</span>
              <span>4-Agent Investigation Pipeline Active</span>
            </div>

            <div className="topbar-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setDemoModalOpen(true)}
              >
                <Sparkles size={14} />
                Guided Demo
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Toggle notifications"
              >
                <Bell size={15} />
                Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
              </button>
            </div>
          </header>

          {/* Notification Popover */}
          {notifOpen && (
            <div className="notif-panel" role="region" aria-label="Notifications">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ fontSize: 14 }}>In-App Notifications</strong>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setNotifOpen(false)}
                >
                  <X size={14} />
                </button>
              </div>
              {notifications.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No notifications yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        padding: 10,
                        borderRadius: 6,
                        backgroundColor: n.is_read ? 'var(--bg-primary)' : 'var(--accent-soft)',
                        border: '1px solid var(--border-hairline)',
                        fontSize: 13,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{n.title}</strong>
                        {!n.is_read && (
                          <button
                            type="button"
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--accent-primary)',
                              fontSize: 11,
                              fontWeight: 600,
                            }}
                            onClick={() => handleMarkRead(n.id)}
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      <p style={{ color: 'var(--text-secondary)', marginTop: 3 }}>{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="mobile-drawer" onClick={() => setMobileMenuOpen(false)}>
              <div className="mobile-drawer-panel" onClick={(e) => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <X size={16} />
                  </button>
                </div>
                {renderSidebarNav()}
              </div>
            </div>
          )}

          <main className="page-container">
            {bootError && (
              <div className="badge badge-error" style={{ padding: 12, marginBottom: 20, display: 'block' }}>
                Backend connection issue: {bootError}
              </div>
            )}

            {activePage === 'overview' && (
              <OverviewPage
                reports={reports}
                matches={matches}
                recoveries={recoveries}
                logs={logs}
                onSearchNavigate={(term) => {
                  setDiscoverSearch(term);
                  navigateTo('discover');
                }}
                onStartReport={(type) => {
                  setReportInitialType(type);
                  navigateTo('report');
                }}
                onInspectMatch={(matchId) => {
                  setSelectedMatchId(matchId);
                  navigateTo('investigations');
                }}
                onNavigate={navigateTo}
                onOpenDemoGuide={() => setDemoModalOpen(true)}
              />
            )}

            {activePage === 'discover' && (
              <DiscoverPage
                initialSearch={discoverSearch}
                onNavigateToMatches={() => navigateTo('investigations')}
                onStartReport={(type) => {
                  setReportInitialType(type);
                  navigateTo('report');
                }}
              />
            )}

            {activePage === 'report' && (
              <ReportPage
                initialType={reportInitialType}
                onCreatedAndInspect={(matchId) => {
                  refreshCoreData();
                  setSelectedMatchId(matchId);
                  navigateTo('investigations');
                }}
                onGoToDiscover={() => navigateTo('discover')}
              />
            )}

            {activePage === 'investigations' && (
              <InvestigationsPage
                selectedMatchId={selectedMatchId}
                onSelectMatch={setSelectedMatchId}
                onStartVerification={(matchId) => {
                  setSelectedMatchId(matchId);
                  navigateTo('verification');
                }}
              />
            )}

            {activePage === 'verification' && (
              <VerificationPage
                selectedMatchId={selectedMatchId}
                onSelectMatch={setSelectedMatchId}
                onGoToRecovery={() => navigateTo('recovery')}
              />
            )}

            {activePage === 'recovery' && (
              <RecoveryPage onNavigateToInvestigations={() => navigateTo('investigations')} />
            )}

            {activePage === 'activity' && <AiActivityPage onRefreshAll={refreshCoreData} />}
          </main>
        </div>

        <GuidedDemoModal
          open={demoModalOpen}
          onClose={() => setDemoModalOpen(false)}
          resetting={resettingDemo}
          onResetDemo={handleResetDemo}
          onJumpToWalletMatch={() => {
            const walletMatch =
              matches.find((m) => m.lostReport?.title?.toLowerCase().includes('wallet')) || matches[0];
            if (walletMatch) setSelectedMatchId(walletMatch.id);
            setDemoModalOpen(false);
            navigateTo('investigations');
          }}
          onJumpToReport={() => {
            setDemoModalOpen(false);
            navigateTo('report');
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
