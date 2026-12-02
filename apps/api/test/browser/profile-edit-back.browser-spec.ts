import { WEB_ORIGIN, WEB_PORT } from './browser-env'
import 'reflect-metadata'
import type { ChildProcess } from 'node:child_process'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import type { App } from 'supertest/types'
import { VALID_PASSWORD, createTestApp, sessionCookie, uniqueEmail } from '../auth.helpers'
import { url } from '../loan.helpers'
import { startWeb, stopWeb } from './web-server'

/**
 * BS-148 H: the browser's own «Назад» on `/profile/edit` with typing in the form. AUTOMATED browser
 * e2e, not manual QA: real web (`next dev`) and API (`createTestApp` in this process) over the test
 * database, real Chromium, synthetic accounts only. Nothing is substituted.
 *
 * Every case comes to the form the way a person does — `/profile`, then «Редагувати профіль» — so
 * «Назад» has the profile behind it, and presses the real «Назад» (`page.goBack()`). The tab's session
 * history is read from the Navigation API: the entries up to the current one are what «Назад» would
 * walk through, so a duplicate or a stuck entry shows up there. Phone (bottom sheet) and wide screen
 * (the bar in the form) each run every case.
 *
 * Every direct open is the first navigation of a fresh tab: a full `goto` away from a loaded page
 * crashes the headless Chromium renderer in WSL (see `loans-history-tab.browser-spec.ts`).
 *
 * Run: `pnpm --filter @bookswap/api test:browser -- profile-edit-back`. Without Chromium the test
 * FAILS (it is not skipped).
 */

let app: INestApplication<App>
let browser: Browser
let web: ChildProcess | undefined
const contexts: BrowserContext[] = []

beforeAll(async () => {
  app = await createTestApp()
  web = await startWeb(app, WEB_PORT, WEB_ORIGIN)
  browser = await chromium.launch()
}, 240_000)

afterEach(async () => {
  for (const context of contexts.splice(0)) await context.close().catch(() => undefined)
})

afterAll(async () => {
  for (const context of contexts) await context.close().catch(() => undefined)

  await browser?.close().catch(() => undefined)
  await stopWeb(web)
  await app?.close()
})

const LEAVE_QUESTION = 'Вийти без збереження?'

/** A new account each time: a saved name must not leak into the next case. */
async function signedInTab(width: number, height: number): Promise<{ tab: Page; name: string }> {
  const name = `Читачка ${String(process.pid)}`
  const response = await request(app.getHttpServer())
    .post(url('/auth/register'))
    .send({ email: uniqueEmail('bs148-back'), password: VALID_PASSWORD, displayName: name })
    .expect(201)
  const cookie = sessionCookie(response.headers)
  const separator = cookie.indexOf('=')
  const context = await browser.newContext({ viewport: { width, height } })

  contexts.push(context)
  await context.addCookies([
    { name: cookie.slice(0, separator), value: cookie.slice(separator + 1), url: WEB_ORIGIN },
  ])

  return { tab: await context.newPage(), name }
}

/** `/profile` → «Редагувати профіль», as a person gets there. */
async function openEdit(width: number, height: number): Promise<{ tab: Page; name: string }> {
  const opened = await signedInTab(width, height)
  const { tab, name } = opened

  await tab.goto(`${WEB_ORIGIN}/profile`)
  await profileHeading(tab, name).waitFor()
  await tab.waitForLoadState('networkidle')
  await tab.getByRole('link', { name: 'Редагувати профіль' }).click()
  await tab.waitForURL(`${WEB_ORIGIN}/profile/edit`)
  await nameField(tab).waitFor()
  await tab.waitForLoadState('networkidle')

  return opened
}

const nameField = (tab: Page) => tab.getByLabel('Ім’я', { exact: true })

const profileHeading = (tab: Page, name: string) =>
  tab.getByRole('heading', { name, exact: true, level: 1 })

interface TabHistory {
  /** Pathnames of the tab's session history entries, in order. */
  entries: string[]
  /** Where the tab is among them. */
  at: number
}

async function historyOf(tab: Page): Promise<TabHistory> {
  return tab.evaluate(() => {
    // Chromium's Navigation API; the DOM typings of this package do not have it.
    const { navigation } = window as unknown as {
      navigation: { entries: () => { url: string | null }[]; currentEntry: { index: number } }
    }

    return {
      entries: navigation.entries().map((entry) => new URL(entry.url ?? '').pathname),
      at: navigation.currentEntry.index,
    }
  })
}

/** What «Назад» would walk through from here: no entry twice in a row, nothing to get stuck on. */
async function behind(tab: Page): Promise<string[]> {
  const { entries, at } = await historyOf(tab)

  return entries.slice(0, at + 1)
}

