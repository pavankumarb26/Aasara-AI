import {
  ArrowRight,
  CheckCircle2,
  FileWarning,
  Mic,
  SearchCheck,
  ShieldCheck,
  Waves,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { useApp } from '../context/AppContext';

export function HomePage() {
  const { t } = useApp();

  const quickActions = [
    {
      to: '/voice',
      title: t.home.cards.voiceTitle,
      desc: t.home.cards.voiceDesc,
      Icon: Mic,
      accent: 'bg-teal-50 text-teal-700 border-teal-200',
    },
    {
      to: '/report',
      title: t.home.cards.reportTitle,
      desc: t.home.cards.reportDesc,
      Icon: FileWarning,
      accent: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      to: '/track',
      title: t.home.cards.trackTitle,
      desc: t.home.cards.trackDesc,
      Icon: SearchCheck,
      accent: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
      to: '/assistance',
      title: t.home.cards.assistanceTitle,
      desc: t.home.cards.assistanceDesc,
      Icon: ShieldCheck,
      accent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
  ];

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Hero Section */}
      <section className="coastal-hero-bg relative overflow-hidden rounded-2xl p-6 text-white shadow-lg sm:p-10 lg:p-12">
        <div className="relative z-10 max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-teal-100 backdrop-blur-xs">
            <Waves className="h-3.5 w-3.5" aria-hidden="true" />
            {t.home.badge}
          </div>

          <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            {t.home.heroTitle}
          </h1>

          <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
            {t.home.heroSubtitle}
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              to="/voice"
              className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-teal-500 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-teal-950/30 transition hover:bg-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-300"
            >
              <Mic className="h-5 w-5" aria-hidden="true" />
              {t.home.talkButton}
            </Link>

            <Link
              to="/report"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3.5 text-base font-semibold text-white backdrop-blur-xs transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/40"
            >
              {t.home.reportButton}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Subtle decorative emblem */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -right-12 hidden h-72 w-72 rounded-full border border-teal-300/15 bg-teal-400/10 md:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-2 -top-10 hidden h-48 w-48 rounded-full border border-white/10 md:block"
        />
      </section>

      {/* Quick Access */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-extrabold text-ocean-900 sm:text-2xl">
            {t.home.quickAccessTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{t.home.quickAccessSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map(({ to, title, desc, Icon, accent }) => (
            <Link
              key={to}
              to={to}
              className="group flex flex-col rounded-2xl border border-sand-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-teal-500 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            >
              <span
                className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${accent}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-bold text-ocean-900 group-hover:text-teal-700">
                {title}
              </h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-600">{desc}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-teal-700">
                {t.common.viewDetails}
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* How it works + Verification commitment */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-sand-200 bg-white p-6 shadow-xs lg:col-span-7">
          <h2 className="text-lg font-extrabold text-ocean-900 sm:text-xl">
            {t.home.howItWorksTitle}
          </h2>
          <div className="mt-5 space-y-4">
            {t.home.steps.map((step, index) => (
              <div
                key={index}
                className="flex gap-3.5 rounded-xl bg-sand-50 p-4 border border-sand-100"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ocean-900 text-sm font-bold text-white">
                  {index + 1}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-ocean-900">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-sand-200 bg-white p-6 shadow-xs lg:col-span-5">
          <h2 className="text-lg font-extrabold text-ocean-900 sm:text-xl">
            {t.home.trustTitle}
          </h2>
          <ul className="mt-5 space-y-4">
            {t.home.trustItems.map((item, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-sm font-bold text-ocean-900">{item.title}</h3>
                  <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Honest prototype disclaimer */}
      <AlertBanner variant="info" title={t.common.prototypeNoticeTitle}>
        {t.common.prototypeNoticeBody}
      </AlertBanner>
    </div>
  );
}
