import { WEB_ORIGIN, WEB_PORT } from './browser-env'
import 'reflect-metadata'
import type { ChildProcess } from 'node:child_process'
import { CATALOG_LIMITS } from '@bookswap/shared'
import {
  chromium,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Locator,
  type Page,
  type Request,
} from 'playwright-core'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import type { App } from 'supertest/types'
import { VALID_PASSWORD, createTestApp, uniqueEmail } from '../auth.helpers'
import { url } from '../loan.helpers'
import { startWeb, stopWeb } from './web-server'

/**
 * The manual add form's authors (canvas «Add Book Page NR»): one always-visible field per name. A long
 * name — even one with no spaces — must be readable whole inside its field: wrapped, the field as tall
 * as the text, nothing scrolled out of sight, never under the remove button and never widening the page.
 * Prefilling, editing, adding and removing rows and the keyboard all stay local: no write request.
 *
 * Geometry is the subject, so this runs in a real Chromium against the real web (`next dev`) and API
 * (`createTestApp` in this process) over the test database: no API response is stubbed. jsdom has no
 * layout and cannot tell a wrapped line from an overflowing one.
 *
 * Run: `pnpm --filter @bookswap/api test:browser`. Without Chromium the test FAILS (is not skipped).
 */

const WIDTHS = [320, 390, 768, 1024, 1280] as const
const THEMES = ['light', 'dark'] as const

/** The case from the review: «Нечуй» ten times, no spaces. */
const NECHUI = 'Нечуй'.repeat(10)
/** The longest names the form accepts, one per script. */
const LONGEST_CYRILLIC = 'Левицький'.repeat(30).slice(0, CATALOG_LIMITS.authorNameMax)
const LONGEST_LATIN = 'NechuiLevytskyi'.repeat(20).slice(0, CATALOG_LIMITS.authorNameMax)
/** A name with a comma in it: still one author, never split into two. */
const TOLKIEN = 'Толкін, Дж. Р. Р.'

let app: INestApplication<App>
let browser: Browser
let web: ChildProcess | undefined
let storageState: BrowserContextOptions['storageState']
const contexts: BrowserContext[] = []

beforeAll(async () => {
  app = await createTestApp()
  web = await startWeb(app, WEB_PORT, WEB_ORIGIN)
  browser = await chromium.launch()
  storageState = await signedInState()
}, 240_000)

afterAll(async () => {
  for (const context of contexts) await context.close().catch(() => undefined)

  await browser?.close().catch(() => undefined)
  await stopWeb(web)
  await app?.close()
})

/** One sign-in through the real login page; every viewport then reuses its session. */
async function signedInState(): Promise<BrowserContextOptions['storageState']> {
  const email = uniqueEmail('br-manual-add')

  await request(app.getHttpServer())
    .post(url('/auth/register'))
    .send({ email, password: VALID_PASSWORD, displayName: 'Ручне додавання' })
    .expect(201)

  const context = await browser.newContext()
  const page = await context.newPage()

  await page.goto(`${WEB_ORIGIN}/login`)
  await page.waitForLoadState('networkidle')
  await page.getByLabel('Електронна пошта').fill(email)
  await page.getByLabel('Пароль', { exact: true }).fill(VALID_PASSWORD)
  await page.getByRole('button', { name: 'Увійти' }).click()
  await page.waitForURL((address) => !address.pathname.startsWith('/login'))

  const state = await context.storageState()

  await context.close()

  return state
}

interface Opened {
  page: Page
  /** Every request but a GET: nothing done to the authors may add to them. */
  writes: string[]
}

/** The first author's field: «Автор»; the others are «Автор 2», «Автор 3»… */
function authorField(page: Page, row: number): Locator {
  return page.getByRole('textbox', {
    name: row === 1 ? 'Автор' : `Автор ${String(row)}`,
    exact: true,
  })
}

async function openManualForm(
  width: number,
  theme: (typeof THEMES)[number],
  authors: readonly string[] = [],
): Promise<Opened> {
  // Below 1024 px — a touch device, as a phone or a tablet opens the form.
  const touch = width < 1024
  const context = await browser.newContext({
    storageState,
    viewport: { width, height: 900 },
    ...(touch ? { isMobile: true, hasTouch: true } : {}),
  })

  contexts.push(context)
  await context.addInitScript((value) => {
    window.localStorage.setItem('bookswap-theme', value)
  }, theme)

  const page = await context.newPage()
  const writes: string[] = []

  page.on('request', (sent: Request) => {
    if (sent.method() !== 'GET') writes.push(`${sent.method()} ${sent.url()}`)
  })

  const query = new URLSearchParams([
    ['mode', 'manual'],
    ...authors.map((name) => ['author', name]),
  ])

  await page.goto(`${WEB_ORIGIN}/catalog/new?${query.toString()}`)
  await authorField(page, 1).waitFor()
  await page.waitForLoadState('networkidle')
  // Writes made while the page loads are not this test's subject.
  writes.length = 0

  return { page, writes }
}

interface AuthorsGeometry {
  names: string[]
  /** Per field: how many lines its text takes, and whether any of it is out of sight. */
  lines: number[]
  hiddenX: boolean[]
  hiddenY: boolean[]
  /** Per field with a remove button: the field's right edge stays left of the button. */
  underButton: boolean[]
  /** Fields sticking out of the «Книжка» card's content box. */
  outsideCard: boolean[]
  pageOverflow: number
}

