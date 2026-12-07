import { CsvImportUpload } from '@/features/library/csv-import/index.client'

/**
 * §1.1/§2.2: the route composes and nothing more — the screen, heading included, is the feature's
 * own client leaf (canvas «Imports Page upd»).
 */
export default function LibraryImportPage() {
  return <CsvImportUpload />
}
