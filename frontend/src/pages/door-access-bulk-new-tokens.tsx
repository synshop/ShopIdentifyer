import Container from '@cloudscape-design/components/container'
import Form from '@cloudscape-design/components/form'
import FormField from '@cloudscape-design/components/form-field'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'
import Textarea from '@cloudscape-design/components/textarea'
import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router'

import { FormActions, TextField } from '@/components/fields'
import { useNotify } from '@/lib/flash'
import { SaveError } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { apiPost, saveError, type SaveErrorInfo } from '@/lib/api'
import { useFields } from '@/lib/use-fields'

const PLACEHOLDER = 'Example (replace with your own rows):\n\n153\t8DA8E4\t9283812\n154\t8F1E3F\t9379391'

export function DoorAccessBulkNewTokensPage() {
  const navigate = useNavigate()
  const notify = useNotify()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<SaveErrorInfo>()
  const { bind, toFormData } = useFields({ tokens: '', rfid_token_comment: 'PRIMARY' })
  const tokens = bind('tokens')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    try {
      const { count } = await apiPost<{ count: number }>('/api/dooraccess/tokens/bulk', toFormData())
      notify('success', `Added ${count} RFID token${count === 1 ? '' : 's'}`)
      navigate('/admin/dooraccess')
    } catch (err) {
      setError(saveError(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Form
        header={
          <Header
            variant="h1" info={<InfoLink />}
            description="Nothing is saved unless every line is valid."
          >
            Bulk add new RFID tokens
          </Header>
        }
        errorText={error && <SaveError error={error} />}
        actions={<FormActions saving={saving} cancelHref="/admin/dooraccess" />}
      >
        <Container>
          <SpaceBetween size="l">
            <FormField
              label="Tokens"
              description="One token per line: the Electric Badger slot ID, the RFID token hex value and, optionally, the token as a decimal number. Separate columns with tabs, spaces or commas. If the decimal is included it must match the hex value."
              stretch
            >
              <Textarea
                value={tokens.value}
                onChange={({ detail }) => tokens.onChange(detail.value)}
                placeholder={PLACEHOLDER}
                rows={12}
                spellcheck={false}
              />
            </FormField>
            <TextField
              label="Token comment"
              constraintText="Applied to every token in this batch."
              field={bind('rfid_token_comment')}
            />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  )
}
