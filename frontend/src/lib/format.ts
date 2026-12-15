export function upper(value: unknown): string {
  return value === null || value === undefined ? 'NONE' : String(value).toUpperCase()
}

export function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

// RFID tokens are stored as hex; the door controller shows them as integers
export function hexToInt(hex: string | null | undefined): string {
  if (!hex) return ''
  const n = parseInt(hex, 16)
  return Number.isNaN(n) ? '' : String(n)
}

export function stripeCustomerUrl(stripeId: string): string {
  return `https://dashboard.stripe.com/customers/${encodeURIComponent(stripeId)}`
}

export function stripeSubscriptionUrl(subscriptionId: string): string {
  return `https://dashboard.stripe.com/subscriptions/${encodeURIComponent(subscriptionId)}`
}

// The Manage RFID token page for a token
export function tokenManageUrl(hex: string): string {
  return `/admin/dooraccess/tokenattributes/edit?rfid_token_hex=${encodeURIComponent(hex)}`
}

export function memberUrl(stripeId: string): string {
  return `/member/${encodeURIComponent(stripeId)}`
}
