import { WEB_ORIGIN, WEB_PORT } from './browser-env'
import 'reflect-metadata'
import type { ChildProcess } from 'node:child_process'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import type { App } from 'supertest/types'
import { EXTERNAL_SEARCH_PROVIDERS } from '../../src/catalog/search/external/external-search-provider'
import { VALID_PASSWORD, createTestApp, sessionCookie, uniqueEmail } from '../auth.helpers'
import { FakeExternalSearchProvider } from '../lookup/fake-external-search-provider'
import { befriend, registerAccount, url, type Account } from '../loan.helpers'
import { startWeb, stopWeb } from './web-server'

/**
 * BS-133: one page geometry for the header and every page — at most 1440 CSS px wide INCLUDING the
 * gutters at any root font size, centred, the header's content edges on the page's content edges,
 * narrow forms (their width also gutters included) centred inside it, and no horizontal page scroll
 * at any width. The invitation page (canvas «Invite Page upd») is a page of that shared container: its
 * title and its card column are one centred column inside the content box.
 * The sign-in screens (canvas «Auth Page upd») are the exception: no app header, their own frame — the
 * form alone on a phone, a 480 px card on a tablet, the brand panel beside a 400 px column on a
 * desktop. The manual add form (canvas «Add Book Page NR») is a wide page with its own layout:
 * the form beside the preview on a desktop, the form alone in one column on a tablet and a phone. The add
 * search and «Уточнити дані» (canvas «Add Book Page upd») are one centred 880 px column.
 *
 * Geometry is the subject, so this runs in a real Chromium against the real web (`next dev`) and API
 * (`createTestApp` in this process) over the test database. The only stand-ins: the external title
 * search sources are in-process fakes that find nothing (no outbound call to Open Library or Google
 * Books), and two header states are produced by holding or failing `GET /auth/session` in the browser.
 *
 * Run: `pnpm --filter @bookswap/api test:browser`. Without Chromium the test FAILS (is not skipped).
 */

const WIDTHS = [320, 390, 768, 1024, 1280, 1440, 1600, 1920, 2560] as const
const THEMES = ['light', 'dark'] as const

const MAX_WIDTH = 1440
const CONTENT_WIDTH = 1120
/** The narrow forms' outer width in rem: 448 px at the default 16 px root font. */
const NARROW_MEASURE = 28
/**
 * The invitation page's column (globals.css, `.invite-page__title` / `.invite-page__body`): 520 CSS px
 * as the canvas «Invite Page upd» draws it, narrower only when the content box is; a larger root font
 * does not widen it.
 */
const INVITE_COLUMN = 520
/**
 * The add search and «Уточнити дані» (globals.css, `.add-search` / `.add-edition`): one centred column of
 * 880 CSS px as the canvas «Add Book Page upd» draws it, gutters inside; a larger root font does not widen it.
 */
const ADD_COLUMN = 880
/** The manual form's layout (globals.css, `.manual-add`), in CSS px as the canvas draws it. */
const MANUAL = {
  /** The form and the preview together never grow past this; on a wide screen they keep left. */
  maxWidth: 1040,
  preview: 300,
  columnGap: 32,
  /** The cards' padding: 24 px, 16 px on a phone. */
  cardPadding: 24,
  phoneCardPadding: 16,
  /** Side by side from this many rem of window width (`min-width: 64rem`). */
  desktopFrom: 64,
} as const
/** Sub-pixel rounding between two boxes laid out from the same values. */
const EPSILON = 0.5

/**
 * A long title of ordinary words: it must wrap inside its card, never widen the page. Not one unbroken
 * 100-letter word — that overflows a `.book` card at any container width, which is not this task's
 * geometry (reported in docs/plan/bs-133-page-container.md).
 */
const LONG_TITLE =
  'надзвичайно довга назва книжки про контейнери, відступи й адаптивну верстку, яка мусить ' +
  'переноситися на кілька рядків у картці й ніколи не розширювати сторінку'

let app: INestApplication<App>
let browser: Browser
let web: ChildProcess | undefined
let viewer: { email: string; account: Account }
let owner: Account
let token: string
let edition: { workId: string; editionId: string }
const contexts: BrowserContext[] = []

