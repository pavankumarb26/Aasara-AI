import {
  BookOpen,
  Briefcase,
  Eye,
  FolderCheck,
  Globe,
  HelpCircle,
  Home,
  Landmark,
  Menu,
  Mic,
  RefreshCw,
  Siren,
  Sparkles,
  UserCircle2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';

export function Layout() {
  const { language, setLanguage, t, user, backendHealth, recheckHealth } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const isTe = language === 'Telugu';

  const navItems = [
    { to: '/', label: isTe ? 'డ్యాష్‌బోర్డ్' : 'Dashboard', Icon: Home, end: true },
    { to: '/assistant', label: isTe ? 'కొత్త సంభాషణ' : 'New Conversation', Icon: Mic, end: false },
    { to: '/visual-guide', label: isTe ? 'విజువల్ గైడ్' : 'Visual Guide', Icon: Eye, end: false },
    { to: '/guided-assistant', label: isTe ? 'గైడెడ్ అసిస్టెంట్' : 'Guided Assistant', Icon: Sparkles, end: false },
    { to: '/cases', label: isTe ? 'నా కేసులు' : 'My Cases', Icon: Briefcase, end: false },
    { to: '/documents', label: isTe ? 'పత్రాలు' : 'Documents', Icon: FolderCheck, end: false },
    { to: '/offices', label: isTe ? 'కార్యాలయాలు' : 'Government Offices', Icon: Landmark, end: false },
    { to: '/schemes', label: isTe ? 'పథకాలు' : 'Policies & Schemes', Icon: BookOpen, end: false },
    { to: '/help', label: isTe ? 'సహాయం' : 'Help & Guidance', Icon: HelpCircle, end: false },
    { to: '/profile', label: t.nav.profile, Icon: UserCircle2, end: false },
  ];

  // Primary 4 items on mobile bottom bar + "More" drawer button
  const mobilePrimary = navItems.slice(0, 4);
  const mobileOverflow = navItems.slice(4);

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
      <header className="sticky top-0 z-30 border-b border-sand-200 bg-white/95 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <NavLink to="/" className="flex shrink-0 items-center gap-2.5 focus:outline-none">
            <BrandLogo className="h-9 w-9 shrink-0" />
            <div className="leading-tight">
              <p className="text-base font-extrabold tracking-tight text-forest-900">
                {isTe ? 'ఆసరా AI' : 'Aasara AI'}
              </p>
              <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Andhra Pradesh · Citizen Assistance
              </p>
            </div>
          </NavLink>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Main navigation">
            {navItems.map(({ to, label, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold transition whitespace-nowrap ${
                    isActive
                      ? 'bg-teal-50 text-teal-700'
                      : 'text-slate-600 hover:bg-sand-100 hover:text-ocean-900'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Controls */}
          <div className="flex items-center gap-2">
            <NavLink
              to="/emergency"
              className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-red-700"
            >
              <Siren className="h-3.5 w-3.5" aria-hidden="true" />
              <span>SOS</span>
            </NavLink>

            <button
              type="button"
              onClick={() => void recheckHealth()}
              title={healthPill.text}
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:opacity-85 md:inline-flex ${healthPill.wrap}`}
            >
              <span className={`h-2 w-2 rounded-full ${healthPill.dot}`} />
              <span className="hidden 2xl:inline">{healthPill.text}</span>
              {backendHealth === 'offline' && (
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
              )}
            </button>

            <div
              className="inline-flex items-center rounded-lg border border-sand-200 bg-sand-50 p-0.5"
              role="group"
              aria-label="Language selector"
            >
              <Globe className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 text-slate-500 sm:block" aria-hidden="true" />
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

            {user && (
              <NavLink
                to="/profile"
                className="hidden items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 sm:inline-flex"
              >
                <span className="max-w-[90px] truncate">{user.name}</span>
              </NavLink>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-6 sm:px-6 xl:pb-12">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="hidden border-t border-sand-200 bg-white xl:block print:hidden">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-6 py-5 text-xs text-slate-500 sm:flex-row">
          <p>{t.common.allRightsNote}</p>
          <p className="font-medium text-slate-400">Matsya Aasara AI · Andhra Pradesh</p>
        </div>
      </footer>

      {/* Mobile / Tablet "More" Drawer */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-ocean-950/40 backdrop-blur-xs xl:hidden print:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl border-t border-sand-200 bg-white p-5 pb-24 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm font-extrabold text-ocean-900">
                {isTe ? 'మరిన్ని విభాగాలు' : 'More Sections'}
              </p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-sand-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {mobileOverflow.map(({ to, label, Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-xl border p-3.5 text-sm font-bold transition ${
                      isActive
                        ? 'border-teal-500 bg-teal-50 text-teal-800'
                        : 'border-sand-200 bg-sand-50 text-ocean-900'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile / Tablet Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-sand-200 bg-white/95 backdrop-blur-md xl:hidden print:hidden"
      >
        <div className="grid grid-cols-5">
          {mobilePrimary.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMoreOpen(false)}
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
                  <span className="max-w-[68px] truncate">{label}</span>
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold transition ${
              moreOpen ? 'text-teal-700' : 'text-slate-500 hover:text-ocean-900'
            }`}
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full ${
                moreOpen ? 'bg-teal-50 text-teal-700' : ''
              }`}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>{isTe ? 'మరిన్ని' : 'More'}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
