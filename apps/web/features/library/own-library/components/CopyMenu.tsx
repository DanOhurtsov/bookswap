'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { Menu } from '@base-ui/react/menu'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowLeftRightIcon,
  EllipsisVerticalIcon,
  EyeIcon,
  EyeOffIcon,
  HandshakeIcon,
  HistoryIcon,
  InboxIcon,
  PencilIcon,
  Trash2Icon,
  UserRoundPlusIcon,
  type LucideIcon,
} from 'lucide-react'
import type { OwnCopy } from '@bookswap/shared'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { LOAN_STATUS_LABELS } from '@/app/lib/labels'
import { useSession } from '@/app/lib/use-session'
import { canRecordHandover, canToggleOwnerStatus } from '../model/copy-rules'

/** What an item of the menu can open: the edit form or one of the two handover forms. */
export type CopyMenuTarget = 'edit' | 'record' | 'recordGuest'

type RowMenuProps = {
  /** Names the trigger for a screen reader; the same on every row, so it carries the book's title. */
  label: string
  disabled: boolean
  children: ReactNode
}

/** The ⋮ button and the popup under it. The button sits above the card's link layer. */
export function RowMenu({ label, disabled, children }: RowMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label={label}
            className="relative z-10 shrink-0"
          >
            <EllipsisVerticalIcon aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>{children}</DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type CopyMenuProps = {
  copy: OwnCopy
  label: string
  disabled: boolean
  onSelectTarget: (target: CopyMenuTarget) => void
  onToggleStatus: () => void
  onArchive: () => void
  onDelete: () => void
}

/** The actions of a copy that is on the shelf. */
export function CopyMenu({
  copy,
  label,
  disabled,
  onSelectTarget,
  onToggleStatus,
  onArchive,
  onDelete,
}: CopyMenuProps) {
  const { state: session } = useSession()
  const guestLoansEnabled =
    session.status === 'authenticated' && session.features?.guestLoans === true
  const canRecord = canRecordHandover(copy)

  return (
    <RowMenu label={label} disabled={disabled}>
      <DropdownMenuItem
        onClick={() => {
          onSelectTarget('edit')
        }}
      >
        <PencilIcon aria-hidden="true" />
        Редагувати
      </DropdownMenuItem>

      {canToggleOwnerStatus(copy) && (
        <DropdownMenuItem onClick={onToggleStatus}>
          {copy.status === 'AVAILABLE' ? (
            <EyeOffIcon aria-hidden="true" />
          ) : (
            <EyeIcon aria-hidden="true" />
          )}
          {copy.status === 'AVAILABLE' ? 'Тимчасово не даю' : 'Знову даю'}
        </DropdownMenuItem>
      )}

      {canRecord && (
        <DropdownMenuItem
          onClick={() => {
            onSelectTarget('record')
          }}
        >
          <HandshakeIcon aria-hidden="true" />
          Записати передану книжку
        </DropdownMenuItem>
      )}

      {/* Stage 10 (10f.3): only behind the server's features.guestLoans — here and on the routes this
          form leads to (D2 stays an open release blocker, synthetic data only). */}
      {guestLoansEnabled && canRecord && (
        <DropdownMenuItem
          onClick={() => {
            onSelectTarget('recordGuest')
          }}
        >
          <UserRoundPlusIcon aria-hidden="true" />
          Позичити гостю
        </DropdownMenuItem>
      )}

      <DropdownMenuSeparator />

      {/* Two different questions, two different sources. `activeLoan` is the one arrangement that
          occupies the book (§5.3.1); `pendingRequestCount` is how many people are waiting in the
          queue, and §5.2 allows several. A single "activeLoanId" for both cases would answer the
          wrong question. */}
      {copy.activeLoan !== null && (
        <MenuLink href={`/loans?loanId=${copy.activeLoan.id}&role=owner`} icon={ArrowLeftRightIcon}>
          Позичання: {copy.activeLoan.counterpart.displayName} ·{' '}
          {LOAN_STATUS_LABELS[copy.activeLoan.status]}
        </MenuLink>
      )}
      {copy.pendingRequestCount > 0 && (
        <MenuLink href="/loans?role=owner" icon={InboxIcon}>
          Запитів: {copy.pendingRequestCount}
        </MenuLink>
      )}
      <CopyHistoryItem copyId={copy.id} />

      <DropdownMenuSeparator />

      <DropdownMenuItem onClick={onArchive}>
        <ArchiveIcon aria-hidden="true" />
        Архівувати
      </DropdownMenuItem>

      <DropdownMenuItem variant="destructive" onClick={onDelete}>
        <Trash2Icon aria-hidden="true" />
        Видалити
      </DropdownMenuItem>
    </RowMenu>
  )
}

type ArchivedCopyMenuProps = {
  copyId: string
  label: string
  disabled: boolean
  onRestore: () => void
}

/** The only action of an archived copy, and the way to its history. */
export function ArchivedCopyMenu({ copyId, label, disabled, onRestore }: ArchivedCopyMenuProps) {
  return (
    <RowMenu label={label} disabled={disabled}>
      <CopyHistoryItem copyId={copyId} />
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={onRestore}>
        <ArchiveRestoreIcon aria-hidden="true" />
        Відновити
      </DropdownMenuItem>
    </RowMenu>
  )
}

/**
 * A menu item that is a link: it navigates like one (a new tab with a modifier, the address on hover)
 * and closes the menu. Drawn as `DropdownMenuItem` is.
 */
export function MenuLink({
  href,
  icon: Icon,
  children,
}: {
  href: string
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <Menu.LinkItem
      render={<Link href={href} />}
      className="relative flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-inherit no-underline outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"
    >
      <Icon aria-hidden="true" />
      {children}
    </Menu.LinkItem>
  )
}

export function CopyHistoryItem({ copyId }: { copyId: string }) {
  return (
    <MenuLink href={`/copies/${copyId}/history`} icon={HistoryIcon}>
      Історія
    </MenuLink>
  )
}
