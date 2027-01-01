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
    activeOrder: null,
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

  it('pesanan aktif bisa disimpan, diperbarui, dan dibersihkan', () => {
    const state = useOrderStore.getState()
    state.setActiveOrder({
      orderNumber: 'ORD-1',
      tableId: 'table_03',
      dineflowTableNumber: 'T3',
      paymentStatus: 'pending',
      kitchenStatus: 'baru',
      orderStatus: 'menunggu',
      updatedAt: 1000,
    })
    expect(useOrderStore.getState().activeOrder?.paymentStatus).toBe('pending')

    useOrderStore.getState().updateActiveOrder({ paymentStatus: 'paid', kitchenStatus: 'dimasak' })
    expect(useOrderStore.getState().activeOrder).toMatchObject({
      orderNumber: 'ORD-1',
      paymentStatus: 'paid',
      kitchenStatus: 'dimasak',
    })

    useOrderStore.getState().clearActiveOrder()
    expect(useOrderStore.getState().activeOrder).toBeNull()
    // Update pada pesanan kosong tidak membuat pesanan baru.
    useOrderStore.getState().updateActiveOrder({ paymentStatus: 'paid' })
    expect(useOrderStore.getState().activeOrder).toBeNull()
  })

  it('pindah meja dan sesi kedaluwarsa ikut membersihkan pesanan aktif', () => {
    const state = useOrderStore.getState()
    state.setTableInfo('table_03', 'ry2adptr')
    state.setActiveOrder({
      orderNumber: 'ORD-2',
      tableId: 'table_03',
      dineflowTableNumber: 'T3',
      paymentStatus: 'paid',
      kitchenStatus: 'diantar',
      orderStatus: 'diproses',
      updatedAt: Date.now(),
    })
    state.setTableInfo('table_04', 'wgyuujhz')
    expect(useOrderStore.getState().activeOrder).toBeNull()

    state.setActiveOrder({
      orderNumber: 'ORD-3',
      tableId: 'table_04',
      dineflowTableNumber: 'T4',
      paymentStatus: 'paid',
      kitchenStatus: 'diantar',
      orderStatus: 'diproses',
      updatedAt: Date.now(),
    })
    useOrderStore.setState({ sessionAt: Date.now() - ORDER_SESSION_MS - 1 })
    useOrderStore.getState().expireSession()
    expect(useOrderStore.getState().activeOrder).toBeNull()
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
