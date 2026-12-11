import { metadata } from './layout'

/** Plan §10: the token rides in the fragment, and the page never sends its address on as a Referer. */
it('/invite sends no Referer from the page that holds the token', () => {
  expect(metadata.referrer).toBe('no-referrer')
})
