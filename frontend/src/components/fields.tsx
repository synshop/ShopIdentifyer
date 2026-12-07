import Button from '@cloudscape-design/components/button'
import FormField from '@cloudscape-design/components/form-field'
import Input, { type InputProps } from '@cloudscape-design/components/input'
import Select from '@cloudscape-design/components/select'
import SpaceBetween from '@cloudscape-design/components/space-between'
import type { ReactNode } from 'react'

import { RouterButton } from '@/components/links'
import type { Binding } from '@/lib/use-fields'

export function TextField({
  label,
  info,
  description,
  constraintText,
  field,
  type = 'text',
  placeholder,
}: {
  label: string
  info?: ReactNode
  description?: ReactNode
  constraintText?: ReactNode
  field: Binding
  type?: InputProps.Type
  placeholder?: string
}) {
  return (
    <FormField label={label} info={info} description={description} constraintText={constraintText}>
      <Input
        type={type}
        value={field.value}
        placeholder={placeholder}
        onChange={({ detail }) => field.onChange(detail.value)}
      />
    </FormField>
  )
}

export function SelectField({
  label,
  info,
  field,
  options,
}: {
  label: string
  info?: ReactNode
  field: Binding
  options: string[]
}) {
  return (
    <FormField label={label} info={info}>
      <Select
        selectedOption={{ label: field.value, value: field.value }}
        options={options.map((o) => ({ label: o, value: o }))}
        onChange={({ detail }) => field.onChange(detail.selectedOption.value ?? options[0])}
      />
    </FormField>
  )
}

// Cancel / Save buttons for the bottom of a <Form>
export function FormActions({
  saving,
  cancelHref,
  children,
}: {
  saving: boolean
  cancelHref: string
  children?: ReactNode
}) {
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <RouterButton variant="link" href={cancelHref}>
        Cancel
      </RouterButton>
      {children}
      <Button variant="primary" formAction="submit" loading={saving}>
        Save changes
      </Button>
    </SpaceBetween>
  )
}
