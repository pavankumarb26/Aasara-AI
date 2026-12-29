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
  username?: string | null;
  phone: string | null;
  village: string | null;
  district: string | null;
  preferred_language: string;
  consent_to_memory: boolean;
  role?: 'fisherman' | 'family' | 'officer' | string;
  has_password?: boolean;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
}

export interface RegisterPayload {
  name: string;
  phone?: string;
  username?: string;
  password: string;
  role?: 'fisherman' | 'family';
  village?: string;
  district?: string;
  preferred_language?: PreferredLanguage;
  consent_to_memory?: boolean;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
}

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface AuthResponse {
  success: boolean;
  token: string;
  expires_at: string;
  user: UserProfile;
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
  fisherman_phone?: string | null;
  boat_name?: string | null;
  boat_registration?: string | null;
  departure_time?: string | null;
  fishing_area?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  last_known_lat?: number | null;
  last_known_lng?: number | null;
  last_known_location_time?: string | null;
  has_photo?: boolean;
  photo_url?: string | null;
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
  fisherman_phone?: string;
  boat_name?: string;
  boat_registration?: string;
  departure_time?: string;
  fishing_area?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  last_known_lat?: number;
  last_known_lng?: number;
  last_known_location_time?: string;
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
  meta?: {
    id?: number;
    language?: string;
    category?: string;
    title?: string;
    facts?: Record<string, unknown>;
  };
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

export interface LocationPing {
  id: number;
  lat: number;
  lng: number;
  accuracy_m: number | null;
  heading: number | null;
  speed_mps: number | null;
  battery_pct: number | null;
  source: string;
  recorded_at: string | null;
  received_at: string | null;
}

export interface TrackingViewer {
  user_id: number;
  name: string;
  username: string | null;
  phone: string | null;
  granted_at: string | null;
}

export type TrackingStatus =
  | 'active_sharing'
  | 'awaiting_first_location'
  | 'stale_no_recent_update'
  | 'stopped'
  | 'missing_reported';

export interface TrackingSession {
  id: number;
  share_code: string;
  is_owner: boolean;
  fisherman_user_id: number;
  fisherman_name: string;
  fisherman_phone: string | null;
  fisherman_village: string | null;
  fisherman_district: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  label: string | null;
  boat_name: string | null;
  boat_registration: string | null;
  fishing_area: string | null;
  device_note: string | null;
  consent_given: boolean;
  consent_text_version: string;
  consent_timestamp: string | null;
  is_active: boolean;
  status: string;
  tracking_status: TrackingStatus;
  last_ping_at: string | null;
  stopped_at: string | null;
  created_at: string | null;
  last_ping: LocationPing | null;
  ping_count: number;
  linked_case_reference: string | null;
  honest_notice: string;
  authorized_viewers?: TrackingViewer[];
  history?: LocationPing[];
}

export interface TrackingSessionsResponse {
  success: boolean;
  owned: TrackingSession[];
  shared_with_me: TrackingSession[];
}

export interface TrackingSessionDetailResponse {
  success: boolean;
  message?: string;
  session: TrackingSession;
}

export interface CreateTrackingSessionPayload {
  consent_given: true;
  label?: string;
  boat_name?: string;
  boat_registration?: string;
  fishing_area?: string;
  device_note?: string;
  lat?: number;
  lng?: number;
  accuracy_m?: number;
  source?: string;
}

export interface AddPingPayload {
  lat: number;
  lng: number;
  accuracy_m?: number | null;
  heading?: number | null;
  speed_mps?: number | null;
  battery_pct?: number | null;
  source?: string;
  recorded_at?: string;
}

export interface EmergencyContact {
  id: string;
  category: string;
  name: string;
  name_te?: string;
  number: string;
  dial_number: string;
  description: string;
  description_te?: string;
  availability: string;
  source_name: string;
  source_url: string;
  verified: boolean;
}

export interface EmergencyContactsResponse {
  success: boolean;
  data: {
    last_verified: string;
    state: string;
    disclaimer: string;
    contacts: EmergencyContact[];
  };
}

export interface DocumentGuideItem {
  id: string;
  name: string;
  name_te: string;
  why: string;
  why_te: string;
  required_status: 'mandatory' | 'recommended' | 'optional' | string;
  where_to_obtain: string;
  where_to_obtain_te: string;
}

export interface OfficialLink {
  title: string;
  url: string;
}

export interface DocumentGuide {
  id: string;
  title: string;
  title_te: string;
  summary: string;
  summary_te: string;
  urgent: boolean;
  emergency_first: string[];
  emergency_first_te: string[];
  department: string;
  department_te: string;
  recommended_office_types: string[];
  how_to_submit: string;
  how_to_submit_te: string;
  official_links: OfficialLink[];
  verification_note: string;
  verification_note_te: string;
  documents: DocumentGuideItem[];
}

export interface DocumentGuidesResponse {
  success: boolean;
  data: {
    last_verified: string;
    state: string;
    general_note: string;
    guides: DocumentGuide[];
  };
}

export interface GovernmentOffice {
  id: string;
  name: string;
  name_te?: string;
  office_type: string;
  department: string;
  designation: string;
  district: string;
  mandal: string;
  address: string;
  lat: number | null;
  lng: number | null;
  location_precision?: string;
  phone: string | null;
  alternate_phone?: string | null;
  dial_number: string | null;
  contact_display: string;
  email?: string | null;
  working_hours: string | null;
  website?: string | null;
  source_name: string;
  last_verified?: string;
  verified: boolean;
  distance_km: number | null;
  directions_url: string | null;
  google_maps_url: string | null;
}

export interface OfficesResponse {
  success: boolean;
  count: number;
  last_verified: string;
  location_disclaimer: string;
  districts: string[];
  offices: GovernmentOffice[];
}

export type EmergencyType =
  | 'boat_accident'
  | 'cyclone_weather'
  | 'engine_failure'
  | 'flooding'
  | 'medical_emergency'
  | 'stranded_at_sea'
  | 'other';

export interface FamilyEmergencyContact {
  id: number;
  name: string;
  phone: string;
  relationship: string;
  is_primary: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface SosNotificationItem {
  id: number;
  sos_alert_id: number;
  contact_id: number | null;
  recipient_name: string;
  recipient_phone: string;
  notification_kind: 'sos_alert' | 'sos_cancelled' | 'sos_resolved' | string;
  channel: 'sms' | 'in_app' | string;
  provider: string;
  provider_message_id: string | null;
  status: 'pending' | 'sent_to_provider' | 'delivered' | 'failed' | string;
  error_message: string | null;
  retry_count: number;
  is_read: boolean;
  last_attempt_at: string | null;
  created_at: string | null;
}

export interface SosAlertItem {
  id: number;
  reference: string;
  is_owner: boolean;
  fisherman_user_id: number;
  fisherman_name: string;
  fisherman_phone: string | null;
  fisherman_village: string | null;
  fisherman_district: string | null;
  tracking_session_id: number | null;
  emergency_type: EmergencyType | string;
  emergency_label: string;
  notes: string | null;
  status: 'active' | 'cancelled' | 'false_alarm' | 'resolved' | string;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  location_source: 'gps_live' | 'tracking_session' | 'unavailable' | string;
  location_recorded_at: string | null;
  google_maps_url: string | null;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  resolved_at: string | null;
  created_at: string | null;
  authorities_notified: boolean;
  authority_notice: string;
  notifications?: SosNotificationItem[];
}

export interface EmergencyInstructionCategory {
  id: string;
  title: string;
  title_te: string;
  steps: string[];
  steps_te: string[];
}

export interface CoastalLocation {
  id: string;
  name: string;
  name_te: string;
  district: string | null;
  lat: number;
  lng: number;
}

export interface OfficialWarningSource {
  id: string;
  name: string;
  url: string;
  description: string;
}

export interface CurrentWeatherData {
  time: string | null;
  temperature_c: number | null;
  humidity_pct: number | null;
  precipitation_mm: number | null;
  wind_speed_kmh: number | null;
  wind_gusts_kmh: number | null;
  wind_direction_deg: number | null;
  wind_direction_compass: string | null;
  weather_code: number | null;
  condition: string;
}

export interface MarineWeatherData {
  time: string | null;
  wave_height_m: number | null;
  wave_period_s: number | null;
  wave_direction_deg: number | null;
  wave_direction_compass: string | null;
  sea_surface_temp_c: number | null;
}

export interface SeaSafetyAssessment {
  level: 'safe' | 'caution' | 'dangerous' | 'unknown' | string;
  label: string;
  reasons: string[];
  disclaimer: string;
}

export interface HourlyWeatherItem {
  time: string;
  temperature_c: number | null;
  precipitation_mm: number | null;
  wind_speed_kmh: number | null;
  wind_gusts_kmh: number | null;
  wind_direction_deg: number | null;
  weather_code: number | null;
  condition: string;
  wave_height_m: number | null;
  wave_period_s: number | null;
  sea_surface_temp_c: number | null;
}

export interface DailyWeatherItem {
  date: string;
  weather_code: number | null;
  condition: string;
  temp_max_c: number | null;
  temp_min_c: number | null;
  precipitation_sum_mm: number | null;
  wind_speed_max_kmh: number | null;
  wind_gusts_max_kmh: number | null;
  wave_height_max_m: number | null;
  wave_period_max_s: number | null;
}

export interface ForecastAlertItem {
  id: string;
  title: string;
  location: string;
  severity: 'high' | 'moderate' | 'low' | string;
  source_type: string;
  source: string;
  issued_at: string;
  valid_until: string;
  description: string;
  recommended_action: string;
}

export interface WeatherCurrentResponse {
  success: boolean;
  location: CoastalLocation;
  fetched_at: string;
  cached: boolean;
  sources: {
    weather_forecast: string;
    marine_forecast: string;
    official_warning_feed_integrated: boolean;
    official_warning_limitation: string;
  };
  errors: string[];
  current: CurrentWeatherData | null;
  marine: MarineWeatherData | null;
  safety: SeaSafetyAssessment;
  official_warning_sources: OfficialWarningSource[];
}

export interface WeatherForecastResponse {
  success: boolean;
  location: CoastalLocation;
  fetched_at: string;
  cached: boolean;
  errors: string[];
  hourly_24h: HourlyWeatherItem[];
  daily_7d: DailyWeatherItem[];
}

export interface WeatherAlertsResponse {
  success: boolean;
  location: CoastalLocation;
  fetched_at: string;
  cached: boolean;
  safety: SeaSafetyAssessment;
  alerts: ForecastAlertItem[];
  official_warning_sources: OfficialWarningSource[];
}

export interface FishSpeciesOption {
  key: string;
  name: string;
  name_te: string | null;
  category: string;
  record_count: number;
}

export interface MarketPriceItem {
  id: number;
  fish_name: string;
  fish_name_te: string | null;
  species_key: string;
  variety: string | null;
  category: string;
  state: string;
  district: string;
  market: string;
  market_location: string;
  market_lat: number | null;
  market_lng: number | null;
  distance_km: number | null;
  min_price: number | null;
  max_price: number | null;
  modal_price: number | null;
  reported_price: number | null;
  price_unit: string;
  raw_price_unit: string;
  price_type: string;
  price_date: string;
  freshness: 'current' | 'recent' | 'historical' | 'unknown' | string;
  age_days: number | null;
  source_name: string;
  source_url: string | null;
  retrieved_at: string | null;
}

export interface MarketProviderStatus {
  data_gov_in_configured: boolean;
  resource_id: string;
  import_key_configured: boolean;
  official_sources: OfficialWarningSource[];
}

export interface MarketEstimateItem {
  market: string;
  district: string;
  distance_km: number | null;
  reported_price_per_kg: number;
  price_unit: string;
  estimated_gross_value_inr: number;
  price_date: string;
  freshness: string;
  source_name: string;
  price_type: string;
}

export interface MarketHistoryPoint {
  date: string;
  market: string;
  district: string;
  reported_price: number | null;
  min_price: number | null;
  max_price: number | null;
  price_unit: string;
  source_name: string;
}

export type AasaraCategoryId =
  | 'education'
  | 'pensions'
  | 'assistance'
  | 'certificates'
  | 'policies'
  | 'fisheries';

export interface RecommendedSchemeSummary {
  id: string;
  name: string;
  name_te?: string | null;
  category: string;
  official_website?: string | null;
}

export interface AssistantTurnResponse {
  success: boolean;
  conversation_id: number;
  transcript: string;
  response: string;
  language: 'Telugu' | 'Tenglish' | 'English' | string;
  primary_category: string;
  detected_category: string;
  cross_category?: string | null;
  intent: string;
  urgent: boolean;
  facts: Record<string, unknown>;
  recommended_schemes: RecommendedSchemeSummary[];
  action_plan: string[];
  suggested_followups: string[];
  related_categories: string[];
  provider_used: string;
  provider_unavailable: boolean;
  next_question?: string | null;
  scheme_match?: SchemeMatchResponse | null;
  audio?: string | null;
  audio_format?: string | null;
}

export interface SchemeEligibilityCheck {
  criterion: string;
  criterion_te?: string;
  met: boolean;
  note: string;
  note_te?: string;
}

export interface SchemeMatchEntry {
  scheme: SchemeRecord;
  assessment: {
    found: boolean;
    scheme_id: string;
    scheme_name: string;
    status: 'likely_eligible' | 'potentially_eligible' | 'not_eligible' | string;
    preliminary_status: string;
    checks: SchemeEligibilityCheck[];
    missing_information: string[];
    missing_information_te?: string[];
    document_readiness: Array<{ document: string; status: string }>;
    official_website?: string;
    verification_disclaimer?: string;
  };
  relevance_score: number;
}

export interface SchemeMatchResponse {
  success: boolean;
  disclaimer: string;
  last_verified?: string;
  likely_eligible: SchemeMatchEntry[];
  potentially_eligible: SchemeMatchEntry[];
  not_eligible: SchemeMatchEntry[];
  counts: {
    likely_eligible: number;
    potentially_eligible: number;
    not_eligible: number;
  };
}

export interface SchemeRecord {
  id: string;
  name: string;
  name_te?: string | null;
  category: string;
  subcategory?: string;
  government_level: string;
  department: string;
  department_te?: string | null;
  description: string;
  description_te?: string | null;
  eligibility: {
    state?: string;
    rules: string[];
    categories_covered?: string[];
    course_levels?: string[];
  };
  benefits: string;
  benefits_te?: string | null;
  required_documents: string[];
  application_process: string[];
  issuing_authority?: string;
  submission_authority?: string;
  official_website?: string;
  source_references?: Array<{ title: string; url: string }>;
  verification_status: string;
  last_verified: string;
  unverified_notes?: string;
}

export interface CitizenDocumentItem {
  id: number;
  case_id?: number | null;
  name: string;
  document_type?: string | null;
  verification_status:
    | 'Missing'
    | 'Uploaded - OCR not confirmed'
    | 'Citizen confirmed'
    | 'Officially verified'
    | string;
  citizen_confirmed: boolean;
  extracted_data?: {
    ocr_status?: string;
    detected_document_type?: string;
    extracted_fields?: Record<string, unknown>;
    summary?: string;
  } | null;
  uploaded_at?: string | null;
}

export interface VisualGuideTargetElement {
  label: string;
  element_type: 'input' | 'dropdown' | 'button' | 'checkbox' | 'radio' | 'upload' | 'link' | 'none' | string;
  location_description: string;
  bbox_norm: [number, number, number, number] | null;
  confidence: number;
}

export interface VisualGuideAnalysis {
  session_id: string;
  page_description: string;
  current_task: string;
  step_number: number;
  estimated_total_steps: number;
  step_completed_from_previous: boolean;
  target_element: VisualGuideTargetElement;
  suggested_action: 'click' | 'type' | 'select' | 'upload' | 'review' | 'clarify' | string;
  what_to_enter: string | null;
  required_format: string | null;
  instruction: string;
  spoken_instruction: string;
  error_detected: {
    has_error: boolean;
    message: string | null;
    resolution: string | null;
  };
  requires_explicit_confirmation: boolean;
  clarification_question: string | null;
  provider_unavailable?: boolean;
}

