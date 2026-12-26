import Box from '@cloudscape-design/components/box'
import ColumnLayout from '@cloudscape-design/components/column-layout'
import Container from '@cloudscape-design/components/container'
import ContentLayout from '@cloudscape-design/components/content-layout'
import ExpandableSection from '@cloudscape-design/components/expandable-section'
import Header from '@cloudscape-design/components/header'
import Select from '@cloudscape-design/components/select'
import SpaceBetween from '@cloudscape-design/components/space-between'
import Table from '@cloudscape-design/components/table'
import { useState } from 'react'

import { Loaded } from '@/components/page'
import type { BusiestTimes } from '@/lib/types'
import { useApi } from '@/lib/use-api'
import { REPORT_NAMES as NAMES } from '@/lib/report-names'
import { ReportHeader } from '@/pages/report-header'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const HOURS = Array.from({ length: 24 }, (_, h) => h)

type DayRow = { day: number; row: number[] }
const STEPS = 5

const RANGES = [
  { label: 'Last 30 days', value: '30' },
  { label: 'Last 90 days', value: '90' },
  { label: 'Last 12 months', value: '365' },
]

// "1 pm", "12 am"
function hourLabel(h: number): string {
  const suffix = h < 12 ? 'am' : 'pm'
  return `${h % 12 === 0 ? 12 : h % 12} ${suffix}`
}

// "1–2 pm", "11 am–12 pm"
function hourRange(h: number): string {
  const [from, to] = [hourLabel(h), hourLabel((h + 1) % 24)]
  return from.slice(-2) === to.slice(-2) ? `${from.slice(0, -3)}–${to}` : `${from}–${to}`
}

// Which of the five color steps a count falls in, 0 for none. Step i covers
// counts above max*(i-1)/5, up to max*i/5
function step(count: number, max: number): number {
  return count === 0 || max === 0 ? 0 : Math.max(1, Math.ceil((count * STEPS) / max))
}

// The counts each step covers, for the legend; steps too narrow to hold a whole number are left out
function stepRanges(max: number): { step: number; label: string }[] {
  const ranges = []
  for (let i = 1; i <= STEPS; i++) {
    const lo = Math.floor((max * (i - 1)) / STEPS) + 1
    const hi = Math.floor((max * i) / STEPS)
    if (lo <= hi) ranges.push({ step: i, label: lo === hi ? `${lo}` : `${lo}–${hi}` })
  }
  return ranges
}

const swatch = (s: number) => ({
  background: s === 0 ? 'var(--heat-empty)' : `var(--heat-${s})`,
  borderRadius: 3,
})

type Hover = { day: number; hour: number; x: number; y: number }

function Heatmap({ grid }: { grid: number[][] }) {
  const [hover, setHover] = useState<Hover>()
  const max = Math.max(0, ...grid.flat())
  const dayTotals = grid.map((row) => row.reduce((a, b) => a + b, 0))

  return (
    <div style={{ position: 'relative', overflowX: 'auto' }} onPointerLeave={() => setHover(undefined)}>
      <div
        role="img"
        aria-label="Visits by day of the week and hour. The table below has the numbers."
        style={{
          display: 'grid',
          gridTemplateColumns: `6.5rem repeat(24, minmax(20px, 1fr)) 4rem`,
          gap: 2,
          minWidth: 720,
        }}
      >
        <div />
        {HOURS.map((h) => (
          <Box key={h} variant="small" color="text-body-secondary" textAlign="center">
            {h % 3 === 0 ? hourLabel(h).replace(' ', '') : ''}
          </Box>
        ))}
        <Box variant="small" color="text-body-secondary" textAlign="right">
          Total
        </Box>
        {grid.map((row, day) => [
          <Box key={`d${day}`} variant="small" color="text-body-secondary">
            {DAYS[day]}
          </Box>,
          ...row.map((count, hour) => (
            <div
              key={`${day}-${hour}`}
              style={{ ...swatch(step(count, max)), height: 26 }}
              onPointerMove={(e) => {
                const box = e.currentTarget.parentElement!.parentElement!.getBoundingClientRect()
                setHover({ day, hour, x: e.clientX - box.left, y: e.clientY - box.top })
              }}
            />
          )),
          <Box key={`t${day}`} variant="small" textAlign="right">
            {dayTotals[day]}
          </Box>,
        ])}
      </div>

      {hover && (
        <div
          role="tooltip"
          style={{
            position: 'absolute',
            left: hover.x + 12,
            top: hover.y + 12,
            background: 'var(--heat-tooltip-bg)',
            color: 'var(--heat-tooltip-text)',
            padding: '6px 10px',
            borderRadius: 6,
            fontSize: 13,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            zIndex: 1,
          }}
        >
          <strong>
            {DAYS[hover.day]}, {hourRange(hover.hour)}
          </strong>
          <br />
          {grid[hover.day][hover.hour]} visit{grid[hover.day][hover.hour] === 1 ? '' : 's'}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: 12 }}>
        <Box variant="small" color="text-body-secondary">
          Visits per hour:
        </Box>
        {[{ step: 0, label: '0' }, ...stepRanges(max)].map((r) => (
          <span key={r.step} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ ...swatch(r.step), width: 14, height: 14, display: 'inline-block' }} />
            <Box variant="small">{r.label}</Box>
          </span>
        ))}
      </div>
    </div>
  )
}

