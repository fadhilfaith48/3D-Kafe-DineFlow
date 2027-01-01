import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ActiveOrder } from '../lib/activeOrder'
import { isOrderSessionExpired } from '../lib/orderSession'

/**
 * Store untuk mode interaksi self‑order / staff map.
 * Menyimpan informasi yang berasal dari URL QR (meja 3D & token DineFlow),
 * data meja DineFlow yang sudah di-resolve, mode aktif, dan keranjang.
 *
 * Checkout lewat `createOrder` di `src/lib/orderApi.ts` memakai alur
 * DineFlow (POST /orders + /checkout) dengan pembayaran QRIS.
 */
export type InteractionMode = 'visitor' | 'selfOrder' | 'staffMap'

/** Kunci `cartKey(menuItemId, variantId)` -> jumlah porsi; qty 0 dihapus. */
export type Cart = Record<string, number>

interface OrderState {
  mode: InteractionMode
  /** ID meja di scene 3D, mis. `table_03`. */
  tableId: string | null
  /** Token QR meja DineFlow (`tables.qr_code`). */
  tableToken: string | null
  /** `tables.id` numerik dari DineFlow hasil resolusi token. */
  dineflowTableId: number | null
  /** Nomor meja DineFlow, mis. `T1`. */
  dineflowTableNumber: string | null
  /** Waktu scan QR terakhir; dipakai untuk masa berlaku sesi. */
  sessionAt: number | null
  cart: Cart
  /** Catatan opsional untuk dapur/barista (dikirim ke semua item). */
  note: string
  /** Panel pesanan dikecilkan jadi tombol kecil. */
  panelCollapsed: boolean
  /**
   * Pesanan sesi ini (setelah checkout) — dipakai adegan 3D untuk
   * menampilkan pelanggan yang duduk di meja ini saat sudah lunas.
   */
  activeOrder: ActiveOrder | null
  /**
   * ID item menu yang baru saja dipilih dari daftar menu (#menu) untuk
   * disorot di panel pesanan. Sementara (tidak disimpan persisten) dan
   * dibersihkan panel setelah beberapa detik.
   */
  highlightedItemId: number | null
  /** Set mode dan data QR (jika ada) */
  setMode: (mode: InteractionMode) => void
  setTableInfo: (tableId: string | null, token: string | null) => void
  /** Simpan hasil resolusi token QR ke meja DineFlow. */
  setDineflowTable: (id: number | null, number: string | null) => void
  /** Kosongkan sesi QR jika sudah lewat masa berlaku. */
  expireSession: (now?: number) => void
  /** Simpan pesanan yang baru dibuat (status awal dari checkout). */
  setActiveOrder: (order: ActiveOrder | null) => void
  /** Perbarui sebagian pesanan aktif dari hasil polling (no-op bila kosong). */
  updateActiveOrder: (patch: Partial<ActiveOrder>) => void
  /** Hapus pesanan aktif (pelanggan duduk ikut hilang). */
  clearActiveOrder: () => void
  setNote: (note: string) => void
  setPanelCollapsed: (collapsed: boolean) => void
  setHighlightedItemId: (id: number | null) => void
  /** Buka panel self-order dari sorotan meja 3D. */
  openOrderPanel: () => void
  /** Tambah satu porsi menu. */
  addItem: (menuId: string) => void
  /** Kurangi satu porsi; qty 0 menghapus baris. */
  removeItem: (menuId: string) => void
  /** Set jumlah langsung (0 = hapus). */
  setQty: (menuId: string, qty: number) => void
  clearCart: () => void
}

export const useOrderStore = create<OrderState>()(
  persist(
    (set, get) => ({
      mode: 'visitor',
      tableId: null,
      tableToken: null,
      dineflowTableId: null,
      dineflowTableNumber: null,
      sessionAt: null,
      cart: {},
      note: '',
      panelCollapsed: false,
      activeOrder: null,
      highlightedItemId: null,
      setMode: (mode) => set({ mode }),
      setTableInfo: (tableId, token) =>
        set((state) => ({
          tableId,
          tableToken: token,
          dineflowTableId: state.tableToken === token ? state.dineflowTableId : null,
          dineflowTableNumber: state.tableToken === token ? state.dineflowTableNumber : null,
          sessionAt: tableId ? Date.now() : null,
          // Pindah meja = keranjang lama tidak berlaku lagi.
          ...(state.tableId !== tableId
            ? {
                cart: {},
                note: '',
                panelCollapsed: false,
                highlightedItemId: null,
                activeOrder: null,
              }
            : {}),
        })),
      setDineflowTable: (id, number) =>
        set({ dineflowTableId: id, dineflowTableNumber: number }),
      expireSession: (now = Date.now()) => {
        // Belum ada sesi (mis. sedang menunggu resolusi token QR) → jangan hapus token.
        if (get().sessionAt === null) return
        if (!isOrderSessionExpired(get().sessionAt, now)) return
        set({
          mode: 'visitor',
          tableId: null,
          tableToken: null,
          dineflowTableId: null,
          dineflowTableNumber: null,
          sessionAt: null,
          cart: {},
          note: '',
          panelCollapsed: false,
          highlightedItemId: null,
          activeOrder: null,
        })
      },
      setNote: (note) => set({ note }),
      setPanelCollapsed: (collapsed) => set({ panelCollapsed: collapsed }),
      setHighlightedItemId: (id) => set({ highlightedItemId: id }),
      openOrderPanel: () => set({ mode: 'selfOrder', panelCollapsed: false }),
      addItem: (menuId) =>
        set((state) => ({
          cart: { ...state.cart, [menuId]: (state.cart[menuId] ?? 0) + 1 },
        })),
      removeItem: (menuId) =>
        set((state) => {
          const next = { ...state.cart }
          const qty = (next[menuId] ?? 0) - 1
          if (qty <= 0) delete next[menuId]
          else next[menuId] = qty
          return { cart: next }
        }),
      setQty: (menuId, qty) =>
        set((state) => {
          const next = { ...state.cart }
          if (qty <= 0) delete next[menuId]
          else next[menuId] = Math.floor(qty)
          return { cart: next }
        }),
      clearCart: () => set({ cart: {}, note: '' }),
      setActiveOrder: (order) => set({ activeOrder: order }),
      updateActiveOrder: (patch) =>
        set((state) =>
          state.activeOrder ? { activeOrder: { ...state.activeOrder, ...patch } } : state,
        ),
      clearActiveOrder: () => set({ activeOrder: null }),
    }),
    {
      name: 'kopi-senja:order',
      partialize: (state) => ({
        mode: state.mode,
        tableId: state.tableId,
        tableToken: state.tableToken,
        dineflowTableId: state.dineflowTableId,
        dineflowTableNumber: state.dineflowTableNumber,
        sessionAt: state.sessionAt,
        cart: state.cart,
        note: state.note,
        panelCollapsed: state.panelCollapsed,
        activeOrder: state.activeOrder,
      }),
    },
  ),
)
