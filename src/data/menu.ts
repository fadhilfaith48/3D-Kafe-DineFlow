import type { MenuItem, MenuVariant } from '../types/scene'

/**
 * Snapshot katalog DineFlow (`GET /api/menu-items`) yang dipakai saat API
 * belum bisa dijangkau (offline / mode demo). Saat API aktif, daftar menu
 * diambil langsung dari DineFlow lewat `fetchMenuItems()`.
 */
export const FALLBACK_MENU_ITEMS: MenuItem[] = [
  {
    id: 1, code: '#M01', name: 'Nasi Goreng Spesial',
    description: 'Nasi goreng dengan telur, ayam, dan kerupuk',
    price: 19000, categoryId: 1, available: true, isSpicy: true, variants: [],
  },
  {
    id: 2, code: '#M02', name: 'Ayam Bakar',
    description: 'Ayam bakar bumbu kecap, sambal, lalapan',
    price: 22000, categoryId: 1, available: true, isSpicy: true, variants: [],
  },
  {
    id: 3, code: '#M03', name: 'Mie Ayam',
    description: 'Mie ayam pangsit dengan kuah kaldu',
    price: 16000, categoryId: 1, available: true, isSpicy: true,
    variants: [
      { id: 29, name: 'Original', price: 16000, available: true, order: 0 },
      { id: 30, name: 'Besar', price: 22000, available: true, order: 1 },
    ],
  },
  {
    id: 4, code: '#M04', name: 'Sate Ayam (10)',
    description: 'Sate ayam dengan bumbu kacang',
    price: 25000, categoryId: 1, available: true, isSpicy: false, variants: [],
  },
  {
    id: 5, code: '#M05', name: 'Gado-Gado',
    description: 'Sayuran rebus, tahu tempe, bumbu kacang',
    price: 15000, categoryId: 1, available: true, isSpicy: false, variants: [],
  },
  {
    id: 6, code: '#M06', name: 'Soto Ayam',
    description: 'Soto ayam dengan nasi dan emping',
    price: 17000, categoryId: 1, available: true, isSpicy: false, variants: [],
  },
  {
    id: 7, code: '#M07', name: 'Nasi Uduk',
    description: 'Nasi uduk dengan ayam goreng dan sambal',
    price: 19000, categoryId: 1, available: false, isSpicy: true, variants: [],
  },
  {
    id: 8, code: '#M08', name: 'Es Teh Manis',
    description: null,
    price: 5000, categoryId: 2, available: true, isSpicy: false, variants: [],
  },
  {
    id: 9, code: '#M09', name: 'Es Jeruk',
    description: null,
    price: 7000, categoryId: 2, available: true, isSpicy: false,
    variants: [
      { id: 31, name: 'Original', price: 7000, available: true, order: 0 },
      { id: 32, name: 'Besar', price: 10000, available: true, order: 1 },
    ],
  },
  {
    id: 10, code: '#M10', name: 'Jus Alpukat',
    description: 'Jus alpukat segar dengan susu cokelat',
    price: 12000, categoryId: 2, available: false, isSpicy: false, variants: [],
  },
  {
    id: 11, code: '#M11', name: 'Es Kelapa Muda',
    description: null,
    price: 15000, categoryId: 2, available: true, isSpicy: false, variants: [],
  },
  {
    id: 12, code: '#M12', name: 'Kopi Hitam',
    description: null,
    price: 8000, categoryId: 2, available: true, isSpicy: false, variants: [],
  },
  {
    id: 13, code: '#M13', name: 'Teh Hangat',
    description: null,
    price: 4000, categoryId: 2, available: true, isSpicy: false, variants: [],
  },
  {
    id: 14, code: '#M14', name: 'Pisang Goreng',
    description: 'Pisang goreng dengan cokelat dan keju',
    price: 12000, categoryId: 3, available: true, isSpicy: false, variants: [],
  },
  {
    id: 15, code: '#M15', name: 'Es Krim Vanilla',
    description: null,
    price: 10000, categoryId: 3, available: true, isSpicy: false, variants: [],
  },
  {
    id: 16, code: '#M16', name: 'Puding Cokelat',
    description: null,
    price: 9000, categoryId: 3, available: true, isSpicy: false, variants: [],
  },
  {
    id: 17, code: '#M17', name: 'Roti Bakar',
    description: 'Roti bakar isi cokelat keju',
    price: 13000, categoryId: 3, available: true, isSpicy: false, variants: [],
  },
  {
    id: 18, code: '#M18', name: 'Paket Nasi Ayam + Es Teh',
    description: 'Hemat: ayam bakar + nasi + es teh manis',
    price: 25000, categoryId: 4, available: true, isSpicy: false, variants: [],
  },
  {
    id: 19, code: '#M19', name: 'Paket Nasi Goreng + Es Jeruk',
    description: 'Hemat: nasi goreng spesial + es jeruk',
    price: 23000, categoryId: 4, available: true, isSpicy: false, variants: [],
  },
  {
    id: 23, code: '#M20', name: 'Tahu tek',
    description: 'makanan khas',
    price: 12000, categoryId: 1, available: true, isSpicy: true,
    variants: [
      { id: 35, name: 'Origanal', price: 12000, available: true, order: 0 },
      { id: 36, name: '+ telur', price: 15000, available: true, order: 1 },
    ],
  },
]

