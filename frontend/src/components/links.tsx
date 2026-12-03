import Button, { type ButtonProps } from '@cloudscape-design/components/button'
import Link, { type LinkProps } from '@cloudscape-design/components/link'

import { useFollow } from '@/lib/router'

// A link to another page of this app
export function RouterLink(props: Omit<LinkProps, 'onFollow'> & { href: string }) {
  const onFollow = useFollow()
  return <Link {...props} onFollow={onFollow} />
}

// A button that goes to another page of this app
export function RouterButton(props: Omit<ButtonProps, 'onFollow'> & { href: string }) {
  const onFollow = useFollow()
  return <Button {...props} onFollow={onFollow} />
}

// Stripe, PDFs and other pages outside the app open in a new tab
export function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} external target="_blank">
      {children}
    </Link>
  )
}
