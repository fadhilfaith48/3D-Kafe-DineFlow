import {
  KITCHEN_STAGES,
  type KitchenStatus,
  type OrderStatusResult,
} from './orderApi'

/**
 * Pesanan aktif milik sesi ini yang dipakai adegan 3D untuk menampilkan
 * pelanggan yang duduk di mejanya. Hanya meja sesi ini yang diketahui
 * frontend (endpoint DineFlow tidak menyediakan daftar semua meja terisi).
 */
export interface ActiveOrder {
  /** Nomor pesanan DineFlow, mis. `ORD-123` (atau `DEMO-…` di mode demo). */
  orderNumber: string
  /** ID meja di scene 3D, mis. `table_03`. */
  tableId: string
  /** Nomor meja DineFlow, mis. `T3` (untuk label). */
  dineflowTableNumber: string | null
  paymentStatus: 'pending' | 'paid' | 'expired' | 'failed'
  kitchenStatus: KitchenStatus
  /** Status mentah pesanan dari DineFlow, mis. `menunggu`, `diproses`, `selesai`. */
  orderStatus: string
  /** Terakhir diperbarui dari polling (epoch ms). */
  updatedAt: number
}

/** Tahap dapur ringkas dari hasil status pesanan (paling lambat dari semua item). */
export function deriveActiveKitchenStage(status: OrderStatusResult): KitchenStatus {
  if (status.orderStatus === 'selesai') return 'selesai'
  if (status.items.length === 0) {
    return status.orderStatus === 'diproses' ? 'dimasak' : 'baru'
  }
  if (status.items.every((item) => item.kitchenStatus === 'selesai')) return 'selesai'
  const slowest = Math.min(
    ...status.items.map((item) =>
      item.kitchenStatus === 'selesai'
        ? KITCHEN_STAGES.length - 1
        : Math.max(0, KITCHEN_STAGES.indexOf(item.kitchenStatus)),
    ),
  )
  return KITCHEN_STAGES[slowest]
}

/** Pelanggan duduk ditampilkan hanya untuk pesanan sesi ini yang sudah lunas. */
export function isSeatedOrder(order: ActiveOrder | null | undefined): boolean {
  return Boolean(order && order.paymentStatus === 'paid' && order.tableId && order.orderNumber)
}
