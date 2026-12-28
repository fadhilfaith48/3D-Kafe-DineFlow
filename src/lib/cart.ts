import { parseCartKey } from '../data/menu'
import type { MenuItem } from '../types/scene'
import type { Cart } from '../store/useOrderStore'

export interface CartTotals {
  /** Total porsi, dipakai untuk badge keranjang. */
  count: number
  /** Estimasi subtotal sebelum PPN (total final dihitung ulang DineFlow). */
  subtotal: number
}

export interface CartLine {
  menuItemId: number
  variantId: number
  variantName?: string
  qty: number
  price: number
}

/** Hitung jumlah porsi & estimasi subtotal dari keranjang + katalog menu. */
export function cartTotals(cart: Cart, items: MenuItem[]): CartTotals {
  let count = 0
  let subtotal = 0

  for (const [key, qty] of Object.entries(cart)) {
    if (qty <= 0) continue
    const parsed = parseCartKey(key, items)
    if (!parsed) continue
    count += qty
    subtotal += qty * parsed.price
  }

  return { count, subtotal }
}

/** Ubah keranjang menjadi baris item sesuai format DineFlow. */
export function cartLines(cart: Cart, items: MenuItem[]): CartLine[] {
  const lines: CartLine[] = []

  for (const [key, qty] of Object.entries(cart)) {
    if (qty <= 0) continue
    const parsed = parseCartKey(key, items)
    if (!parsed) continue
    lines.push({
      menuItemId: parsed.item.id,
      variantId: parsed.variant?.id ?? 0,
      variantName: parsed.variant?.name ?? undefined,
      qty,
      price: parsed.price,
    })
  }

  return lines
}