beforeAll(async () => {
  app = await createTestApp({
    configure: (builder) => {
      builder
        .overrideProvider(EXTERNAL_SEARCH_PROVIDERS)
        .useValue([
          new FakeExternalSearchProvider('OPEN_LIBRARY'),
          new FakeExternalSearchProvider('GOOGLE_BOOKS'),
        ])
    },
  })
  web = await startWeb(app, WEB_PORT, WEB_ORIGIN)
  browser = await chromium.launch()

  // Short and distinctive: the search finds exactly these books, and the token itself fits 320 px.
  token = `bs133${Date.now().toString(36)}`
  viewer = await registerViewer()

  owner = await registerAccount(app, 'br-container-owner')

  await befriend(app, owner, viewer.account)
  // A friend's copy for the catalog's results, the viewer's own one for the shelf and add search.
  await createLongTitleCopy(owner)
  edition = await createLongTitleCopy(viewer.account)
}, 240_000)

// Each test's pages are closed when it ends: left open to `afterAll`, the contexts of every width and
// theme pile up in one Chromium for the whole file.
afterEach(async () => {
  for (const context of contexts.splice(0)) await context.close().catch(() => undefined)
})

afterAll(async () => {
  for (const context of contexts) await context.close().catch(() => undefined)

  await browser?.close().catch(() => undefined)
  await stopWeb(web)
  await app?.close()
})

async function registerViewer(): Promise<{ email: string; account: Account }> {
  const email = uniqueEmail('br-container')
  const response = await request(app.getHttpServer())
    .post(url('/auth/register'))
    .send({ email, password: VALID_PASSWORD, displayName: 'Перевірка контейнера' })
    .expect(201)

  return {
    email,
    account: {
      id: (response.body as { user: { id: string } }).user.id,
      cookie: sessionCookie(response.headers),
      displayName: 'Перевірка контейнера',
    },
  }
}

async function createLongTitleCopy(
  account: Account,
): Promise<{ workId: string; editionId: string }> {
  const work = await request(app.getHttpServer())
    .post(url('/works'))
    .set('Cookie', account.cookie)
    .send({
      title: `${token} ${LONG_TITLE}`,
      origLang: 'uk',
      authors: [{ name: `Автор ${token}` }],
    })
    .expect(201)
  const workId = (work.body as { work: { id: string } }).work.id
  const created = await request(app.getHttpServer())
    .post(url(`/works/${workId}/editions`))
    .set('Cookie', account.cookie)
    .send({ publisher: 'Видавництво з дуже довгою назвою без скорочень', year: 2024 })
    .expect(201)
  const editionId = (created.body as { edition: { id: string } }).edition.id

  await request(app.getHttpServer())
    .post(url('/me/library'))
    .set('Cookie', account.cookie)
    .send({ editionId, visibility: 'FRIENDS' })
    .expect(201)

  return { workId, editionId }
}

async function openContext(
  width: number,
  theme: (typeof THEMES)[number],
  signedIn: boolean,
  fontSize?: number,
): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 900 } })

  contexts.push(context)
  await context.addInitScript((value) => {
    window.localStorage.setItem('bookswap-theme', value)
  }, theme)

  const page = await context.newPage()

  // The browser's own default font size, as a reader sets it: it moves rem AND rem media queries.
  if (fontSize !== undefined) await setDefaultFontSize(page, fontSize)

  if (signedIn) {
    await page.goto(`${WEB_ORIGIN}/login`)
    await page.waitForLoadState('networkidle')
    await page.getByLabel('Електронна пошта').fill(viewer.email)
    await page.getByLabel('Пароль', { exact: true }).fill(VALID_PASSWORD)
    await page.getByRole('button', { name: 'Увійти' }).click()
    await page.waitForURL((address) => !address.pathname.startsWith('/login'))
  }

  return page
}

/**
 * Chromium's default font-size preference for this page (CDP); 16 px is the browser default. The
 * override lives as long as its session, so the session stays attached until the context closes.
 */
async function setDefaultFontSize(page: Page, standard: number): Promise<void> {
  const session = await page.context().newCDPSession(page)

  await session.send('Page.setFontSizes', { fontSizes: { standard } })
}

interface Box {
  left: number
  right: number
  width: number
  /** The edges of the content box: the border box minus the horizontal padding. */
  contentLeft: number
  contentRight: number
  paddingLeft: number
  paddingRight: number
}

interface Geometry {
  viewport: number
  /** The computed root font size: what 1rem resolves to on this page. */
  rootFont: number
  pageOverflow: number
  theme: string
  mains: number
  header: Box
  headerScrollOverflow: number
  main: Box
  /** Cards, list rows and fields that stick out of the main's content box. */
  sticking: string[]
}

