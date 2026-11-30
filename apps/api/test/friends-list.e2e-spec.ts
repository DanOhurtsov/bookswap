import 'reflect-metadata'
import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import type { App } from 'supertest/types'
import {
  friendListResponseSchema,
  visibleLibraryResponseSchema,
  type Friend,
} from '@bookswap/shared'
import { PrismaService } from '../src/prisma/prisma.service'
import { createTestApp } from './auth.helpers'
import {
  befriend,
  createShelfCopy,
  handedOverLoan,
  registerAccount,
  requestLoan,
  url,
  type Account,
} from './loan.helpers'

/**
 * BS-154: what the friends list card says about a pair — the books I can see, the most urgent loan
 * between us — end to end, with the privacy rules it rests on.
 */
describe('Друзі: картка списку (e2e, BS-154)', () => {
  let app: INestApplication<App>
  let prisma: PrismaService

  beforeAll(async () => {
    app = await createTestApp()
    prisma = app.get(PrismaService)
  })

  afterAll(async () => {
    await app.close()
  })

  const http = () => app.getHttpServer()

  async function friendsOf(viewer: Account): Promise<Friend[]> {
    const response = await request(http())
      .get(url('/friends'))
      .set('Cookie', viewer.cookie)
      .expect(200)

    return friendListResponseSchema.parse(response.body).friends
  }

  async function cardOf(viewer: Account, friend: Account): Promise<Friend> {
    const card = (await friendsOf(viewer)).find((item) => item.user.id === friend.id)

    if (card === undefined) throw new Error(`${friend.displayName} is not in the list`)

    return card
  }

  async function patchMe(account: Account, body: Record<string, unknown>): Promise<void> {
    await request(http()).patch(url('/me')).set('Cookie', account.cookie).send(body).expect(200)
  }

  describe('GET /friends', () => {
    it('counts the friend’s books exactly as their shelf shows them to me', async () => {
      const viewer = await registerAccount(app, 'card-viewer')
      const friend = await registerAccount(app, 'card-friend')

      await befriend(app, viewer, friend)
      await createShelfCopy(app, friend, 'FRIENDS')
      await createShelfCopy(app, friend, 'PUBLIC')
      await createShelfCopy(app, friend, 'PRIVATE')
      const archived = await createShelfCopy(app, friend, 'FRIENDS')

      await prisma.copy.update({ where: { id: archived.copyId }, data: { archivedAt: new Date() } })

      const shelf = visibleLibraryResponseSchema.parse(
        (
          await request(http())
            .get(url(`/users/${friend.id}/library`))
            .set('Cookie', viewer.cookie)
            .expect(200)
        ).body,
      )
      const shown = shelf.groups.reduce((sum, group) => sum + group.copies.length, 0)

      expect(shown).toBe(2)
      expect((await cardOf(viewer, friend)).bookCount).toBe(shown)
    })

    it('hides the count of a shelf closed to friends instead of calling it empty', async () => {
      const viewer = await registerAccount(app, 'card-viewer')
      const friend = await registerAccount(app, 'card-private')

      await befriend(app, viewer, friend)
      await createShelfCopy(app, friend)
      await patchMe(friend, { libraryVisibility: 'PRIVATE' })

      expect((await cardOf(viewer, friend)).bookCount).toBeNull()
    })

    it('says nothing about mutual friends until their visibility is decided', async () => {
      const viewer = await registerAccount(app, 'card-viewer')
      const friend = await registerAccount(app, 'card-friend')
      const mutual = await registerAccount(app, 'card-mutual')

      await befriend(app, viewer, friend)
      await befriend(app, viewer, mutual)
      await befriend(app, friend, mutual)

      // The raw body: the zod schema would strip an extra field and hide the leak from the test.
      const response = await request(http())
        .get(url('/friends'))
        .set('Cookie', viewer.cookie)
        .expect(200)
      const cards = (response.body as { friends: Record<string, unknown>[] }).friends

      expect(cards).toHaveLength(2)
      for (const card of cards) {
        expect(Object.keys(card).sort()).toEqual([
          'activeLoan',
          'bookCount',
          'friendsSince',
          'user',
        ])
      }
    })

    it('summarizes only loans between the two of us, the most urgent one', async () => {
      const viewer = await registerAccount(app, 'card-viewer')
      const friend = await registerAccount(app, 'card-friend')
      const third = await registerAccount(app, 'card-third')

      await befriend(app, viewer, friend)
      await befriend(app, friend, third)
      await befriend(app, viewer, third)

      // The friend's loan with someone else says nothing about us.
      const theirs = await createShelfCopy(app, friend)

      await handedOverLoan(app, friend, third, theirs.copyId)
      expect((await cardOf(viewer, friend)).activeLoan).toBeNull()

      const asked = await createShelfCopy(app, viewer)

      await requestLoan(app, friend, asked.copyId).expect(201)
      expect((await cardOf(viewer, friend)).activeLoan).toMatchObject({
        state: 'REQUEST',
        role: 'owner',
        status: 'REQUESTED',
      })

      const lent = await createShelfCopy(app, viewer)
      const loanId = await handedOverLoan(app, viewer, friend, lent.copyId)

      expect((await cardOf(viewer, friend)).activeLoan).toMatchObject({ loanId, state: 'LENDING' })
      expect((await cardOf(friend, viewer)).activeLoan).toMatchObject({
        loanId,
        state: 'BORROWING',
        role: 'borrower',
      })

      await prisma.loan.update({
        where: { id: loanId },
        data: { dueAt: new Date('2026-01-01T23:59:59.999Z') },
      })

      expect((await cardOf(viewer, friend)).activeLoan).toMatchObject({ loanId, state: 'OVERDUE' })
      expect((await cardOf(friend, viewer)).activeLoan).toMatchObject({ loanId, state: 'OVERDUE' })
    })
  })
})
