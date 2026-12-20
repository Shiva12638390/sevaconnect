export type UserRole = "admin" | "coordinator" | "volunteer";
export type UserStatus = "pending" | "approved" | "rejected" | "suspended";
export type BackgroundCheckStatus = "not_required" | "pending" | "in_progress" | "cleared" | "flagged";
export type EventStatus = "draft" | "open" | "full" | "completed" | "cancelled";

export interface AvailabilityConfig {
  days: string[];
  slots: string[];
}

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface NotificationPrefs {
  email: boolean;
  sms: boolean;
  push: boolean;
  nearby_alerts: boolean;
}

export interface User {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  background_check_status: BackgroundCheckStatus;
  background_check_notes?: string;
  full_name: string;
  phone: string;
  bio: string;
  skills: string[];
  languages: string[];
  availability: AvailabilityConfig;
  emergency_contact: EmergencyContact;
  address: string;
  house_building?: string;
  street?: string;
  area?: string;
  landmark?: string;
  city: string;
  state?: string;
  pincode: string;
  lat: number | null;
  lng: number | null;
  alert_radius_km: number;
  notification_prefs: NotificationPrefs;
  preferred_language: "en" | "hi";
  has_avatar: boolean;
  has_id_document: boolean;
  has_qr_pin: boolean;
  qr_version: number;
  total_verified_hours: number;
  events_completed: number;
  id_document_meta?: {
    original_name: string;
    mime_type: string;
    size_bytes: number;
    uploaded_at?: string;
  };
  created_at?: string;
}

export interface EventItem {
  id: string;
  title: string;
  description: string;
  cause: string;
  start_at: string;
  end_at: string;
  address: string;
  house_building?: string;
  street?: string;
  area?: string;
  landmark?: string;
  city: string;
  state?: string;
  pincode: string;
  lat: number | null;
  lng: number | null;
  geofence_radius_m: number;
  required_skills: string[];
  volunteers_needed: number;
  approved_count: number;
  open_spots: number;
  status: EventStatus;
  coordinator_ids: string[];
  distance_km?: number;
  cover_image_url?: string | null;
  has_cover_image?: boolean;
  verified_ngo?: boolean;
  is_bookmarked?: boolean;
  my_application_status?: string | null;
  stats?: {
    registrations_count: number;
    confirmed_count: number;
    checked_in_count: number;
    verified_hours: number;
  };
}

export interface ShiftItem {
  id: string;
  event_id: string;
  title: string;
  description: string;
  start_at: string;
  end_at: string;
  capacity: number;
  assigned_count: number;
  open_spots: number;
  assigned_volunteer_ids: string[];
  is_signed_up: boolean;
  required_skills: string[];
  status?: "open" | "closed";
  event?: EventItem;
}

export interface ApplicationItem {
  id: string;
  event_id: string;
  volunteer_id: string;
  preferred_shift_id: string | null;
  note: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  review_note: string;
  created_at: string;
  event?: EventItem;
  volunteer?: {
    id: string;
    full_name: string;
    email: string;
    city: string;
    skills: string[];
    background_check_status: BackgroundCheckStatus;
    total_verified_hours: number;
  };
}

export interface SuggestedVolunteer {
  volunteer_id: string;
  full_name: string;
  city: string;
  skills: string[];
  matched_skills: string[];
  missing_skills: string[];
  distance_km: number | null;
  availability_match: boolean;
  background_check_status: BackgroundCheckStatus;
  total_verified_hours: number;
  match_score: number;
  application_status: string | null;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link?: string | null;
  read: boolean;
  channels: string[];
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id?: string | null;
  ip_address?: string | null;
  details: Record<string, unknown>;
  before_value?: Record<string, unknown> | null;
  after_value?: Record<string, unknown> | null;
  created_at: string;
}
