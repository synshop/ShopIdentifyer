import Alert from '@cloudscape-design/components/alert'
import Badge from '@cloudscape-design/components/badge'
import Box from '@cloudscape-design/components/box'
import ColumnLayout from '@cloudscape-design/components/column-layout'
import Container from '@cloudscape-design/components/container'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs'
import SpaceBetween from '@cloudscape-design/components/space-between'
import StatusIndicator from '@cloudscape-design/components/status-indicator'
import { useParams } from 'react-router'

import { type Column, DataTable } from '@/components/data-table'
import { ExternalLink, RouterButton, RouterLink } from '@/components/links'
import { Loaded } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { stripeSubscriptionUrl, text, tokenManageUrl, upper } from '@/lib/format'
import type { Member, SwipeHistory } from '@/lib/types'
import { useApi } from '@/lib/use-api'

type MemberData = { member: Member; swipes: SwipeHistory | null; readonly: boolean }

type SwipeRow = { key: string; label: string; swipes: number; days: number }

const swipeColumns = (label: string): Column<SwipeRow>[] => [
  { id: 'label', header: label, cell: (r) => r.label },
  { id: 'swipes', header: 'Door swipes', cell: (r) => r.swipes },
  { id: 'days', header: 'Days visited', cell: (r) => r.days },
]

function PaymentStatus({ m }: { m: Member }) {
  const status = upper(m.last_payment_status)
  if (m.subscription_status === 'Delinquent') return <StatusIndicator type="error">{status}</StatusIndicator>
  if (status === 'SUCCEEDED') return <StatusIndicator type="success">{status}</StatusIndicator>
  return <>{status}</>
}

export function ShowMemberPage() {
  const { stripeId = '' } = useParams()
  const id = encodeURIComponent(stripeId)
  const state = useApi<MemberData>(`/api/members/${id}`)

  return (
    <Loaded state={state}>
      {({ member: m, swipes, readonly }) => (
        <ContentLayout
          header={
            <Header
              variant="h1" info={<InfoLink />}
              description={text(m.email)}
              actions={
                !readonly && (
                  <RouterButton href={`/member/${id}/edit`} iconName="edit">
                    Edit member
                  </RouterButton>
                )
              }
            >
              {m.full_name}{' '}
              <Badge color={m.member_status === 'ACTIVE' ? 'green' : 'grey'}>{m.member_status}</Badge>{' '}
              <Badge color={m.is_vetted === 'VETTED' ? 'blue' : 'grey'}>{m.is_vetted}</Badge>
            </Header>
          }
        >
          <title>{`SYN Shop Admin Interface - ${text(m.full_name)}`}</title>
          <SpaceBetween size="l">
            {readonly && (
              <Alert type="info">
                This member has no Stripe subscription, so their record is read-only until they resubscribe.
              </Alert>
            )}

            <Container header={<Header variant="h2">Membership information</Header>}>
              <ColumnLayout columns={2}>
                <img
                  src={`/member/${id}/files/photo.jpg`}
                  alt={`Badge photo of ${text(m.full_name)}`}
                  style={{ width: '100%', maxWidth: 304, aspectRatio: '304 / 236', objectFit: 'cover', borderRadius: 8 }}
                />
                <KeyValuePairs
                  columns={2}
                  items={[
                    { label: 'Membership status', value: m.member_status },
                    { label: 'Vetted status', value: m.is_vetted },
                    {
                      label: 'Subscription plan',
                      // Members without a subscription have "NA" or no id, so nothing to link to
                      value: m.stripe_subscription_id?.startsWith('sub_') ? (
                        <ExternalLink href={stripeSubscriptionUrl(m.stripe_subscription_id)}>
                          {text(m.stripe_plan)}
                        </ExternalLink>
                      ) : (
                        text(m.stripe_plan)
                      ),
                    },
                    { label: 'Payment status', value: <PaymentStatus m={m} /> },
                    { label: 'Contact #', value: text(m.mobile) },
                    { label: 'Kiosk username', value: m.kiosk_username },
                    {
                      label: 'RFID tokens',
                      // The API sends them as one comma-separated string; each links to its Manage page
                      value: (
                        <SpaceBetween direction="horizontal" size="xs">
                          {m.rfid_tokens
                            .split(',')
                            .map((hex) => hex.trim())
                            .filter(Boolean)
                            .map((hex) => (
                              <RouterLink key={hex} href={tokenManageUrl(hex)}>
                                {hex.toUpperCase()}
                              </RouterLink>
                            ))}
                        </SpaceBetween>
                      ),
                    },
                  ]}
                />
              </ColumnLayout>
            </Container>

            <Container header={<Header variant="h2">Badges</Header>}>
              {m.badges.length === 0 ? (
                <Box color="text-status-inactive">No badges</Box>
              ) : (
                <SpaceBetween direction="horizontal" size="xs">
                  {m.badges.map((b) => (
                    <Badge key={b.badge_id} color="blue">
                      {b.name}
                    </Badge>
                  ))}
                </SpaceBetween>
              )}
            </Container>

            <ColumnLayout columns={3}>
              <Container header={<Header variant="h2">Emergency contact</Header>} fitHeight>
                <KeyValuePairs
                  items={[
                    { label: 'Contact name', value: text(m.emergency_contact_name) },
                    { label: 'Contact #', value: text(m.emergency_contact_mobile) },
                  ]}
                />
              </Container>

              <Container header={<Header variant="h2">Liability waiver</Header>} fitHeight>
                {m.waiver_signed_at ? (
                  <KeyValuePairs
                    columns={2}
                    items={[
                      { label: 'Signed by', value: text(m.waiver_signed_name) },
                      { label: 'Signed at', value: m.waiver_signed_at },
                      { label: 'Waiver version', value: text(m.waiver_version) },
                      { label: 'E-sign consent', value: text(m.waiver_esign_consent) },
                    ]}
                  />
                ) : (
                  <StatusIndicator type="warning">No waiver on file</StatusIndicator>
                )}
              </Container>

              <Container header={<Header variant="h2">Attachments</Header>} fitHeight>
                <KeyValuePairs
                  items={[
                    {
                      label: 'Signed Vetted Membership Form',
                      value: m.has_vetting_doc ? (
                        <ExternalLink href={`/member/${id}/files/Vetted_Membership_Form.pdf`}>
                          Vetted_Membership_Form.pdf
                        </ExternalLink>
                      ) : (
                        <Box color="text-status-inactive">No form on file</Box>
                      ),
                    },
                  ]}
                />
              </Container>
            </ColumnLayout>

            {swipes && (
              <Container
                header={
                  <Header
                    variant="h2"
                    description="Granted door swipes. Days visited counts each day once, however many times they swiped."
                  >
                    Door swipes
                  </Header>
                }
              >
                <ColumnLayout columns={2}>
                  <DataTable
                    items={swipes.months.map((r) => ({ key: r.month, label: r.month, swipes: r.swipes, days: r.days_visited }))}
                    columns={swipeColumns('Month')}
                    title={`${swipes.year} by month`}
                    headerVariant="h3"
                    trackBy="key"
                    empty="No door swipes yet"
                    hideCounter
                  />
                  <DataTable
                    items={swipes.years.map((r) => ({ key: String(r.year), label: String(r.year), swipes: r.swipes, days: r.days_visited }))}
                    columns={swipeColumns('Year')}
                    title="By year"
                    headerVariant="h3"
                    trackBy="key"
                    empty="No door swipes yet"
                    hideCounter
                  />
                </ColumnLayout>
              </Container>
            )}
          </SpaceBetween>
        </ContentLayout>
      )}
    </Loaded>
  )
}
