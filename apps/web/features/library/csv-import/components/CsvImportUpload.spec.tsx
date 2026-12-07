/** @jest-environment jsdom */

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import { TextEncoder } from 'node:util'
import { LIBRARY_IMPORT_LIMITS, LIBRARY_IMPORT_XLSX_LIMITS } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import { buildDraft, buildRow } from '../library-import.test-helpers'
import { CsvImportUpload } from './CsvImportUpload'

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

jest.mock('@/app/lib/use-session', () => ({
  useSession: () => ({
    state: { status: 'authenticated', user: { id: 'user-1' } },
    reload: jest.fn(),
    setUser: jest.fn(),
    setGuest: jest.fn(),
  }),
}))

const mockPush = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
}))

const { apiRequest: mockApiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

const draft = buildDraft({
  rows: [buildRow({ rowNumber: 1, status: 'READY_EXISTING_EDITION', rowVersion: 'v1' })],
})

function csvFile(bytes: Uint8Array, name = 'books.csv'): File {
  return {
    name,
    size: bytes.byteLength,
    type: 'text/csv',
    arrayBuffer: () =>
      Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
  } as unknown as File
}

function xlsxFile(bytes: Uint8Array, name = 'books.xlsx'): File {
  return {
    name,
    size: bytes.byteLength,
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    arrayBuffer: () =>
      Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
  } as unknown as File
}

function choose(file: File): void {
  const input = screen.getByLabelText('Вибрати файл')

  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  fireEvent.change(input)
}

/** A file dragged from the desktop and let go over the zone. */
function drop(file: File): void {
  fireEvent.drop(screen.getByText('Перетягніть файл сюди'), {
    dataTransfer: { files: [file], types: ['Files'] },
  })
}

beforeEach(() => {
  mockApiRequest.mockReset()
  mockPush.mockReset()
})

it('states the shared limits rather than hard-coded numbers', () => {
  render(withQueryClient(<CsvImportUpload />))

  expect(screen.getByText(/48 КіБ/)).toBeInTheDocument()
  expect(
    screen.getByText(new RegExp(String(LIBRARY_IMPORT_LIMITS.maxDataRows))),
  ).toBeInTheDocument()
  expect(screen.getByText(new RegExp(String(LIBRARY_IMPORT_LIMITS.maxCopies)))).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'CSV' })).toHaveAttribute(
    'href',
    '/library-import-template.csv',
  )
})

it('offers the Excel template and its own, larger size limit', () => {
  render(withQueryClient(<CsvImportUpload />))

  expect(screen.getByRole('link', { name: 'Excel (.xlsx)' })).toHaveAttribute(
    'href',
    '/library-import-template.xlsx',
  )
  // Both caps are shown: a workbook is a compressed archive, so one averaged
  // number would be wrong for whichever format the person actually has.
  expect(
    screen.getByText(new RegExp(String(LIBRARY_IMPORT_XLSX_LIMITS.maxBytes / 1024))),
  ).toBeInTheDocument()
})

it('sends the file bytes as base64 and opens the draft by its own URL', async () => {
  mockApiRequest.mockResolvedValue(draft)
  render(withQueryClient(<CsvImportUpload />))

  choose(csvFile(new Uint8Array([0xef, 0xbb, 0xbf, 0x69, 0x73, 0x62, 0x6e])))
  await act(async () => {
    screen.getByRole('button', { name: 'Перевірити файл' }).click()
    await Promise.resolve()
  })

  await waitFor(() => {
    expect(mockApiRequest).toHaveBeenCalledWith(
      '/me/library/imports/preview',
      expect.objectContaining({
        method: 'POST',
        body: { format: 'CSV', contentBase64: '77u/aXNibg==' },
      }),
    )
  })
  await waitFor(() => {
    expect(mockPush).toHaveBeenCalledWith('/library/imports/import-1')
  })
})

it('refuses an oversized file locally, without a request', async () => {
  render(withQueryClient(<CsvImportUpload />))

  choose(csvFile(new Uint8Array(LIBRARY_IMPORT_LIMITS.maxBytes + 1)))
  await act(async () => {
    screen.getByRole('button', { name: 'Перевірити файл' }).click()
    await Promise.resolve()
  })

  expect(await screen.findByText(/Файл завеликий/)).toBeInTheDocument()
  expect(mockApiRequest).not.toHaveBeenCalled()
})

