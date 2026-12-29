import {
  AlertTriangle,
  Clock,
  ExternalLink,
  LocateFixed,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Radio,
  RefreshCw,
  ShieldAlert,
  Square,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { LocationMap, type MapMarkerItem } from '../components/LocationMap';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import type { EmergencyContact, TrackingSession, TrackingStatus } from '../types/api';

const PING_INTERVAL_MS = 60_000;

function statusMeta(status: TrackingStatus, isTe: boolean) {
  switch (status) {
    case 'active_sharing':
      return {
        label: isTe ? 'లైవ్ షేరింగ్ యాక్టివ్' : 'Active Sharing',
        classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-500 animate-pulse',
      };
    case 'awaiting_first_location':
      return {
        label: isTe ? 'మొదటి లొకేషన్ కోసం వేచి ఉంది' : 'Awaiting First GPS Update',
        classes: 'bg-sky-50 text-sky-800 border-sky-200',
        dot: 'bg-sky-500',
      };
    case 'stale_no_recent_update':
      return {
        label: isTe ? 'ఇటీవల అప్‌డేట్ రాలేదు' : 'No Recent Update (10+ min)',
        classes: 'bg-amber-50 text-amber-900 border-amber-300',
        dot: 'bg-amber-500',
      };
    case 'missing_reported':
      return {
        label: isTe ? 'తప్పిపోయినట్లు నివేదించబడింది' : 'Missing Report Filed',
        classes: 'bg-red-50 text-red-800 border-red-300',
        dot: 'bg-red-600 animate-pulse',
      };
    case 'stopped':
    default:
      return {
        label: isTe ? 'షేరింగ్ ఆపబడింది' : 'Sharing Stopped',
        classes: 'bg-slate-100 text-slate-700 border-slate-300',
        dot: 'bg-slate-400',
      };
  }
}

function formatTime(iso: string | null, isTe: boolean): string {
  if (!iso) return isTe ? 'ఇంకా అందుబాటులో లేదు' : 'Not received yet';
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

function formatAge(iso: string | null, isTe: boolean): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return isTe ? `${diffSec} సెకన్ల క్రితం` : `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isTe ? `${mins} నిమిషాల క్రితం` : `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return isTe ? `${hrs} గంటల క్రితం` : `${hrs} hr ago`;
}

export function MissingTrackingPage() {
  const { language, isAuthenticated, user } = useApp();
  const isTe = language === 'Telugu';
  const navigate = useNavigate();

  // Emergency contacts (publicly accessible even if not signed in)
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [contactsDisclaimer, setContactsDisclaimer] = useState('');

  // Tracking sessions
  const [ownedSessions, setOwnedSessions] = useState<TrackingSession[]>([]);
  const [sharedSessions, setSharedSessions] = useState<TrackingSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<TrackingSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Start new sharing session form
  const [consentChecked, setConsentChecked] = useState(false);
  const [tripLabel, setTripLabel] = useState('');
  const [boatName, setBoatName] = useState('');
  const [boatReg, setBoatReg] = useState('');
  const [fishingArea, setFishingArea] = useState('');
  const [deviceNote, setDeviceNote] = useState('');
  const [starting, setStarting] = useState(false);

  // Live GPS broadcasting state
  const [broadcastingSessionId, setBroadcastingSessionId] = useState<number | null>(null);
  const [gpsStatusText, setGpsStatusText] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastSentAtRef = useRef<number>(0);

  // Family authorization
  const [viewerIdentifier, setViewerIdentifier] = useState('');
  const [authorizing, setAuthorizing] = useState(false);

  // Missing report modal-like inline state
  const [reportNote, setReportNote] = useState('');
  const [reportingMissing, setReportingMissing] = useState(false);
  const [showReportConfirm, setShowReportConfirm] = useState(false);

  const stopBrowserWatch = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setBroadcastingSessionId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopBrowserWatch();
    };
  }, [stopBrowserWatch]);

  useEffect(() => {
    api
      .getEmergencyContacts()
      .then((res) => {
        setContacts(res.data.contacts || []);
        setContactsDisclaimer(res.data.disclaimer || '');
      })
      .catch(() => {
        // non-blocking
      });
  }, []);

  const loadSessions = useCallback(async () => {
    if (!isAuthenticated) {
      setOwnedSessions([]);
      setSharedSessions([]);
      setSelectedSession(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.listTrackingSessions();
      setOwnedSessions(res.owned || []);
      setSharedSessions(res.shared_with_me || []);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isTe
          ? 'ట్రాకింగ్ సెషన్‌లను లోడ్ చేయలేకపోయాము.'
          : 'Could not load tracking sessions.'
      );
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, isTe]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const openSession = useCallback(
    async (sessionId: number) => {
      setDetailLoading(true);
      setError(null);
      setShowReportConfirm(false);
      try {
        const res = await api.getTrackingSession(sessionId);
        setSelectedSession(res.session);
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : isTe
            ? 'సెషన్ వివరాలను లోడ్ చేయలేకపోయాము.'
            : 'Could not load session details.'
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [isTe]
  );

  const sendPositionToSession = useCallback(
    async (sessionId: number, pos: GeolocationPosition) => {
      try {
        await api.sendLocationPing(sessionId, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy_m: pos.coords.accuracy ?? null,
          heading: pos.coords.heading ?? null,
          speed_mps: pos.coords.speed ?? null,
          source: 'gps_browser',
          recorded_at: new Date(pos.timestamp || Date.now()).toISOString(),
        });
        lastSentAtRef.current = Date.now();
        setGpsError(null);
        setGpsStatusText(
          isTe
            ? `చివరి GPS అప్‌డేట్ పంపబడింది: ${new Date().toLocaleTimeString('te-IN')}`
            : `Last GPS ping sent at ${new Date().toLocaleTimeString('en-IN')}`
        );
        await openSession(sessionId);
        await loadSessions();
      } catch (err) {
        setGpsError(
          err instanceof ApiError
            ? err.message
            : isTe
            ? 'GPS అప్‌డేట్ పంపడం విఫలమైంది.'
            : 'Failed to upload GPS location update.'
        );
      }
    },
    [isTe, loadSessions, openSession]
  );

  const startLiveBroadcast = useCallback(
    (sessionId: number) => {
      if (!('geolocation' in navigator)) {
        setGpsError(
          isTe
            ? 'ఈ బ్రౌజర్ / పరికరంలో GPS లొకేషన్ సపోర్ట్ లేదు.'
            : 'GPS geolocation is not supported on this browser or device.'
        );
        return;
      }

      stopBrowserWatch();
      setGpsError(null);
      setGpsStatusText(
        isTe ? 'GPS అనుమతి కోసం అడుగుతున్నాము...' : 'Requesting GPS permission...'
      );
      setBroadcastingSessionId(sessionId);
      lastSentAtRef.current = 0;

      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const now = Date.now();
          if (now - lastSentAtRef.current >= PING_INTERVAL_MS || lastSentAtRef.current === 0) {
            void sendPositionToSession(sessionId, pos);
          }
        },
        (geoErr) => {
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            setGpsError(
              isTe
                ? 'లొకేషన్ అనుమతి నిరాకరించబడింది. మీ బ్రౌజర్ సెట్టింగ్స్‌లో లొకేషన్‌ను అనుమతించండి.'
                : 'Location permission denied. Enable location access in browser settings to share GPS.'
            );
            stopBrowserWatch();
          } else {
            setGpsError(
              isTe
                ? 'ప్రస్తుతం GPS సిగ్నల్ అందుబాటులో లేదు. నెట్‌వర్క్ లేదా ఆరుబయట సిగ్నల్ తనిఖీ చేయండి.'
                : 'GPS signal unavailable right now. Ensure device GPS is on and has sky/network access.'
            );
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 15_000,
          timeout: 20_000,
        }
      );

      watchIdRef.current = watchId;
    },
    [isTe, sendPositionToSession, stopBrowserWatch]
  );

  const handleManualPing = async (sessionId: number) => {
    if (!('geolocation' in navigator)) {
      setGpsError(
        isTe ? 'GPS అందుబాటులో లేదు.' : 'GPS geolocation is unavailable in this browser.'
      );
      return;
    }
    setGpsError(null);
    setGpsStatusText(isTe ? 'ప్రస్తుత GPS స్థానం పొందుతున్నాము...' : 'Getting current GPS position...');
    navigator.geolocation.getCurrentPosition(
      (pos) => void sendPositionToSession(sessionId, pos),
      (geoErr) => {
        setGpsStatusText(null);
        setGpsError(
          geoErr.code === geoErr.PERMISSION_DENIED
            ? isTe
              ? 'లొకేషన్ అనుమతి నిరాకరించబడింది.'
              : 'Location permission denied by device/browser.'
            : isTe
            ? 'GPS స్థానం పొందలేకపోయాము.'
            : 'Unable to determine current GPS location.'
        );
      },
      { enableHighAccuracy: true, timeout: 15_000 }
    );
  };

  const handleStartSession = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!consentChecked) {
      setError(
        isTe
          ? 'లొకేషన్ షేరింగ్ ప్రారంభించడానికి ముందు దయచేసి సమ్మతి బాక్స్‌ను ఎంచుకోండి.'
          : 'You must explicitly consent to location sharing before starting.'
      );
      return;
    }

    setStarting(true);
    try {
      let initialCoords: { lat?: number; lng?: number; accuracy_m?: number } = {};
      if ('geolocation' in navigator) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 8000,
            });
          });
          initialCoords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy_m: pos.coords.accuracy,
          };
        } catch {
          // Allow creating session even if initial GPS fix is pending/denied
        }
      }

      const res = await api.createTrackingSession({
        consent_given: true,
        label: tripLabel.trim() || undefined,
        boat_name: boatName.trim() || undefined,
        boat_registration: boatReg.trim() || undefined,
        fishing_area: fishingArea.trim() || undefined,
        device_note: deviceNote.trim() || undefined,
        ...initialCoords,
      });

      setSelectedSession(res.session);
      setConsentChecked(false);
      setTripLabel('');
      setBoatName('');
      setBoatReg('');
      setFishingArea('');
      setDeviceNote('');
      setSuccess(
        isTe
          ? `లొకేషన్ షేరింగ్ సెషన్ (${res.session.share_code}) ప్రారంభించబడింది.`
          : `Location sharing session (${res.session.share_code}) started with your consent.`
      );
      await loadSessions();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isTe
          ? 'సెషన్ ప్రారంభించలేకపోయాము.'
          : 'Could not start location sharing session.'
      );
    } finally {
      setStarting(false);
    }
  };

  const handleStopSession = async (sessionId: number) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.stopTrackingSession(sessionId);
      if (broadcastingSessionId === sessionId) {
        stopBrowserWatch();
      }
      setSelectedSession(res.session);
      setSuccess(
        isTe
          ? 'లొకేషన్ షేరింగ్ వెంటనే ఆపివేయబడింది.'
          : 'Location sharing stopped immediately.'
      );
      await loadSessions();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not stop location sharing.'
      );
    }
  };

  const handleAuthorizeViewer = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSession || !viewerIdentifier.trim()) return;
    setAuthorizing(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.authorizeTrackingViewer(
        selectedSession.id,
        viewerIdentifier.trim()
      );
      setSelectedSession(res.session);
      setViewerIdentifier('');
      setSuccess(
        res.message ||
          (isTe ? 'కుటుంబ సభ్యులకు అనుమతి ఇవ్వబడింది.' : 'Family viewer authorized.')
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not authorize family member.'
      );
    } finally {
      setAuthorizing(false);
    }
  };

  const handleRevokeViewer = async (viewerUserId: number) => {
    if (!selectedSession) return;
    setError(null);
    setSuccess(null);
    try {
      const res = await api.revokeTrackingViewer(selectedSession.id, viewerUserId);
      setSelectedSession(res.session);
      setSuccess(
        isTe ? 'వీక్షణ అనుమతి తొలగించబడింది.' : 'Viewer access revoked.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not revoke access.');
    }
  };

  const handleReportMissing = async () => {
    if (!selectedSession) return;
    setReportingMissing(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.reportMissingFromSession(selectedSession.id, {
        description: reportNote.trim() || undefined,
      });
      setShowReportConfirm(false);
      setReportNote('');
      setSuccess(
        `${res.message} (${isTe ? 'రిఫరెన్స్' : 'Reference'}: ${res.case_reference})`
      );
      await openSession(selectedSession.id);
      await loadSessions();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not file missing fisherman report.'
      );
    } finally {
      setReportingMissing(false);
    }
  };

  // Build map markers & track path
  const mapMarkers: MapMarkerItem[] = [];
  const trackPath: [number, number][] = [];

  if (selectedSession) {
    if (selectedSession.history && selectedSession.history.length > 0) {
      const chronological = [...selectedSession.history].reverse();
      chronological.forEach((p) => {
        trackPath.push([p.lat, p.lng]);
      });
    }
    if (selectedSession.last_ping) {
      mapMarkers.push({
        id: `session-${selectedSession.id}`,
        lat: selectedSession.last_ping.lat,
        lng: selectedSession.last_ping.lng,
        title: `${selectedSession.fisherman_name} (${selectedSession.share_code})`,
        subtitle: `${selectedSession.boat_name ? selectedSession.boat_name + ' · ' : ''}${formatTime(
          selectedSession.last_ping.recorded_at,
          isTe
        )}`,
        color:
          selectedSession.tracking_status === 'missing_reported'
            ? 'red'
            : selectedSession.tracking_status === 'active_sharing'
            ? 'teal'
            : 'amber',
        accuracyM: selectedSession.last_ping.accuracy_m,
      });
    }
  } else {
    [...ownedSessions, ...sharedSessions].forEach((s) => {
      if (s.last_ping) {
        mapMarkers.push({
          id: `session-${s.id}`,
          lat: s.last_ping.lat,
          lng: s.last_ping.lng,
          title: `${s.fisherman_name} (${s.share_code})`,
          subtitle: formatTime(s.last_ping.recorded_at, isTe),
          color:
            s.tracking_status === 'missing_reported'
              ? 'red'
              : s.tracking_status === 'active_sharing'
              ? 'teal'
              : 'amber',
          accuracyM: s.last_ping.accuracy_m,
          onClick: () => void openSession(s.id),
        });
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ocean-900 sm:text-3xl">
            {isTe
              ? 'మత్స్యకారుల ట్రాకింగ్ & భద్రత పర్యవేక్షణ'
              : 'Missing Fisherman Tracking & Safety'}
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">
            {isTe
              ? 'సమ్మతి ఆధారిత GPS లొకేషన్ షేరింగ్, చివరిగా అందిన లొకేషన్ మ్యాప్, మరియు తప్పిపోయిన మత్స్యకారుల నివేదిక నమోదు.'
              : 'Consent-based phone GPS sharing, last-known location map, authorized family viewing, and fast missing-person reporting.'}
          </p>
        </div>

        <Link
          to="/report"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-red-700"
        >
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          {isTe ? 'తప్పిపోయినట్లు నివేదించండి' : 'Report Missing Fisherman'}
        </Link>
      </div>

      {/* Honest limitation banner */}
      <AlertBanner
        variant="warning"
        title={isTe ? 'ముఖ్యమైన భద్రతా గమనిక' : 'Important Location Tracking Limitation'}
      >
        {isTe
          ? 'ఫోన్ స్విచ్ ఆఫ్‌లో ఉన్నా, సముద్రంలో నెట్‌వర్క్ లేకపోయినా, లేదా లొకేషన్ అనుమతి ఆఫ్ చేసినా లొకేషన్ అప్‌డేట్‌లు రావు. మ్యాప్ ఎల్లప్పుడూ చివరిగా అందిన స్థానం మరియు సమయాన్ని మాత్రమే చూపుతుంది.'
          : 'A phone cannot be tracked continuously when it is switched off, has no mobile/internet network at sea, or has location permissions turned off. Always check the timestamp of the last received location.'}
      </AlertBanner>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {success && <AlertBanner variant="success">{success}</AlertBanner>}

      {/* Auth Gate for private tracking */}
      {!isAuthenticated ? (
        <section className="rounded-2xl border border-sand-200 bg-white p-6 text-center shadow-xs sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ocean-900/10 text-ocean-900">
            <Lock className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-xl font-extrabold text-ocean-900">
            {isTe
              ? 'ప్రైవేట్ ట్రాకింగ్ కోసం సైన్ ఇన్ చేయండి'
              : 'Sign In Required for Location Tracking'}
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
            {isTe
              ? 'లొకేషన్ చరిత్ర మరియు వ్యక్తిగత వివరాలు పాస్‌వర్డ్ రక్షణతో భద్రంగా ఉంటాయి. మీ ఫోన్ నంబర్/యూజర్‌నేమ్‌తో సైన్ ఇన్ చేసి కొనసాగండి.'
              : 'Location history and personal details are protected by authentication and access control. Sign in or create a fisherman/family account to share or view locations.'}
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              to="/profile"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-teal-500"
            >
              {isTe ? 'సైన్ ఇన్ / రిజిస్టర్' : 'Sign In / Create Account'}
            </Link>
            <Link
              to="/report"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-6 py-3 text-sm font-bold text-red-700 transition hover:bg-red-100"
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              {isTe ? 'నేరుగా ఫిర్యాదు నమోదు చేయండి' : 'File Missing Report Directly'}
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left column: Start Sharing + Session Lists */}
          <div className="space-y-6 lg:col-span-5">
            {/* Start Consent-Based Location Sharing */}
            <form
              onSubmit={(e) => void handleStartSession(e)}
              className="space-y-4 rounded-2xl border border-sand-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center gap-2 border-b border-sand-100 pb-3">
                <Radio className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-extrabold text-ocean-900">
                    {isTe ? 'నా లొకేషన్ షేరింగ్ ప్రారంభించండి' : 'Start Sharing My Location'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isTe
                      ? `ఖాతా: ${user?.name}`
                      : `Signed in as ${user?.name}`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={tripLabel}
                  onChange={(e) => setTripLabel(e.target.value)}
                  placeholder={isTe ? 'ప్రయాణం పేరు (ఉదా. ఉదయం వేట)' : 'Trip label (e.g. Morning Trip)'}
                  className="rounded-xl border border-sand-200 bg-sand-50/70 px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none sm:col-span-2"
                />
                <input
                  type="text"
                  value={boatName}
                  onChange={(e) => setBoatName(e.target.value)}
                  placeholder={isTe ? 'పడవ పేరు' : 'Boat name'}
                  className="rounded-xl border border-sand-200 bg-sand-50/70 px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                />
                <input
                  type="text"
                  value={boatReg}
                  onChange={(e) => setBoatReg(e.target.value)}
                  placeholder={isTe ? 'పడవ రిజిస్ట్రేషన్ నంబర్' : 'Boat reg. number'}
                  className="rounded-xl border border-sand-200 bg-sand-50/70 px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                />
                <input
                  type="text"
                  value={fishingArea}
                  onChange={(e) => setFishingArea(e.target.value)}
                  placeholder={isTe ? 'చేపల వేట ప్రాంతం / జెట్టీ' : 'Fishing area / harbour'}
                  className="rounded-xl border border-sand-200 bg-sand-50/70 px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none sm:col-span-2"
                />
                <input
                  type="text"
                  value={deviceNote}
                  onChange={(e) => setDeviceNote(e.target.value)}
                  placeholder={isTe ? 'ఫోన్ గమనిక (ఐచ్ఛికం)' : 'Device / battery note (optional)'}
                  className="rounded-xl border border-sand-200 bg-sand-50/70 px-3.5 py-2.5 text-sm text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none sm:col-span-2"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-xs leading-relaxed text-ocean-900">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-teal-300 text-teal-600 focus:ring-teal-500"
                />
                <span>
                  {isTe
                    ? 'నేను నా ఫోన్ GPS లొకేషన్‌ను స్వచ్ఛందంగా షేర్ చేయడానికి అంగీకరిస్తున్నాను. నేను ఎప్పుడైనా షేరింగ్ ఆపగలను మరియు నా అనుమతి ఉన్న కుటుంబ సభ్యులు మాత్రమే దీనిని చూడగలరు.'
                    : 'I explicitly consent to sharing my phone GPS location for safety monitoring. I can stop sharing at any time, and only family members I authorize can view it.'}
                </span>
              </label>

              <button
                type="submit"
                disabled={starting || !consentChecked}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-teal-500 disabled:opacity-50"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                {starting
                  ? isTe
                    ? 'ప్రారంభిస్తున్నాము...'
                    : 'Starting...'
                  : isTe
                  ? 'సమ్మతితో లొకేషన్ షేరింగ్ ప్రారంభించండి'
                  : 'Enable Consent-Based Sharing'}
              </button>
            </form>

            {/* Sessions List */}
            <section className="space-y-3 rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-ocean-900">
                  {isTe ? 'నా ట్రాకింగ్ సెషన్‌లు' : 'Tracking Sessions'}
                </h2>
                <button
                  type="button"
                  onClick={() => void loadSessions()}
                  className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {isTe ? 'రిఫ్రెష్' : 'Refresh'}
                </button>
              </div>

              {loading ? (
                <div className="py-6">
                  <LoadingSpinner size="sm" />
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Owned */}
                  <div>
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      {isTe ? 'మీ సెషన్‌లు' : 'My Shared Trips'} ({ownedSessions.length})
                    </p>
                    {ownedSessions.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-sand-200 bg-sand-50 p-3 text-xs text-slate-500">
                        {isTe
                          ? 'ఇంకా ఏ ట్రాకింగ్ సెషన్ ప్రారంభించబడలేదు.'
                          : 'No sharing sessions created yet.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {ownedSessions.map((s) => {
                          const meta = statusMeta(s.tracking_status, isTe);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => void openSession(s.id)}
                              className={`w-full rounded-xl border p-3 text-left transition ${
                                selectedSession?.id === s.id
                                  ? 'border-teal-500 bg-teal-50/70'
                                  : 'border-sand-200 bg-sand-50/50 hover:border-teal-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-ocean-900">
                                  {s.label || s.share_code}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.classes}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                                  {meta.label}
                                </span>
                              </div>
                              <p className="mt-1 font-mono text-[11px] text-slate-500">
                                {s.share_code} · {s.ping_count} {isTe ? 'అప్‌డేట్‌లు' : 'pings'}
                                {s.last_ping_at ? ` · ${formatAge(s.last_ping_at, isTe)}` : ''}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Shared with me */}
                  <div>
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      {isTe ? 'నాతో షేర్ చేసినవి' : 'Shared With Me'} ({sharedSessions.length})
                    </p>
                    {sharedSessions.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-sand-200 bg-sand-50 p-3 text-xs text-slate-500">
                        {isTe
                          ? 'కుటుంబ సభ్యులు మీకు అనుమతి ఇచ్చిన తర్వాత వారి స్థానం ఇక్కడ కనిపిస్తుంది.'
                          : 'When a fisherman authorizes your account, their shared location will appear here.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {sharedSessions.map((s) => {
                          const meta = statusMeta(s.tracking_status, isTe);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => void openSession(s.id)}
                              className={`w-full rounded-xl border p-3 text-left transition ${
                                selectedSession?.id === s.id
                                  ? 'border-teal-500 bg-teal-50/70'
                                  : 'border-sand-200 bg-sand-50/50 hover:border-teal-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-ocean-900">
                                  {s.fisherman_name}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.classes}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                                  {meta.label}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-slate-600">
                                {s.boat_name || s.label || s.share_code}
                                {s.last_ping_at ? ` · ${formatAge(s.last_ping_at, isTe)}` : ''}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right column: Interactive Map + Selected Session Controls */}
          <div className="space-y-6 lg:col-span-7">
            <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-ocean-900">
                  <MapPin className="h-5 w-5 text-teal-600" aria-hidden="true" />
                  {selectedSession
                    ? `${selectedSession.fisherman_name} — ${isTe ? 'చివరి స్థానం' : 'Last Known Location'}`
                    : isTe
                    ? 'ఆంధ్రప్రదేశ్ తీరప్రాంత మ్యాప్'
                    : 'Shared Locations Map (Andhra Pradesh Coast)'}
                </h2>
                {selectedSession && (
                  <button
                    type="button"
                    onClick={() => setSelectedSession(null)}
                    className="text-xs font-bold text-teal-700 hover:underline"
                  >
                    {isTe ? 'అన్నీ చూపించండి' : 'Show All Sessions'}
                  </button>
                )}
              </div>

              <LocationMap markers={mapMarkers} trackPath={trackPath} heightClassName="h-[340px]" />

              <p className="mt-2 text-[11px] text-slate-500">
                {isTe
                  ? 'మ్యాప్ డేటా © OpenStreetMap contributors. గూగుల్/పెయిడ్ API లేకుండా ఉచితంగా పనిచేస్తుంది.'
                  : 'Map tiles © OpenStreetMap contributors (Leaflet). Tap any marker to view timestamp and coordinates.'}
              </p>
            </section>

            {/* Selected session details */}
            {detailLoading && (
              <div className="rounded-2xl border border-sand-200 bg-white py-10 shadow-xs">
                <LoadingSpinner size="md" />
              </div>
            )}

            {selectedSession && !detailLoading && (
              <section className="space-y-5 rounded-2xl border border-sand-200 bg-white p-5 shadow-xs sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sand-100 pb-4">
                  <div>
                    <p className="font-mono text-xs font-bold text-teal-700">
                      {selectedSession.share_code}
                    </p>
                    <h3 className="mt-0.5 text-xl font-extrabold text-ocean-900">
                      {selectedSession.label || selectedSession.fisherman_name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {selectedSession.fisherman_name}
                      {selectedSession.boat_name ? ` · ${selectedSession.boat_name}` : ''}
                      {selectedSession.fishing_area ? ` · ${selectedSession.fishing_area}` : ''}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                      statusMeta(selectedSession.tracking_status, isTe).classes
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        statusMeta(selectedSession.tracking_status, isTe).dot
                      }`}
                    />
                    {statusMeta(selectedSession.tracking_status, isTe).label}
                  </span>
                </div>

                {/* Last location stats */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-sand-100 bg-sand-50 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {isTe ? 'చివరి లొకేషన్ సమయం' : 'Last Location Received'}
                    </p>
                    <p className="mt-1 text-sm font-bold text-ocean-900">
                      {formatTime(selectedSession.last_ping_at, isTe)}
                    </p>
                    {selectedSession.last_ping_at && (
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatAge(selectedSession.last_ping_at, isTe)}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-sand-100 bg-sand-50 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {isTe ? 'చివరి GPS అక్షాంశం / రేఖాంశం' : 'Last Coordinates'}
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-ocean-900">
                      {selectedSession.last_ping
                        ? `${selectedSession.last_ping.lat.toFixed(5)}, ${selectedSession.last_ping.lng.toFixed(5)}`
                        : '—'}
                    </p>
                    {selectedSession.last_ping?.accuracy_m != null && (
                      <p className="mt-0.5 text-xs text-slate-500">
                        ±{Math.round(selectedSession.last_ping.accuracy_m)} m
                      </p>
                    )}
                  </div>
                </div>

                {/* Owner GPS Broadcasting Controls */}
                {selectedSession.is_owner && (
                  <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
                    <h4 className="text-sm font-bold text-ocean-900">
                      {isTe ? 'GPS లొకేషన్ నియంత్రణలు (మీ పరికరం)' : 'GPS Broadcast Controls (Your Phone)'}
                    </h4>

                    {gpsStatusText && (
                      <p className="text-xs font-semibold text-teal-800">{gpsStatusText}</p>
                    )}
                    {gpsError && <AlertBanner variant="error">{gpsError}</AlertBanner>}

                    <div className="flex flex-wrap gap-2">
                      {selectedSession.is_active && (
                        <>
                          {broadcastingSessionId === selectedSession.id ? (
                            <button
                              type="button"
                              onClick={stopBrowserWatch}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
                            >
                              <Square className="h-3.5 w-3.5" aria-hidden="true" />
                              {isTe ? 'ఆటో GPS ఆపండి' : 'Pause Auto GPS'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startLiveBroadcast(selectedSession.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-500"
                            >
                              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                              {isTe
                                ? 'ప్రతి 60 సెకన్లకు GPS పంపండి'
                                : 'Share Live GPS (every 60s)'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleManualPing(selectedSession.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50"
                          >
                            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                            {isTe ? 'ఇప్పుడే స్థానం పంపండి' : 'Send Current Location Now'}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleStopSession(selectedSession.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                          >
                            <Square className="h-3.5 w-3.5" aria-hidden="true" />
                            {isTe ? 'షేరింగ్ శాశ్వతంగా ఆపండి' : 'Stop Sharing Session'}
                          </button>
                        </>
                      )}
                      {!selectedSession.is_active && (
                        <p className="text-xs text-slate-600">
                          {isTe
                            ? `షేరింగ్ ఆపబడింది: ${formatTime(selectedSession.stopped_at, isTe)}`
                            : `Sharing was stopped at ${formatTime(selectedSession.stopped_at, isTe)}.`}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Authorized family viewers (Owner only) */}
                {selectedSession.is_owner && (
                  <div className="space-y-3 rounded-xl border border-sand-200 bg-sand-50/70 p-4">
                    <h4 className="flex items-center gap-1.5 text-sm font-bold text-ocean-900">
                      <Users className="h-4 w-4 text-ocean-900" aria-hidden="true" />
                      {isTe ? 'అనుమతి ఉన్న కుటుంబ సభ్యులు' : 'Authorized Family Viewers'}
                    </h4>

                    <form onSubmit={(e) => void handleAuthorizeViewer(e)} className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={viewerIdentifier}
                        onChange={(e) => setViewerIdentifier(e.target.value)}
                        placeholder={
                          isTe
                            ? 'కుటుంబ సభ్యుని ఫోన్ నంబర్ / యూజర్‌నేమ్'
                            : "Family member's registered phone or username"
                        }
                        className="flex-1 rounded-xl border border-sand-200 bg-white px-3.5 py-2 text-sm text-ocean-900 focus:border-teal-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={authorizing || !viewerIdentifier.trim()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ocean-900 px-4 py-2 text-xs font-bold text-white hover:bg-ocean-800 disabled:opacity-50"
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        {isTe ? 'అనుమతి ఇవ్వండి' : 'Authorize Viewer'}
                      </button>
                    </form>

                    {selectedSession.authorized_viewers &&
                    selectedSession.authorized_viewers.length > 0 ? (
                      <ul className="space-y-2">
                        {selectedSession.authorized_viewers.map((v) => (
                          <li
                            key={v.user_id}
                            className="flex items-center justify-between rounded-lg border border-sand-200 bg-white px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-bold text-ocean-900">{v.name}</span>
                              <span className="ml-2 text-slate-500">
                                {v.phone || v.username || `ID #${v.user_id}`}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleRevokeViewer(v.user_id)}
                              className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:underline"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {isTe ? 'తొలగించండి' : 'Revoke'}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">
                        {isTe
                          ? 'ఇంకా ఎవరికీ అనుమతి ఇవ్వలేదు. కేవలం మీరు మాత్రమే ఈ స్థానాన్ని చూడగలరు.'
                          : 'No family viewers authorized yet. Only you can view this session.'}
                      </p>
                    )}
                  </div>
                )}

                {/* Report Missing Workflow */}
                <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="flex items-center gap-1.5 text-sm font-bold text-red-900">
                        <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
                        {isTe ? 'తప్పిపోయిన మత్స్యకారుని నివేదిక' : 'Missing Person Report'}
                      </h4>
                      <p className="mt-0.5 text-xs text-red-800">
                        {isTe
                          ? 'ఈ సెషన్‌లోని చివరి GPS వివరాలు స్వయంచాలకంగా ఫిర్యాదులో జత చేయబడతాయి.'
                          : 'Creates a Matsya Aasara missing-fisherman case pre-filled with the last recorded GPS & boat details.'}
                      </p>
                    </div>
                    {selectedSession.linked_case_reference ? (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/track?ref=${encodeURIComponent(
                              selectedSession.linked_case_reference!
                            )}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-ocean-900 px-3.5 py-2 text-xs font-bold text-white"
                      >
                        {selectedSession.linked_case_reference}
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowReportConfirm((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        {isTe ? 'తప్పిపోయినట్లు నివేదించండి' : 'Report Fisherman Missing'}
                      </button>
                    )}
                  </div>

                  {showReportConfirm && !selectedSession.linked_case_reference && (
                    <div className="space-y-3 border-t border-red-200 pt-3">
                      <textarea
                        rows={2}
                        value={reportNote}
                        onChange={(e) => setReportNote(e.target.value)}
                        placeholder={
                          isTe
                            ? 'అదనపు వివరాలు (చివరిసారి ఎప్పుడు మాట్లాడారు, సహచరులు మొదలైనవి)'
                            : 'Optional extra details (last phone call time, crew count, weather observed)'
                        }
                        className="w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-sm text-ocean-900 focus:border-red-500 focus:outline-none"
                      />
                      <p className="text-xs font-semibold text-red-900">
                        {isTe
                          ? 'గమనిక: ఇది అత్యవసర సేవలకు ఆటోమేటిక్‌గా కాల్ చేయదు. వెంటనే 1554, 1093 లేదా 112 కు కాల్ చేయండి.'
                          : 'Note: Submitting this report does NOT automatically alert Coast Guard or Police. Please also call 1554, 1093, or 112 directly.'}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={reportingMissing}
                          onClick={() => void handleReportMissing()}
                          className="rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50"
                        >
                          {reportingMissing
                            ? isTe
                              ? 'నమోదు చేస్తున్నాము...'
                              : 'Filing...'
                            : isTe
                            ? 'నివేదిక నిర్ధారించండి'
                            : 'Confirm Missing Report'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowReportConfirm(false)}
                          className="rounded-xl border border-sand-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                        >
                          {isTe ? 'రద్దు చేయండి' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Location History Table */}
                {selectedSession.history && selectedSession.history.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {isTe ? 'ఇటీవలి లొకేషన్ చరిత్ర' : 'Recent Location History'} (
                      {selectedSession.history.length})
                    </h4>
                    <div className="max-h-56 overflow-y-auto rounded-xl border border-sand-200">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-sand-50 text-slate-600">
                          <tr>
                            <th className="px-3 py-2 font-bold">{isTe ? 'సమయం' : 'Time'}</th>
                            <th className="px-3 py-2 font-bold">Lat / Lng</th>
                            <th className="px-3 py-2 font-bold">{isTe ? 'ఖచ్చితత్వం' : 'Accuracy'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand-100">
                          {selectedSession.history.slice(0, 20).map((ping) => (
                            <tr key={ping.id} className="bg-white">
                              <td className="px-3 py-2 text-slate-700">
                                {formatTime(ping.recorded_at, isTe)}
                              </td>
                              <td className="px-3 py-2 font-mono text-ocean-900">
                                {ping.lat.toFixed(5)}, {ping.lng.toFixed(5)}
                              </td>
                              <td className="px-3 py-2 text-slate-500">
                                {ping.accuracy_m != null ? `±${Math.round(ping.accuracy_m)} m` : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}

      {/* Verified Emergency Action Section (always visible!) */}
      <section className="rounded-2xl border border-red-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-100 pb-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-red-900">
            <Phone className="h-5 w-5 text-red-600" aria-hidden="true" />
            {isTe ? 'అత్యవసర సంప్రదింపు నంబర్లు (ధృవీకరించబడినవి)' : 'Official Emergency Contacts'}
          </h2>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
            {isTe ? 'అధికారిక వనరులు' : 'Verified Official Numbers'}
          </span>
        </div>

        {contactsDisclaimer && (
          <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
            {contactsDisclaimer}
          </p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {contacts.slice(0, 4).map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-xl border border-red-100 bg-red-50/40 p-4"
            >
              <div>
                <p className="text-xs font-bold text-ocean-900">
                  {isTe && c.name_te ? c.name_te : c.name}
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-red-700">
                  {c.number}
                </p>
                <p className="mt-1 text-[11px] text-slate-600">{c.availability}</p>
              </div>
              <a
                href={`tel:${c.dial_number}`}
                className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-red-700"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {isTe ? 'కాల్ చేయండి' : `Call ${c.number}`}
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