function geometry(page: Page): Promise<Geometry> {
  return page.evaluate((): Geometry => {
    const box = (element: Element): Box => {
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      const paddingLeft = parseFloat(style.paddingLeft)
      const paddingRight = parseFloat(style.paddingRight)

      return {
        left: rect.left,
        right: rect.right,
        width: rect.width,
        contentLeft: rect.left + paddingLeft,
        contentRight: rect.right - paddingRight,
        paddingLeft,
        paddingRight,
      }
    }
    const header = document.querySelector('[aria-label="Основні дії"] > .page-container')
    const main = document.querySelector('main')

    if (header === null || main === null) throw new Error('No header container or no main')

    const mainBox = box(main)
    const sticking = [...main.querySelectorAll('li, input, [data-slot="select-trigger"]')]
      // A wide table scrolls inside its own frame (`.matrix-scroll`): its cells may run past the edge.
      .filter((element) => element.closest('.matrix-scroll') === null)
      // Base UI's form inputs behind a select: visually hidden, never laid out with the page.
      .filter((element) => element.closest('[aria-hidden="true"]') === null)
      .filter((element) => {
        const rect = element.getBoundingClientRect()

        return (
          rect.width > 0 &&
          (rect.left < mainBox.contentLeft - 0.5 || rect.right > mainBox.contentRight + 0.5)
        )
      })
      .map((element) => (element.textContent ?? element.tagName).slice(0, 60))

    return {
      viewport: document.documentElement.clientWidth,
      rootFont: parseFloat(getComputedStyle(document.documentElement).fontSize),
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
      mains: document.querySelectorAll('main').length,
      header: box(header),
      headerScrollOverflow: header.scrollWidth - header.clientWidth,
      main: mainBox,
      sticking,
    }
  })
}

/**
 * 1rem up to a 30rem-wide window, 1.5rem past it: 16/24 px at the default font. The pages here move
 * the font through the browser preference, so the media query's rem is the root font as well.
 */
function expectedGutter(viewport: number, rootFont: number): number {
  return viewport <= 30 * rootFont ? rootFont : 1.5 * rootFont
}

/** The shared container: full width up to 1440 px with the gutters inside, equal margins past it. */
function expectSharedContainer(box: Box, found: Geometry): void {
  const width = Math.min(found.viewport, MAX_WIDTH)
  const gutter = expectedGutter(found.viewport, found.rootFont)

  expect(box.width).toBeLessThanOrEqual(MAX_WIDTH)
  expect(Math.abs(box.width - width)).toBeLessThan(EPSILON)
  expect(Math.abs(box.left - (found.viewport - box.right))).toBeLessThan(EPSILON)
  expect(box.paddingLeft).toBe(gutter)
  expect(box.paddingRight).toBe(gutter)
}

function expectPageBasics(found: Geometry, theme: string): void {
  expect(found.theme).toBe(theme)
  expect(found.mains).toBe(1)
  expect(found.pageOverflow).toBe(0)
  expect(found.headerScrollOverflow).toBeLessThanOrEqual(0)
  expect(found.sticking).toEqual([])
  expectSharedContainer(found.header, found)
}

/** A standard page: the same box as the header, so the content edges match exactly. */
function expectWidePage(found: Geometry, theme: string): void {
  expectPageBasics(found, theme)
  expectSharedContainer(found.main, found)
  expect(Math.abs(found.main.contentLeft - found.header.contentLeft)).toBeLessThan(EPSILON)
  expect(Math.abs(found.main.contentRight - found.header.contentRight)).toBeLessThan(EPSILON)
}

/**
 * A form: its own outer width (`measure` rem, gutters included), the shared gutters inside it,
 * centred in the shared container and never outside the header's edges.
 */
function expectMeasuredPage(found: Geometry, theme: string, measure: number): void {
  expectCentredColumn(found, theme, measure * found.rootFont)
}

/** A centred column of `maxWidth` CSS px at most, the shared gutters inside, within the header's edges. */
function expectCentredColumn(found: Geometry, theme: string, maxWidth: number): void {
  expectPageBasics(found, theme)

  const container = Math.min(found.viewport, MAX_WIDTH)
  const outer = Math.min(maxWidth, container)
  const gutter = expectedGutter(found.viewport, found.rootFont)
  const content = found.main.contentRight - found.main.contentLeft
  const centre = (found.main.left + found.main.right) / 2
  const containerCentre = (found.header.left + found.header.right) / 2

  expect(Math.abs(found.main.width - outer)).toBeLessThan(EPSILON)
  expect(found.main.paddingLeft).toBe(gutter)
  expect(found.main.paddingRight).toBe(gutter)
  expect(Math.abs(content - (outer - 2 * gutter))).toBeLessThan(EPSILON)
  expect(Math.abs(centre - containerCentre)).toBeLessThan(EPSILON)
  expect(found.main.left).toBeGreaterThanOrEqual(found.header.left - EPSILON)
  expect(found.main.right).toBeLessThanOrEqual(found.header.right + EPSILON)
  expect(found.main.contentLeft).toBeGreaterThanOrEqual(found.header.contentLeft - EPSILON)
  expect(found.main.contentRight).toBeLessThanOrEqual(found.header.contentRight + EPSILON)
}

