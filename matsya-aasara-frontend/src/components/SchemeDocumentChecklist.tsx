import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Loader2,
  Trash2,
  Upload,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../services/api';
import { base64AudioToUrl } from '../utils/audioRecorder';

interface ChecklistItem {
  id: string;
  name: string;
  mandatory: boolean;
  why_required: string;
  status: 'not_uploaded' | 'verified' | 'issue' | 'manual_review' | string;
  filename?: string | null;
  upload_id?: string | null;
  detected_document_type?: string | null;
  extracted_fields?: Record<string, unknown>;
  message?: string | null;
  message_en?: string | null;
  message_te?: string | null;
}

interface Summary {
  total: number;
  uploaded: number;
  verified: number;
  issues: number;
  manual_review: number;
  missing: number;
  completion_pct: number;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTS = ['pdf', 'jpg', 'jpeg', 'png'];

function getClientSessionId(): string {
  const key = 'aasara_scheme_doc_session';
  try {
    let val = window.localStorage.getItem(key);
    if (!val) {
      val = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(key, val);
    }
    return val;
  } catch {
    return 'default_session';
  }
}

export function SchemeDocumentChecklist({
  schemeId,
  language,
  profile,
}: {
  schemeId: string;
  language: 'English' | 'Telugu';
  profile?: Record<string, unknown>;
}) {
  const isTe = language === 'Telugu';
  const sessionId = useRef(getClientSessionId()).current;

  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [disclaimer, setDisclaimer] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [readingAloud, setReadingAloud] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadChecklist = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSchemeChecklist(schemeId, language, sessionId);
      setItems(res.checklist || []);
      setSummary(res.summary || null);
      setDisclaimer(res.disclaimer || '');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isTe
          ? 'పత్రాల జాబితాను లోడ్ చేయలేకపోయాము.'
          : 'Could not load document checklist.'
      );
    } finally {
      setLoading(false);
    }
  }, [schemeId, language, sessionId, isTe]);

  useEffect(() => {
    void loadChecklist();
    return () => {
      audioRef.current?.pause();
    };
  }, [loadChecklist]);

  const handleFileChange = async (item: ChecklistItem, file?: File) => {
    if (!file) return;
    setError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTS.includes(ext)) {
      setError(
        isTe
          ? 'సరైన ఫైల్ ఫార్మాట్ కాదు. PDF, JPG, JPEG లేదా PNG ఫైల్స్ మాత్రమే అనుమతించబడతాయి.'
          : 'Unsupported file format. Please upload PDF, JPG, JPEG, or PNG files only.'
      );
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(
        isTe
          ? 'ఫైల్ చాలా పెద్దదిగా ఉంది. గరిష్ట పరిమితి 10 MB.'
          : 'File is too large. Maximum allowed size is 10 MB.'
      );
      return;
    }

    setUploadingId(item.id);
    try {
      await api.uploadSchemeDocument(schemeId, {
        file,
        docId: item.id,
        docName: item.name,
        language,
        sessionId,
        profile,
      });
      await loadChecklist();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isTe
          ? 'పత్రం అప్‌లోడ్ విఫలమైంది. దయచేసి మళ్ళీ ప్రయత్నించండి.'
          : 'Document upload failed. Please try again.'
      );
    } finally {
      setUploadingId(null);
    }
  };

  const handleDelete = async (docId: string) => {
    setUploadingId(docId);
    setError(null);
    try {
      await api.deleteSchemeDocument(schemeId, docId, sessionId);
      await loadChecklist();
    } catch {
      setError(isTe ? 'పత్రాన్ని తొలగించలేకపోయాము.' : 'Could not remove document.');
    } finally {
      setUploadingId(null);
    }
  };

  const handleReadSummaryAloud = async () => {
    if (!summary || readingAloud) {
      audioRef.current?.pause();
      setReadingAloud(false);
      return;
    }
    const text = isTe
      ? `మొత్తం ${summary.total} పత్రాలలో ${summary.verified} పత్రాలు సరిగ్గా ఉన్నాయి, ${summary.issues} పత్రాలలో లోపాలు ఉన్నాయి, ${summary.manual_review} పత్రాలకు మాన్యువల్ తనిఖీ అవసరం, మరియు ${summary.missing} పత్రాలు ఇంకా అప్‌లోడ్ చేయలేదు.`
      : `Out of ${summary.total} required documents, ${summary.verified} appear correct, ${summary.issues} have issues, ${summary.manual_review} need manual review, and ${summary.missing} are still pending upload.`;

    setReadingAloud(true);
    try {
      const res = await api.synthesizeTts(text, undefined, language);
      if (res.audio) {
        const url = base64AudioToUrl(res.audio, res.audio_format || 'wav');
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setReadingAloud(false);
        };
        audio.onerror = () => setReadingAloud(false);
        await audio.play();
      } else {
        setReadingAloud(false);
      }
    } catch {
      setReadingAloud(false);
    }
  };

  const renderBadge = (status: string) => {
    if (status === 'verified') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isTe ? 'సరిగ్గా ఉంది' : 'Looks Correct'}</span>
        </span>
      );
    }
    if (status === 'issue') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isTe ? 'సవరణ అవసరం' : 'Issue Detected'}</span>
        </span>
      );
    }
    if (status === 'manual_review') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isTe ? 'మాన్యువల్ తనిఖీ' : 'Manual Review'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
        <Circle className="h-3 w-3" aria-hidden="true" />
        <span>{isTe ? 'అప్‌లోడ్ చేయలేదు' : 'Not Uploaded'}</span>
      </span>
    );
  };

  return (
    <div className="mt-4 rounded-2xl border border-sand-200 bg-sand-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-extrabold text-forest-950">
            {isTe ? 'పథకం-ప్రత్యేక పత్రాల చెక్‌లిస్ట్ & తనిఖీ' : 'Scheme-Specific Document Checklist & Verification'}
          </h4>
          <p className="text-[11px] text-slate-500">
            {isTe
              ? 'అనుమతించబడిన ఫైల్స్: PDF, JPG, JPEG, PNG (గరిష్టంగా 10 MB)'
              : 'Allowed formats: PDF, JPG, JPEG, PNG (max 10 MB each)'}
          </p>
        </div>

        {summary && (
          <button
            type="button"
            onClick={() => void handleReadSummaryAloud()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {readingAloud
                ? isTe
                  ? 'ఆపండి'
                  : 'Stop'
                : isTe
                ? 'వినండి'
                : 'Read Aloud'}
            </span>
          </button>
        )}
      </div>

      {/* Summary Bar */}
      {summary && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-center text-[11px] sm:grid-cols-6">
          <div className="rounded-lg bg-white p-2 border border-sand-200">
            <p className="text-sm font-extrabold text-forest-950">{summary.total}</p>
            <p className="text-slate-500">{isTe ? 'మొత్తం' : 'Required'}</p>
          </div>
          <div className="rounded-lg bg-white p-2 border border-sand-200">
            <p className="text-sm font-extrabold text-sky-700">{summary.uploaded}</p>
            <p className="text-slate-500">{isTe ? 'అప్‌లోడ్' : 'Uploaded'}</p>
          </div>
          <div className="rounded-lg bg-emerald-50 p-2 border border-emerald-200">
            <p className="text-sm font-extrabold text-emerald-800">{summary.verified}</p>
            <p className="text-emerald-700">{isTe ? 'సరిగ్గా' : 'Checked OK'}</p>
          </div>
          <div className="rounded-lg bg-red-50 p-2 border border-red-200">
            <p className="text-sm font-extrabold text-red-800">{summary.issues}</p>
            <p className="text-red-700">{isTe ? 'లోపాలు' : 'Issues'}</p>
          </div>
          <div className="rounded-lg bg-amber-50 p-2 border border-amber-200">
            <p className="text-sm font-extrabold text-amber-800">{summary.manual_review}</p>
            <p className="text-amber-700">{isTe ? 'సమీక్ష' : 'Manual Review'}</p>
          </div>
          <div className="rounded-lg bg-slate-100 p-2 border border-slate-200">
            <p className="text-sm font-extrabold text-slate-700">{summary.missing}</p>
            <p className="text-slate-600">{isTe ? 'పెండింగ్' : 'Pending'}</p>
          </div>
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          {items.map((item) => {
            const busy = uploadingId === item.id;
            const msg = isTe ? item.message_te || item.message : item.message_en || item.message;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-sand-200 bg-white p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold text-forest-950">{item.name}</p>
                      <span className="text-[10px] font-semibold uppercase text-slate-400">
                        {item.mandatory
                          ? isTe
                            ? 'తప్పనిసరి'
                            : 'Mandatory'
                          : isTe
                          ? 'ఐచ్ఛికం'
                          : 'Optional'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{item.why_required}</p>
                    {item.filename && (
                      <p className="mt-1 truncate text-[11px] font-medium text-teal-700">
                        {isTe ? 'ఫైల్: ' : 'File: '}
                        {item.filename}
                      </p>
                    )}
                    {msg && (
                      <p
                        className={`mt-1 text-[11px] ${
                          item.status === 'verified'
                            ? 'text-emerald-700'
                            : item.status === 'issue'
                            ? 'text-red-700'
                            : 'text-amber-800'
                        }`}
                      >
                        {msg}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {renderBadge(item.status)}
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-forest-800 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-forest-700">
                        {busy ? (
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <Upload className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>
                          {item.status === 'not_uploaded'
                            ? isTe
                              ? 'అప్‌లోడ్'
                              : 'Upload'
                            : isTe
                            ? 'మార్చండి'
                            : 'Replace'}
                        </span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="hidden"
                          disabled={busy}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleFileChange(item, f);
                          }}
                        />
                      </label>
                      {item.status !== 'not_uploaded' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(item.id)}
                          aria-label={isTe ? 'పత్రం తొలగించు' : 'Remove document'}
                          className="rounded-lg border border-sand-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {disclaimer && (
        <p className="mt-3 text-[11px] text-slate-500">{disclaimer}</p>
      )}
    </div>
  );
}
