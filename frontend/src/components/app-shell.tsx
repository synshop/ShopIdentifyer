import AppLayout from '@cloudscape-design/components/app-layout'
import BreadcrumbGroup, { type BreadcrumbGroupProps } from '@cloudscape-design/components/breadcrumb-group'
import SideNavigation, { type SideNavigationProps } from '@cloudscape-design/components/side-navigation'
import TopNavigation from '@cloudscape-design/components/top-navigation'
import { Mode } from '@cloudscape-design/global-styles'
import { useMemo, useState } from 'react'
import { matchPath, Outlet, useLocation, useNavigate } from 'react-router'

import { Flashes } from '@/components/flash'
import { HelpContext } from '@/help/help-context'
import { TopicHelpPanel } from '@/help/help-panel'
import { pageTopics, type TopicId } from '@/help/topics'
import { useFollow } from '@/lib/router'
import { getMode, setMode } from '@/lib/theme'

const navItems: SideNavigationProps.Item[] = [
  { type: 'link', text: 'Dashboard', href: '/admin' },
  { type: 'divider' },
  {
    type: 'section',
    text: 'Members',
    items: [
      { type: 'link', text: 'Onboard', href: '/admin/onboard' },
      { type: 'link', text: 'Offboard', href: '/admin/offboard' },
      { type: 'link', text: 'Reactivate', href: '/admin/reactivate' },
    ],
  },
  {
    type: 'section',
    text: 'Door access',
    items: [
      { type: 'link', text: 'RFID tokens', href: '/admin/dooraccess' },
      { type: 'link', text: 'Event log', href: '/admin/eventlog' },
    ],
  },
  { type: 'link', text: 'Reports', href: '/admin/reports' },
  { type: 'divider' },
  { type: 'link', text: 'Help', href: '/admin/help' },
]

// Breadcrumb trail for each page, by route pattern. Each entry names its parent.
const pages: { path: string; text: string; parent?: string }[] = [
  { path: '/admin', text: 'Dashboard' },
  { path: '/admin/onboard', text: 'Onboard', parent: '/admin' },
  { path: '/admin/offboard', text: 'Offboard', parent: '/admin' },
  { path: '/admin/reactivate', text: 'Reactivate', parent: '/admin' },
  { path: '/admin/dooraccess', text: 'RFID tokens', parent: '/admin' },
  { path: '/admin/dooraccess/assign', text: 'Assign token', parent: '/admin/dooraccess' },
  { path: '/admin/dooraccess/newtoken', text: 'Add token', parent: '/admin/dooraccess' },
  { path: '/admin/dooraccess/newtokens', text: 'Bulk add tokens', parent: '/admin/dooraccess' },
  { path: '/admin/dooraccess/tokenattributes/edit', text: 'Manage token', parent: '/admin/dooraccess' },
  { path: '/admin/eventlog', text: 'Event log', parent: '/admin' },
  { path: '/admin/reports', text: 'Reports', parent: '/admin' },
  { path: '/admin/reports/missing-vetted-membership-form', text: 'Missing vetted membership form', parent: '/admin/reports' },
  { path: '/admin/reports/missing-liability-waiver', text: 'Missing liability waiver', parent: '/admin/reports' },
  { path: '/admin/reports/badges', text: 'Member badges', parent: '/admin/reports' },
  { path: '/admin/help', text: 'User guide', parent: '/admin' },
  { path: '/member/new/:stripeId', text: 'Onboard member', parent: '/admin/onboard' },
  { path: '/member/:stripeId', text: 'Member', parent: '/admin' },
  { path: '/member/:stripeId/edit', text: 'Edit', parent: '/member/:stripeId' },
]

function breadcrumbs(pathname: string): BreadcrumbGroupProps.Item[] {
  const current = pages.find((p) => matchPath(p.path, pathname))
  if (!current) return []
  const stripeId = matchPath(current.path, pathname)?.params.stripeId ?? ''
  const trail: BreadcrumbGroupProps.Item[] = []
  for (let page: (typeof pages)[number] | undefined = current; page; ) {
    // Fill in :stripeId so "Member" links back to the same member
    trail.unshift({ text: page.text, href: page.path.replace(':stripeId', encodeURIComponent(stripeId)) })
    const parent: string | undefined = page.parent
    page = pages.find((p) => p.path === parent)
  }
  return trail
}

// The help topic for a page, shown when the help panel opens
function pageTopic(pathname: string): TopicId {
  return pageTopics.find((p) => matchPath(p.path, pathname))?.topic ?? 'getting-started'
}

