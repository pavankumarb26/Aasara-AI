import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Filter,
  MessageSquare,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { SchemeDocumentChecklist } from '../components/SchemeDocumentChecklist';
import { SchemesVoiceAssistant } from '../components/SchemesVoiceAssistant';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import type { SchemeRecord } from '../types/api';

const CATEGORY_LABELS: Record<string, { en: string; te: string }> = {
  education: { en: 'Education', te: 'విద్య & స్కాలర్‌షిప్‌లు' },
  pensions: { en: 'Pensions', te: 'పెన్షన్లు' },
  assistance: { en: 'Assistance & Insurance', te: 'సహాయం & బీమా' },
  certificates: { en: 'Certificates & Services', te: 'సర్టిఫికెట్లు & సేవలు' },
  fisheries: { en: 'Fisheries', te: 'మత్స్యశాఖ' },
  policies: { en: 'Policies & Schemes', te: 'ప్రభుత్వ పథకాలు' },
};

const GOV_LEVEL_LABELS: Record<string, string> = {
  'Andhra Pradesh': 'ఆంధ్రప్రదేశ్ ప్రభుత్వం',
  Central: 'కేంద్ర ప్రభుత్వం',
  'Joint (Central + AP)': 'కేంద్ర & ఆంధ్రప్రదేశ్ సంయుక్తం',
};

