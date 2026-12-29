import { FALLBACK_MENU_ITEMS } from '../data/menu'
import { cartLines } from './cart'
import type { Cart } from '../store/useOrderStore'
import type { DineflowTable, MenuItem } from '../types/scene'

/** Base URL API DineFlow. Bisa dioverride lewat `VITE_DINEFLOW_API_URL`. */
const DEFAULT_API_URL = 'https://dineflow.duckdns.org/api'
const DEVICE_ID_KEY = 'kopi-senja:device-id'

export interface CreateOrderInput {
  /** `tables.id` numerik dari DineFlow (bukan nomor meja 3D). */
  tableId: number
  /** Token QR meja DineFlow, dipakai untuk resolusi & audit. */
  tableToken: string
  cart: Cart
  items: MenuItem[]
  note?: string
}

export interface OrderResult {
  orderId: string
  orderNumber: string
  status: string
  /** Total final dari DineFlow (sudah termasuk PPN). */
  total: number
  /** Payload QRIS dari Xendit via DineFlow untuk dirender sebagai QR. */
  qrContent?: string
  reference?: string
  mode: 'demo' | 'live'
}

export type PaymentStatus = 'pending' | 'paid' | 'expired' | 'failed'

/** URL API DineFlow (tanpa trailing slash). Kosong = mode demo lokal. */
export function dineflowApiUrl(): string {
  const raw = import.meta.env.VITE_DINEFLOW_API_URL
  if (raw === '') return ''
  const text = raw === undefined || raw === null ? DEFAULT_API_URL : String(raw)
  return text.trim().replace(/\/+$/, '')
}

export function isLiveCheckout(): boolean {
  return dineflowApiUrl().length > 0
}

/** ID perangkat stabil untuk kuota self-order DineFlow (8–64 char). */
export function deviceId(): string {
  const fallback = () => `web-${Math.random().toString(36).slice(2, 18)}`
  try {
    const saved = localStorage.getItem(DEVICE_ID_KEY)
    if (saved && saved.length >= 8 && saved.length <= 64) return saved
    const uuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
        : Math.random().toString(36).slice(2, 18)
    const next = `web-${uuid}`
    localStorage.setItem(DEVICE_ID_KEY, next)
    return next
  } catch {
    return fallback()
  }
}

/** Kunci idempotensi per percobaan checkout (8–64 char). */
export function idempotencyKey(): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : Math.random().toString(36).slice(2) + Date.now().toString(36)
  return `idem-${random}`.slice(0, 64)
}

/** Bungkus respons JSON yang kadang memakai `{ data: ... }`, kadang flat. */
function unwrap<T>(json: unknown): T {
  if (json && typeof json === 'object' && 'data' in json) {
    return (json as { data: T }).data
  }
  return json as T
}

async function readError(response: Response): Promise<string> {
  try {
    const json = (await response.json()) as unknown
    if (json && typeof json === 'object') {
      const record = json as Record<string, unknown>
      const message = record.message ?? record.error
      if (typeof message === 'string' && message.trim()) return message
      if (Array.isArray(message) && typeof message[0] === 'string') return message[0]
    }
  } catch {
    // abaikan body non-JSON
  }
  return `DineFlow menolak permintaan (HTTP ${response.status}).`
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const api = dineflowApiUrl()
  if (!api) throw new Error('API DineFlow belum dikonfigurasi.')
  const response = await fetch(`${api}${path}`, init)
  if (!response.ok) throw new Error(await readError(response))
  return unwrap<T>((await response.json()) as unknown)
}

/** Ambil katalog menu terbaru dari DineFlow. */
export async function fetchMenuItems(): Promise<MenuItem[]> {
  if (!isLiveCheckout()) return FALLBACK_MENU_ITEMS
  const json = await requestJson<unknown>('/menu-items')
  const list = Array.isArray(json)
    ? json
    : (json as { data?: unknown }).data
  if (!Array.isArray(list)) {
    throw new Error('Respons menu DineFlow tidak valid.')
  }
  return list as MenuItem[]
}

/** Resolusi token QR meja DineFlow -> data meja (id numerik). */
export async function resolveTableByToken(token: string): Promise<DineflowTable> {
  const clean = token.trim()
  if (!clean) throw new Error('Token QR meja kosong.')
  return requestJson<DineflowTable>(`/tables/${encodeURIComponent(clean)}`)
}

/**
 * Satu pintu self-order:
 * - mode demo (tanpa API): order lokal, tidak dikirim ke server.
 * - mode live: POST /orders lalu POST /orders/{id}/checkout (QRIS Xendit).
 *
 * Total & harga dihitung ulang oleh DineFlow; frontend hanya menampilkan
 * `qrContent` hasil checkout dan memantau status pembayarannya.
 */
