import { useCallback, useEffect, useState } from 'react'

import { apiGet, errorMessage } from '@/lib/api'

export type ApiState<T> = {
  data?: T
  error?: string
  loading: boolean
  reload: () => void
}

type Result<T> = { path: string; key: string; data?: T; error?: string }

// Fetch a GET endpoint when the component mounts, `path` changes or reload() is called.
// While reloading the same path the previous data stays on screen.
export function useApi<T>(path: string): ApiState<T> {
  const [nonce, setNonce] = useState(0)
  const [result, setResult] = useState<Result<T>>()
  const key = `${nonce}:${path}`

  useEffect(() => {
    let cancelled = false
    apiGet<T>(path)
      .then((data) => {
        if (!cancelled) setResult({ path, key, data })
      })
      .catch((e: unknown) => {
        if (!cancelled) setResult({ path, key, error: errorMessage(e) })
      })
    return () => {
      cancelled = true
    }
  }, [path, key])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const current = result?.path === path ? result : undefined
  const loading = result?.key !== key

  return { data: current?.data, error: loading ? undefined : current?.error, loading, reload }
}
