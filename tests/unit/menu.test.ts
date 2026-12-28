import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  FALLBACK_MENU_ITEMS,
  cartKey,
  defaultVariant,
  formatRupiah,
  parseCartKey,
  unitPrice,
} from '../../src/data/menu'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('katalog menu DineFlow', () => {
  it('berisi menu dengan id unik', () => {
    expect(FALLBACK_MENU_ITEMS.length).toBeGreaterThan(10)
    expect(new Set(FALLBACK_MENU_ITEMS.map((item) => item.id)).size).toBe(
      FALLBACK_MENU_ITEMS.length,
    )
  })

  it('semua harga lebih besar dari nol', () => {
    FALLBACK_MENU_ITEMS.forEach((item) => {
      expect(item.price).toBeGreaterThan(0)
      expect(item.code).toMatch(/^#M/)
      expect(Array.isArray(item.variants)).toBe(true)
    })
  })

  it('memformat harga sebagai rupiah tanpa desimal', () => {
    expect(formatRupiah(32000)).toMatch(/32\.000/)
  })

  it('memilih varian pertama yang tersedia sebagai default', () => {
    const mieAyam = FALLBACK_MENU_ITEMS.find((item) => item.code === '#M03')!
    expect(defaultVariant(mieAyam)?.name).toBe('Original')
    expect(unitPrice(mieAyam, defaultVariant(mieAyam))).toBe(16000)
  })

  it('membuat dan mem-parse kunci keranjang beserta varian', () => {
    const key = cartKey(3, 30)
    expect(key).toBe('3:30')
    const parsed = parseCartKey(key, FALLBACK_MENU_ITEMS)
    expect(parsed?.item.name).toBe('Mie Ayam')
    expect(parsed?.variant?.name).toBe('Besar')
    expect(parsed?.price).toBe(22000)
  })
})
