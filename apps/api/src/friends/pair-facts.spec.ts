import { visibleCopyCounts } from './pair-facts'

describe('visibleCopyCounts', () => {
  const owners = [
    { id: 'public', libraryVisibility: 'PUBLIC' as const },
    { id: 'friends', libraryVisibility: 'FRIENDS' as const },
    { id: 'private', libraryVisibility: 'PRIVATE' as const },
    { id: 'empty', libraryVisibility: 'FRIENDS' as const },
  ]
  const rows = [
    { ownerId: 'public', visibility: 'PUBLIC' as const, count: 3 },
    { ownerId: 'public', visibility: 'FRIENDS' as const, count: 2 },
    { ownerId: 'public', visibility: 'PRIVATE' as const, count: 4 },
    { ownerId: 'friends', visibility: 'PUBLIC' as const, count: 1 },
    { ownerId: 'friends', visibility: 'FRIENDS' as const, count: 5 },
    { ownerId: 'private', visibility: 'PUBLIC' as const, count: 7 },
  ]

  it('counts for a friend what their shelf shows: the strictest of shelf and copy (§9)', () => {
    const counts = visibleCopyCounts(owners, rows, 'FRIEND')

    expect(counts.get('public')).toBe(5)
    expect(counts.get('friends')).toBe(6)
    expect(counts.get('empty')).toBe(0)
  })

  it('gives null, not zero, for a shelf closed to the viewer', () => {
    expect(visibleCopyCounts(owners, rows, 'FRIEND').get('private')).toBeNull()
    expect(visibleCopyCounts(owners, rows, 'OTHER').get('friends')).toBeNull()
  })

  it('counts for anyone else only the public copies of a public shelf', () => {
    expect(visibleCopyCounts(owners, rows, 'OTHER').get('public')).toBe(3)
  })

  it('shows a blocked viewer nothing at all', () => {
    expect(visibleCopyCounts(owners, rows, 'BLOCKED').get('public')).toBeNull()
  })
})
