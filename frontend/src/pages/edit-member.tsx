import Box from '@cloudscape-design/components/box'
import Checkbox from '@cloudscape-design/components/checkbox'
import Container from '@cloudscape-design/components/container'
import FileUpload from '@cloudscape-design/components/file-upload'
import Form from '@cloudscape-design/components/form'
import FormField from '@cloudscape-design/components/form-field'
import Header from '@cloudscape-design/components/header'
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs'
import Link from '@cloudscape-design/components/link'
import SpaceBetween from '@cloudscape-design/components/space-between'
import { type FormEvent, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'

import { FormActions, SelectField, TextField } from '@/components/fields'
import { useNotify } from '@/lib/flash'
import { ExternalLink } from '@/components/links'
import { Loaded, Mono, SaveError } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { apiPost, saveError, type SaveErrorInfo } from '@/lib/api'
import { text } from '@/lib/format'
import type { Badge, Member } from '@/lib/types'
import { useApi } from '@/lib/use-api'
import { pick, useFields } from '@/lib/use-fields'

const MEMBER_STATUSES = ['ACTIVE', 'INACTIVE']
const VETTED_STATUSES = ['VETTED', 'NOT VETTED']

function EditMemberForm({ member: m, allBadges, apiPath }: { member: Member; allBadges: Badge[]; apiPath: string }) {
  const id = encodeURIComponent(m.stripe_id)
  const navigate = useNavigate()
  const notify = useNotify()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<SaveErrorInfo>()
  const [vettingDoc, setVettingDoc] = useState<File[]>([])
  const [badgeIds, setBadgeIds] = useState(() => new Set(m.badges.map((b) => b.badge_id)))
  const awarded = new Map(m.badges.map((b) => [b.badge_id, b]))

  function toggleBadge(badgeId: number, checked: boolean) {
    setBadgeIds((ids) => {
      const next = new Set(ids)
      if (checked) next.add(badgeId)
      else next.delete(badgeId)
      return next
    })
  }
  const { bind, toFormData } = useFields({
    // update_member() reads these from the form
    stripe_id: m.stripe_id,
    discord_username: m.discord_username,
    member_status: pick(m.member_status, MEMBER_STATUSES),
    is_vetted: pick(m.is_vetted, VETTED_STATUSES),
    locker_num: text(m.locker_num),
    led_color: text(m.led_color),
    mobile: text(m.mobile),
    emergency_contact_name: text(m.emergency_contact_name),
    emergency_contact_mobile: text(m.emergency_contact_mobile),
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    const data = toFormData()
    if (vettingDoc.length > 0) data.append('vetting_doc', vettingDoc[0])
    data.append('badge_ids', [...badgeIds].join(','))
    try {
      await apiPost(apiPath, data)
      notify('success', `${m.full_name ?? m.stripe_id} has been updated`)
      navigate(`/member/${id}`)
    } catch (err) {
      setError(saveError(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <title>SYN Shop Member - Edit member</title>
      <Form
        header={<Header variant="h1" info={<InfoLink />}>Edit {m.full_name}</Header>}
        errorText={error && <SaveError error={error} />}
        actions={<FormActions saving={saving} cancelHref={`/member/${id}`} />}
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description={
                  <>
                    Members manage these at{' '}
                    <Link href="https://membership.synshop.org" external target="_blank">
                      membership.synshop.org
                    </Link>
                    . See a board member if you have any questions.
                  </>
                }
              >
                Managed by the member
              </Header>
            }
          >
            <KeyValuePairs
              columns={4}
              items={[
                { label: 'Created on', value: text(m.created_on) },
                { label: 'Last updated', value: text(m.changed_on) },
                { label: 'Stripe payment plan', value: text(m.stripe_plan) },
                { label: 'Stripe email', value: text(m.stripe_email) },
                { label: 'Full name', value: text(m.full_name) },
                { label: 'Discord username', value: m.discord_username },
                { label: 'Kiosk username', value: m.kiosk_username },
                { label: 'RFID tokens', value: <Mono>{m.rfid_tokens}</Mono> },
              ]}
            />
          </Container>

          <Container header={<Header variant="h2">Membership</Header>}>
            <SpaceBetween size="l">
              <SelectField label="Member status" field={bind('member_status')} options={MEMBER_STATUSES} />
              <SelectField
                label="Vetted status"
                info={<InfoLink topic="vetting" ariaLabel="Help: vetted status" />}
                field={bind('is_vetted')}
                options={VETTED_STATUSES}
              />
              <FormField
                label="Vetting document"
                description={
                  m.has_vetting_doc ? (
                    <>
                      A signed document is on file (
                      <ExternalLink href={`/member/${id}/files/Vetted_Membership_Form.pdf`}>view</ExternalLink>).
                      Choosing a new file replaces it.
                    </>
                  ) : (
                    'No signed document on file.'
                  )
                }
              >
                <FileUpload
                  value={vettingDoc}
                  onChange={({ detail }) => setVettingDoc(detail.value)}
                  accept="application/pdf"
                  constraintText="PDF only, up to 10MB."
                  showFileSize
                  i18nStrings={{
                    uploadButtonText: () => 'Choose PDF',
                    dropzoneText: () => 'Drop PDF to upload',
                    removeFileAriaLabel: () => 'Remove file',
                    errorIconAriaLabel: 'Error',
                  }}
                />
              </FormField>
            </SpaceBetween>
          </Container>

          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="badges" ariaLabel="Help: badges" />}
                description="Licenses, Mentor badges and tool certifications."
              >
                Badges
              </Header>
            }
          >
            {allBadges.length === 0 ? (
              <Box color="text-status-inactive">No badge types have been set up.</Box>
            ) : (
              <SpaceBetween size="s">
                {allBadges.map((b) => {
                  const held = awarded.get(b.badge_id)
                  const description = [
                    text(b.description),
                    held && `Given ${text(held.awarded_on).slice(0, 10)}${held.awarded_by ? ` by ${held.awarded_by}` : ''}`,
                  ]
                    .filter(Boolean)
                    .join('. ')
                  return (
                    <Checkbox
                      key={b.badge_id}
                      checked={badgeIds.has(b.badge_id)}
                      onChange={({ detail }) => toggleBadge(b.badge_id, detail.checked)}
                      description={description}
                    >
                      {b.name}
                    </Checkbox>
                  )
                })}
              </SpaceBetween>
            )}
          </Container>

          <Container header={<Header variant="h2">Contact and locker</Header>}>
            <SpaceBetween size="l">
              <TextField label="Locker #" field={bind('locker_num')} />
              <TextField label="LED color" field={bind('led_color')} />
              <TextField label="Cell #" field={bind('mobile')} />
              <TextField label="Emergency contact" field={bind('emergency_contact_name')} />
              <TextField label="Emergency cell #" field={bind('emergency_contact_mobile')} />
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  )
}

export function EditMemberPage() {
  const { stripeId = '' } = useParams()
  const apiPath = `/api/members/${encodeURIComponent(stripeId)}`
  const state = useApi<{ member: Member; readonly: boolean; all_badges: Badge[] }>(apiPath)

  return (
    <Loaded state={state}>
      {({ member, readonly, all_badges }) =>
        // Members without a subscription can't be edited; show their record instead
        readonly ? (
          <Navigate to={`/member/${encodeURIComponent(stripeId)}`} replace />
        ) : (
          <EditMemberForm member={member} allBadges={all_badges} apiPath={apiPath} />
        )
      }
    </Loaded>
  )
}
