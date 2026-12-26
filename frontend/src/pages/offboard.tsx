import Alert from '@cloudscape-design/components/alert'
import Box from '@cloudscape-design/components/box'
import Button from '@cloudscape-design/components/button'
import Checkbox from '@cloudscape-design/components/checkbox'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import Modal from '@cloudscape-design/components/modal'
import SpaceBetween from '@cloudscape-design/components/space-between'
import StatusIndicator from '@cloudscape-design/components/status-indicator'
import Table from '@cloudscape-design/components/table'
import { useState } from 'react'

import { type Column, DataTable } from '@/components/data-table'
import { useNotify } from '@/lib/flash'
import { ExternalLink } from '@/components/links'
import { CacheRebuilt, Loaded, Mono } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { apiPost, errorMessage } from '@/lib/api'
import { stripeCustomerUrl, text } from '@/lib/format'
import type { OffboardMember, OffboardResult } from '@/lib/types'
import { useApi } from '@/lib/use-api'

type OffboardData = { members: OffboardMember[]; stripe_cache_rebuild: string | null }

function OffboardResultView({ result, onBack }: { result: OffboardResult; onBack: () => void }) {
  const needsAttention = result.results.some((r) => !r.ok)
  return (
    <ContentLayout header={<Header variant="h1" info={<InfoLink />}>Offboarded {result.member.full_name}</Header>}>
      <SpaceBetween size="l">
        {needsAttention && <Alert type="warning">Some steps need finishing by hand. See below.</Alert>}
        <Table
          variant="container"
          wrapLines
          items={result.results}
          trackBy="step"
          header={<Header variant="h2">Steps</Header>}
          columnDefinitions={[
            { id: 'step', header: 'Step', cell: (r) => r.step },
            {
              id: 'result',
              header: 'Result',
              cell: (r) =>
                r.ok ? (
                  <StatusIndicator type="success">Done</StatusIndicator>
                ) : (
                  <StatusIndicator type="warning">Needs attention</StatusIndicator>
                ),
            },
            { id: 'detail', header: 'Details', cell: (r) => r.detail },
          ]}
        />
        <Button variant="primary" onClick={onBack}>
          Back to offboarding
        </Button>
      </SpaceBetween>
    </ContentLayout>
  )
}

