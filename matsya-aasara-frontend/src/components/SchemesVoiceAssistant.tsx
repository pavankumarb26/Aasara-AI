import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  Languages,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../services/api';
import type {
  AssistantTurnResponse,
  ConversationSummary,
  SchemeMatchEntry,
  SchemeMatchResponse,
  SchemeRecord,
} from '../types/api';
import {
  base64AudioToUrl,
  startWavRecording,
  type WavRecorderHandle,
} from '../utils/audioRecorder';

type VoiceState = 'idle' | 'listening' | 'processing' | 'speaking' | 'error';

interface TranscriptTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  audioUrl?: string;
}

export function SchemesVoiceAssistant({
  initialLanguage,
  onSelectScheme,
  onFactsChange,
}: {
  initialLanguage: 'English' | 'Telugu';
  onSelectScheme?: (scheme: SchemeRecord) => void;
  onFactsChange?: (facts: Record<string, unknown>) => void;
}) {
  const [language, setLanguage] = useState<'English' | 'Telugu'>(initialLanguage);
  const isTe = language === 'Telugu';

  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [messages, setMessages] = useState<TranscriptTurn[]>([]);
  const [facts, setFacts] = useState<Record<string, unknown>>({});
  const [nextQuestion, setNextQuestion] = useState<string | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchResult, setMatchResult] = useState<SchemeMatchResponse | null>(null);
  const [activeResultTab, setActiveResultTab] = useState<'likely' | 'potential'>('likely');
  const [showExcluded, setShowExcluded] = useState(false);
  const [handsFreeVad, setHandsFreeVad] = useState(true);

  const recorderRef = useRef<WavRecorderHandle | null>(null);
  const timerRef = useRef<number | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const submittingVoiceRef = useRef(false);
  const sendingTextRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlsRef = useRef<string[]>([]);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const playbackSessionRef = useRef(0);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLanguage(initialLanguage);
  }, [initialLanguage]);

  const loadConversations = async () => {
    try {
      const res = await api.getConversations();
      setConversations(res.conversations || []);
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    void loadConversations();
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (vadRafRef.current) window.cancelAnimationFrame(vadRafRef.current);
      ttsAbortRef.current?.abort();
      recorderRef.current?.cancel();
      audioRef.current?.pause();
      audioUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, voiceState]);

  const stopAllAudio = () => {
    playbackSessionRef.current += 1;
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev));
  };

  const playAudioUrl = (url: string) => {
    stopAllAudio();
    const session = playbackSessionRef.current;
    const audio = new Audio(url);
    audioRef.current = audio;
    setVoiceState('speaking');
    audio.onended = () => {
      if (playbackSessionRef.current === session) {
        audioRef.current = null;
        setVoiceState('idle');
      }
    };
    audio.onerror = () => {
      if (playbackSessionRef.current === session) {
        audioRef.current = null;
        setVoiceState('idle');
        setErrorMsg(isTe ? 'ఆడియో ప్లేబ్యాక్ విఫలమైంది.' : 'Audio playback failed.');
      }
    };
    void audio.play().catch(() => {
      if (playbackSessionRef.current === session) {
        audioRef.current = null;
        setVoiceState('idle');
      }
    });
  };

  const fetchAndPlayTts = async (msgId: string, text: string) => {
    stopAllAudio();
    const session = playbackSessionRef.current;
    const controller = new AbortController();
    ttsAbortRef.current = controller;
    try {
      const res = await api.synthesizeTts(text, controller.signal, language);
      if (playbackSessionRef.current !== session || !res.audio) return;
      const url = base64AudioToUrl(res.audio, res.audio_format || 'wav');
      audioUrlsRef.current.push(url);
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, audioUrl: url } : m)));
      if (playbackSessionRef.current === session) {
        playAudioUrl(url);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) return;
      // Leave transcript visible even if TTS fails
      if (playbackSessionRef.current === session) {
        setVoiceState('idle');
      }
    } finally {
      if (playbackSessionRef.current === session) {
        ttsAbortRef.current = null;
      }
    }
  };

  const ensureConversation = async (): Promise<number> => {
    if (conversationId !== null) return conversationId;
    const res = await api.createAasaraConversation('schemes', language);
    setConversationId(res.conversation_id);
    void loadConversations();
    return res.conversation_id;
  };

  const applyTurnResponse = (res: AssistantTurnResponse) => {
    setConversationId(res.conversation_id);
    if (res.facts) {
      setFacts(res.facts);
      onFactsChange?.(res.facts);
    }
    setNextQuestion(res.next_question ?? null);
    if (res.scheme_match) {
      setMatchResult(res.scheme_match);
      setActiveResultTab(
        res.scheme_match.likely_eligible.length > 0 ? 'likely' : 'potential'
      );
    }

    let audioUrl: string | undefined;
    if (res.audio) {
      audioUrl = base64AudioToUrl(res.audio, res.audio_format || 'wav');
      audioUrlsRef.current.push(audioUrl);
    }

    const userId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const asstId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    setMessages((prev) => [
      ...prev,
      { id: userId, role: 'user', content: res.transcript },
      { id: asstId, role: 'assistant', content: res.response, audioUrl },
    ]);
    void loadConversations();

    if (audioUrl) {
      playAudioUrl(audioUrl);
    } else if (res.response) {
      // Reuse exact same background TTS flow as AssistantPage
      void fetchAndPlayTts(asstId, res.response);
    } else {
      setVoiceState('idle');
    }
  };

  const handleSendText = async (rawText: string) => {
    const msg = rawText.trim();
    if (!msg || voiceState === 'processing' || sendingTextRef.current) return;
    sendingTextRef.current = true;
    stopAllAudio();
    setErrorMsg(null);
    setVoiceState('processing');

    try {
      const convId = await ensureConversation();
      const res = await api.sendTextChat({
        message: msg,
        conversation_id: convId,
        category: 'schemes',
        language,
        include_audio: false,
      });
      setTextInput('');
      applyTurnResponse(res);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not reach Aasara AI backend.');
      setVoiceState('error');
    } finally {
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

    try {
      const wavBlob = await recorderRef.current.stop();
      recorderRef.current = null;
      // Same ultra-short click guard as AssistantPage
      if (wavBlob.size < 8000) {
        setVoiceState('idle');
        submittingVoiceRef.current = false;
        return;
      }
      setVoiceState('processing');
      const convId = await ensureConversation();
      // Exact same /api/voice/chat pipeline as AssistantPage
      const res = await api.sendVoiceTurn(wavBlob, convId, 'schemes', language);
      applyTurnResponse(res);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : isTe
          ? 'మాటను గుర్తించలేకపోయాము. దయచేసి మళ్ళీ ప్రయత్నించండి.'
          : 'Could not process voice input. Please try again.'
      );
      setVoiceState('error');
    } finally {
      submittingVoiceRef.current = false;
    }
  };

  const startRecording = async () => {
    if (voiceState === 'listening' || voiceState === 'processing') return;
    // Barge-in: stop TTS immediately so assistant audio never feeds into mic
    stopAllAudio();
    setErrorMsg(null);
    submittingVoiceRef.current = false;

    try {
      const handle = await startWavRecording();
      recorderRef.current = handle;
      const node = handle.getAnalyser();
      setVoiceState('listening');
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);

      // Exact same Hands-Free VAD loop as AssistantPage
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
            recorderRef.current?.cancel();
            recorderRef.current = null;
            if (timerRef.current) window.clearInterval(timerRef.current);
            timerRef.current = null;
            setRecordSeconds(0);
            setVoiceState('idle');
            return;
          }
          vadRafRef.current = window.requestAnimationFrame(tick);
        };
        vadRafRef.current = window.requestAnimationFrame(tick);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isTe
          ? 'మైక్రోఫోన్ అనుమతి తిరస్కరించబడింది.'
          : 'Microphone access denied.'
      );
      setVoiceState('error');
    }
  };

  const openConversation = async (id: number) => {
    if (voiceState === 'processing' || voiceState === 'listening') return;
    stopAllAudio();
    setErrorMsg(null);
    setVoiceState('processing');
    try {
      const res = await api.getConversationMessages(id);
      const msgs = (res.messages || []).map((m) => ({
        id: String(m.id),
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));
      setConversationId(id);
      setMessages(msgs);
      const savedFacts = (res.meta?.facts as Record<string, unknown>) || {};
      setFacts(savedFacts);
      setShowHistory(false);
      if (Object.keys(savedFacts).length > 0) {
        const matched = await api.matchSchemes(savedFacts, language);
        setMatchResult(matched);
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not load conversation.');
    } finally {
      setVoiceState('idle');
    }
  };

  const handleFindSchemes = async () => {
    setMatchLoading(true);
    setErrorMsg(null);
    try {
      const data = await api.matchSchemes(facts, language);
      setMatchResult(data);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to match schemes.');
    } finally {
      setMatchLoading(false);
    }
  };

  const handleNewConversation = async () => {
    stopAllAudio();
    if (vadRafRef.current) window.cancelAnimationFrame(vadRafRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    vadRafRef.current = null;
    timerRef.current = null;
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setMessages([]);
    setFacts({});
    setNextQuestion(null);
    setMatchResult(null);
    setShowExcluded(false);
    setErrorMsg(null);
    setRecordSeconds(0);
    setVoiceState('idle');
    try {
      const res = await api.createAasaraConversation('schemes', language);
      setConversationId(res.conversation_id);
      void loadConversations();
    } catch {
      setConversationId(null);
    }
  };

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSendText(textInput);
  };

  const age = facts.age as number | undefined;
  const occ = facts.occupation as string | undefined;
  const income = facts.annual_income as number | undefined;
  const stateVal = facts.state as string | undefined;
  const district = (facts.district || facts.location_mentioned) as string | undefined;
  const fisherReg = facts.fisherman_registered as boolean | undefined;
  const docs = (facts.available_documents as string[] | undefined) || [];
  const hasFacts = Boolean(age !== undefined || occ || income !== undefined || stateVal || district || fisherReg !== undefined || docs.length > 0);

  const recommendedEntries: SchemeMatchEntry[] = matchResult
    ? activeResultTab === 'likely'
      ? matchResult.likely_eligible
      : matchResult.potentially_eligible
    : [];

  const statusText =
    voiceState === 'listening'
      ? isTe
        ? `వింటోంది... ${recordSeconds}సె`
        : `Listening... ${recordSeconds}s`
      : voiceState === 'processing'
      ? isTe
        ? 'సమాధానం సిద్ధం అవుతోంది...'
        : 'Processing...'
      : voiceState === 'speaking'
      ? isTe
        ? 'మాట్లాడుతోంది...'
        : 'Speaking...'
      : voiceState === 'error'
      ? isTe
        ? 'లోపం జరిగింది — మళ్ళీ ప్రయత్నించండి'
        : 'Error — tap mic to retry'
      : isTe
      ? 'మాట్లాడటానికి మైక్ నొక్కండి'
      : 'Tap microphone to speak';

  return (
    <section className="rounded-3xl border border-sand-200 bg-white p-5 shadow-xs sm:p-6">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-sand-200 pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isTe ? 'వాయిస్ పథకాల అన్వేషణ (అదే వాయిస్ సిస్టమ్)' : 'Voice Scheme Discovery (Unified Voice Engine)'}</span>
          </div>
          <h2 className="mt-1.5 text-lg font-extrabold text-forest-950">
            {isTe ? 'మీ వివరాలను చెప్పి అర్హమైన పథకాలను తెలుసుకోండి' : 'Government Schemes Voice Assistant'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-sand-200 bg-sand-50 p-0.5">
            <Languages className="ml-1.5 mr-1 h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setLanguage('Telugu')}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                language === 'Telugu' ? 'bg-forest-900 text-white' : 'text-slate-600'
              }`}
            >
              తెలుగు
            </button>
            <button
              type="button"
              onClick={() => setLanguage('English')}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                language === 'English' ? 'bg-forest-900 text-white' : 'text-slate-600'
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sand-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-sand-50"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isTe ? 'చరిత్ర' : 'History'}</span>
          </button>

          {voiceState === 'speaking' && (
            <button
              type="button"
              onClick={stopAllAudio}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
            >
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isTe ? 'ఆపండి' : 'Stop Speaking'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleNewConversation()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-forest-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isTe ? 'కొత్త సంభాషణ' : 'New'}</span>
          </button>
        </div>
      </div>

      {/* Saved History Drawer */}
      {showHistory && (
        <div className="mb-4 max-h-48 overflow-y-auto rounded-2xl border border-sand-200 bg-sand-50 p-3">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            {isTe ? 'గత సంభాషణలు' : 'Previous Conversations'}
          </p>
          <div className="space-y-1">
            {conversations.slice(0, 10).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void openConversation(c.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${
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

      {/* Split Layout: Voice Orb + Transcript */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col items-center justify-center rounded-2xl bg-sand-50/70 p-6 lg:col-span-5">
          <div className="relative flex h-44 w-44 items-center justify-center sm:h-48 sm:w-48">
            {(voiceState === 'listening' || voiceState === 'speaking') && (
              <span
                className={`animate-pulse-ring absolute inset-0 rounded-full ${
                  voiceState === 'listening' ? 'bg-emerald-400/35' : 'bg-teal-400/40'
                }`}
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
              className={`flex h-36 w-36 items-center justify-center rounded-full shadow-md transition-transform duration-300 sm:h-40 sm:w-40 ${
                voiceState === 'listening'
                  ? 'scale-105 bg-gradient-to-br from-emerald-500 via-teal-600 to-forest-900'
                  : voiceState === 'speaking'
                  ? 'scale-105 bg-gradient-to-br from-teal-400 via-teal-600 to-forest-900'
                  : voiceState === 'error'
                  ? 'bg-gradient-to-br from-red-500 to-red-800'
                  : 'bg-gradient-to-br from-forest-800 via-teal-700 to-forest-950'
              }`}
            >
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((bar) => (
                  <span
                    key={bar}
                    className={`w-1.5 rounded-full bg-white/90 ${
                      voiceState === 'listening' || voiceState === 'speaking'
                        ? 'animate-wave-bar h-10'
                        : voiceState === 'processing'
                        ? 'h-4 animate-pulse opacity-70'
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

          <p className="mt-4 text-sm font-bold text-forest-950">{statusText}</p>

          <button
            type="button"
            onClick={() =>
              voiceState === 'listening' ? void stopRecordingAndSubmit() : void startRecording()
            }
            disabled={voiceState === 'processing'}
            aria-label={voiceState === 'listening' ? 'Stop recording' : 'Start recording'}
            className={`mt-5 flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition focus:outline-none focus:ring-4 ${
              voiceState === 'listening'
                ? 'bg-red-600 hover:bg-red-700 focus:ring-red-200'
                : 'bg-teal-600 hover:scale-105 hover:bg-teal-700 focus:ring-teal-200 disabled:opacity-50'
            }`}
          >
            {voiceState === 'listening' ? (
              <Square className="h-8 w-8" aria-hidden="true" />
            ) : voiceState === 'processing' ? (
              <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
            ) : (
              <Mic className="h-9 w-9" aria-hidden="true" />
            )}
          </button>

          <label className="mt-4 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
            <input
              type="checkbox"
              checked={handsFreeVad}
              onChange={(e) => setHandsFreeVad(e.target.checked)}
              className="rounded border-slate-300 text-teal-600"
            />
            <span>{isTe ? 'ఆటో-స్టాప్ వాయిస్ డిటెక్షన్' : 'Auto-stop on silence (VAD)'}</span>
          </label>

          {errorMsg && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-1.5 text-center text-xs font-medium text-red-700">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Transcript & Text Input */}
        <div className="flex flex-col justify-between lg:col-span-7">
          <div className="max-h-72 min-h-[220px] space-y-3 overflow-y-auto rounded-2xl border border-sand-200 bg-sand-50/40 p-4">
            {messages.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <p className="font-semibold text-slate-700">
                  {isTe
                    ? 'ఉదా: "నా వయస్సు 45 సంవత్సరాలు. నేను ఆంధ్రప్రదేశ్‌లో మత్స్యకారుడిని. నా వార్షిక ఆదాయం రెండు లక్షలు."'
                    : 'Example: "I am 45 years old. I am a fisherman from Andhra Pradesh. My annual income is 2 lakhs."'}
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'rounded-tr-xs bg-forest-800 text-white'
                        : 'rounded-tl-xs border border-sand-200 bg-white text-slate-800'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    {m.role === 'assistant' && m.content && (
                      <button
                        type="button"
                        onClick={() =>
                          m.audioUrl ? playAudioUrl(m.audioUrl) : void fetchAndPlayTts(m.id, m.content)
                        }
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>{isTe ? 'వినండి' : 'Replay'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={handleTextSubmit} className="mt-3 flex items-center gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              disabled={voiceState === 'processing'}
              placeholder={isTe ? 'లేదా ఇక్కడ తెలుగులో టైప్ చేయండి...' : 'Or type in Telugu / English...'}
              className="flex-1 rounded-xl border border-sand-200 bg-sand-50 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={voiceState === 'processing' || !textInput.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-forest-800 px-4 text-xs font-bold text-white transition hover:bg-forest-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isTe ? 'పంపండి' : 'Send'}</span>
            </button>
          </form>

          {hasFacts && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-3">
              <div className="flex flex-wrap gap-1.5 text-xs">
                {age !== undefined && (
                  <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-forest-900">
                    {isTe ? `వయస్సు: ${age}` : `Age: ${age}`}
                  </span>
                )}
                {occ && (
                  <span className="rounded-full bg-white px-2.5 py-1 font-semibold capitalize text-forest-900">
                    {occ.replace('_', ' ')}
                  </span>
                )}
                {income !== undefined && (
                  <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-forest-900">
                    ₹{income.toLocaleString('en-IN')}/yr
                  </span>
                )}
                {stateVal && (
                  <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-forest-900">
                    {stateVal}
                  </span>
                )}
                {district && (
                  <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-forest-900">
                    {district}
                  </span>
                )}
                {fisherReg !== undefined && (
                  <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-forest-900">
                    {fisherReg
                      ? isTe
                        ? 'NFDP రిజిస్ట్రేషన్: అవును'
                        : 'Registered: Yes'
                      : isTe
                      ? 'NFDP రిజిస్ట్రేషన్: లేదు'
                      : 'Registered: No'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleFindSchemes()}
                disabled={matchLoading}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white transition ${
                  nextQuestion === null ? 'bg-teal-600 hover:bg-teal-700' : 'bg-forest-800 hover:bg-forest-700'
                }`}
              >
                {matchLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isTe ? 'అర్హమైన పథకాలు చూపించు' : 'Filter Matching Schemes'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filtered Eligibility Results */}
      {matchResult && (
        <div className="mt-6 space-y-4 border-t border-sand-200 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-extrabold text-forest-950">
              {isTe ? 'మీ వివరాలకు సరిపోయే పథకాలు' : 'Filtered Scheme Results'}
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              {matchResult.counts.not_eligible}{' '}
              {isTe ? 'అర్హత లేదు (మినహాయించబడినవి)' : 'Excluded (Not Eligible)'}
            </span>
          </div>

          {/* Two Working Result Filter Tabs */}
          <div
            className="flex flex-wrap gap-2"
            role="tablist"
            aria-label={isTe ? 'పథకాల అర్హత వర్గాలు' : 'Scheme eligibility filter tabs'}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeResultTab === 'likely'}
              onClick={() => setActiveResultTab('likely')}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                activeResultTab === 'likely'
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isTe ? 'అర్హులు కావచ్చు' : 'Likely Eligible'}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  activeResultTab === 'likely'
                    ? 'bg-white/25 text-white'
                    : 'bg-emerald-200/70 text-emerald-900'
                }`}
              >
                {matchResult.counts.likely_eligible}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeResultTab === 'potential'}
              onClick={() => setActiveResultTab('potential')}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                activeResultTab === 'potential'
                  ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                  : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isTe ? 'మరిన్ని వివరాలు అవసరం' : 'Potentially Eligible'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  activeResultTab === 'potential'
                    ? 'bg-white/25 text-white'
                    : 'bg-amber-200/70 text-amber-900'
                }`}
              >
                {matchResult.counts.potentially_eligible}
              </span>
            </button>
          </div>

          <p className="text-xs text-slate-500">{matchResult.disclaimer}</p>

          {recommendedEntries.length === 0 ? (
            <div className="rounded-2xl border border-sand-200 bg-sand-50 p-6 text-center text-sm text-slate-600">
              {isTe
                ? 'మీ ప్రస్తుత వివరాలకు సరిపోయే పథకాలు ఏవీ కనుగొనబడలేదు. దయచేసి మరిన్ని వివరాలు అందించండి.'
                : 'No matching schemes were found for the provided profile. Please share additional details.'}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {recommendedEntries.map(({ scheme, assessment }) => {
                const isLikely = assessment.status === 'likely_eligible';
                const missingList = isTe && assessment.missing_information_te?.length
                  ? assessment.missing_information_te
                  : assessment.missing_information;
                return (
                  <div
                    key={scheme.id}
                    className="flex flex-col justify-between rounded-2xl border border-sand-200 bg-sand-50/40 p-4"
                  >
                    <div>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          isLikely ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isLikely
                          ? isTe
                            ? 'అర్హులు కావచ్చు (Likely Eligible)'
                            : 'Likely Eligible'
                          : isTe
                          ? 'మరిన్ని వివరాలు అవసరం (Potentially Eligible)'
                          : 'Potentially Eligible'}
                      </span>
                      <h4 className="mt-2 text-sm font-bold text-forest-950">
                        {isTe && scheme.name_te ? scheme.name_te : scheme.name}
                      </h4>
                      <p className="mt-0.5 text-xs text-teal-700">
                        {isTe && scheme.department_te ? scheme.department_te : scheme.department}
                      </p>

                      {assessment.checks.length > 0 && (
                        <ul className="mt-2 space-y-1 text-xs text-emerald-800">
                          {assessment.checks.filter((c) => c.met).map((c, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{isTe && c.criterion_te ? c.criterion_te : c.criterion}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {missingList.length > 0 && (
                        <div className="mt-2 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-900">
                          <span className="font-bold">
                            {isTe ? 'ఇంకా అవసరమైన వివరాలు: ' : 'Needs confirmation: '}
                          </span>
                          {missingList.join('; ')}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      {onSelectScheme && (
                        <button
                          type="button"
                          onClick={() => onSelectScheme(scheme)}
                          className="rounded-lg bg-forest-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-forest-700"
                        >
                          {isTe ? 'వివరాలు & పత్రాలు' : 'Details & Documents'}
                        </button>
                      )}
                      {scheme.official_website && (
                        <a
                          href={scheme.official_website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-sand-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          <span>{isTe ? 'అధికారిక పోర్టల్' : 'Portal'}</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Optional Collapsed Excluded Schemes Explanation */}
          {matchResult.not_eligible.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowExcluded((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                {showExcluded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                <span>
                  {isTe
                    ? `మినహాయించిన పథకాలు (${matchResult.not_eligible.length})`
                    : `Show excluded / not-eligible schemes (${matchResult.not_eligible.length})`}
                </span>
              </button>
              {showExcluded && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {matchResult.not_eligible.map(({ scheme, assessment }) => {
                    const failed = assessment.checks.filter((c) => !c.met);
                    return (
                      <div
                        key={scheme.id}
                        className="rounded-xl border border-sand-200 bg-white p-3 text-xs text-slate-600"
                      >
                        <p className="font-bold text-slate-800">
                          {isTe && scheme.name_te ? scheme.name_te : scheme.name}
                        </p>
                        {failed.map((c, i) => (
                          <p key={i} className="mt-1 flex items-start gap-1 text-red-700">
                            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{isTe && c.note_te ? c.note_te : c.note}</span>
                          </p>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