export function SchemesPage() {
  const { language } = useApp();
  const isTe = language === 'Telugu';
  const navigate = useNavigate();

  const [schemes, setSchemes] = useState<SchemeRecord[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [govLevels, setGovLevels] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastVerified, setLastVerified] = useState<string>('');
  const [disclaimer, setDisclaimer] = useState<string>('');

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [department, setDepartment] = useState('');
  const [govLevel, setGovLevel] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeProfile, setActiveProfile] = useState<Record<string, unknown>>({});

  const loadSchemes = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSchemes({
        category: category || undefined,
        department: department || undefined,
        government_level: govLevel || undefined,
        q: query.trim() || undefined,
      });
      setSchemes(res.schemes || []);
      setDepartments(res.departments || []);
      setGovLevels(res.government_levels || []);
      setLastVerified(res.last_verified || '');
      setDisclaimer(res.disclaimer || '');
    } catch {
      setError(
        isTe
          ? 'ప్రభుత్వ పథకాలను ప్రస్తుతం లోడ్ చేయలేకపోయాము. దయచేసి మళ్ళీ ప్రయత్నించండి.'
          : 'Could not load government schemes right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSchemes();
  }, [category, department, govLevel]);

  const handleSelectFromAssistant = (scheme: SchemeRecord) => {
    setExpandedId(scheme.id);
    window.setTimeout(() => {
      document.getElementById(`scheme-card-${scheme.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  const translatedDisclaimer = isTe
    ? 'అన్ని పథకాల సారాంశాలు అధికారిక ఆంధ్రప్రదేశ్ మరియు భారత ప్రభుత్వ పోర్టల్స్ ఆధారంగా రూపొందించబడ్డాయి. దరఖాస్తు చేసే ముందు ఖచ్చితమైన అర్హత, మొత్తం మరియు గడువు తేదీలను అధికారిక పోర్టల్‌లో లేదా గ్రామ/వార్డు సచివాలయంలో నిర్ధారించుకోండి.'
    : disclaimer;

  return (
    <div className="space-y-6">
      <SchemesVoiceAssistant
        initialLanguage={isTe ? 'Telugu' : 'English'}
        onSelectScheme={handleSelectFromAssistant}
        onFactsChange={setActiveProfile}
      />

      <div className="rounded-3xl border border-sand-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-forest-50 px-3 py-1 text-xs font-bold text-forest-800">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isTe ? 'ధృవీకరించిన పథకాల డైరెక్టరీ' : 'Verified Schemes & Policies Directory'}</span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-forest-950">
              {isTe ? 'ప్రభుత్వ పథకాలు & సేవలు' : 'Policies & Government Schemes'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isTe
                ? 'ఆంధ్రప్రదేశ్ మరియు కేంద్ర ప్రభుత్వ పథకాలను విభాగం, శాఖ మరియు అర్హత ఆధారంగా శోధించండి. ప్రతి పథకానికి ప్రత్యేక పత్రాల చెక్‌లిస్ట్ మరియు తనిఖీ అందుబాటులో ఉంది.'
                : 'Browse verified Andhra Pradesh and Central Government schemes by department and eligibility. Open any scheme to view its specific document checklist and verification.'}
            </p>
          </div>
          {lastVerified && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-900">
              <span className="font-bold">{isTe ? 'చివరిగా ధృవీకరించిన తేదీ:' : 'Last Verified:'}</span>{' '}
              {lastVerified}
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div className="mt-5 grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void loadSchemes()}
              placeholder={
                isTe
                  ? 'పథకం పేరు లేదా అంశం శోధించండి...'
                  : 'Search by scheme name, scholarship, pension, certificate...'
              }
              className="w-full rounded-xl border border-sand-200 bg-sand-50 py-2.5 pl-10 pr-24 text-sm focus:border-teal-500 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void loadSchemes()}
              className="absolute right-1.5 top-1.5 rounded-lg bg-forest-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-forest-700"
            >
              {isTe ? 'శోధించు' : 'Search'}
            </button>
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label={isTe ? 'విభాగం ఎంచుకోండి' : 'Filter by category'}
            className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm focus:border-teal-500 focus:bg-white focus:outline-none"
          >
            <option value="">{isTe ? 'అన్ని విభాగాలు' : 'All Categories'}</option>
            <option value="education">{isTe ? 'విద్య & స్కాలర్‌షిప్‌లు' : 'Education'}</option>
            <option value="pensions">{isTe ? 'పెన్షన్లు' : 'Pensions'}</option>
            <option value="assistance">{isTe ? 'సహాయం & బీమా' : 'Assistance & Insurance'}</option>
            <option value="certificates">{isTe ? 'సర్టిఫికెట్లు & సేవలు' : 'Certificates & Services'}</option>
            <option value="fisheries">{isTe ? 'మత్స్యశాఖ' : 'Fisheries'}</option>
          </select>

          <select
            value={govLevel}
            onChange={(e) => setGovLevel(e.target.value)}
            aria-label={isTe ? 'ప్రభుత్వ స్థాయి ఎంచుకోండి' : 'Filter by government level'}
            className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm focus:border-teal-500 focus:bg-white focus:outline-none"
          >
            <option value="">{isTe ? 'కేంద్ర & రాష్ట్ర పథకాలు' : 'All Gov Levels (AP & Central)'}</option>
            {govLevels.map((g) => (
              <option key={g} value={g}>
                {isTe ? GOV_LEVEL_LABELS[g] || g : g}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            aria-label={isTe ? 'శాఖ ఆధారంగా వడపోత' : 'Filter by department'}
            className="max-w-full rounded-xl border border-sand-200 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="">{isTe ? 'అన్ని శాఖలు' : 'Filter by Department (All)'}</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {translatedDisclaimer && (
        <AlertBanner variant="info" title={isTe ? 'అధికారిక గమనిక' : 'Verification Notice'}>
          {translatedDisclaimer}
        </AlertBanner>
      )}

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs text-slate-500">
          <LoadingSpinner />
          <span>{isTe ? 'పథకాలు లోడ్ అవుతున్నాయి...' : 'Loading schemes...'}</span>
        </div>
      ) : schemes.length === 0 ? (
        <div className="rounded-2xl border border-sand-200 bg-white p-8 text-center text-sm text-slate-600">
          {isTe
            ? 'మీ ఫిల్టర్‌లకు సరిపోయే పథకాలు ఏవీ కనుగొనబడలేదు. దయచేసి ఫిల్టర్‌లను మార్చి మళ్ళీ ప్రయత్నించండి.'
            : 'No schemes matched your filters. Try clearing filters or searching another term.'}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {schemes.map((s) => {
            const isOpen = expandedId === s.id;
            const catLabel = CATEGORY_LABELS[s.category]
              ? isTe
                ? CATEGORY_LABELS[s.category].te
                : CATEGORY_LABELS[s.category].en
              : s.category;
            return (
              <div
                id={`scheme-card-${s.id}`}
                key={s.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition ${
                  isOpen ? 'border-teal-500 md:col-span-2' : 'border-sand-200'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-forest-100 px-2.5 py-0.5 text-[11px] font-bold text-forest-800">
                      {catLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      <span>{isTe ? GOV_LEVEL_LABELS[s.government_level] || s.government_level : s.government_level}</span>
                    </span>
                  </div>

                  <h2 className="mt-3 text-base font-extrabold text-forest-950">
                    {isTe && s.name_te ? s.name_te : s.name}
                  </h2>
                  <p className="mt-1 text-xs font-medium text-teal-700">
                    {isTe && s.department_te ? s.department_te : s.department}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {isTe && s.description_te ? s.description_te : s.description}
                  </p>

                  {isOpen && (
                    <div className="mt-4 space-y-3 border-t border-sand-200 pt-4 text-xs text-slate-700">
                      <div>
                        <p className="font-bold text-forest-900">
                          {isTe ? 'అర్హత నిబంధనలు:' : 'Eligibility Conditions:'}
                        </p>
                        <ul className="mt-1 list-disc space-y-1 pl-4">
                          {(s.eligibility?.rules || []).map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-bold text-forest-900">
                          {isTe ? 'ప్రయోజనాలు:' : 'Benefits:'}
                        </p>
                        <p className="mt-0.5">{isTe && s.benefits_te ? s.benefits_te : s.benefits}</p>
                      </div>
                      <div>
                        <p className="font-bold text-forest-900">
                          {isTe ? 'అవసరమైన పత్రాలు:' : 'Required Documents:'}
                        </p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {(s.required_documents || []).map((d, i) => (
                            <li key={i}>{d}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-bold text-forest-900">
                          {isTe ? 'దరఖాస్తు విధానం:' : 'Application Process:'}
                        </p>
                        <ol className="mt-1 list-decimal space-y-1 pl-4">
                          {(s.application_process || []).map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </div>
                      {(s.issuing_authority || s.submission_authority) && (
                        <div className="rounded-xl bg-sand-50 p-2.5">
                          {s.issuing_authority && (
                            <p>
                              <strong>{isTe ? 'జారీ చేసే అధికారి:' : 'Issuing Authority:'}</strong>{' '}
                              {s.issuing_authority}
                            </p>
                          )}
                          {s.submission_authority && (
                            <p>
                              <strong>{isTe ? 'సమర్పించాల్సిన చోటు:' : 'Where to Submit:'}</strong>{' '}
                              {s.submission_authority}
                            </p>
                          )}
                        </div>
                      )}
                      {s.unverified_notes && (
                        <p className="rounded-xl bg-amber-50 p-2.5 text-amber-900">
                          <strong>{isTe ? 'ధృవీకరణ గమనిక:' : 'Verification Note:'}</strong>{' '}
                          {s.unverified_notes}
                        </p>
                      )}

                      {/* Scheme-Specific Document Checklist & OCR Verification */}
                      <SchemeDocumentChecklist
                        schemeId={s.id}
                        language={isTe ? 'Telugu' : 'English'}
                        profile={activeProfile}
                      />

                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span>
                          {isTe
                            ? `స్థితి: అధికారిక పోర్టల్ ధృవీకరించబడింది · చివరిగా ధృవీకరించబడిన తేదీ: ${s.last_verified}`
                            : `Status: ${s.verification_status} · Last verified: ${s.last_verified}`}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-sand-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : s.id)}
                    className="text-xs font-bold text-forest-800 hover:underline"
                  >
                    {isOpen
                      ? isTe
                        ? 'వివరాలు తగ్గించు'
                        : 'Hide Details'
                      : isTe
                      ? 'వివరాలు & పత్రాల తనిఖీ'
                      : 'View Details & Checklist'}
                  </button>

                  <div className="flex items-center gap-2">
                    {s.official_website && (
                      <a
                        href={s.official_website}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-sand-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500"
                      >
                        <span>{isTe ? 'అధికారిక పోర్టల్' : 'Portal'}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/assistant?category=${encodeURIComponent(s.category)}&q=${encodeURIComponent(
                            isTe && s.name_te ? `${s.name_te} గురించి వివరించండి` : `Tell me about ${s.name}`
                          )}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isTe ? 'AI ని అడగండి' : 'Ask AI'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
