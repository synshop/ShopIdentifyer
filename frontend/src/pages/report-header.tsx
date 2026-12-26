import Header from '@cloudscape-design/components/header'

import { InfoLink } from '@/help/info-link'

// A report page's heading and browser tab title
export function ReportHeader({ name }: { name: string }) {
  return (
    <>
      <title>{`SYN Shop Admin Interface - ${name}`}</title>
      <Header variant="h1" info={<InfoLink />}>{name}</Header>
    </>
  )
}
