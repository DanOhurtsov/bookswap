// Server-safe entry: the copy rules are pure, so a model elsewhere can read them without pulling in
// the shelf's client components (CONVENTIONS §2.3).
export { canRecordHandover, canToggleOwnerStatus, nextOwnerStatus } from './model/copy-rules'
