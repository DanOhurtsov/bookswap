'use client'

import { ArrowLeftRightIcon } from 'lucide-react'
import type { BorrowedCopy, BorrowedLibraryGroup } from '@bookswap/shared'
import { useBorrowedLibrary } from '@/app/lib/use-library'
import { borrowedCopyPlace, effectiveSort, groupPlace } from '../model/shelf-view'
import { useShelfList } from '../model/use-shelf-list'
import { CopyHistoryItem, MenuLink, RowMenu } from './CopyMenu'
import { ShelfFrame, type ShelfFrameControls } from './ShelfFrame'
import { ShelfList } from './ShelfList'
import { ShelfCard, ShelfCopyRow } from './ShelfParts'

/**
 * Other people's copies that are with me now. Nothing on them can be changed: each copy's menu only
 * leads to the loan it arrived by and to its history. No search here, as before: the API reads it
 * for my own shelf only.
 */
export function BorrowedShelf({ controls }: { controls: ShelfFrameControls }) {
  const { state, reload } = useBorrowedLibrary()
  const sort = effectiveSort('borrowed', controls.sort)
  const list = useShelfList(state, { listKey: `borrowed&${sort}`, sort, filtered: false })

  return (
    <ShelfFrame
      controls={controls}
      tabCount={list.view?.tabCount}
      resultLabel={list.view?.resultLabel}
      isLoading={state.status === 'loading'}
    >
      <ShelfList
        state={state}
        list={list}
        view="borrowed"
        layout={controls.layout}
        noResultsText=""
        onRetry={() => {
          void reload()
        }}
        renderGroup={(group) => <BorrowedGroupCard group={group} />}
      />
    </ShelfFrame>
  )
}

/** A borrowed book has no page of mine: the card leads to the work's common page. */
function BorrowedGroupCard({ group }: { group: BorrowedLibraryGroup }) {
  const title = group.work.title
  const [only] = group.copies

  return (
    <ShelfCard
      group={group}
      href={`/works/${group.work.id}`}
      place={groupPlace(group.copies.map(borrowedCopyPlace), group.counts)}
      {...(group.copies.length === 1 && only !== undefined
        ? { corner: <BorrowedCopyMenu copy={only} title={title} /> }
        : {
            copies: group.copies.map((copy, index) => (
              <ShelfCopyRow
                key={copy.id}
                number={index + 1}
                title={title}
                place={borrowedCopyPlace(copy)}
                menu={<BorrowedCopyMenu copy={copy} title={title} />}
              />
            )),
          })}
    />
  )
}

function BorrowedCopyMenu({ copy, title }: { copy: BorrowedCopy; title: string }) {
  return (
    <RowMenu label={`Дії з примірником «${title}»`} disabled={false}>
      {/* The loan id is explicit: it is the loan this book arrived here by, not "some active one".
          "Where is my copy" and "who is asking for it" have different answers (§5.2, §5.3.1). */}
      {copy.activeLoan !== null && (
        <MenuLink
          href={`/loans?loanId=${copy.activeLoan.id}&role=borrower`}
          icon={ArrowLeftRightIcon}
        >
          Моє позичання
        </MenuLink>
      )}
      <CopyHistoryItem copyId={copy.id} />
    </RowMenu>
  )
}