interface Rect {
  left: number
  right: number
  top: number
  width: number
}

interface InviteColumn {
  title: Rect
  body: Rect
}

function inviteColumn(page: Page): Promise<InviteColumn> {
  return page.evaluate((): InviteColumn => {
    const rect = (element: Element): Rect => {
      const { left, right, top, width } = element.getBoundingClientRect()

      return { left, right, top, width }
    }
    const title = document.querySelector('main > .invite-page__title')
    const body = document.querySelector('main > .invite-page__body')

    if (title === null || body === null) throw new Error('No invitation title or body')

    return { title: rect(title), body: rect(body) }
  })
}

/**
 * Inside the shared container, the invitation's title and its body (the card, the skeleton, a notice)
 * are each `min(INVITE_COLUMN, content width)` CSS px wide and centred on the content box.
 */
function expectInviteColumn(found: Geometry, column: InviteColumn): void {
  const content = found.main.contentRight - found.main.contentLeft
  const width = Math.min(INVITE_COLUMN, content)
  const centre = (found.main.contentLeft + found.main.contentRight) / 2

  for (const part of [column.title, column.body]) {
    expect(Math.abs(part.width - width)).toBeLessThan(EPSILON)
    expect(Math.abs((part.left + part.right) / 2 - centre)).toBeLessThan(EPSILON)
  }
}

interface ManualLayout {
  layout: Rect
  form: Rect
  /** `null` when no preview is rendered at all. */
  preview: Rect | null
  /** Each card's left and right padding. */
  cardPaddings: number[][]
  /** Fields, buttons and cards that stick out of the form's column. */
  outsideForm: string[]
}

function manualLayout(page: Page): Promise<ManualLayout> {
  return page.evaluate((): ManualLayout => {
    const rect = (element: Element): Rect => {
      const { left, right, top, width } = element.getBoundingClientRect()

      return { left, right, top, width }
    }
    const layout = document.querySelector('.manual-add__layout')
    const form = document.querySelector('form.manual-add__form')
    const preview = document.querySelector('aside[aria-label="Попередній перегляд"]')

    if (layout === null || form === null) throw new Error('No manual form layout')

    const formRect = rect(form)

    return {
      layout: rect(layout),
      form: formRect,
      preview: preview === null ? null : rect(preview),
      cardPaddings: [...form.querySelectorAll('.manual-add__card')].map((card) => {
        const style = getComputedStyle(card)

        return [parseFloat(style.paddingLeft), parseFloat(style.paddingRight)]
      }),
      outsideForm: [...form.querySelectorAll('.manual-add__card, input, textarea, button, a')]
        // Base UI's form inputs behind a select: visually hidden, never laid out with the page.
        .filter((element) => element.closest('[aria-hidden="true"]') === null)
        .filter((element) => {
          const box = element.getBoundingClientRect()

          return (
            box.width > 0 && (box.left < formRect.left - 0.5 || box.right > formRect.right + 0.5)
          )
        })
        .map((element) => (element.textContent || element.tagName).slice(0, 60)),
    }
  })
}

/**
 * The manual form: a wide page (the shared container and gutters, the header's edges), the form's
 * layout from the content's left edge, at most `MANUAL.maxWidth` wide. A desktop puts the preview
 * beside the form; below it the form is the only column and no preview is rendered.
 */
