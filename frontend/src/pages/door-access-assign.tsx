import Alert from '@cloudscape-design/components/alert'
import Button from '@cloudscape-design/components/button'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { type Column, DataTable } from '@/components/data-table'
import { useNotify } from '@/lib/flash'
import { Loaded } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { apiPost, errorMessage } from '@/lib/api'
import type { AssignableMember } from '@/lib/types'
import { useApi } from '@/lib/use-api'

export function DoorAccessAssignPage() {
  const [params] = useSearchParams()
  const ebId = params.get('eb_id') ?? ''
  const hex = params.get('rfid_token_hex') ?? ''
  const state = useApi<AssignableMember[]>('/api/dooraccess/assignable-members')
  const navigate = useNavigate()
  const notify = useNotify()
  const [saving, setSaving] = useState<string>()
  const [error, setError] = useState<string>()

  async function assign(m: AssignableMember) {
    setSaving(m.stripe_id)
    setError(undefined)
    try {
      await apiPost('/api/dooraccess/assign', { eb_id: ebId, stripe_id: m.stripe_id })
      notify('success', `Token ${hex} assigned to ${m.full_name ?? m.stripe_id}`)
      navigate('/admin/dooraccess')
    } catch (err) {
      setError(errorMessage(err))
      setSaving(undefined)
    }
  }

  const columns: Column<AssignableMember>[] = [
    { id: 'name', header: 'Name', cell: (m) => m.full_name ?? '', sortingField: 'full_name' },
    { id: 'email', header: 'Email', cell: (m) => m.email ?? '', sortingField: 'email' },
    {
      id: 'action',
      header: 'Action',
      cell: (m) => (
        <Button disabled={saving !== undefined} loading={saving === m.stripe_id} onClick={() => assign(m)}>
          Assign
        </Button>
      ),
    },
  ]

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink />} description="Members must be active and VETTED to show up here.">
          Assign token {hex}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <Alert type="error" header="Couldn't assign the token">
            {error}
          </Alert>
        )}
        <Loaded state={state}>
          {(members) => (
            <DataTable
              items={members}
              columns={columns}
              title="Choose a member"
              trackBy="stripe_id"
              empty="No active, vetted members"
              filterPlaceholder="Search members"
              defaultSort={{ column: columns[0] }}
            />
          )}
        </Loaded>
      </SpaceBetween>
    </ContentLayout>
  )
}
