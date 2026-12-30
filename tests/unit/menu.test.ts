import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  FALLBACK_MENU_ITEMS,
  cartKey,
  defaultVariant,
  filterMenuItems,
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

  it('menampilkan semua menu saat pencarian kosong atau hanya spasi', () => {
    expect(filterMenuItems(FALLBACK_MENU_ITEMS, '')).toHaveLength(
      FALLBACK_MENU_ITEMS.length,
    )
    expect(filterMenuItems(FALLBACK_MENU_ITEMS, '   ')).toHaveLength(
      FALLBACK_MENU_ITEMS.length,
    )
  })

  it('mencari berdasarkan nama tanpa membedakan huruf besar/kecil', () => {
    const results = filterMenuItems(FALLBACK_MENU_ITEMS, 'KOPI')
    expect(results.map((item) => item.name)).toEqual(['Kopi Hitam'])
  })

  it('mencari berdasarkan deskripsi dan memperhatikan setiap kata', () => {
    // Sate Ayam (#M04) dan Gado-Gado sama-sama berdeskripsi "...bumbu kacang".
    const byDescription = filterMenuItems(FALLBACK_MENU_ITEMS, 'bumbu kacang')
    expect(byDescription.map((item) => item.code)).toEqual(['#M04', '#M05'])

    // Urutan kata tidak penting: "kacang bumbu" menemukan hasil yang sama.
    const reversed = filterMenuItems(FALLBACK_MENU_ITEMS, 'kacang bumbu')
    expect(reversed.map((item) => item.id)).toEqual(
      byDescription.map((item) => item.id),
    )
  })

  it('mencari berdasarkan kode menu dengan atau tanpa tanda #', () => {
    expect(filterMenuItems(FALLBACK_MENU_ITEMS, '#M03').map((item) => item.name)).toEqual([
      'Mie Ayam',
    ])
    expect(filterMenuItems(FALLBACK_MENU_ITEMS, 'm11').map((item) => item.name)).toEqual([
      'Es Kelapa Muda',
    ])
  })

  it('mencari berdasarkan nama varian', () => {
    // Varian "Besar" ada di Mie Ayam (#M03) dan Es Jeruk (#M09).
    expect(filterMenuItems(FALLBACK_MENU_ITEMS, 'besar').map((item) => item.code)).toEqual([
      '#M03',
      '#M09',
    ])
    // Varian "+ telur" hanya ada di Tahu tek (#M20).
    expect(filterMenuItems(FALLBACK_MENU_ITEMS, '+ telur').map((item) => item.code)).toEqual([
      '#M20',
    ])
  })

  it('mencari teks pengganti deskripsi kosong seperti yang tampil di kartu', () => {
    // Item berdeskripsi null (#M08, #M09, #M11, #M12, #M13, #M15, #M16)
    // menampilkan "Tersedia untuk pemesanan mandiri." sehingga teks itu bisa dicari.
    const results = filterMenuItems(FALLBACK_MENU_ITEMS, 'tersedia untuk pemesanan mandiri')
    expect(results.map((item) => item.code)).toEqual([
      '#M08',
      '#M09',
      '#M11',
      '#M12',
      '#M13',
      '#M15',
      '#M16',
    ])
  })

  it('tidak error pada deskripsi null dan mengembalikan kosong bila tak cocok', () => {
    // Es Teh Manis (#M08) berdeskripsi null; tetap ditemukan lewat nama.
    const byName = filterMenuItems(FALLBACK_MENU_ITEMS, 'es teh')
    expect(byName.map((item) => item.code)).toContain('#M08')

    expect(filterMenuItems(FALLBACK_MENU_ITEMS, 'rendang')).toEqual([])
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
