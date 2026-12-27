import {
  Check,
  CheckCircle2,
  Copy,
  FileWarning,
  SearchCheck,
  UserCircle2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import { ALLOWED_INCIDENT_TYPES, type CaseDetail, type IncidentType } from '../types/api';

export function ReportIncidentPage() {
  const { t, user } = useApp();
  const navigate = useNavigate();

  const [fishermanName, setFishermanName] = useState('');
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

    setSubmitting(true);
    try {
      const res = await api.createCase({
        fisherman_name: fishermanName.trim(),
        incident_type: incidentType,
        description: description.trim(),
        location: location.trim(),
        incident_date: incidentDate || undefined,
        user_id: user?.id,
      });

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