it('explains a server-side CSV error in words', async () => {
  mockApiRequest.mockRejectedValue(
    new ApiRequestError(400, {
      code: 'IMPORT_INVALID_CSV',
      message: 'Файл не є коректним CSV імпорту',
      details: {
        reason: 'HEADER_MISMATCH',
        missingColumns: ['title'],
        duplicateColumns: [],
        unknownColumnPositions: [3],
        orderMismatch: false,
      },
    }),
  )
  render(withQueryClient(<CsvImportUpload />))

  choose(csvFile(new TextEncoder().encode('bad,header\n')))
  await act(async () => {
    screen.getByRole('button', { name: 'Перевірити файл' }).click()
    await Promise.resolve()
  })

  expect(await screen.findByText(/Заголовок файла не збігається з шаблоном/)).toBeInTheDocument()
  expect(mockPush).not.toHaveBeenCalled()
})

it('shows rate limiting as its own state with an explicit retry', async () => {
  mockApiRequest.mockRejectedValue(
    new ApiRequestError(429, { code: 'TOO_MANY_REQUESTS', message: 'Забагато запитів' }),
  )
  render(withQueryClient(<CsvImportUpload />))

  choose(csvFile(new TextEncoder().encode('isbn13\n')))
  await act(async () => {
    screen.getByRole('button', { name: 'Перевірити файл' }).click()
    await Promise.resolve()
  })

  expect(await screen.findByText(/Забагато запитів поспіль/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Спробувати ще раз' })).toBeInTheDocument()
})

it('turns two submits in one batch into a single preview request', async () => {
  mockApiRequest.mockResolvedValue(draft)
  render(withQueryClient(<CsvImportUpload />))

  choose(csvFile(new TextEncoder().encode('isbn13\n')))
  const submit = screen.getByRole('button', { name: 'Перевірити файл' })

  await act(async () => {
    submit.click()
    submit.click()
    await Promise.resolve()
  })

  await waitFor(() => {
    expect(mockPush).toHaveBeenCalled()
  })
  expect(mockApiRequest).toHaveBeenCalledTimes(1)
})

it('sends a workbook as XLSX, byte for byte, without reading it in the browser', async () => {
  mockApiRequest.mockResolvedValue(draft)
  render(withQueryClient(<CsvImportUpload />))

  // A ZIP's local file header. The browser has no business knowing more about
  // it than that — the server is the only reader.
  choose(xlsxFile(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0xff])))
  await act(async () => {
    screen.getByRole('button', { name: 'Перевірити файл' }).click()
    await Promise.resolve()
  })

  await waitFor(() => {
    expect(mockApiRequest).toHaveBeenCalledWith(
      '/me/library/imports/preview',
      expect.objectContaining({
        method: 'POST',
        body: { format: 'XLSX', contentBase64: 'UEsDBAD/' },
      }),
    )
  })
})

it('refuses a .xls or password-protected file before any request', async () => {
  render(withQueryClient(<CsvImportUpload />))

  choose(xlsxFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), 'library.xls'))
  await act(async () => {
    screen.getByRole('button', { name: 'Перевірити файл' }).click()
    await Promise.resolve()
  })

  expect(await screen.findByText(/Підтримуємо лише файли .csv і .xlsx/)).toBeInTheDocument()
  expect(mockApiRequest).not.toHaveBeenCalled()
})

it('accepts a workbook larger than the CSV cap', async () => {
  mockApiRequest.mockResolvedValue(draft)
  render(withQueryClient(<CsvImportUpload />))

  choose(xlsxFile(new Uint8Array(LIBRARY_IMPORT_LIMITS.maxBytes + 1).fill(0x50)))
  await act(async () => {
    screen.getByRole('button', { name: 'Перевірити файл' }).click()
    await Promise.resolve()
  })

  await waitFor(() => {
    expect(mockApiRequest).toHaveBeenCalled()
  })
})

it('explains a server-side workbook error, naming the cell it happened in', async () => {
  mockApiRequest.mockRejectedValue(
    new ApiRequestError(400, {
      code: 'IMPORT_INVALID_XLSX',
      message: 'Файл не є коректною книгою Excel для імпорту',
      details: { reason: 'FORMULA_CELL', sheet: 1, row: 7, column: 2 },
    }),
  )
  render(withQueryClient(<CsvImportUpload />))

  choose(xlsxFile(new Uint8Array([0x50, 0x4b, 0x03, 0x04])))
  await act(async () => {
    screen.getByRole('button', { name: 'Перевірити файл' }).click()
    await Promise.resolve()
  })

  expect(await screen.findByText(/рядок 7, колонка 2.*містить формулу/)).toBeInTheDocument()
  expect(mockPush).not.toHaveBeenCalled()
})

it('asks for one data sheet instead of choosing between several', async () => {
  mockApiRequest.mockRejectedValue(
    new ApiRequestError(400, {
      code: 'IMPORT_INVALID_XLSX',
      message: 'Файл не є коректною книгою Excel для імпорту',
      details: { reason: 'MULTIPLE_SHEETS', sheets: [1, 3] },
    }),
  )
  render(withQueryClient(<CsvImportUpload />))

  choose(xlsxFile(new Uint8Array([0x50, 0x4b, 0x03, 0x04])))
  await act(async () => {
    screen.getByRole('button', { name: 'Перевірити файл' }).click()
    await Promise.resolve()
  })

  expect(await screen.findByText(/Залиште рівно один аркуш/)).toBeInTheDocument()
})

