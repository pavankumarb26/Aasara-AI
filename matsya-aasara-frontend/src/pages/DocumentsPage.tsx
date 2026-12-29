import {
  CheckCircle2,
  Clock,
  FileCheck2,
  FileWarning,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import type { CitizenDocumentItem } from '../types/api';

const STATUS_BADGE: Record<string, { style: string; Icon: typeof Clock }> = {
  Missing: { style: 'bg-rose-50 text-rose-800 border-rose-200', Icon: FileWarning },
  'Uploaded - OCR not confirmed': {
    style: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: Clock,
  },
  'Citizen confirmed': {
    style: 'bg-teal-50 text-teal-800 border-teal-200',
    Icon: FileCheck2,
  },
  'Officially verified': {
    style: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Icon: ShieldCheck,
  },
};

export function DocumentsPage() {
  const { language } = useApp();
  const isTe = language === 'Telugu';

  const [documents, setDocuments] = useState<CitizenDocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [editingDocId, setEditingDocId] = useState<number | null>(null);
  const [editType, setEditType] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadDocuments = async () => {
    setLoading(true);
    try {
      const res = await api.listDocuments();
      setDocuments(res.documents || []);
    } catch {
      setError('Could not load uploaded documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDocuments();
  }, []);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.uploadStandaloneDocument(file);
      setDocuments((prev) => [res.document, ...prev]);
      setSuccessMsg(
        isTe
          ? 'పత్రం అప్‌లోడ్ చేయబడింది. దయచేసి OCR వివరాలను నిర్ధారించండి.'
          : 'Document uploaded with OCR extraction. Please review and confirm the details.'
      );
      setEditingDocId(res.document.id);
      setEditType(res.document.document_type || '');
      setEditNotes(JSON.stringify(res.document.extracted_data?.extracted_fields || {}, null, 2));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirm = async (doc: CitizenDocumentItem) => {
    setError(null);
    let parsedFields: Record<string, unknown> = doc.extracted_data?.extracted_fields || {};
    if (editingDocId === doc.id && editNotes.trim()) {
      try {
        parsedFields = JSON.parse(editNotes);
      } catch {
        parsedFields = { notes: editNotes.trim() };
      }
    }

    try {
      const res = await api.confirmDocument(doc.id, {
        document_type: editingDocId === doc.id ? editType || doc.document_type || 'Document' : doc.document_type || 'Document',
        extracted_fields: parsedFields,
      });
      setDocuments((prev) => prev.map((d) => (d.id === doc.id ? res.document : d)));
      setEditingDocId(null);
      setSuccessMsg('Details confirmed by citizen. Status updated to "Citizen confirmed".');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not confirm document.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-sand-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-forest-950">
              {isTe ? 'పత్రాల నిర్వహణ & OCR పరిశీలన' : 'Document Management & OCR Verification'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isTe
                ? 'PDF లేదా ఫోటోలను అప్‌లోడ్ చేయండి, OCR వివరాలను సరిచూసి నిర్ధారించండి.'
                : 'Upload PDF or image documents (Aadhaar, Income/Caste/Death Certificate, FIR). OCR extracts details for your confirmation.'}
            </p>
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => void handleUpload(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-2xl bg-forest-800 px-5 py-3 text-sm font-bold text-white shadow-xs hover:bg-forest-700 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              <span>{uploading ? 'Uploading & Reading...' : isTe ? 'పత్రం అప్‌లోడ్ చేయండి' : 'Upload PDF / Image'}</span>
            </button>
          </div>
        </div>

        {/* Status Legend */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-sand-100 pt-4">
          {(['Missing', 'Uploaded - OCR not confirmed', 'Citizen confirmed', 'Officially verified'] as const).map(
            (st) => {
              const cfg = STATUS_BADGE[st];
              const Icon = cfg.Icon;
              return (
                <span
                  key={st}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${cfg.style}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{st}</span>
                </span>
              );
            }
          )}
        </div>
      </div>

      <AlertBanner variant="info" title="Important Verification Policy">
        Aasara AI never automatically marks an OCR-extracted document as &ldquo;Officially verified&rdquo;. After
        you confirm extracted fields, the status becomes &ldquo;Citizen confirmed&rdquo; until an authorized
        government office verifies the original.
      </AlertBanner>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {successMsg && <AlertBanner variant="success">{successMsg}</AlertBanner>}

      {loading ? (
        <div className="flex justify-center py-10">
          <LoadingSpinner />
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sand-200 bg-white p-8 text-center text-sm text-slate-600">
          No documents uploaded yet. Upload a PDF or image above to run OCR extraction.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {documents.map((doc) => {
            const badge = STATUS_BADGE[doc.verification_status] || STATUS_BADGE['Uploaded - OCR not confirmed'];
            const Icon = badge.Icon;
            const isEditing = editingDocId === doc.id;

            return (
              <div key={doc.id} className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-forest-950">{doc.name}</h2>
                    <p className="text-xs text-slate-500">
                      Type: {doc.document_type || 'Needs Confirmation'}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.style}`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{doc.verification_status}</span>
                  </span>
                </div>

                {doc.extracted_data?.summary && (
                  <p className="mt-3 text-xs text-slate-600">{doc.extracted_data.summary}</p>
                )}

                {doc.extracted_data?.extracted_fields &&
                  Object.keys(doc.extracted_data.extracted_fields).length > 0 &&
                  !isEditing && (
                    <div className="mt-3 rounded-xl bg-sand-50 p-3 text-xs text-slate-700">
                      <p className="mb-1 font-bold text-forest-900">Extracted Details:</p>
                      {Object.entries(doc.extracted_data.extracted_fields).map(([k, v]) => (
                        <p key={k}>
                          <span className="font-semibold capitalize">{k.replace(/_/g, ' ')}:</span>{' '}
                          {String(v)}
                        </p>
                      ))}
                    </div>
                  )}

                {isEditing && (
                  <div className="mt-3 space-y-2 rounded-xl border border-teal-200 bg-teal-50/40 p-3">
                    <label className="block text-xs font-bold text-forest-900">
                      Document Type
                      <input
                        type="text"
                        value={editType}
                        onChange={(e) => setEditType(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-sand-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </label>
                    <label className="block text-xs font-bold text-forest-900">
                      Extracted / Confirmed Details (JSON or notes)
                      <textarea
                        rows={3}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-sand-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                    </label>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {!doc.citizen_confirmed && (
                    <button
                      type="button"
                      onClick={() => void handleConfirm(doc)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isTe ? 'వివరాలు నిర్ధారించండి' : 'Confirm Details'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (isEditing) {
                        setEditingDocId(null);
                      } else {
                        setEditingDocId(doc.id);
                        setEditType(doc.document_type || '');
                        setEditNotes(
                          JSON.stringify(doc.extracted_data?.extracted_fields || {}, null, 2)
                        );
                      }
                    }}
                    className="rounded-xl border border-sand-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-sand-50"
                  >
                    {isEditing ? 'Cancel' : 'Edit Details'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
