// Small client for the Flask JSON API (identity/__init__.py, /api/*).

export class ApiError extends Error {
  status: number
  // Individual problems, e.g. one per pasted token row
  errors?: string[]

  constructor(message: string, status: number, errors?: string[]) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      Accept: 'application/json',
      // Flask rejects API writes without this header (CSRF protection)
      'X-Requested-With': 'ShopIdentifyer',
      ...init.headers,
    },
  })

  if (res.status === 401) {
    // Session expired or never logged in: back to the landing page
    window.location.assign('/')
    throw new ApiError('Not logged in', 401)
  }

  const text = await res.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = null
  }

  if (!res.ok) {
    let message = `Request failed (HTTP ${res.status})`
    if (res.status === 413) message = 'The upload is too large (10MB max).'
    let errors: string[] | undefined
    if (body && typeof body === 'object') {
      if ('error' in body) message = String(body.error)
      if ('errors' in body && Array.isArray(body.errors)) errors = body.errors.map(String)
    }
    throw new ApiError(message, res.status, errors)
  }

  return body as T
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path)
}

// Writes are sent as form data, which the Flask helpers read via request.form
export function apiPost<T = unknown>(path: string, data: FormData | Record<string, string>): Promise<T> {
  let body: FormData
  if (data instanceof FormData) {
    body = data
  } else {
    body = new FormData()
    for (const [k, v] of Object.entries(data)) body.append(k, v)
  }
  return request<T>(path, { method: 'POST', body })
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export type SaveErrorInfo = { message: string; errors?: string[] }

export function saveError(e: unknown): SaveErrorInfo {
  return { message: errorMessage(e), errors: e instanceof ApiError ? e.errors : undefined }
}