function expectManualLayout(found: Geometry, manual: ManualLayout, theme: string): void {
  expectWidePage(found, theme)

  const content = found.main.contentRight - found.main.contentLeft
  const desktop = found.viewport >= MANUAL.desktopFrom * found.rootFont
  const phone = found.viewport <= 30 * found.rootFont
  const padding = phone ? MANUAL.phoneCardPadding : MANUAL.cardPadding

  expect(Math.abs(manual.layout.left - found.main.contentLeft)).toBeLessThan(EPSILON)
  expect(Math.abs(manual.layout.width - Math.min(content, MANUAL.maxWidth))).toBeLessThan(EPSILON)
  expect(Math.abs(manual.form.left - manual.layout.left)).toBeLessThan(EPSILON)
  expect(manual.outsideForm).toEqual([])
  expect(manual.cardPaddings.length).toBeGreaterThan(0)
  expect(manual.cardPaddings).toEqual(manual.cardPaddings.map(() => [padding, padding]))

  if (desktop) {
    const preview = manual.preview

    if (preview === null) throw new Error('No preview on a desktop')

    // Side by side: the form, the gap, the preview at its width, both starting at the layout's top.
    expect(Math.abs(preview.width - MANUAL.preview)).toBeLessThan(EPSILON)
    expect(Math.abs(preview.left - manual.form.right - MANUAL.columnGap)).toBeLessThan(EPSILON)
    expect(Math.abs(preview.right - manual.layout.right)).toBeLessThan(EPSILON)
    expect(Math.abs(preview.top - manual.form.top)).toBeLessThan(EPSILON)
  } else {
    // One column: the form takes the layout's whole width; there is no preview to hide.
    expect(manual.preview).toBeNull()
    expect(Math.abs(manual.form.width - manual.layout.width)).toBeLessThan(EPSILON)
  }
}

/** Opens the manual form and waits until its layout settles: the preview appears after hydration. */
async function visitManual(page: Page, theme: string): Promise<void> {
  const found = await visit(page, '/catalog/new?mode=manual', 'Додати книжку вручну')

  if (found.viewport >= MANUAL.desktopFrom * found.rootFont) {
    await page.getByRole('complementary', { name: 'Попередній перегляд' }).waitFor()
  }

  expectManualLayout(await geometry(page), await manualLayout(page), theme)
}

async function visit(page: Page, path: string, heading: string): Promise<Geometry> {
  await open(page, path, heading)

  return geometry(page)
}

async function open(page: Page, path: string, heading: string): Promise<void> {
  await page.goto(`${WEB_ORIGIN}${path}`)
  await page.getByRole('heading', { level: 1, name: heading }).waitFor()
  await page.waitForLoadState('networkidle')
}

/** The sign-in frame (globals.css, `.auth-screen`), in CSS px as the canvas draws it. */
const AUTH = {
  /** The phone's side padding; the form has no card there. */
  phonePadding: 24,
  tabletCard: 480,
  tabletCardPadding: 40,
  desktopColumn: 400,
  /** The form column's side padding beside the brand panel. */
  desktopPadding: 32,
  /** A card from this many rem of window width, the brand panel from the second. */
  tabletFrom: 40,
  desktopFrom: 64,
} as const

interface AuthGeometry {
  viewport: number
  rootFont: number
  pageOverflow: number
  theme: string
  mains: number
  /** App headers on the page: none on a sign-in screen. */
  headers: number
  /** `null` while the brand panel is not laid out (below a desktop). */
  brand: Rect | null
  card: Rect & { right: number; paddingLeft: number; paddingRight: number }
  /** Fields, buttons and links that stick out of the card's content box. */
  outsideCard: string[]
}

function authGeometry(page: Page): Promise<AuthGeometry> {
  return page.evaluate((): AuthGeometry => {
    const card = document.querySelector('.auth-card')
    const brand = document.querySelector('.auth-brand')

    if (card === null || brand === null) throw new Error('No sign-in frame')

    const cardRect = card.getBoundingClientRect()
    const cardStyle = getComputedStyle(card)
    const paddingLeft = parseFloat(cardStyle.paddingLeft)
    const paddingRight = parseFloat(cardStyle.paddingRight)
    const brandRect = brand.getBoundingClientRect()

    return {
      viewport: document.documentElement.clientWidth,
      rootFont: parseFloat(getComputedStyle(document.documentElement).fontSize),
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
      mains: document.querySelectorAll('main').length,
      headers: document.querySelectorAll('[aria-label="Основні дії"]').length,
      brand:
        brandRect.width === 0
          ? null
          : {
              left: brandRect.left,
              right: brandRect.right,
              top: brandRect.top,
              width: brandRect.width,
            },
      card: {
        left: cardRect.left,
        right: cardRect.right,
        top: cardRect.top,
        width: cardRect.width,
        paddingLeft,
        paddingRight,
      },
      outsideCard: [...card.querySelectorAll('input, button, a')]
        .filter((element) => {
          const box = element.getBoundingClientRect()

          return (
            box.width > 0 &&
            (box.left < cardRect.left + paddingLeft - 0.5 ||
              box.right > cardRect.right - paddingRight + 0.5)
          )
        })
        .map((element) => (element.textContent || element.tagName).slice(0, 60)),
    }
  })
}