function authorsGeometry(page: Page): Promise<AuthorsGeometry> {
  return page.locator('.manual-authors').evaluate((field): AuthorsGeometry => {
    const rows = [...field.querySelectorAll('.manual-authors__row')]
    const areas = rows.map((row) => {
      const area = row.querySelector('textarea')

      if (area === null) throw new Error('An author row without its field')

      return area
    })
    const card = field.closest('.manual-add__card')

    if (card === null) throw new Error('The authors outside the «Книжка» card')

    const cardStyle = getComputedStyle(card)
    const cardRect = card.getBoundingClientRect()
    const cardLeft = cardRect.left + parseFloat(cardStyle.paddingLeft)
    const cardRight = cardRect.right - parseFloat(cardStyle.paddingRight)

    return {
      names: areas.map((area) => area.value),
      lines: areas.map((area) => {
        const style = getComputedStyle(area)
        const text =
          area.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)

        return Math.round(text / parseFloat(style.lineHeight))
      }),
      hiddenX: areas.map((area) => area.scrollWidth > area.clientWidth),
      hiddenY: areas.map((area) => area.scrollHeight > area.clientHeight + 1),
      underButton: rows.map((row, index) => {
        const button = row.querySelector('button')

        return (
          button !== null &&
          areas[index]!.getBoundingClientRect().right > button.getBoundingClientRect().left + 0.5
        )
      }),
      outsideCard: areas.map((area) => {
        const rect = area.getBoundingClientRect()

        return rect.left < cardLeft - 0.5 || rect.right > cardRight + 0.5
      }),
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })
}

function expectReadable(geometry: AuthorsGeometry, names: readonly string[]): void {
  const none = names.map(() => false)

  // In the draft's order, one field per name, every name whole and in sight.
  expect(geometry.names).toEqual(names)
  expect(geometry.hiddenX).toEqual(none)
  expect(geometry.hiddenY).toEqual(none)
  expect(geometry.underButton).toEqual(none)
  expect(geometry.outsideCard).toEqual(none)
  expect(geometry.pageOverflow).toBe(0)
}

/** Whether the field (or whatever else the locator finds) holds the keyboard focus. */
function isFocused(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => element === document.activeElement)
}

describe('manual form: authors in their own fields, long names readable whole', () => {
  const prefilled = [NECHUI, LONGEST_LATIN, 'Іван Франко', TOLKIEN, LONGEST_CYRILLIC]

  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      it(`prefilled from the URL: every name in its own field, ${String(width)} px, ${theme} theme`, async () => {
        const { page, writes } = await openManualForm(width, theme, prefilled)
        const geometry = await authorsGeometry(page)

        expectReadable(geometry, prefilled)
        // The longest names cannot fit one line at any of these widths: they really wrap.
        expect(geometry.lines[1]).toBeGreaterThan(1)
        expect(geometry.lines[4]).toBeGreaterThan(1)
        // An ordinary name stays one line, as tall as the other fields.
        expect(geometry.lines[2]).toBe(1)
        expect(writes).toEqual([])
      })
    }
  }

  for (const width of WIDTHS) {
    it(`edited, added and removed locally, ${String(width)} px`, async () => {
      const { page, writes } = await openManualForm(width, 'light', ['Іван Франко'])

      // Editing a prefilled name: the field grows with it.
      await authorField(page, 1).fill(NECHUI)
      expectReadable(await authorsGeometry(page), [NECHUI])

      // A comma is part of a name: «Толкін, Дж. Р. Р.» stays one author in one field.
      await page.getByRole('button', { name: 'Додати автора' }).click()
      await authorField(page, 2).fill(TOLKIEN)
      expectReadable(await authorsGeometry(page), [NECHUI, TOLKIEN])

      await page.getByRole('button', { name: 'Додати автора' }).click()
      await authorField(page, 3).fill(LONGEST_LATIN)
      expectReadable(await authorsGeometry(page), [NECHUI, TOLKIEN, LONGEST_LATIN])

      // Removing the middle row moves the next name up, whole.
      await page.getByRole('button', { name: 'Прибрати автора 2' }).click()
      expectReadable(await authorsGeometry(page), [NECHUI, LONGEST_LATIN])

      await page.getByRole('button', { name: 'Прибрати автора 1' }).click()
      expectReadable(await authorsGeometry(page), [LONGEST_LATIN])
      // The last row has nothing to remove it with: the field is optional, but the row stays.
      await expect(page.getByRole('button', { name: /^Прибрати автора/ }).count()).resolves.toBe(0)

      expect(writes).toEqual([])
    })
  }

  it('keyboard at 320 px: type, add a row, remove it — focus is never lost', async () => {
    const { page, writes } = await openManualForm(320, 'dark')
    const first = authorField(page, 1)
    const add = page.getByRole('button', { name: 'Додати автора' })

    await page.getByRole('textbox', { name: 'Назва' }).focus()
    // From the title, the next stop is the first author.
    await page.keyboard.press('Tab')
    await expect(isFocused(first)).resolves.toBe(true)
    await page.keyboard.type(LONGEST_CYRILLIC)
    expectReadable(await authorsGeometry(page), [LONGEST_CYRILLIC])

    // Past the only row (no remove button yet) to «Додати автора»; Enter opens a row and moves into it.
    await page.keyboard.press('Tab')
    await expect(isFocused(add)).resolves.toBe(true)
    await page.keyboard.press('Enter')
    await expect(isFocused(authorField(page, 2))).resolves.toBe(true)
    await page.keyboard.type(TOLKIEN)
    expectReadable(await authorsGeometry(page), [LONGEST_CYRILLIC, TOLKIEN])

    // The second row's remove button is the next stop; removing it returns focus to the row above.
    await page.keyboard.press('Tab')
    await expect(
      page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
    ).resolves.toBe('Прибрати автора 2')
    await page.keyboard.press('Enter')
    await expect(isFocused(first)).resolves.toBe(true)
    expectReadable(await authorsGeometry(page), [LONGEST_CYRILLIC])

    expect(writes).toEqual([])
  })
})
