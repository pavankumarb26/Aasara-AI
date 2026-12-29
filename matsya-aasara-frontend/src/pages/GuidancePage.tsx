import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  FileText,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Printer,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { LocationMap, type MapMarkerItem } from '../components/LocationMap';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import type { DocumentGuide, GovernmentOffice } from '../types/api';

function checklistStorageKey(problemType: string) {
  return `matsya_aasara_checklist_${problemType}`;
}

export function GuidancePage() {
  const { language, isAuthenticated, user } = useApp();
  const isTe = language === 'Telugu';

  // Guides
  const [guides, setGuides] = useState<DocumentGuide[]>([]);
  const [selectedGuideId, setSelectedGuideId] = useState<string>('missing_fisherman');
  const [generalNote, setGeneralNote] = useState('');
  const [guidesLoading, setGuidesLoading] = useState(true);
  const [guidesError, setGuidesError] = useState<string | null>(null);

  // Checklist progress
  const [collectedIds, setCollectedIds] = useState<string[]>([]);
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Offices
  const [offices, setOffices] = useState<GovernmentOffice[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [officeDisclaimer, setOfficeDisclaimer] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState(user?.district || '');
  const [officeSearch, setOfficeSearch] = useState('');
  const [filterByProblem, setFilterByProblem] = useState(true);
  const [officesLoading, setOfficesLoading] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [focusedOfficeId, setFocusedOfficeId] = useState<string | null>(null);

  const selectedGuide = useMemo(
    () => guides.find((g) => g.id === selectedGuideId) || null,
    [guides, selectedGuideId]
  );

  useEffect(() => {
    setGuidesLoading(true);
    setGuidesError(null);
    api
      .getDocumentGuides()
      .then((res) => {
        setGuides(res.data.guides || []);
        setGeneralNote(res.data.general_note || '');
      })
      .catch((err) => {
        setGuidesError(
          err instanceof ApiError ? err.message : 'Could not load document guides.'
        );
      })
      .finally(() => setGuidesLoading(false));
  }, []);

  // Load checklist progress when guide or auth state changes
  useEffect(() => {
    if (!selectedGuideId) return;
    setSaveNotice(null);

    if (isAuthenticated) {
      api
        .getChecklistProgress(selectedGuideId)
        .then((res) => setCollectedIds(res.collected_ids || []))
        .catch(() => setCollectedIds([]));
      return;
    }

    try {
      const raw = window.localStorage.getItem(checklistStorageKey(selectedGuideId));
      const parsed = raw ? JSON.parse(raw) : [];
      setCollectedIds(Array.isArray(parsed) ? parsed : []);
    } catch {
      setCollectedIds([]);
    }
  }, [selectedGuideId, isAuthenticated]);

  const fetchOffices = useCallback(async () => {
    setOfficesLoading(true);
    try {
      const res = await api.getGovernmentOffices({
        district: selectedDistrict || undefined,
        problem_type: filterByProblem ? selectedGuideId : undefined,
        q: officeSearch.trim() || undefined,
        lat: userCoords?.lat,
        lng: userCoords?.lng,
      });
      setOffices(res.offices || []);
      setDistricts(res.districts || []);
      setOfficeDisclaimer(res.location_disclaimer || '');
    } catch {
      setOffices([]);
    } finally {
      setOfficesLoading(false);
    }
  }, [selectedDistrict, filterByProblem, selectedGuideId, officeSearch, userCoords]);

  useEffect(() => {
    void fetchOffices();
  }, [fetchOffices]);

  const toggleDocument = async (docId: string) => {
    const next = collectedIds.includes(docId)
      ? collectedIds.filter((id) => id !== docId)
      : [...collectedIds, docId];

    setCollectedIds(next);
    setSaveNotice(null);

    if (isAuthenticated) {
      setSavingChecklist(true);
      try {
        await api.saveChecklistProgress(selectedGuideId, next);
        setSaveNotice(
          isTe ? 'మీ ఖాతాలో సేవ్ చేయబడింది.' : 'Saved to your account.'
        );
      } catch {
        setSaveNotice(
          isTe ? 'సేవ్ చేయడం విఫలమైంది.' : 'Could not sync checklist to server.'
        );
      } finally {
        setSavingChecklist(false);
      }
    } else {
      try {
        window.localStorage.setItem(
          checklistStorageKey(selectedGuideId),
          JSON.stringify(next)
        );
        setSaveNotice(
          isTe
            ? 'ఈ బ్రౌజర్‌లో తాత్కాలికంగా సేవ్ చేయబడింది.'
            : 'Saved locally in this browser. Sign in to sync across devices.'
        );
      } catch {
        // ignore
      }
    }
  };

  const handleUseGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus(isTe ? 'GPS అందుబాటులో లేదు.' : 'GPS is not supported on this device.');
      return;
    }
    setGpsStatus(isTe ? 'GPS స్థానం పొందుతున్నాము...' : 'Requesting GPS permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSelectedDistrict('');
        setGpsStatus(
          isTe
            ? 'మీ స్థానం ఆధారంగా దూరం లెక్కించబడింది.'
            : 'Showing offices sorted by distance from your GPS location.'
        );
      },
      () => {
        setGpsStatus(
          isTe
            ? 'లొకేషన్ అనుమతి నిరాకరించబడింది. దయచేసి జిల్లాను ఎంచుకోండి.'
            : 'Location permission denied. Please choose your district manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleDownloadChecklist = () => {
    if (!selectedGuide) return;
    const lines = [
      `Matsya Aasara AI — Document Checklist`,
      `Category: ${selectedGuide.title} (${selectedGuide.title_te})`,
      `Department: ${selectedGuide.department}`,
      ``,
      `Documents:`,
      ...selectedGuide.documents.map((doc) => {
        const mark = collectedIds.includes(doc.id) ? '[x]' : '[ ]';
        return `${mark} ${doc.name} (${doc.required_status})\n    Why: ${doc.why}\n    Where to obtain: ${doc.where_to_obtain}`;
      }),
      ``,
      `How to submit: ${selectedGuide.how_to_submit}`,
      `Verification note: ${selectedGuide.verification_note}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matsya-aasara-${selectedGuide.id}-checklist.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalDocs = selectedGuide?.documents.length || 0;
  const collectedCount = selectedGuide
    ? selectedGuide.documents.filter((d) => collectedIds.includes(d.id)).length
    : 0;
  const completionPct = totalDocs > 0 ? Math.round((collectedCount / totalDocs) * 100) : 0;

  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    const items: MapMarkerItem[] = offices
      .filter((o) => o.lat != null && o.lng != null)
      .map((o) => ({
        id: o.id,
        lat: o.lat!,
        lng: o.lng!,
        title: isTe && o.name_te ? o.name_te : o.name,
        subtitle: `${o.district}${o.distance_km != null ? ` · ${o.distance_km} km` : ''}${
          o.phone ? ` · ${o.phone}` : ''
        }`,
        color:
          o.office_type === 'marine_police' || o.office_type === 'coast_guard'
            ? 'red'
            : o.office_type === 'fisheries_state'
            ? 'navy'
            : 'teal',
        onClick: () => setFocusedOfficeId(o.id),
      }));
    if (userCoords) {
      items.push({
        id: 'user-gps',
        lat: userCoords.lat,
        lng: userCoords.lng,
        title: isTe ? 'మీ ప్రస్తుత స్థానం' : 'Your GPS Location',
        color: 'amber',
      });
    }
    return items;
  }, [offices, userCoords, isTe]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ocean-900 sm:text-3xl">
            {isTe
              ? 'పత్రాల మార్గదర్శనం & సమీప ప్రభుత్వ కార్యాలయాలు'
              : 'Document Guidance & Nearest Government Offices'}
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">
            {isTe
              ? 'మీ సమస్యను ఎంచుకుని అవసరమైన పత్రాల చెక్‌లిస్ట్, సమర్పించే విధానం మరియు దగ్గరలోని అధికారిక మత్స్యశాఖ కార్యాలయాలను తెలుసుకోండి.'
              : 'Select your problem to view required documents, build a checklist, and locate verified Fisheries Department, Marine Police, and Coast Guard contacts.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            onClick={handleDownloadChecklist}
            disabled={!selectedGuide}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sand-200 bg-white px-3.5 py-2 text-xs font-bold text-ocean-900 hover:border-teal-500 hover:text-teal-700 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {isTe ? 'డౌన్‌లోడ్' : 'Download'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!selectedGuide}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sand-200 bg-white px-3.5 py-2 text-xs font-bold text-ocean-900 hover:border-teal-500 hover:text-teal-700 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            {isTe ? 'ప్రింట్' : 'Print'}
          </button>
        </div>
      </div>

      {guidesLoading ? (
        <div className="rounded-2xl border border-sand-200 bg-white py-16">
          <LoadingSpinner size="lg" />
        </div>
      ) : guidesError ? (
        <AlertBanner variant="error">{guidesError}</AlertBanner>
      ) : (
        <>
          {/* 10 Problem Selector Cards */}
          <section className="space-y-3 print:hidden">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
              {isTe ? '1. మీ సమస్యను ఎంచుకోండి' : '1. Select Your Problem'}
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {guides.map((guide) => {
                const active = guide.id === selectedGuideId;
                return (
                  <button
                    key={guide.id}
                    type="button"
                    onClick={() => {
                      setSelectedGuideId(guide.id);
                      setFilterByProblem(true);
                    }}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                      active
                        ? guide.urgent
                          ? 'border-red-500 bg-red-50 text-red-900 shadow-xs'
                          : 'border-teal-600 bg-teal-50 text-ocean-900 shadow-xs'
                        : 'border-sand-200 bg-white text-slate-700 hover:border-teal-300'
                    }`}
                  >
                    {guide.urgent && (
                      <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                        <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                        {isTe ? 'అత్యవసరం' : 'Urgent'}
                      </span>
                    )}
                    <span className="text-xs font-bold leading-snug">
                      {isTe ? guide.title_te : guide.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {selectedGuide && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Dynamic Document Checklist */}
              <section className="space-y-4 lg:col-span-7">
                {/* Emergency First Banner */}
                {selectedGuide.urgent && selectedGuide.emergency_first.length > 0 && (
                  <AlertBanner
                    variant="error"
                    title={
                      isTe
                        ? 'ముందుగా అత్యవసర చర్యలు తీసుకోండి (పత్రాల కోసం వేచి ఉండకండి)'
                        : 'Emergency Steps First — Do Not Wait for Documents'
                    }
                  >
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed">
                      {(isTe ? selectedGuide.emergency_first_te : selectedGuide.emergency_first).map(
                        (step, idx) => (
                          <li key={idx}>{step}</li>
                        )
                      )}
                    </ul>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a
                        href="tel:1554"
                        className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Phone className="h-3 w-3" aria-hidden="true" /> Coast Guard: 1554
                      </a>
                      <a
                        href="tel:1093"
                        className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Phone className="h-3 w-3" aria-hidden="true" /> Marine Police: 1093
                      </a>
                      <a
                        href="tel:112"
                        className="inline-flex items-center gap-1 rounded-lg bg-ocean-900 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Phone className="h-3 w-3" aria-hidden="true" /> Emergency: 112
                      </a>
                      <Link
                        to="/safety-tracking"
                        className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-800"
                      >
                        {isTe ? 'ట్రాకింగ్ తెరవండి' : 'Open Safety Tracking'}
                      </Link>
                    </div>
                  </AlertBanner>
                )}

                {/* Checklist Card */}
                <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sand-100 pb-4">
                    <div>
                      <h2 className="flex items-center gap-2 text-xl font-extrabold text-ocean-900">
                        <ClipboardCheck className="h-5 w-5 text-teal-600" aria-hidden="true" />
                        {isTe ? selectedGuide.title_te : selectedGuide.title}
                      </h2>
                      <p className="mt-1 text-sm text-slate-600">
                        {isTe ? selectedGuide.summary_te : selectedGuide.summary}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-extrabold text-teal-700">{completionPct}%</p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {collectedCount}/{totalDocs} {isTe ? 'సేకరించినవి' : 'collected'}
                      </p>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-sand-100">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all duration-300"
                      style={{ width: `${completionPct}%` }}
                    />
                  </div>

                  {saveNotice && (
                    <p className="mt-2 text-[11px] font-medium text-teal-700">
                      {savingChecklist ? (isTe ? 'సేవ్ అవుతోంది...' : 'Saving...') : saveNotice}
                    </p>
                  )}

                  {/* Checklist Items */}
                  <div className="mt-5 space-y-3">
                    {selectedGuide.documents.map((doc) => {
                      const checked = collectedIds.includes(doc.id);
                      const badgeCls =
                        doc.required_status === 'mandatory'
                          ? 'bg-red-50 text-red-800 border-red-200'
                          : doc.required_status === 'optional'
                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200';
                      const badgeText =
                        doc.required_status === 'mandatory'
                          ? isTe
                            ? 'తప్పనిసరి'
                            : 'Mandatory'
                          : doc.required_status === 'optional'
                          ? isTe
                            ? 'ఐచ్ఛికం'
                            : 'Optional'
                          : isTe
                          ? 'సిఫార్సు చేసినది'
                          : 'Recommended';

                      return (
                        <div
                          key={doc.id}
                          className={`rounded-xl border p-4 transition ${
                            checked
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : 'border-sand-200 bg-sand-50/40'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => void toggleDocument(doc.id)}
                              className="mt-0.5 shrink-0 text-teal-700 focus:outline-none"
                              aria-label={checked ? 'Mark as pending' : 'Mark as collected'}
                            >
                              {checked ? (
                                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                              ) : (
                                <Circle className="h-5 w-5 text-slate-400" />
                              )}
                            </button>
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <p
                                  className={`text-sm font-bold ${
                                    checked ? 'text-emerald-900 line-through' : 'text-ocean-900'
                                  }`}
                                >
                                  {isTe ? doc.name_te : doc.name}
                                </p>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeCls}`}
                                >
                                  {badgeText}
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-slate-700">
                                <strong>{isTe ? 'ఎందుకు అవసరం:' : 'Why needed:'}</strong>{' '}
                                {isTe ? doc.why_te : doc.why}
                              </p>
                              <p className="text-xs leading-relaxed text-slate-600">
                                <strong>{isTe ? 'ఎక్కడ పొందాలి:' : 'Where to obtain:'}</strong>{' '}
                                {isTe ? doc.where_to_obtain_te : doc.where_to_obtain}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Department & Submission Details */}
                  <div className="mt-6 space-y-3 border-t border-sand-100 pt-5 text-xs">
                    <div className="rounded-xl border border-sand-200 bg-sand-50 p-3.5">
                      <p className="font-bold text-ocean-900">
                        {isTe ? 'సంబంధిత ప్రభుత్వ శాఖ:' : 'Handling Department:'}
                      </p>
                      <p className="mt-1 text-slate-700">
                        {isTe ? selectedGuide.department_te : selectedGuide.department}
                      </p>
                    </div>
                    <div className="rounded-xl border border-sand-200 bg-sand-50 p-3.5">
                      <p className="font-bold text-ocean-900">
                        {isTe ? 'ఎక్కడ & ఎలా సమర్పించాలి:' : 'Where & How to Submit:'}
                      </p>
                      <p className="mt-1 leading-relaxed text-slate-700">
                        {isTe ? selectedGuide.how_to_submit_te : selectedGuide.how_to_submit}
                      </p>
                    </div>
                    {selectedGuide.official_links.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {selectedGuide.official_links.map((link) => (
                          <a
                            key={link.url}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
                          >
                            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                            {link.title}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    )}
                    <AlertBanner variant="warning">
                      {isTe ? selectedGuide.verification_note_te : selectedGuide.verification_note}
                    </AlertBanner>
                    <p className="text-[11px] text-slate-500">{generalNote}</p>
                  </div>
                </div>
              </section>

              {/* Right: Nearest Government Offices Locator */}
              <section className="space-y-4 lg:col-span-5">
                <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-base font-extrabold text-ocean-900">
                      <Building2 className="h-5 w-5 text-teal-600" aria-hidden="true" />
                      {isTe ? 'సమీప ప్రభుత్వ కార్యాలయాలు' : 'Recommended & Nearby Offices'}
                    </h2>
                    <span className="rounded-full bg-sand-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                      {offices.length}
                    </span>
                  </div>

                  {/* Filters */}
                  <div className="space-y-2.5 print:hidden">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleUseGps}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-500"
                      >
                        <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                        {isTe ? 'నా GPS స్థానం' : 'Use My GPS'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterByProblem((v) => !v)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                          filterByProblem
                            ? 'border-ocean-900 bg-ocean-900 text-white'
                            : 'border-sand-200 bg-sand-50 text-slate-700'
                        }`}
                      >
                        {filterByProblem
                          ? isTe
                            ? 'సిఫార్సు చేసినవి మాత్రమే'
                            : 'Problem Match'
                          : isTe
                          ? 'అన్ని కార్యాలయాలు'
                          : 'All Offices'}
                      </button>
                    </div>

                    {gpsStatus && (
                      <p className="text-[11px] font-medium text-teal-800">{gpsStatus}</p>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <select
                        value={selectedDistrict}
                        onChange={(e) => setSelectedDistrict(e.target.value)}
                        className="rounded-xl border border-sand-200 bg-sand-50/60 px-3 py-2 text-xs font-semibold text-ocean-900 focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">
                          {isTe ? 'అన్ని జిల్లాలు' : 'All Coastal Districts'}
                        </option>
                        {districts.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>

                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={officeSearch}
                          onChange={(e) => setOfficeSearch(e.target.value)}
                          placeholder={isTe ? 'కార్యాలయం / మండలం...' : 'Search office / town...'}
                          className="w-full rounded-xl border border-sand-200 bg-sand-50/60 py-2 pl-8 pr-3 text-xs text-ocean-900 focus:border-teal-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Leaflet Map */}
                  <LocationMap markers={mapMarkers} heightClassName="h-[260px]" defaultZoom={6} />
                  {officeDisclaimer && (
                    <p className="text-[11px] leading-relaxed text-slate-500">
                      {officeDisclaimer}
                    </p>
                  )}

                  {/* Office Cards */}
                  {officesLoading ? (
                    <div className="py-8">
                      <LoadingSpinner size="sm" />
                    </div>
                  ) : offices.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-sand-200 bg-sand-50 p-4 text-center text-xs text-slate-500">
                      {isTe
                        ? 'ఎంచుకున్న ఫిల్టర్లకు కార్యాలయాలు కనుగొనబడలేదు.'
                        : 'No matching offices found. Try switching to All Offices or All Districts.'}
                    </p>
                  ) : (
                    <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
                      {offices.map((office) => (
                        <article
                          key={office.id}
                          className={`rounded-xl border p-4 text-xs transition ${
                            focusedOfficeId === office.id
                              ? 'border-teal-500 bg-teal-50/50'
                              : 'border-sand-200 bg-sand-50/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-extrabold text-ocean-900">
                                {isTe && office.name_te ? office.name_te : office.name}
                              </h3>
                              <p className="mt-0.5 font-semibold text-teal-700">
                                {office.designation}
                              </p>
                            </div>
                            {office.distance_km != null && (
                              <span className="shrink-0 rounded-full bg-ocean-900 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                {office.distance_km} km
                              </span>
                            )}
                          </div>

                          <p className="mt-2 flex items-start gap-1.5 text-slate-700">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{office.address}</span>
                          </p>

                          <p className="mt-1.5 flex items-center gap-1.5 text-slate-600">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>
                              {office.working_hours ||
                                (isTe
                                  ? 'పనివేళలు: కార్యాలయంలో నిర్ధారించుకోండి'
                                  : 'Hours: Confirm with department')}
                            </span>
                          </p>

                          {/* Contact Phone / Unavailable note */}
                          <div className="mt-2.5 rounded-lg border border-sand-200 bg-white p-2.5">
                            {office.phone ? (
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-mono text-sm font-extrabold text-ocean-900">
                                    {office.phone}
                                  </p>
                                  {office.alternate_phone && (
                                    <p className="font-mono text-[11px] text-slate-500">
                                      Alt: {office.alternate_phone}
                                    </p>
                                  )}
                                </div>
                                {office.dial_number && (
                                  <a
                                    href={`tel:${office.dial_number}`}
                                    className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-500"
                                  >
                                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                                    {isTe ? 'కాల్' : 'Call'}
                                  </a>
                                )}
                              </div>
                            ) : (
                              <p className="font-semibold text-amber-800">
                                {office.contact_display}
                              </p>
                            )}
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            {office.google_maps_url && (
                              <a
                                href={office.google_maps_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-sand-300 bg-white px-2.5 py-1 text-[11px] font-bold text-ocean-900 hover:bg-sand-100"
                              >
                                <Navigation className="h-3 w-3" aria-hidden="true" />
                                {isTe ? 'దిశలు (Maps)' : 'Directions'}
                              </a>
                            )}
                            {office.website && (
                              <a
                                href={office.website}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
                              >
                                {isTe ? 'వెబ్‌సైట్' : 'Website'}
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                          </div>

                          <p className="mt-2 text-[10px] text-slate-400">
                            Source: {office.source_name}
                            {office.last_verified ? ` · Verified ${office.last_verified}` : ''}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
