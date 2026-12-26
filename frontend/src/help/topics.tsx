import type { ReactNode } from 'react'

import { RouterLink } from '@/components/links'
import { TopicLink } from '@/help/topic-link'

// Online help. Each topic is shown in the help panel (the "Info" links and the
// panel on the right of every admin page) and, in `chapters` order, on the
// User guide page (/help), which anyone can read without logging in. Write topic bodies with plain h3/p/ul/dl/code
// elements: the help panel and the guide page both style those.

export type TopicId =
  | 'getting-started'
  | 'stripe-sync'
  | 'dashboard'
  | 'onboard'
  | 'new-member'
  | 'member'
  | 'edit-member'
  | 'vetting'
  | 'badges'
  | 'discord-roles'
  | 'reactivate'
  | 'offboard'
  | 'door-access'
  | 'token-terms'
  | 'add-token'
  | 'bulk-add-tokens'
  | 'assign-token'
  | 'manage-token'
  | 'event-log'
  | 'reports'
  | 'user-guide'

export type Topic = {
  title: string
  body: ReactNode
  // Shown under "Learn more" in the help panel
  related?: TopicId[]
}

export const topics: Record<TopicId, Topic> = {
  'getting-started': {
    title: 'Getting started',
    body: (
      <>
        <p>
          ShopIdentifyer keeps SYN Shop's member records and door access in one place. It brings together who is paying
          (from Stripe), who has been onboarded and vetted, and which RFID cards open the door.
        </p>
        <h3>Logging in</h3>
        <p>
          <strong>Log in</strong> signs you in with Auth0. You're let in only if your email address is on the admin
          list; otherwise you're sent back to the home page. Ask whoever runs ShopIdentifyer to add you. Sessions last 12
          hours, after which you're returned to the home page to log in again.
        </p>
        <h3>Finding your way around</h3>
        <ul>
          <li>
            The <strong>menu</strong> button (top left) opens the side navigation: Dashboard, Members, Door access,
            Reports and this User guide.
          </li>
          <li>
            <strong>Breadcrumbs</strong> above each page show where you are and link back up.
          </li>
          <li>
            Most tables have a <strong>search box</strong>, sortable columns and pages.
          </li>
          <li>
            The <strong>Dark mode</strong> switch in the top bar turns dark mode on and off. Your choice is remembered
            in this browser.
          </li>
          <li>
            <strong>Info</strong> links next to headings open help for that page or field in this panel. The panel
            follows you from page to page; close it with the <strong>X</strong>.
          </li>
        </ul>
      </>
    ),
    related: ['dashboard', 'stripe-sync', 'user-guide'],
  },

  'stripe-sync': {
    title: 'Where member data comes from',
    body: (
      <>
        <p>
          Members sign up and pay through Stripe. ShopIdentifyer keeps a copy of everyone's Stripe details, the{' '}
          <strong>Stripe cache</strong>, and refreshes it on a schedule. Pages built from it show when it was last
          rebuilt (<strong>Stripe cache rebuilt</strong>).
        </p>
        <h3>What comes from Stripe</h3>
        <ul>
          <li>Full name, email and Discord username</li>
          <li>Subscription plan, subscription status and last payment status</li>
          <li>The signed electronic liability waiver</li>
        </ul>
        <p>
          You can't change these here. Members manage them at{' '}
          <a href="https://membership.synshop.org" target="_blank" rel="noreferrer">
            membership.synshop.org
          </a>
          ; see a board member if something needs fixing.
        </p>
        <h3>What lives only here</h3>
        <p>
          Member status, vetted status, locker, LED color, phone numbers, emergency contact, vetting document, badges and
          RFID tokens.
        </p>
        <h3>Why someone is missing</h3>
        <p>
          A new signup appears on <RouterLink href="/admin/onboard">Onboard</RouterLink> only after the next cache
          rebuild. Members with no Stripe subscription drop out of the cache; their record becomes read-only and they show
          up on <RouterLink href="/admin/offboard">Offboard</RouterLink> if they still have access.
        </p>
      </>
    ),
    related: ['onboard', 'offboard'],
  },

  dashboard: {
    title: 'Dashboard',
    body: (
      <>
        <p>Your starting point after logging in.</p>
        <h3>Members</h3>
        <p>
          Counts of active members, split into vetted and not vetted, plus members on a free plan and members whose last
          payment didn't go through (<strong>Payment issue</strong>).
        </p>
        <h3>What do you want to do?</h3>
        <p>
          Links to each task. The numbers show how many members are waiting to be onboarded, offboarded or reactivated.
        </p>
        <h3>Last 20 door access events</h3>
        <p>
          The latest door swipes. <strong>View event log</strong> shows the full history.
        </p>
        <h3>Active members</h3>
        <p>
          Everyone currently active. Click a name to open the member, or the plan to open their customer page in Stripe.
          Rows with a failed payment are flagged.
        </p>
      </>
    ),
    related: ['onboard', 'offboard', 'reactivate', 'event-log'],
  },

  onboard: {
    title: 'Onboard new members',
    body: (
      <>
        <p>
          Lists people who have signed up in Stripe but don't have a member record here yet. Click a name to onboard
          them.
        </p>
        <ul>
          <li>
            They must have an active plan. Ask them to fix that first.
          </li>
          <li>
            Someone who signed up just now won't be listed until the next Stripe cache rebuild. Check the{' '}
            <strong>Stripe cache rebuilt</strong> time.
          </li>
        </ul>
      </>
    ),
    related: ['new-member', 'stripe-sync'],
  },

  'new-member': {
    title: 'Onboard new member',
    body: (
      <>
        <p>Creates the member's record here.</p>
        <h3>From Stripe</h3>
        <p>Email, plan and payment status, for reference. They can't be changed here.</p>
        <h3>Member details</h3>
        <dl>
          <dt>Full name</dt>
          <dd>Pre-filled from Stripe.</dd>
          <dt>Vetted status</dt>
          <dd>
            Leave <strong>NOT VETTED</strong> unless they've completed vetting. See{' '}
            <TopicLink topic="vetting">Vetted status</TopicLink>.
          </dd>
          <dt>Locker #, Kiosk LED color, Cell #, Emergency contact, Emergency cell #</dt>
          <dd>Optional.</dd>
        </dl>
        <h3>When you save</h3>
        <ul>
          <li>The member is created as Active, with their email and any signed liability waiver copied from Stripe.</li>
          <li>
            If Discord role management is on, they get the Paid Member role, and the Vetted Member role if vetted.
          </li>
        </ul>
        <p>
          Next, give them an RFID token: <TopicLink topic="assign-token">Assign a token</TopicLink>.
        </p>
      </>
    ),
    related: ['vetting', 'discord-roles', 'assign-token'],
  },

  member: {
    title: 'Member details',
    body: (
      <>
        <p>
          Everything about one member. <strong>Edit</strong> changes what's stored here; details from Stripe can't be
          changed.
        </p>
        <dl>
          <dt>Membership information</dt>
          <dd>Status, vetted, plan and payment status, RFID tokens, door access, locker, LED color and Discord name.</dd>
          <dt>Badges</dt>
          <dd>Licenses, mentor badges and certifications, with who gave each one and when.</dd>
          <dt>Emergency contact</dt>
          <dd>Who to call in an emergency.</dd>
          <dt>Liability waiver</dt>
          <dd>The electronic waiver they signed at signup: name, date, version and consent.</dd>
          <dt>Attachments</dt>
          <dd>Their signed Vetted Membership Form, if one is on file, and badge photo.</dd>
          <dt>Door swipes</dt>
          <dd>
            Granted swipes and days visited, per year and month by month this year. A day counts once however many
            times they swiped.
          </dd>
        </dl>
        <h3>Read-only members</h3>
        <p>
          A member with no Stripe subscription can't be edited until they resubscribe. Check{' '}
          <RouterLink href="/admin/offboard">Offboard</RouterLink> if they still have access.
        </p>
      </>
    ),
    related: ['edit-member', 'badges', 'stripe-sync'],
  },

  'edit-member': {
    title: 'Edit member',
    body: (
      <>
        <h3>Managed by the member</h3>
        <p>Name, email, plan and Discord username come from Stripe and can't be changed here.</p>
        <h3>Membership</h3>
        <dl>
          <dt>Member status</dt>
          <dd>
            <strong>ACTIVE</strong> or <strong>INACTIVE</strong>. Set back to Active to{' '}
            <TopicLink topic="reactivate">reactivate</TopicLink> someone.
          </dd>
          <dt>Vetted status</dt>
          <dd>
            See <TopicLink topic="vetting">Vetted status</TopicLink>.
          </dd>
          <dt>Vetting document</dt>
          <dd>
            Upload the signed Vetted Membership Form as a PDF of 10 MB or less. Choosing a file replaces the one on file;
            choosing none leaves it as is.
          </dd>
        </dl>
        <h3>Badges</h3>
        <p>
          Tick the badges they hold. See <TopicLink topic="badges">Badges</TopicLink>.
        </p>
        <h3>Contact and locker</h3>
        <p>Locker #, LED color (for the kiosk), cell number and emergency contact.</p>
        <p>
          If Discord role management is on, saving also updates their Discord roles to match. See{' '}
          <TopicLink topic="discord-roles">Discord roles</TopicLink>.
        </p>
      </>
    ),
    related: ['vetting', 'badges', 'discord-roles'],
  },

  vetting: {
    title: 'Vetted status',
    body: (
      <>
        <p>
          A <strong>VETTED</strong> member has completed SYN Shop's vetting and signed the Vetted Membership Form. Vetted
          status decides:
        </p>
        <ul>
          <li>Whether they can be given an RFID token. Only active, vetted members can.</li>
          <li>Whether they get the Vetted Member role in Discord, when role management is on.</li>
          <li>Whether they appear on the Vetted Member List report.</li>
        </ul>
        <p>
          Attach their signed form on the Edit page. The{' '}
          <RouterLink href="/admin/reports/missing-vetted-membership-form">Missing vetted membership form</RouterLink>{' '}
          report lists vetted members who don't have one on file yet.
        </p>
      </>
    ),
    related: ['edit-member', 'assign-token', 'reports'],
  },

  badges: {
    title: 'Badges',
    body: (
      <>
        <p>
          Badges record skills, certifications and licenses, such as a VCarve Pro license seat, a mentor badge, or sign-off
          for the Danger Room tools.
        </p>
        <h3>Giving or removing a badge</h3>
        <p>
          Open the member, choose <strong>Edit</strong>, and tick or untick badges under <strong>Badges</strong>. New
          badges are recorded as given by you, today. Badges they already hold keep their original details.
        </p>
        <h3>Who holds what</h3>
        <p>
          The <RouterLink href="/admin/reports/badges">Member Badges</RouterLink> report lists the holders of each badge.
          Members keep their badges when offboarded, except the VCarve Pro License badge, which offboarding removes once
          you've confirmed they're off the VCarve Pro member list.
        </p>
        <h3>New badge types</h3>
        <p>There's no screen for this yet. Ask whoever runs ShopIdentifyer to add one to the database.</p>
      </>
    ),
    related: ['edit-member', 'reports'],
  },

  'discord-roles': {
    title: 'Discord roles',
    body: (
      <>
        <p>
          When Discord role management is turned on, ShopIdentifyer keeps two roles in the SYN Shop Discord server up to
          date, using the member's Discord username from Stripe:
        </p>
        <ul>
          <li>
            <strong>Paid Member</strong>: given when they're onboarded or edited, removed when offboarded.
          </li>
          <li>
            <strong>Vetted Member</strong>: given or removed to match their vetted status, and removed when offboarded.
          </li>
        </ul>
        <p>
          When it's turned off, or the member can't be found in Discord, change their roles in Discord by hand. Offboarding
          tells you when that's needed.
        </p>
      </>
    ),
    related: ['offboard', 'vetting'],
  },

  reactivate: {
    title: 'Reactivate members',
    body: (
      <>
        <p>Lists inactive members, in two tables.</p>
        <dl>
          <dt>Need reactivation</dt>
          <dd>
            They have a Stripe subscription again. Click their name, choose <strong>Edit</strong>, set Member status to
            ACTIVE, and update anything else that has changed, such as vetted status. Then give them an RFID token if
            they need one.
          </dd>
          <dt>No subscription</dt>
          <dd>They can't be reactivated until they resubscribe.</dd>
        </dl>
      </>
    ),
    related: ['edit-member', 'assign-token'],
  },

  offboard: {
    title: 'Offboard cancelled members',
    body: (
      <>
        <p>
          Lists members whose Stripe subscription has ended but who can still get in: they're still active, still
          vetted, or still hold a card on the door controller.
        </p>
        <h3>To offboard someone</h3>
        <ol>
          <li>
            If they have RFID tokens, <strong>remove their cards from the door controller first</strong>. This system
            can't do that for you.
          </li>
          <li>
            If they have a VCarve Pro license seat (the <strong>VCarve Pro</strong> column), <strong>remove them from
            the VCarve Pro member list</strong>. That's done by hand too.
          </li>
          <li>
            Tick <strong>Card(s) removed from door controller</strong> and{' '}
            <strong>Removed from VCarve Pro member list</strong> on their row, whichever apply.{' '}
            <strong>Offboard</strong> stays disabled until you do.
          </li>
          <li>
            Click <strong>Offboard</strong> and confirm.
          </li>
        </ol>
        <h3>What offboarding does</h3>
        <ul>
          <li>Sets them to INACTIVE and NOT VETTED.</li>
          <li>
            Sets their tokens to INACTIVE and clears the EB ID. They keep the token, so it stays linked to them for
            history.
          </li>
          <li>Removes their VCarve Pro License badge, freeing the seat in ShopIdentifyer.</li>
          <li>
            Removes their Paid and Vetted Discord roles, if role management is on.
          </li>
        </ul>
        <p>
          The results page marks each step <strong>Done</strong> or <strong>Needs attention</strong>. Finish anything
          that needs attention by hand.
        </p>
        <p>
          A scheduled email also lists members who need offboarding and active members whose payments are past due. Nobody
          is offboarded automatically.
        </p>
      </>
    ),
    related: ['discord-roles', 'token-terms', 'reactivate'],
  },

  'door-access': {
    title: 'RFID token management',
    body: (
      <>
        <p>Every RFID card and fob this system knows about, in three tables.</p>
        <dl>
          <dt>Unassigned RFID tokens</dt>
          <dd>
            Not given to anyone yet. <strong>Assign</strong> gives one to a member. Add new cards with{' '}
            <strong>Add new token</strong> or <strong>Bulk add tokens</strong>.
          </dd>
          <dt>Assigned RFID tokens</dt>
          <dd>
            Members' tokens that are on the door controller. <strong>Manage</strong> changes a token or transfers it.
          </dd>
          <dt>Inactive RFID tokens</dt>
          <dd>Still linked to a member but not on the door controller. Usually the member was offboarded.</dd>
        </dl>
        <p>
          <strong>Changes here don't reach the door controller.</strong> Add, remove or disable the card on the
          controller by hand as well.
        </p>
      </>
    ),
    related: ['token-terms', 'add-token', 'assign-token', 'manage-token'],
  },

  'token-terms': {
    title: 'RFID token terms',
    body: (
      <dl>
        <dt>Token (hex)</dt>
        <dd>
          The card or fob's ID in hexadecimal, such as <code>0A1B2C3D</code>. Each token can only be in the system once.
        </dd>
        <dt>EB ID</dt>
        <dd>
          The card's slot number on Electric Badger, the door controller. Each slot holds one card. A token with no EB ID
          isn't on the controller.
        </dd>
        <dt>EB status</dt>
        <dd>
          <strong>ACTIVE</strong> or <strong>INACTIVE</strong> on the door controller. Setting it to INACTIVE clears the
          EB ID.
        </dd>
        <dt>Token status</dt>
        <dd>
          <strong>ASSIGNED</strong> to a member, <strong>UNASSIGNED</strong>, <strong>LOST</strong> or{' '}
          <strong>BROKEN</strong>.
        </dd>
        <dt>Token comment</dt>
        <dd>
          A note, <code>PRIMARY</code> by default, for example to tell a member's second fob apart. It's shown in the
          event log.
        </dd>
      </dl>
    ),
    related: ['door-access', 'manage-token'],
  },

  'add-token': {
    title: 'Add a new RFID token',
    body: (
      <>
        <p>Adds one card or fob to the pool of unassigned tokens.</p>
        <dl>
          <dt>EB ID</dt>
          <dd>The slot number you used on the door controller. It must be a number and not already in use.</dd>
          <dt>RFID token (hex)</dt>
          <dd>The card's hex ID. It must not already be in the system.</dd>
          <dt>Token comment</dt>
          <dd>
            Optional. Defaults to <code>PRIMARY</code>.
          </dd>
        </dl>
        <p>
          New tokens start out UNASSIGNED and ACTIVE. Adding many at once? Use{' '}
          <TopicLink topic="bulk-add-tokens">Bulk add tokens</TopicLink>.
        </p>
      </>
    ),
    related: ['token-terms', 'bulk-add-tokens', 'assign-token'],
  },

  'bulk-add-tokens': {
    title: 'Bulk add RFID tokens',
    body: (
      <>
        <p>Paste one token per line: the EB ID, the hex token and, optionally, the token as a decimal number.</p>
        <pre>
          <code>
            {`101  0A1B2C3D  169552957
102  0A1B2C3E
103, 0A1B2C3F`}
          </code>
        </pre>
        <ul>
          <li>Separate columns with spaces, tabs or commas, so rows copied from a spreadsheet work.</li>
          <li>If you include the decimal number, it must match the hex value. This catches typos.</li>
          <li>The token comment applies to every token in the batch.</li>
          <li>
            <strong>Nothing is saved unless every line is valid.</strong> Problems, such as a duplicate EB ID or token,
            are listed with their line numbers. Fix them and save again.
          </li>
        </ul>
      </>
    ),
    related: ['token-terms', 'add-token'],
  },

  'assign-token': {
    title: 'Assign a token',
    body: (
      <>
        <p>
          Gives an unassigned token to a member. On <RouterLink href="/admin/dooraccess">RFID token management</RouterLink>,
          click <strong>Assign</strong> next to the token, then <strong>Assign</strong> next to the member.
        </p>
        <p>
          Only members who are <strong>ACTIVE</strong> and <strong>VETTED</strong> are listed. If someone is missing,
          check their status on their member page.
        </p>
        <p>Make sure the card is also enrolled on the door controller.</p>
      </>
    ),
    related: ['vetting', 'door-access'],
  },

  'manage-token': {
    title: 'Manage an RFID token',
    body: (
      <>
        <p>
          Change a token's EB status, token status or comment, then <strong>Save changes</strong>. For example, mark a
          lost card <strong>LOST</strong> and set its EB status to <strong>INACTIVE</strong>.
        </p>
        <h3>Transfer token</h3>
        <p>
          Takes the token away from its member and returns it to the unassigned pool, ready to give to someone else. You're
          asked to confirm first.
        </p>
        <p>Remember to make the same change on the door controller.</p>
      </>
    ),
    related: ['token-terms', 'door-access'],
  },

  'event-log': {
    title: 'Access control event log',
    body: (
      <>
        <p>
          Electric Badger, the door controller, reports every swipe here as it happens. It decides whether to open the
          door; this page only records the result.
        </p>
        <dl>
          <dt>Top 10 members</dt>
          <dd>Granted swipes and days visited since January 1st.</dd>
          <dt>Recent events</dt>
          <dd>
            The last 1,000 swipes, newest first. <code>ACCESS_GRANT</code> means the door opened;{' '}
            <code>ACCESS_DENY</code> means it didn't.
          </dd>
          <dt>UNREGISTERED BADGE</dt>
          <dd>
            The card isn't attached to a member here. If the door let it in, find out whose it is and check{' '}
            <RouterLink href="/admin/dooraccess">RFID token management</RouterLink>.
          </dd>
        </dl>
      </>
    ),
    related: ['door-access', 'token-terms'],
  },

  reports: {
    title: 'Reports',
    body: (
      <>
        <p>Each report is built from the current data every time you open it.</p>
        <dl>
          <dt>Vetted Member List</dt>
          <dd>A printable PDF of every active, vetted member's name. Opens in a new tab.</dd>
          <dt>Members without a Vetted Membership Form</dt>
          <dd>Active, vetted members with no signed form on file. Attach one from the member's Edit page.</dd>
          <dt>Members without a Liability Waiver</dt>
          <dd>Active members with no signed electronic waiver. They sign it through the membership site.</dd>
          <dt>Member Badges</dt>
          <dd>Who holds each badge, including inactive members who still hold one.</dd>
          <dt>Busiest Days and Hours</dt>
          <dd>
            A heatmap of door visits by day of the week and hour, over the last 30 days, 90 days or 12 months. A visit is
            one card swiping in during an hour, however many times it swiped. Hover over an hour for its count, or open{' '}
            <strong>Show as a table</strong> for every number.
          </dd>
          <dt>Admin Activity</dt>
          <dd>
            Who did what: admin logins, onboarding, member edits (with what changed), badges, vetting documents, RFID
            token changes and offboarding. Phone numbers and emergency contacts are logged as changed, without their
            values.
          </dd>
        </dl>
      </>
    ),
    related: ['vetting', 'badges'],
  },

  'user-guide': {
    title: 'User guide',
    body: (
      <>
        <p>
          The <RouterLink href="/help">User guide</RouterLink> puts every help topic on one page, so you can read it
          start to finish or search it with your browser's Find.
        </p>
        <p>
          Anyone can read it, without logging in. It's linked from the home page, from <strong>User guide</strong> in
          the top bar and, once you're logged in, from the side navigation.
        </p>
      </>
    ),
    related: ['getting-started'],
  },
}