/** Alias kompatibilitas untuk komponen yang memakai katalog statis. */
export const MENU_ITEMS = FALLBACK_MENU_ITEMS

export const formatRupiah = (value: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value)

/** Teks pengganti yang ditampilkan kartu menu saat deskripsi item kosong. */
export const MENU_ITEM_FALLBACK_DESCRIPTION = 'Tersedia untuk pemesanan mandiri.'

/**
 * Saring item menu berdasarkan teks yang tampil di katalog: nama, kode
 * (mis. `#M03`), deskripsi (termasuk teks pengganti saat deskripsi kosong),
 * dan nama varian (mis. `Besar`, `+ telur`).
 *
 * Pencarian dilakukan langsung saat pengguna mengetik: hasil kosong
 * berarti semua item tampil. Setiap kata pada query harus ditemukan
 * (tidak peka huruf besar/kecil) pada salah satu teks di atas, sehingga
 * urutan kata tidak penting — mis. "kacang bumbu" tetap menemukan item
 * berdeskripsi "bumbu kacang".
 */
export function filterMenuItems(items: MenuItem[], query: string): MenuItem[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return items

  const tokens = normalized.split(/\s+/u)
  return items.filter((item) => {
    const description = item.description?.trim()
      ? item.description
      : MENU_ITEM_FALLBACK_DESCRIPTION
    const variantNames = item.variants.map((variant) => variant.name).join(' ')
    const haystack =
      `${item.name} ${item.code} ${description} ${variantNames}`.toLowerCase()
    return tokens.every((token) => haystack.includes(token))
  })
}

/** Kunci keranjang yang membedakan varian dari item yang sama. */
export function cartKey(menuItemId: number, variantId = 0): string {
  return variantId > 0 ? `${menuItemId}:${variantId}` : `${menuItemId}`
}

/** Varian pertama yang tersedia; `null` bila item tanpa varian. */
export function defaultVariant(item: MenuItem): MenuVariant | null {
  const available = item.variants.filter((variant) => variant.available)
  if (available.length === 0) return null
  return [...available].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0]
}

/** Harga satuan efektif (harga varian bila ada, else harga item). */
export function unitPrice(item: MenuItem, variant: MenuVariant | null): number {
  return variant ? variant.price : item.price
}

/** Parse kunci keranjang menjadi item + varian yang sesuai katalog. */
export function parseCartKey(key: string, items: MenuItem[]) {
  const [rawId, rawVariantId] = key.split(':')
  const item = items.find((entry) => entry.id === Number(rawId))
  if (!item) return null
  const variantId = rawVariantId ? Number(rawVariantId) : 0
  const variant = item.variants.find((entry) => entry.id === variantId) ?? null
  return { item, variant, price: unitPrice(item, variant) }
}
