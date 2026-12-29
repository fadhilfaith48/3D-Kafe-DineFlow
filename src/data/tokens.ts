import { tableIdFromDineflowNumber } from './sceneLayout'

/**
 * Token QR DineFlow per meja (`tables.qr_code`) untuk label meja 3D.
 *
 * API DineFlow menyembunyikan `qrCode` dari pengunjung yang belum login,
 * sehingga label meja lain tidak bisa mengambil token sendiri. Daftar ini
 * sudah diverifikasi lewat `GET /api/tables/{token}`. Ganti token di sini
 * saja bila QR meja dirotasi — tanpa menyentuh kode scene.
 */
export interface TableTokenEntry {
  /** Nomor meja DineFlow, mis. `T1`. */
  number: string
  /** `tables.id` numerik dari DineFlow. */
  id: number
  /** Token QR meja (`tables.qr_code`). */
  token: string
}

/** Urutan mengikuti nomor meja; id DineFlow tidak berurutan (T9 = id 10). */
export const TABLE_TOKENS: TableTokenEntry[] = [
  { number: 'T1', id: 1, token: 'g8cw3zrt' },
  { number: 'T2', id: 2, token: 'r4sx7phx' },
  { number: 'T3', id: 3, token: 'ry2adptr' },
  { number: 'T4', id: 4, token: 'wgyuujhz' },
  { number: 'T5', id: 5, token: '96kemxms' },
  { number: 'T6', id: 6, token: '7fzv3sdg' },
  { number: 'T7', id: 7, token: '77ev85tb' },
  { number: 'T8', id: 8, token: 'ctzkhxjt' },
  { number: 'T9', id: 10, token: 'd6pmagma' },
  { number: 'T10', id: 11, token: 'k3bxrcve' },
]

/** Pemetaan ID meja 3D (`table_03`) -> data DineFlow meja tersebut. */
const BY_TABLE_ID = new Map<string, TableTokenEntry>()
for (const entry of TABLE_TOKENS) {
  const tableId = tableIdFromDineflowNumber(entry.number)
  if (tableId) BY_TABLE_ID.set(tableId, entry)
}

/** Data DineFlow untuk meja 3D, atau `null` bila tidak ada token terpasang. */
export function tokenEntryForTable(tableId: string | null | undefined): TableTokenEntry | null {
  if (!tableId) return null
  return BY_TABLE_ID.get(tableId) ?? null
}
