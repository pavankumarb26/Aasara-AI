import {
  Anchor,
  ArrowRight,
  BookOpen,
  Briefcase,
  FolderCheck,
  GraduationCap,
  HeartHandshake,
  HelpCircle,
  Landmark,
  MapPin,
  Mic,
  Send,
  ShieldAlert,
  Sparkles,
  Wallet,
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

  const categories = [
    {
      id: 'education',
      title: isTe ? 'విద్య & స్కాలర్‌షిప్‌లు' : 'Education',
      subtitle: isTe
        ? 'B.Tech, డిగ్రీ స్కాలర్‌షిప్‌లు, ఫీజు రీయింబర్స్‌మెంట్ మరియు విద్యా రుణాలు.'
        : 'B.Tech & higher-education scholarships, fee reimbursement, SC/ST/BC/EWS support & loans.',
      cta: isTe ? 'సంభాషణ ప్రారంభించండి' : 'Start Conversation',
      to: '/assistant?category=education',
      Icon: GraduationCap,
      accent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      id: 'pensions',
      title: isTe ? 'పెన్షన్లు (NTR భరోసా)' : 'Pensions',
      subtitle: isTe
        ? 'వితంతు, వృద్ధాప్య, దివ్యాంగుల (SADAREM) మరియు మత్స్యకార పెన్షన్ల అర్హత సహాయం.'
        : 'Widow, old-age, disability (SADAREM), and fisherman pension eligibility & application help.',
      cta: isTe ? 'సంభాషణ ప్రారంభించండి' : 'Start Conversation',
      to: '/assistant?category=pensions',
      Icon: Wallet,
      accent: 'bg-teal-50 text-teal-700 border-teal-200',
    },
    {
      id: 'assistance',
      title: isTe ? 'కుటుంబ & ప్రమాద సహాయం' : 'Assistance',
      subtitle: isTe
        ? 'ప్రమాద మరణం, బీమా క్లెయిమ్‌లు (MACT, PMSBY, BOCW, ESIC), ఆసుపత్రి సహాయం & తప్పిపోయిన వారు.'
        : 'Death & bereavement, road/workplace/construction accident claims, insurance & missing persons.',
      cta: isTe ? 'సంభాషణ ప్రారంభించండి' : 'Start Conversation',
      to: '/assistant?category=assistance',
      Icon: HeartHandshake,
      accent: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
      id: 'healthcare',
      title: isTe ? 'ఆరోగ్య సంరక్షణ' : 'Healthcare',
      subtitle: isTe
        ? 'వృద్ధులు మరియు దివ్యాంగుల కోసం కుటుంబ సంరక్షణ, చెక్-ఇన్‌లు, సహాయ అభ్యర్థనలు.'
        : 'Coordinate wellbeing check-ins, family follow-up and assistance for elderly and disabled dependents.',
      cta: isTe ? 'సంరక్షణ డ్యాష్‌బోర్డ్' : 'Open care dashboard',
      to: '/healthcare',
      Icon: HeartHandshake,
      accent: 'bg-rose-50 text-rose-800 border-rose-200',
    },
    {
      id: 'policies',
      title: isTe ? 'ప్రభుత్వ పథకాలు' : 'Policies & Schemes',
      subtitle: isTe
        ? 'ఆంధ్రప్రదేశ్ మరియు కేంద్ర ప్రభుత్వ పథకాలను విభాగం వారీగా శోధించి వివరాలను చూడండి.'
        : 'Search & filter verified Andhra Pradesh and Central schemes by department & eligibility.',
      cta: isTe ? 'పథకాలు చూడండి' : 'Browse Schemes',
      to: '/schemes',
      Icon: BookOpen,
      accent: 'bg-green-50 text-green-800 border-green-200',
    },
    {
      id: 'fisheries',
      title: isTe ? 'మత్స్యశాఖ సహాయం' : 'Fisheries',
      subtitle: isTe
        ? 'మత్స్యకారుల సంక్షేమ పథకాలు, తప్పిపోయిన మత్స్యకారుల రక్షణ, సముద్ర వాతావరణం & బీమా.'
        : 'Fisherman welfare, missing-at-sea rescue first, fishing accidents, insurance & sea safety.',
      cta: isTe ? 'సంభాషణ ప్రారంభించండి' : 'Start Conversation',
      to: '/assistant?category=fisheries',
      Icon: Anchor,
      accent: 'bg-sky-50 text-sky-800 border-sky-200',
    },
  ];

  const examplePrompts = [
    {
      label: isTe
        ? 'మా ఫ్రెండ్ వైజాగ్ ఆర్కే బీచ్ దగ్గర తప్పిపోయాడు. ఏం చేయాలి?'
        : 'My friend is missing near RK Beach in Vizag. What should I do?',
      q: 'మా ఫ్రెండ్ వైజాగ్ ఆర్కే బీచ్ దగ్గర తప్పిపోయాడు. ఏం చేయాలి?',
    },
    {
      label: isTe
        ? 'My husband died in a road accident. I have two children. What help is available?'
        : 'My husband died in a road accident. I have two children. What help is available?',
      q: 'My husband died in a road accident. I have two children. What help is available?',
    },
    {
      label: isTe
        ? 'నా కొడుకు B.Tech చదువుతున్నాడు. Scholarship కావాలి.'
        : 'నా కొడుకు B.Tech చదువుతున్నాడు. Scholarship కావాలి.',
      q: 'నా కొడుకు B.Tech చదువుతున్నాడు. Scholarship కావాలి.',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero / Problem-first Conversation Starter */}
      <section className="aasara-hero-bg overflow-hidden rounded-3xl p-6 text-white shadow-lg sm:p-10">
        <div className="mx-auto max-w-4xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-300/30 bg-white/10 px-3.5 py-1 text-xs font-semibold text-teal-100 backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5 text-teal-300" />
            <span>
              {isTe
                ? 'ఆసరా AI · ఆంధ్రప్రదేశ్ పౌర సహాయ వేదిక (తెలుగు · Tenglish · English)'
                : 'Aasara AI · Andhra Pradesh Citizen Assistance Platform (Telugu · Tenglish · English)'}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-4xl">
            {isTe
              ? 'ఏమి జరిగిందో మాకు చెప్పండి. తదుపరి ఏమి చేయాలో మేము అర్థం చేసుకోవడానికి సహాయం చేస్తాము.'
              : 'Tell us what happened. We will help you understand what to do next.'}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-emerald-100/90 sm:text-base">
            {isTe
              ? 'తెలుగు, Tenglish లేదా English లో మాట్లాడండి లేదా టైప్ చేయండి. ప్రభుత్వ పథకాలు, పెన్షన్లు, స్కాలర్‌షిప్‌లు, సర్టిఫికెట్లు మరియు అత్యవసర సహాయ మార్గాలను సరళంగా తెలుసుకోండి.'
              : 'Speak naturally or type in Telugu, Tenglish, or English. Get clear guidance on schemes, pensions, scholarships, certificates, documents, and government offices.'}
          </p>

          <form onSubmit={handleProblemSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <input
                type="text"
                value={problemInput}
                onChange={(e) => setProblemInput(e.target.value)}
                placeholder={
                  isTe
                    ? 'ఉదా: మా నాన్న రోడ్డు ప్రమాదంలో చనిపోయారు... లేదా B.Tech స్కాలర్‌షిప్ కావాలి...'
                    : 'e.g., My daughter wants to study B.Tech... or Maa nanna road accident lo chanipoyaru...'
                }
                className="w-full rounded-2xl border border-white/20 bg-white px-4 py-3.5 pr-12 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/40"
              />
            </div>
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
            <NavLink
              to="/visual-guide"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-300/40 bg-emerald-500/20 px-5 py-3.5 text-sm font-bold text-white backdrop-blur-xs transition hover:bg-emerald-500/30"
            >
              <span>{isTe ? 'విజువల్ గైడ్' : 'Visual Guide'}</span>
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

      {/* Six Assistance Categories */}
      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-forest-950 sm:text-2xl">
              {isTe ? 'ఆరు ప్రధాన సహాయ విభాగాలు' : 'Six Assistance Categories'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {isTe
                ? 'మీ అవసరానికి తగిన విభాగాన్ని ఎంచుకోండి — సంభాషణ మధ్యలో ఇతర విభాగాల సహాయం కూడా పొందవచ్చు.'
                : 'Choose a category to start with context. You can seamlessly cross into other categories anytime.'}
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map(({ id, title, subtitle, cta, to, Icon, accent }) => (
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

      {/* Citizen Tools Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <NavLink
          to="/cases"
          className="flex items-center gap-3.5 rounded-2xl border border-sand-200 bg-white p-4 shadow-xs transition hover:border-teal-500"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-800">
            <Briefcase className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-forest-950">{isTe ? 'నా కేసులు' : 'My Cases'}</p>
            <p className="text-xs text-slate-500">
              {isTe ? 'గత సంభాషణలు & కార్యాచరణ ప్రణాళిక' : 'Saved cases, action plans & follow-ups'}
            </p>
          </div>
        </NavLink>

        <NavLink
          to="/documents"
          className="flex items-center gap-3.5 rounded-2xl border border-sand-200 bg-white p-4 shadow-xs transition hover:border-teal-500"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <FolderCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-forest-950">{isTe ? 'పత్రాలు (Documents)' : 'Documents & OCR'}</p>
            <p className="text-xs text-slate-500">
              {isTe ? 'అప్‌లోడ్, OCR పరిశీలన & స్థితి' : 'Upload PDF/images, confirm OCR details'}
            </p>
          </div>
        </NavLink>

        <NavLink
          to="/offices"
          className="flex items-center gap-3.5 rounded-2xl border border-sand-200 bg-white p-4 shadow-xs transition hover:border-teal-500"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-forest-950">{isTe ? 'ప్రభుత్వ కార్యాలయాలు' : 'Government Offices'}</p>
            <p className="text-xs text-slate-500">
              {isTe ? 'మీసేవ, సచివాలయం, MRO, పోలీస్' : 'MeeSeva, Secretariats, MRO, Police, Hospitals'}
            </p>
          </div>
        </NavLink>

        <NavLink
          to="/emergency"
          className="flex items-center gap-3.5 rounded-2xl border border-red-200 bg-red-50/70 p-4 shadow-xs transition hover:border-red-400"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-red-900">{isTe ? 'అత్యవసర సహాయం (112)' : 'Emergency Helplines'}</p>
            <p className="text-xs text-red-700">112 · 108 · 1554 (Coast Guard) · 1093</p>
          </div>
        </NavLink>
      </section>

      {/* Fisheries Quick Access + Help */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sand-200 bg-white p-5">
        <div className="flex items-center gap-3">
          <MapPin className="h-5 w-5 text-teal-700" />
          <p className="text-sm text-slate-700">
            {isTe
              ? 'తీరప్రాంత మత్స్యకారుల కోసం ప్రత్యేక సేవలు: లైవ్ ట్రాకింగ్, సముద్ర వాతావరణం మరియు మార్కెట్ ధరలు.'
              : 'Coastal Fisheries Services: Live GPS Safety Tracking, Sea Weather & Market Prices.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <NavLink
            to="/safety-tracking"
            className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-1.5 text-xs font-semibold text-forest-900 hover:border-teal-500"
          >
            {isTe ? 'సేఫ్టీ ట్రాకింగ్' : 'Safety Tracking'}
          </NavLink>
          <NavLink
            to="/weather"
            className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-1.5 text-xs font-semibold text-forest-900 hover:border-teal-500"
          >
            {isTe ? 'సముద్ర వాతావరణం' : 'Sea Weather'}
          </NavLink>
          <NavLink
            to="/market-prices"
            className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-1.5 text-xs font-semibold text-forest-900 hover:border-teal-500"
          >
            {isTe ? 'మార్కెట్ ధరలు' : 'Market Prices'}
          </NavLink>
          <NavLink
            to="/help"
            className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>{isTe ? 'సహాయం & మార్గదర్శకం' : 'Help & Guide'}</span>
          </NavLink>
        </div>
      </section>
    </div>
  );
}
