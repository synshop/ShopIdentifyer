import Container from '@cloudscape-design/components/container'
import Form from '@cloudscape-design/components/form'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'
import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router'

import { FormActions, TextField } from '@/components/fields'
import { useNotify } from '@/lib/flash'
import { SaveError } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { apiPost, saveError, type SaveErrorInfo } from '@/lib/api'
import { useFields } from '@/lib/use-fields'

export function DoorAccessNewTokenPage() {
  const navigate = useNavigate()
  const notify = useNotify()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<SaveErrorInfo>()
  const { values, bind, toFormData } = useFields({ eb_id: '', rfid_token_hex: '', rfid_token_comment: 'PRIMARY' })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    try {
      await apiPost('/api/dooraccess/tokens', toFormData())
      notify('success', `RFID token ${values.rfid_token_hex.trim().toUpperCase()} added`)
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
            description="Enter the Electric Badger slot ID, the RFID token's hex value and any comments about the token."
          >
            Add a new RFID token
          </Header>
        }
        errorText={error && <SaveError error={error} />}
        actions={<FormActions saving={saving} cancelHref="/admin/dooraccess" />}
      >
        <Container>
          <SpaceBetween size="l">
            <TextField
              label="EB ID"
              info={<InfoLink topic="token-terms" ariaLabel="Help: EB ID" />}
              field={bind('eb_id')}
            />
            <TextField label="RFID token (hex)" field={bind('rfid_token_hex')} />
            <TextField label="Token comment" field={bind('rfid_token_comment')} />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  )
}
