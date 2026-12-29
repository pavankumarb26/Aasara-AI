import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  HeartHandshake,
  HelpCircle,
  Mic,
  Send,
  Sparkles,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export function HomePage() {
  const { language } = useApp();
  const isTe = language === 'Telugu';
  const navigate = useNavigate();
  const [problemInput, setProblemInput] = useState('');

  const handleProblemSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = problemInput.trim();
    if (!q) {
      navigate('/assistant');
      return;
    }
    navigate(`/assistant?q=${encodeURIComponent(q)}`);
  };

  const assistants = [
    {
      id: 'schemes',
      title: isTe ? 'ప్రభుత్వ పథకాలు & అర్హత' : 'Government Schemes',
      subtitle: isTe
        ? 'మీ వయస్సు, వృత్తి మరియు ఆదాయం ఆధారంగా అర్హమైన పథకాలు మరియు పత్రాల తనిఖీ.'
        : 'Voice-based scheme discovery, eligibility filtering, and scheme-specific document checklists.',
      cta: isTe ? 'పథకాలు చూడండి' : 'Open Schemes',
      to: '/schemes',
      Icon: BookOpen,
      accent: 'bg-green-50 text-green-800 border-green-200',
    },
    {
      id: 'education',
      title: isTe ? 'విద్య సహాయకుడు' : 'Education Assistant',
      subtitle: isTe
        ? 'B.Tech, డిగ్రీ స్కాలర్‌షిప్‌లు, ఫీజు రీయింబర్స్‌మెంట్ మరియు విద్యా రుణాలు.'
        : 'Scholarships, fee reimbursement, admissions, exams, and student benefits guidance.',
      cta: isTe ? 'సంభాషణ ప్రారంభించండి' : 'Start Conversation',
      to: '/assistant?category=education',
      Icon: GraduationCap,
      accent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      id: 'healthcare',
      title: isTe ? 'ఆరోగ్య సంరక్షణ సహాయకుడు' : 'Healthcare Assistant',
      subtitle: isTe
        ? 'ప్రభుత్వ ఆరోగ్య పథకాలు, ఆసుపత్రులు మరియు కుటుంబ సంరక్షణ చెక్-ఇన్‌లు.'
        : 'Health schemes, medical assistance, hospitals, and family care dashboard.',
      cta: isTe ? 'ఆరోగ్య సేవలు తెరువు' : 'Open Healthcare',
      to: '/healthcare',
      Icon: HeartHandshake,
      accent: 'bg-rose-50 text-rose-800 border-rose-200',
    },
  ];

  const examplePrompts = [
    {
      label: isTe
        ? 'నాకు 52 ఏళ్లు. నేను ఆంధ్రప్రదేశ్ మత్స్యకారుడిని.'
        : 'I am 52 years old, a fisherman from Andhra Pradesh.',
      q: isTe
        ? 'నాకు 52 సంవత్సరాలు. నేను ఆంధ్రప్రదేశ్‌లో మత్స్యకారుడిని. నా వార్షిక ఆదాయం లక్ష రూపాయలు.'
        : 'I am 52 years old. I am a fisherman from Andhra Pradesh. My annual income is 1 lakh.',
    },
    {
      label: isTe
        ? 'నా కొడుకు B.Tech చదువుతున్నాడు. స్కాలర్‌షిప్ కావాలి.'
        : 'My son is studying B.Tech and needs a scholarship.',
      q: isTe
        ? 'నా కొడుకు B.Tech చదువుతున్నాడు. స్కాలర్‌షిప్ కావాలి.'
        : 'My son is studying B.Tech and needs a scholarship.',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="aasara-hero-bg overflow-hidden rounded-3xl p-6 text-white shadow-lg sm:p-10">
        <div className="mx-auto max-w-4xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-300/30 bg-white/10 px-3.5 py-1 text-xs font-semibold text-teal-100 backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5 text-teal-300" />
            <span>
              {isTe
                ? 'ఆసరా - AI · ఆంధ్రప్రదేశ్ పౌర సహాయ వేదిక'
                : 'Aasara - AI · Andhra Pradesh Citizen Assistance Platform'}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-4xl">
            {isTe
              ? 'మీకు సరిపోయే ప్రభుత్వ పథకాలు మరియు సహాయాన్ని సులభంగా తెలుసుకోండి.'
              : 'Discover government schemes and citizen assistance built for you.'}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-emerald-100/90 sm:text-base">
            {isTe
              ? 'తెలుగు లేదా ఇంగ్లీష్‌లో మాట్లాడండి లేదా టైప్ చేయండి. ప్రభుత్వ పథకాలు, విద్య, ఆరోగ్యం మరియు సంక్షేమ సహాయం పొందండి.'
              : 'Speak naturally or type in Telugu or English for clear guidance on government schemes, education, healthcare, and welfare.'}
          </p>

          <form onSubmit={handleProblemSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={problemInput}
              onChange={(e) => setProblemInput(e.target.value)}
              placeholder={
                isTe
                  ? 'ఉదా: B.Tech స్కాలర్‌షిప్ కావాలి... లేదా నాకు సరిపోయే పథకాలు ఏవి?'
                  : 'e.g., What government schemes am I eligible for?'
              }
              className="flex-1 rounded-2xl border border-white/20 bg-white px-4 py-3.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/40"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-teal-500 px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-teal-400"
            >
              <Send className="h-4 w-4" />
              <span>{isTe ? 'సహాయం పొందండి' : 'Get Guidance'}</span>
            </button>
            <NavLink
              to="/assistant?autovoice=1"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-teal-300/40 bg-white/15 px-5 py-3.5 text-sm font-bold text-white backdrop-blur-xs transition hover:bg-white/25"
            >
              <Mic className="h-4 w-4 text-teal-200" />
              <span>{isTe ? 'వాయిస్‌తో మాట్లాడండి' : 'Speak Now'}</span>
            </NavLink>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-emerald-200">
              {isTe ? 'ఉదాహరణలు:' : 'Try asking:'}
            </span>
            {examplePrompts.map((ex) => (
              <button
                key={ex.q}
                type="button"
                onClick={() => navigate(`/assistant?q=${encodeURIComponent(ex.q)}`)}
                className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs text-emerald-50 transition hover:bg-white/20"
              >
                {ex.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Remaining Core Modules */}
      <section>
        <div className="mb-4">
          <h2 className="text-xl font-extrabold text-forest-950 sm:text-2xl">
            {isTe ? 'ప్రధాన సహాయ విభాగాలు' : 'Core Assistants & Services'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {isTe
              ? 'మీ అవసరానికి తగిన సహాయకుడిని ఎంచుకోండి.'
              : 'Choose an assistant or open Government Schemes for voice-based eligibility matching and document verification.'}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assistants.map(({ id, title, subtitle, cta, to, Icon, accent }) => (
            <NavLink
              key={id}
              to={to}
              className="group flex flex-col justify-between rounded-2xl border border-sand-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-teal-500 hover:shadow-md"
            >
              <div>
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-forest-950 group-hover:text-teal-700">
                  {title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{subtitle}</p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-teal-700">
                <span>{cta}</span>
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </div>
            </NavLink>
          ))}
        </div>
      </section>

      {/* Help Strip */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sand-200 bg-white p-5">
        <p className="text-sm text-slate-700">
          {isTe
            ? 'ఆసరా - AI ఉపయోగించే విధానం గురించి సందేహాలు ఉన్నాయా?'
            : 'Need guidance on using the voice assistant, scheme eligibility filters, or document checks?'}
        </p>
        <NavLink
          to="/help"
          className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
        >
          <HelpCircle className="h-4 w-4" />
          <span>{isTe ? 'సహాయం & మార్గదర్శనం' : 'Help & Guide'}</span>
        </NavLink>
      </section>
    </div>
  );
}
