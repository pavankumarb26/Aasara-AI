import {
  KeyRound,
  LogIn,
  LogOut,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserCircle2,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { CaseCard } from '../components/CaseCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useApp } from '../context/AppContext';
import { AP_COASTAL_DISTRICTS } from '../i18n/translations';
import { api, ApiError } from '../services/api';
import type { PreferredLanguage, UserCaseSummary } from '../types/api';

type AuthTab = 'login' | 'register';

export function ProfilePage() {
  const {
    t,
    user,
    setUser,
    isAuthenticated,
    setAuthSession,
    logout,
    language,
    setLanguage,
    userLoading,
  } = useApp();
  const isTe = language === 'Telugu';
  const navigate = useNavigate();

  const [tab, setTab] = useState<AuthTab>('login');

  // Login form
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'fisherman' | 'family'>('family');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(language);
  const [consentToMemory, setConsentToMemory] = useState(false);

  // Legacy lookup by ID (collapsible for backward compatibility)
  const [showLegacy, setShowLegacy] = useState(false);
  const [lookupId, setLookupId] = useState('');

  // Feedback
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

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!loginIdentifier.trim() || !loginPassword) {
      setError(
        isTe
          ? 'ఫోన్ నంబర్/యూజర్‌నేమ్ మరియు పాస్‌వర్డ్ నమోదు చేయండి.'
          : 'Enter your phone number or username and password.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.login({
        identifier: loginIdentifier.trim(),
        password: loginPassword,
      });
      setAuthSession(res.token, res.user);
      setLoginPassword('');
      setSuccess(isTe ? 'విజయవంతంగా సైన్ ఇన్ అయ్యారు.' : 'Signed in successfully.');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isTe
          ? 'సైన్ ఇన్ విఫలమైంది.'
          : 'Could not sign in.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!name.trim()) {
      setError(t.profile.nameRequiredError);
      return;
    }
    if (!phone.trim() && !username.trim()) {
      setError(
        isTe
          ? 'దయచేసి ఫోన్ నంబర్ లేదా యూజర్‌నేమ్ నమోదు చేయండి.'
          : 'Please provide a phone number or a username.'
      );
      return;
    }
    if (password.length < 6) {
      setError(
        isTe
          ? 'పాస్‌వర్డ్ కనీసం 6 అక్షరాలు ఉండాలి.'
          : 'Password must be at least 6 characters long.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.register({
        name: name.trim(),
        phone: phone.trim() || undefined,
        username: username.trim() || undefined,
        password,
        role,
        village: village.trim() || undefined,
        district: district || undefined,
        preferred_language: preferredLanguage,
        consent_to_memory: consentToMemory,
        emergency_contact_name: emergencyContactName.trim() || undefined,
        emergency_contact_phone: emergencyContactPhone.trim() || undefined,
      });

      setAuthSession(res.token, res.user);
      setSuccess(
        isTe
          ? 'ఖాతా సురక్షితంగా సృష్టించబడింది మరియు సైన్ ఇన్ అయ్యారు.'
          : 'Account created securely and signed in.'
      );
      setName('');
      setPhone('');
      setUsername('');
      setPassword('');
      setVillage('');
      setDistrict('');
      setEmergencyContactName('');
      setEmergencyContactPhone('');
      setConsentToMemory(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not create account.'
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
      setSuccess(
        isTe
          ? 'పాత ప్రోటోటైప్ ప్రొఫైల్ లోడ్ చేయబడింది (లొకేషన్ ట్రాకింగ్ కోసం పాస్‌వర్డ్ ఖాతా అవసరం).'
          : 'Legacy profile loaded for viewing cases. Create a password account for private location tracking.'
      );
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
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-teal-200 bg-teal-50 text-teal-700">
                  <UserCheck className="h-7 w-7" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                      {t.profile.userIdLabel}: #{user.id}
                    </span>
                    {isAuthenticated ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {isTe ? 'సురక్షిత సైన్ ఇన్' : 'Authenticated'}
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                        {isTe ? 'పాత ప్రోటోటైప్ ప్రొఫైల్' : 'Legacy Read-Only'}
                      </span>
                    )}
                    {user.role && (
                      <span className="rounded-full bg-sand-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-700">
                        {user.role}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 text-2xl font-extrabold text-ocean-900">{user.name}</h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  void logout();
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
                <p className="mt-1 font-bold text-ocean-900">
                  {user.phone || user.username || '—'}
                </p>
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

            {(user.emergency_contact_name || user.emergency_contact_phone) && (
              <div className="mt-4 rounded-xl border border-red-100 bg-red-50/50 p-3.5 text-xs text-red-900">
                <strong className="font-bold">
                  {isTe ? 'అత్యవసర సంప్రదింపు:' : 'Emergency Contact:'}
                </strong>{' '}
                {user.emergency_contact_name || '—'}{' '}
                {user.emergency_contact_phone ? `· ${user.emergency_contact_phone}` : ''}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                to="/safety-tracking"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-500"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {isTe ? 'భద్రత & లొకేషన్ ట్రాకింగ్' : 'Open Safety Tracking'}
              </Link>
              {!isAuthenticated && (
                <p className="self-center text-xs text-amber-800">
                  {isTe
                    ? 'లొకేషన్ ట్రాకింగ్ ఉపయోగించడానికి సైన్ అవుట్ చేసి పాస్‌వర్డ్ ఖాతాతో సైన్ ఇన్ చేయండి.'
                    : 'Sign out and register/sign in with a password to use private location tracking.'}
                </p>
              )}
            </div>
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
        <div className="mx-auto max-w-2xl space-y-6">
          {/* Tabs */}
          <div className="grid grid-cols-2 rounded-2xl border border-sand-200 bg-white p-1.5 shadow-xs">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                tab === 'login'
                  ? 'bg-ocean-900 text-white'
                  : 'text-slate-600 hover:text-ocean-900'
              }`}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {isTe ? 'సైన్ ఇన్' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                tab === 'register'
                  ? 'bg-ocean-900 text-white'
                  : 'text-slate-600 hover:text-ocean-900'
              }`}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {isTe ? 'కొత్త ఖాతా' : 'Create Account'}
            </button>
          </div>

          {tab === 'login' ? (
            <form
              onSubmit={(e) => void handleLogin(e)}
              className="space-y-4 rounded-2xl border border-sand-200 bg-white p-6 shadow-xs"
            >
              <div className="flex items-center gap-2 border-b border-sand-100 pb-3">
                <KeyRound className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h2 className="text-lg font-extrabold text-ocean-900">
                  {isTe ? 'మీ ఖాతాలో సైన్ ఇన్ చేయండి' : 'Sign In to Matsya Aasara'}
                </h2>
              </div>

              <div>
                <label htmlFor="login-id" className="mb-1 block text-sm font-bold text-ocean-900">
                  {isTe ? 'ఫోన్ నంబర్ లేదా యూజర్‌నేమ్' : 'Phone Number or Username'}
                </label>
                <input
                  id="login-id"
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder={isTe ? 'ఉదా. 9876543210 లేదా ramesh_vsp' : 'e.g. 9876543210 or ramesh_vsp'}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label htmlFor="login-pw" className="mb-1 block text-sm font-bold text-ocean-900">
                  {isTe ? 'పాస్‌వర్డ్' : 'Password'}
                </label>
                <input
                  id="login-pw"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-teal-500 disabled:opacity-60"
              >
                {submitting ? <LoadingSpinner size="sm" className="[&_svg]:text-white" /> : <LogIn className="h-4 w-4" />}
                {isTe ? 'సైన్ ఇన్ చేయండి' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => void handleRegister(e)}
              className="space-y-4 rounded-2xl border border-sand-200 bg-white p-6 shadow-xs"
            >
              <div className="flex items-center gap-2 border-b border-sand-100 pb-3">
                <UserPlus className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h2 className="text-lg font-extrabold text-ocean-900">
                  {isTe ? 'సురక్షిత ఖాతా సృష్టించండి' : 'Create Secure Account'}
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="reg-name" className="mb-1 block text-sm font-bold text-ocean-900">
                    {t.profile.nameLabel} <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t.profile.namePlaceholder}
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="reg-phone" className="mb-1 block text-sm font-bold text-ocean-900">
                    {t.profile.phoneLabel}
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t.profile.phonePlaceholder}
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="reg-username" className="mb-1 block text-sm font-bold text-ocean-900">
                    {isTe ? 'యూజర్‌నేమ్' : 'Username'}
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. ramesh_vsp"
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="reg-pw" className="mb-1 block text-sm font-bold text-ocean-900">
                    {isTe ? 'పాస్‌వర్డ్ (కనీసం 6 అక్షరాలు)' : 'Password (min 6 characters)'}{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="reg-pw"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="reg-role" className="mb-1 block text-sm font-bold text-ocean-900">
                    {isTe ? 'పాత్ర' : 'Account Role'}
                  </label>
                  <select
                    id="reg-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'fisherman' | 'family')}
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  >
                    <option value="fisherman">{isTe ? 'మత్స్యకారుడు' : 'Fisherman'}</option>
                    <option value="family">{isTe ? 'కుటుంబ సభ్యుడు' : 'Family Member'}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="reg-lang" className="mb-1 block text-sm font-bold text-ocean-900">
                    {t.profile.preferredLangLabel}
                  </label>
                  <select
                    id="reg-lang"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  >
                    <option value="Telugu">Telugu (తెలుగు)</option>
                    <option value="English">English</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="reg-village" className="mb-1 block text-sm font-bold text-ocean-900">
                    {t.profile.villageLabel}
                  </label>
                  <input
                    id="reg-village"
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder={t.profile.villagePlaceholder}
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="reg-district" className="mb-1 block text-sm font-bold text-ocean-900">
                    {t.profile.districtLabel}
                  </label>
                  <select
                    id="reg-district"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  >
                    <option value="">{t.profile.districtPlaceholder}</option>
                    {AP_COASTAL_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="reg-ec-name" className="mb-1 block text-sm font-bold text-ocean-900">
                    {isTe ? 'అత్యవసర సంప్రదింపు పేరు' : 'Emergency Contact Name'}
                  </label>
                  <input
                    id="reg-ec-name"
                    type="text"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="reg-ec-phone" className="mb-1 block text-sm font-bold text-ocean-900">
                    {isTe ? 'అత్యవసర ఫోన్ నంబర్' : 'Emergency Contact Phone'}
                  </label>
                  <input
                    id="reg-ec-phone"
                    type="tel"
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                    className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-sand-200 bg-sand-50 p-3.5">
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
                {isTe ? 'ఖాతా సృష్టించండి' : 'Create Secure Account'}
              </button>
            </form>
          )}

          {/* Collapsible legacy prototype ID lookup */}
          <div className="rounded-2xl border border-sand-200 bg-white p-4 shadow-xs">
            <button
              type="button"
              onClick={() => setShowLegacy((v) => !v)}
              className="flex w-full items-center justify-between text-left text-xs font-bold text-slate-600 hover:text-ocean-900"
            >
              <span className="flex items-center gap-1.5">
                <UserCircle2 className="h-4 w-4" aria-hidden="true" />
                {isTe
                  ? 'పాత ప్రోటోటైప్ ప్రొఫైల్ ID ద్వారా తెరవండి'
                  : 'Open legacy prototype profile by User ID'}
              </span>
              <span>{showLegacy ? '−' : '+'}</span>
            </button>
            {showLegacy && (
              <form
                onSubmit={(e) => void handleLoadExisting(e)}
                className="mt-3 flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="number"
                  min={1}
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value)}
                  placeholder={t.profile.loadPlaceholder}
                  className="flex-1 rounded-xl border border-sand-200 bg-sand-50/60 px-4 py-2 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loadingExisting || !lookupId.trim()}
                  className="rounded-xl bg-ocean-900 px-4 py-2 text-xs font-bold text-white hover:bg-ocean-800 disabled:opacity-50"
                >
                  {loadingExisting ? t.common.loading : t.profile.loadButton}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
