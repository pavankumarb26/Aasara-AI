import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  Globe,
  HelpCircle,
  Lock,
  Monitor,
  MonitorOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { api, ApiError, type GuidedAppSession } from '../services/api';
import type { VisualGuideAnalysis } from '../types/api';
import { base64AudioToUrl } from '../utils/audioRecorder';

type GuideLang = 'Telugu' | 'English' | 'Tenglish';

export function GuidedApplicationPage() {
  const [session, setSession] = useState<GuidedAppSession | null>(null);
  const [language, setLanguage] = useState<GuideLang>('Telugu');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Screen sharing & vision analysis state
  const [sharing, setSharing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<VisualGuideAnalysis | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlsRef = useRef<string[]>([]);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session?.messages]);

  useEffect(() => {
    return () => {
      stopAudio();
      stopScreenSharing(false);
      audioUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setIsSpeaking(false);
  };

  const playAudio = (audioB64?: string | null, format?: string | null) => {
    if (!voiceEnabled || !audioB64) return;
    stopAudio();
    try {
      const url = base64AudioToUrl(audioB64, format || 'wav');
      audioUrlsRef.current.push(url);
      const audio = new Audio(url);
      audioRef.current = audio;
      setIsSpeaking(true);
      audio.onended = () => setIsSpeaking(false);
      audio.onerror = () => setIsSpeaking(false);
      void audio.play().catch(() => setIsSpeaking(false));
    } catch {
      setIsSpeaking(false);
    }
  };

  const speakText = async (text: string) => {
    if (!voiceEnabled || !text.trim()) return;
    stopAudio();
    try {
      const res = await api.synthesizeTts(text.trim());
      if (res.audio) playAudio(res.audio, res.audio_format);
    } catch {
      setIsSpeaking(false);
    }
  };

  const handleStart = async (selectedLang?: GuideLang) => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.startGuidedApp({
        language: selectedLang,
        user_goal: 'I want to apply for Aadhaar.',
        include_audio: voiceEnabled,
      });
      setSession(res.session);
      if (selectedLang) setLanguage(selectedLang);
      playAudio(res.audio, res.audio_format);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to start guided session.');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (payload: {
    action?: 'set_language' | 'select_service' | 'next' | 'prev' | 'repeat' | 'clarify' | 'what_to_enter' | 'stop';
    message?: string;
    language?: GuideLang;
    service_type?: 'new_enrolment' | 'update' | 'appointment' | 'other';
  }) => {
    if (!session) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.guidedAppAction({
        session_id: session.session_id,
        ...payload,
        include_audio: voiceEnabled,
      });
      setSession(res.session);
      if (payload.language) setLanguage(payload.language);
      playAudio(res.audio, res.audio_format);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to process action.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text) return;
    setInputText('');
    if (!session) {
      await handleStart(language);
      return;
    }
    await handleAction({ message: text });
  };

  const startScreenSharing = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' } as MediaTrackConstraints,
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopScreenSharing(false);
      });
      setSharing(true);
    } catch {
      setError('Screen sharing permission was cancelled or is not supported in this browser.');
    }
  };

  const stopScreenSharing = (notifyBackend = true) => {
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setSharing(false);
    setAnalyzing(false);
    if (notifyBackend && session) {
      void api.stopGuidedApp(session.session_id).catch(() => {});
    }
  };

  const captureAndAnalyze = async () => {
    const video = videoRef.current;
    if (!video || !sharing || video.videoWidth === 0) {
      setError('Please share the government website browser tab first.');
      return;
    }

    setError(null);
    setAnalyzing(true);
    analyzeAbortRef.current?.abort();
    const controller = new AbortController();
    analyzeAbortRef.current = controller;

    try {
      const canvas = document.createElement('canvas');
      const maxW = 1280;
      const scale = Math.min(1, maxW / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);

      const res = await api.analyzeGuidedAppScreen(
        {
          session_id: session?.session_id || null,
          image_base64: dataUrl,
          language,
          include_audio: voiceEnabled,
        },
        controller.signal
      );

      setAnalysis(res.analysis);
      if (res.session) setSession(res.session);
      playAudio(res.audio, res.audio_format);
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) return;
      setError(err instanceof ApiError ? err.message : 'Screen analysis failed. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const openOfficialWebsite = () => {
    const url = session?.official_url || 'https://uidai.gov.in/';
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const bbox = analysis?.target_element?.bbox_norm;
  const currentStepNum = (session?.current_step_index ?? 0) + 1;
  const totalSteps = session?.total_steps ?? 5;
  const progressPct = session ? Math.round((currentStepNum / totalSteps) * 100) : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <Sparkles className="h-5 w-5 text-blue-600" />
            AASARA AI – Guided Application Assistant
          </h1>
          <p className="text-sm text-slate-600">
            Step-by-step live guidance for official government portals in Telugu, English, and Tenglish.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(['Telugu', 'English', 'Tenglish'] as GuideLang[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => {
                setLanguage(lang);
                if (session) {
                  void handleAction({ action: 'set_language', language: lang });
                }
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                language === lang
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {lang}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              if (voiceEnabled) stopAudio();
              setVoiceEnabled((v) => !v);
            }}
            className="ml-1 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
            title={voiceEnabled ? 'Mute voice guidance' : 'Enable voice guidance'}
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4 text-blue-600" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            {isSpeaking ? 'Speaking…' : voiceEnabled ? 'Voice On' : 'Muted'}
          </button>
        </div>
      </div>

      {error && (
        <AlertBanner variant="error">
          {error}
        </AlertBanner>
      )}

      {/* Two-panel workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT PANEL: Conversation, Instructions & Step Controls */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-5">
          {/* Progress header */}
          <div className="border-b border-slate-100 p-4">
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600">
              <span>
                {session
                  ? `Step ${currentStepNum} of ${totalSteps}: ${session.current_step?.title || ''}`
                  : 'Ready to begin'}
              </span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Conversation messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ maxHeight: '420px', minHeight: '280px' }}>
            {!session ? (
              <div className="space-y-4 rounded-xl bg-blue-50 p-4 text-sm text-slate-700">
                <p className="font-semibold text-blue-900">
                  Which language would you prefer for guidance?
                </p>
                <p className="text-xs text-blue-800">
                  Select your preferred language above and click below to start the Aadhaar Guided Assistant.
                </p>
                <button
                  type="button"
                  onClick={() => void handleStart(language)}
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {loading ? <LoadingSpinner size="sm" /> : <Sparkles className="h-4 w-4" />}
                  Start Aadhaar Guidance in {language}
                </button>
              </div>
            ) : (
              session.messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'ml-8 bg-blue-600 text-white'
                      : 'mr-4 border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Service selection buttons when choosing service */}
          {session && session.stage === 'choose_service' && (
            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 bg-slate-50 p-3">
              {[
                { key: 'new_enrolment' as const, label: 'New Aadhaar Enrolment' },
                { key: 'update' as const, label: 'Aadhaar Details Update' },
                { key: 'appointment' as const, label: 'Book Appointment' },
                { key: 'other' as const, label: 'Other Aadhaar Service' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => void handleAction({ action: 'select_service', service_type: opt.key, message: opt.label })}
                  disabled={loading}
                  className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Step controls */}
          {session && (
            <div className="space-y-2 border-t border-slate-100 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleAction({ action: 'prev' })}
                  disabled={loading || currentStepNum <= 1}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Previous
                </button>
                <button
                  type="button"
                  onClick={() => void handleAction({ action: 'next' })}
                  disabled={loading || currentStepNum >= totalSteps}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  Next Step <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleAction({ action: 'repeat' });
                    if (session.last_spoken_instruction) void speakText(session.last_spoken_instruction);
                  }}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Repeat
                </button>
                <button
                  type="button"
                  onClick={() => void handleAction({ action: 'clarify' })}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <HelpCircle className="h-3.5 w-3.5" /> Don&apos;t Understand
                </button>
                <button
                  type="button"
                  onClick={() => void handleAction({ action: 'what_to_enter' })}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                >
                  What to enter?
                </button>
                <button
                  type="button"
                  onClick={() => void handleAction({ action: 'stop' })}
                  disabled={loading}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <Square className="h-3 w-3" /> Stop
                </button>
              </div>

              <form onSubmit={handleSendMessage} className="flex gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ask a question or say 'Next step', 'Repeat', 'Go back'…"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-3.5 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}
        </section>

        {/* RIGHT PANEL: Official URL, Open Website, Screen Share & Visual Highlighting */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
          {/* Official URL Bar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 p-3">
            <Globe className="h-4 w-4 text-blue-600" />
            <code className="flex-1 truncate rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700">
              {session?.official_url || 'https://uidai.gov.in/'}
            </code>
            <button
              type="button"
              onClick={openOfficialWebsite}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open Website
            </button>
            {!sharing ? (
              <button
                type="button"
                onClick={() => void startScreenSharing()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Monitor className="h-3.5 w-3.5" /> Share Screen / Tab
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void captureAndAnalyze()}
                  disabled={analyzing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {analyzing ? <LoadingSpinner size="sm" /> : <Eye className="h-3.5 w-3.5" />}
                  {analyzing ? 'Analyzing…' : 'Analyze Screen'}
                </button>
                <button
                  type="button"
                  onClick={() => stopScreenSharing(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                >
                  <MonitorOff className="h-3.5 w-3.5" /> Stop Sharing
                </button>
              </>
            )}
          </div>

          {/* Screen preview with bounding-box highlight overlay */}
          <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-slate-900" style={{ minHeight: '380px' }}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`max-h-[480px] w-full object-contain ${sharing ? 'block' : 'hidden'}`}
            />

            {!sharing && (
              <div className="max-w-md space-y-3 p-6 text-center text-slate-300">
                <Monitor className="mx-auto h-10 w-10 text-slate-400" />
                <p className="text-sm font-medium text-white">
                  Official government sites block embedding inside iframes.
                </p>
                <p className="text-xs leading-relaxed text-slate-400">
                  1. Click <strong className="text-emerald-400">Open Website</strong> to launch the official UIDAI portal in a new browser tab.<br />
                  2. Click <strong className="text-blue-400">Share Screen / Tab</strong> and select that UIDAI browser tab.<br />
                  3. Click <strong className="text-indigo-400">Analyze Screen</strong> after each step so Aasara can highlight the exact button or field.
                </p>
              </div>
            )}

            {/* Visual highlight overlay from vision analysis */}
            {sharing && bbox && (
              <div
                className="pointer-events-none absolute rounded-md border-4 border-amber-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)]"
                style={{
                  top: `${bbox[0] / 10}%`,
                  left: `${bbox[1] / 10}%`,
                  height: `${(bbox[2] - bbox[0]) / 10}%`,
                  width: `${(bbox[3] - bbox[1]) / 10}%`,
                }}
              >
                <span className="absolute -top-7 left-0 whitespace-nowrap rounded bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-900 shadow">
                  → {analysis?.target_element?.label || 'Click here'}
                </span>
              </div>
            )}
          </div>

          {/* Analysis details / error banner / privacy notice */}
          <div className="space-y-2 border-t border-slate-100 p-3 text-xs">
            {analysis?.error_detected?.has_error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <strong>Error detected:</strong> {analysis.error_detected.message}{' '}
                  {analysis.error_detected.resolution}
                </div>
              </div>
            )}
            {analysis && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="font-medium">{analysis.page_description}</span>
                {analysis.target_element?.label && (
                  <span className="rounded bg-white px-2 py-0.5 text-emerald-800">
                    Target: {analysis.target_element.label}
                  </span>
                )}
              </div>
            )}
            <div className="flex items-center gap-2 text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Screenshots are analyzed in memory only and never stored permanently.</span>
              <Lock className="ml-auto h-3.5 w-3.5" />
              <span>Never share OTPs or passwords.</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
export default GuidedApplicationPage;
