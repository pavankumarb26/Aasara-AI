import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  IndianRupee,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import type { AssistanceData } from '../types/api';
import {
  formatCurrencyINR,
  formatDate,
  formatSchemeStatus,
  humanizeKey,
} from '../utils/formatters';

export function AssistancePage() {
  const { t, language } = useApp();

  const [data, setData] = useState<AssistanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAssistance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAssistance();
      setData(res.data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not load government assistance schemes from the backend.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssistance();
  }, [loadAssistance]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ocean-900 sm:text-3xl">
            {t.assistance.title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            {t.assistance.subtitle}
          </p>
        </div>

        {data && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-sand-200 bg-white px-3 py-1.5 font-semibold text-slate-700 shadow-xs">
              {t.assistance.stateLabel}: <strong className="text-ocean-900">{data.state}</strong>
            </span>
            <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800">
              {t.assistance.lastVerified}: {formatDate(data.last_verified, language)}
            </span>
          </div>
        )}
      </div>

      {/* Important Family Reminder */}
      <AlertBanner variant="info" title={t.assistance.importantNoteTitle}>
        {t.assistance.importantNoteBody}
      </AlertBanner>

      {loading ? (
        <div className="rounded-2xl border border-sand-200 bg-white py-16 shadow-xs">
          <LoadingSpinner size="lg" label={t.common.loading} />
        </div>
      ) : error ? (
        <AlertBanner variant="error">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void loadAssistance()}
            className="mt-2 font-bold underline"
          >
            {t.common.retry}
          </button>
        </AlertBanner>
      ) : !data || data.schemes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sand-200 bg-white p-10 text-center text-sm text-slate-500">
          {t.assistance.noSchemes}
        </div>
      ) : (
        <div className="space-y-8">
          {data.schemes.map((scheme) => {
            const currency = scheme.benefits?.currency || 'INR';
            const benefitEntries = Object.entries(scheme.benefits || {}).filter(
              ([key, val]) => key !== 'currency' && typeof val === 'number'
            ) as [string, number][];

            const timelineEntries = Object.entries(scheme.claim_timelines || {}).filter(
              ([, val]) => typeof val === 'number'
            ) as [string, number][];

            return (
              <article
                key={scheme.id}
                className="overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-sm"
              >
                {/* Scheme Header */}
                <div className="border-b border-sand-200 bg-ocean-900 p-6 text-white">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-200 border border-emerald-400/30">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.assistance.verifiedBadge}
                    </span>
                    {scheme.status && (
                      <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200">
                        {formatSchemeStatus(scheme.status)}
                      </span>
                    )}
                  </div>

                  <h2 className="mt-3 text-2xl font-extrabold tracking-tight">
                    {scheme.name}
                  </h2>

                  {scheme.parent_scheme && (
                    <p className="mt-1 text-sm text-teal-200">
                      {t.assistance.parentScheme}: {scheme.parent_scheme}
                    </p>
                  )}

                  {(scheme.valid_from || scheme.valid_until) && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                      <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.assistance.policyPeriod}: {formatDate(scheme.valid_from, language)} —{' '}
                      {formatDate(scheme.valid_until, language)}
                    </p>
                  )}
                </div>

                {/* VERIFIED SECTION */}
                <div className="space-y-6 p-6">
                  <div className="flex items-center gap-2 border-b border-emerald-100 pb-2.5">
                    <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                    <h3 className="text-base font-extrabold text-emerald-900">
                      {t.assistance.verifiedSectionTitle}
                    </h3>
                  </div>

                  {/* Benefit Amounts */}
                  {benefitEntries.length > 0 && (
                    <div>
                      <h4 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-ocean-900">
                        <IndianRupee className="h-4 w-4 text-teal-600" aria-hidden="true" />
                        {t.assistance.benefitsTitle}
                      </h4>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {benefitEntries.map(([key, value]) => (
                          <div
                            key={key}
                            className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4"
                          >
                            <p className="text-xs font-semibold text-emerald-900">
                              {t.assistance.benefitLabels[key] || humanizeKey(key)}
                            </p>
                            <p className="mt-1.5 text-xl font-extrabold text-ocean-900">
                              {formatCurrencyINR(value, currency)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Claim Timelines */}
                  {timelineEntries.length > 0 && (
                    <div>
                      <h4 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-ocean-900">
                        <CalendarClock className="h-4 w-4 text-teal-600" aria-hidden="true" />
                        {t.assistance.timelinesTitle}
                      </h4>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {timelineEntries.map(([key, days]) => (
                          <div
                            key={key}
                            className="flex items-center justify-between rounded-xl border border-sand-200 bg-sand-50 p-4"
                          >
                            <span className="text-sm font-semibold text-slate-700">
                              {t.assistance.timelineLabels[key] || humanizeKey(key)}
                            </span>
                            <span className="rounded-lg bg-ocean-900 px-3 py-1 text-sm font-extrabold text-white">
                              {days} {t.assistance.daysUnit}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Eligibility & Application Notes */}
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                    {scheme.eligibility_notes && scheme.eligibility_notes.length > 0 && (
                      <div className="rounded-xl border border-sand-200 bg-sand-50/70 p-4">
                        <h4 className="flex items-center gap-1.5 text-sm font-bold text-ocean-900">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                          {t.assistance.eligibilityTitle}
                        </h4>
                        <ul className="mt-3 space-y-2 text-sm text-slate-700">
                          {scheme.eligibility_notes.map((note, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                              <span>{note}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {scheme.application_notes && scheme.application_notes.length > 0 && (
                      <div className="rounded-xl border border-sand-200 bg-sand-50/70 p-4">
                        <h4 className="flex items-center gap-1.5 text-sm font-bold text-ocean-900">
                          <ClipboardList className="h-4 w-4 text-teal-600" aria-hidden="true" />
                          {t.assistance.applicationStepsTitle}
                        </h4>
                        <ul className="mt-3 space-y-2 text-sm text-slate-700">
                          {scheme.application_notes.map((note, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-teal-600 text-[10px] font-bold text-white">
                                {idx + 1}
                              </span>
                              <span>{note}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Official Source */}
                  {scheme.source && (
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-sky-800">
                          {t.assistance.officialSourceTitle}
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-ocean-900">
                          {scheme.source.title}
                        </p>
                        <p className="text-xs text-slate-600">
                          {t.assistance.publishedDate}: {formatDate(scheme.source.published, language)}
                        </p>
                      </div>
                      <a
                        href={scheme.source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-600"
                      >
                        {t.assistance.openSource}
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  )}
                </div>

                {/* UNVERIFIED SECTION - Visually distinct amber block */}
                {scheme.unverified_information && scheme.unverified_information.length > 0 && (
                  <div className="border-t-2 border-dashed border-amber-300 bg-amber-50 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-base font-extrabold text-amber-950">
                        <ShieldAlert className="h-5 w-5 text-amber-600" aria-hidden="true" />
                        {t.assistance.unverifiedSectionTitle}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {t.assistance.unverifiedBadge}
                      </span>
                    </div>

                    <p className="mt-2 text-sm text-amber-900/90">
                      {t.assistance.unverifiedDesc}
                    </p>

                    <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {scheme.unverified_information.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-white/85 px-3.5 py-2.5 text-sm font-semibold text-amber-950"
                        >
                          <AlertTriangle
                            className="h-4 w-4 shrink-0 text-amber-600"
                            aria-hidden="true"
                          />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
