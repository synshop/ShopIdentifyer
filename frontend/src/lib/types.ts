// Shapes of the Flask JSON API responses. Dates arrive as "YYYY-MM-DD HH:MM:SS" strings.

export type Stats = {
  total_free: number
  total_need_onboarding: number
  total_need_reactivation: number
  total_need_offboarding: number
  total_active_members: number
  total_vetted: number
  total_not_vetted: number
  total_failed_payment: number
}

export type AdminLogEntry = {
  log_id: number
  created_on: string
  admin_email: string
  // login, onboard, edit_member, change_badges, attach_vetting_doc, assign_token, add_token,
  // bulk_add_tokens, update_token, transfer_token or offboard
  action: string
  stripe_id: string | null
  rfid_token_hex: string | null
  details: string | null
  full_name: string | null
}

export type BusiestTimes = {
  days: number
  swipes: number
  // One card swiping in during an hour, however many times it swiped
  visits: number
  members: number
  // grid[weekday][hour] visits, Monday first, in shop time
  grid: number[][]
}

export type EventLogEntry = {
  event_id: number
  stripe_id: string | null
  rfid_token_hex: string | null
  created_on: string
  event_type: string
  full_name: string | null
  rfid_token_comment: string | null
}

export type AdminMember = {
  stripe_id: string
  subscription_id: string | null
  full_name: string | null
  is_vetted: string
  email: string | null
  subscription_status: string | null
  subscription_description: string | null
  last_payment_status: string | null
  discord_username: string | null
  coupon: string | null
  // Their coupon is 100% off
  free_coupon: boolean
  has_rfid: boolean
}

export type OnboardEntry = {
  stripe_id: string
  stripe_email: string | null
  drupal_legal_name: string | null
  stripe_last_payment_status: string | null
  stripe_subscription_description: string | null
  stripe_subscription_status: string | null
}

export type NewMember = {
  stripe_id: string
  email: string | null
  full_name: string | null
  last_payment_status: string | null
  subscription_description: string | null
  subscription_status: string | null
  discord_username: string | null
}

export type Member = {
  stripe_id: string
  member_status: string
  is_vetted: string
  created_on: string | null
  changed_on: string | null
  locker_num: string | null
  led_color: string | null
  mobile: string | null
  emergency_contact_name: string | null
  emergency_contact_mobile: string | null
  full_name: string | null
  email: string | null
  subscription_status: string | null
  last_payment_status: string | null
  discord_username: string
  has_vetting_doc: number | boolean
  waiver_signed_name: string | null
  waiver_signed_at: string | null
  waiver_version: string | null
  waiver_esign_consent: string | number | null
  rfid_tokens: string
  stripe_subscription_id: string | null
  stripe_status?: string
  stripe_plan?: string
  stripe_email?: string | null
  door_access: boolean
  kiosk_username: string
  badges: MemberBadge[]
}

export type Badge = {
  badge_id: number
  name: string
  description: string | null
}

export type MemberBadge = {
  badge_id: number
  name: string
  awarded_by: string | null
  awarded_on: string | null
}

export type BadgeHolder = {
  badge_id: number
  badge_name: string
  stripe_id: string
  full_name: string | null
  email: string | null
  member_status: string
  awarded_by: string | null
  awarded_on: string | null
}

export type SwipeCounts = { swipes: number; days_visited: number }

export type SwipeHistory = {
  year: number
  years: (SwipeCounts & { year: number })[]
  months: (SwipeCounts & { month: string })[]
}

export type UnassignedToken = {
  eb_id: number | null
  rfid_token_hex: string
  created_on: string
  eb_status: string
}

export type AssignedToken = UnassignedToken & {
  rfid_token_comment: string | null
  status: string
  full_name: string | null
  stripe_id: string
}

export type RfidToken = {
  eb_id: number | null
  stripe_id: string | null
  rfid_token_hex: string
  status: string
  rfid_token_comment: string | null
  eb_status: string
  created_on: string
  changed_on: string
}

export type AssignableMember = {
  stripe_id: string
  full_name: string | null
  email: string | null
  is_vetted: string
}

export type TopLogin = {
  stripe_id: string
  full_name: string | null
  logins: number
  days_visited: number
  last_login: string
}

export type InactiveMember = {
  stripe_id: string
  full_name: string | null
  is_vetted: string
  changed_on: string | null
  discord_username: string | null
  subscription_id: string | null
  subscription_description: string | null
  subscription_status: string | null
  last_payment_status: string | null
}

export type OffboardMember = {
  stripe_id: string
  full_name: string | null
  member_status: string
  is_vetted: string
  discord_username: string | null
  changed_on: string | null
  // Holds a VCarve Pro license seat, so must come off the VCarve Pro member list
  has_vcarve: boolean
  rfid_tokens: { rfid_token_hex: string; eb_id: number; eb_status: string; rfid_token_comment: string | null }[]
}

export type OffboardResult = {
  member: OffboardMember
  results: { step: string; ok: boolean; detail: string }[]
}

export type ReportMember = {
  stripe_id: string
  full_name: string | null
  email: string | null
  discord_username?: string | null
}
