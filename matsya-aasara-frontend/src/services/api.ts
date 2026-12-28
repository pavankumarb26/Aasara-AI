import type {
  AddFollowUpPayload,
  AddFollowUpResponse,
  AssistanceResponse,
  CaseMutationResponse,
  CasesListResponse,
  CaseStatus,
  CreateCasePayload,
  CreateUserPayload,
  HealthResponse,
  UploadDocumentResponse,
  UserCasesResponse,
  UserResponse,
  VoiceChatResponse,
  VoiceConversationResponse,
  VoiceTranscribeResponse,
  ConversationsListResponse,
  ConversationDetailsResponse,
} from '../types/api';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000'
).replace(/\/+$/, '');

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
  const { timeoutMs = 25000, headers, ...rest } = options;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  const isFormData = rest.body instanceof FormData;
  const mergedHeaders: HeadersInit = isFormData
    ? { ...(headers || {}) }
    : {
        'Content-Type': 'application/json',
        ...(headers || {}),
      };

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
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
      throw new ApiError(
        'The request timed out. Please check if the Flask backend is running.',
        408
      );
    }
    throw new ApiError(
      `Unable to reach the backend at ${API_BASE_URL}. Please ensure the Flask server is running.`,
      0,
      err
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export const api = {
  // Health check
  checkHealth(): Promise<HealthResponse> {
    return request<HealthResponse>('/api/health', { timeoutMs: 8000 });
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
};
