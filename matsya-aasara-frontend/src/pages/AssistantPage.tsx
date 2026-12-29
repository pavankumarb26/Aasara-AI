import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  History,
  Languages,
  ListChecks,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { WaveformVisualizer } from '../components/WaveformVisualizer';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import type { ConversationSummary, RecommendedSchemeSummary } from '../types/api';
import {
  base64AudioToUrl,
  startWavRecording,
  type WavRecorderHandle,
} from '../utils/audioRecorder';

interface ChatTurn {
  id: string;
  userText: string;
  assistantText: string;
  language?: string;
  audioUrl?: string;
  timestamp: string;
  providerUnavailable?: boolean;
}

const CATEGORY_LABELS: Record<string, { en: string; te: string }> = {
  education: { en: 'Education', te: 'విద్య & స్కాలర్‌షిప్‌లు' },
  healthcare: { en: 'Healthcare', te: 'ఆరోగ్యం & వైద్య సేవలు' },
  fisheries: { en: 'Fisheries', te: 'మత్స్యశాఖ' },
  welfare: { en: 'Welfare', te: 'సంక్షేమ పథకాలు' },
  pensions: { en: 'Pensions', te: 'పెన్షన్లు' },
  assistance: { en: 'Assistance', te: 'కుటుంబ & ప్రమాద సహాయం' },
  certificates: { en: 'Certificates & Services', te: 'సర్టిఫికెట్లు & సేవలు' },
  policies: { en: 'Policies & Schemes', te: 'ప్రభుత్వ పథకాలు' },
};

const DOMAIN_OPTIONS = [
  { id: '', en: 'All', te: 'అన్నీ' },
  { id: 'education', en: 'Education', te: 'విద్య' },
  { id: 'healthcare', en: 'Healthcare', te: 'ఆరోగ్యం' },
  { id: 'fisheries', en: 'Fisheries', te: 'మత్స్యశాఖ' },
  { id: 'welfare', en: 'Welfare', te: 'సంక్షేమం' },
];