export async function createOrder(input: CreateOrderInput): Promise<OrderResult> {
  const api = dineflowApiUrl()
  const lines = cartLines(input.cart, input.items)

  if (!api) {
    await new Promise((resolve) => setTimeout(resolve, 500))
    const total = lines.reduce((sum, line) => sum + line.price * line.qty, 0)
    const suffix = Date.now().toString(36).toUpperCase().slice(-5)
    return {
      orderId: `DEMO-${suffix}`,
      orderNumber: `DEMO-${suffix}`,
      status: 'demo',
      total,
      mode: 'demo',
    }
  }

  if (lines.length === 0) throw new Error('Keranjang masih kosong.')
  if (!Number.isFinite(input.tableId) || input.tableId <= 0) {
    throw new Error('Meja DineFlow belum terverifikasi.')
  }

  const note = input.note?.trim() || undefined
  const created = await requestJson<{
    id: number
    orderNumber?: string
    status?: string
    total?: number
  }>('/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-Id': deviceId(),
      'X-Idempotency-Key': idempotencyKey(),
    },
    body: JSON.stringify({
      tableId: input.tableId,
      items: lines.map((line) => ({
        menuItemId: line.menuItemId,
        quantity: line.qty,
        ...(line.variantName ? { variantName: line.variantName } : {}),
        ...(note ? { note } : {}),
      })),
    }),
  })

  if (!created.id) {
    throw new Error('Respons DineFlow tidak berisi id pesanan.')
  }

  const checkout = await requestJson<{
    reference?: string
    qrContent?: string
    gateway?: string
    status?: string
  }>(`/orders/${created.id}/checkout`, { method: 'POST' })

  if (!checkout.qrContent || !checkout.reference) {
    throw new Error('DineFlow belum menghasilkan QRIS untuk pesanan ini.')
  }

  return {
    orderId: String(created.id),
    orderNumber: created.orderNumber ?? `ORD-${created.id}`,
    status: created.status ?? 'menunggu',
    total: typeof created.total === 'number' ? created.total : 0,
    qrContent: checkout.qrContent,
    reference: checkout.reference,
    mode: 'live',
  }
}

/** Tahapan dapur DineFlow yang tampil di `items[].status`. */
export type KitchenStatus = 'baru' | 'dimasak' | 'siap' | 'diantar' | 'selesai'

export const KITCHEN_STAGES: KitchenStatus[] = ['baru', 'dimasak', 'siap', 'diantar']

export const KITCHEN_STATUS_LABELS: Record<KitchenStatus, string> = {
  baru: 'Menunggu dapur',
  dimasak: 'Sedang dimasak',
  siap: 'Siap diantar',
  diantar: 'Sedang diantarkan',
  selesai: 'Selesai',
}

/** Normalisasi status item dari DineFlow (`baru`, `dimasak`, `siap`, `diantar`). */
export function normalizeKitchenStatus(rawValue: unknown): KitchenStatus {
  const raw = String(rawValue ?? '').trim().toLowerCase()
  const exact: Record<string, KitchenStatus> = {
    baru: 'baru',
    new: 'baru',
    dimasak: 'dimasak',
    diproses: 'dimasak',
    cooking: 'dimasak',
    siap: 'siap',
    ready: 'siap',
    diantar: 'diantar',
    diantarkan: 'diantar',
    delivered: 'diantar',
    selesai: 'selesai',
    done: 'selesai',
  }
  if (exact[raw]) return exact[raw]
  if (raw.includes('siap') || raw.includes('ready')) return 'siap'
  if (raw.includes('antar') || raw.includes('deliver')) return 'diantar'
  if (raw.includes('masak') || raw.includes('proses') || raw.includes('dapur')) return 'dimasak'
  if (raw.includes('selesai') || raw.includes('done')) return 'selesai'
  return 'baru'
}

export interface OrderStatusItem {
  name: string
  quantity: number
  price: number
  variantName?: string | null
  note?: string | null
  /** Status mentah item DineFlow, mis. `baru`, `dimasak`, `siap`, `diantar`. */
  status?: string
  kitchenStatus: KitchenStatus
}

export interface OrderStatusResult {
  status: PaymentStatus
  orderNumber: string
  /** Status mentah pesanan DineFlow, mis. `dibayar`, `menunggu`, `dibatalkan`. */
  orderStatus: string
  /** Metode pembayaran dari DineFlow, mis. `qris`, `tunai`. */
  paymentMethod?: string
  /** Total final dari server (sudah termasuk pajak). */
  total?: number
  items: OrderStatusItem[]
  /** Alasan pembatalan/void bila ada. */
  voidReason?: string | null
}

