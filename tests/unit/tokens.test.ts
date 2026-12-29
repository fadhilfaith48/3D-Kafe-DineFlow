import { describe, expect, it } from 'vitest'
import { TABLE_TOKENS, tokenEntryForTable } from '../../src/data/tokens'
import { getTableById, tableIdFromDineflowNumber } from '../../src/data/sceneLayout'

describe('token QR meja DineFlow', () => {
  it('mencakup 10 meja dengan nomor, id, dan token unik', () => {
    expect(TABLE_TOKENS).toHaveLength(10)
    expect(new Set(TABLE_TOKENS.map((entry) => entry.number)).size).toBe(10)
    expect(new Set(TABLE_TOKENS.map((entry) => entry.id)).size).toBe(10)
    expect(new Set(TABLE_TOKENS.map((entry) => entry.token)).size).toBe(10)
    for (const entry of TABLE_TOKENS) {
      expect(entry.number).toMatch(/^T([1-9]|10)$/)
      expect(entry.token).toMatch(/^[a-z0-9]{8}$/)
    }
  })

  it('setiap nomor meja punya pasangan meja 3D yang valid', () => {
    for (const entry of TABLE_TOKENS) {
      const tableId = tableIdFromDineflowNumber(entry.number)
      expect(tableId, `${entry.number} tidak punya meja 3D`).toBeTruthy()
      expect(getTableById(String(tableId))).toBeDefined()
    }
  })

  it('mengambil data meja dari ID meja 3D', () => {
    expect(tokenEntryForTable('table_01')).toMatchObject({
      number: 'T1',
      id: 1,
      token: 'g8cw3zrt',
    })
    expect(tokenEntryForTable('table_10')).toMatchObject({
      number: 'T10',
      id: 11,
      token: 'k3bxrcve',
    })
    expect(tokenEntryForTable('table_99')).toBeNull()
    expect(tokenEntryForTable(null)).toBeNull()
  })
})
