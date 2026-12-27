import {
  AudioLines,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { WaveformVisualizer } from '../components/WaveformVisualizer';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import {
  base64AudioToUrl,
  startWavRecording,
  type WavRecorderHandle,
} from '../utils/audioRecorder';

type VoiceMode = 'chat' | 'transcribe';

interface VoiceTurn {
  id: string;
  mode: VoiceMode;
  transcript: string;
  response?: string;
  audioUrl?: string;
  timestamp: string;
}

export function VoiceAssistantPage() {
  const { t } = useApp();

  const [mode, setMode] = useState<VoiceMode>('chat');
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState(true);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);

  const recorderRef = useRef<WavRecorderHandle | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlsRef = useRef<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const historyEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recorderRef.current?.cancel();
      audioRef.current?.pause();
      audioUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, processing]);

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecordSeconds(0);
  };

  const ensureConversation = async (): Promise<number> => {
    if (conversationId !== null) return conversationId;
    const res = await api.createConversation();
    setConversationId(res.conversation_id);
    return res.conversation_id;
  };

  const handleNewConversation = async () => {
    setError(null);
    audioRef.current?.pause();
    setPlayingTurnId(null);
    setProcessing(true);
    try {
      const res = await api.createConversation();
      setConversationId(res.conversation_id);
      setTurns([]);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not start a new conversation. Please check the backend.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const playTurnAudio = (turnId: string, url: string) => {
    if (audioRef.current && playingTurnId === turnId) {
      audioRef.current.pause();
      setPlayingTurnId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingTurnId(turnId);

    audio.onended = () => {
      setPlayingTurnId(null);
    };
    audio.onerror = () => {
      setPlayingTurnId(null);
      setError(t.voice.noAudioSupport);
    };

    void audio.play().catch(() => {
      setPlayingTurnId(null);
    });
  };

  const processAudioBlob = async (blob: Blob, filename = 'recording.wav') => {
    setError(null);
    setProcessing(true);

    try {
      if (mode === 'transcribe') {
        const res = await api.transcribeAudio(blob, filename);
        setTurns((prev) => [
          ...prev,
          {
            id: `${Date.now()}`,
            mode: 'transcribe',
            transcript: res.transcript,
            timestamp: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        ]);
      } else {
        const activeConvId = await ensureConversation();
        const res = await api.voiceChat(blob, activeConvId, filename);
        const url = res.audio
          ? base64AudioToUrl(res.audio, res.audio_format || 'wav')
          : undefined;
        if (url) audioUrlsRef.current.push(url);

        const newTurnId = `${Date.now()}`;
        setTurns((prev) => [
          ...prev,
          {
            id: newTurnId,
            mode: 'chat',
            transcript: res.transcript,
            response: res.response,
            audioUrl: url,
            timestamp: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        ]);

        if (url && autoPlay) {
          playTurnAudio(newTurnId, url);
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to process audio with the backend.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleMicToggle = async () => {
    if (processing) return;
    setError(null);

    if (recording && recorderRef.current) {
      const activeRecorder = recorderRef.current;
      recorderRef.current = null;
      setRecording(false);
      setAnalyser(null);
      stopTimer();

      try {
        const wavBlob = await activeRecorder.stop();
        await processAudioBlob(wavBlob, 'recording.wav');
      } catch {
        setError('Could not finalize the recording. Please try again.');
      }
      return;
    }

    audioRef.current?.pause();
    setPlayingTurnId(null);

    try {
      const handle = await startWavRecording();
      recorderRef.current = handle;
      setAnalyser(handle.getAnalyser());
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError(t.voice.micPermissionError);
    }
  };

  const handleCancelRecording = () => {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
    setAnalyser(null);
    stopTimer();
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processAudioBlob(file, file.name);
  };

  const formatDuration = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ocean-900 sm:text-3xl">
            {t.voice.title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            {t.voice.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleNewConversation()}
          disabled={processing || recording}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-sand-200 bg-white px-4 py-2.5 text-sm font-semibold text-ocean-900 shadow-xs transition hover:border-teal-500 hover:text-teal-700 disabled:opacity-50"
        >
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          {t.voice.newConversation}
        </button>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sand-200 bg-white p-3.5 shadow-xs">
        <div className="inline-flex rounded-xl bg-sand-50 p-1 border border-sand-100">
          <button
            type="button"
            onClick={() => setMode('chat')}
            disabled={recording || processing}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
              mode === 'chat'
                ? 'bg-ocean-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-ocean-900'
            }`}
          >
            <AudioLines className="h-4 w-4" aria-hidden="true" />
            {t.voice.modeChat}
          </button>
          <button
            type="button"
            onClick={() => setMode('transcribe')}
            disabled={recording || processing}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
              mode === 'transcribe'
                ? 'bg-ocean-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-ocean-900'
            }`}
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            {t.voice.modeTranscribe}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="rounded-lg bg-sand-50 px-3 py-1.5 font-medium border border-sand-100">
            {t.voice.conversationLabel}:{' '}
            <strong className="text-ocean-900">
              {conversationId !== null ? `#${conversationId}` : t.voice.noConversation}
            </strong>
          </span>

          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition ${
              autoPlay
                ? 'border-teal-200 bg-teal-50 text-teal-800'
                : 'border-sand-200 bg-white text-slate-600'
            }`}
          >
            {autoPlay ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {t.voice.autoPlayLabel}
          </button>
        </div>
      </div>

      {error && (
        <AlertBanner variant="error">{error}</AlertBanner>
      )}

      {/* Main Split Studio */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Mic Control Panel */}
        <section className="flex flex-col items-center justify-center rounded-2xl border border-sand-200 bg-white p-6 text-center shadow-xs lg:col-span-5 lg:p-8">
          <p className="mb-5 text-xs font-semibold uppercase tracking-wider text-teal-700">
            {t.voice.tipLanguage}
          </p>

          {/* Mic Button with Pulse Ring */}
          <div className="relative flex h-36 w-36 items-center justify-center">
            {recording && (
              <span className="absolute inset-0 rounded-full bg-rose-400/35 animate-pulse-ring" />
            )}
            <button
              type="button"
              onClick={() => void handleMicToggle()}
              disabled={processing}
              aria-label={recording ? t.voice.stopAndSend : t.voice.tapToSpeak}
              className={`relative z-10 flex h-28 w-28 items-center justify-center rounded-full text-white shadow-xl transition focus:outline-none focus:ring-4 disabled:opacity-60 ${
                recording
                  ? 'bg-rose-600 hover:bg-rose-700 focus:ring-rose-200'
                  : 'bg-teal-600 hover:bg-teal-500 focus:ring-teal-200'
              }`}
            >
              {processing ? (
                <LoadingSpinner size="lg" className="[&_svg]:text-white" />
              ) : recording ? (
                <Square className="h-9 w-9 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="h-11 w-11" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="mt-5 w-full">
            <WaveformVisualizer analyser={analyser} active={recording} />
          </div>

          <p className="mt-3 text-base font-bold text-ocean-900">
            {processing
              ? t.voice.processing
              : recording
              ? `${t.voice.listening} (${formatDuration(recordSeconds)})`
              : t.voice.tapToSpeak}
          </p>

          {recording && (
            <button
              type="button"
              onClick={handleCancelRecording}
              className="mt-3 text-xs font-semibold text-slate-500 underline hover:text-rose-600"
            >
              {t.common.cancel}
            </button>
          )}

          {/* Upload Audio File fallback */}
          <div className="mt-6 w-full border-t border-sand-100 pt-5">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={recording || processing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-sand-200 bg-sand-50 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-teal-500 hover:bg-teal-50/40 hover:text-teal-800 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t.voice.uploadAudio}
            </button>
          </div>

          {/* Sample Prompts */}
          <div className="mt-6 w-full text-left">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t.voice.samplePromptsTitle}
            </p>
            <ul className="mt-2.5 space-y-2">
              {t.voice.samplePrompts.map((prompt, idx) => (
                <li
                  key={idx}
                  className="rounded-lg bg-sand-50 px-3 py-2 text-xs leading-relaxed text-slate-700 border border-sand-100"
                >
                  “{prompt}”
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Conversation History */}
        <section className="flex min-h-[420px] flex-col rounded-2xl border border-sand-200 bg-white shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between border-b border-sand-100 px-5 py-3.5">
            <h2 className="text-sm font-bold text-ocean-900">
              {t.voice.assistantReply} · {turns.length}
            </h2>
            {conversationId !== null && (
              <span className="font-mono text-xs text-slate-500">ID #{conversationId}</span>
            )}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5 max-h-[560px]">
            {turns.length === 0 && !processing ? (
              <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center px-6">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 border border-teal-100">
                  <AudioLines className="h-7 w-7" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-bold text-ocean-900">
                  {t.voice.emptyHistoryTitle}
                </h3>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
                  {t.voice.emptyHistoryDesc}
                </p>
              </div>
            ) : (
              turns.map((turn) => (
                <div key={turn.id} className="space-y-3">
                  {/* User Transcript Bubble */}
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-ocean-900 px-4 py-3 text-white shadow-xs">
                      <div className="mb-1 flex items-center justify-between gap-3 text-[11px] text-teal-200">
                        <span className="font-semibold">
                          {turn.mode === 'transcribe'
                            ? t.voice.transcribedOnlyLabel
                            : t.voice.youSaid}
                        </span>
                        <span>{turn.timestamp}</span>
                      </div>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        {turn.transcript}
                      </p>
                    </div>
                  </div>

                  {/* Assistant Response Bubble */}
                  {turn.response && (
                    <div className="flex justify-start">
                      <div className="max-w-[88%] rounded-2xl rounded-tl-sm border border-teal-200 bg-teal-50/60 px-4 py-3 text-ocean-900 shadow-xs">
                        <div className="mb-1 flex items-center justify-between gap-3 text-[11px] text-teal-800">
                          <span className="font-bold">{t.voice.assistantReply}</span>
                          <span>{turn.timestamp}</span>
                        </div>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">
                          {turn.response}
                        </p>

                        {turn.audioUrl && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-teal-200/70 pt-2.5">
                            <button
                              type="button"
                              onClick={() => playTurnAudio(turn.id, turn.audioUrl!)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-teal-600"
                            >
                              {playingTurnId === turn.id ? (
                                <>
                                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                                  {t.voice.pauseAudio}
                                </>
                              ) : (
                                <>
                                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                                  {t.voice.playAudio}
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (audioRef.current) {
                                  audioRef.current.pause();
                                }
                                setPlayingTurnId(null);
                                playTurnAudio(turn.id, turn.audioUrl!);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              {t.voice.replayAudio}
                            </button>

                            <audio controls src={turn.audioUrl} className="mt-1 h-8 w-full max-w-[260px]" />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}

            {processing && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-sand-200 bg-sand-50 px-5 py-3">
                  <LoadingSpinner size="sm" label={t.voice.processing} className="flex-row" />
                </div>
              </div>
            )}

            <div ref={historyEndRef} />
          </div>
        </section>
      </div>
    </div>
  );
}
