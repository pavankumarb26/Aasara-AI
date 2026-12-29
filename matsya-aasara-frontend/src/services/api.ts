import type {
  AddFollowUpPayload,
  AddFollowUpResponse,
  AddPingPayload,
  AssistanceResponse,
  AuthResponse,
  CaseMutationResponse,
  CasesListResponse,
  CaseStatus,
  CoastalLocation,
  CreateCasePayload,
  CreateTrackingSessionPayload,
  CreateUserPayload,
  DocumentGuidesResponse,
  EmergencyContactsResponse,
  EmergencyInstructionCategory,
  EmergencyType,
  FamilyEmergencyContact,
  FishSpeciesOption,
  HealthResponse,
  LoginPayload,
  MarketEstimateItem,
  MarketHistoryPoint,
  MarketPriceItem,
  MarketProviderStatus,
  OfficialWarningSource,
  OfficesResponse,
  RegisterPayload,
  SosAlertItem,
  SosNotificationItem,
  TrackingSessionDetailResponse,
  TrackingSessionsResponse,
  UploadDocumentResponse,
  UserCasesResponse,
  UserResponse,
  VoiceChatResponse,
  VoiceConversationResponse,
  VoiceTranscribeResponse,
  ConversationsListResponse,
  ConversationDetailsResponse,
  WeatherAlertsResponse,
  WeatherCurrentResponse,
  WeatherForecastResponse,
} from '../types/api';
import { buildApiUrl, normalizeApiBaseUrl } from './apiConfig.mjs';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  normalizeApiBaseUrl(undefined, import.meta.env.PROD)
).replace(/\/+$/, '');

export const AUTH_TOKEN_STORAGE_KEY = 'matsya_aasara_auth_token';

