import {
  Check,
  CheckCircle2,
  Copy,
  FileWarning,
  LocateFixed,
  SearchCheck,
  UserCircle2,
} from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import { ALLOWED_INCIDENT_TYPES, type CaseDetail, type IncidentType } from '../types/api';

export function ReportIncidentPage() {
  const { t, user, language } = useApp();
  const isTe = language === 'Telugu';
  const navigate = useNavigate();

  const [fishermanName, setFishermanName] = useState('');
  const [fishermanPhone, setFishermanPhone] = useState('');
  const [boatName, setBoatName] = useState('');
  const [boatReg, setBoatReg] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [fishingArea, setFishingArea] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState(
    user?.emergency_contact_name || ''
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    user?.emergency_contact_phone || ''
  );
  const [lastLat, setLastLat] = useState('');
  const [lastLng, setLastLng] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [incidentType, setIncidentType] = useState<IncidentType>('missing_fisherman');
  const [incidentDate, setIncidentDate] = useState(() =>
    new Date().toISOString().split('T')[0]
  );
  const [location, setLocation] = useState(
    user?.village && user?.district
      ? `${user.village}, ${user.district}`
      : user?.village || user?.district || ''
  );
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCase, setCreatedCase] = useState<CaseDetail | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCaptureGps = () => {
    if (!('geolocation' in navigator)) {
      setError(isTe ? 'ఈ పరికరంలో GPS అందుబాటులో లేదు.' : 'GPS is not supported on this device.');
      return;
    }
    setError(null);
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLastLat(pos.coords.latitude.toFixed(6));
        setLastLng(pos.coords.longitude.toFixed(6));
        setGpsLoading(false);
      },
      () => {
        setError(
          isTe
            ? 'GPS స్థానం పొందలేకపోయాము. అనుమతిని తనిఖీ చేయండి.'
            : 'Could not read GPS location. Please allow location permission or enter manually.'
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setPhotoFile(null);
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['png', 'jpg', 'jpeg'].includes(ext)) {
      setError(isTe ? 'PNG, JPG లేదా JPEG ఫోటో మాత్రమే అనుమతించబడుతుంది.' : 'Only PNG, JPG, or JPEG photos are allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(isTe ? 'ఫోటో పరిమాణం 5 MB లోపు ఉండాలి.' : 'Maximum photo size is 5 MB.');
      e.target.value = '';
      return;
    }
    setError(null);
    setPhotoFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (
      !fishermanName.trim() ||
      !location.trim() ||
      !description.trim()
    ) {
      setError(t.report.validationError);
      return;
    }

    const parsedLat = lastLat.trim() ? Number(lastLat) : undefined;
    const parsedLng = lastLng.trim() ? Number(lastLng) : undefined;
    if (
      (parsedLat !== undefined && !Number.isFinite(parsedLat)) ||
      (parsedLng !== undefined && !Number.isFinite(parsedLng))
    ) {
      setError(isTe ? 'సరైన GPS అక్షాంశం/రేఖాంశం నమోదు చేయండి.' : 'Enter valid numeric latitude and longitude.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createCase({
        fisherman_name: fishermanName.trim(),
        incident_type: incidentType,
        description: description.trim(),
        location: location.trim(),
        incident_date: incidentDate || undefined,
        user_id: user?.id,
        fisherman_phone: fishermanPhone.trim() || undefined,
        boat_name: boatName.trim() || undefined,
        boat_registration: boatReg.trim() || undefined,
        departure_time: departureTime.trim() || undefined,
        fishing_area: fishingArea.trim() || undefined,
        emergency_contact_name: emergencyContactName.trim() || undefined,
        emergency_contact_phone: emergencyContactPhone.trim() || undefined,
        last_known_lat: parsedLat,
        last_known_lng: parsedLng,
        last_known_location_time:
          parsedLat !== undefined && parsedLng !== undefined
            ? new Date().toISOString()
            : undefined,
      });

      if (photoFile) {
        try {
          await api.uploadCasePhoto(res.case.case_reference, photoFile);
        } catch {
          // Case is already saved; user can retry photo later
        }
      }

      setCreatedCase(res.case);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not submit incident report. Please check the Flask backend.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReference = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const resetForm = () => {
    setCreatedCase(null);
    setFishermanName('');
    setIncidentType('missing_fisherman');
    setDescription('');
    setError(null);
  };

  if (createdCase) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>

          <h1 className="mt-4 text-2xl font-extrabold text-ocean-900">
            {t.report.successTitle}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {t.report.successSubtitle}
          </p>

          <div className="mt-6 rounded-xl border border-teal-200 bg-teal-50/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              {t.report.referenceLabel}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-3">
              <span className="font-mono text-2xl font-extrabold tracking-wide text-ocean-900">
                {createdCase.case_reference}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyReference(createdCase.case_reference)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-bold text-teal-800 transition hover:bg-teal-50"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    {t.common.copied}
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.common.copy}
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">{t.report.uploadDocOptional}</p>

          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() =>
                navigate(`/track?ref=${encodeURIComponent(createdCase.case_reference)}`)
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-teal-500"
            >
              <SearchCheck className="h-4 w-4" aria-hidden="true" />
              {t.report.trackThisCase}
            </button>

            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-sand-200 bg-white px-5 py-3 text-sm font-semibold text-ocean-900 transition hover:bg-sand-50"
            >
              {t.report.reportAnother}
            </button>
          </div>
        </div>

        <AlertBanner variant="info" title={t.common.prototypeNoticeTitle}>
          {t.common.prototypeNoticeBody}
        </AlertBanner>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ocean-900 sm:text-3xl">
          {t.report.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{t.report.subtitle}</p>
      </div>

      <AlertBanner variant="warning" title={t.report.emergencyBannerTitle}>
        {t.report.emergencyBannerBody}
      </AlertBanner>

      {/* Active profile note */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sand-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
        <div className="flex items-center gap-2">
          <UserCircle2 className="h-4 w-4 text-teal-600" aria-hidden="true" />
          {user ? (
            <span>
              {t.report.linkProfileNote}{' '}
              <strong className="text-ocean-900">
                {user.name} (ID #{user.id})
              </strong>
            </span>
          ) : (
            <span>{t.report.noProfileNote}</span>
          )}
        </div>
        {!user && (
          <Link to="/profile" className="font-bold text-teal-700 hover:underline">
            {t.report.createProfileLink}
          </Link>
        )}
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-5 rounded-2xl border border-sand-200 bg-white p-5 shadow-xs sm:p-7"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {/* Fisherman Name */}
          <div className="sm:col-span-2">
            <label
              htmlFor="fisherman-name"
              className="mb-1.5 block text-sm font-bold text-ocean-900"
            >
              {t.report.fishermanName} <span className="text-rose-600">*</span>
            </label>
            <input
              id="fisherman-name"
              type="text"
              required
              value={fishermanName}
              onChange={(e) => setFishermanName(e.target.value)}
              placeholder={t.report.fishermanNamePlaceholder}
              className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-3 text-sm text-ocean-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          {/* Incident Type */}
          <div>
            <label
              htmlFor="incident-type"
              className="mb-1.5 block text-sm font-bold text-ocean-900"
            >
              {t.report.incidentType} <span className="text-rose-600">*</span>
            </label>
            <select
              id="incident-type"
              value={incidentType}
              onChange={(e) => setIncidentType(e.target.value as IncidentType)}
              className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-3 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            >
              {ALLOWED_INCIDENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t.incidentTypes[type]}
                </option>
              ))}
            </select>
          </div>

          {/* Incident Date */}
          <div>
            <label
              htmlFor="incident-date"
              className="mb-1.5 block text-sm font-bold text-ocean-900"
            >
              {t.report.incidentDate}{' '}
              <span className="text-xs font-normal text-slate-400">({t.common.optional})</span>
            </label>
            <input
              id="incident-date"
              type="date"
              value={incidentDate}
              onChange={(e) => setIncidentDate(e.target.value)}
              className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-3 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          {/* Location */}
          <div className="sm:col-span-2">
            <label
              htmlFor="location"
              className="mb-1.5 block text-sm font-bold text-ocean-900"
            >
              {t.report.location} <span className="text-rose-600">*</span>
            </label>
            <input
              id="location"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t.report.locationPlaceholder}
              className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-3 text-sm text-ocean-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          {/* Missing fisherman & boat details */}
          <div className="sm:col-span-2 rounded-xl border border-sand-200 bg-sand-50/50 p-4 space-y-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-ocean-900">
              {isTe ? 'పడవ, ఫోన్ & చివరి స్థానం వివరాలు (ఐచ్ఛికం)' : 'Fisherman, Boat & Last Known Location Details (Optional)'}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="tel"
                value={fishermanPhone}
                onChange={(e) => setFishermanPhone(e.target.value)}
                placeholder={isTe ? 'మత్స్యకారుని ఫోన్ నంబర్' : 'Fisherman phone number'}
                className="rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:outline-none"
              />
              <input
                type="text"
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
                placeholder={isTe ? 'బయలుదేరిన సమయం (ఉదా. ఉదయం 5:00)' : 'Departure time (e.g. 28 Dec, 05:00 AM)'}
                className="rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:outline-none"
              />
              <input
                type="text"
                value={boatName}
                onChange={(e) => setBoatName(e.target.value)}
                placeholder={isTe ? 'పడవ పేరు' : 'Boat name'}
                className="rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:outline-none"
              />
              <input
                type="text"
                value={boatReg}
                onChange={(e) => setBoatReg(e.target.value)}
                placeholder={isTe ? 'పడవ రిజిస్ట్రేషన్ నంబర్' : 'Boat registration number'}
                className="rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:outline-none"
              />
              <input
                type="text"
                value={fishingArea}
                onChange={(e) => setFishingArea(e.target.value)}
                placeholder={isTe ? 'చేపల వేట ప్రాంతం / హార్బర్' : 'Fishing area / harbour'}
                className="rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:outline-none sm:col-span-2"
              />
              <input
                type="text"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder={isTe ? 'అత్యవసర సంప్రదింపు పేరు' : 'Emergency contact name'}
                className="rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:outline-none"
              />
              <input
                type="tel"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                placeholder={isTe ? 'అత్యవసర ఫోన్ నంబర్' : 'Emergency contact phone'}
                className="rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:outline-none"
              />
              <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row">
                <input
                  type="text"
                  value={lastLat}
                  onChange={(e) => setLastLat(e.target.value)}
                  placeholder="Last known latitude"
                  className="flex-1 rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 font-mono text-xs text-ocean-900 focus:border-teal-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={lastLng}
                  onChange={(e) => setLastLng(e.target.value)}
                  placeholder="Last known longitude"
                  className="flex-1 rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 font-mono text-xs text-ocean-900 focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCaptureGps}
                  disabled={gpsLoading}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2.5 text-xs font-bold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  {gpsLoading ? '...' : isTe ? 'నా GPS' : 'Use My GPS'}
                </button>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="fisherman-photo" className="mb-1 block text-xs font-bold text-slate-700">
                  {isTe ? 'మత్స్యకారుని ఫోటో (PNG/JPG, గరిష్టం 5 MB)' : 'Fisherman Photograph (PNG/JPG, max 5 MB)'}
                </label>
                <input
                  id="fisherman-photo"
                  type="file"
                  accept=".png,.jpg,.jpeg"
                  onChange={handlePhotoChange}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-ocean-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-ocean-800"
                />
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="sm:col-span-2">
            <label
              htmlFor="description"
              className="mb-1.5 block text-sm font-bold text-ocean-900"
            >
              {t.report.description} <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="description"
              required
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.report.descriptionPlaceholder}
              className="w-full resize-y rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-3 text-sm leading-relaxed text-ocean-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-sand-100 pt-4">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-500 disabled:opacity-60 sm:w-auto"
          >
            {submitting ? (
              <LoadingSpinner size="sm" className="flex-row [&_svg]:text-white" />
            ) : (
              <FileWarning className="h-4 w-4" aria-hidden="true" />
            )}
            {submitting ? t.report.submitting : t.report.submitButton}
          </button>
        </div>
      </form>
    </div>
  );
}
