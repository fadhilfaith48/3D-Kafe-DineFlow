import { describe, expect, it } from 'vitest'
import {
  deriveActiveKitchenStage,
  isSeatedOrder,
  type ActiveOrder,
} from '../../src/lib/activeOrder'
import type { OrderStatusItem, OrderStatusResult } from '../../src/lib/orderApi'

const item = (kitchenStatus: OrderStatusItem['kitchenStatus']): OrderStatusItem => ({
  name: 'Kopi',
  quantity: 1,
  price: 5000,
  kitchenStatus,
})

const result = (overrides: Partial<OrderStatusResult>): OrderStatusResult => ({
  status: 'paid',
  orderNumber: 'ORD-1',
  orderStatus: 'diproses',
  items: [],
  ...overrides,
})

const order = (overrides: Partial<ActiveOrder>): ActiveOrder => ({
  orderNumber: 'ORD-1',
  tableId: 'table_03',
  dineflowTableNumber: 'T3',
  paymentStatus: 'paid',
  kitchenStatus: 'baru',
  orderStatus: 'menunggu',
  updatedAt: 1000,
  ...overrides,
})

describe('deriveActiveKitchenStage', () => {
  it('memakai tahap paling lambat dari semua item', () => {
    expect(
      deriveActiveKitchenStage(result({ items: [item('siap'), item('dimasak')] })),
    ).toBe('dimasak')
    expect(
      deriveActiveKitchenStage(result({ items: [item('diantar'), item('siap')] })),
    ).toBe('siap')
  })

  it('selesai bila pesanan atau semua item selesai', () => {
    expect(deriveActiveKitchenStage(result({ orderStatus: 'selesai' }))).toBe('selesai')
    expect(
      deriveActiveKitchenStage(result({ items: [item('selesai'), item('selesai')] })),
    ).toBe('selesai')
  })

  it('tanpa item mengikuti status pesanan mentah', () => {
    expect(deriveActiveKitchenStage(result({ orderStatus: 'diproses' }))).toBe('dimasak')
    expect(deriveActiveKitchenStage(result({ orderStatus: 'menunggu' }))).toBe('baru')
  })
})

describe('isSeatedOrder', () => {
  it('hanya pesanan lunas dengan meja valid yang menampilkan pelanggan', () => {
    expect(isSeatedOrder(order({}))).toBe(true)
    expect(isSeatedOrder(order({ paymentStatus: 'pending' }))).toBe(false)
    expect(isSeatedOrder(order({ paymentStatus: 'expired' }))).toBe(false)
    expect(isSeatedOrder(order({ tableId: '' }))).toBe(false)
    expect(isSeatedOrder(null)).toBe(false)
    expect(isSeatedOrder(undefined)).toBe(false)
  })
})