describe('canvas «Imports Page upd»: the file step', () => {
  it('shows the import as its first of two real steps', () => {
    render(withQueryClient(<CsvImportUpload />))

    expect(screen.getByRole('heading', { level: 1, name: 'Імпорт бібліотеки' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Моя бібліотека' })).toHaveAttribute('href', '/library')

    const steps = within(screen.getByRole('list', { name: 'Кроки імпорту' })).getAllByRole(
      'listitem',
    )

    expect(steps.map((step) => step.textContent)).toEqual(['1Файл', '2Перевірка'])
    expect(steps[0]).toHaveAttribute('aria-current', 'step')
  })

  it('keeps «Перевірити файл» off until a file is chosen', () => {
    render(withQueryClient(<CsvImportUpload />))

    expect(screen.getByRole('button', { name: 'Перевірити файл' })).toBeDisabled()

    choose(csvFile(new TextEncoder().encode('isbn13\n'), 'polytsia.csv'))

    expect(screen.getByRole('button', { name: 'Перевірити файл' })).toBeEnabled()
    expect(screen.getByText('polytsia.csv')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('7 Б')
  })

  it('takes a dropped file but sends nothing until the explicit check', async () => {
    mockApiRequest.mockResolvedValue(draft)
    render(withQueryClient(<CsvImportUpload />))

    drop(csvFile(new Uint8Array([0xef, 0xbb, 0xbf, 0x69, 0x73, 0x62, 0x6e]), 'dropped.csv'))

    expect(screen.getByText('dropped.csv')).toBeInTheDocument()
    expect(mockApiRequest).not.toHaveBeenCalled()

    await act(async () => {
      screen.getByRole('button', { name: 'Перевірити файл' }).click()
      await Promise.resolve()
    })

    // The very request a picked file makes: same bytes, same format, same draft URL.
    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledWith(
        '/me/library/imports/preview',
        expect.objectContaining({
          method: 'POST',
          body: { format: 'CSV', contentBase64: '77u/aXNibg==' },
        }),
      )
    })
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/library/imports/import-1')
    })
  })

  it('refuses a dropped file of the wrong kind exactly as a picked one', async () => {
    render(withQueryClient(<CsvImportUpload />))

    drop(xlsxFile(new Uint8Array([0x25, 0x50, 0x44, 0x46]), 'bibl.pdf'))
    await act(async () => {
      screen.getByRole('button', { name: 'Перевірити файл' }).click()
      await Promise.resolve()
    })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Підтримуємо лише файли .csv і .xlsx/,
    )
    expect(mockApiRequest).not.toHaveBeenCalled()
  })

  it('says it is checking the file, with no invented progress', async () => {
    mockApiRequest.mockReturnValue(new Promise(() => undefined))
    render(withQueryClient(<CsvImportUpload />))

    choose(csvFile(new TextEncoder().encode('isbn13\n')))
    await act(async () => {
      screen.getByRole('button', { name: 'Перевірити файл' }).click()
      await Promise.resolve()
    })

    expect(await screen.findByText('Перевіряємо файл…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Перевірити файл' })).toBeDisabled()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.queryByText(/%/)).toBeNull()
  })

  it('swallows a file dropped while the check runs: same file, one request', async () => {
    mockApiRequest.mockReturnValue(new Promise(() => undefined))
    render(withQueryClient(<CsvImportUpload />))

    choose(csvFile(new TextEncoder().encode('isbn13\n'), 'first.csv'))
    await act(async () => {
      screen.getByRole('button', { name: 'Перевірити файл' }).click()
      await Promise.resolve()
    })
    await screen.findByText('Перевіряємо файл…')
    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledTimes(1)
    })

    const second = {
      dataTransfer: {
        files: [csvFile(new TextEncoder().encode('isbn13\n'), 'second.csv')],
        types: ['Files'],
      },
    }
    const zone = screen.getByText('first.csv')

    // `fireEvent` answers false when a handler cancelled the event. Not cancelled, a file drag is
    // the browser's: it would open the file in place of this page, and the check would go with it.
    expect(fireEvent.dragOver(zone, second)).toBe(false)
    expect(fireEvent.drop(zone, second)).toBe(false)

    expect(screen.getByText('first.csv')).toBeInTheDocument()
    expect(screen.queryByText('second.csv')).toBeNull()
    expect(screen.getByText('Перевіряємо файл…')).toBeInTheDocument()
    expect(mockApiRequest).toHaveBeenCalledTimes(1)
  })
})