/** The sign-in frame at this width: which layout, the column's width and centre, nothing outside. */
function expectAuthScreen(found: AuthGeometry, theme: string): void {
  expect(found.theme).toBe(theme)
  expect(found.mains).toBe(1)
  expect(found.headers).toBe(0)
  expect(found.pageOverflow).toBe(0)
  expect(found.outsideCard).toEqual([])

  const viewport = found.viewport
  const { card } = found

  if (viewport >= AUTH.desktopFrom * found.rootFont) {
    const brand = found.brand

    if (brand === null) throw new Error('No brand panel on a desktop')

    const half = viewport / 2

    expect(Math.abs(brand.left)).toBeLessThan(EPSILON)
    expect(Math.abs(brand.width - half)).toBeLessThan(EPSILON)
    expect(
      Math.abs(card.width - Math.min(AUTH.desktopColumn, half - 2 * AUTH.desktopPadding)),
    ).toBeLessThan(EPSILON)
    expect(Math.abs((card.left + card.right) / 2 - (half + viewport) / 2)).toBeLessThan(EPSILON)
    expect([card.paddingLeft, card.paddingRight]).toEqual([0, 0])
  } else if (viewport >= AUTH.tabletFrom * found.rootFont) {
    expect(found.brand).toBeNull()
    expect(
      Math.abs(card.width - Math.min(AUTH.tabletCard, viewport - 2 * AUTH.phonePadding)),
    ).toBeLessThan(EPSILON)
    expect(Math.abs(card.left - (viewport - card.right))).toBeLessThan(EPSILON)
    expect([card.paddingLeft, card.paddingRight]).toEqual([
      AUTH.tabletCardPadding,
      AUTH.tabletCardPadding,
    ])
  } else {
    expect(found.brand).toBeNull()
    expect(Math.abs(card.left - AUTH.phonePadding)).toBeLessThan(EPSILON)
    expect(Math.abs(card.width - (viewport - 2 * AUTH.phonePadding))).toBeLessThan(EPSILON)
    expect([card.paddingLeft, card.paddingRight]).toEqual([0, 0])
  }
}

/** Every sign-in screen a guest can open without a token from a letter, plus the two without one. */
const AUTH_SCREENS = [
  ['/login', 'Вхід'],
  ['/register', 'Реєстрація'],
  ['/forgot-password', 'Відновлення пароля'],
  ['/reset-password?token=browser-spec', 'Новий пароль'],
  ['/reset-password', 'Посилання неповне'],
  ['/verify-email', 'Посилання неповне'],
  ['/verify-email?token=browser-spec', 'Підтвердження пошти'],
] as const

/** The guest page with the app header: the invitation page, without a token. */
const INVITE_GUEST_PAGE = ['/invite', 'Запрошення до BookSwap'] as const

/**
 * The guest page with a narrow form and the app header: the guest loan confirmation. Opened without a
 * token — every phase of it is the same `main.page.page--narrow`, so its geometry needs no loan.
 */
const NARROW_GUEST_PAGE = ['/guest-loan-confirmation', 'Підтвердження отримання книжки'] as const

