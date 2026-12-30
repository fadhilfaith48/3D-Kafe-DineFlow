import { create } from 'zustand'
import { FALLBACK_MENU_ITEMS } from '../data/menu'
import type { MenuItem } from '../types/scene'

interface MenuState {
  /** Katalog aktif; jatuh ke snapshot DineFlow bila fetch belum berhasil. */
  items: MenuItem[]
  /** True bila `items` berasal dari API DineFlow yang live. */
  live: boolean
  /**
   * Kata pencarian katalog. Disimpan di store (bukan state lokal komponen)
   * agar daftar menu di #menu dan panel pesanan QR menyaring dengan kata
   * yang sama — item yang ditemukan di daftar menu tetap terfilter saat
   * panel pesanan dibuka.
   */
  query: string
  setItems: (items: MenuItem[]) => void
  setQuery: (query: string) => void
}

/** Menu DineFlow yang dipakai bersama oleh OrderPanel dan MenuSection. */
export const useMenuStore = create<MenuState>((set) => ({
  items: FALLBACK_MENU_ITEMS,
  live: false,
  query: '',
  setItems: (items) => set({ items: items.length > 0 ? items : FALLBACK_MENU_ITEMS, live: items.length > 0 }),
  setQuery: (query) => set({ query }),
}))