// The busiest hour slot and day, or null when there were no visits
function busiest(grid: number[][]) {
  let top = { day: 0, hour: 0, count: 0 }
  grid.forEach((row, day) =>
    row.forEach((count, hour) => {
      if (count > top.count) top = { day, hour, count }
    }),
  )
  const totals = grid.map((row) => row.reduce((a, b) => a + b, 0))
  const topDay = totals.indexOf(Math.max(...totals))
  return top.count === 0 ? null : { ...top, topDay, topDayCount: totals[topDay] }
}

function Stat({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <Box variant="awsui-value-large">{value}</Box>
      {detail && <Box color="text-body-secondary">{detail}</Box>}
    </div>
  )
}

export function BusiestTimesReportPage() {
  const [days, setDays] = useState('90')
  const state = useApi<BusiestTimes>(`/api/reports/busiest-times?days=${days}`)
  const range = RANGES.find((r) => r.value === days) ?? RANGES[1]

  return (
    <ContentLayout header={<ReportHeader name={NAMES.busiestTimes} />}>
      <SpaceBetween size="l">
        <div style={{ maxWidth: 240 }}>
          <Select
            selectedOption={range}
            options={RANGES}
            onChange={({ detail }) => setDays(detail.selectedOption.value ?? '90')}
            ariaLabel="Time range"
          />
        </div>
        <Loaded state={state}>
          {(data) => {
            const top = busiest(data.grid)
            return (
              <SpaceBetween size="l">
                <Container header={<Header variant="h2">{range.label}</Header>}>
                  <ColumnLayout columns={4} variant="text-grid" minColumnWidth={140}>
                    <Stat label="Visits" value={data.visits} detail={`${data.swipes} granted swipes`} />
                    <Stat label="Members who came in" value={data.members} />
                    <Stat
                      label="Busiest hour"
                      value={top ? `${DAYS[top.day].slice(0, 3)} ${hourRange(top.hour)}` : '—'}
                      detail={top ? `${top.count} visits` : undefined}
                    />
                    <Stat
                      label="Busiest day"
                      value={top ? DAYS[top.topDay] : '—'}
                      detail={top ? `${top.topDayCount} visits` : undefined}
                    />
                  </ColumnLayout>
                </Container>

                <Container
                  header={
                    <Header
                      variant="h2"
                      description="A visit is one card swiping in during an hour, however many times it swiped. Times are shop time (Pacific)."
                    >
                      Visits by day and hour
                    </Header>
                  }
                >
                  {data.visits === 0 ? (
                    <Box textAlign="center" color="text-body-secondary" padding="l">
                      No door visits in this period
                    </Box>
                  ) : (
                    <SpaceBetween size="m">
                      <Heatmap grid={data.grid} />
                      <ExpandableSection headerText="Show as a table">
                        <Table
                          variant="embedded"
                          wrapLines={false}
                          contentDensity="compact"
                          items={data.grid.map((row, day): DayRow => ({ day, row }))}
                          columnDefinitions={[
                            { id: 'day', header: 'Day', cell: (r: DayRow) => DAYS[r.day] },
                            ...HOURS.map((h) => ({ id: `h${h}`, header: hourLabel(h), cell: (r: DayRow) => r.row[h] })),
                            { id: 'total', header: 'Total', cell: (r: DayRow) => r.row.reduce((a, b) => a + b, 0) },
                          ]}
                        />
                      </ExpandableSection>
                    </SpaceBetween>
                  )}
                </Container>
              </SpaceBetween>
            )
          }}
        </Loaded>
      </SpaceBetween>
    </ContentLayout>
  )
}
