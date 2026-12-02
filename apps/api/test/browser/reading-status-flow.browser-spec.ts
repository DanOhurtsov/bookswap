import { WEB_ORIGIN, WEB_PORT } from './browser-env'
import 'reflect-metadata'
import type { ChildProcess } from 'node:child_process'
import {
  chromium,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from 'playwright-core'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import type { App } from 'supertest/types'
import { PrismaService } from '../../src/prisma/prisma.service'
import { VALID_PASSWORD, createTestApp, sessionCookie, uniqueEmail } from '../auth.helpers'
import {
  befriend,
  createShelfCopy,
  handedOverLoan,
  registerAccount,
  url,
  type Account,
} from '../loan.helpers'
import { startWeb, stopWeb } from './web-server'

/**
 * Stage 10, 10j.2: АВТОМАТИЧНИЙ браузерний e2e основного шляху особистого статусу читання — НЕ ручне QA.
 * Реальні web (`next dev`) і API (`createTestApp` у цьому процесі) поверх тестової БД, справжній Chromium,
 * лише синтетичні акаунти з `uniqueEmail`; жодної пошти поза локальним `DevEmailSender` (browser-env.ts).
 *
 * Шлях: читач ставить «Прочитано» на сторінці твору (тег «Була позичена») → головна, відкрита з навігації,
 * рахує твір у «Прочитано» → змінює статус на «Читаю» → головна показує оновлення без перезавантаження.
 * Окремо: власник примірника на тій самій сторінці твору не бачить статусу читача (R-8).
 *
 * BS-140: статус — один Select замість трьох кнопок; без запису він показує «Вказати статус читання».
 * BS-145: окремого «Списку читання» немає — ні в навігації, ні за старою адресою (вона веде в бібліотеку);
 * лічильники статусів — на головній.
 *
 * Запуск: `pnpm --filter @bookswap/api test:browser`. Без Chromium тест ПАДАЄ (не пропускається).
 */

let app: INestApplication<App>
let browser: Browser
let web: ChildProcess | undefined
let prisma: PrismaService
const contexts: BrowserContext[] = []

beforeAll(async () => {
  app = await createTestApp()
  prisma = app.get(PrismaService)
  web = await startWeb(app, WEB_PORT, WEB_ORIGIN)
  browser = await chromium.launch()
}, 240_000)

afterAll(async () => {
  for (const context of contexts) await context.close().catch(() => undefined)

  await browser?.close().catch(() => undefined)
  await stopWeb(web)
  await app?.close()
})

interface Reader extends Account {
  email: string
}

async function registerReader(): Promise<Reader> {
  const email = uniqueEmail('br-reader')
  const displayName = `Читач ${String(process.pid)}-${String(Date.now())}`
  const response = await request(app.getHttpServer())
    .post(url('/auth/register'))
    .send({ email, password: VALID_PASSWORD, displayName })
    .expect(201)

  return {
    id: (response.body as { user: { id: string } }).user.id,
    cookie: sessionCookie(response.headers),
    displayName,
    email,
  }
}

async function newPage(): Promise<Page> {
  const context = await browser.newContext()

  contexts.push(context)

  return context.newPage()
}

async function settle(page: Page): Promise<void> {
  // Кнопки працюють лише після гідрації: клік до неї — дія в нікуди.
  await page.waitForLoadState('networkidle')
}

async function login(page: Page, email: string): Promise<void> {
  await page.goto(`${WEB_ORIGIN}/login`)
  await settle(page)
  await page.getByLabel('Електронна пошта').fill(email)
  await page.getByLabel('Пароль', { exact: true }).fill(VALID_PASSWORD)
  await page.getByRole('button', { name: 'Увійти' }).click()
  await page.waitForURL((address) => !address.pathname.startsWith('/login'))
}

/** The work page's own status: three radios in a group (canvas «Work Page upd»; BS-140 had a select). */
function statusControl(page: Page): Locator {
  return page.getByRole('radiogroup', { name: 'Мій статус читання' })
}

async function openWork(page: Page, workId: string): Promise<void> {
  await page.goto(`${WEB_ORIGIN}/works/${workId}`)
  await statusControl(page).waitFor()
  await settle(page)
}

async function setStatus(page: Page, label: 'Читаю' | 'Прочитано'): Promise<void> {
  await statusControl(page).getByRole('radio', { name: label, exact: true }).click()
  await page.getByText(`Збережено: «${label}».`).waitFor()
}

async function expectShown(page: Page, label: string): Promise<void> {
  await statusControl(page)
    .getByRole('radio', { name: label, exact: true, checked: true })
    .waitFor()
}

/** BS-140: with no record the status is not set — no option is chosen, not «Не прочитано». */
async function expectUnset(page: Page): Promise<void> {
  await statusControl(page).getByRole('radio').first().waitFor()
  expect(await statusControl(page).getByRole('radio', { checked: true }).count()).toBe(0)
}

function statsSection(page: Page): Locator {
  return page.getByRole('region', { name: 'Моє читання' })
}

/** The count beside a status label on the home page. */
async function expectCount(page: Page, label: string, count: number): Promise<void> {
  await statsSection(page)
    .locator('div', { has: page.getByText(label, { exact: true }) })
    .locator('dd', { hasText: new RegExp(`^${String(count)}$`) })
    .waitFor()
}

/** Client-side navigation through the header, so «without a reload» means what it says. */
async function goHome(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Головна', exact: true }).first().click()
  await page.waitForURL(`${WEB_ORIGIN}/`)
}

describe('Stage 10 (10j.2): браузерний шлях особистого статусу читання', () => {
  it('READ на сторінці твору → головна з навігації → зміна на READING → оновлена головна', async () => {
    const owner = await registerAccount(app, 'br-owner')
    const reader = await registerReader()

    await befriend(app, owner, reader)

    const shelf = await createShelfCopy(app, owner)

    // Фактична передача — підстава тега «Була позичена» (R-5); статус вона НЕ ставить (R-3).
    await handedOverLoan(app, owner, reader, shelf.copyId)

    const page = await newPage()

    await login(page, reader.email)
    await openWork(page, shelf.workId)

    // Q16: розділ передач перейменовано; блок власників лишився — тепер «У друзів».
    await page.getByRole('heading', { name: 'Хто брав цю книжку' }).waitFor()
    await page.getByRole('heading', { name: 'У друзів', exact: true }).waitFor()
    expect(await page.getByText('Хто з друзів це читав').count()).toBe(0)

    // BS-140: без запису статус не встановлено — не «Не прочитано».
    await expectUnset(page)
    await page.getByText('Була позичена').waitFor()

    await setStatus(page, 'Прочитано')
    await expectShown(page, 'Прочитано')

    // Повторне зчитування з сервера, а не лише локальний стан.
    await page.reload()
    await statusControl(page).waitFor()
    await expectShown(page, 'Прочитано')

    // BS-145: no separate reading list in the navigation. BS-136: «Друзі» is in the header's main
    // navigation, not in the profile menu.
    await settle(page)
    await page.getByRole('button', { name: /Відкрити меню профілю/ }).click()
    const profileMenu = page.getByRole('menu')
    await profileMenu.waitFor()
    await profileMenu.getByRole('menuitem', { name: 'Профіль' }).waitFor()
    expect(await profileMenu.getByRole('menuitem', { name: 'Список читання' }).count()).toBe(0)
    expect(await profileMenu.getByRole('menuitem', { name: 'Друзі' }).count()).toBe(0)
    await page.keyboard.press('Escape')
    await profileMenu.waitFor({ state: 'hidden' })

    const headerFriends = page
      .locator('[aria-label="Основні дії"] nav')
      .getByRole('link', { name: 'Друзі', exact: true })
    await headerFriends.waitFor()
    expect(await headerFriends.getAttribute('href')).toBe('/friends')

    // Лічильники — на головній, відкритій з навігації.
    await goHome(page)
    await expectCount(page, 'Прочитано', 1)
    await expectCount(page, 'Читаю', 0)
    await expectCount(page, 'Не прочитано', 0)

    // Зміна статусу на сторінці твору — і повернення на головну без перезавантаження: маркер у вікні
    // переживає лише клієнтську навігацію.
    await openWork(page, shelf.workId)
    await page.getByText('Була позичена').waitFor()
    await page.evaluate(() => {
      ;(window as unknown as { bs145NoReload?: boolean }).bs145NoReload = true
    })
    await setStatus(page, 'Читаю')
    await expectShown(page, 'Читаю')

    await goHome(page)
    await expectCount(page, 'Читаю', 1)
    await expectCount(page, 'Прочитано', 0)
    expect(
      await page.evaluate(
        () => (window as unknown as { bs145NoReload?: boolean }).bs145NoReload === true,
      ),
    ).toBe(true)

    // Стара адреса веде в бібліотеку, без параметрів старого списку.
    await page.goto(`${WEB_ORIGIN}/reading-list?status=READ`)
    await page.waitForURL(`${WEB_ORIGIN}/library`)
    expect(new URL(page.url()).search).toBe('')

    const stored = await prisma.workReadingStatus.findMany({
      where: { userId: reader.id },
      select: { workId: true, status: true },
    })

    expect(stored).toEqual([{ workId: shelf.workId, status: 'READING' }])

    // R-8: власник позиченого примірника бачить лише СВІЙ стан (не встановлено), не статус читача.
    const ownerPage = await newPage()
    const ownerEmail = await prisma.user.findUniqueOrThrow({
      where: { id: owner.id },
      select: { email: true },
    })

    await login(ownerPage, ownerEmail.email)
    await openWork(ownerPage, shelf.workId)
    await expectUnset(ownerPage)

    const history = ownerPage.locator('section').filter({
      has: ownerPage.getByRole('heading', { name: 'Хто брав цю книжку' }),
    })

    await history.getByText(reader.displayName, { exact: false }).first().waitFor()
    expect(await history.getByText(/Читаю|Прочитано/).count()).toBe(0)

    // BS-145: і на головній власник бачить лише свої лічильники — у нього статусів немає.
    await goHome(ownerPage)
    await statsSection(ownerPage)
      .getByText(/Ви ще не позначили жодного твору/)
      .waitFor()
  })
})