export function AssistantPage() {
  const { language: appLang } = useApp();
  const isTe = appLang === 'Telugu';
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialCategory = searchParams.get('category') || '';
  const initialQuery = searchParams.get('q') || '';
  const initialConvParam = searchParams.get('conversation');

  const [category, setCategory] = useState<string>(initialCategory);
  const [crossCategory, setCrossCategory] = useState<string | null>(null);
  const [detectedLanguage, setDetectedLanguage] = useState<string>('Telugu / Tenglish / English');
  const [conversationId, setConversationId] = useState<number | null>(
    initialConvParam ? Number(initialConvParam) || null : null
  );
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [recommendedSchemes, setRecommendedSchemes] = useState<RecommendedSchemeSummary[]>([]);
  const [actionPlan, setActionPlan] = useState<string[]>([]);
  const [suggestedFollowups, setSuggestedFollowups] = useState<string[]>([]);
  const [urgentMode, setUrgentMode] = useState(false);
  const [savedCaseRef, setSavedCaseRef] = useState<string | null>(null);

  const [textInput, setTextInput] = useState('');
  const [recording, setRecording] = useState(false);
  const [handsFreeVad, setHandsFreeVad] = useState(true);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [loadingTtsTurnId, setLoadingTtsTurnId] = useState<string | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const recorderRef = useRef<WavRecorderHandle | null>(null);
  const timerRef = useRef<number | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlsRef = useRef<string[]>([]);
  const historyEndRef = useRef<HTMLDivElement | null>(null);
  const initialQuerySentRef = useRef(false);
  const submittingVoiceRef = useRef(false);
  const sendingTextRef = useRef(false);
  const activeFetchAbortRef = useRef<AbortController | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const playbackSessionRef = useRef(0);

  const loadConversations = async () => {
    try {
      const res = await api.getConversations();
      setConversations(res.conversations || []);
    } catch {
      // ignore non-fatal history load error
    }
  };

  useEffect(() => {
    void loadConversations();
    if (initialConvParam) {
      const id = Number(initialConvParam);
      if (id > 0) void openConversation(id);
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (vadRafRef.current) window.cancelAnimationFrame(vadRafRef.current);
      activeFetchAbortRef.current?.abort();
      recorderRef.current?.cancel();
      audioRef.current?.pause();
      audioUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, processing]);

  useEffect(() => {
    if (initialQuery && !initialQuerySentRef.current) {
      initialQuerySentRef.current = true;
      void handleSendText(initialQuery);
    }
  }, [initialQuery]);

  const stopAllAudioPlayback = () => {
    playbackSessionRef.current += 1;
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    setLoadingTtsTurnId(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingTurnId(null);
  };

  const playAudioUrl = (turnId: string, url: string) => {
    if (audioRef.current && playingTurnId === turnId) {
      stopAllAudioPlayback();
      return;
    }
    stopAllAudioPlayback();
    const session = playbackSessionRef.current;
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingTurnId(turnId);
    audio.onended = () => {
      if (playbackSessionRef.current === session) {
        audioRef.current = null;
        setPlayingTurnId(null);
      }
    };
    audio.onerror = () => {
      if (playbackSessionRef.current === session) {
        audioRef.current = null;
        setPlayingTurnId(null);
        setError(isTe ? 'ఆడియో ప్లేబ్యాక్ విఫలమైంది.' : 'Audio playback failed.');
      }
    };
    void audio.play().catch(() => {
      if (playbackSessionRef.current === session) {
        audioRef.current = null;
        setPlayingTurnId(null);
      }
    });
  };

  const fetchAndPlayTts = async (turnId: string, text: string) => {
    stopAllAudioPlayback();
    const session = playbackSessionRef.current;
    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setLoadingTtsTurnId(turnId);

    try {
      const res = await api.synthesizeTts(text, controller.signal, appLang);
      if (playbackSessionRef.current !== session) return;
      if (!res.audio) {
        throw new Error('Empty audio returned.');
      }
      const url = base64AudioToUrl(res.audio, res.audio_format || 'wav');
      audioUrlsRef.current.push(url);
      setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, audioUrl: url } : t)));
      if (playbackSessionRef.current === session) {
        playAudioUrl(turnId, url);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) return;
      if (playbackSessionRef.current === session) {
        setError(
          err instanceof ApiError
            ? err.message
            : isTe
            ? 'వాయిస్ ప్లేబ్యాక్ అందుబాటులో లేదు.'
            : 'Voice playback unavailable right now.'
        );
      }
    } finally {
      if (playbackSessionRef.current === session) {
        setLoadingTtsTurnId(null);
        ttsAbortRef.current = null;
      }
    }
  };

  const replayTurnTts = async (turn: ChatTurn) => {
    if (playingTurnId === turn.id) {
      stopAllAudioPlayback();
      return;
    }
    if (turn.audioUrl) {
      playAudioUrl(turn.id, turn.audioUrl);
      return;
    }
    await fetchAndPlayTts(turn.id, turn.assistantText);
  };

  const ensureConversation = async (): Promise<number> => {
    if (conversationId !== null) return conversationId;
    const res = await api.createAasaraConversation(category || undefined);
    setConversationId(res.conversation_id);
    void loadConversations();
    return res.conversation_id;
  };

  const openConversation = async (id: number) => {
    if (processing || recording) return;
    setError(null);
    stopAllAudioPlayback();
    setProcessing(true);
    try {
      const res = await api.getConversationMessages(id);
      const msgs = res.messages || [];
      const loaded: ChatTurn[] = [];
      for (let i = 0; i < msgs.length; i++) {
        if (msgs[i].role === 'user') {
          const next = msgs[i + 1]?.role === 'assistant' ? msgs[i + 1] : null;
          loaded.push({
            id: String(msgs[i].id),
            userText: msgs[i].content,
            assistantText: next?.content || '',
            timestamp: msgs[i].created_at
              ? new Date(msgs[i].created_at!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '',
          });
        }
      }
      setConversationId(id);
      setTurns(loaded);
      setShowHistory(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load conversation.');
    } finally {
      setProcessing(false);
    }
  };

  const handleNewConversation = async () => {
    if (processing || recording) return;
    stopAllAudioPlayback();
    setError(null);
    setTurns([]);
    setRecommendedSchemes([]);
    setActionPlan([]);
    setSuggestedFollowups([]);
    setCrossCategory(null);
    setUrgentMode(false);
    setSavedCaseRef(null);
    const res = await api.createAasaraConversation(category || undefined);
    setConversationId(res.conversation_id);
    void loadConversations();
  };

  const applyTurnResponse = (res: Awaited<ReturnType<typeof api.sendTextChat>>) => {
    setConversationId(res.conversation_id);
    if (res.primary_category) setCategory(res.primary_category);
    setCrossCategory(res.cross_category || null);
    setDetectedLanguage(res.language || 'English');
    setRecommendedSchemes(res.recommended_schemes || []);
    setActionPlan(res.action_plan || []);
    setSuggestedFollowups(res.suggested_followups || []);
    setUrgentMode(Boolean(res.urgent));

    let audioUrl: string | undefined;
    if (res.audio) {
      audioUrl = base64AudioToUrl(res.audio, res.audio_format || 'wav');
      audioUrlsRef.current.push(audioUrl);
    }

    const turnId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newTurn: ChatTurn = {
      id: turnId,
      userText: res.transcript,
      assistantText: res.response,
      language: res.language,
      audioUrl,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      providerUnavailable: res.provider_unavailable,
    };
    setTurns((prev) => [...prev, newTurn]);
    void loadConversations();

    if (autoPlay && audioUrl) {
      playAudioUrl(turnId, audioUrl);
    } else if (autoPlay && !audioUrl && res.response) {
      // Non-blocking background TTS for text turns with cancellation/session guard
      void fetchAndPlayTts(turnId, res.response);
    }
  };

  const handleSendText = async (overrideMessage?: string) => {
    const msg = (overrideMessage ?? textInput).trim();
    if (!msg || processing || sendingTextRef.current) return;
    sendingTextRef.current = true;
    // Barge-in: stop TTS if user submits a message
    stopAllAudioPlayback();
    setError(null);
    setFailedMessage(null);
    setProcessing(true);

    try {
      const res = await api.sendTextChat({
        message: msg,
        conversation_id: conversationId,
        category: category || null,
        language: appLang,
        include_audio: false,
      });
      if (!overrideMessage) setTextInput('');
      applyTurnResponse(res);
    } catch (err) {
      setFailedMessage(msg);
      setError(err instanceof ApiError ? err.message : 'Could not reach Aasara AI backend.');
    } finally {
      setProcessing(false);
      sendingTextRef.current = false;
    }
  };

  const stopRecordingAndSubmit = async () => {
    if (!recorderRef.current || submittingVoiceRef.current) return;
    submittingVoiceRef.current = true;
    if (vadRafRef.current) {
      window.cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecordSeconds(0);
    setRecording(false);
    setAnalyser(null);

    try {
      const wavBlob = await recorderRef.current.stop();
      recorderRef.current = null;
      // Ignore accidental ultra-short noise clicks (< ~8KB WAV)
      if (wavBlob.size < 8000) {
        submittingVoiceRef.current = false;
        return;
      }
      setProcessing(true);
      const convId = await ensureConversation();
      const res = await api.sendVoiceTurn(wavBlob, convId, category || null, appLang);
      applyTurnResponse(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isTe
          ? 'మాటను గుర్తించలేకపోయాము. దయచేసి మళ్ళీ ప్రయత్నించండి.'
          : 'Could not process voice input. Please try again.'
      );
    } finally {
      setProcessing(false);
      submittingVoiceRef.current = false;
    }
  };

  const startRecording = async () => {
    if (recording || processing) return;
    // Barge-in: immediately stop assistant TTS so TTS never feeds into mic!
    stopAllAudioPlayback();
    setError(null);
    submittingVoiceRef.current = false;

    try {
      const handle = await startWavRecording();
      recorderRef.current = handle;
      const node = handle.getAnalyser();
      setAnalyser(node);
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);

      // Optional Hands-Free VAD loop: waits for speech above noise floor,
      // then auto-submits after 1.45s of silence so natural pauses don't cut off sentences.
      if (handsFreeVad && node) {
        const data = new Uint8Array(node.frequencyBinCount);
        let speechDetected = false;
        let speechStartMs = 0;
        let lastSpeechMs = performance.now();
        const startMs = performance.now();

        const tick = () => {
          if (!recorderRef.current || submittingVoiceRef.current) return;
          node.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i++) {
            const norm = (data[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / data.length);
          const now = performance.now();

          if (rms > 0.028) {
            if (!speechDetected) {
              speechDetected = true;
              speechStartMs = now;
            }
            lastSpeechMs = now;
          } else if (speechDetected && now - speechStartMs > 550 && now - lastSpeechMs > 1450) {
            void stopRecordingAndSubmit();
            return;
          } else if (!speechDetected && now - startMs > 15000) {
            // Stop idle mic after 15s of pure silence
            recorderRef.current?.cancel();
            recorderRef.current = null;
            setRecording(false);
            setAnalyser(null);
            if (timerRef.current) window.clearInterval(timerRef.current);
            setRecordSeconds(0);
            return;
          }
          vadRafRef.current = window.requestAnimationFrame(tick);
        };
        vadRafRef.current = window.requestAnimationFrame(tick);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Microphone access denied.');
    }
  };

  const handleSaveAsCase = async () => {
    if (!conversationId) return;
    try {
      const res = await api.saveConversationAsCase(conversationId);
      setSavedCaseRef(res.case_reference);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save case.');
    }
  };

  const voiceState: 'listening' | 'processing' | 'speaking' | 'idle' = recording
    ? 'listening'
    : processing
    ? 'processing'
    : playingTurnId
    ? 'speaking'
    : 'idle';

  const voiceStatusLabel =
    voiceState === 'listening'
      ? isTe
        ? `వింటోంది... ${recordSeconds}సె`
        : `Listening... ${recordSeconds}s`
      : voiceState === 'processing'
      ? isTe
        ? 'సమాధానం సిద్ధం అవుతోంది...'
        : 'Thinking...'
      : voiceState === 'speaking'
      ? isTe
        ? 'మాట్లాడుతోంది...'
        : 'Speaking...'
      : isTe
      ? 'మాట్లాడటానికి మైక్ నొక్కండి'
      : 'Tap microphone to speak';

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Large ChatGPT-style Voice Stage */}
      <div className="flex flex-col items-center justify-between rounded-3xl border border-sand-200 bg-white p-6 shadow-xs lg:col-span-5">
        {/* Domain Selector */}
        <div className="w-full">
          <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {isTe ? 'సహాయక విభాగం' : 'Assistant Domain'}
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {DOMAIN_OPTIONS.map((d) => {
              const active = category === d.id;
              return (
                <button
                  key={d.id || 'all'}
                  type="button"
                  onClick={() => {
                    if (category !== d.id) {
                      setCategory(d.id);
                      setCrossCategory(null);
                    }
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-forest-900 text-white'
                      : 'border border-sand-200 bg-sand-50 text-slate-600 hover:bg-sand-100 hover:text-forest-900'
                  }`}
                >
                  {isTe ? d.te : d.en}
                </button>
              );
            })}
          </div>
        </div>

        {/* Animated Circular Voice Orb */}
        <div className="my-8 flex flex-col items-center">
          <div className="relative flex h-52 w-52 items-center justify-center sm:h-60 sm:w-60">
            {voiceState === 'listening' && (
              <span
                className="animate-pulse-ring absolute inset-0 rounded-full bg-emerald-400/35"
                aria-hidden="true"
              />
            )}
            {voiceState === 'speaking' && (
              <span
                className="animate-pulse-ring absolute inset-0 rounded-full bg-teal-400/40"
                aria-hidden="true"
              />
            )}
            {voiceState === 'processing' && (
              <span
                className="absolute inset-0 animate-spin rounded-full border-4 border-teal-100 border-t-teal-600"
                aria-hidden="true"
              />
            )}
            <div
              className={`flex h-44 w-44 items-center justify-center rounded-full shadow-lg transition-transform duration-300 sm:h-52 sm:w-52 ${
                voiceState === 'listening'
                  ? 'scale-105 bg-gradient-to-br from-emerald-500 via-teal-600 to-forest-900'
                  : voiceState === 'processing'
                  ? 'scale-95 bg-gradient-to-br from-teal-600 via-forest-800 to-forest-950'
                  : voiceState === 'speaking'
                  ? 'scale-105 bg-gradient-to-br from-teal-400 via-teal-600 to-forest-900'
                  : 'bg-gradient-to-br from-forest-800 via-teal-700 to-forest-950'
              }`}
            >
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((bar) => (
                  <span
                    key={bar}
                    className={`w-1.5 rounded-full bg-white/90 transition-all ${
                      voiceState === 'listening' || voiceState === 'speaking'
                        ? 'animate-wave-bar h-12'
                        : voiceState === 'processing'
                        ? 'h-4 opacity-70 animate-pulse'
                        : 'h-3 opacity-50'
                    }`}
                    style={
                      voiceState === 'listening' || voiceState === 'speaking'
                        ? { animationDelay: `${bar * 120}ms` }
                        : undefined
                    }
                  />
                ))}
              </div>
            </div>
          </div>

          <p className="mt-5 text-sm font-bold text-forest-950">{voiceStatusLabel}</p>
          <p className="mt-1 text-xs text-slate-500">{detectedLanguage}</p>
        </div>

        {/* Large Center Microphone Button */}
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => (recording ? void stopRecordingAndSubmit() : void startRecording())}
            disabled={processing}
            aria-label={recording ? 'Stop recording' : 'Start voice recording'}
            className={`relative flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition-all duration-200 focus:outline-none focus:ring-4 ${
              recording
                ? 'bg-red-600 hover:bg-red-700 focus:ring-red-200'
                : 'bg-teal-600 hover:scale-105 hover:bg-teal-700 focus:ring-teal-200 disabled:opacity-50'
            }`}
          >
            {recording ? (
              <Square className="h-8 w-8" aria-hidden="true" />
            ) : (
              <Mic className="h-9 w-9" aria-hidden="true" />
            )}
          </button>
          <p className="text-[11px] text-slate-500">
            {recording
              ? isTe
                ? 'ఆపడానికి మైక్ నొక్కండి'
                : 'Tap to stop & send'
              : isTe
              ? 'మైక్ నొక్కితే AI మాట ఆగుతుంది'
              : 'Tap mic to interrupt or speak'}
          </p>
        </div>
      </div>

      {/* Transcript & Conversation Column */}
      <div className="flex flex-col rounded-3xl border border-sand-200 bg-white shadow-xs lg:col-span-7">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand-200 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-forest-950">
                {isTe ? 'ఆసరా AI సహాయకుడు' : 'Aasara AI Assistant'}
              </h1>
              {category && CATEGORY_LABELS[category] && (
                <span className="rounded-full bg-forest-100 px-2.5 py-0.5 text-xs font-bold text-forest-800">
                  {isTe ? CATEGORY_LABELS[category].te : CATEGORY_LABELS[category].en}
                </span>
              )}
              {crossCategory && CATEGORY_LABELS[crossCategory] && (
                <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                  + {isTe ? CATEGORY_LABELS[crossCategory].te : CATEGORY_LABELS[crossCategory].en}
                </span>
              )}
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Languages className="h-3.5 w-3.5 text-teal-600" />
              <span>{detectedLanguage}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                autoPlay
                  ? 'border-teal-200 bg-teal-50 text-teal-800'
                  : 'border-sand-200 bg-white text-slate-600'
              }`}
            >
              {autoPlay ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{autoPlay ? (isTe ? 'వాయిస్ ఆన్' : 'Voice On') : (isTe ? 'మ్యూట్' : 'Muted')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sand-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-sand-50"
            >
              <History className="h-3.5 w-3.5" />
              <span>{isTe ? 'గత చర్చలు' : 'History'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleNewConversation()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-700"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>{isTe ? 'కొత్త చర్చ' : 'New'}</span>
            </button>
          </div>
        </div>

        {/* Urgent Safety Banner */}
        {urgentMode && (
          <div className="mx-5 mt-4 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-red-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold">
                {isTe ? 'అత్యవసర ప్రాధాన్యత: ముందుగా రిపోర్ట్ చేయండి' : 'Urgent Safety Priority: Report Immediately'}
              </p>
              <p>
                Call <strong>112</strong> (Emergency), <strong>1554</strong> (Coast Guard), or{' '}
                <strong>1093</strong> (Marine Police) right away. Do not wait to collect documents.
              </p>
            </div>
          </div>
        )}

        {/* History Drawer */}
        {showHistory && (
          <div className="mx-5 mt-4 max-h-56 overflow-y-auto rounded-2xl border border-sand-200 bg-sand-50 p-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              {isTe ? 'గత సంభాషణలు' : 'Previous Conversations'}
            </p>
            <div className="space-y-1.5">
              {conversations.slice(0, 12).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void openConversation(c.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    conversationId === c.id ? 'bg-teal-100 font-bold text-teal-900' : 'bg-white hover:bg-sand-100'
                  }`}
                >
                  <span className="truncate">{c.title}</span>
                  <span className="ml-2 shrink-0 text-[10px] text-slate-500">{c.language}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mx-5 mt-4">
            <AlertBanner variant="error" title="Notice">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{error}</span>
                {failedMessage && !processing && (
                  <button
                    type="button"
                    onClick={() => void handleSendText(failedMessage)}
                    className="rounded-lg bg-red-700 px-3 py-1 text-xs font-bold text-white hover:bg-red-800"
                  >
                    {isTe ? 'మళ్ళీ ప్రయత్నించండి' : 'Retry'}
                  </button>
                )}
              </div>
            </AlertBanner>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5" style={{ minHeight: '360px', maxHeight: '560px' }}>
          {turns.length === 0 && !processing && (
            <div className="rounded-2xl border border-dashed border-sand-200 bg-sand-50/70 p-6 text-center">
              <p className="text-sm font-bold text-forest-950">
                {isTe
                  ? 'తెలుగు, Tenglish లేదా English లో మాట్లాడండి లేదా టైప్ చేయండి'
                  : 'Speak or type in Telugu, Tenglish, or English'}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {isTe
                  ? 'మీ సమస్యను వివరించండి — మేము అర్హత, పత్రాలు మరియు తదుపరి దశలను సూచిస్తాము.'
                  : 'Explain your situation naturally. Voice and text share the exact same conversation memory.'}
              </p>
            </div>
          )}

          {turns.map((turn) => (
            <div key={turn.id} className="space-y-3">
              {/* User bubble */}
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-xs bg-forest-800 px-4 py-3 text-sm text-white shadow-xs">
                  <p className="whitespace-pre-wrap leading-relaxed">{turn.userText}</p>
                  <p className="mt-1 text-right text-[10px] text-emerald-200">{turn.timestamp}</p>
                </div>
              </div>

              {/* Assistant bubble */}
              {turn.assistantText && (
                <div className="flex justify-start">
                  <div className="max-w-[90%] rounded-2xl rounded-tl-xs border border-sand-200 bg-sand-50 px-4 py-3 text-sm text-slate-800 shadow-xs">
                    <p className="whitespace-pre-wrap leading-relaxed">{turn.assistantText}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-sand-200/70 pt-2">
                      <button
                        type="button"
                        disabled={loadingTtsTurnId === turn.id}
                        onClick={() => void replayTurnTts(turn)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60"
                      >
                        {loadingTtsTurnId === turn.id ? (
                          <>
                            <LoadingSpinner size="sm" />
                            <span>{isTe ? 'ఆడియో తయారవుతోంది...' : 'Generating audio...'}</span>
                          </>
                        ) : playingTurnId === turn.id ? (
                          <>
                            <Pause className="h-3.5 w-3.5" />
                            <span>{isTe ? 'ఆపండి' : 'Stop'}</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            <span>{isTe ? 'వినండి / మళ్ళీ వినండి' : 'Play / Replay'}</span>
                          </>
                        )}
                      </button>
                      {turn.language && (
                        <span className="text-[11px] text-slate-500">{turn.language}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}

          {processing && (
            <div className="flex items-center gap-2 text-xs font-semibold text-teal-700">
              <LoadingSpinner size="sm" />
              <span>{isTe ? 'ఆసరా AI ఆలోచిస్తోంది...' : 'Aasara AI is preparing guidance...'}</span>
            </div>
          )}
          <div ref={historyEndRef} />
        </div>

        {/* Suggested Follow-up Chips */}
        {suggestedFollowups.length > 0 && !processing && (
          <div className="flex flex-wrap gap-2 border-t border-sand-100 bg-sand-50/50 px-5 py-2.5">
            {suggestedFollowups.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void handleSendText(q)}
                className="rounded-full border border-teal-200 bg-white px-3 py-1 text-xs font-medium text-teal-800 transition hover:bg-teal-50"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Voice + Text Input Bar */}
        <div className="border-t border-sand-200 p-4">
          {recording && (
            <div className="mb-3 flex items-center justify-between rounded-2xl border border-teal-300 bg-teal-50 px-4 py-2.5">
              <div className="flex items-center gap-3">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
                <span className="text-xs font-bold text-teal-900">
                  {isTe ? 'వింటున్నాము...' : 'Listening...'} ({recordSeconds}s)
                </span>
                <WaveformVisualizer active={recording} analyser={analyser} />
              </div>
              <button
                type="button"
                onClick={() => void stopRecordingAndSubmit()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
              >
                <Square className="h-3.5 w-3.5" />
                <span>{isTe ? 'పంపండి' : 'Stop & Send'}</span>
              </button>
            </div>
          )}

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void handleSendText();
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={() => (recording ? void stopRecordingAndSubmit() : void startRecording())}
              disabled={processing}
              title={recording ? 'Stop recording' : 'Speak (Barge-in enabled)'}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs transition ${
                recording
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-teal-600 hover:bg-teal-700 disabled:opacity-50'
              }`}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
            </button>

            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              disabled={processing}
              placeholder={
                isTe
                  ? 'తెలుగు, Tenglish లేదా English లో టైప్ చేయండి...'
                  : 'Type in Telugu, Tenglish, or English...'
              }
              className="flex-1 rounded-2xl border border-sand-200 bg-sand-50 px-4 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
            />

            <button
              type="submit"
              disabled={processing || !textInput.trim()}
              className="inline-flex h-11 items-center gap-1.5 rounded-2xl bg-forest-800 px-4 text-sm font-bold text-white transition hover:bg-forest-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{isTe ? 'పంపండి' : 'Send'}</span>
            </button>
          </form>

          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={handsFreeVad}
                onChange={(e) => setHandsFreeVad(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              <span>
                {isTe
                  ? 'ఆటో-స్టాప్ వాయిస్ డిటెక్షన్ (మాట్లాడటం ఆగిన తర్వాత పంపబడుతుంది)'
                  : 'Auto-stop on natural pause (VAD)'}
              </span>
            </label>
            <span>{isTe ? 'మైక్ నొక్కితే AI మాట ఆగుతుంది (Barge-in)' : 'Mic click interrupts playback (Barge-in)'}</span>
          </div>
        </div>
      </div>

      {/* Right Context Panel: Action Plan, Schemes & Case Save */}
      <aside className="space-y-4 lg:col-span-4">
        {/* Save as Case */}
        <div className="rounded-3xl border border-sand-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-forest-950">
              {isTe ? 'కేసు & తదుపరి చర్యలు' : 'Case & Follow-Up'}
            </h2>
            {savedCaseRef && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                {savedCaseRef}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {isTe
              ? 'ఈ సంభాషణను, సిఫార్సు చేసిన పథకాలను మరియు కార్యాచరణ ప్రణాళికను సేవ్ చేయండి.'
              : 'Save this guidance, recommended schemes, and action plan into My Cases.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {!savedCaseRef ? (
              <button
                type="button"
                disabled={!conversationId || turns.length === 0}
                onClick={() => void handleSaveAsCase()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-forest-700 disabled:opacity-50"
              >
                <BookmarkPlus className="h-4 w-4" />
                <span>{isTe ? 'కేసుగా సేవ్ చేయండి' : 'Save as Case'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/cases')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isTe ? 'నా కేసుల్లో చూడండి' : 'View in My Cases'}</span>
              </button>
            )}
            <NavLink
              to="/documents"
              className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2 text-xs font-semibold text-forest-900 hover:border-teal-500"
            >
              {isTe ? 'పత్రాలు అప్‌లోడ్' : 'Upload Docs'}
            </NavLink>
            <NavLink
              to="/offices"
              className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2 text-xs font-semibold text-forest-900 hover:border-teal-500"
            >
              {isTe ? 'కార్యాలయాలు' : 'Offices'}
            </NavLink>
          </div>
        </div>

        {/* Action Plan */}
        {actionPlan.length > 0 && (
          <div className="rounded-3xl border border-sand-200 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-forest-950">
              <ListChecks className="h-4 w-4 text-teal-600" />
              <span>{isTe ? 'కార్యాచరణ ప్రణాళిక (Action Plan)' : 'Action Plan'}</span>
            </h2>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
              {actionPlan.map((step, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-50 text-[11px] font-bold text-teal-800">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Recommended Schemes */}
        {recommendedSchemes.length > 0 && (
          <div className="rounded-3xl border border-sand-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-extrabold text-forest-950">
              {isTe ? 'సంబంధిత పథకాలు' : 'Relevant Schemes & Services'}
            </h2>
            <div className="mt-3 space-y-2.5">
              {recommendedSchemes.map((s) => (
                <div key={s.id} className="rounded-xl border border-sand-200 bg-sand-50 p-3">
                  <p className="text-xs font-bold text-forest-950">
                    {isTe && s.name_te ? s.name_te : s.name}
                  </p>
                  {s.official_website && (
                    <a
                      href={s.official_website}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline"
                    >
                      <span>{s.official_website}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
