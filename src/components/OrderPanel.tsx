import { Check, Minus, Plus, QrCode, ReceiptText, RefreshCw, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { cartKey, defaultVariant, filterMenuItems, formatRupiah, unitPrice } from '../data/menu'
import { tableIdFromDineflowNumber } from '../data/sceneLayout'
import { deriveActiveKitchenStage } from '../lib/activeOrder'
import { cartTotals } from '../lib/cart'
import {
  KITCHEN_STAGES,
  KITCHEN_STATUS_LABELS,
  createOrder,
  fetchOrderStatus,
  fetchPaymentStatus,
  isLiveCheckout,
  kitchenProgress,
  type KitchenStatus,
  type OrderResult,
  type OrderStatusResult,
} from '../lib/orderApi'
import { useHeroStore } from '../store/useHeroStore'
import { useMenuStore } from '../store/useMenuStore'
import { useOrderStore } from '../store/useOrderStore'

const KITCHEN_STAGE_SHORT = ['Diterima', 'Dimasak', 'Siap', 'Diantar']

const KITCHEN_BADGE_CLASS: Record<KitchenStatus, string> = {
  baru: 'bg-status-new/15 text-status-new',
  dimasak: 'bg-status-cooking/15 text-status-cooking-text',
  siap: 'bg-status-ready/15 text-status-ready-text',
  diantar: 'bg-status-done/15 text-status-done',
  selesai: 'bg-status-done/15 text-status-done',
}

type CheckoutState =
  | 'idle'
  | 'processing'
  | 'qr'
  | 'paid'
  | 'expired'
  | 'failed'
  | 'done'
  | 'error'

/**
 * Panel self-order dari QR meja (`?table=03&token=<qr_code_dineflow>`).
 *
 * Alur DineFlow: resolusi meja -> POST /orders -> POST /orders/{id}/checkout
 * -> tampil QRIS (`qrContent`) -> polling status pembayaran.
 * Tanpa API, checkout tetap bisa dicoba dalam mode demo lokal.
 */
export function OrderPanel() {
  const orderMode = useOrderStore((state) => state.mode)
  const tableId = useOrderStore((state) => state.tableId)
  const tableToken = useOrderStore((state) => state.tableToken)
  const dineflowTableId = useOrderStore((state) => state.dineflowTableId)
  const dineflowTableNumber = useOrderStore((state) => state.dineflowTableNumber)
  const cart = useOrderStore((state) => state.cart)
  const note = useOrderStore((state) => state.note)
  const setMode = useOrderStore((state) => state.setMode)
  const setNote = useOrderStore((state) => state.setNote)
  const addItem = useOrderStore((state) => state.addItem)
  const removeItem = useOrderStore((state) => state.removeItem)
  const clearCart = useOrderStore((state) => state.clearCart)
  const collapsed = useOrderStore((state) => state.panelCollapsed)
  const setCollapsed = useOrderStore((state) => state.setPanelCollapsed)
  const highlightedItemId = useOrderStore((state) => state.highlightedItemId)
  const setHighlightedItemId = useOrderStore((state) => state.setHighlightedItemId)
  const setActiveOrder = useOrderStore((state) => state.setActiveOrder)
  const updateActiveOrder = useOrderStore((state) => state.updateActiveOrder)
  const clearActiveOrder = useOrderStore((state) => state.clearActiveOrder)
  const heroMode = useHeroStore((state) => state.mode)
  const infoOpen = useHeroStore((state) => state.infoOpen)
  const reducedMotion = useHeroStore((state) => state.reducedMotion)
  const menu = useMenuStore((state) => state.items)
  // Kata pencarian yang sama dengan daftar menu #menu (useMenuStore).
  const menuQuery = useMenuStore((state) => state.query)
  const setMenuQuery = useMenuStore((state) => state.setQuery)
  const menuSearchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [variants, setVariants] = useState<Record<number, number>>({})
  const [checkout, setCheckout] = useState<CheckoutState>('idle')
  const [result, setResult] = useState<OrderResult | null>(null)
  const [orderStatus, setOrderStatus] = useState<OrderStatusResult | null>(null)
  const [error, setError] = useState('')
  const [statusTick, setStatusTick] = useState(0)
  const [checking, setChecking] = useState(false)
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null)

  const trimmedMenuQuery = menuQuery.trim()
  const filteredMenu = useMemo(
    () => filterMenuItems(menu, menuQuery),
    [menu, menuQuery],
  )

  const clearMenuSearch = () => {
    setMenuQuery('')
    menuSearchRef.current?.focus()
  }

  // Walk dan kartu info zona memiliki kontrol sendiri; jangan biarkan panel
  // pesanan menutupi joystick atau kartu tersebut.
  const hiddenByCamera = heroMode === 'walk' || heroMode === 'focus' || infoOpen

  // Polling status pesanan ke DineFlow selama halaman QR maupun nota tampil.
  // Memakai /order-status/{orderNumber} agar pembayaran tunai/"bayar muka" dari
  // kasir dan progres dapur (dimasak / siap / diantar) ikut ter-update;
  // fallback ke status QR bila endpoint itu gagal saat menunggu pembayaran.
  useEffect(() => {
    if ((checkout !== 'qr' && checkout !== 'paid') || !result || hiddenByCamera) return
    const orderNumber = result.orderNumber
    const reference = result.reference
    let active = true
    const applyStatus = (status: OrderStatusResult['status']) => {
      if (!active) return
      if (checkout === 'qr' && status === 'paid') setCheckout('paid')
      else if (status === 'expired') setCheckout('expired')
      else if (status === 'failed') setCheckout('failed')
    }
    const poll = () => {
      void fetchOrderStatus(orderNumber)
        .then((status) => {
          if (!active) return
          setOrderStatus(status)
          setLastCheckedAt(new Date().toLocaleTimeString('id-ID', { hour12: false }))
          setChecking(false)
          applyStatus(status.status)
          // Adegan 3D mengikuti: pelanggan duduk muncul saat lunas dan
          // animasinya menyesuaikan tahap dapur; hilang bila terminal gagal.
          if (status.status === 'expired' || status.status === 'failed') {
            clearActiveOrder()
          } else {
            updateActiveOrder({
              paymentStatus: status.status,
              kitchenStatus: deriveActiveKitchenStage(status),
              orderStatus: status.orderStatus,
              updatedAt: Date.now(),
            })
          }
        })
        .catch(() => {
          if (checkout === 'qr' && reference) {
            void fetchPaymentStatus(reference)
              .then(applyStatus)
              .catch(() => {})
              .finally(() => {
                if (active) setChecking(false)
              })
          } else if (active) {
            setChecking(false)
          }
        })
    }
    poll()
    const timer = window.setInterval(poll, 4000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [checkout, result, hiddenByCamera, statusTick, clearActiveOrder, updateActiveOrder])

  // Item yang dipilih dari daftar menu (#menu) disorot di sini: gulir daftar
  // panel ke itemnya, lalu sorotan dibersihkan setelah beberapa detik. Item
  // selalu ada di daftar terfilter karena kata pencarian kedua tempat sama.
  useEffect(() => {
    if (
      highlightedItemId === null ||
      collapsed ||
      hiddenByCamera ||
      checkout !== 'idle'
    ) {
      return
    }

    const container = listRef.current
    const target = container?.querySelector<HTMLElement>(
      `[data-menu-item-id="${highlightedItemId}"]`,
    )
    if (container && target) {
      const containerRect = container.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      const top =
        container.scrollTop +
        (targetRect.top - containerRect.top) -
        container.clientHeight / 2 +
        targetRect.height / 2
      container.scrollTo({
        top: Math.max(0, top),
        behavior: reducedMotion ? 'auto' : 'smooth',
      })
    }

    const timer = window.setTimeout(() => setHighlightedItemId(null), 5000)
    return () => window.clearTimeout(timer)
  }, [
    highlightedItemId,
    collapsed,
    hiddenByCamera,
    checkout,
    menu,
    reducedMotion,
    setHighlightedItemId,
  ])

  const paymentMethodLabel = (method?: string) => {
    const value = (method ?? '').toLowerCase()
    if (value.includes('tunai') || value.includes('cash')) return 'Tunai'
    if (value.includes('qris')) return 'QRIS'
    if (value.includes('transfer')) return 'Transfer'
    return method || 'DineFlow'
  }

  if (
    orderMode !== 'selfOrder' ||
    !tableToken ||
    (!tableId && !dineflowTableNumber) ||
    hiddenByCamera
  ) {
    return null
  }

  const tableNumber =
    tableId?.slice(-2) ?? dineflowTableNumber?.replace(/\D/g, '').padStart(2, '0') ?? ''
  const tableLabel = dineflowTableNumber ?? (tableNumber ? `Meja ${tableNumber}` : 'Meja')
  const { count, subtotal } = cartTotals(cart, menu)
  const live = isLiveCheckout()
  const tableReady = !live || dineflowTableId !== null

  const variantFor = (itemId: number, itemMenu: typeof menu) => {
    const item = itemMenu.find((entry) => entry.id === itemId)
    if (!item) return null
    const chosen = variants[itemId]
    return (
      item.variants.find((entry) => entry.id === chosen && entry.available) ??
      defaultVariant(item)
    )
  }

  const beginCheckout = async () => {
    if (count === 0 || checkout === 'processing' || !tableReady) return
    setCheckout('processing')
    setError('')

    try {
      const order = await createOrder({
        tableId: dineflowTableId ?? 0,
        tableToken,
        cart,
        items: menu,
        note,
      })
      setResult(order)
      setOrderStatus(null)
      setLastCheckedAt(null)
      clearCart()
      // Daftarkan pesanan aktif untuk adegan 3D (pelanggan duduk saat lunas).
      // Mode demo dianggap lunas simulasi dan makanannya langsung diantar.
      const activeTableId =
        tableId ?? tableIdFromDineflowNumber(dineflowTableNumber) ?? ''
      if (activeTableId) {
        setActiveOrder({
          orderNumber: order.orderNumber,
          tableId: activeTableId,
          dineflowTableNumber,
          paymentStatus: order.mode === 'demo' ? 'paid' : 'pending',
          kitchenStatus: order.mode === 'demo' ? 'diantar' : 'baru',
          orderStatus: order.status,
          updatedAt: Date.now(),
        })
      }
      setCheckout(order.mode === 'demo' ? 'done' : 'qr')
    } catch (cause) {
      setCheckout('error')
      setError(
        cause instanceof Error
          ? cause.message
          : 'Pesanan gagal dibuat. Coba lagi sebentar lagi.',
      )
    }
  }

  // Reset panel untuk pesan lagi. Menutup panel (close) mempertahankan
  // pesanan aktif — pelanggan di 3D tetap duduk sampai pesanan berakhir.
  const reset = (keepActiveOrder = false) => {
    setCheckout('idle')
    setResult(null)
    setOrderStatus(null)
    setError('')
    setMenuQuery('')
    if (!keepActiveOrder) clearActiveOrder()
  }

  const close = () => {
    setMode('visitor')
    setCollapsed(false)
    reset(true)
  }

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="pointer-events-auto absolute bottom-20 left-4 z-40 flex items-center gap-2 rounded-full border border-border-subtle bg-bg-surface px-4 py-2 text-xs font-semibold text-text-primary shadow-dropdown transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary sm:bottom-24 sm:left-6"
      >
        <ReceiptText className="h-4 w-4 text-accent-primary" aria-hidden="true" />
        <span className="font-num">{tableLabel}</span>
        {count > 0 ? (
          <span className="font-num rounded-full bg-accent-primary px-2 py-0.5 text-[10px] font-bold text-text-on-accent">
            {count}
          </span>
        ) : null}
      </button>
    )
  }

  const paymentScreen =
    checkout === 'qr' || checkout === 'paid' || checkout === 'expired' || checkout === 'failed'
  const progress = kitchenProgress(orderStatus)

  return (
    <section
      aria-label={`Pesanan Meja ${tableNumber}`}
      className="pointer-events-auto absolute inset-x-3 bottom-3 z-40 flex max-h-[82svh] flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface shadow-modal sm:inset-x-auto sm:right-5 sm:bottom-5 sm:max-h-[84svh] sm:w-[24rem] lg:right-8"
    >
      <header className="flex items-start justify-between gap-3 border-b border-border-subtle bg-bg-surface px-5 py-4">
        <div>
          <p className="text-[10px] font-bold tracking-[0.2em] text-accent-primary uppercase">
            Pesanan mandiri
          </p>
          <h2 className="mt-1 flex items-center gap-2 font-display text-xl font-semibold text-text-primary">
            <ReceiptText className="h-5 w-5 text-accent-primary" aria-hidden="true" />
            <span className="font-num">{tableLabel}</span>
          </h2>
          <p className="mt-1 text-[11px] text-text-secondary">
            {live ? 'Terhubung ke DineFlow · bayar dengan QRIS' : 'Meja dari tautan QR · mode demo'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Kecilkan panel pesanan"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle text-text-secondary transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary focus-visible:outline-offset-2"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={close}
            aria-label="Tutup panel pesanan"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle text-text-secondary transition hover:border-status-danger hover:bg-status-danger/10 hover:text-status-danger focus-visible:outline-offset-2"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {checkout === 'done' ? (
        <div className="flex-1 overflow-y-auto px-5 py-6 text-center">
          <div
            aria-hidden="true"
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-status-ready/15 text-status-ready"
          >
            <Check className="h-7 w-7" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-lg font-semibold text-text-primary">
            Pesanan demo diterima
          </h3>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-text-secondary">
            Nomor pesanan{' '}
            <span className="font-num font-semibold text-text-primary">{result?.orderNumber}</span>.
            {' '}Pembayaran belum aktif — pesanan tidak dikirim ke dapur.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-5 w-full rounded-lg bg-accent-primary px-5 py-2.5 text-sm font-semibold text-text-on-accent transition hover:bg-accent-primary-hover focus-visible:outline-offset-2"
          >
            Pesan lagi
          </button>
          <button
            type="button"
            onClick={close}
            className="mt-2 w-full rounded-lg border border-border-subtle px-5 py-2.5 text-sm font-medium text-text-primary transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary focus-visible:outline-offset-2"
          >
            Tutup
          </button>
        </div>
      ) : paymentScreen ? (
        <div className="flex-1 overflow-y-auto px-5 py-5 text-center">
          {checkout === 'qr' && result?.qrContent ? (
            <>
              <div className="mx-auto inline-flex items-center gap-2 rounded-full bg-accent-tint px-3 py-1 text-[11px] font-bold text-accent-primary uppercase">
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                Scan QRIS untuk membayar
              </div>
              <div className="mx-auto mt-4 w-fit rounded-xl border border-border-subtle bg-white p-3 shadow-card">
                <QRCodeSVG value={result.qrContent} size={190} level="M" />
              </div>
              <p className="font-num mt-4 text-xl font-bold text-text-primary">
                {formatRupiah(result.total)}
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                Pesanan{' '}
                <span className="font-num font-semibold text-text-primary">
                  {result.orderNumber}
                </span>
                {' · '}total sudah termasuk pajak
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-text-secondary">
                Setelah pembayaran selesai, status akan diperbarui otomatis.
              </p>
              {lastCheckedAt ? (
                <p aria-live="polite" className="mt-2 text-[11px] font-medium text-accent-primary">
                  Status:{' '}
                  {orderStatus?.orderStatus === 'menunggu'
                    ? 'Menunggu pembayaran'
                    : orderStatus?.orderStatus ?? 'Memeriksa…'}
                  {' · '}dicek <span className="font-num">{lastCheckedAt}</span>
                </p>
              ) : null}
              <button
                type="button"
                disabled={checking}
                onClick={() => {
                  setChecking(true)
                  setStatusTick((tick) => tick + 1)
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-4 py-1.5 text-xs font-medium text-text-primary transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary disabled:opacity-40"
              >
                <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
                {checking ? 'Mengecek…' : 'Cek status'}
              </button>
            </>
          ) : checkout === 'paid' ? (
            <div className="text-left">
              <div className="text-center">
                <div
                  aria-hidden="true"
                  className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-status-ready/15 text-status-ready"
                >
                  <Check className="h-7 w-7" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-lg font-semibold text-text-primary">
                  Pembayaran diterima
                </h3>
              </div>

              <div
                aria-live="polite"
                className="mt-4 rounded-xl border border-accent-primary/20 bg-accent-tint px-3 py-2.5 text-center"
              >
                <p className="text-[11px] font-bold text-accent-primary">{progress.label}</p>
                <ol className="mt-2 grid grid-cols-4 gap-1">
                  {KITCHEN_STAGES.map((stage, index) => (
                    <li
                      key={stage}
                      className={`rounded-full px-1 py-1 text-[9px] font-bold uppercase ${
                        index === progress.step
                          ? 'bg-accent-primary text-text-on-accent'
                          : index < progress.step
                            ? 'bg-status-ready/15 text-status-ready-text'
                            : 'bg-bg-surface text-text-secondary'
                      }`}
                    >
                      {KITCHEN_STAGE_SHORT[index]}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="mt-3 rounded-xl border border-border-subtle bg-bg-secondary px-4 py-3">
                <div className="flex justify-between gap-3 text-[11px] text-text-secondary">
                  <span>No. pesanan</span>
                  <span className="font-num font-semibold text-text-primary">
                    {orderStatus?.orderNumber ?? result?.orderNumber}
                  </span>
                </div>
                <div className="mt-1 flex justify-between gap-3 text-[11px] text-text-secondary">
                  <span>Meja</span>
                  <span className="font-num font-semibold text-text-primary">{tableLabel}</span>
                </div>
                <div className="mt-1 flex justify-between gap-3 text-[11px] text-text-secondary">
                  <span>Pembayaran</span>
                  <span className="font-semibold text-status-ready-text">
                    Lunas · {paymentMethodLabel(orderStatus?.paymentMethod)}
                  </span>
                </div>

                <ul className="mt-3 space-y-2 border-t border-border-subtle pt-3">
                  {orderStatus?.items.map((item, index) => (
                    <li key={`${item.name}-${index}`} className="text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-text-primary">
                          <span className="font-num font-semibold">{item.quantity}×</span>{' '}
                          {item.name}
                          {item.variantName ? (
                            <span className="text-text-secondary"> ({item.variantName})</span>
                          ) : null}
                        </span>
                        <span className="font-num shrink-0 font-medium text-text-secondary">
                          {formatRupiah(item.price * item.quantity)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        {item.note ? (
                          <p className="text-[10px] text-text-secondary">Catatan: {item.note}</p>
                        ) : (
                          <span />
                        )}
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${KITCHEN_BADGE_CLASS[item.kitchenStatus]}`}
                        >
                          {KITCHEN_STATUS_LABELS[item.kitchenStatus]}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex items-baseline justify-between border-t border-border-subtle pt-3">
                  <span className="text-xs font-medium text-text-secondary">Total</span>
                  <span className="font-num text-lg font-bold text-accent-primary">
                    {formatRupiah(orderStatus?.total ?? result?.total ?? 0)}
                  </span>
                </div>
              </div>

              <p className="mt-3 text-center text-[11px] leading-relaxed text-text-secondary">
                Status dapur diperbarui otomatis dari DineFlow.
                {lastCheckedAt ? (
                  <>
                    {' '}Dicek <span className="font-num">{lastCheckedAt}</span>.
                  </>
                ) : null}
              </p>
            </div>
          ) : (
            <>
              <div
                aria-hidden="true"
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-status-danger/15 text-status-danger"
              >
                <X className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-lg font-semibold text-text-primary">
                {checkout === 'expired' ? 'Kode QRIS kedaluwarsa' : 'Pesanan dibatalkan'}
              </h3>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-text-secondary">
                {orderStatus?.voidReason
                  ? `Alasan: ${orderStatus.voidReason}. Silakan buat pesanan baru.`
                  : 'Silakan buat pesanan baru untuk mendapat kode QRIS terbaru.'}
              </p>
            </>
          )}
          <button
            type="button"
            onClick={checkout === 'paid' ? close : () => reset()}
            className="mt-5 w-full rounded-lg bg-accent-primary px-5 py-2.5 text-sm font-semibold text-text-on-accent transition hover:bg-accent-primary-hover focus-visible:outline-offset-2"
          >
            {checkout === 'paid' ? 'Tutup' : 'Pesan lagi'}
          </button>
        </div>
      ) : (
        <>
          <div className="border-b border-border-subtle bg-bg-surface px-3 py-3">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-secondary"
              />
              <label htmlFor="order-menu-search" className="sr-only">
                Cari menu berdasarkan nama, kode, deskripsi, atau varian
              </label>
              <input
                id="order-menu-search"
                ref={menuSearchRef}
                type="text"
                value={menuQuery}
                onChange={(event) => setMenuQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') clearMenuSearch()
                }}
                placeholder="Cari menu... mis. nasi goreng, #M03, besar"
                autoComplete="off"
                className="w-full rounded-xl border border-border-subtle bg-bg-surface py-2 pr-9 pl-9 text-xs text-text-primary shadow-card transition placeholder:text-text-secondary/60 hover:border-accent-primary/40 focus:border-accent-primary focus:outline-none"
              />
              {menuQuery ? (
                <button
                  type="button"
                  onClick={clearMenuSearch}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-text-secondary transition hover:bg-accent-tint hover:text-accent-primary focus-visible:outline-offset-2"
                >
                  <X aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
            {trimmedMenuQuery ? (
              <p aria-live="polite" className="mt-2 text-[10px] text-text-secondary">
                {filteredMenu.length} menu untuk “{trimmedMenuQuery}”
              </p>
            ) : null}
          </div>

          <div
            ref={listRef}
            className="flex-1 overflow-y-auto overscroll-contain bg-bg-secondary px-3 py-3"
          >
            {!tableReady ? (
              <p
                role="alert"
                className="mx-1 mb-3 rounded-lg border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-[11px] leading-snug text-status-danger"
              >
                Token QR meja tidak dikenal oleh DineFlow. Minta QR meja terbaru dari kasir.
              </p>
            ) : null}
            <ul className="space-y-2">
              {filteredMenu.map((item) => {
                const available = item.available
                const itemVariants = item.variants.filter((variant) => variant.available)
                const chosen = variantFor(item.id, menu)
                const price = unitPrice(item, chosen)
                const key = cartKey(item.id, chosen?.id ?? 0)
                const qty = cart[key] ?? 0

                return (
                  <li
                    key={item.id}
                    data-menu-item-id={item.id}
                    className={`rounded-xl border px-3 py-2.5 transition ${
                      highlightedItemId === item.id
                        ? 'border-accent-primary bg-accent-tint ring-2 ring-accent-primary/50'
                        : qty > 0
                          ? 'border-accent-primary/40 bg-accent-tint'
                          : 'border-border-subtle bg-bg-surface hover:border-accent-primary/30'
                    } ${!available ? 'opacity-55' : ''}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-text-primary">
                          {item.name}
                          {item.isSpicy ? (
                            <span className="ml-1.5 text-[10px] text-status-cooking-text" title="Pedas">
                              🌶
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-[11px] text-text-secondary">
                          <span className="font-num font-semibold text-text-primary">
                            {formatRupiah(price)}
                          </span>
                          {item.code ? (
                            <span className="font-num ml-2 text-text-secondary/75">{item.code}</span>
                          ) : null}
                          {!available ? (
                            <span className="ml-2 font-bold text-status-danger uppercase">Habis</span>
                          ) : null}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {qty > 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={() => removeItem(key)}
                              aria-label={`Kurangi ${item.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-bg-surface text-text-primary transition hover:border-accent-primary hover:text-accent-primary focus-visible:outline-offset-2"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span
                              aria-live="polite"
                              className="font-num w-5 text-center text-xs font-bold text-text-primary"
                            >
                              {qty}
                            </span>
                          </>
                        ) : null}
                        <button
                          type="button"
                          disabled={!available || (itemVariants.length > 0 && !chosen)}
                          onClick={() => addItem(key)}
                          aria-label={`Tambah ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-accent-primary/30 bg-accent-tint text-accent-primary transition hover:bg-accent-primary hover:text-text-on-accent focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-bg-secondary disabled:text-text-secondary/50"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {itemVariants.length > 1 && available ? (
                      <label className="mt-2 flex items-center gap-2 text-[10px] font-medium text-text-secondary">
                        <span>Varian</span>
                        <select
                          value={chosen?.id ?? ''}
                          onChange={(event) =>
                            setVariants((prev) => ({
                              ...prev,
                              [item.id]: Number(event.target.value),
                            }))
                          }
                          aria-label={`Pilih varian ${item.name}`}
                          className="flex-1 rounded-lg border border-border-subtle bg-bg-surface px-2 py-1 text-[11px] text-text-primary focus:border-accent-primary focus:outline-none"
                        >
                          {itemVariants.map((variant) => (
                            <option key={variant.id} value={variant.id}>
                              {variant.name} · {formatRupiah(variant.price)}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                  </li>
                )
              })}
            </ul>

            {filteredMenu.length === 0 ? (
              <div className="rounded-xl border border-border-subtle bg-bg-surface px-4 py-6 text-center shadow-card">
                <p className="text-[13px] font-semibold text-text-primary">
                  Tidak ada menu yang cocok
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-text-secondary">
                  Tidak ditemukan menu untuk “{trimmedMenuQuery}”.
                </p>
                <button
                  type="button"
                  onClick={clearMenuSearch}
                  className="mt-3 rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-text-on-accent transition hover:bg-accent-primary-hover focus-visible:outline-offset-2"
                >
                  Reset pencarian
                </button>
              </div>
            ) : null}

            <label className="mt-3 block px-0.5">
              <span className="text-[10px] font-bold tracking-[0.16em] text-text-secondary uppercase">
                Catatan (opsional)
              </span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={255}
                rows={2}
                placeholder="Contoh: tanpa gula, es sedikit"
                className="mt-1.5 w-full resize-none rounded-xl border border-border-subtle bg-bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-secondary/60 focus:border-accent-primary focus:outline-none"
              />
            </label>
          </div>

          <footer className="border-t border-border-subtle bg-bg-surface px-5 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs font-medium text-text-secondary">
                <span className="font-num font-semibold text-text-primary">{count}</span> porsi
              </span>
              <span className="font-num text-lg font-bold text-text-primary">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void beginCheckout()}
              disabled={count === 0 || checkout === 'processing' || !tableReady}
              className="mt-3 w-full rounded-lg bg-accent-primary px-5 py-2.5 text-sm font-semibold text-text-on-accent transition hover:bg-accent-primary-hover focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {checkout === 'processing' ? 'Memproses…' : 'Lanjut ke pembayaran'}
            </button>
            {checkout === 'error' ? (
              <p
                role="alert"
                className="mt-2 rounded-lg border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-center text-[10px] leading-snug text-status-danger"
              >
                {error}
              </p>
            ) : null}
            <p className="mt-2 text-center text-[10px] leading-snug text-text-secondary">
              {live
                ? 'QRIS diproses DineFlow · Xendit. Total akhir sudah termasuk pajak.'
                : 'Mode demo — pesanan tidak dikirim ke DineFlow.'}
            </p>
          </footer>
        </>
      )}
    </section>
  )
}
