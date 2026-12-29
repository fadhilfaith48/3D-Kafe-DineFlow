import { Check, Minus, Plus, QrCode, ReceiptText, RefreshCw, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { cartKey, defaultVariant, formatRupiah, unitPrice } from '../data/menu'
import { cartTotals } from '../lib/cart'
import {
  KITCHEN_STAGES,
  KITCHEN_STATUS_LABELS,
  createOrder,
  fetchOrderStatus,
  fetchPaymentStatus,
  isLiveCheckout,
  kitchenProgress,
  type OrderResult,
  type KitchenStatus,
  type OrderStatusResult,
} from '../lib/orderApi'

const KITCHEN_STAGE_SHORT = ['Diterima', 'Dimasak', 'Siap', 'Diantar']

const KITCHEN_BADGE_CLASS: Record<KitchenStatus, string> = {
  baru: 'bg-cream/8 text-cream/50',
  dimasak: 'bg-caramel-deep/25 text-caramel-deep',
  siap: 'bg-lamp/20 text-lamp',
  diantar: 'bg-lamp/30 text-lamp',
  selesai: 'bg-lamp/20 text-lamp',
}
import { useHeroStore } from '../store/useHeroStore'
import { useMenuStore } from '../store/useMenuStore'
import { useOrderStore } from '../store/useOrderStore'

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
  const heroMode = useHeroStore((state) => state.mode)
  const infoOpen = useHeroStore((state) => state.infoOpen)
  const menu = useMenuStore((state) => state.items)
  const [variants, setVariants] = useState<Record<number, number>>({})
  const [checkout, setCheckout] = useState<CheckoutState>('idle')
  const [result, setResult] = useState<OrderResult | null>(null)
  const [orderStatus, setOrderStatus] = useState<OrderStatusResult | null>(null)
  const [error, setError] = useState('')
  const [statusTick, setStatusTick] = useState(0)
  const [checking, setChecking] = useState(false)
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null)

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
  }, [checkout, result, hiddenByCamera, statusTick])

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

  const reset = () => {
    setCheckout('idle')
    setResult(null)
    setOrderStatus(null)
    setError('')
  }

  const close = () => {
    setMode('visitor')
    setCollapsed(false)
    reset()
  }

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="pointer-events-auto absolute bottom-20 left-4 z-40 flex items-center gap-2 rounded-full border border-lamp/50 bg-ink/85 px-4 py-2 text-xs font-semibold text-cream shadow-lg backdrop-blur-sm transition hover:border-lamp sm:bottom-24 sm:left-6"
      >
        <ReceiptText className="h-4 w-4" aria-hidden="true" />
        {tableLabel}
        {count > 0 ? (
          <span className="rounded-full bg-lamp px-2 py-0.5 text-[10px] font-bold text-ink">
            {count}
          </span>
        ) : null}
      </button>
    )
  }

  const paymentScreen = checkout === 'qr' || checkout === 'paid' || checkout === 'expired' || checkout === 'failed'
  const progress = kitchenProgress(orderStatus)

  return (
    <section
      aria-label={`Pesanan Meja ${tableNumber}`}
      className="pointer-events-auto absolute inset-x-3 bottom-3 z-40 flex max-h-[82svh] flex-col overflow-hidden rounded-2xl border border-cream/20 bg-[#14100c]/96 shadow-[0_24px_60px_rgba(0,0,0,0.6)] backdrop-blur-md sm:inset-x-auto sm:right-5 sm:bottom-5 sm:max-h-[84svh] sm:w-[24rem] lg:right-8"
    >
      <header className="flex items-start justify-between gap-3 border-b border-cream/12 px-5 py-4">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.22em] text-lamp uppercase">
            Pesanan mandiri
          </p>
          <h2 className="mt-1 flex items-center gap-2 font-display text-xl font-semibold text-cream">
            <ReceiptText className="h-5 w-5 text-lamp" aria-hidden="true" />
            {tableLabel}
          </h2>
          <p className="mt-1 text-[11px] text-cream/55">
            {live ? 'Terhubung ke DineFlow · bayar dengan QRIS' : 'Meja dari tautan QR · mode demo'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Kecilkan panel pesanan"
            className="inline-flex items-center justify-center rounded-full border border-cream/20 px-2.5 py-1 text-[11px] text-cream/75 transition hover:border-cream/50 hover:text-cream focus-visible:outline-offset-2"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={close}
            aria-label="Tutup panel pesanan"
            className="inline-flex items-center justify-center rounded-full border border-cream/20 px-2.5 py-1 text-[11px] text-cream/75 transition hover:border-cream/50 hover:text-cream focus-visible:outline-offset-2"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {checkout === 'done' ? (
        <div className="flex-1 overflow-y-auto px-5 py-6 text-center">
          <div
            aria-hidden="true"
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-lamp/50 bg-lamp/15 text-2xl"
          >
            <Check className="h-7 w-7 text-lamp" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-lg font-semibold text-cream">
            Pesanan demo diterima
          </h3>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-cream/70">
            Nomor pesanan <span className="font-semibold text-cream">{result?.orderNumber}</span>.
            {' '}Pembayaran belum aktif — pesanan tidak dikirim ke dapur.
          </p>
          <button type="button" onClick={reset} className="mt-5 w-full rounded-full bg-caramel-deep px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-caramel-deeper focus-visible:outline-offset-2">
            Pesan lagi
          </button>
          <button type="button" onClick={close} className="mt-2 w-full rounded-full border border-cream/25 px-5 py-2.5 text-sm font-medium text-cream/85 transition hover:border-cream/55 hover:text-cream focus-visible:outline-offset-2">
            Tutup
          </button>
        </div>
      ) : paymentScreen ? (
        <div className="flex-1 overflow-y-auto px-5 py-5 text-center">
          {checkout === 'qr' && result?.qrContent ? (
            <>
              <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-lamp/40 bg-lamp/10 px-3 py-1 text-[11px] font-semibold text-lamp">
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                Scan QRIS untuk membayar
              </div>
              <div className="mx-auto mt-4 w-fit rounded-2xl bg-white p-3 shadow-lg">
                <QRCodeSVG value={result.qrContent} size={190} level="M" />
              </div>
              <p className="mt-4 font-display text-lg font-semibold text-cream">
                {formatRupiah(result.total)}
              </p>
              <p className="mt-1 text-xs text-cream/60">
                Pesanan <span className="font-semibold text-cream/85">{result.orderNumber}</span>
                {' · '}total sudah termasuk pajak
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-cream/50">
                Setelah pembayaran selesai, status akan diperbarui otomatis.
              </p>
              {lastCheckedAt ? (
                <p aria-live="polite" className="mt-2 text-[11px] text-lamp/90">
                  Status: {orderStatus?.orderStatus === 'menunggu' ? 'Menunggu pembayaran' : orderStatus?.orderStatus ?? 'Memeriksa…'}
                  {' · '}dicek {lastCheckedAt}
                </p>
              ) : null}
              <button
                type="button"
                disabled={checking}
                onClick={() => {
                  setChecking(true)
                  setStatusTick((tick) => tick + 1)
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-cream/25 px-4 py-1.5 text-xs text-cream/80 transition hover:border-lamp hover:text-lamp disabled:opacity-60"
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
                  className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-lamp/50 bg-lamp/15 text-2xl"
                >
                  <Check className="h-7 w-7 text-lamp" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-lg font-semibold text-cream">
                  Pembayaran diterima
                </h3>
              </div>

              <div aria-live="polite" className="mt-4 rounded-xl border border-lamp/30 bg-lamp/10 px-3 py-2.5 text-center">
                <p className="text-[11px] font-semibold text-lamp">{progress.label}</p>
                <ol className="mt-2 grid grid-cols-4 gap-1">
                  {KITCHEN_STAGES.map((stage, index) => (
                    <li
                      key={stage}
                      className={`rounded-full px-1 py-1 text-[9px] font-medium ${
                        index === progress.step
                          ? 'bg-lamp text-ink'
                          : index < progress.step
                            ? 'bg-lamp/25 text-lamp'
                            : 'bg-cream/8 text-cream/40'
                      }`}
                    >
                      {KITCHEN_STAGE_SHORT[index]}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="mt-3 rounded-xl border border-cream/12 bg-ink/55 px-4 py-3">
                <div className="flex justify-between gap-3 text-[11px] text-cream/55">
                  <span>No. pesanan</span>
                  <span className="font-semibold text-cream">
                    {orderStatus?.orderNumber ?? result?.orderNumber}
                  </span>
                </div>
                <div className="mt-1 flex justify-between gap-3 text-[11px] text-cream/55">
                  <span>Meja</span>
                  <span className="font-semibold text-cream">{tableLabel}</span>
                </div>
                <div className="mt-1 flex justify-between gap-3 text-[11px] text-cream/55">
                  <span>Pembayaran</span>
                  <span className="font-semibold text-lamp">
                    Lunas · {paymentMethodLabel(orderStatus?.paymentMethod)}
                  </span>
                </div>

                <ul className="mt-3 space-y-2 border-t border-cream/12 pt-3">
                  {orderStatus?.items.map((item, index) => (
                    <li key={`${item.name}-${index}`} className="text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-cream/85">
                          {item.quantity}× {item.name}
                          {item.variantName ? (
                            <span className="text-cream/50"> ({item.variantName})</span>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-cream/70">
                          {formatRupiah(item.price * item.quantity)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        {item.note ? (
                          <p className="text-[10px] text-cream/45">Catatan: {item.note}</p>
                        ) : (
                          <span />
                        )}
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-medium ${KITCHEN_BADGE_CLASS[item.kitchenStatus]}`}
                        >
                          {KITCHEN_STATUS_LABELS[item.kitchenStatus]}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex items-baseline justify-between border-t border-cream/12 pt-3">
                  <span className="text-xs text-cream/60">Total</span>
                  <span className="font-display text-lg font-semibold text-lamp">
                    {formatRupiah(orderStatus?.total ?? result?.total ?? 0)}
                  </span>
                </div>
              </div>

              <p className="mt-3 text-center text-[11px] leading-relaxed text-cream/55">
                Status dapur diperbarui otomatis dari DineFlow.
                {lastCheckedAt ? ` Dicek ${lastCheckedAt}.` : ''}
              </p>
            </div>
          ) : (
            <>
              <div
                aria-hidden="true"
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-red-400/40 bg-red-500/10 text-2xl"
              >
                <X className="h-7 w-7 text-red-300" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-lg font-semibold text-cream">
                {checkout === 'expired' ? 'Kode QRIS kedaluwarsa' : 'Pesanan dibatalkan'}
              </h3>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-cream/70">
                {orderStatus?.voidReason
                  ? `Alasan: ${orderStatus.voidReason}. Silakan buat pesanan baru.`
                  : 'Silakan buat pesanan baru untuk mendapat kode QRIS terbaru.'}
              </p>
            </>
          )}
          <button
            type="button"
            onClick={checkout === 'paid' ? close : reset}
            className="mt-5 w-full rounded-full bg-caramel-deep px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-caramel-deeper focus-visible:outline-offset-2"
          >
            {checkout === 'paid' ? 'Tutup' : 'Pesan lagi'}
          </button>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3">
            {!tableReady ? (
              <p
                role="alert"
                className="mx-2.5 mb-3 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] leading-snug text-red-200"
              >
                Token QR meja tidak dikenal oleh DineFlow. Minta QR meja terbaru dari kasir.
              </p>
            ) : null}
            <ul className="space-y-1.5">
              {menu.map((item) => {
                const available = item.available
                const itemVariants = item.variants.filter((variant) => variant.available)
                const chosen = variantFor(item.id, menu)
                const price = unitPrice(item, chosen)
                const key = cartKey(item.id, chosen?.id ?? 0)
                const qty = cart[key] ?? 0

                return (
                  <li
                    key={item.id}
                    className={`rounded-xl px-2.5 py-2.5 transition ${
                      qty > 0 ? 'bg-lamp/10' : 'hover:bg-white/5'
                    } ${!available ? 'opacity-55' : ''}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-cream">
                          {item.name}
                          {item.isSpicy ? (
                            <span className="ml-1.5 text-[10px] text-caramel-deep" title="Pedas">
                              🌶
                            </span>
                          ) : null}
                        </p>
                        <p className="text-[11px] text-cream/55">
                          {formatRupiah(price)}
                          {item.code ? <span className="ml-2 text-cream/35">{item.code}</span> : null}
                          {!available ? <span className="ml-2 text-red-300">Habis</span> : null}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {qty > 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={() => removeItem(key)}
                              aria-label={`Kurangi ${item.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-cream/25 text-sm text-cream transition hover:border-lamp hover:text-lamp focus-visible:outline-offset-2"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span
                              aria-live="polite"
                              className="w-5 text-center text-xs font-semibold text-cream"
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
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-lamp/50 bg-lamp/10 text-sm text-lamp transition hover:bg-lamp/20 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:border-cream/15 disabled:bg-transparent disabled:text-cream/30"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {itemVariants.length > 1 && available ? (
                      <label className="mt-2 flex items-center gap-2 px-0.5 text-[10px] text-cream/50">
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
                          className="flex-1 rounded-lg border border-cream/15 bg-ink/70 px-2 py-1 text-[11px] text-cream focus:border-lamp/60 focus:outline-none"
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

            <label className="mt-3 block px-2.5">
              <span className="text-[10px] font-semibold tracking-[0.18em] text-cream/50 uppercase">
                Catatan (opsional)
              </span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={255}
                rows={2}
                placeholder="Contoh: tanpa gula, es sedikit"
                className="mt-1.5 w-full resize-none rounded-xl border border-cream/15 bg-ink/60 px-3 py-2 text-xs text-cream placeholder:text-cream/35 focus:border-lamp/60 focus:outline-none"
              />
            </label>
          </div>

          <footer className="border-t border-cream/12 px-5 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs text-cream/60">{count} porsi</span>
              <span className="font-display text-lg font-semibold text-cream">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void beginCheckout()}
              disabled={count === 0 || checkout === 'processing' || !tableReady}
              className="mt-3 w-full rounded-full bg-caramel-deep px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-caramel-deeper focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:bg-cream/15 disabled:text-cream/40"
            >
              {checkout === 'processing' ? 'Memproses…' : 'Lanjut ke pembayaran'}
            </button>
            {checkout === 'error' ? (
              <p
                role="alert"
                className="mt-2 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-center text-[10px] leading-snug text-red-200"
              >
                {error}
              </p>
            ) : null}
            <p className="mt-2 text-center text-[10px] leading-snug text-cream/45">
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
