import Container from '@cloudscape-design/components/container'
import Form from '@cloudscape-design/components/form'
import Header from '@cloudscape-design/components/header'
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs'
import SpaceBetween from '@cloudscape-design/components/space-between'
import { type FormEvent, useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import { FormActions, SelectField, TextField } from '@/components/fields'
import { useNotify } from '@/lib/flash'
import { Loaded, SaveError } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { apiPost, saveError, type SaveErrorInfo } from '@/lib/api'
import { text } from '@/lib/format'
import type { NewMember } from '@/lib/types'
import { useApi } from '@/lib/use-api'
import { useFields } from '@/lib/use-fields'

function NewMemberForm({ member: m, apiPath }: { member: NewMember; apiPath: string }) {
  const navigate = useNavigate()
  const notify = useNotify()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<SaveErrorInfo>()
  const { bind, toFormData } = useFields({
    stripe_id: m.stripe_id,
    discord_username: m.discord_username ?? '',
    full_name: m.full_name ?? '',
    is_vetted: 'NOT VETTED',
    locker_num: '',
    led_color: '#000000,#000000',
    mobile: '',
    emergency_contact_name: '',
    emergency_contact_mobile: '',
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    try {
      await apiPost(apiPath, toFormData())
      notify('success', `${m.full_name ?? m.stripe_id} has been onboarded`)
      navigate('/admin/onboard')
    } catch (err) {
      setError(saveError(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Form
        header={<Header variant="h1" info={<InfoLink />}>Onboard new member</Header>}
        errorText={error && <SaveError error={error} />}
        actions={<FormActions saving={saving} cancelHref="/admin/onboard" />}
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description="Managed in Stripe. See a board member if you need any of these changed."
              >
                From Stripe
              </Header>
            }
          >
            <KeyValuePairs
              columns={4}
              items={[
                { label: 'Stripe payment plan', value: text(m.subscription_description) },
                { label: 'Stripe email', value: text(m.email) },
                { label: 'Discord username', value: text(m.discord_username) },
                { label: 'Member status', value: 'ACTIVE' },
              ]}
            />
          </Container>
          <Container header={<Header variant="h2">Member details</Header>}>
            <SpaceBetween size="l">
              <TextField label="Full name" field={bind('full_name')} />
              <SelectField
                label="Vetted status"
                info={<InfoLink topic="vetting" ariaLabel="Help: vetted status" />}
                field={bind('is_vetted')}
                options={['NOT VETTED', 'VETTED']}
              />
              <TextField label="Locker #" field={bind('locker_num')} />
              <TextField label="Kiosk LED color" field={bind('led_color')} />
              <TextField label="Cell #" type="text" field={bind('mobile')} />
              <TextField label="Emergency contact" field={bind('emergency_contact_name')} />
              <TextField label="Emergency cell #" field={bind('emergency_contact_mobile')} />
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  )
}

export function NewMemberPage() {
  const { stripeId = '' } = useParams()
  const apiPath = `/api/members/new/${encodeURIComponent(stripeId)}`
  const state = useApi<NewMember>(apiPath)
  return <Loaded state={state}>{(m) => <NewMemberForm member={m} apiPath={apiPath} />}</Loaded>
}
