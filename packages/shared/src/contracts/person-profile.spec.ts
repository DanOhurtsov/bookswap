import { personProfileSchema } from './person-profile'

const user = { id: 'user-1', displayName: 'Марта Крук', handle: 'marta', avatarUrl: null }

const profile = {
  user,
  relation: 'FRIENDS',
  details: { city: 'Львів', bio: null, friendsSince: '2026-08-15T10:00:00.000Z' },
  loans: {
    total: 2,
    open: [],
    history: [
      { loanId: 'loan-1', role: 'borrower', title: 'Дюна', returnedAt: '2026-09-01T10:00:00.000Z' },
    ],
  },
}

describe('personProfileSchema', () => {
  it('takes a friend’s full profile', () => {
    expect(personProfileSchema.parse(profile)).toEqual(profile)
  })

  it('takes «not yours to see» as null: the details of someone else', () => {
    const stranger = { ...profile, relation: 'NONE', details: null }

    expect(personProfileSchema.safeParse(stranger).success).toBe(true)
  })

  it('lets out nothing about mutual friends until their visibility is decided', () => {
    const parsed = personProfileSchema.parse({ ...profile, mutualFriends: { total: 1, items: [] } })

    expect(parsed).not.toHaveProperty('mutualFriends')
  })

  it('knows one’s own address', () => {
    expect(personProfileSchema.safeParse({ ...profile, relation: 'SELF' }).success).toBe(true)
  })

  it('drops what §9 does not let out: an email is never part of a person', () => {
    const parsed = personProfileSchema.parse({
      ...profile,
      user: { ...user, email: 'marta@example.com' },
    })

    expect(parsed.user).not.toHaveProperty('email')
  })
})