// The User guide page, in reading order
export const chapters: { title: string; topics: TopicId[] }[] = [
  { title: 'Getting started', topics: ['getting-started', 'stripe-sync', 'dashboard'] },
  {
    title: 'Members',
    topics: [
      'onboard',
      'new-member',
      'member',
      'edit-member',
      'vetting',
      'badges',
      'discord-roles',
      'reactivate',
      'offboard',
    ],
  },
  {
    title: 'Door access',
    topics: ['door-access', 'token-terms', 'add-token', 'bulk-add-tokens', 'assign-token', 'manage-token', 'event-log'],
  },
  { title: 'Reports', topics: ['reports'] },
]

// The topic the help panel shows on each page, by route pattern (first match wins)
export const pageTopics: { path: string; topic: TopicId }[] = [
  { path: '/admin', topic: 'dashboard' },
  { path: '/admin/onboard', topic: 'onboard' },
  { path: '/admin/offboard', topic: 'offboard' },
  { path: '/admin/reactivate', topic: 'reactivate' },
  { path: '/admin/dooraccess', topic: 'door-access' },
  { path: '/admin/dooraccess/assign', topic: 'assign-token' },
  { path: '/admin/dooraccess/newtoken', topic: 'add-token' },
  { path: '/admin/dooraccess/newtokens', topic: 'bulk-add-tokens' },
  { path: '/admin/dooraccess/tokenattributes/edit', topic: 'manage-token' },
  { path: '/admin/eventlog', topic: 'event-log' },
  { path: '/admin/reports/badges', topic: 'badges' },
  { path: '/admin/reports/*', topic: 'reports' },
  { path: '/', topic: 'getting-started' },
  { path: '/help', topic: 'user-guide' },
  { path: '/member/new/:stripeId', topic: 'new-member' },
  { path: '/member/:stripeId', topic: 'member' },
  { path: '/member/:stripeId/edit', topic: 'edit-member' },
]
