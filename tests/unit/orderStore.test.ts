import { beforeEach, describe, expect, it } from 'vitest'
import { ORDER_SESSION_MS } from '../../src/lib/orderSession'
import { useOrderStore } from '../../src/store/useOrderStore'

const reset = () => {
  useOrderStore.setState({
    mode: 'visitor',
    tableId: null,
    tableToken: null,
    dineflowTableId: null,
    dineflowTableNumber: null,
    sessionAt: null,
    cart: {},
    note: '',
    highlightedItemId: null,
  })
}

describe('sesi QR di useOrderStore', () => {
  beforeEach(reset)

  it('menyimpan dan membersihkan sorotan item panel pesanan', () => {
    useOrderStore.getState().setHighlightedItemId(12)
    expect(useOrderStore.getState().highlightedItemId).toBe(12)

    useOrderStore.getState().setHighlightedItemId(null)
    expect(useOrderStore.getState().highlightedItemId).toBeNull()
  })

  it('tidak menghapus token saat sesi belum terisi (menunggu resolusi API)', () => {
    useOrderStore.getState().setTableInfo(null, 'g8cw3zrt')
    useOrderStore.getState().expireSession()
    expect(useOrderStore.getState().tableToken).toBe('g8cw3zrt')
  })

  it('mengosongkan sesi yang sudah kedaluwarsa', () => {
    const { setTableInfo, setDineflowTable } = useOrderStore.getState()
    setTableInfo('table_01', 'g8cw3zrt')
    setDineflowTable(1, 'T1')
    useOrderStore.setState({ sessionAt: Date.now() - ORDER_SESSION_MS - 1 })
    useOrderStore.getState().expireSession()
    expect(useOrderStore.getState()).toMatchObject({
      mode: 'visitor',
      tableId: null,
      tableToken: null,
      dineflowTableId: null,
      dineflowTableNumber: null,
    })
  })
})