export function getStoredAuthToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions extends RequestInit {
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { timeoutMs = 30000, headers, signal: externalSignal, ...rest } = options;
  const controller = new AbortController();
  let didTimeout = false;
  const timeoutId = window.setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const isFormData = rest.body instanceof FormData;
  const authToken = getStoredAuthToken();
  const authHeader: Record<string, string> = authToken
    ? { Authorization: `Bearer ${authToken}` }
    : {};
  const mergedHeaders: HeadersInit = isFormData
    ? { ...authHeader, ...(headers || {}) }
    : {
        'Content-Type': 'application/json',
        ...authHeader,
        ...(headers || {}),
      };

  try {
    const response = await fetch(buildApiUrl(API_BASE_URL, path), {
      ...rest,
      headers: mergedHeaders,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      const errorMessage =
        typeof data === 'object' && data !== null && 'error' in data
          ? String((data as { error: unknown }).error)
          : `Request failed with status ${response.status}`;
      throw new ApiError(errorMessage, response.status, data);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (didTimeout) {
        throw new ApiError(
          'The server took too long to respond (it may be waking from sleep on Render). Please try again.',
          408
        );
      }
      throw new ApiError('Request was cancelled.', 499);
    }
    throw new ApiError(
      `Unable to reach the backend at ${API_BASE_URL}. Please check your connection or backend status.`,
      0,
      err
    );
  } finally {
    window.clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export const api = {
  // Health check (allows Render cold-start wake-up without false offline status)
  checkHealth(): Promise<HealthResponse> {
    return request<HealthResponse>('/api/health', { timeoutMs: 35000 });
  },

  // Users
  createUser(payload: CreateUserPayload): Promise<UserResponse> {
    return request<UserResponse>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getUser(userId: number): Promise<UserResponse> {
    return request<UserResponse>(`/api/users/${userId}`);
  },

  getUserCases(userId: number): Promise<UserCasesResponse> {
    return request<UserCasesResponse>(`/api/users/${userId}/cases`);
  },

  // Cases
  createCase(payload: CreateCasePayload): Promise<CaseMutationResponse> {
    return request<CaseMutationResponse>('/api/cases', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listCases(): Promise<CasesListResponse> {
    return request<CasesListResponse>('/api/cases');
  },

  getCase(reference: string): Promise<CaseMutationResponse> {
    return request<CaseMutationResponse>(
      `/api/cases/${encodeURIComponent(reference.trim())}`
    );
  },

  updateCaseStatus(
    reference: string,
    status: CaseStatus
  ): Promise<CaseMutationResponse> {
    return request<CaseMutationResponse>(
      `/api/cases/${encodeURIComponent(reference.trim())}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
  },

  addFollowUp(
    reference: string,
    payload: AddFollowUpPayload
  ): Promise<AddFollowUpResponse> {
    return request<AddFollowUpResponse>(
      `/api/cases/${encodeURIComponent(reference.trim())}/followups`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  uploadDocument(reference: string, file: File): Promise<UploadDocumentResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return request<UploadDocumentResponse>(
      `/api/cases/${encodeURIComponent(reference.trim())}/documents`,
      {
        method: 'POST',
        body: formData,
        timeoutMs: 40000,
      }
    );
  },

  // Voice Assistant
  createConversation(): Promise<VoiceConversationResponse> {
    return request<VoiceConversationResponse>('/api/voice/conversations', {
      method: 'POST',
    });
  },

    // Conversation History
  getConversations(): Promise<ConversationsListResponse> {
    return request<ConversationsListResponse>('/api/voice/conversations');
  },

  getConversationMessages(
    conversationId: number
  ): Promise<ConversationDetailsResponse> {
    return request<ConversationDetailsResponse>(
      `/api/voice/conversations/${conversationId}`
    );
  },
  transcribeAudio(audioBlob: Blob, filename = 'recording.wav'): Promise<VoiceTranscribeResponse> {
    const formData = new FormData();
    formData.append('audio', audioBlob, filename);
    return request<VoiceTranscribeResponse>('/api/voice/transcribe', {
      method: 'POST',
      body: formData,
      timeoutMs: 60000,
    });
  },

  voiceChat(
    audioBlob: Blob,
    conversationId: number,
    filename = 'recording.wav'
  ): Promise<VoiceChatResponse> {
    const formData = new FormData();
    formData.append('audio', audioBlob, filename);
    formData.append('conversation_id', String(conversationId));
    return request<VoiceChatResponse>('/api/voice/chat', {
      method: 'POST',
      body: formData,
      timeoutMs: 90000,
    });
  },

  // Government Assistance (note trailing slash matches Flask blueprint route)
  getAssistance(): Promise<AssistanceResponse> {
    return request<AssistanceResponse>('/api/assistance/');
  },

  // Case photo upload
  uploadCasePhoto(
    reference: string,
    file: File
  ): Promise<{ success: boolean; message: string; photo_url: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return request(`/api/cases/${encodeURIComponent(reference.trim())}/photo`, {
      method: 'POST',
      body: formData,
      timeoutMs: 40000,
    });
  },

  // Auth
  register(payload: RegisterPayload): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: LoginPayload): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ success: boolean; message: string }> {
    return request('/api/auth/logout', { method: 'POST' });
  },

  getMe(): Promise<UserResponse> {
    return request<UserResponse>('/api/auth/me');
  },

  updateMe(payload: Partial<RegisterPayload>): Promise<UserResponse> {
    return request<UserResponse>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Missing Fisherman Tracking & Safety
  getEmergencyContacts(): Promise<EmergencyContactsResponse> {
    return request<EmergencyContactsResponse>('/api/tracking/emergency-contacts');
  },

  listTrackingSessions(): Promise<TrackingSessionsResponse> {
    return request<TrackingSessionsResponse>('/api/tracking/sessions');
  },

  createTrackingSession(
    payload: CreateTrackingSessionPayload
  ): Promise<TrackingSessionDetailResponse> {
    return request<TrackingSessionDetailResponse>('/api/tracking/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getTrackingSession(sessionId: number): Promise<TrackingSessionDetailResponse> {
    return request<TrackingSessionDetailResponse>(
      `/api/tracking/sessions/${sessionId}`
    );
  },

  sendLocationPing(
    sessionId: number,
    payload: AddPingPayload
  ): Promise<{
    success: boolean;
    ping: { id: number; lat: number; lng: number; recorded_at: string | null };
    last_ping_at: string | null;
    tracking_status: string;
  }> {
    return request(`/api/tracking/sessions/${sessionId}/ping`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  stopTrackingSession(sessionId: number): Promise<TrackingSessionDetailResponse> {
    return request<TrackingSessionDetailResponse>(
      `/api/tracking/sessions/${sessionId}/stop`,
      { method: 'POST' }
    );
  },

  authorizeTrackingViewer(
    sessionId: number,
    identifier: string
  ): Promise<TrackingSessionDetailResponse> {
    return request<TrackingSessionDetailResponse>(
      `/api/tracking/sessions/${sessionId}/authorize`,
      {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      }
    );
  },

  revokeTrackingViewer(
    sessionId: number,
    viewerUserId: number
  ): Promise<TrackingSessionDetailResponse> {
    return request<TrackingSessionDetailResponse>(
      `/api/tracking/sessions/${sessionId}/authorize/${viewerUserId}`,
      { method: 'DELETE' }
    );
  },

  reportMissingFromSession(
    sessionId: number,
    payload: {
      description?: string;
      departure_time?: string;
      emergency_contact_name?: string;
      emergency_contact_phone?: string;
    } = {}
  ): Promise<{
    success: boolean;
    message: string;
    case_reference: string;
    emergency_services_contacted?: boolean;
  }> {
    return request(`/api/tracking/sessions/${sessionId}/report-missing`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Feature 2: Document Guidance & Nearest Government Offices
  getDocumentGuides(): Promise<DocumentGuidesResponse> {
    return request<DocumentGuidesResponse>('/api/guidance/guides');
  },

  getGovernmentOffices(params: {
    district?: string;
    office_type?: string;
    problem_type?: string;
    q?: string;
    lat?: number;
    lng?: number;
  } = {}): Promise<OfficesResponse> {
    const qs = new URLSearchParams();
    if (params.district) qs.set('district', params.district);
    if (params.office_type) qs.set('office_type', params.office_type);
    if (params.problem_type) qs.set('problem_type', params.problem_type);
    if (params.q) qs.set('q', params.q);
    if (typeof params.lat === 'number' && typeof params.lng === 'number') {
      qs.set('lat', String(params.lat));
      qs.set('lng', String(params.lng));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<OfficesResponse>(`/api/guidance/offices${suffix}`);
  },

  getChecklistProgress(problemType: string): Promise<{
    success: boolean;
    problem_type: string;
    collected_ids: string[];
  }> {
    return request(`/api/guidance/checklist/${encodeURIComponent(problemType)}`);
  },

  saveChecklistProgress(
    problemType: string,
    collectedIds: string[]
  ): Promise<{
    success: boolean;
    problem_type: string;
    collected_ids: string[];
  }> {
    return request(`/api/guidance/checklist/${encodeURIComponent(problemType)}`, {
      method: 'PUT',
      body: JSON.stringify({ collected_ids: collectedIds }),
    });
  },

  // Feature 3: Emergency Helpline, Family Contacts & SOS System
  getHelplines(category?: string): Promise<EmergencyContactsResponse> {
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    return request<EmergencyContactsResponse>(`/api/emergency/helplines${qs}`);
  },

  getEmergencyInstructions(): Promise<{
    success: boolean;
    data: { last_verified: string; categories: EmergencyInstructionCategory[] };
  }> {
    return request('/api/emergency/instructions');
  },

  getSmsProviderStatus(): Promise<{
    success: boolean;
    provider: string;
    configured: boolean;
  }> {
    return request('/api/emergency/provider-status');
  },

  listFamilyContacts(): Promise<{
    success: boolean;
    count: number;
    contacts: FamilyEmergencyContact[];
  }> {
    return request('/api/emergency/contacts');
  },

  addFamilyContact(payload: {
    name: string;
    phone: string;
    relationship: string;
    is_primary?: boolean;
  }): Promise<{ success: boolean; contact: FamilyEmergencyContact }> {
    return request('/api/emergency/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateFamilyContact(
    contactId: number,
    payload: Partial<{
      name: string;
      phone: string;
      relationship: string;
      is_primary: boolean;
    }>
  ): Promise<{ success: boolean; contact: FamilyEmergencyContact }> {
    return request(`/api/emergency/contacts/${contactId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteFamilyContact(contactId: number): Promise<{ success: boolean; message: string }> {
    return request(`/api/emergency/contacts/${contactId}`, {
      method: 'DELETE',
    });
  },

  activateSos(payload: {
    emergency_type: EmergencyType;
    notes?: string;
    lat?: number;
    lng?: number;
    accuracy_m?: number;
    location_recorded_at?: string;
  }): Promise<{
    success: boolean;
    message: string;
    alert: SosAlertItem;
    sms_provider: { provider: string; configured: boolean };
  }> {
    return request('/api/emergency/sos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listMySos(): Promise<{
    success: boolean;
    count: number;
    alerts: SosAlertItem[];
  }> {
    return request('/api/emergency/sos');
  },

  getSosDetail(reference: string): Promise<{ success: boolean; alert: SosAlertItem }> {
    return request(`/api/emergency/sos/${encodeURIComponent(reference)}`);
  },

  updateSosLocation(
    reference: string,
    payload: { lat: number; lng: number; accuracy_m?: number }
  ): Promise<{ success: boolean; alert: SosAlertItem }> {
    return request(`/api/emergency/sos/${encodeURIComponent(reference)}/location`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  cancelSos(
    reference: string,
    payload: { reason?: string; false_alarm?: boolean }
  ): Promise<{ success: boolean; message: string; alert: SosAlertItem }> {
    return request(`/api/emergency/sos/${encodeURIComponent(reference)}/cancel`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resolveSos(reference: string): Promise<{ success: boolean; message: string; alert: SosAlertItem }> {
    return request(`/api/emergency/sos/${encodeURIComponent(reference)}/resolve`, {
      method: 'POST',
    });
  },

  retrySosSms(
    reference: string,
    notifId: number
  ): Promise<{ success: boolean; notification: SosNotificationItem }> {
    return request(
      `/api/emergency/sos/${encodeURIComponent(reference)}/notifications/${notifId}/retry`,
      { method: 'POST' }
    );
  },

  getFamilyAlerts(): Promise<{
    success: boolean;
    unread_count: number;
    count: number;
    alerts: SosAlertItem[];
  }> {
    return request('/api/emergency/family/alerts');
  },

  markFamilyNotificationRead(notifId: number): Promise<{ success: boolean }> {
    return request(`/api/emergency/family/notifications/${notifId}/read`, {
      method: 'POST',
    });
  },

  // Feature 4: Marine Weather & Sea Condition Alerts
  getWeatherLocations(): Promise<{
    success: boolean;
    state: string;
    note: string;
    locations: CoastalLocation[];
    official_warning_sources: OfficialWarningSource[];
  }> {
    return request('/api/weather/locations');
  },

  getCurrentWeather(params: {
    location?: string;
    lat?: number;
    lng?: number;
    refresh?: boolean;
  }): Promise<WeatherCurrentResponse> {
    const qs = new URLSearchParams();
    if (params.location) qs.set('location', params.location);
    if (typeof params.lat === 'number' && typeof params.lng === 'number') {
      qs.set('lat', String(params.lat));
      qs.set('lng', String(params.lng));
    }
    if (params.refresh) qs.set('refresh', 'true');
    return request<WeatherCurrentResponse>(`/api/weather/current?${qs.toString()}`, {
      timeoutMs: 30000,
    });
  },

  getWeatherForecast(params: {
    location?: string;
    lat?: number;
    lng?: number;
    refresh?: boolean;
  }): Promise<WeatherForecastResponse> {
    const qs = new URLSearchParams();
    if (params.location) qs.set('location', params.location);
    if (typeof params.lat === 'number' && typeof params.lng === 'number') {
      qs.set('lat', String(params.lat));
      qs.set('lng', String(params.lng));
    }
    if (params.refresh) qs.set('refresh', 'true');
    return request<WeatherForecastResponse>(`/api/weather/forecast?${qs.toString()}`, {
      timeoutMs: 30000,
    });
  },

  getWeatherAlerts(params: {
    location?: string;
    lat?: number;
    lng?: number;
    refresh?: boolean;
  }): Promise<WeatherAlertsResponse> {
    const qs = new URLSearchParams();
    if (params.location) qs.set('location', params.location);
    if (typeof params.lat === 'number' && typeof params.lng === 'number') {
      qs.set('lat', String(params.lat));
      qs.set('lng', String(params.lng));
    }
    if (params.refresh) qs.set('refresh', 'true');
    return request<WeatherAlertsResponse>(`/api/weather/alerts?${qs.toString()}`, {
      timeoutMs: 30000,
    });
  },

  // Feature 6: Fish Market Prices & Selling Assistance
  getMarketPrices(params: {
    fish?: string;
    district?: string;
    market?: string;
    date?: string;
    price_type?: string;
    min_price?: string;
    max_price?: string;
    refresh?: boolean;
  } = {}): Promise<{
    success: boolean;
    count: number;
    records: MarketPriceItem[];
    provider_status: MarketProviderStatus;
    message: string | null;
    disclaimer: string;
  }> {
    const qs = new URLSearchParams();
    if (params.fish) qs.set('fish', params.fish);
    if (params.district) qs.set('district', params.district);
    if (params.market) qs.set('market', params.market);
    if (params.date) qs.set('date', params.date);
    if (params.price_type) qs.set('price_type', params.price_type);
    if (params.min_price) qs.set('min_price', params.min_price);
    if (params.max_price) qs.set('max_price', params.max_price);
    if (params.refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/market-prices/${suffix}`, { timeoutMs: 25000 });
  },

  getMarketFishSpecies(): Promise<{
    success: boolean;
    species: FishSpeciesOption[];
  }> {
    return request('/api/market-prices/fish');
  },

  getMarketList(): Promise<{
    success: boolean;
    count: number;
    markets: { market: string; district: string; state: string; latest_date: string }[];
    reference_markets: { name: string; district: string; lat: number; lng: number }[];
    note: string;
  }> {
    return request('/api/market-prices/markets');
  },

  compareMarketPrices(params: {
    fish: string;
    district?: string;
  }): Promise<{
    success: boolean;
    species: { key: string; name: string; name_te?: string | null };
    unit: string;
    comparable_count: number;
    markets: MarketPriceItem[];
    highest: MarketPriceItem | null;
    lowest: MarketPriceItem | null;
    price_difference: number | null;
    disclaimer: string;
  }> {
    const qs = new URLSearchParams({ fish: params.fish });
    if (params.district) qs.set('district', params.district);
    return request(`/api/market-prices/compare?${qs.toString()}`);
  },

  getMarketHistory(fish: string, market?: string): Promise<{
    success: boolean;
    count: number;
    points: MarketHistoryPoint[];
  }> {
    const qs = new URLSearchParams({ fish });
    if (market) qs.set('market', market);
    return request(`/api/market-prices/history?${qs.toString()}`);
  },

  estimateMarketValue(payload: {
    fish: string;
    quantity: number;
    unit: string;
    district?: string;
    lat?: number;
    lng?: number;
  }): Promise<{
    success: boolean;
    species: { key: string; name: string };
    quantity_kg: number;
    count: number;
    estimates: MarketEstimateItem[];
    message: string | null;
    disclaimer: string;
  }> {
    return request('/api/market-prices/estimate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // --- Aasara AI Unified Assistant, Schemes, Documents & Follow-ups ---
  createAasaraConversation(category?: string, language?: string): Promise<VoiceConversationResponse> {
    return request('/api/voice/conversations', {
      method: 'POST',
      body: JSON.stringify({ category, language }),
    });
  },

  sendTextChat(payload: {
    message: string;
    conversation_id?: number | null;
    category?: string | null;
    language?: string | null;
    include_audio?: boolean;
  }): Promise<import('../types/api').AssistantTurnResponse> {
    return request('/api/voice/text', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 45000,
    });
  },

  sendVoiceTurn(
    audioBlob: Blob,
    conversationId: number,
    category?: string | null,
    language?: string | null
  ): Promise<import('../types/api').AssistantTurnResponse> {
    const formData = new FormData();
    formData.append('audio', audioBlob, 'recording.wav');
    formData.append('conversation_id', String(conversationId));
    if (category) formData.append('category', category);
    if (language) formData.append('language', language);
    return request('/api/voice/chat', {
      method: 'POST',
      body: formData,
      timeoutMs: 60000,
    });
  },

  synthesizeTts(
    text: string,
    signal?: AbortSignal,
    language?: string | null
  ): Promise<{ success: boolean; audio: string; audio_format: string; chunk_count?: number }> {
    return request('/api/voice/tts', {
      method: 'POST',
      body: JSON.stringify(language ? { text, language } : { text }),
      timeoutMs: 90000,
      signal,
    });
  },

  matchSchemes(
    profile: Record<string, unknown>,
    language?: string
  ): Promise<import('../types/api').SchemeMatchResponse> {
    return request('/api/schemes/match', {
      method: 'POST',
      body: JSON.stringify({ profile, language }),
      timeoutMs: 30000,
    });
  },

  getSchemeChecklist(
    schemeId: string,
    language: string,
    sessionId: string
  ): Promise<{
    success: boolean;
    scheme_id: string;
    scheme_name: string;
    scheme_name_te?: string | null;
    checklist: Array<{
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
    }>;
    summary: {
      total: number;
      uploaded: number;
      verified: number;
      issues: number;
      manual_review: number;
      missing: number;
      completion_pct: number;
    };
    disclaimer: string;
  }> {
    const qs = new URLSearchParams({ language, session_id: sessionId });
    return request(`/api/schemes/${encodeURIComponent(schemeId)}/checklist?${qs.toString()}`);
  },

  uploadSchemeDocument(
    schemeId: string,
    payload: {
      file: File;
      docId: string;
      docName: string;
      language: string;
      sessionId: string;
      profile?: Record<string, unknown>;
    }
  ): Promise<{ success: boolean; item: Record<string, unknown> }> {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('doc_id', payload.docId);
    formData.append('doc_name', payload.docName);
    formData.append('language', payload.language);
    formData.append('session_id', payload.sessionId);
    if (payload.profile) formData.append('profile', JSON.stringify(payload.profile));
    return request(`/api/schemes/${encodeURIComponent(schemeId)}/documents`, {
      method: 'POST',
      body: formData,
      timeoutMs: 60000,
    });
  },

  deleteSchemeDocument(
    schemeId: string,
    docId: string,
    sessionId: string
  ): Promise<{ success: boolean; deleted: boolean }> {
    const qs = new URLSearchParams({ session_id: sessionId });
    return request(`/api/schemes/${encodeURIComponent(schemeId)}/documents/${encodeURIComponent(docId)}?${qs.toString()}`, {
      method: 'DELETE',
    });
  },

  saveConversationAsCase(
    conversationId: number,
    payload?: { title?: string; citizen_name?: string; location?: string }
  ): Promise<{ success: boolean; case_reference: string; case_id: number }> {
    return request(`/api/voice/conversations/${conversationId}/save-case`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  getSchemes(params?: {
    category?: string;
    department?: string;
    government_level?: string;
    q?: string;
  }): Promise<{
    success: boolean;
    count: number;
    last_verified: string;
    disclaimer: string;
    departments: string[];
    government_levels: string[];
    schemes: import('../types/api').SchemeRecord[];
  }> {
    const qs = new URLSearchParams();
    if (params?.category) qs.set('category', params.category);
    if (params?.department) qs.set('department', params.department);
    if (params?.government_level) qs.set('government_level', params.government_level);
    if (params?.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/schemes${suffix}`);
  },

  listDocuments(): Promise<{
    success: boolean;
    documents: import('../types/api').CitizenDocumentItem[];
  }> {
    return request('/api/cases/documents');
  },

  uploadStandaloneDocument(
    file: File,
    caseReference?: string
  ): Promise<{
    success: boolean;
    document: import('../types/api').CitizenDocumentItem;
  }> {
    const formData = new FormData();
    formData.append('file', file);
    if (caseReference) formData.append('case_reference', caseReference);
    return request('/api/cases/documents', {
      method: 'POST',
      body: formData,
      timeoutMs: 45000,
    });
  },

  confirmDocument(
    docId: number,
    payload: { document_type?: string; extracted_fields?: Record<string, unknown> }
  ): Promise<{
    success: boolean;
    document: import('../types/api').CitizenDocumentItem;
  }> {
    return request(`/api/cases/documents/${docId}/confirm`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateFollowupStatus(
    caseReference: string,
    followupId: number,
    status: 'Pending' | 'Completed'
  ): Promise<{ success: boolean; followup: { id: number; action: string; status: string } }> {
    return request(`/api/cases/${encodeURIComponent(caseReference)}/followups/${followupId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  analyzeVisualScreen(payload: {
    image_base64: string;
    session_id?: string | null;
    user_goal?: string;
    user_message?: string;
    language?: string;
    mode?: 'guide' | 'assisted';
  }, signal?: AbortSignal): Promise<{
    success: boolean;
    analysis: import('../types/api').VisualGuideAnalysis;
  }> {
    return request('/api/visual-guide/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 35000,
      signal,
    });
  },

  stopVisualGuideSession(sessionId: string | null): Promise<{ success: boolean }> {
    return request('/api/visual-guide/session/stop', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    });
  },

  getCareDependents(): Promise<{ success: boolean; dependents: CareDependent[] }> {
    return request('/api/healthcare/dependents');
  },

  getHealthcareStatus(): Promise<{ success: boolean; omnidimension: OmniDimensionStatus }> {
    return request('/api/healthcare/status');
  },

  createCareDependent(payload: CareDependentInput): Promise<{ success: boolean; dependent: CareDependent }> {
    return request('/api/healthcare/dependents', { method: 'POST', body: JSON.stringify(payload) });
  },

  updateCareSchedule(id: number, schedule_status: 'active' | 'paused' | 'cancelled'): Promise<{ success: boolean }> {
    return request(`/api/healthcare/dependents/${id}`, { method: 'PATCH', body: JSON.stringify({ schedule_status }) });
  },

  getCareCalls(): Promise<{ success: boolean; calls: CareCall[]; questions: string[]; totals: { active_schedules: number; attempts: number } }> {
    return request('/api/healthcare/calls');
  },

  dispatchCareCheckin(id: number, idempotencyKey: string): Promise<{ success: boolean; call?: CareCall; error?: string }> {
    return request(`/api/healthcare/dependents/${id}/check-ins`, {
      method: 'POST', headers: { 'Idempotency-Key': idempotencyKey },
    });
  },

  // Guided Application Assistant
  startGuidedApp(payload: {
    language?: 'Telugu' | 'English' | 'Tenglish';
    user_goal?: string;
    include_audio?: boolean;
  }): Promise<{
    success: boolean;
    session: GuidedAppSession;
    audio?: string | null;
    audio_format?: string | null;
  }> {
    return request('/api/guided-app/session/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  guidedAppAction(payload: {
    session_id: string;
    action?: 'set_language' | 'select_service' | 'next' | 'prev' | 'repeat' | 'clarify' | 'what_to_enter' | 'stop';
    message?: string;
    language?: 'Telugu' | 'English' | 'Tenglish';
    service_type?: 'new_enrolment' | 'update' | 'appointment' | 'other';
    include_audio?: boolean;
  }): Promise<{
    success: boolean;
    session: GuidedAppSession;
    audio?: string | null;
    audio_format?: string | null;
  }> {
    return request('/api/guided-app/session/action', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  analyzeGuidedAppScreen(
    payload: {
      session_id?: string | null;
      image_base64: string;
      user_message?: string;
      language?: 'Telugu' | 'English' | 'Tenglish';
      include_audio?: boolean;
    },
    signal?: AbortSignal
  ): Promise<{
    success: boolean;
    analysis: import('../types/api').VisualGuideAnalysis;
    session: GuidedAppSession | null;
    audio?: string | null;
    audio_format?: string | null;
  }> {
    return request('/api/guided-app/session/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 35000,
      signal,
    });
  },

  stopGuidedApp(sessionId: string | null): Promise<{ success: boolean }> {
    return request('/api/guided-app/session/stop', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    });
  },
};

export interface CareDependent {
  id: number; full_name: string; age: number; details: string | null; parent_phone: string;
  address: string; location_lat: number | null; location_lng: number | null;
  guardian_name: string; guardian_phone: string; relationship: string; asha_phone: string | null;
  schedule_frequency: 'daily' | 'weekly'; schedule_time: string; language: 'Telugu' | 'English';
  custom_questions: string[]; consent_type: 'parent' | 'representative';
  asha_sharing_authorized: boolean; schedule_status: 'active' | 'paused' | 'cancelled';
}

export interface CareDependentInput {
  full_name: string; age: number; details?: string; parent_phone: string; address: string;
  location_lat?: number | null; location_lng?: number | null; guardian_name: string; guardian_phone: string; relationship: string;
  asha_phone?: string; schedule_frequency: 'daily' | 'weekly'; schedule_time: string;
  language: 'Telugu' | 'English'; custom_questions: string[]; consent_type: 'parent' | 'representative';
  consent_acknowledged: boolean; asha_sharing_authorized: boolean;
}

export interface OmniDimensionStatus {
  enabled: boolean;
  mock_mode: boolean;
  api_key_configured: boolean;
  agent_id_configured: boolean;
  agent_id: string | null;
  webhook_url_configured: boolean;
  webhook_token_configured: boolean;
  live_ready: boolean;
}

export interface CareCall {
  id: number; dependent_id: number; dependent_name: string; scheduled_for: string;
  executed_at: string | null; created_at: string | null; status: string; provider: string;
  failure_reason: string | null; report: Record<string, unknown> | null;
}

export interface GuidedAppStep {
  step_number: number;
  id: string;
  title: string;
  url: string;
  instruction: string;
  expected_action: string;
  verification_condition: string;
  status: 'pending' | 'current' | 'completed';
}

export interface GuidedAppMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface GuidedAppSession {
  session_id: string;
  language: 'Telugu' | 'English' | 'Tenglish';
  workflow: string;
  service_type: string | null;
  stage: 'choose_language' | 'choose_service' | 'guiding' | 'stopped';
  official_url: string;
  current_step_index: number;
  total_steps: number;
  current_step: GuidedAppStep | null;
  steps: GuidedAppStep[];
  messages: GuidedAppMessage[];
  last_instruction: string;
  last_spoken_instruction: string;
  stopped: boolean;
}
