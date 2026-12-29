import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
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
import { api, ApiError } from '../services/api';
import type { VisualGuideAnalysis } from '../types/api';
import { base64AudioToUrl } from '../utils/audioRecorder';

export function VisualGuidePage() {
  const [sharing, setSharing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [guideLanguage, setGuideLanguage] = useState<'Telugu' | 'Tenglish' | 'English'>('Telugu');
  const [mode, setMode] = useState<'guide' | 'assisted'>('guide');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [userGoal, setUserGoal] = useState('');
  const [followUpQuestion, setFollowUpQuestion] = useState('');

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<VisualGuideAnalysis | null>(null);
  const [stepHistory, setStepHistory] = useState<Array<{ step: number; label: string; instruction: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlsRef = useRef<string[]>([]);
  const speechSessionRef = useRef(0);
  const lastSpokenTextRef = useRef<string>('');

  const stopAudio = () => {
    speechSessionRef.current += 1;
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    setLoadingAudio(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setIsSpeaking(false);
  };

  const stopScreenSharing = () => {
    stopAudio();
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setSharing(false);
    setAnalyzing(false);
    if (sessionId) {
      void api.stopVisualGuideSession(sessionId).catch(() => {});
    }
  };

  const stopGuidanceOnly = () => {
    stopAudio();
    analyzeAbortRef.current?.abort();
    setAnalyzing(false);
    if (sessionId) {
      void api.stopVisualGuideSession(sessionId).catch(() => {});
    }
    setSessionId(null);
    setAnalysis(null);
    setStepHistory([]);
    lastSpokenTextRef.current = '';
  };

  useEffect(() => {
    return () => {
      stopScreenSharing();
      audioUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const speakInstruction = async (text: string, forceRepeat = false) => {
    const clean = (text || '').trim();
    if (!clean) return;
    if (!forceRepeat && clean === lastSpokenTextRef.current) return;

    stopAudio();
    const session = speechSessionRef.current;
    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setLoadingAudio(true);

    try {
      const res = await api.synthesizeTts(clean, controller.signal);
      if (speechSessionRef.current !== session || !res.audio) return;
      const url = base64AudioToUrl(res.audio, res.audio_format || 'wav');
      audioUrlsRef.current.push(url);
      lastSpokenTextRef.current = clean;

      const audio = new Audio(url);
      audioRef.current = audio;
      setIsSpeaking(true);
      audio.onended = () => {
        if (speechSessionRef.current === session) {
          audioRef.current = null;
          setIsSpeaking(false);
        }
      };
      audio.onerror = () => {
        if (speechSessionRef.current === session) {
          audioRef.current = null;
          setIsSpeaking(false);
        }
      };
      void audio.play().catch(() => {
        if (speechSessionRef.current === session) setIsSpeaking(false);
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) return;
    } finally {
      if (speechSessionRef.current === session) {
        setLoadingAudio(false);
        ttsAbortRef.current = null;
      }
    }
  };

  const startScreenSharing = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setError(
        'Screen sharing is not supported in this browser. Please use a modern desktop browser (Chrome, Edge, or Firefox).'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 10, max: 15 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          stopScreenSharing();
        });
      }
      setSharing(true);
    } catch (err) {
      if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
        setError('Screen sharing permission was declined or cancelled. Click "Share Screen" when ready.');
      } else {
        setError('Could not start screen sharing. Please check browser permissions.');
      }
    }
  };

  const captureFrameBase64 = (): string | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
    const maxW = 1280;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  };

  const handleAnalyzeNextStep = async (questionOverride?: string) => {
    if (!sharing || analyzing) return;
    const frame = captureFrameBase64();
    if (!frame) {
      setError('Waiting for shared screen video frame. Please try again in a moment.');
      return;
    }

    stopAudio();
    setError(null);
    setAnalyzing(true);
    const controller = new AbortController();
    analyzeAbortRef.current = controller;

    try {
      const res = await api.analyzeVisualScreen(
        {
          image_base64: frame,
          session_id: sessionId,
          user_goal: userGoal.trim(),
          user_message: (questionOverride ?? followUpQuestion).trim(),
          language: guideLanguage,
          mode,
        },
        controller.signal
      );

      if (questionOverride !== undefined || followUpQuestion.trim()) {
        setFollowUpQuestion('');
      }
      const next = res.analysis;
      setSessionId(next.session_id);
      setAnalysis(next);
      setStepHistory((prev) => [
        ...prev,
        {
          step: next.step_number,
          label: next.target_element?.label || 'Step',
          instruction: next.instruction,
        },
      ]);

      if (voiceEnabled && next.spoken_instruction) {
        void speakInstruction(next.spoken_instruction, true);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) return;
      setError(err instanceof ApiError ? err.message : 'Screen analysis failed. Please try again.');
    } finally {
      setAnalyzing(false);
      analyzeAbortRef.current = null;
    }
  };

  const bbox = analysis?.target_element?.bbox_norm;
  const showHighlight =
    Boolean(sharing && analysis && bbox && bbox.length === 4) &&
    (analysis?.target_element?.confidence ?? 0) >= 0.55;

  const progressPct = analysis
    ? Math.min(100, Math.round((analysis.step_number / Math.max(1, analysis.estimated_total_steps)) * 100))
    : 0;

  return (
    <div className="space-y-6">
      {/* Header & Privacy Safeguard Banner */}
      <div className="rounded-3xl border border-sand-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-forest-50 px-3 py-1 text-xs font-bold text-forest-800">
              <Eye className="h-3.5 w-3.5 text-teal-600" />
              <span>AASARA VISUAL GUIDE · Digital Government Application Assistant</span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-forest-950">
              Your Personal Digital Government Guide
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Share your browser tab with any government portal (Jnanabhumi, MeeSeva, NTR Bharosa, NSP). Aasara AI
              highlights where to click and guides you step by step in Telugu, Tenglish, or English.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!sharing ? (
              <button
                type="button"
                onClick={() => void startScreenSharing()}
                className="inline-flex items-center gap-2 rounded-2xl bg-forest-800 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-forest-700"
              >
                <Monitor className="h-4 w-4" />
                <span>Share Screen</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopScreenSharing}
                className="inline-flex items-center gap-2 rounded-2xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-red-700"
              >
                <MonitorOff className="h-4 w-4" />
                <span>Stop Sharing</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs text-teal-900">
          <Lock className="h-4 w-4 shrink-0 text-teal-700" />
          <span>
            <strong>Privacy First:</strong> Screenshots are only captured when you click{' '}
            <em>Next Step / Analyze Screen</em> and are never saved permanently. Never share passwords, OTPs, or bank
            PINs.
          </span>
        </div>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Live Screen Preview + Visual Highlight Overlay */}
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-3xl border border-sand-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    sharing ? 'animate-pulse bg-emerald-500' : 'bg-slate-300'
                  }`}
                />
                <span className="text-xs font-bold text-forest-950">
                  {sharing ? 'Live Shared Screen' : 'No Screen Shared Yet'}
                </span>
                {analyzing && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                    <LoadingSpinner size="sm" />
                    <span>Analyzing screen...</span>
                  </span>
                )}
              </div>

              {sharing && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => void handleAnalyzeNextStep()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{analysis ? 'Next Step' : 'Analyze Screen'}</span>
                  </button>
                  {analysis && (
                    <button
                      type="button"
                      onClick={stopGuidanceOnly}
                      className="inline-flex items-center gap-1 rounded-xl border border-sand-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-sand-50"
                    >
                      <Square className="h-3 w-3" />
                      <span>Stop Guidance</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Video + Overlay Container */}
            <div className="relative overflow-hidden rounded-2xl border border-sand-200 bg-slate-950" style={{ minHeight: '360px' }}>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-contain ${sharing ? 'block' : 'hidden'}`}
              />

              {!sharing && (
                <div className="flex min-h-[360px] flex-col items-center justify-center p-6 text-center text-slate-300">
                  <Monitor className="h-12 w-12 text-teal-400" />
                  <p className="mt-3 text-sm font-bold text-white">
                    Open a government portal in another browser tab, then click &ldquo;Share Screen&rdquo;
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-400">
                    Select that browser tab or window. Aasara Visual Guide will highlight fields, explain formats, and
                    guide you in Telugu, Tenglish, or English.
                  </p>
                  <button
                    type="button"
                    onClick={() => void startScreenSharing()}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-500 px-4 py-2 text-xs font-bold text-white hover:bg-teal-400"
                  >
                    <Monitor className="h-4 w-4" />
                    <span>Share Screen Now</span>
                  </button>
                </div>
              )}

              {/* Visual Highlight Overlay (only rendered when bbox_norm is reliably detected) */}
              {showHighlight && bbox && (
                <div
                  className="pointer-events-none absolute rounded-lg border-4 border-blue-500 bg-blue-500/10 shadow-[0_0_0_4px_rgba(59,130,246,0.25)] transition-all duration-300"
                  style={{
                    top: `${bbox[0] / 10}%`,
                    left: `${bbox[1] / 10}%`,
                    height: `${Math.max(2, (bbox[2] - bbox[0]) / 10)}%`,
                    width: `${Math.max(2, (bbox[3] - bbox[1]) / 10)}%`,
                  }}
                >
                  <div className="absolute -top-8 left-0 inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-md">
                    <ArrowRight className="h-3 w-3" />
                    <span>{analysis?.target_element?.label || 'Click here'}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Goal + Follow-up Question */}
          <div className="rounded-3xl border border-sand-200 bg-white p-4 shadow-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-forest-950">
                Application Goal (Optional)
                <input
                  type="text"
                  value={userGoal}
                  onChange={(e) => setUserGoal(e.target.value)}
                  placeholder="e.g., Widow Pension, Jnanabhumi B.Tech Scholarship, Income Certificate"
                  className="mt-1 w-full rounded-xl border border-sand-200 bg-sand-50 px-3 py-2 text-xs font-normal focus:border-teal-500 focus:bg-white focus:outline-none"
                />
              </label>

              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  void handleAnalyzeNextStep();
                }}
                className="flex items-end gap-2"
              >
                <label className="block flex-1 text-xs font-bold text-forest-950">
                  Ask About Current Screen
                  <input
                    type="text"
                    value={followUpQuestion}
                    onChange={(e) => setFollowUpQuestion(e.target.value)}
                    placeholder="e.g., What should I select in this dropdown?"
                    className="mt-1 w-full rounded-xl border border-sand-200 bg-sand-50 px-3 py-2 text-xs font-normal focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                </label>
                <button
                  type="submit"
                  disabled={!sharing || analyzing}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-forest-800 px-3 text-xs font-bold text-white hover:bg-forest-700 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Ask</span>
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Right: Step-by-Step Guidance Panel */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Controls: Language, Mode, Voice */}
          <div className="rounded-3xl border border-sand-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wide text-forest-900">
                Guide Settings
              </span>
              <button
                type="button"
                onClick={() => {
                  if (voiceEnabled) stopAudio();
                  setVoiceEnabled((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold ${
                  voiceEnabled
                    ? 'border-teal-200 bg-teal-50 text-teal-800'
                    : 'border-sand-200 bg-white text-slate-600'
                }`}
              >
                {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span>{voiceEnabled ? 'Voice On' : 'Muted'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-bold text-slate-600">
                Language
                <select
                  value={guideLanguage}
                  onChange={(e) => setGuideLanguage(e.target.value as 'Telugu' | 'Tenglish' | 'English')}
                  className="mt-1 w-full rounded-xl border border-sand-200 bg-sand-50 px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="Telugu">తెలుగు (Telugu)</option>
                  <option value="Tenglish">Tenglish</option>
                  <option value="English">English</option>
                </select>
              </label>

              <label className="text-[11px] font-bold text-slate-600">
                Interaction Mode
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'guide' | 'assisted')}
                  className="mt-1 w-full rounded-xl border border-sand-200 bg-sand-50 px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="guide">Mode A: Guide Mode</option>
                  <option value="assisted">Mode B: Assisted (Preview)</option>
                </select>
              </label>
            </div>

            {mode === 'assisted' && (
              <p className="rounded-xl bg-amber-50 p-2.5 text-[11px] text-amber-900">
                <strong>Assisted Mode Guardrail:</strong> Final submission, payments, document uploads, and legal
                declarations always require your explicit manual confirmation.
              </p>
            )}
          </div>

          {/* Step Progress & Current Instruction */}
          <div className="rounded-3xl border border-sand-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-forest-950">
                {analysis ? `Step ${analysis.step_number} of ~${analysis.estimated_total_steps}` : 'Step-by-Step Guidance'}
              </h2>
              {analysis?.step_completed_from_previous && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Previous Done</span>
                </span>
              )}
            </div>

            {analysis && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-sand-100">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            {!analysis ? (
              <p className="text-xs leading-relaxed text-slate-600">
                Share your screen and click <strong>Analyze Screen</strong>. Aasara AI will identify the current portal,
                highlight the exact field, and tell you what to enter.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-sand-50 p-3 text-xs">
                  <p className="font-bold text-forest-950">{analysis.page_description}</p>
                  <p className="mt-0.5 text-teal-800">Task: {analysis.current_task}</p>
                </div>

                {analysis.error_detected?.has_error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                    <p className="flex items-center gap-1 font-bold">
                      <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                      <span>Error Detected on Screen</span>
                    </p>
                    <p className="mt-1">{analysis.error_detected.message}</p>
                    {analysis.error_detected.resolution && (
                      <p className="mt-1 font-semibold">Fix: {analysis.error_detected.resolution}</p>
                    )}
                  </div>
                )}

                <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-3.5 text-sm leading-relaxed text-forest-950">
                  {analysis.instruction}
                </div>

                {analysis.target_element?.label && analysis.target_element.label !== 'None' && (
                  <div className="space-y-1 rounded-xl border border-sand-200 p-3 text-xs text-slate-700">
                    <p>
                      <strong>Target:</strong> {analysis.target_element.label} ({analysis.target_element.element_type})
                    </p>
                    <p>
                      <strong>Location:</strong> {analysis.target_element.location_description}
                    </p>
                    {analysis.what_to_enter && (
                      <p>
                        <strong>What to enter:</strong> {analysis.what_to_enter}
                      </p>
                    )}
                    {analysis.required_format && (
                      <p>
                        <strong>Format:</strong> {analysis.required_format}
                      </p>
                    )}
                  </div>
                )}

                {analysis.requires_explicit_confirmation && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      <strong>Confirmation Required:</strong> Review all details carefully before submitting,
                      uploading, or making any payment.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={analyzing || !sharing}
                    onClick={() => void handleAnalyzeNextStep()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest-800 px-3 py-2 text-xs font-bold text-white hover:bg-forest-700 disabled:opacity-50"
                  >
                    <span>Next Step</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={loadingAudio || !analysis.spoken_instruction}
                    onClick={() => void speakInstruction(analysis.spoken_instruction, true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                  >
                    {loadingAudio ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    <span>{isSpeaking ? 'Replay' : 'Repeat'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Completed Steps Log */}
          {stepHistory.length > 0 && (
            <div className="rounded-3xl border border-sand-200 bg-white p-5 shadow-xs">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Session Steps ({stepHistory.length})
              </h3>
              <ul className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto text-xs text-slate-700">
                {stepHistory.map((item, idx) => (
                  <li key={idx} className="rounded-lg bg-sand-50 px-2.5 py-1.5">
                    <span className="font-bold text-forest-800">Step {item.step}:</span> {item.label}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