export function OffboardPage() {
  const state = useApi<OffboardData>('/api/offboard')
  const notify = useNotify()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<OffboardResult>()
  // The member whose confirmation dialog is open
  const [confirming, setConfirming] = useState<OffboardMember>()
  // Members whose cards were confirmed removed from the door controller
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  // Members confirmed removed from the VCarve Pro member list
  const [vcarveRemoved, setVcarveRemoved] = useState<Set<string>>(new Set())

  const needsControllerConfirm = (m: OffboardMember) => m.rfid_tokens.length > 0

  const toggle = (set: typeof setRemoved, id: string, on: boolean) =>
    set((s) => {
      const next = new Set(s)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  async function offboard(m: OffboardMember) {
    setBusy(true)
    try {
      const data: Record<string, string> = {}
      if (needsControllerConfirm(m)) data.controller_confirmed = 'yes'
      if (m.has_vcarve) data.vcarve_confirmed = 'yes'
      setResult(await apiPost<OffboardResult>(`/api/offboard/${encodeURIComponent(m.stripe_id)}`, data))
      window.scrollTo({ top: 0 })
    } catch (err) {
      notify('error', `Couldn't offboard ${m.full_name ?? m.stripe_id}: ${errorMessage(err)}`)
      state.reload()
    } finally {
      setBusy(false)
      setConfirming(undefined)
    }
  }

  if (result) {
    return (
      <OffboardResultView
        result={result}
        onBack={() => {
          setResult(undefined)
          setRemoved(new Set())
          setVcarveRemoved(new Set())
          state.reload()
        }}
      />
    )
  }

  const columns: Column<OffboardMember>[] = [
    {
      id: 'name',
      header: 'Full name',
      cell: (m) => <ExternalLink href={stripeCustomerUrl(m.stripe_id)}>{m.full_name}</ExternalLink>,
      sortingField: 'full_name',
    },
    { id: 'status', header: 'Status', cell: (m) => `${m.member_status} / ${m.is_vetted}` },
    {
      id: 'tokens',
      header: 'RFID token(s)',
      cell: (m) =>
        m.rfid_tokens.length === 0 ? (
          'None'
        ) : (
          <SpaceBetween size="xxs">
            {m.rfid_tokens.map((t) => (
              <div key={t.rfid_token_hex}>
                <Mono>{t.rfid_token_hex}</Mono> (EB ID {t.eb_id}, {t.eb_status})
              </div>
            ))}
          </SpaceBetween>
        ),
    },
    { id: 'discord', header: 'Discord', cell: (m) => text(m.discord_username) },
    { id: 'vcarve', header: 'VCarve Pro', cell: (m) => (m.has_vcarve ? 'License seat' : 'None') },
    { id: 'changed', header: 'Record last modified', cell: (m) => text(m.changed_on), sortingField: 'changed_on' },
    {
      id: 'offboard',
      header: 'Offboard',
      cell: (m) => {
        const confirmed =
          (!needsControllerConfirm(m) || removed.has(m.stripe_id)) &&
          (!m.has_vcarve || vcarveRemoved.has(m.stripe_id))
        return (
          <SpaceBetween size="xs">
            {needsControllerConfirm(m) && (
              <Checkbox
                checked={removed.has(m.stripe_id)}
                onChange={({ detail }) => toggle(setRemoved, m.stripe_id, detail.checked)}
              >
                Card(s) removed from door controller
              </Checkbox>
            )}
            {m.has_vcarve && (
              <Checkbox
                checked={vcarveRemoved.has(m.stripe_id)}
                onChange={({ detail }) => toggle(setVcarveRemoved, m.stripe_id, detail.checked)}
              >
                Removed from VCarve Pro member list
              </Checkbox>
            )}
            <Button disabled={busy || !confirmed} onClick={() => setConfirming(m)}>
              Offboard
            </Button>
          </SpaceBetween>
        )
      },
    },
  ]

  return (
    <ContentLayout header={<Header variant="h1" info={<InfoLink />}>Offboard cancelled members</Header>}>
      <SpaceBetween size="l">
        <Alert type="info">
          These members no longer have a Stripe subscription but still have access to the shop. Offboarding a member
          sets them to Inactive / Not Vetted, sets their RFID token(s) to Inactive and clears the EB ID (the member
          keeps the token), removes their VCarve Pro License badge, and removes their Paid and Vetted Discord roles.
        </Alert>
        <Alert type="warning" header="Do these by hand first">
          Remove their RFID tokens from the door controller, and take members with a VCarve Pro license seat off the
          VCarve Pro member list. Members can only be offboarded once you've confirmed both.
        </Alert>

        <Loaded state={state}>
          {({ members, stripe_cache_rebuild }) => (
            <DataTable
              items={members}
              columns={columns}
              title={`${members.length} member(s) need offboarding`}
              description={<CacheRebuilt value={stripe_cache_rebuild} />}
              trackBy="stripe_id"
              empty="No members currently need offboarding"
              hideCounter
            />
          )}
        </Loaded>
      </SpaceBetween>

      <Modal
        visible={confirming !== undefined}
        onDismiss={() => !busy && setConfirming(undefined)}
        header={`Offboard ${confirming?.full_name ?? ''}?`}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" disabled={busy} onClick={() => setConfirming(undefined)}>
                Cancel
              </Button>
              <Button variant="primary" loading={busy} onClick={() => confirming && offboard(confirming)}>
                Offboard
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        They'll be set to Inactive / Not Vetted, their tokens deactivated
        {confirming?.has_vcarve ? ', their VCarve Pro License badge removed' : ''} and their Discord roles removed.
      </Modal>
    </ContentLayout>
  )
}