describe('BS-133: shared page container', () => {
  it.each([390, 1440, 1920])(
    'library and settings share a content edge at %i px',
    async (width) => {
      const page = await openContext(width, 'light', true)

      for (const path of ['/library', '/loans', '/loans?tab=history', '/wishlist']) {
        const found = await visit(page, path, 'Моя бібліотека')
        const nav = await page.getByRole('navigation', { name: 'Розділи бібліотеки' }).boundingBox()
        const contentWidth = Math.min(
          CONTENT_WIDTH,
          found.main.contentRight - found.main.contentLeft,
        )

        expectWidePage(found, 'light')
        expect(nav?.width).toBeCloseTo(contentWidth)
        expect(nav?.x).toBeCloseTo((found.viewport - contentWidth) / 2)
      }

      for (const [path, heading] of [
        ['/library/imports', 'Імпорт бібліотеки'],
        ['/notifications/settings', 'Налаштування сповіщень'],
      ] as const) {
        const found = await visit(page, path, heading)
        const gutter = expectedGutter(found.viewport, found.rootFont)

        expectCentredColumn(found, 'light', CONTENT_WIDTH + 2 * gutter)
      }
    },
  )

  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      it(`guest header and the invitation page, ${String(width)} px, ${theme} theme`, async () => {
        const page = await openContext(width, theme, false)
        const found = await visit(page, ...INVITE_GUEST_PAGE)

        // Two checks apart: <main> is the shared container, then the invitation's column inside it.
        expectWidePage(found, theme)
        expectInviteColumn(found, await inviteColumn(page))
      })

      it(`guest header and a narrow form, ${String(width)} px, ${theme} theme`, async () => {
        const page = await openContext(width, theme, false)

        expectMeasuredPage(await visit(page, ...NARROW_GUEST_PAGE), theme, NARROW_MEASURE)
      })

      it(`sign-in screens without the app header, ${String(width)} px, ${theme} theme`, async () => {
        const page = await openContext(width, theme, false)

        for (const [path, heading] of AUTH_SCREENS) {
          await open(page, path, heading)
          expectAuthScreen(await authGeometry(page), theme)
        }
      })

      it(`signed-in header, wide pages and add-book forms, ${String(width)} px, ${theme} theme`, async () => {
        const page = await openContext(width, theme, true)
        const add = new URLSearchParams({ q: token })
        const refine = new URLSearchParams(edition)

        // Wide: the library and the catalog with a friend's long title.
        expectWidePage(await visit(page, '/library', 'Моя бібліотека'), theme)
        expectWidePage(await visit(page, `/catalog?q=${token}`, 'Каталог'), theme)
        await page
          .getByRole('link', { name: new RegExp(token) })
          .first()
          .waitFor()
        expectWidePage(await geometry(page), theme)
        await page.goto(`${WEB_ORIGIN}/catalog/new?${add.toString()}`)
        await page
          .getByRole('button', { name: new RegExp(token) })
          .first()
          .waitFor()
        await page.waitForLoadState('networkidle')
        // The add search and «Уточнити дані»: the canvas column. Manual entry: its own canvas layout.
        expectCentredColumn(await geometry(page), theme, ADD_COLUMN)
        await visitManual(page, theme)
        expectCentredColumn(
          await visit(page, `/catalog/new?${refine.toString()}`, 'Уточнити дані'),
          theme,
          ADD_COLUMN,
        )
      })
    }
  }

  // The cap is CSS px: a reader's larger default font scales the gutters and the text, not the cap.
  for (const fontSize of [16, 20]) {
    it(`the 1440 px cap holds at a ${String(fontSize)} px root font`, async () => {
      for (const width of [1600, 1920, 2560]) {
        const guest = await openContext(width, 'light', false, fontSize)

        try {
          const invite = await visit(guest, ...INVITE_GUEST_PAGE)

          expect(invite.rootFont).toBe(fontSize)
          expectWidePage(invite, 'light')
          // The container's gutters follow the font; the invitation's 520 px column does not.
          expectInviteColumn(invite, await inviteColumn(guest))

          // A narrow form's measure is rem: it grows with the font, inside the same 1440 px cap.
          const narrow = await visit(guest, ...NARROW_GUEST_PAGE)

          expect(narrow.rootFont).toBe(fontSize)
          expectMeasuredPage(narrow, 'light', NARROW_MEASURE)

          // The sign-in frame has no 1440 px cap: two halves of the window, the form column in px.
          await open(guest, '/login', 'Вхід')
          const signIn = await authGeometry(guest)

          expect(signIn.rootFont).toBe(fontSize)
          expectAuthScreen(signIn, 'light')
        } finally {
          // Each scenario owns its context: the font preference never reaches another test.
          await guest.context().close()
        }

        const member = await openContext(width, 'light', true, fontSize)

        try {
          const library = await visit(member, '/library', 'Моя бібліотека')

          expect(library.rootFont).toBe(fontSize)
          expectWidePage(library, 'light')
          await visitManual(member, 'light')
          // «Уточнити дані»: the canvas column is CSS px, so the larger font does not widen it.
          expectCentredColumn(
            await visit(
              member,
              `/catalog/new?${new URLSearchParams(edition).toString()}`,
              'Уточнити дані',
            ),
            'light',
            ADD_COLUMN,
          )
        } finally {
          await member.context().close()
        }
      }
    })
  }

  it.each(THEMES)('pending pages keep the canvas palette in the %s theme', async (theme) => {
    const page = await openContext(1440, theme, true)
    const expectedBackground = theme === 'dark' ? 'rgb(23, 27, 24)' : 'rgb(250, 249, 246)'

    async function palette(): Promise<string[]> {
      return page.evaluate(() => {
        const nav = document.querySelector('[aria-label="Основні дії"]')

        if (nav === null) throw new Error('No app header')

        const body = getComputedStyle(document.body)
        const header = getComputedStyle(nav)

        return [body.backgroundColor, body.color, header.backgroundColor, header.borderBottomColor]
      })
    }

    async function whileSessionLoads(path: string, notice: string): Promise<string[]> {
      let release: () => void = () => undefined
      const held = new Promise<void>((resolve) => {
        release = resolve
      })

      await page.route('**/auth/session', async (route) => {
        await held
        await route.continue().catch(() => undefined)
      })

      try {
        await page.goto(`${WEB_ORIGIN}${path}`)
        await page.getByText(notice, { exact: true }).waitFor()

        const pending = await palette()

        expect(pending[0]).toBe(expectedBackground)
        expect(pending[2]).toBe(expectedBackground)

        return pending
      } finally {
        release()
        await page.unroute('**/auth/session')
      }
    }

    // Both the legacy library link and its canonical friend profile use the same waiting shell.
    const legacy = await whileSessionLoads(`/users/${owner.id}/library`, 'Завантажую…')

    await page.getByRole('heading', { level: 1, name: owner.displayName }).waitFor()
    expect(await palette()).toEqual(legacy)

    const canonical = await whileSessionLoads(new URL(page.url()).pathname, 'Завантажую…')

    await page.getByRole('heading', { level: 1, name: owner.displayName }).waitFor()
    expect(await palette()).toEqual(canonical)

    // The add-book session notice and the loaded search also share a palette.
    const add = await whileSessionLoads('/catalog/new', 'Перевіряю сесію…')

    await page
      .getByText(
        'Знайдіть книжку в каталозі BookSwap або у відкритих джерелах — дані підставимо самі.',
      )
      .waitFor()
    expect(await palette()).toEqual(add)
  })

  it('the loading and the session-error header states use the same container', async () => {
    for (const width of [320, 1920]) {
      // Loading: the session request is held, so the header stays on its skeleton while measured.
      const loading = await openContext(width, 'light', false)
      let release: () => void = () => undefined
      const held = new Promise<void>((resolve) => {
        release = resolve
      })

      await loading.route('**/auth/session', async (route) => {
        await held
        // The page may already be gone by then: nothing is left to answer.
        await route.continue().catch(() => undefined)
      })
      await loading.goto(`${WEB_ORIGIN}${INVITE_GUEST_PAGE[0]}`)
      await loading.locator('[aria-label="Основні дії"][aria-busy="true"]').waitFor()
      const skeleton = await geometry(loading)

      expectWidePage(skeleton, 'light')
      expectInviteColumn(skeleton, await inviteColumn(loading))
      release()

      // Session error: the request fails, the header falls back to the guest links.
      const failed = await openContext(width, 'light', false)

      await failed.route('**/auth/session', (route) => route.abort())
      await failed.goto(`${WEB_ORIGIN}/catalog/new`)
      await failed.getByRole('link', { name: 'Увійти' }).first().waitFor()
      await failed.waitForLoadState('networkidle')
      expectWidePage(await geometry(failed), 'light')
    }
  })

  it('a wide table scrolls inside its own frame, not the page, at 320 px', async () => {
    const page = await openContext(320, 'light', true)
    const found = await visit(page, '/notifications/settings', 'Налаштування сповіщень')
    const frame = await page
      .locator('.matrix-scroll')
      .evaluate((element) => ({ overflowX: getComputedStyle(element).overflowX }))

    expectWidePage(found, 'light')
    expect(frame.overflowX).toBe('auto')
  })

  it('keyboard focus on the edge controls stays fully on screen', async () => {
    for (const width of [320, 1920]) {
      const page = await openContext(width, 'light', true)

      await visit(page, '/library', 'Моя бібліотека')
      await page.locator('body').focus()
      await page.keyboard.press('Tab')

      const focus = await page.evaluate(() => {
        const element = document.activeElement

        if (element === null) throw new Error('Nothing focused')

        const rect = element.getBoundingClientRect()
        const style = getComputedStyle(element)
        const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)

        return {
          label: element.getAttribute('aria-label') ?? element.textContent,
          ring: style.outlineStyle !== 'none' || style.boxShadow !== 'none',
          left: rect.left - ring,
          right: rect.right + ring,
          viewport: document.documentElement.clientWidth,
        }
      })

      // At 320 px the first stop is the menu button, wider it is the logo: either way the left edge.
      expect(focus.ring).toBe(true)
      expect(focus.left).toBeGreaterThanOrEqual(0)
      expect(focus.right).toBeLessThanOrEqual(focus.viewport)
    }
  })
})
