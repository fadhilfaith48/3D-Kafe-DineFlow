import { create } from 'zustand'
import { FALLBACK_MENU_ITEMS } from '../data/menu'
import type { MenuItem } from '../types/scene'

interface MenuState {
  /** Katalog aktif; jatuh ke snapshot DineFlow bila fetch belum berhasil. */
  items: MenuItem[]
  /** True bila `items` berasal dari API DineFlow yang live. */
  live: boolean
  setItems: (items: MenuItem[]) => void
}

/** Menu DineFlow yang dipakai bersama oleh OrderPanel dan MenuSection. */
export const useMenuStore = create<MenuState>((set) => ({
  items: FALLBACK_MENU_ITEMS,
  live: false,
  setItems: (items) => set({ items: items.length > 0 ? items : FALLBACK_MENU_ITEMS, live: items.length > 0 }),
}))
