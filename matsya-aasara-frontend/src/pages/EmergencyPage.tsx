import {
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  LocateFixed,
  Lock,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  ShieldAlert,
  Siren,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { LocationMap } from '../components/LocationMap';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import type {
  EmergencyContact,
  EmergencyInstructionCategory,
  EmergencyType,
  FamilyEmergencyContact,
  SosAlertItem,
} from '../types/api';

type TabId = 'sos' | 'contacts' | 'family' | 'helplines';

const EMERGENCY_TYPE_OPTIONS: { id: EmergencyType; en: string; te: string }[] = [
  { id: 'boat_accident', en: 'Boat accident', te: 'పడవ ప్రమాదం' },
  { id: 'cyclone_weather', en: 'Cyclone / severe weather', te: 'తుఫాను / తీవ్ర వాతావరణం' },
  { id: 'engine_failure', en: 'Engine failure', te: 'ఇంజిన్ లోపం' },
  { id: 'flooding', en: 'Flooding / water entering', te: 'పడవలో నీరు చేరడం' },
  { id: 'medical_emergency', en: 'Medical emergency', te: 'వైద్య అత్యవసరం' },
  { id: 'stranded_at_sea', en: 'Stranded at sea', te: 'సముద్రంలో చిక్కుకుపోవడం' },
  { id: 'other', en: 'Other emergency', te: 'ఇతర అత్యవసరం' },
];

function formatDateTime(iso: string | null, isTe: boolean) {
  if (!iso) return isTe ? 'అందుబాటులో లేదు' : 'Unavailable';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(isTe ? 'te-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function deliveryBadge(status: string, isTe: boolean) {
  switch (status) {
    case 'delivered':
      return {
        label: isTe ? 'డెలివరీ అయింది' : 'Delivered',
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    case 'sent_to_provider':
      return {
        label: isTe ? 'ప్రొవైడర్‌కు పంపబడింది' : 'Sent to provider',
        cls: 'bg-sky-50 text-sky-800 border-sky-200',
      };
    case 'pending':
      return {
        label: isTe ? 'పెండింగ్' : 'Pending',
        cls: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'failed':
    default:
      return {
        label: isTe ? 'విఫలమైంది' : 'Failed',
        cls: 'bg-red-50 text-red-800 border-red-200',
      };
  }
}

export function EmergencyPage() {
  const { language, isAuthenticated } = useApp();
  const isTe = language === 'Telugu';
  const [searchParams] = useSearchParams();
  const refFromUrl = searchParams.get('ref');

  const [tab, setTab] = useState<TabId>(refFromUrl ? 'family' : 'sos');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Public helplines & instructions
  const [helplines, setHelplines] = useState<EmergencyContact[]>([]);
  const [helplineDisclaimer, setHelplineDisclaimer] = useState('');
  const [instructions, setInstructions] = useState<EmergencyInstructionCategory[]>([]);

  // SMS provider info
  const [smsProvider, setSmsProvider] = useState<{ provider: string; configured: boolean } | null>(null);

  // Family emergency contacts (fisherman owns)
  const [contacts, setContacts] = useState<FamilyEmergencyContact[]>([]);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactRel, setContactRel] = useState('Spouse');
  const [contactPrimary, setContactPrimary] = useState(false);
  const [editingContactId, setEditingContactId] = useState<number | null>(null);
  const [savingContact, setSavingContact] = useState(false);

  // SOS activation flow
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<EmergencyType>('boat_accident');
  const [sosNotes, setSosNotes] = useState('');
  const [capturedGps, setCapturedGps] = useState<{
    lat: number;
    lng: number;
    accuracy_m?: number;
    recorded_at: string;
  } | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);

  // My SOS history + Family Dashboard
  const [myAlerts, setMyAlerts] = useState<SosAlertItem[]>([]);
  const [familyAlerts, setFamilyAlerts] = useState<SosAlertItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [focusedAlert, setFocusedAlert] = useState<SosAlertItem | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Cancel modal-inline state
  const [cancelTargetRef, setCancelTargetRef] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelAsFalseAlarm, setCancelAsFalseAlarm] = useState(false);

  // Load public helplines & instructions always
  useEffect(() => {
    api
      .getHelplines()
      .then((res) => {
        setHelplines(res.data.contacts || []);
        setHelplineDisclaimer(res.data.disclaimer || '');
      })
      .catch(() => {});
    api
      .getEmergencyInstructions()
      .then((res) => setInstructions(res.data.categories || []))
      .catch(() => {});
  }, []);

  const loadAuthenticatedData = useCallback(async () => {
    if (!isAuthenticated) {
      setContacts([]);
      setMyAlerts([]);
      setFamilyAlerts([]);
      setUnreadCount(0);
      setSmsProvider(null);
      return;
    }
    setLoadingData(true);
    try {
      const [cRes, sRes, fRes, pRes] = await Promise.all([
        api.listFamilyContacts(),
        api.listMySos(),
        api.getFamilyAlerts(),
        api.getSmsProviderStatus(),
      ]);
      setContacts(cRes.contacts || []);
      setMyAlerts(sRes.alerts || []);
      setFamilyAlerts(fRes.alerts || []);
      setUnreadCount(fRes.unread_count || 0);
      setSmsProvider({ provider: pRes.provider, configured: pRes.configured });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load emergency data.');
    } finally {
      setLoadingData(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadAuthenticatedData();
  }, [loadAuthenticatedData]);

  // Handle deep-link ?ref=SOS-...
  useEffect(() => {
    if (!refFromUrl || !isAuthenticated) return;
    api
      .getSosDetail(refFromUrl)
      .then((res) => {
        setFocusedAlert(res.alert);
        setTab('family');
      })
      .catch((err) => {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to open this emergency alert. Sign in with an authorized family account.'
        );
      });
  }, [refFromUrl, isAuthenticated]);

  const captureGpsOnce = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsNotice(
        isTe
          ? 'ఈ పరికరంలో GPS అందుబాటులో లేదు. GPS లేకుండా కూడా SOS పంపవచ్చు.'
          : 'GPS is not supported on this device. You can still submit SOS without location.'
      );
      return;
    }
    setGpsNotice(isTe ? 'GPS స్థానం పొందుతున్నాము...' : 'Requesting GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCapturedGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy_m: pos.coords.accuracy,
          recorded_at: new Date(pos.timestamp || Date.now()).toISOString(),
        });
        setGpsNotice(
          isTe
            ? `GPS సిద్ధం: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
            : `GPS ready: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)} (±${Math.round(
                pos.coords.accuracy
              )} m)`
        );
      },
      () => {
        setCapturedGps(null);
        setGpsNotice(
          isTe
            ? 'GPS అనుమతి/సిగ్నల్ లేదు. సక్రియ ట్రాకింగ్ సెషన్ ఉంటే దాని చివరి స్థానం వాడతాము; లేకుంటే స్థానం లేకుండానే SOS పంపవచ్చు.'
            : 'GPS permission/signal unavailable. We will use your active tracking session location if available, or submit without GPS.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [isTe]);

  const openSosConfirm = () => {
    setError(null);
    setSuccess(null);
    setConfirmOpen(true);
    captureGpsOnce();
  };

  const handleActivateSos = async () => {
    setActivating(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.activateSos({
        emergency_type: selectedType,
        notes: sosNotes.trim() || undefined,
        ...(capturedGps
          ? {
              lat: capturedGps.lat,
              lng: capturedGps.lng,
              accuracy_m: capturedGps.accuracy_m,
              location_recorded_at: capturedGps.recorded_at,
            }
          : {}),
      });
      setConfirmOpen(false);
      setSosNotes('');
      setCapturedGps(null);
      setSuccess(
        isTe
          ? `SOS (${res.alert.reference}) నమోదు చేయబడింది. దిగువన SMS డెలివరీ స్థితిని చూడండి.`
          : `SOS (${res.alert.reference}) recorded. Check SMS delivery status below — authorities were NOT notified automatically.`
      );
      await loadAuthenticatedData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not activate SOS.');
    } finally {
      setActivating(false);
    }
  };

  const handleSaveContact = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!contactName.trim() || !contactPhone.trim() || !contactRel.trim()) {
      setError(
        isTe
          ? 'పేరు, ఫోన్ నంబర్ మరియు బంధుత్వం నమోదు చేయండి.'
          : 'Name, phone number, and relationship are required.'
      );
      return;
    }
    setSavingContact(true);
    try {
      if (editingContactId !== null) {
        await api.updateFamilyContact(editingContactId, {
          name: contactName.trim(),
          phone: contactPhone.trim(),
          relationship: contactRel.trim(),
          is_primary: contactPrimary,
        });
        setSuccess(isTe ? 'సంప్రదింపు నవీకరించబడింది.' : 'Emergency contact updated.');
      } else {
        await api.addFamilyContact({
          name: contactName.trim(),
          phone: contactPhone.trim(),
          relationship: contactRel.trim(),
          is_primary: contactPrimary,
        });
        setSuccess(isTe ? 'కుటుంబ సభ్యుడు జోడించబడ్డారు.' : 'Family emergency contact saved.');
      }
      setContactName('');
      setContactPhone('');
      setContactRel('Spouse');
      setContactPrimary(false);
      setEditingContactId(null);
      await loadAuthenticatedData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save contact.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleDeleteContact = async (id: number) => {
    setError(null);
    try {
      await api.deleteFamilyContact(id);
      setSuccess(isTe ? 'సంప్రదింపు తొలగించబడింది.' : 'Emergency contact removed.');
      await loadAuthenticatedData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete contact.');
    }
  };

  const handleRetrySms = async (reference: string, notifId: number) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.retrySosSms(reference, notifId);
      if (res.notification.status === 'failed') {
        setError(res.notification.error_message || 'SMS retry failed.');
      } else {
        setSuccess(isTe ? 'SMS ప్రొవైడర్‌కు మళ్లీ పంపబడింది.' : 'SMS resent to provider.');
      }
      await loadAuthenticatedData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not retry SMS.');
    }
  };

  const handleCancelSos = async (reference: string) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.cancelSos(reference, {
        reason: cancelReason.trim() || undefined,
        false_alarm: cancelAsFalseAlarm,
      });
      setCancelTargetRef(null);
      setCancelReason('');
      setCancelAsFalseAlarm(false);
      setSuccess(res.message);
      await loadAuthenticatedData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel SOS.');
    }
  };

  const handleResolveSos = async (reference: string) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.resolveSos(reference);
      setSuccess(res.message);
      await loadAuthenticatedData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not resolve SOS.');
    }
  };

  const handleUpdateAlertGps = (reference: string) => {
    if (!('geolocation' in navigator)) {
      setError('GPS is not supported on this device.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await api.updateSosLocation(reference, {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy_m: pos.coords.accuracy,
          });
          setSuccess(isTe ? 'SOS లొకేషన్ నవీకరించబడింది.' : 'SOS GPS location updated.');
          await loadAuthenticatedData();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : 'Could not update GPS location.');
        }
      },
      () => setError('Location permission denied or GPS unavailable.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleMarkRead = async (notifId: number) => {
    try {
      await api.markFamilyNotificationRead(notifId);
      await loadAuthenticatedData();
    } catch {
      // ignore
    }
  };

  const activeMyAlert = myAlerts.find((a) => a.status === 'active') || null;
  const activeFamilyAlerts = familyAlerts.filter((a) => a.status === 'active');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-red-900 sm:text-3xl">
            <Siren className="h-7 w-7 text-red-600" aria-hidden="true" />
            {isTe ? 'అత్యవసర SOS & కుటుంబ హెచ్చరికలు' : 'Emergency SOS & Family Alerts'}
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">
            {isTe
              ? 'సముద్రంలో ప్రమాదం జరిగినప్పుడు ఒకే ట్యాప్‌తో మీ కుటుంబ సభ్యులకు GPS స్థానంతో SMS మరియు యాప్ హెచ్చరికలు పంపండి.'
              : 'Alert your registered family members immediately with your emergency type and last known GPS location, plus quick access to verified official helplines.'}
          </p>
        </div>
      </div>

      {/* Authority honesty banner */}
      <AlertBanner
        variant="warning"
        title={isTe ? 'ముఖ్యమైన గమనిక — ప్రభుత్వ అధికారులు' : 'Important: Family Alert vs. Official Rescue Services'}
      >
        {isTe
          ? 'SOS మీ నమోదు చేసుకున్న కుటుంబ సభ్యులకు సమాచారం పంపుతుంది. ఇది కోస్ట్ గార్డ్ (1554), మెరైన్ పోలీస్ (1093) లేదా 112 కు ఆటోమేటిక్‌గా తెలియజేయదు — దయచేసి నేరుగా కాల్ చేయండి.'
          : 'Activating SOS notifies your registered family members. It does NOT automatically notify Indian Coast Guard (1554), Marine Police (1093), or 112 — call them directly.'}
      </AlertBanner>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {success && <AlertBanner variant="success">{success}</AlertBanner>}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-sand-200 bg-white p-1.5 shadow-xs">
        {[
          { id: 'sos' as TabId, label: isTe ? 'SOS & స్థితి' : 'SOS Activation', Icon: Siren },
          {
            id: 'contacts' as TabId,
            label: `${isTe ? 'కుటుంబ నంబర్లు' : 'Family Contacts'} (${contacts.length})`,
            Icon: Users,
          },
          {
            id: 'family' as TabId,
            label: `${isTe ? 'కుటుంబ డ్యాష్‌బోర్డ్' : 'Family Dashboard'}${
              unreadCount > 0 ? ` (${unreadCount})` : ''
            }`,
            Icon: Bell,
          },
          { id: 'helplines' as TabId, label: isTe ? 'హెల్ప్‌లైన్లు & సూచనలు' : 'Helplines & Guides', Icon: BookOpen },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold whitespace-nowrap transition sm:text-sm ${
              tab === id
                ? id === 'sos'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'bg-ocean-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-sand-100 hover:text-ocean-900'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: SOS Activation */}
      {tab === 'sos' && (
        <div className="space-y-6">
          {!isAuthenticated ? (
            <section className="rounded-2xl border border-sand-200 bg-white p-8 text-center shadow-xs">
              <Lock className="mx-auto h-10 w-10 text-ocean-900" />
              <h2 className="mt-3 text-xl font-extrabold text-ocean-900">
                {isTe ? 'SOS పంపడానికి సైన్ ఇన్ చేయండి' : 'Sign In to Activate Family SOS'}
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
                {isTe
                  ? 'మీ కుటుంబ అత్యవసర నంబర్లు మరియు GPS స్థానం భద్రంగా ఉండటానికి లాగిన్ అవసరం. కానీ మీరు క్రింది హెల్ప్‌లైన్లకు ఎప్పుడైనా నేరుగా కాల్ చేయవచ్చు.'
                  : 'Authentication protects your family contacts and GPS alerts. You can still call 1554, 1093, 112, or 108 directly anytime.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Link
                  to="/profile"
                  className="rounded-xl bg-teal-600 px-6 py-3 text-sm font-bold text-white hover:bg-teal-500"
                >
                  {isTe ? 'సైన్ ఇన్ / రిజిస్టర్' : 'Sign In / Register'}
                </Link>
                <a
                  href="tel:1554"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-6 py-3 text-sm font-bold text-white hover:bg-red-700"
                >
                  <Phone className="h-4 w-4" /> Call Coast Guard 1554
                </a>
              </div>
            </section>
          ) : (
            <>
              {/* SMS Provider status notice */}
              {smsProvider && !smsProvider.configured && (
                <AlertBanner
                  variant="info"
                  title={isTe ? 'SMS ప్రొవైడర్ సెట్ చేయలేదు' : 'SMS Provider Not Configured'}
                >
                  {isTe
                    ? 'సర్వర్‌లో Twilio లేదా MSG91 ఇంకా కన్ఫిగర్ చేయలేదు. SOS పంపితే రిజిస్టర్ అయిన కుటుంబ సభ్యులకు యాప్ నోటిఫికేషన్ వస్తుంది మరియు SMS స్థితి "విఫలమైంది" అని చూపిస్తుంది.'
                    : 'No SMS provider (Twilio/MSG91) is configured in backend .env yet. SOS will still save and send in-app alerts to registered family accounts, while SMS rows will honestly show Failed with a Retry option.'}
                </AlertBanner>
              )}

              {contacts.length < 2 && (
                <AlertBanner variant="warning">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {isTe
                        ? `మీరు ప్రస్తుతం ${contacts.length} కుటుంబ నంబర్ మాత్రమే నమోదు చేశారు. కనీసం 2 నంబర్లు నమోదు చేయండి.`
                        : `You currently have ${contacts.length} family contact(s). Please register at least 2 emergency contacts.`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTab('contacts')}
                      className="font-bold underline"
                    >
                      {isTe ? 'నంబర్లు జోడించండి' : 'Add Contacts'}
                    </button>
                  </div>
                </AlertBanner>
              )}

              {/* Big SOS Trigger Card */}
              <section className="rounded-2xl border-2 border-red-200 bg-white p-6 text-center shadow-sm sm:p-8">
                {!confirmOpen ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={openSosConfirm}
                      className="mx-auto flex h-40 w-40 flex-col items-center justify-center rounded-full bg-red-600 text-white shadow-xl shadow-red-900/25 transition hover:scale-105 hover:bg-red-700 focus:outline-none focus:ring-8 focus:ring-red-200 sm:h-44 sm:w-44"
                    >
                      <Siren className="h-12 w-12" aria-hidden="true" />
                      <span className="mt-1 text-2xl font-extrabold tracking-wider">SOS</span>
                      <span className="text-[11px] font-semibold opacity-90">
                        {isTe ? 'కుటుంబానికి హెచ్చరిక' : 'Alert Family Now'}
                      </span>
                    </button>
                    <p className="mx-auto max-w-md text-xs text-slate-600">
                      {isTe
                        ? 'SOS నొక్కిన తర్వాత అత్యవసర రకాన్ని ఎంచుకుని నిర్ధారించే స్క్రీన్ వస్తుంది. అక్కడే రద్దు చేయవచ్చు.'
                        : 'Pressing SOS opens a quick confirmation step where you pick the emergency type before sending (you can cancel before submitting).'}
                    </p>
                  </div>
                ) : (
                  <div className="mx-auto max-w-2xl space-y-5 text-left">
                    <div className="flex items-center justify-between border-b border-red-100 pb-3">
                      <h2 className="text-lg font-extrabold text-red-900">
                        {isTe ? 'అత్యవసర రకాన్ని ఎంచుకోండి' : 'Confirm Emergency SOS'}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setConfirmOpen(false)}
                        className="text-xs font-bold text-slate-600 hover:text-ocean-900"
                      >
                        {isTe ? 'రద్దు చేయండి' : 'Cancel'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {EMERGENCY_TYPE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedType(opt.id)}
                          className={`rounded-xl border px-3.5 py-3 text-left text-sm font-bold transition ${
                            selectedType === opt.id
                              ? 'border-red-600 bg-red-600 text-white'
                              : 'border-sand-200 bg-sand-50 text-ocean-900 hover:border-red-300'
                          }`}
                        >
                          {isTe ? opt.te : opt.en}
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      value={sosNotes}
                      onChange={(e) => setSosNotes(e.target.value)}
                      placeholder={
                        isTe
                          ? 'చిన్న గమనిక (ఐచ్ఛికం - ఉదా. పడవలో 4 మంది ఉన్నాము)'
                          : 'Optional short note (e.g. 4 crew onboard, engine stopped)'
                      }
                      className="w-full rounded-xl border border-sand-200 bg-sand-50 px-3.5 py-2.5 text-sm text-ocean-900 focus:border-red-500 focus:bg-white focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sand-200 bg-sand-50 p-3 text-xs">
                      <span className="flex items-center gap-1.5 text-slate-700">
                        <LocateFixed className="h-4 w-4 text-teal-600" />
                        {gpsNotice || (isTe ? 'GPS తనిఖీ చేస్తోంది...' : 'Checking GPS...')}
                      </span>
                      <button
                        type="button"
                        onClick={captureGpsOnce}
                        className="font-bold text-teal-700 hover:underline"
                      >
                        {isTe ? 'మళ్లీ ప్రయత్నించండి' : 'Retry GPS'}
                      </button>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button
                        type="button"
                        disabled={activating}
                        onClick={() => void handleActivateSos()}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
                      >
                        <Siren className="h-5 w-5" />
                        {activating
                          ? isTe
                            ? 'పంపుతున్నాము...'
                            : 'Sending SOS...'
                          : isTe
                          ? 'ఇప్పుడు SOS పంపండి'
                          : 'Send Emergency SOS'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmOpen(false)}
                        className="rounded-xl border border-sand-300 bg-white px-5 py-3.5 text-sm font-bold text-slate-700 hover:bg-sand-50"
                      >
                        {isTe ? 'వద్దు / రద్దు చేయండి' : 'Cancel'}
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Active SOS Status Card */}
              {activeMyAlert && (
                <section className="space-y-4 rounded-2xl border-2 border-red-400 bg-red-50/40 p-5 shadow-xs sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        ACTIVE SOS
                      </span>
                      <h3 className="mt-1 font-mono text-lg font-extrabold text-red-900">
                        {activeMyAlert.reference} · {activeMyAlert.emergency_label}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {formatDateTime(activeMyAlert.created_at, isTe)} ·{' '}
                        {isTe ? 'స్థానం మూలం:' : 'Location source:'}{' '}
                        <strong>{activeMyAlert.location_source}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateAlertGps(activeMyAlert.reference)}
                        className="inline-flex items-center gap-1 rounded-xl border border-teal-300 bg-white px-3 py-1.5 text-xs font-bold text-teal-800"
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                        {isTe ? 'GPS అప్‌డేట్' : 'Update GPS'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveSos(activeMyAlert.reference)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isTe ? 'నేను సురక్షితంగా ఉన్నాను' : "I'm Safe"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTargetRef(activeMyAlert.reference)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {isTe ? 'రద్దు / తప్పుడు అలారం' : 'Cancel / False Alarm'}
                      </button>
                    </div>
                  </div>

                  {cancelTargetRef === activeMyAlert.reference && (
                    <div className="space-y-2.5 rounded-xl border border-red-200 bg-white p-4">
                      <label className="flex items-center gap-2 text-xs font-bold text-ocean-900">
                        <input
                          type="checkbox"
                          checked={cancelAsFalseAlarm}
                          onChange={(e) => setCancelAsFalseAlarm(e.target.checked)}
                        />
                        {isTe ? 'ఇది పొరపాటున నొక్కిన SOS (False Alarm)' : 'Mark as accidental SOS (False Alarm)'}
                      </label>
                      <input
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder={isTe ? 'కారణం (ఐచ్ఛికం)' : 'Reason (optional)'}
                        className="w-full rounded-xl border border-sand-200 px-3 py-2 text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCancelSos(activeMyAlert.reference)}
                          className="rounded-lg bg-red-700 px-4 py-1.5 text-xs font-bold text-white"
                        >
                          {isTe ? 'రద్దు చేసి కుటుంబానికి తెలియజేయండి' : 'Confirm Cancel & Notify Family'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancelTargetRef(null)}
                          className="rounded-lg border border-sand-300 px-3 py-1.5 text-xs font-semibold"
                        >
                          {isTe ? 'వెనక్కి' : 'Back'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Notification Delivery Statuses */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      {isTe ? 'SMS & నోటిఫికేషన్ డెలివరీ స్థితి' : 'Notification Delivery Status'}
                    </p>
                    {(activeMyAlert.notifications || []).length === 0 ? (
                      <p className="text-xs text-red-800">
                        {isTe
                          ? 'కుటుంబ నంబర్లు నమోదు చేయలేదు — దయచేసి నేరుగా కాల్ చేయండి.'
                          : 'No family contacts were registered when this SOS was activated.'}
                      </p>
                    ) : (
                      (activeMyAlert.notifications || []).map((n) => {
                        const badge = deliveryBadge(n.status, isTe);
                        return (
                          <div
                            key={n.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sand-200 bg-white p-3 text-xs"
                          >
                            <div className="space-y-0.5">
                              <p className="font-bold text-ocean-900">
                                {n.recipient_name}{' '}
                                <span className="font-mono font-normal text-slate-500">
                                  ({n.recipient_phone})
                                </span>{' '}
                                <span className="rounded bg-sand-100 px-1.5 py-0.5 text-[10px] uppercase">
                                  {n.channel}
                                </span>
                              </p>
                              {n.error_message && (
                                <p className="text-[11px] text-red-700">{n.error_message}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                              <a
                                href={`tel:${n.recipient_phone}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-sand-200 px-2.5 py-1 text-[11px] font-bold text-ocean-900"
                              >
                                <Phone className="h-3 w-3" /> {isTe ? 'కాల్' : 'Call'}
                              </a>
                              {n.channel === 'sms' && n.status === 'failed' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRetrySms(activeMyAlert.reference, n.id)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-ocean-900 px-2.5 py-1 text-[11px] font-bold text-white"
                                >
                                  <RefreshCw className="h-3 w-3" /> {isTe ? 'మళ్లీ పంపు' : 'Retry'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              )}

              {/* My SOS History */}
              <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-ocean-900">
                    {isTe ? 'నా SOS చరిత్ర' : 'My SOS History'} ({myAlerts.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => void loadAuthenticatedData()}
                    className="text-xs font-bold text-teal-700 hover:underline"
                  >
                    {isTe ? 'రిఫ్రెష్' : 'Refresh'}
                  </button>
                </div>
                {loadingData ? (
                  <div className="py-8">
                    <LoadingSpinner size="sm" />
                  </div>
                ) : myAlerts.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-sand-200 bg-sand-50 p-4 text-xs text-slate-500">
                    {isTe ? 'ఇంకా ఏ SOS హెచ్చరికలు లేవు.' : 'No SOS alerts submitted yet.'}
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {myAlerts.map((a) => (
                      <div
                        key={a.reference}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sand-200 bg-sand-50/60 p-3.5 text-xs"
                      >
                        <div>
                          <p className="font-mono font-bold text-ocean-900">
                            {a.reference} · <span className="font-sans">{a.emergency_label}</span>
                          </p>
                          <p className="text-slate-500">{formatDateTime(a.created_at, isTe)}</p>
                        </div>
                        <span className="rounded-full border border-sand-300 bg-white px-2.5 py-0.5 font-bold uppercase text-slate-700">
                          {a.status.replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: Family Emergency Contacts */}
      {tab === 'contacts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {!isAuthenticated ? (
            <div className="lg:col-span-12 rounded-2xl border border-sand-200 bg-white p-8 text-center">
              <p className="text-sm text-slate-600">
                {isTe
                  ? 'కుటుంబ అత్యవసర నంబర్లను సేవ్ చేయడానికి సైన్ ఇన్ చేయండి.'
                  : 'Please sign in to register and manage family emergency contacts.'}
              </p>
              <Link
                to="/profile"
                className="mt-4 inline-block rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white"
              >
                {isTe ? 'సైన్ ఇన్' : 'Sign In'}
              </Link>
            </div>
          ) : (
            <>
              <form
                onSubmit={(e) => void handleSaveContact(e)}
                className="space-y-4 rounded-2xl border border-sand-200 bg-white p-5 shadow-xs lg:col-span-5"
              >
                <h2 className="flex items-center gap-2 text-base font-extrabold text-ocean-900">
                  <UserPlus className="h-5 w-5 text-teal-600" />
                  {editingContactId !== null
                    ? isTe
                      ? 'కుటుంబ సంప్రదింపును సవరించండి'
                      : 'Edit Emergency Contact'
                    : isTe
                    ? 'కుటుంబ సభ్యుని జోడించండి'
                    : 'Register Family Contact'}
                </h2>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder={isTe ? 'కుటుంబ సభ్యుని పేరు' : 'Full name'}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder={isTe ? 'మొబైల్ నంబర్ (10 అంకెలు)' : 'Mobile number (e.g. 9876543210)'}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  required
                  value={contactRel}
                  onChange={(e) => setContactRel(e.target.value)}
                  placeholder={isTe ? 'బంధుత్వం (భార్య, తండ్రి, సోదరుడు...)' : 'Relationship (Spouse, Father, Brother...)'}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50 px-3.5 py-2.5 text-sm"
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-ocean-900">
                  <input
                    type="checkbox"
                    checked={contactPrimary}
                    onChange={(e) => setContactPrimary(e.target.checked)}
                  />
                  {isTe ? 'ప్రధాన అత్యవసర సంప్రదింపు' : 'Primary contact'}
                </label>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={savingContact}
                    className="flex-1 rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white hover:bg-teal-500 disabled:opacity-50"
                  >
                    {editingContactId !== null
                      ? isTe
                        ? 'నవీకరించండి'
                        : 'Update Contact'
                      : isTe
                      ? 'సేవ్ చేయండి'
                      : 'Save Contact'}
                  </button>
                  {editingContactId !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingContactId(null);
                        setContactName('');
                        setContactPhone('');
                        setContactRel('Spouse');
                        setContactPrimary(false);
                      }}
                      className="rounded-xl border border-sand-300 px-4 py-2.5 text-xs font-bold"
                    >
                      {isTe ? 'రద్దు' : 'Cancel'}
                    </button>
                  )}
                </div>
              </form>

              <section className="space-y-3 rounded-2xl border border-sand-200 bg-white p-5 shadow-xs lg:col-span-7">
                <h2 className="text-base font-extrabold text-ocean-900">
                  {isTe ? 'నమోదు చేసిన కుటుంబ నంబర్లు' : 'Saved Family Contacts'} ({contacts.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {isTe
                    ? 'సురక్షితమైన SOS కోసం కనీసం 2 కుటుంబ సభ్యులను నమోదు చేయండి.'
                    : 'Register at least 2 family members so multiple relatives receive emergency alerts.'}
                </p>
                {contacts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-sand-200 bg-sand-50 p-6 text-center text-xs text-slate-500">
                    {isTe ? 'ఇంకా కుటుంబ నంబర్లు లేవు.' : 'No emergency contacts added yet.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {contacts.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sand-200 bg-sand-50/60 p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-ocean-900">{c.name}</p>
                            {c.is_primary && (
                              <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                                Primary
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-xs text-slate-700">{c.phone}</p>
                          <p className="text-[11px] text-slate-500">{c.relationship}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={`tel:${c.phone}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            <Phone className="h-3.5 w-3.5" /> {isTe ? 'కాల్' : 'Call'}
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingContactId(c.id);
                              setContactName(c.name);
                              setContactPhone(c.phone);
                              setContactRel(c.relationship);
                              setContactPrimary(c.is_primary);
                            }}
                            className="rounded-lg border border-sand-300 bg-white p-1.5 text-slate-600 hover:text-ocean-900"
                            aria-label="Edit contact"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteContact(c.id)}
                            className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                            aria-label="Delete contact"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 3: Family Emergency Dashboard */}
      {tab === 'family' && (
        <div className="space-y-5">
          {!isAuthenticated ? (
            <div className="rounded-2xl border border-sand-200 bg-white p-8 text-center">
              <Lock className="mx-auto h-9 w-9 text-ocean-900" />
              <p className="mt-3 text-sm text-slate-600">
                {isTe
                  ? 'కుటుంబ అత్యవసర హెచ్చరికలను మరియు GPS మ్యాప్‌ను చూడటానికి సైన్ ఇన్ చేయండి.'
                  : 'Sign in with your registered family account to view private emergency alerts and locations.'}
              </p>
              <Link
                to="/profile"
                className="mt-4 inline-block rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white"
              >
                {isTe ? 'సైన్ ఇన్' : 'Sign In'}
              </Link>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-ocean-900">
                  {isTe ? 'కుటుంబ అత్యవసర డ్యాష్‌బోర్డ్' : 'Family Emergency Dashboard'} (
                  {activeFamilyAlerts.length} active)
                </h2>
                <button
                  type="button"
                  onClick={() => void loadAuthenticatedData()}
                  className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {isTe ? 'రిఫ్రెష్' : 'Refresh'}
                </button>
              </div>

              {focusedAlert && (
                <AlertBanner variant="info" title={`Alert ${focusedAlert.reference}`}>
                  {focusedAlert.fisherman_name} — {focusedAlert.emergency_label} ({focusedAlert.status})
                </AlertBanner>
              )}

              {familyAlerts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-sand-200 bg-white p-10 text-center text-sm text-slate-500">
                  {isTe
                    ? 'మీ ఫోన్ నంబర్‌కు ఇంకా ఏ SOS హెచ్చరికలు రాలేదు.'
                    : 'No emergency alerts have been sent to your registered phone number yet.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {familyAlerts.map((alert) => {
                    const unreadInApp = (alert.notifications || []).find(
                      (n) => n.channel === 'in_app' && !n.is_read
                    );
                    return (
                      <article
                        key={alert.reference}
                        className={`space-y-4 rounded-2xl border p-5 shadow-xs ${
                          alert.status === 'active'
                            ? 'border-red-400 bg-red-50/40'
                            : 'border-sand-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                alert.status === 'active'
                                  ? 'bg-red-600 text-white'
                                  : alert.status === 'resolved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {alert.status.replace('_', ' ')}
                            </span>
                            <h3 className="mt-1 text-lg font-extrabold text-ocean-900">
                              {alert.fisherman_name}
                            </h3>
                            <p className="text-xs font-semibold text-red-700">
                              {alert.emergency_label} · {alert.reference}
                            </p>
                          </div>
                          {alert.fisherman_phone && (
                            <a
                              href={`tel:${alert.fisherman_phone}`}
                              className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              {isTe ? 'కాల్ చేయండి' : 'Call Fisherman'}
                            </a>
                          )}
                        </div>

                        {alert.notes && (
                          <p className="rounded-xl bg-white p-3 text-xs text-slate-700 border border-sand-100">
                            {alert.notes}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {formatDateTime(alert.created_at, isTe)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {alert.location_source === 'gps_live'
                              ? isTe
                                ? 'లైవ్ GPS'
                                : 'Live GPS'
                              : alert.location_source === 'tracking_session'
                              ? isTe
                                ? 'చివరి ట్రాకింగ్ స్థానం'
                                : 'Last Known (Tracking)'
                              : isTe
                              ? 'GPS అందుబాటులో లేదు'
                              : 'Location unavailable'}
                          </span>
                        </div>

                        {alert.lat != null && alert.lng != null && (
                          <div className="space-y-2">
                            <LocationMap
                              heightClassName="h-[220px]"
                              markers={[
                                {
                                  id: alert.reference,
                                  lat: alert.lat,
                                  lng: alert.lng,
                                  title: alert.fisherman_name,
                                  subtitle: `${alert.emergency_label} · ${formatDateTime(
                                    alert.location_recorded_at,
                                    isTe
                                  )}`,
                                  color: alert.status === 'active' ? 'red' : 'amber',
                                  accuracyM: alert.accuracy_m,
                                },
                              ]}
                            />
                            {alert.google_maps_url && (
                              <a
                                href={alert.google_maps_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                              >
                                Open in Google Maps <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        )}

                        {unreadInApp && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(unreadInApp.id)}
                            className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800"
                          >
                            {isTe ? 'చదివినట్లు గుర్తించండి' : 'Mark Notification Read'}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: Official Helplines & Emergency Instructions */}
      {tab === 'helplines' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-red-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-red-900">
              <Phone className="h-5 w-5 text-red-600" />
              {isTe ? 'ధృవీకరించిన అత్యవసర హెల్ప్‌లైన్లు' : 'Verified Official Emergency Helplines'}
            </h2>
            {helplineDisclaimer && (
              <p className="mt-1.5 text-xs text-slate-600">{helplineDisclaimer}</p>
            )}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {helplines.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-col justify-between rounded-xl border border-red-100 bg-red-50/40 p-4"
                >
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {h.category.replace('_', ' ')}
                    </p>
                    <p className="mt-1 text-xs font-bold text-ocean-900">
                      {isTe && h.name_te ? h.name_te : h.name}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-extrabold text-red-700">
                      {h.number}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      {isTe && h.description_te ? h.description_te : h.description}
                    </p>
                  </div>
                  <a
                    href={`tel:${h.dial_number}`}
                    className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                  >
                    <Phone className="h-3.5 w-3.5" /> {isTe ? 'కాల్ చేయండి' : `Call ${h.number}`}
                  </a>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-ocean-900">
              <ShieldAlert className="h-5 w-5 text-teal-600" />
              {isTe ? 'అత్యవసర పరిస్థితుల్లో ఏమి చేయాలి' : 'What To Do During Emergencies'}
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {instructions.map((cat) => (
                <article
                  key={cat.id}
                  className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs"
                >
                  <h3 className="text-sm font-extrabold text-ocean-900">
                    {isTe ? cat.title_te : cat.title}
                  </h3>
                  <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                    {(isTe ? cat.steps_te : cat.steps).map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
