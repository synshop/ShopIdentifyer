import AppLayout from '@cloudscape-design/components/app-layout'
import BreadcrumbGroup, { type BreadcrumbGroupProps } from '@cloudscape-design/components/breadcrumb-group'
import SideNavigation, { type SideNavigationProps } from '@cloudscape-design/components/side-navigation'
import TopNavigation, { type TopNavigationProps } from '@cloudscape-design/components/top-navigation'
import { Mode } from '@cloudscape-design/global-styles'
import { useMemo, useState } from 'react'
import { matchPath, Outlet, useLocation, useNavigate } from 'react-router'

import { Flashes } from '@/components/flash'
import { HelpContext } from '@/help/help-context'
import { TopicHelpPanel } from '@/help/help-panel'
import { pageTopics, type TopicId } from '@/help/topics'
import { useFollow } from '@/lib/router'
import { useApi } from '@/lib/use-api'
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
  { type: 'link', text: 'User guide', href: '/help' },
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
  { path: '/admin/reports/busiest-times', text: 'Busiest days and hours', parent: '/admin/reports' },
  { path: '/admin/reports/admin-activity', text: 'Admin activity', parent: '/admin/reports' },
  { path: '/help', text: 'User guide', parent: '/admin' },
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
  // Flask shows admin pages only to logged-in admins and "/" only to logged-out
  // visitors. The User guide (/help) is open to both, so ask the server which.
  const session = useApi<{ logged_in: boolean }>('/api/session')
  const loggedIn = pathname === '/' ? false : pathname === '/help' ? session.data?.logged_in === true : true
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
  const dark = mode === Mode.Dark
  const modeLabel = dark ? 'Dark mode on. Turn off' : 'Dark mode off. Turn on'
  // A switch drawn as the utility's icon: top navigation utilities can only be
  // buttons or menus, so a real Toggle can't go here. The knob sits right and
  // filled when dark mode is on. The <title> gives it a native hover tooltip.
  const modeSwitch = (
    <svg viewBox="0 0 28 16" focusable="false" className="mode-switch" style={{ width: 28 }}>
      <title>{modeLabel}</title>
      <rect x="1" y="2" width="26" height="12" rx="6" />
      <circle cx={dark ? 20 : 8} cy="8" r="3.5" className={dark ? 'filled' : undefined} />
    </svg>
  )

  const utilities: TopNavigationProps.Utility[] = [
    // The landing page links to the guide from its Help section instead
    ...(pathname === '/' ? [] : [{ type: 'button' as const, text: 'User guide', href: '/help', onFollow }]),
    // Logged-out visitors don't get the toggle, but a saved mode still applies
    // to their pages (main.tsx applies it before rendering)
    ...(loggedIn
      ? [
          { type: 'button' as const, text: 'Dark mode', iconSvg: modeSwitch, ariaLabel: modeLabel, onClick: toggleMode },
          { type: 'button' as const, text: 'Log out', href: '/logout', iconName: 'unlocked' as const },
        ]
      : [{ type: 'button' as const, text: 'Log in', href: '/login', iconName: 'user-profile' as const }]),
  ]

  return (
    <HelpContext.Provider value={help}>
      <div id="top-nav" style={{ position: 'sticky', top: 0, zIndex: 1002 }}>
        <TopNavigation
          identity={{
            href: loggedIn ? '/admin' : '/',
            title: 'SYN Shop Identity Management',
            logo: { src: '/static/images/syn_shop_badge_logo.png', alt: 'SYN Shop logo' },
            onFollow,
          }}
          utilities={utilities}
        />
      </div>
      <AppLayout
        headerSelector="#top-nav"
        toolsOpen={helpOpen}
        onToolsChange={({ detail }) => setHelpOpen(detail.open)}
        tools={
          <TopicHelpPanel
            topic={helpTopic}
            onTopic={(topic) => setChosenTopic({ pathname, topic })}
            onOpenGuide={(topic) => {
              // The guide shows the same text, so the panel would only repeat it
              setHelpOpen(false)
              navigate(`/help#${topic}`)
            }}
          />
        }
        ariaLabels={{ tools: 'Help', toolsToggle: 'Open help', toolsClose: 'Close help' }}
        navigationHide={!loggedIn}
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
          !loggedIn ? undefined : (
            <BreadcrumbGroup items={breadcrumbs(pathname)} onFollow={onFollow} ariaLabel="Breadcrumbs" />
          )
        }
        notifications={<Flashes />}
        content={<Outlet />}
      />
    </HelpContext.Provider>
  )
}
