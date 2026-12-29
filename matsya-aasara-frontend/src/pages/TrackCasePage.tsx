import {
  ArrowLeft,
  Calendar,
  Clock,
  FileText,
  MapPin,
  Plus,
  Search,
  Upload,
  User,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { CaseCard } from '../components/CaseCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { LocationMap } from '../components/LocationMap';
import { IncidentBadge, StatusBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { api, API_BASE_URL, ApiError } from '../services/api';
import {
  ALLOWED_CASE_STATUSES,
  type CaseDetail,
  type CaseStatus,
} from '../types/api';
import { formatDate } from '../utils/formatters';

const ALLOWED_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export function TrackCasePage() {
  const { t, language } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const refFromUrl = searchParams.get('ref') || '';

  const [searchInput, setSearchInput] = useState(refFromUrl);
  const [cases, setCases] = useState<CaseDetail[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedCase, setSelectedCase] = useState<CaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Status update
  const [nextStatus, setNextStatus] = useState<CaseStatus>('Recorded - Prototype');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Follow-up form
  const [followUpAction, setFollowUpAction] = useState('');
  const [followUpDueDate, setFollowUpDueDate] = useState('');
  const [addingFollowUp, setAddingFollowUp] = useState(false);

  // Document upload
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchAllCases = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const res = await api.listCases();
      setCases(res.cases || []);
    } catch (err) {
      setListError(
        err instanceof ApiError ? err.message : 'Could not load recorded cases.'
      );
    } finally {
      setListLoading(false);
    }
  }, []);

  const fetchCaseDetail = useCallback(async (reference: string) => {
    const clean = reference.trim();
    if (!clean) return;

    setDetailLoading(true);
    setDetailError(null);
    setFeedback(null);
    try {
      const res = await api.getCase(clean);
      setSelectedCase(res.case);
      if (ALLOWED_CASE_STATUSES.includes(res.case.status as CaseStatus)) {
        setNextStatus(res.case.status as CaseStatus);
      }
      setSearchParams({ ref: res.case.case_reference });
    } catch (err) {
      setSelectedCase(null);
      setDetailError(
        err instanceof ApiError ? err.message : 'Could not find that case reference.'
      );
    } finally {
      setDetailLoading(false);
    }
  }, [setSearchParams]);

  useEffect(() => {
    void fetchAllCases();
  }, [fetchAllCases]);

  useEffect(() => {
    if (refFromUrl) {
      setSearchInput(refFromUrl);
      void fetchCaseDetail(refFromUrl);
    }
  }, [refFromUrl, fetchCaseDetail]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    void fetchCaseDetail(searchInput);
  };

  const handleBackToList = () => {
    setSelectedCase(null);
    setDetailError(null);
    setFeedback(null);
    setSearchInput('');
    setSearchParams({});
    void fetchAllCases();
  };

  const handleUpdateStatus = async () => {
    if (!selectedCase) return;
    setUpdatingStatus(true);
    setFeedback(null);
    try {
      const res = await api.updateCaseStatus(selectedCase.case_reference, nextStatus);
      setSelectedCase(res.case);
      setFeedback({ type: 'success', message: t.track.statusUpdated });
      setCases((prev) =>
        prev.map((item) =>
          item.case_reference === res.case.case_reference ? res.case : item
        )
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Could not update status.',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !followUpAction.trim()) return;

    setAddingFollowUp(true);
    setFeedback(null);
    try {
      const res = await api.addFollowUp(selectedCase.case_reference, {
        action: followUpAction.trim(),
        due_date: followUpDueDate || undefined,
      });

      setSelectedCase((prev) =>
        prev ? { ...prev, followups: [...prev.followups, res.followup] } : prev
      );
      setFollowUpAction('');
      setFollowUpDueDate('');
      setFeedback({ type: 'success', message: t.track.followUpAdded });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Could not add follow-up.',
      });
    } finally {
      setAddingFollowUp(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setSelectedFile(null);
      setFeedback({ type: 'error', message: t.track.invalidFileType });
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSelectedFile(null);
      setFeedback({ type: 'error', message: t.track.fileTooLarge });
      e.target.value = '';
      return;
    }

    setSelectedFile(file);
  };

  const handleUploadDocument = async () => {
    if (!selectedCase || !selectedFile) return;

    setUploadingDoc(true);
    setFeedback(null);
    try {
      const res = await api.uploadDocument(selectedCase.case_reference, selectedFile);
      setSelectedCase((prev) =>
        prev ? { ...prev, documents: [...prev.documents, res.document] } : prev
      );
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({ type: 'success', message: t.track.docUploaded });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Could not upload document.',
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ocean-900 sm:text-3xl">
          {t.track.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{t.track.subtitle}</p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleSearch}
        className="flex flex-col gap-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-xs sm:flex-row"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t.track.searchPlaceholder}
            className="w-full rounded-xl border border-sand-200 bg-sand-50/70 py-3 pl-10 pr-4 font-mono text-sm text-ocean-900 placeholder:font-sans placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
        <button
          type="submit"
          disabled={detailLoading || !searchInput.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-teal-500 disabled:opacity-50"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {t.track.searchButton}
        </button>
      </form>

      {detailError && <AlertBanner variant="error">{detailError}</AlertBanner>}

      {detailLoading && (
        <div className="rounded-2xl border border-sand-200 bg-white py-14 shadow-xs">
          <LoadingSpinner size="lg" label={t.common.loading} />
        </div>
      )}

      {/* Selected Case Detail View */}
      {selectedCase && !detailLoading && (
        <div className="space-y-6">
          <button
            type="button"
            onClick={handleBackToList}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t.track.backToList}
          </button>

          {feedback && (
            <AlertBanner variant={feedback.type}>{feedback.message}</AlertBanner>
          )}

          {/* Main Case Overview Card */}
          <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sand-100 pb-5">
              <div>
                <p className="font-mono text-sm font-bold tracking-wide text-teal-700">
                  {selectedCase.case_reference}
                </p>
                <h2 className="mt-1 text-2xl font-extrabold text-ocean-900">
                  {selectedCase.fisherman_name}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <IncidentBadge incidentType={selectedCase.incident_type} />
                  <StatusBadge status={selectedCase.status} />
                </div>
              </div>

              {/* Status Updater */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sand-200 bg-sand-50 p-3">
                <label htmlFor="status-select" className="text-xs font-bold text-slate-600">
                  {t.track.statusUpdateTitle}:
                </label>
                <select
                  id="status-select"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as CaseStatus)}
                  className="rounded-lg border border-sand-200 bg-white px-3 py-1.5 text-xs font-semibold text-ocean-900 focus:border-teal-500 focus:outline-none"
                >
                  {ALLOWED_CASE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {t.caseStatuses[status]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleUpdateStatus()}
                  disabled={updatingStatus || nextStatus === selectedCase.status}
                  className="rounded-lg bg-ocean-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-ocean-800 disabled:opacity-50"
                >
                  {updatingStatus ? t.common.loading : t.track.updateStatusBtn}
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-sand-50 p-3.5 border border-sand-100">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.track.location}
                </p>
                <p className="mt-1 font-bold text-ocean-900">{selectedCase.location}</p>
              </div>

              <div className="rounded-xl bg-sand-50 p-3.5 border border-sand-100">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.track.incidentDate}
                </p>
                <p className="mt-1 font-bold text-ocean-900">
                  {formatDate(selectedCase.incident_date, language)}
                </p>
              </div>

              <div className="rounded-xl bg-sand-50 p-3.5 border border-sand-100">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.track.createdAt}
                </p>
                <p className="mt-1 font-bold text-ocean-900">
                  {formatDate(selectedCase.created_at, language)}
                </p>
              </div>

              <div className="rounded-xl bg-sand-50 p-3.5 border border-sand-100">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.track.linkedUser}
                </p>
                <p className="mt-1 font-bold text-ocean-900">
                  {selectedCase.user_id !== null ? `#${selectedCase.user_id}` : '—'}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t.track.incidentInfo}
              </h3>
              <p className="mt-2 whitespace-pre-wrap rounded-xl bg-sand-50/70 p-4 text-sm leading-relaxed text-slate-800 border border-sand-100">
                {selectedCase.description}
              </p>
            </div>

            {(selectedCase.has_photo ||
              selectedCase.boat_name ||
              selectedCase.boat_registration ||
              selectedCase.fishing_area ||
              selectedCase.departure_time ||
              (selectedCase.last_known_lat != null && selectedCase.last_known_lng != null)) && (
              <div className="mt-5 grid grid-cols-1 gap-4 border-t border-sand-100 pt-5 lg:grid-cols-12">
                {selectedCase.has_photo && selectedCase.photo_url && (
                  <div className="lg:col-span-3">
                    <img
                      src={`${API_BASE_URL}${selectedCase.photo_url}`}
                      alt={selectedCase.fisherman_name}
                      className="h-44 w-full rounded-xl border border-sand-200 object-cover"
                    />
                  </div>
                )}
                <div className={selectedCase.has_photo ? 'space-y-3 lg:col-span-9' : 'space-y-3 lg:col-span-12'}>
                  <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                    {selectedCase.boat_name && (
                      <div className="rounded-lg bg-sand-50 p-2.5 border border-sand-100">
                        <span className="text-slate-500">Boat:</span>{' '}
                        <strong className="text-ocean-900">
                          {selectedCase.boat_name}
                          {selectedCase.boat_registration ? ` (${selectedCase.boat_registration})` : ''}
                        </strong>
                      </div>
                    )}
                    {selectedCase.fishing_area && (
                      <div className="rounded-lg bg-sand-50 p-2.5 border border-sand-100">
                        <span className="text-slate-500">Fishing Area:</span>{' '}
                        <strong className="text-ocean-900">{selectedCase.fishing_area}</strong>
                      </div>
                    )}
                    {selectedCase.departure_time && (
                      <div className="rounded-lg bg-sand-50 p-2.5 border border-sand-100">
                        <span className="text-slate-500">Departure:</span>{' '}
                        <strong className="text-ocean-900">{selectedCase.departure_time}</strong>
                      </div>
                    )}
                  </div>
                  {selectedCase.last_known_lat != null && selectedCase.last_known_lng != null && (
                    <LocationMap
                      heightClassName="h-[220px]"
                      markers={[
                        {
                          id: selectedCase.case_reference,
                          lat: selectedCase.last_known_lat,
                          lng: selectedCase.last_known_lng,
                          title: selectedCase.fisherman_name,
                          subtitle: selectedCase.last_known_location_time
                            ? formatDate(selectedCase.last_known_location_time, language)
                            : 'Last known location',
                          color: 'red',
                        },
                      ]}
                    />
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Follow-ups + Documents Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Follow-ups */}
            <section className="flex flex-col rounded-2xl border border-sand-200 bg-white p-5 shadow-xs sm:p-6">
              <h3 className="text-lg font-extrabold text-ocean-900">
                {t.track.followUpsTitle} ({selectedCase.followups.length})
              </h3>

              <div className="mt-4 flex-1 space-y-3">
                {selectedCase.followups.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-sand-200 bg-sand-50 p-4 text-sm text-slate-500">
                    {t.track.noFollowUps}
                  </p>
                ) : (
                  selectedCase.followups.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-sand-200 bg-sand-50/70 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-ocean-900">{item.action}</p>
                        <StatusBadge status={item.status} />
                      </div>
                      {item.due_date && (
                        <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          {t.track.dueDateLabel}: {formatDate(item.due_date, language)}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => void handleAddFollowUp(e)}
                className="mt-5 space-y-3 border-t border-sand-100 pt-4"
              >
                <textarea
                  rows={2}
                  value={followUpAction}
                  onChange={(e) => setFollowUpAction(e.target.value)}
                  placeholder={t.track.followUpPlaceholder}
                  className="w-full rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-2.5 text-sm text-ocean-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="date"
                    value={followUpDueDate}
                    onChange={(e) => setFollowUpDueDate(e.target.value)}
                    aria-label={t.track.dueDateLabel}
                    className="rounded-xl border border-sand-200 bg-sand-50/60 px-3 py-2 text-xs text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={addingFollowUp || !followUpAction.trim()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-500 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {addingFollowUp ? t.common.loading : t.track.addFollowUpBtn}
                  </button>
                </div>
              </form>
            </section>

            {/* Documents */}
            <section className="flex flex-col rounded-2xl border border-sand-200 bg-white p-5 shadow-xs sm:p-6">
              <h3 className="text-lg font-extrabold text-ocean-900">
                {t.track.documentsTitle} ({selectedCase.documents.length})
              </h3>

              <div className="mt-4 flex-1 space-y-3">
                {selectedCase.documents.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-sand-200 bg-sand-50 p-4 text-sm text-slate-500">
                    {t.track.noDocuments}
                  </p>
                ) : (
                  selectedCase.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-sand-200 bg-sand-50/70 p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileText className="h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ocean-900">
                            {doc.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {t.track.verificationStatus}: {doc.verification_status}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={doc.verification_status} />
                    </div>
                  ))
                )}
              </div>

              <div className="mt-5 space-y-3 border-t border-sand-100 pt-4">
                <p className="text-xs font-bold text-ocean-900">{t.track.uploadDocTitle}</p>
                <p className="text-xs text-slate-500">{t.track.uploadHint}</p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={handleFileChange}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-ocean-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-ocean-800"
                />

                <button
                  type="button"
                  disabled={!selectedFile || uploadingDoc}
                  onClick={() => void handleUploadDocument()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-teal-500 disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {uploadingDoc ? t.track.uploading : t.track.uploadBtn}
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Recorded Cases List */}
      {!selectedCase && !detailLoading && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ocean-900">
              {t.track.allCasesTitle} ({cases.length})
            </h2>
            <button
              type="button"
              onClick={() => void fetchAllCases()}
              className="text-xs font-bold text-teal-700 hover:underline"
            >
              {t.common.retry}
            </button>
          </div>

          {listLoading ? (
            <div className="rounded-2xl border border-sand-200 bg-white py-12 shadow-xs">
              <LoadingSpinner label={t.common.loading} />
            </div>
          ) : listError ? (
            <AlertBanner variant="error">{listError}</AlertBanner>
          ) : cases.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sand-200 bg-white p-10 text-center text-sm text-slate-500">
              {t.track.noCasesFound}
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
                  onSelect={(ref) => void fetchCaseDetail(ref)}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