// The side nav highlights the section a page belongs to
function activeNavHref(pathname: string): string {
  if (pathname.startsWith('/admin/dooraccess')) return '/admin/dooraccess'
  if (pathname.startsWith('/admin/reports')) return '/admin/reports'
  if (pathname.startsWith('/member/new/')) return '/admin/onboard'
  return pathname
}

export function AppShell() {
  const { pathname } = useLocation()
  const onFollow = useFollow()
  const navigate = useNavigate()
  // The landing page ("/") is the only one visitors see logged out
  const isLanding = pathname === '/'
  // The side nav starts closed on every page load; the menu button opens it
  const [navOpen, setNavOpen] = useState(false)
  const [mode, setModeState] = useState(getMode)

  // Help panel. It opens at the page's topic; Info links and "Learn more" can pick
  // another, which lasts until you go to another page.
  const [helpOpen, setHelpOpen] = useState(false)
  const [chosenTopic, setChosenTopic] = useState<{ pathname: string; topic: TopicId }>()
  const helpTopic = chosenTopic?.pathname === pathname ? chosenTopic.topic : pageTopic(pathname)
  const help = useMemo(
    () => ({
      openHelp: (topic?: TopicId) => {
        setChosenTopic({ pathname, topic: topic ?? pageTopic(pathname) })
        setHelpOpen(true)
      },
    }),
    [pathname],
  )
  const toggleMode = () => {
    const next = mode === Mode.Dark ? Mode.Light : Mode.Dark
    setMode(next)
    setModeState(next)
  }
  const modeLabel = mode === Mode.Dark ? 'Switch to light mode' : 'Switch to dark mode'
  // The <title> gives the icon a native hover tooltip; utilities have no tooltip prop
  const sunIcon = (
    <svg viewBox="0 0 16 16" focusable="false">
      <title>{modeLabel}</title>
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3.05 3.05l1.06 1.06M11.89 11.89l1.06 1.06M3.05 12.95l1.06-1.06M11.89 4.11l1.06-1.06" />
    </svg>
  )
  const moonIcon = (
    <svg viewBox="0 0 16 16" focusable="false">
      <title>{modeLabel}</title>
      <path d="M13.5 10A6 6 0 0 1 6 2.5a6 6 0 1 0 7.5 7.5Z" className="stroke-linejoin-round" />
    </svg>
  )

  return (
    <HelpContext.Provider value={help}>
      <div id="top-nav" style={{ position: 'sticky', top: 0, zIndex: 1002 }}>
        <TopNavigation
          identity={{
            href: isLanding ? '/' : '/admin',
            title: 'SYN Shop Identity Management',
            logo: { src: '/static/images/syn_shop_badge_logo.png', alt: 'SYN Shop logo' },
            onFollow,
          }}
          utilities={[
            {
              type: 'button',
              iconSvg: mode === Mode.Dark ? sunIcon : moonIcon,
              ariaLabel: modeLabel,
              onClick: toggleMode,
            },
            isLanding
              ? { type: 'button', text: 'Log in', href: '/login', iconName: 'user-profile' }
              : { type: 'button', text: 'Log out', href: '/logout', iconName: 'unlocked' },
          ]}
        />
      </div>
      <AppLayout
        headerSelector="#top-nav"
        toolsHide={isLanding}
        toolsOpen={helpOpen}
        onToolsChange={({ detail }) => setHelpOpen(detail.open)}
        tools={
          <TopicHelpPanel
            topic={helpTopic}
            onTopic={(topic) => setChosenTopic({ pathname, topic })}
            onOpenGuide={(topic) => {
              // The guide shows the same text, so the panel would only repeat it
              setHelpOpen(false)
              navigate(`/admin/help#${topic}`)
            }}
          />
        }
        ariaLabels={{ tools: 'Help', toolsToggle: 'Open help', toolsClose: 'Close help' }}
        navigationHide={isLanding}
        navigationOpen={navOpen}
        onNavigationChange={({ detail }) => setNavOpen(detail.open)}
        navigation={
          <SideNavigation
            header={{ text: 'Admin', href: '/admin' }}
            activeHref={activeNavHref(pathname)}
            items={navItems}
            onFollow={onFollow}
          />
        }
        breadcrumbs={
          isLanding ? undefined : (
            <BreadcrumbGroup items={breadcrumbs(pathname)} onFollow={onFollow} ariaLabel="Breadcrumbs" />
          )
        }
        notifications={<Flashes />}
        content={<Outlet />}
      />
    </HelpContext.Provider>
  )
}
