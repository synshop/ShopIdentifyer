import { useCallback, useState } from 'react'

export type Binding = { value: string; onChange: (value: string) => void }

// State for a form's text and select fields. Cloudscape inputs are controlled,
// so the values live here and are sent with toFormData().
export function useFields<K extends string>(initial: Record<K, string>) {
  const [values, setValues] = useState(initial)
  const bind = useCallback(
    (name: K): Binding => ({
      value: values[name],
      onChange: (value) => setValues((v) => ({ ...v, [name]: value })),
    }),
    [values],
  )
  const toFormData = useCallback(() => {
    const data = new FormData()
    for (const [k, v] of Object.entries(values)) data.append(k, v as string)
    return data
  }, [values])
  return { values, bind, toFormData }
}

// Use a select's stored value only if it's one of the choices
export function pick(value: string | null | undefined, options: string[]): string {
  return value && options.includes(value) ? value : options[0]
}
