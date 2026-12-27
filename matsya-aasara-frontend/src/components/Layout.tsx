import {
  FileWarning,
  Globe,
  Home,
  Mic,
  RefreshCw,
  SearchCheck,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';

export function Layout() {
  const { language, setLanguage, t, user, backendHealth, recheckHealth } = useApp();

  const navItems = [
    { to: '/', label: t.nav.home, Icon: Home, end: true },
    { to: '/voice', label: t.nav.voice, Icon: Mic, end: false },
    { to: '/report', label: t.nav.report, Icon: FileWarning, end: false },
    { to: '/track', label: t.nav.track, Icon: SearchCheck, end: false },
    { to: '/assistance', label: t.nav.assistance, Icon: ShieldCheck, end: false },
    { to: '/profile', label: t.nav.profile, Icon: UserCircle2, end: false },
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

  return (
    <div className="flex min-h-screen flex-col bg-sand-50 text-[#102A43]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-sand-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <NavLink to="/" className="flex items-center gap-2.5 focus:outline-none">
            <BrandLogo className="h-9 w-9 shrink-0" />
            <div className="leading-tight">
              <p className="text-base font-extrabold tracking-tight text-ocean-900">
                {t.brandName}
              </p>
              <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Andhra Pradesh · Coastal Support
              </p>
            </div>
          </NavLink>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {navItems.map(({ to, label, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-teal-50 text-teal-700'
                      : 'text-slate-600 hover:bg-sand-100 hover:text-ocean-900'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Controls */}
          <div className="flex items-center gap-2">
            {/* Backend Status Pill (desktop/tablet) */}
            <button
              type="button"
              onClick={() => void recheckHealth()}
              title={healthPill.text}
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:opacity-85 md:inline-flex ${healthPill.wrap}`}
            >
              <span className={`h-2 w-2 rounded-full ${healthPill.dot}`} />
              <span>{healthPill.text}</span>
              {backendHealth === 'offline' && (
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
              )}
            </button>

            {/* Language Toggle */}
            <div
              className="inline-flex items-center rounded-lg border border-sand-200 bg-sand-50 p-0.5"
              role="group"
              aria-label="Language selector"
            >
              <Globe className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-slate-500 hidden sm:block" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setLanguage('English')}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                  language === 'English'
                    ? 'bg-ocean-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-ocean-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('Telugu')}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                  language === 'Telugu'
                    ? 'bg-ocean-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-ocean-900'
                }`}
              >
                తెలుగు
              </button>
            </div>

            {/* Active User Chip (compact) */}
            {user && (
              <NavLink
                to="/profile"
                className="hidden items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 border border-teal-200 sm:inline-flex"
              >
                <span className="max-w-[100px] truncate">{user.name}</span>
              </NavLink>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 lg:pb-12">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="hidden border-t border-sand-200 bg-white lg:block">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-5 text-xs text-slate-500 sm:flex-row">
          <p>{t.common.allRightsNote}</p>
          <p className="font-medium text-slate-400">API: Flask Backend (local)</p>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-sand-200 bg-white/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-6">
          {navItems.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold transition ${
                  isActive ? 'text-teal-700' : 'text-slate-500 hover:text-ocean-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full ${
                      isActive ? 'bg-teal-50 text-teal-700' : ''
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="truncate max-w-[60px]">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
