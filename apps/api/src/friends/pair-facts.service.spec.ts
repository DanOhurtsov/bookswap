import { PairFactsService } from './pair-facts.service'
import type { PrismaService } from '../prisma/prisma.service'

/** Counts the calls only: what each query returns is the pure functions' business (`pair-facts.spec`). */
function fakePrisma() {
  const calls = {
    user: jest.fn().mockResolvedValue([]),
    groupBy: jest.fn().mockResolvedValue([]),
    loan: jest.fn().mockResolvedValue([]),
  }
  const prisma = {
    user: { findMany: calls.user },
    copy: { groupBy: calls.groupBy },
    loan: { findMany: calls.loan },
  } as unknown as PrismaService

  return { prisma, calls }
}

describe('PairFactsService', () => {
  it.each([1, 40])(
    'reads %i friends in the same number of queries (CONVENTIONS §8.6)',
    async (n) => {
      const { prisma, calls } = fakePrisma()
      const service = new PairFactsService(prisma)
      const ids = Array.from({ length: n }, (_, index) => `friend-${String(index)}`)

      await Promise.all([
        service.visibleBookCounts(ids, 'FRIEND'),
        service.urgentLoans('me', ids, new Date()),
      ])

      expect(calls.user).toHaveBeenCalledTimes(1)
      expect(calls.groupBy).toHaveBeenCalledTimes(1)
      expect(calls.loan).toHaveBeenCalledTimes(1)
    },
  )

  it('asks nothing for nobody', async () => {
    const { prisma, calls } = fakePrisma()
    const service = new PairFactsService(prisma)

    await service.visibleBookCounts([], 'FRIEND')
    await service.urgentLoans('me', [], new Date())

    expect(Object.values(calls).every((call) => call.mock.calls.length === 0)).toBe(true)
  })

  it('reads only the loans between the viewer and these people', async () => {
    const { prisma, calls } = fakePrisma()

    await new PairFactsService(prisma).urgentLoans('me', ['a', 'b'], new Date())

    expect(calls.loan).toHaveBeenCalledWith({
      select: expect.anything() as unknown,
      where: {
        AND: [
          {
            OR: [
              { ownerId: 'me', borrowerId: { in: ['a', 'b'] } },
              { borrowerId: 'me', ownerId: { in: ['a', 'b'] } },
            ],
          },
          { status: { in: ['REQUESTED', 'APPROVED', 'HANDED_OVER', 'PENDING_CONFIRMATION'] } },
        ],
      },
    })
  })
})
