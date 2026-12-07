import Box from '@cloudscape-design/components/box'
import Button from '@cloudscape-design/components/button'
import Container from '@cloudscape-design/components/container'
import Form from '@cloudscape-design/components/form'
import Header from '@cloudscape-design/components/header'
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs'
import Modal from '@cloudscape-design/components/modal'
import SpaceBetween from '@cloudscape-design/components/space-between'
import { type FormEvent, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { FormActions, SelectField, TextField } from '@/components/fields'
import { useNotify } from '@/lib/flash'
import { Loaded, Mono, SaveError } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { apiPost, saveError, type SaveErrorInfo } from '@/lib/api'
import { text } from '@/lib/format'
import type { RfidToken } from '@/lib/types'
import { useApi } from '@/lib/use-api'
import { pick, useFields } from '@/lib/use-fields'

const EB_STATUSES = ['ACTIVE', 'INACTIVE']
const TOKEN_STATUSES = ['ASSIGNED', 'LOST', 'BROKEN']

function TokenForm({ token: t, apiPath }: { token: RfidToken; apiPath: string }) {
  const navigate = useNavigate()
  const notify = useNotify()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<SaveErrorInfo>()
  const [confirmTransfer, setConfirmTransfer] = useState(false)
  const { bind, toFormData } = useFields({
    // update_rfid_token_attributes() reads these from the form; "None" means no EB ID
    rfid_token_hex: t.rfid_token_hex,
    eb_id: t.eb_id === null ? 'None' : String(t.eb_id),
    eb_status: pick(t.eb_status, EB_STATUSES),
    system_status: pick(t.status, TOKEN_STATUSES),
    rfid_token_comment: text(t.rfid_token_comment),
  })

  async function run(action: () => Promise<unknown>, done: string) {
    setSaving(true)
    setError(undefined)
    try {
      await action()
      notify('success', done)
      navigate('/admin/dooraccess')
    } catch (err) {
      setError(saveError(err))
      setSaving(false)
      setConfirmTransfer(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const data = toFormData()
    run(() => apiPost(apiPath, data), `RFID token ${t.rfid_token_hex} updated`)
  }

  return (
    <form onSubmit={onSubmit}>
      <Form
        header={
          <Header
            variant="h1" info={<InfoLink />}
            description="Transfer token detaches the token from its member and returns it to the pool of tokens available for reassignment."
          >
            Manage RFID token {t.rfid_token_hex}
          </Header>
        }
        errorText={error && <SaveError error={error} />}
        actions={
          <FormActions saving={saving} cancelHref="/admin/dooraccess">
            <Button formAction="none" disabled={saving} onClick={() => setConfirmTransfer(true)}>
              Transfer token
            </Button>
          </FormActions>
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Token</Header>}>
            <KeyValuePairs
              columns={4}
              items={[
                { label: 'RFID token (hex)', value: <Mono>{t.rfid_token_hex}</Mono> },
                { label: 'EB ID', value: text(t.eb_id) || 'None' },
                { label: 'Created on', value: t.created_on },
                { label: 'Last updated', value: t.changed_on },
              ]}
            />
          </Container>
          <Container header={<Header variant="h2">Status</Header>}>
            <SpaceBetween size="l">
              <SelectField
                label="EB status"
                info={<InfoLink topic="token-terms" ariaLabel="Help: EB status" />}
                field={bind('eb_status')}
                options={EB_STATUSES}
              />
              <SelectField
                label="Token status"
                info={<InfoLink topic="token-terms" ariaLabel="Help: token status" />}
                field={bind('system_status')}
                options={TOKEN_STATUSES}
              />
              <TextField label="Token comment" field={bind('rfid_token_comment')} />
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>

      <Modal
        visible={confirmTransfer}
        onDismiss={() => !saving && setConfirmTransfer(false)}
        header={`Transfer token ${t.rfid_token_hex}?`}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" disabled={saving} onClick={() => setConfirmTransfer(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={saving}
                onClick={() =>
                  run(
                    () => apiPost('/api/dooraccess/unassign', { eb_id: text(t.eb_id) }),
                    `RFID token ${t.rfid_token_hex} transferred`,
                  )
                }
              >
                Transfer token
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        This detaches the token from its member and returns it to the unassigned pool.
      </Modal>
    </form>
  )
}

export function DoorAccessTokenPage() {
  const [params] = useSearchParams()
  const hex = params.get('rfid_token_hex') ?? ''
  const apiPath = `/api/dooraccess/tokens/${encodeURIComponent(hex)}`
  const state = useApi<RfidToken>(apiPath)
  return <Loaded state={state}>{(t) => <TokenForm token={t} apiPath={apiPath} />}</Loaded>
}