/** Types into «Ім’я» and waits until the form has taken it as a change: «Зберегти» is enabled. */
async function typeDraft(tab: Page, draft: string): Promise<void> {
  await nameField(tab).fill(draft)
  await tab.waitForFunction(() =>
    Array.from(document.querySelectorAll('button')).some(
      (button) => button.textContent.trim() === 'Зберегти' && !button.disabled,
    ),
  )
}

/**
 * Waits for the focus to be on the button with this text. The bottom sheet hands the focus back when
 * its closing animation is over, not when the question is gone from the accessibility tree.
 */
async function focusReturnsTo(tab: Page, text: string): Promise<void> {
  await tab.waitForFunction(
    (expected) =>
      document.activeElement instanceof HTMLButtonElement &&
      document.activeElement.textContent.trim() === expected,
    text,
    { timeout: 5_000 },
  )
}

describe.each([
  ['phone', 390, 844],
  ['wide screen', 1440, 900],
])('%s', (_screen, width, height) => {
  it('without changes «Назад» goes back to the profile at once', async () => {
    const { tab, name } = await openEdit(width, height)

    expect(await historyOf(tab)).toEqual({ entries: ['/profile', '/profile/edit'], at: 1 })

    await tab.goBack()

    await tab.waitForURL(`${WEB_ORIGIN}/profile`)
    await profileHeading(tab, name).waitFor()
    expect(await tab.getByRole('alertdialog').count()).toBe(0)
    expect(await historyOf(tab)).toEqual({ entries: ['/profile', '/profile/edit'], at: 0 })
  })

  it('with changes «Назад» asks every time; «Продовжити редагування» keeps the draft, «Вийти без збереження» drops it', async () => {
    const { tab, name } = await openEdit(width, height)
    const draft = `${name} — чернетка`

    await typeDraft(tab, draft)
    await tab.goBack()

    const question = tab.getByRole('alertdialog', { name: LEAVE_QUESTION })

    await question.waitFor()
    expect(tab.url()).toBe(`${WEB_ORIGIN}/profile/edit`)
    expect(await question.getByRole('button').allTextContents()).toEqual(
      width < 768
        ? ['Вийти без збереження', 'Продовжити редагування']
        : ['Продовжити редагування', 'Вийти без збереження'],
    )

    await question.getByRole('button', { name: 'Продовжити редагування' }).click()

    await question.waitFor({ state: 'detached' })
    expect(tab.url()).toBe(`${WEB_ORIGIN}/profile/edit`)
    expect(await nameField(tab).inputValue()).toBe(draft)
    await focusReturnsTo(tab, 'Скасувати')
    // One entry over the form's own, not one more per question.
    expect(await historyOf(tab)).toEqual({
      entries: ['/profile', '/profile/edit', '/profile/edit'],
      at: 2,
    })

    // The next «Назад» is asked about again.
    await tab.goBack()
    await question.waitFor()
    expect(await nameField(tab).inputValue()).toBe(draft)
    expect(await historyOf(tab)).toEqual({
      entries: ['/profile', '/profile/edit', '/profile/edit'],
      at: 2,
    })

    await question.getByRole('button', { name: 'Вийти без збереження' }).click()

    await tab.waitForURL(`${WEB_ORIGIN}/profile`)
    await profileHeading(tab, name).waitFor()
    expect(await tab.getByText(draft).count()).toBe(0)
    expect(await behind(tab)).toEqual(['/profile'])
  })

  it('«Скасувати» with changes and the answer «Скасувати зміни» leave no edit entry behind', async () => {
    const { tab, name } = await openEdit(width, height)

    await typeDraft(tab, `${name} — чернетка`)
    await tab.getByRole('button', { name: 'Скасувати', exact: true }).click()

    const question = tab.getByRole('alertdialog', { name: 'Скасувати зміни?' })

    await question.getByRole('button', { name: 'Скасувати зміни' }).click()

    await tab.waitForURL(`${WEB_ORIGIN}/profile`)
    await profileHeading(tab, name).waitFor()
    // `replace` over the form's own entry, as before the guard: «Назад» does not reopen the form.
    expect(await behind(tab)).toEqual(['/profile', '/profile'])
  })

  it('after a save «Назад» from the profile does not reopen the form', async () => {
    const { tab, name } = await openEdit(width, height)
    const saved = `${name} Нова`

    await typeDraft(tab, saved)
    await tab.getByRole('button', { name: 'Зберегти', exact: true }).click()

    await tab.waitForURL(`${WEB_ORIGIN}/profile`)
    await profileHeading(tab, saved).waitFor()
    expect(await behind(tab)).toEqual(['/profile', '/profile'])

    await tab.goBack()
    await tab.waitForURL(`${WEB_ORIGIN}/profile`)
    await profileHeading(tab, saved).waitFor()
  })
})
