import type {
  Edition,
  NetworkCopy,
  NetworkOwner,
  PublicUser,
  WorkHolderGroup,
} from '@bookswap/shared'
import { COPY_STATUS_LABELS } from '@/app/lib/labels'
import { languageName } from '@/app/lib/language-names'

/** The dot beside a copy's status (canvas «Work Page upd»): at home, taken for now, not lent. */
export type HolderCopyTone = 'home' | 'busy' | 'off'

export interface HolderCopyView {
  copy: NetworkCopy
  status: string
  tone: HolderCopyTone
  /** «Meridian Czernowitz, 2017», or the group's language and translator when the edition is unknown. */
  edition: string
}

export interface HolderRowView {
  owner: PublicUser
  relation: NetworkOwner['relation']
  copies: HolderCopyView[]
}

export interface HoldersView {
  rows: HolderRowView[]
  /** «Є в 3 друзів · вільна в 2»; `''` when no friend has it. */
  summary: string
}

/**
 * The work page's «У друзів»: one row per friend, whatever translation their copies are of. The API
 * groups by translation (`/works/:id/holders`); a friend with copies in two groups is still one person.
 * Order: the API's, which puts the original first — a friend appears where their first copy does.
 */
export function toHoldersView(
  groups: readonly WorkHolderGroup[],
  editions: readonly Edition[],
): HoldersView {
  const editionById = new Map(editions.map((edition) => [edition.id, edition]))
  const rows = new Map<string, HolderRowView>()

  for (const group of groups) {
    for (const owner of group.owners) {
      let row = rows.get(owner.owner.id)

      if (row === undefined) {
        row = { owner: owner.owner, relation: owner.relation, copies: [] }
        rows.set(owner.owner.id, row)
      }

      for (const copy of owner.copies) {
        row.copies.push({
          copy,
          ...statusOf(copy),
          edition: editionLabel(editionById.get(copy.editionId)) ?? groupLabel(group),
        })
      }
    }
  }

  const list = [...rows.values()]
  const free = list.filter((row) => row.copies.some(({ copy }) => copy.status === 'AVAILABLE'))

  return {
    rows: list,
    summary:
      list.length === 0
        ? ''
        : `Є в ${String(list.length)} ${friendsWord(list.length)} · вільна в ${String(free.length)}`,
  }
}

/** How many different friends hold each edition — «У друзів: 2» on the edition's row. */
export function friendsByEdition(groups: readonly WorkHolderGroup[]): Map<string, number> {
  return countOwners(groups, (copy) => copy.editionId)
}

/** How many different friends hold the original, and each translation by its id. */
export interface FriendsByText {
  original: number
  translations: ReadonlyMap<string, number>
}

/**
 * How many different friends hold each text. A copy of an edition whose text is unknown counts for
 * neither — it is not «the original».
 */
export function friendsByText(groups: readonly WorkHolderGroup[]): FriendsByText {
  const original = groups.filter(
    (group) => group.translationId === null && group.textKind === 'ORIGINAL',
  )
  const translated = groups.filter((group) => group.translationId !== null)

  return {
    original: countOwners(original, () => 'original').get('original') ?? 0,
    translations: countOwners(translated, (copy) => copy.translationId ?? ''),
  }
}

function countOwners(
  groups: readonly WorkHolderGroup[],
  keyOf: (copy: NetworkCopy) => string,
): Map<string, number> {
  const owners = new Map<string, Set<string>>()

  for (const group of groups) {
    for (const owner of group.owners) {
      for (const copy of owner.copies) {
        const key = keyOf(copy)
        const set = owners.get(key) ?? new Set<string>()

        set.add(owner.owner.id)
        owners.set(key, set)
      }
    }
  }

  return new Map([...owners].map(([key, set]) => [key, set.size]))
}

function statusOf(copy: NetworkCopy): Pick<HolderCopyView, 'status' | 'tone'> {
  if (copy.status === 'AVAILABLE') return { status: 'Вдома', tone: 'home' }
  if (copy.status === 'UNAVAILABLE') return { status: COPY_STATUS_LABELS.UNAVAILABLE, tone: 'off' }

  // §6.5: the date is shown only for a reserved or lent copy, and only as a date.
  return {
    status:
      copy.expectedReturnAt === null
        ? COPY_STATUS_LABELS[copy.status]
        : `Зайнята до ${shortDay(copy.expectedReturnAt)}`,
    tone: 'busy',
  }
}

function editionLabel(edition: Edition | undefined): string | undefined {
  if (edition === undefined) return undefined

  const parts = [edition.publisher, edition.year === null ? null : String(edition.year)].filter(
    (part): part is string => part !== null && part !== '',
  )

  return parts.length === 0 ? undefined : parts.join(', ')
}

/** The group the API put the copy in: a text that is told, never guessed (see `HoldersPanel`). */
function groupLabel(group: WorkHolderGroup): string {
  const language = group.language === null ? null : languageName(group.language)

  if (group.textKind === 'ORIGINAL') return language === null ? 'Оригінал' : `Оригінал, ${language}`
  // «Немає зв'язку з перекладом» не видається за «оригінал» — це лише `textKind = ORIGINAL`.
  if (group.textKind === 'UNKNOWN') {
    return language === null
      ? 'Оригінал чи переклад — невідомо'
      : `${language}, оригінал чи переклад — невідомо`
  }

  return [language ?? 'мова невідома', group.translator ?? 'перекладач невідомий'].join(', ')
}

/** `2026-11-20` → `20.11.26`: the loans' short day (`features/loans` `shortDay`), no `Date` involved. */
function shortDay(day: string): string {
  const [year = '', month = '', date = ''] = day.split('-')

  return `${date}.${month}.${year.slice(2)}`
}

/** «Є в 1 друга», «Є в 3 друзів»: the genitive after «в». */
function friendsWord(count: number): string {
  const lastTwo = count % 100

  return count % 10 === 1 && lastTwo !== 11 ? 'друга' : 'друзів'
}