/** Ringkasan progres dapur berdasarkan status paling lambat dari seluruh menu. */
export function kitchenProgress(result: OrderStatusResult | null): {
  step: number
  label: string
} {
  if (result?.orderStatus === 'selesai') {
    return { step: 3, label: 'Pesanan selesai · Selamat menikmati!' }
  }
  if (!result || result.items.length === 0) {
    if (result?.orderStatus === 'diproses') return { step: 1, label: 'Sedang dimasak' }
    return { step: 0, label: 'Menunggu dapur' }
  }
  const steps = result.items.map((item) =>
    Math.min(KITCHEN_STAGES.length - 1, Math.max(0, KITCHEN_STAGES.indexOf(item.kitchenStatus))),
  )
  const slowest = Math.min(...steps)
  if (steps.every((step) => step === KITCHEN_STAGES.length - 1)) {
    return { step: 3, label: 'Pesanan selesai · Selamat menikmati!' }
  }
  return {
    step: slowest,
    label: KITCHEN_STATUS_LABELS[KITCHEN_STAGES[slowest]],
  }
}

function normalizePaymentStatus(rawValue: unknown): PaymentStatus {
  const raw = String(rawValue ?? 'pending').trim().toLowerCase()
  if (
    [
      'paid',
      'lunas',
      'success',
      'succeeded',
      'completed',
      'settlement',
      'settled',
      'captured',
      'capture',
      'dibayar',
      'berhasil',
      'sukses',
      'selesai',
    ].includes(raw)
  ) {
    return 'paid'
  }
  if (['expired', 'kadaluarsa', 'expire'].includes(raw)) return 'expired'
  if (['failed', 'gagal', 'cancelled', 'canceled', 'dibatalkan', 'void', 'batal'].includes(raw)) {
    return 'failed'
  }
  return 'pending'
}

/** Cek status pembayaran QRIS dari DineFlow. */
export async function fetchPaymentStatus(reference: string): Promise<PaymentStatus> {
  const json = await requestJson<Record<string, unknown>>(
    `/payments/${encodeURIComponent(reference)}/status`,
  )
  const payment =
    json.payment && typeof json.payment === 'object'
      ? (json.payment as Record<string, unknown>)
      : null

  // Cek beberapa kemungkinan nama field agar tahan terhadap bentuk respons berbeda.
  const candidates = [
    json.status,
    json.paymentStatus,
    json.payment_status,
    json.orderStatus,
    json.order_status,
    payment?.status,
    payment?.paymentStatus,
    payment?.payment_status,
  ]

  for (const candidate of candidates) {
    const normalized = normalizePaymentStatus(candidate)
    if (normalized !== 'pending') return normalized
  }

  return normalizePaymentStatus(candidates.find((value) => value != null) ?? 'pending')
}

/**
 * Cek status pesanan DineFlow (`GET /api/order-status/{orderNumber}`).
 *
 * Endpoint ini membaca status order MAUPUN pembayarannya, sehingga pembayaran
 * tunai / "bayar muka" dari kasir juga terdeteksi (bukan hanya QRIS).
 */
export async function fetchOrderStatus(orderNumber: string): Promise<OrderStatusResult> {
  const json = await requestJson<Record<string, unknown>>(
    `/order-status/${encodeURIComponent(orderNumber)}`,
  )
  const payment =
    json.payment && typeof json.payment === 'object'
      ? (json.payment as Record<string, unknown>)
      : null

  const orderStatus = String(json.status ?? 'menunggu')
  const rawPaymentStatus = payment?.status ?? json.paymentStatus ?? json.payment_status
  const orderState = normalizePaymentStatus(orderStatus)
  const paymentState = normalizePaymentStatus(rawPaymentStatus)

  // Status lunas dari pesanan ATAU pembayaran; pembatalan menang bila bukan lunas.
  let status: PaymentStatus = 'pending'
  if (orderState === 'paid' || paymentState === 'paid') status = 'paid'
  else if (orderState === 'expired' || paymentState === 'expired') status = 'expired'
  else if (orderState === 'failed' || paymentState === 'failed') status = 'failed'

  const rawItems = Array.isArray(json.items) ? json.items : []
  const items: OrderStatusItem[] = rawItems.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return []
    const item = entry as Record<string, unknown>
    if (typeof item.name !== 'string') return []
    return [
      {
        name: item.name,
        quantity: typeof item.quantity === 'number' ? item.quantity : 1,
        price: typeof item.price === 'number' ? item.price : 0,
        variantName: typeof item.variantName === 'string' ? item.variantName : null,
        note: typeof item.note === 'string' ? item.note : null,
        status: typeof item.status === 'string' ? item.status : undefined,
        kitchenStatus: normalizeKitchenStatus(item.status),
      },
    ]
  })

  return {
    status,
    orderNumber: String(json.orderNumber ?? orderNumber),
    orderStatus,
    paymentMethod:
      typeof payment?.method === 'string'
        ? payment.method
        : typeof payment?.paidVia === 'string'
          ? payment.paidVia
          : undefined,
    total: typeof json.total === 'number' ? json.total : undefined,
    items,
    voidReason: typeof json.voidReason === 'string' ? json.voidReason : null,
  }
}
