import { useCollection } from '@cloudscape-design/collection-hooks'
import Box from '@cloudscape-design/components/box'
import Header from '@cloudscape-design/components/header'
import Pagination from '@cloudscape-design/components/pagination'
import Table, { type TableProps } from '@cloudscape-design/components/table'
import TextFilter from '@cloudscape-design/components/text-filter'
import type { ReactNode } from 'react'

export type Column<T> = TableProps.ColumnDefinition<T>

type DataTableProps<T> = {
  items: readonly T[]
  columns: Column<T>[]
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  // Shown when there are no rows at all
  empty: ReactNode
  trackBy?: TableProps.TrackBy<T>
  // Adds a search box; leave off for short tables
  filterPlaceholder?: string
  // Which item fields the search box looks at (default: all of them)
  filterFields?: string[]
  // More filter controls, e.g. a dropdown, shown beside the search box
  filterControls?: ReactNode
  pageSize?: number
  headerVariant?: 'h1' | 'h2' | 'h3'
  defaultSort?: { column: Column<T>; descending?: boolean }
  // Hide the "(n)" next to the title, e.g. when the title already has the count
  hideCounter?: boolean
  // Turn off to keep each cell on one line (the table scrolls sideways if needed)
  wrapLines?: boolean
  // Tighter row padding
  compact?: boolean
}

// A Cloudscape table with optional search, column sorting and paging
export function DataTable<T>({
  items,
  columns,
  title,
  description,
  actions,
  empty,
  trackBy,
  filterPlaceholder,
  filterFields,
  filterControls,
  pageSize = 50,
  headerVariant = 'h2',
  defaultSort,
  hideCounter = false,
  wrapLines = true,
  compact = false,
}: DataTableProps<T>) {
  const { items: shown, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(items, {
      filtering: filterPlaceholder ? { fields: filterFields } : undefined,
      sorting: defaultSort
        ? { defaultState: { sortingColumn: defaultSort.column, isDescending: defaultSort.descending } }
        : {},
      pagination: { pageSize },
    })

  const filtered = filterProps.filteringText !== ''
  const counter = hideCounter
    ? undefined
    : filtered
      ? `(${filteredItemsCount ?? 0}/${items.length})`
      : `(${items.length})`

  return (
    <Table
      {...collectionProps}
      items={shown}
      columnDefinitions={columns}
      trackBy={trackBy}
      variant="container"
      wrapLines={wrapLines}
      contentDensity={compact ? 'compact' : 'comfortable'}
      empty={
        <Box textAlign="center" color="inherit" padding="s">
          {filtered ? 'Nothing matches your search.' : empty}
        </Box>
      }
      header={
        <Header variant={headerVariant} counter={counter} description={description} actions={actions}>
          {title}
        </Header>
      }
      filter={
        filterPlaceholder ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ flex: '1 1 280px', maxWidth: 480 }}>
              <TextFilter
                {...filterProps}
                filteringPlaceholder={filterPlaceholder}
                filteringAriaLabel={filterPlaceholder}
                countText={`${filteredItemsCount ?? 0} matches`}
              />
            </div>
            {filterControls}
          </div>
        ) : undefined
      }
      pagination={items.length > pageSize ? <Pagination {...paginationProps} /> : undefined}
    />
  )
}
