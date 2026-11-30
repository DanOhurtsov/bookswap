import Link from 'next/link'
import { useRef } from 'react'
import type { Friend } from '@bookswap/shared'
import { BanIcon, EllipsisIcon, UserMinusIcon } from 'lucide-react'
import { personHref } from '@/app/lib/person-href'
import { UserAvatar } from '@/components/Friends/UserAvatar'
import {
  bookCountLabel,
  loanStatusView,
  type LoanStatusView,
} from '@/components/Friends/friends-view'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface FriendRowProps {
  friend: Friend
  busy: boolean
  /** Each gets «⋯»: the focus goes back there when the confirmation closes. */
  onRemove: (menuTrigger: HTMLElement | null) => void
  onBlock: (menuTrigger: HTMLElement | null) => void
}

/**
 * One friend as the canvas card draws it: who, the books I can see, and the most urgent loan between
 * us. The whole card opens the friend's profile (the name link stretches
 * over it), only «⋯» is a control of its own. A tablet folds the books into the nickname line; a
 * phone keeps the name and the loan.
 */
function FriendRow({ friend, busy, onRemove, onBlock }: FriendRowProps) {
  const { user } = friend
  const trigger = useRef<HTMLButtonElement>(null)
  const status = loanStatusView(friend.activeLoan)

  return (
    <li className="friend-card">
      <UserAvatar user={user} variant="pastel" className="friend-card__avatar" />
      <div className="friend-card__who">
        <Link href={personHref(user)} className="friend-card__name">
          {user.displayName}
        </Link>
        <span className="friend-card__handle">
          @{user.handle}
          <span className="friend-card__handle-books"> · {bookCountLabel(friend.bookCount)}</span>
        </span>
      </div>
      <span className="friend-card__facts">{bookCountLabel(friend.bookCount)}</span>
      <LoanStatus status={status} className="friend-card__status" />

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              ref={trigger}
              type="button"
              className="friend-card__menu"
              disabled={busy}
              aria-label={`Дії з другом ${user.displayName}`}
            >
              <EllipsisIcon aria-hidden="true" />
            </button>
          }
        />
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="truncate">{user.displayName}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={busy}
              onClick={() => {
                onRemove(trigger.current)
              }}
            >
              <UserMinusIcon aria-hidden="true" />
              Видалити з друзів
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              disabled={busy}
              onClick={() => {
                onBlock(trigger.current)
              }}
            >
              <BanIcon aria-hidden="true" />
              Заблокувати
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

/** A dot and a line: the canvas loan status, on the card and on the friend's profile. */
function LoanStatus({ status, className }: { status: LoanStatusView; className: string }) {
  return (
    <span className={`loan-status ${className}`} data-tone={status.tone}>
      <i className="loan-status__dot" aria-hidden="true" />
      <span className="loan-status__text">{status.text}</span>
    </span>
  )
}

export { FriendRow, LoanStatus }
