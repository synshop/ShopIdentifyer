import { Route, Routes } from 'react-router'

import { AppShell } from '@/components/app-shell'
import { AdminPage } from '@/pages/admin'
import { DoorAccessPage } from '@/pages/door-access'
import { DoorAccessAssignPage } from '@/pages/door-access-assign'
import { DoorAccessBulkNewTokensPage } from '@/pages/door-access-bulk-new-tokens'
import { DoorAccessNewTokenPage } from '@/pages/door-access-new-token'
import { DoorAccessTokenPage } from '@/pages/door-access-token'
import { EditMemberPage } from '@/pages/edit-member'
import { EventLogPage } from '@/pages/event-log'
import { HelpPage } from '@/pages/help'
import { LandingPage } from '@/pages/landing'
import { NewMemberPage } from '@/pages/new-member'
import { NotFoundPage } from '@/pages/not-found'
import { OffboardPage } from '@/pages/offboard'
import { OnboardPage } from '@/pages/onboard'
import { ReactivatePage } from '@/pages/reactivate'
import { BusiestTimesReportPage } from '@/pages/busiest-times'
import {
  AdminActivityReportPage,
  BadgeReportPage,
  MissingVettedFormReportPage,
  MissingWaiverReportPage,
  ReportsPage,
} from '@/pages/reports'
import { ShowMemberPage } from '@/pages/show-member'

// URLs match the old Jinja pages. Flask must list each one in SPA_ADMIN_PAGES too
// (or, for public pages like /help, give it a route of its own).
export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<LandingPage />} />
        <Route path="help" element={<HelpPage />} />
        <Route path="admin">
          <Route index element={<AdminPage />} />
          <Route path="onboard" element={<OnboardPage />} />
          <Route path="offboard" element={<OffboardPage />} />
          <Route path="reactivate" element={<ReactivatePage />} />
          <Route path="dooraccess" element={<DoorAccessPage />} />
          <Route path="dooraccess/assign" element={<DoorAccessAssignPage />} />
          <Route path="dooraccess/newtoken" element={<DoorAccessNewTokenPage />} />
          <Route path="dooraccess/newtokens" element={<DoorAccessBulkNewTokensPage />} />
          <Route path="dooraccess/tokenattributes/edit" element={<DoorAccessTokenPage />} />
          <Route path="eventlog" element={<EventLogPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="reports/missing-vetted-membership-form" element={<MissingVettedFormReportPage />} />
          <Route path="reports/missing-liability-waiver" element={<MissingWaiverReportPage />} />
          <Route path="reports/badges" element={<BadgeReportPage />} />
          <Route path="reports/busiest-times" element={<BusiestTimesReportPage />} />
          <Route path="reports/admin-activity" element={<AdminActivityReportPage />} />
        </Route>
        <Route path="member/new/:stripeId" element={<NewMemberPage />} />
        <Route path="member/:stripeId" element={<ShowMemberPage />} />
        <Route path="member/:stripeId/edit" element={<EditMemberPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
