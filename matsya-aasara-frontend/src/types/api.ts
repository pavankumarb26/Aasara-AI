export type PreferredLanguage = 'Telugu' | 'English';

export type IncidentType =
  | 'missing_fisherman'
  | 'fishing_accident'
  | 'injury'
  | 'other';

export type CaseStatus =
  | 'Recorded - Prototype'
  | 'Under review'
  | 'Action needed'
  | 'Resolved'
  | 'Closed';

export const ALLOWED_INCIDENT_TYPES: IncidentType[] = [
  'missing_fisherman',
  'fishing_accident',
  'injury',
  'other',
];

export const ALLOWED_CASE_STATUSES: CaseStatus[] = [
  'Recorded - Prototype',
  'Under review',
  'Action needed',
  'Resolved',
  'Closed',
];

export interface HealthResponse {
  status: string;
  project: string;
}

export interface UserProfile {
  id: number;
  name: string;
  phone: string | null;
  village: string | null;
  district: string | null;
  preferred_language: string;
  consent_to_memory: boolean;
}

export interface CreateUserPayload {
  name: string;
  phone?: string | null;
  village?: string;
  district?: string;
  preferred_language?: PreferredLanguage;
  consent_to_memory?: boolean;
}

export interface UserResponse {
  success: boolean;
  user: UserProfile;
}

export interface UserCaseSummary {
  case_reference: string;
  fisherman_name: string;
  incident_type: IncidentType | string;
  location: string;
  status: CaseStatus | string;
}

export interface UserCasesResponse {
  success: boolean;
  user_id: number;
  count: number;
  cases: UserCaseSummary[];
}

export interface CaseDocument {
  id: number;
  name: string;
  verification_status: string;
}

export interface CaseFollowUp {
  id: number;
  action: string;
  status: string;
  due_date: string | null;
}

export interface CaseDetail {
  case_reference: string;
  user_id: number | null;
  fisherman_name: string;
  incident_type: IncidentType | string;
  description: string;
  incident_date: string | null;
  location: string;
  status: CaseStatus | string;
  created_at: string | null;
  documents: CaseDocument[];
  followups: CaseFollowUp[];
}

export interface CreateCasePayload {
  fisherman_name: string;
  incident_type: IncidentType;
  description: string;
  location: string;
  incident_date?: string;
  user_id?: number;
}

export interface CaseMutationResponse {
  success: boolean;
  message?: string;
  case: CaseDetail;
}

export interface CasesListResponse {
  success: boolean;
  count: number;
  cases: CaseDetail[];
}

export interface AddFollowUpPayload {
  action: string;
  due_date?: string;
}

export interface AddFollowUpResponse {
  success: boolean;
  followup: CaseFollowUp;
}

export interface UploadDocumentResponse {
  success: boolean;
  message?: string;
  document: CaseDocument;
}

export interface VoiceConversationResponse {
  success: boolean;
  conversation_id: number;
}

export interface ConversationSummary {
  id: number;
  title: string;
  language: string;
  created_at: string | null;
}

export interface ConversationsListResponse {
  success: boolean;
  conversations: ConversationSummary[];
}

export interface ConversationMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  created_at: string | null;
}

export interface ConversationDetailsResponse {
  success: boolean;
  conversation_id: number;
  messages: ConversationMessage[];
}

export interface VoiceTranscribeResponse {
  success: boolean;
  transcript: string;
}

export interface VoiceChatResponse {
  success: boolean;
  conversation_id: number;
  transcript: string;
  response: string;
  audio: string;
  audio_format: string;
}

export interface AssistanceBenefits {
  accidental_death?: number;
  permanent_total_disability?: number;
  permanent_partial_disability?: number;
  accidental_hospitalization?: number;
  currency?: string;
  [key: string]: number | string | undefined;
}

export interface AssistanceTimelines {
  accident_intimation_days?: number;
  complete_claim_submission_days?: number;
  [key: string]: number | undefined;
}

export interface AssistanceSource {
  title: string;
  url: string;
  published: string;
}

export interface AssistanceScheme {
  id: string;
  name: string;
  parent_scheme?: string;
  category?: string;
  status?: string;
  valid_from?: string;
  valid_until?: string;
  benefits?: AssistanceBenefits;
  claim_timelines?: AssistanceTimelines;
  eligibility_notes?: string[];
  application_notes?: string[];
  unverified_information?: string[];
  source?: AssistanceSource;
}

export interface AssistanceData {
  last_verified: string;
  state: string;
  schemes: AssistanceScheme[];
}

export interface AssistanceResponse {
  success: boolean;
  data: AssistanceData;
}
