import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Globe,
  HeartHandshake,
  HelpCircle,
  Home,
  Menu,
  Mic,
  RefreshCw,
  Siren,
  UserCircle2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';

interface NavItem {
  to: string;
  label: string;
  Icon: LucideIcon;
  end?: boolean;
  tone?: 'danger';
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export function Layout() {
  const { language, setLanguage, t, user, backendHealth, recheckHealth } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const isTe = language === 'Telugu';

  const sections: NavSection[] = [
    {
      title: isTe ? 'అవలోకనం' : 'Overview',
      items: [
        { to: '/', label: isTe ? 'డ్యాష్‌బోర్డ్' : 'Dashboard', Icon: Home, end: true },
        { to: '/assistant', label: isTe ? 'వాయిస్ అసిస్టెంట్' : 'Voice Assistant', Icon: Mic },
      ],
    },
    {
      title: isTe ? 'సేవలు & సహాయం' : 'Services',
      items: [
        {
          to: '/schemes',
          label: isTe ? 'ప్రభుత్వ పథకాలు' : 'Government Schemes',
          Icon: BookOpen,
        },
        {
          to: '/healthcare',
          label: isTe ? 'ఆరోగ్య సంరక్షణ' : 'Healthcare',
          Icon: HeartHandshake,
        },
        {
          to: '/help',
          label: isTe ? 'సహాయం & మార్గదర్శనం' : 'Help & Guidance',
          Icon: HelpCircle,
        },
      ],
    },
    {
      title: isTe ? 'అత్యవసరం' : 'Emergency',
      items: [
        {
          to: '/emergency',
          label: isTe ? 'అత్యవసర SOS' : 'Emergency SOS',
          Icon: Siren,
          tone: 'danger',
        },
      ],
    },
    {
      title: isTe ? 'ఖాతా' : 'Account',
      items: [
        { to: '/profile', label: t.nav.profile, Icon: UserCircle2 },
      ],
    },
  ];

  const healthPill =
    backendHealth === 'online'
      ? {
          dot: 'bg-emerald-500',
          wrap: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          text: t.common.backendOnline,
        }
      : backendHealth === 'offline'
      ? {
          dot: 'bg-rose-500',
          wrap: 'bg-rose-50 text-rose-800 border-rose-200',
          text: t.common.backendOffline,
        }
      : {
          dot: 'bg-amber-400 animate-pulse',
          wrap: 'bg-amber-50 text-amber-800 border-amber-200',
          text: t.common.backendChecking,
        };

  const renderNavContent = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col">
        {/* Brand Header */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-sand-200 ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <NavLink
            to="/"
            onClick={() => isMobile && setSidebarOpen(false)}
            className="flex min-w-0 items-center gap-2.5 focus:outline-none"
          >
            <BrandLogo className="h-8 w-8 shrink-0" />
            {!isCollapsed && (
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-extrabold tracking-tight text-forest-900">
                  {isTe ? 'ఆసరా - AI' : 'Aasara - AI'}
                </p>
                <p className="truncate text-[11px] font-medium text-slate-500">
                  {isTe ? 'ఆంధ్రప్రదేశ్ · పౌర సేవలు' : 'Andhra Pradesh · Citizen Services'}
                </p>
              </div>
            )}
          </NavLink>

          {isMobile && (
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label={isTe ? 'మెనూ మూసివేయి' : 'Close navigation menu'}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-sand-100 hover:text-forest-900"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Scrollable Navigation Sections */}
        <nav
          aria-label={isMobile ? 'Mobile navigation' : 'Main navigation'}
          className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 py-4"
        >
          {sections.map((section) => (
            <div key={section.title}>
              {!isCollapsed ? (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {section.title}
                </p>
              ) : (
                <div className="mx-auto mb-2 h-px w-6 bg-sand-200" />
              )}
              <div className="space-y-0.5">
                {section.items.map(({ to, label, Icon, end, tone }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    title={isCollapsed ? label : undefined}
                    onClick={() => isMobile && setSidebarOpen(false)}
                    className={({ isActive }) => {
                      const base = `group flex items-center rounded-lg text-sm font-medium transition-colors ${
                        isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-2.5 py-2'
                      }`;
                      if (tone === 'danger') {
                        return `${base} ${
                          isActive
                            ? 'bg-red-600 font-semibold text-white'
                            : 'text-red-700 hover:bg-red-50'
                        }`;
                      }
                      return `${base} ${
                        isActive
                          ? 'bg-teal-50 font-semibold text-teal-800'
                          : 'text-slate-600 hover:bg-sand-100 hover:text-forest-900'
                      }`;
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!isCollapsed && <span className="truncate">{label}</span>}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar Footer */}
        {!isMobile && (
          <div className="shrink-0 border-t border-sand-200 p-3">
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`flex w-full items-center rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-sand-100 hover:text-forest-900 ${
                collapsed ? 'justify-center' : 'justify-between'
              }`}
            >
              {!collapsed && <span>{isTe ? 'సైడ్‌బార్ తగ్గించు' : 'Collapse Sidebar'}</span>}
              {collapsed ? (
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-sand-50 text-[#102A43]">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-sand-200 bg-white transition-[width] duration-200 lg:block print:hidden ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={isTe ? 'నావిగేషన్ మెనూ' : 'Navigation menu'}
        >
          <div
            className="fixed inset-0 bg-forest-950/40 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-sand-200 bg-white shadow-xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div
        className={`flex min-h-screen min-w-0 flex-1 flex-col transition-[padding-left] duration-200 ${
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
        }`}
      >
        {/* Top Utility Header */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-sand-200 bg-white/95 px-4 backdrop-blur-md sm:px-6 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label={isTe ? 'మెనూ తెరువు' : 'Open navigation menu'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sand-200 text-slate-600 transition hover:bg-sand-100 hover:text-forest-900 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <NavLink to="/" className="flex min-w-0 items-center gap-2 lg:hidden">
              <BrandLogo className="h-7 w-7 shrink-0" />
              <span className="truncate text-sm font-extrabold text-forest-900">
                {isTe ? 'ఆసరా - AI' : 'Aasara - AI'}
              </span>
            </NavLink>
            <p className="hidden truncate text-xs font-medium text-slate-500 lg:block">
              {isTe
                ? 'ఆంధ్రప్రదేశ్ ప్రభుత్వ పౌర సహాయ వేదిక'
                : 'Government of Andhra Pradesh · Citizen Assistance Platform'}
            </p>
          </div>

          {/* Right Controls */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void recheckHealth()}
              title={healthPill.text}
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:opacity-85 md:inline-flex ${healthPill.wrap}`}
            >
              <span className={`h-2 w-2 rounded-full ${healthPill.dot}`} />
              <span className="hidden xl:inline">{healthPill.text}</span>
              {backendHealth === 'offline' && (
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
              )}
            </button>

            <div
              className="inline-flex items-center rounded-lg border border-sand-200 bg-sand-50 p-0.5"
              role="group"
              aria-label="Language selector"
            >
              <Globe
                className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 text-slate-500 sm:block"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => setLanguage('English')}
                className={`rounded-md px-2 py-1 text-xs font-bold transition ${
                  language === 'English'
                    ? 'bg-forest-900 text-white'
                    : 'text-slate-600 hover:text-forest-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('Telugu')}
                className={`rounded-md px-2 py-1 text-xs font-bold transition ${
                  language === 'Telugu'
                    ? 'bg-forest-900 text-white'
                    : 'text-slate-600 hover:text-forest-900'
                }`}
              >
                తెలుగు
              </button>
            </div>

            {user && (
              <NavLink
                to="/profile"
                className="hidden items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 sm:inline-flex"
              >
                <UserCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="max-w-[96px] truncate">{user.name}</span>
              </NavLink>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>

        {/* Footer */}
        <footer className="border-t border-sand-200 bg-white print:hidden">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
            <p>{t.common.allRightsNote}</p>
            <p className="font-medium text-slate-400">Aasara - AI · Andhra Pradesh</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
