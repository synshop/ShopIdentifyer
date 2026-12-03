import Alert from '@cloudscape-design/components/alert'
import Box from '@cloudscape-design/components/box'
import Spinner from '@cloudscape-design/components/spinner'
import type { ReactNode } from 'react'

import type { ApiState } from '@/lib/use-api'

// Renders a spinner or error until the API call returns, then `children(data)`
export function Loaded<T>({ state, children }: { state: ApiState<T>; children: (data: T) => ReactNode }) {
  if (state.error) {
    return (
      <Alert type="error" header="Couldn't load this page">
        {state.error}
      </Alert>
    )
  }
  if (state.data === undefined) {
    return (
      <Box textAlign="center" padding="xxl" color="text-status-inactive">
        <Spinner size="large" />
        <Box variant="p" color="inherit">
          Loading
        </Box>
      </Box>
    )
  }
  return <>{children(state.data)}</>
}

// When the Stripe sync last ran, shown on pages built from the Stripe cache
export function CacheRebuilt({ value }: { value: string | null }) {
  return (
    <>
      Stripe cache rebuilt: <Box variant="code">{value ?? 'unknown'}</Box>
    </>
  )
}

export function Mono({ children }: { children: ReactNode }) {
  return <Box variant="code">{children}</Box>
}

// Errors from a failed save, with the per-line list the token endpoints return
export function SaveError({ error }: { error?: { message: string; errors?: string[] } }) {
  if (!error) return null
  return (
    <>
      {error.message}
      {error.errors && error.errors.length > 0 && (
        <ul>
          {error.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </>
  )
}
