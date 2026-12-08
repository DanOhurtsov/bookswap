import { historyCopy } from '../copy-history.test-helpers'
import { toCopyHistoryHead } from './copy-history-head'

describe('toCopyHistoryHead', () => {
  it('веде на твір будь-кого, хто бачить історію, — і власника, і друга', () => {
    expect(toCopyHistoryHead(historyCopy(), 'own').workHref).toBe('/works/work-1')
    expect(toCopyHistoryHead(historyCopy(), 'other').workHref).toBe('/works/work-1')
  })

  it('пропонує сторінку примірника лише тоді, коли відомо, що примірник власний', () => {
    expect(toCopyHistoryHead(historyCopy(), 'own').entryHref).toBe('/library/copy-1')
    expect(toCopyHistoryHead(historyCopy(), 'other').entryHref).toBeNull()
    expect(toCopyHistoryHead(historyCopy(), 'checking').entryHref).toBeNull()
  })

  it('власник повертається на полицю через сторінку примірника', () => {
    expect(toCopyHistoryHead(historyCopy(), 'own').trail).toEqual({
      back: { href: '/library', label: 'Моя бібліотека' },
      crumb: { href: '/library/copy-1', label: 'Тигролови' },
    })
  })

  it('решта повертається до твору: «Моя бібліотека» тут була б чужою полицею', () => {
    expect(toCopyHistoryHead(historyCopy(), 'other').trail).toEqual({
      back: { href: '/works/work-1', label: 'Тигролови' },
      crumb: null,
    })
  })

  it('поки власника не встановлено, шлях назад не малюється взагалі', () => {
    expect(toCopyHistoryHead(historyCopy(), 'checking').trail).toBeNull()
  })

  it('видання: видавець із роком, потім палітурка — як у макеті', () => {
    expect(toCopyHistoryHead(historyCopy(), 'own').edition).toBe('Фоліо, 2022 · тверда')
  })

  it('видання без видавця, року чи палітурки не вигадує жодної частини', () => {
    expect(toCopyHistoryHead(historyCopy({ publisher: null }), 'own').edition).toBe('2022 · тверда')
    expect(toCopyHistoryHead(historyCopy({ format: null }), 'own').edition).toBe('Фоліо, 2022')
    expect(
      toCopyHistoryHead(historyCopy({ publisher: null, year: null, format: null }), 'own').edition,
    ).toBe('')
  })

  it('автори — одним рядком, обкладинка — за виданням', () => {
    const head = toCopyHistoryHead(historyCopy({ coverUrl: 'https://example.com/c.jpg' }), 'own')

    expect(head.authors).toBe('Іван Багряний')
    expect(head.coverBookId).toBe('edition-1')
    expect(head.coverUrl).toBe('https://example.com/c.jpg')
  })

  it('кодує id у посиланнях', () => {
    const copy = { ...historyCopy(), id: 'a/b' }

    expect(toCopyHistoryHead(copy, 'own').entryHref).toBe('/library/a%2Fb')
  })
})
