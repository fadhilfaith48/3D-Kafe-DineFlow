import { describe, expect, it } from 'vitest'
import { FALLBACK_MENU_ITEMS, cartKey } from '../../src/data/menu'
import { cartLines, cartTotals } from '../../src/lib/cart'

describe('keranjang pesanan', () => {
  it('kosong berarti nol porsi dan nol rupiah', () => {
    expect(cartTotals({}, FALLBACK_MENU_ITEMS)).toEqual({ count: 0, subtotal: 0 })
  })

  it('menjumlahkan porsi dan harga dari katalog DineFlow', () => {
    const teh = cartKey(8)
    const mieBesar = cartKey(3, 30)
    const totals = cartTotals({ [teh]: 2, [mieBesar]: 1 }, FALLBACK_MENU_ITEMS)
    expect(totals.count).toBe(3)
    expect(totals.subtotal).toBe(5000 * 2 + 22000)
  })

  it('mengabaikan qty nol atau negatif', () => {
    expect(cartTotals({ '8': 0, '14': -2 }, FALLBACK_MENU_ITEMS)).toEqual({
      count: 0,
      subtotal: 0,
    })
  })

  it('menghasilkan payload sesuai format DineFlow termasuk varian', () => {
    const lines = cartLines({ '8': 3, '3:30': 1 }, FALLBACK_MENU_ITEMS)
    expect(lines).toEqual([
      { menuItemId: 8, variantId: 0, variantName: undefined, qty: 3, price: 5000 },
      { menuItemId: 3, variantId: 30, variantName: 'Besar', qty: 1, price: 22000 },
    ])
  })
})
