import 'reflect-metadata'
import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import type { App } from 'supertest/types'
import { personProfileSchema, type PersonProfile } from '@bookswap/shared'
import { createTestApp } from './auth.helpers'
import {
  actOnLoan,
  befriend,
  createShelfCopy,
  handedOverLoan,
  registerAccount,
  url,
  type Account,
} from './loan.helpers'

/**
 * BS-154: what «Профіль друга» says about a pair besides the shelf — the relation, the details a
 * friend may see, the loans between the two — end to end, with the privacy rules it rests on.
 */
describe('Друзі: профіль (e2e, BS-154)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    app = await createTestApp()
  })

  afterAll(async () => {
    await app.close()
  })

  const http = () => app.getHttpServer()

  function profile(viewer: Account, person: { id: string }): request.Test {
    return request(http())
      .get(url(`/users/${person.id}/profile`))
      .set('Cookie', viewer.cookie)
  }

  async function profileOf(viewer: Account, person: Account): Promise<PersonProfile> {
    return personProfileSchema.parse((await profile(viewer, person).expect(200)).body)
  }

  async function patchMe(account: Account, body: Record<string, unknown>): Promise<void> {
    await request(http()).patch(url('/me')).set('Cookie', account.cookie).send(body).expect(200)
  }

  async function block(actor: Account, target: Account): Promise<void> {
    await request(http())
      .post(url(`/friends/${target.id}/block`))
      .set('Cookie', actor.cookie)
      .expect(204)
  }

  describe('GET /users/:id/profile', () => {
    it('gives a friend the full profile and our shared history', async () => {
      const viewer = await registerAccount(app, 'prof-viewer')
      const friend = await registerAccount(app, 'prof-friend')

      await befriend(app, viewer, friend)
      await patchMe(friend, { city: 'Львів', bio: 'Читаю повільно' })

      const shelf = await createShelfCopy(app, friend)
      const loanId = await handedOverLoan(app, friend, viewer, shelf.copyId)

      await actOnLoan(app, friend, loanId, { action: 'return' }).expect(200)

      const seen = await profileOf(viewer, friend)

      expect(seen.relation).toBe('FRIENDS')
      expect(seen.details).toMatchObject({ city: 'Львів', bio: 'Читаю повільно' })
      expect(seen.details?.friendsSince).toEqual(expect.any(String))
      expect(seen.loans.total).toBe(1)
      expect(seen.loans.open).toEqual([])
      expect(seen.loans.history).toHaveLength(1)
      expect(seen.loans.history[0]).toMatchObject({ loanId, role: 'borrower' })
    })

    it('opens a direct link for someone who is not a friend — without the private part', async () => {
      const viewer = await registerAccount(app, 'prof-viewer')
      const stranger = await registerAccount(app, 'prof-stranger')
      const mutual = await registerAccount(app, 'prof-mutual')

      // A friend of a friend: still not a confirmed friend, so no details.
      await befriend(app, viewer, mutual)
      await befriend(app, stranger, mutual)
      await patchMe(stranger, { city: 'Київ' })

      const seen = await profileOf(viewer, stranger)

      expect(seen.relation).toBe('NONE')
      expect(seen.user.id).toBe(stranger.id)
      expect(seen.details).toBeNull()
      expect(JSON.stringify(seen)).not.toContain('Київ')
    })

    it('tells a pending request apart, both ways', async () => {
      const viewer = await registerAccount(app, 'prof-viewer')
      const other = await registerAccount(app, 'prof-asked')

      await request(http())
        .post(url('/friends/requests'))
        .set('Cookie', viewer.cookie)
        .send({ userId: other.id })
        .expect(201)

      expect((await profileOf(viewer, other)).relation).toBe('REQUEST_SENT')
      expect((await profileOf(other, viewer)).relation).toBe('REQUEST_RECEIVED')
    })

    it('keeps the loans between us after the friendship ends, and hides the rest again', async () => {
      const viewer = await registerAccount(app, 'prof-viewer')
      const friend = await registerAccount(app, 'prof-former')
      const shelf = await createShelfCopy(app, viewer)

      await befriend(app, viewer, friend)
      const loanId = await handedOverLoan(app, viewer, friend, shelf.copyId)

      await request(http())
        .delete(url(`/friends/${friend.id}`))
        .set('Cookie', viewer.cookie)
        .expect(204)

      const seen = await profileOf(viewer, friend)

      expect(seen.relation).toBe('NONE')
      expect(seen.details).toBeNull()
      expect(seen.loans.open).toEqual([expect.objectContaining({ loanId, state: 'LENDING' })])
    })

    it('answers a blocked pair, either way, as an unknown person', async () => {
      const viewer = await registerAccount(app, 'prof-viewer')
      const other = await registerAccount(app, 'prof-blocked')

      await befriend(app, viewer, other)
      await block(other, viewer)

      await profile(viewer, other).expect(404)
      await profile(other, viewer).expect(404)
      await profile(viewer, { id: 'no-such-user' }).expect(404)
    })

    it('knows one’s own address', async () => {
      const viewer = await registerAccount(app, 'prof-self')
      const seen = await profileOf(viewer, viewer)

      expect(seen.relation).toBe('SELF')
      expect(seen.details?.friendsSince).toBeNull()
    })

    it('says nothing about mutual friends until their visibility is decided', async () => {
      const viewer = await registerAccount(app, 'prof-viewer')
      const friend = await registerAccount(app, 'prof-friend')
      const mutual = await registerAccount(app, 'prof-mutual')

      await befriend(app, viewer, friend)
      await befriend(app, viewer, mutual)
      await befriend(app, friend, mutual)

      // The raw body: the zod schema would strip an extra field and hide the leak from the test.
      const response = await profile(viewer, friend).expect(200)

      expect(Object.keys(response.body as object).sort()).toEqual([
        'details',
        'loans',
        'relation',
        'user',
      ])
    })

    it('needs a session', async () => {
      const someone = await registerAccount(app, 'prof-anon')

      await request(http())
        .get(url(`/users/${someone.id}/profile`))
        .expect(401)
    })
  })
})
