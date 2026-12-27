import {
  LogOut,
  MapPin,
  Phone,
  RefreshCw,
  UserCheck,
  UserCircle2,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { CaseCard } from '../components/CaseCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useApp } from '../context/AppContext';
import { AP_COASTAL_DISTRICTS } from '../i18n/translations';
import { api, ApiError } from '../services/api';
import type { PreferredLanguage, UserCaseSummary } from '../types/api';

export function ProfilePage() {
  const { t, user, setUser, language, setLanguage, userLoading } = useApp();
  const navigate = useNavigate();

  // Create form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(language);
  const [consentToMemory, setConsentToMemory] = useState(false);

  // Load existing by ID
  const [lookupId, setLookupId] = useState('');

  // Status feedback
  const [submitting, setSubmitting] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Associated cases
  const [cases, setCases] = useState<UserCaseSummary[]>([]);
  const [casesLoading, setCasesLoading] = useState(false);
  const [casesError, setCasesError] = useState<string | null>(null);

  const loadUserCases = useCallback(async (userId: number) => {
    setCasesLoading(true);
    setCasesError(null);
    try {
      const res = await api.getUserCases(userId);
      setCases(res.cases || []);
    } catch (err) {
      setCasesError(
        err instanceof ApiError ? err.message : 'Could not load associated cases.'
      );
    } finally {
      setCasesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadUserCases(user.id);
    } else {
      setCases([]);
    }
  }, [user, loadUserCases]);

  const handleCreateProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!name.trim()) {
      setError(t.profile.nameRequiredError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createUser({
        name: name.trim(),
        phone: phone.trim() || null,
        village: village.trim() || undefined,
        district: district || undefined,
        preferred_language: preferredLanguage,
        consent_to_memory: consentToMemory,
      });

      setUser(res.user);
      if (res.user.preferred_language === 'Telugu' || res.user.preferred_language === 'English') {
        setLanguage(res.user.preferred_language);
      }
      setSuccess(t.profile.createdSuccess);
      setName('');
      setPhone('');
      setVillage('');
      setDistrict('');
      setConsentToMemory(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not create profile.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadExisting = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const id = Number(lookupId.trim());
    if (!Number.isInteger(id) || id <= 0) {
      setError(t.profile.invalidUserIdError);
      return;
    }

    setLoadingExisting(true);
    try {
      const res = await api.getUser(id);
      setUser(res.user);
      if (res.user.preferred_language === 'Telugu' || res.user.preferred_language === 'English') {
        setLanguage(res.user.preferred_language);
      }
      setLookupId('');
      setSuccess(t.profile.loadedSuccess);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load profile.'
      );
    } finally {
      setLoadingExisting(false);
    }
  };

  if (userLoading) {
    return (
      <div className="rounded-2xl border border-sand-200 bg-white py-16 shadow-xs">
        <LoadingSpinner size="lg" label={t.common.loading} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ocean-900 sm:text-3xl">
          {t.profile.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{t.profile.subtitle}</p>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {success && <AlertBanner variant="success">{success}</AlertBanner>}

      {user ? (
        <div className="space-y-6">
          {/* Active Profile Card */}
          <section className="rounded-2xl border border-sand-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-4 border-b border-sand-100 pb-5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 border border-teal-200">
                  <UserCheck className="h-7 w-7" aria-hidden="true" />
                </div>
                <div>
                  <span className="inline-flex rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800 border border-teal-200">
                    {t.profile.userIdLabel}: #{user.id}
                  </span>
                  <h2 className="mt-1 text-2xl font-extrabold text-ocean-900">{user.name}</h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setUser(null);
                  setSuccess(null);
                  setError(null);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-sand-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:border-rose-300 hover:text-rose-700"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {t.profile.signOutButton}
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-sand-100 bg-sand-50 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.profile.phoneLabel}
                </p>
                <p className="mt-1 font-bold text-ocean-900">{user.phone || '—'}</p>
              </div>

              <div className="rounded-xl border border-sand-100 bg-sand-50 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.profile.villageLabel}
                </p>
                <p className="mt-1 font-bold text-ocean-900">{user.village || '—'}</p>
              </div>

              <div className="rounded-xl border border-sand-100 bg-sand-50 p-3.5">
                <p className="text-xs font-semibold text-slate-500">{t.profile.districtLabel}</p>
                <p className="mt-1 font-bold text-ocean-900">{user.district || '—'}</p>
              </div>

              <div className="rounded-xl border border-sand-100 bg-sand-50 p-3.5">
                <p className="text-xs font-semibold text-slate-500">
                  {t.profile.preferredLangLabel}
                </p>
                <p className="mt-1 font-bold text-ocean-900">{user.preferred_language}</p>
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-500">{t.profile.localOnlyHint}</p>
          </section>

          {/* Associated Cases */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-ocean-900">
                {t.profile.associatedCasesTitle} ({cases.length})
              </h2>
              <button
                type="button"
                onClick={() => void loadUserCases(user.id)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {t.profile.refreshCases}
              </button>
            </div>

            {casesLoading ? (
              <div className="rounded-2xl border border-sand-200 bg-white py-10 shadow-xs">
                <LoadingSpinner label={t.common.loading} />
              </div>
            ) : casesError ? (
              <AlertBanner variant="error">{casesError}</AlertBanner>
            ) : cases.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-sand-200 bg-white p-10 text-center text-sm text-slate-500">
                {t.profile.noAssociatedCases}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {cases.map((item) => (
                  <CaseCard
                    key={item.case_reference}
                    caseReference={item.case_reference}
                    fishermanName={item.fisherman_name}
                    incidentType={item.incident_type}
                    location={item.location}
                    status={item.status}
                    onSelect={(ref) => navigate(`/track?ref=${encodeURIComponent(ref)}`)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Create New Profile Form */}
          <form
            onSubmit={(e) => void handleCreateProfile(e)}
            className="space-y-4 rounded-2xl border border-sand-200 bg-white p-6 shadow-xs lg:col-span-7"
          >
            <div className="flex items-center gap-2.5 border-b border-sand-100 pb-3.5">
              <UserPlus className="h-5 w-5 text-teal-600" aria-hidden="true" />
              <h2 className="text-lg font-extrabold text-ocean-900">
                {t.profile.createProfileTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="profile-name" className="mb-1 block text-sm font-bold text-ocean-900">
                  {t.profile.nameLabel} <span className="text-rose-600">*</span>
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t.profile.namePlaceholder}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label htmlFor="profile-phone" className="mb-1 block text-sm font-bold text-ocean-900">
                  {t.profile.phoneLabel}
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.profile.phonePlaceholder}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label htmlFor="profile-lang" className="mb-1 block text-sm font-bold text-ocean-900">
                  {t.profile.preferredLangLabel}
                </label>
                <select
                  id="profile-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="Telugu">Telugu (తెలుగు)</option>
                  <option value="English">English</option>
                </select>
              </div>

              <div>
                <label htmlFor="profile-village" className="mb-1 block text-sm font-bold text-ocean-900">
                  {t.profile.villageLabel}
                </label>
                <input
                  id="profile-village"
                  type="text"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  placeholder={t.profile.villagePlaceholder}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label htmlFor="profile-district" className="mb-1 block text-sm font-bold text-ocean-900">
                  {t.profile.districtLabel}
                </label>
                <select
                  id="profile-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="">{t.profile.districtPlaceholder}</option>
                  {AP_COASTAL_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-sand-200 bg-sand-50 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={consentToMemory}
                onChange={(e) => setConsentToMemory(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-sand-300 text-teal-600 focus:ring-teal-500"
              />
              <span className="text-xs leading-relaxed text-slate-700">
                <strong className="block text-sm text-ocean-900">
                  {t.profile.memoryConsentLabel}
                </strong>
                {t.profile.memoryConsentDesc}
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-teal-500 disabled:opacity-60"
            >
              {submitting ? (
                <LoadingSpinner size="sm" className="flex-row [&_svg]:text-white" />
              ) : (
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              )}
              {submitting ? t.profile.creating : t.profile.createButton}
            </button>
          </form>

          {/* Load Existing Profile */}
          <form
            onSubmit={(e) => void handleLoadExisting(e)}
            className="flex flex-col justify-between rounded-2xl border border-sand-200 bg-white p-6 shadow-xs lg:col-span-5"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 border-b border-sand-100 pb-3.5">
                <UserCircle2 className="h-5 w-5 text-ocean-900" aria-hidden="true" />
                <h2 className="text-lg font-extrabold text-ocean-900">
                  {t.profile.loadExistingTitle}
                </h2>
              </div>

              <p className="text-sm leading-relaxed text-slate-600">
                {t.profile.noProfileDesc}
              </p>

              <div>
                <label htmlFor="lookup-user-id" className="mb-1 block text-sm font-bold text-ocean-900">
                  {t.profile.userIdLabel}
                </label>
                <input
                  id="lookup-user-id"
                  type="number"
                  min={1}
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value)}
                  placeholder={t.profile.loadPlaceholder}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={loadingExisting || !lookupId.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ocean-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-ocean-800 disabled:opacity-50"
              >
                {loadingExisting ? t.common.loading : t.profile.loadButton}
              </button>
            </div>

            <p className="mt-6 rounded-xl bg-sand-50 p-3 text-xs text-slate-500 border border-sand-100">
              {t.profile.localOnlyHint}
            </p>
          </form>
        </div>
      )}
    </div>
  );
}
