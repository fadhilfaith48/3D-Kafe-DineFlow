import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createOrder,
  dineflowApiUrl,
  deviceId,
  fetchMenuItems,
  fetchOrderStatus,
  fetchPaymentStatus,
  idempotencyKey,
  isLiveCheckout,
  kitchenProgress,
  normalizeKitchenStatus,
  resolveTableByToken,
} from '../../src/lib/orderApi'
import { FALLBACK_MENU_ITEMS } from '../../src/data/menu'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('checkout DineFlow', () => {
  it('memakai mode demo saat API dinonaktifkan eksplisit', async () => {
    vi.stubEnv('VITE_DINEFLOW_API_URL', '')
    expect(isLiveCheckout()).toBe(false)
    expect(dineflowApiUrl()).toBe('')

    const order = await createOrder({
      tableId: 1,
      tableToken: 'demo',
      cart: { '8': 2, '14': 1 },
      items: FALLBACK_MENU_ITEMS,
      note: 'tanpa gula',
    })

    expect(order.mode).toBe('demo')
    expect(order.status).toBe('demo')
    expect(order.total).toBe(5000 * 2 + 12000)
    expect(order.orderId).toMatch(/^DEMO-/)
    expect(order.qrContent).toBeUndefined()
  })

  it('memakai base URL DineFlow produksi secara default', () => {
    vi.stubEnv('VITE_DINEFLOW_API_URL', undefined)
    expect(dineflowApiUrl()).toBe('https://dineflow.duckdns.org/api')
  })

  it('mengirim POST /orders lalu /checkout dan mengembalikan QRIS', async () => {
    vi.stubEnv('VITE_DINEFLOW_API_URL', 'https://dineflow.duckdns.org/api/')
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push({ url, init })
      if (url.endsWith('/orders')) {
        return new Response(
          JSON.stringify({
            data: {
              id: 126,
              orderNumber: 'ORD-0126',
              status: 'menunggu',
              total: 5500,
            },
          }),
          { status: 201 },
        )
      }
      if (url.endsWith('/orders/126/checkout')) {
        return new Response(
          JSON.stringify({
            reference: 'qr_123',
            qrContent: '000201010212...',
            gateway: 'xendit',
            status: 'pending',
          }),
          { status: 200 },
        )
      }
      throw new Error(`URL tak terduga: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await createOrder({
      tableId: 1,
      tableToken: 'g8cw3zrt',
      cart: { '8': 1 },
      items: FALLBACK_MENU_ITEMS,
      note: 'tes koneksi',
    })

    expect(result).toMatchObject({
      orderId: '126',
      orderNumber: 'ORD-0126',
      status: 'menunggu',
      total: 5500,
      qrContent: '000201010212...',
      reference: 'qr_123',
      mode: 'live',
    })
    expect(calls.map((call) => call.url)).toEqual([
      'https://dineflow.duckdns.org/api/orders',
      'https://dineflow.duckdns.org/api/orders/126/checkout',
    ])
    const headers = new Headers(calls[0].init?.headers)
    expect(headers.get('X-Device-Id')).toMatch(/^web-/)
    expect(headers.get('X-Idempotency-Key')).toMatch(/^idem-/)
    const body = JSON.parse(String(calls[0].init?.body))
    expect(body).toEqual({
      tableId: 1,
      items: [{ menuItemId: 8, quantity: 1, note: 'tes koneksi' }],
    })
  })

  it('membaca menu, meja, dan status pembayaran dari DineFlow', async () => {
    vi.stubEnv('VITE_DINEFLOW_API_URL', 'https://dineflow.duckdns.org/api')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/menu-items')) {
          return new Response(JSON.stringify({ data: FALLBACK_MENU_ITEMS }), { status: 200 })
        }
        if (url.endsWith('/tables/g8cw3zrt')) {
          return new Response(
            JSON.stringify({ data: { id: 1, number: 'T1', status: 'kosong', seats: 2 } }),
            { status: 200 },
          )
        }
        if (url.endsWith('/payments/qr_1/status')) {
          return new Response(JSON.stringify({ status: 'PAID', orderNumber: 'ORD-0126' }), {
            status: 200,
          })
        }
        throw new Error(`URL tak terduga: ${url}`)
      }),
    )

    expect(await fetchMenuItems()).toHaveLength(FALLBACK_MENU_ITEMS.length)
    expect(await resolveTableByToken('g8cw3zrt')).toMatchObject({ id: 1, number: 'T1' })
    expect(await fetchPaymentStatus('qr_1')).toBe('paid')
  })

  it('menganggap status dibayar/lunas walau dibayar manual di DineFlow', async () => {
    vi.stubEnv('VITE_DINEFLOW_API_URL', 'https://dineflow.duckdns.org/api')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ status: 'pending', orderStatus: 'dibayar' }), {
          status: 200,
        }),
      ),
    )

    expect(await fetchPaymentStatus('qr_manual')).toBe('paid')
  })

  it('mendeteksi lunas tunai/bayar muka dari status pesanan DineFlow', async () => {
    vi.stubEnv('VITE_DINEFLOW_API_URL', 'https://dineflow.duckdns.org/api')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        expect(String(input)).toBe('https://dineflow.duckdns.org/api/order-status/ORD-0200')
        return new Response(
          JSON.stringify({
            data: {
              id: 200,
              orderNumber: 'ORD-0200',
              status: 'dibayar',
              total: 12000,
              items: [{ name: 'Mie Ayam', quantity: 2, price: 16000, variantName: 'Original' }],
              payment: { method: 'tunai', status: 'paid', paidVia: 'tunai' },
            },
          }),
          { status: 200 },
        )
      }),
    )

    const status = await fetchOrderStatus('ORD-0200')
    expect(status).toMatchObject({
      status: 'paid',
      orderNumber: 'ORD-0200',
      orderStatus: 'dibayar',
      paymentMethod: 'tunai',
      total: 12000,
      items: [{ name: 'Mie Ayam', quantity: 2, price: 16000, variantName: 'Original' }],
    })
  })

  it('mendeteksi pesanan dibatalkan dari kasir', async () => {
    vi.stubEnv('VITE_DINEFLOW_API_URL', 'https://dineflow.duckdns.org/api')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: {
              orderNumber: 'ORD-0126',
              status: 'dibatalkan',
              voidReason: 'Salah input pesanan',
              items: [],
              payment: { method: 'qris', status: 'cancelled' },
            },
          }),
          { status: 200 },
        ),
      ),
    )

    expect(await fetchOrderStatus('ORD-0126')).toMatchObject({
      status: 'failed',
      voidReason: 'Salah input pesanan',
    })
  })

  it('membaca status dapur per item dan merangkum progres paling lambat', async () => {
    expect(normalizeKitchenStatus('baru')).toBe('baru')
    expect(normalizeKitchenStatus('dimasak')).toBe('dimasak')
    expect(normalizeKitchenStatus('siap')).toBe('siap')
    expect(normalizeKitchenStatus('diantar')).toBe('diantar')

    vi.stubEnv('VITE_DINEFLOW_API_URL', 'https://dineflow.duckdns.org/api')
    const payload = (statuses: string[]) =>
      new Response(
        JSON.stringify({
          data: {
            orderNumber: 'ORD-0201',
            status: 'diproses',
            total: 27500,
            items: statuses.map((status, index) => ({
              name: `Menu ${index + 1}`,
              quantity: 1,
              price: 25000,
              status,
            })),
            payment: { method: 'tunai', status: 'paid' },
          },
        }),
        { status: 200 },
      )

    const fetchMock = vi.fn(async () => payload(['dimasak', 'siap']))
    vi.stubGlobal('fetch', fetchMock)

    const first = await fetchOrderStatus('ORD-0201')
    expect(first.status).toBe('paid')
    expect(first.items.map((item) => item.kitchenStatus)).toEqual(['dimasak', 'siap'])
    expect(kitchenProgress(first)).toMatchObject({ step: 1, label: 'Sedang dimasak' })

    fetchMock.mockImplementation(async () => payload(['diantar', 'diantar']))
    const second = await fetchOrderStatus('ORD-0201')
    expect(kitchenProgress(second)).toMatchObject({ step: 3, label: 'Pesanan selesai · Selamat menikmati!' })
  })

  it('membuat ID perangkat & idempotensi yang valid untuk throttle DineFlow', () => {
    expect(deviceId().length).toBeGreaterThanOrEqual(8)
    expect(deviceId().length).toBeLessThanOrEqual(64)
    expect(idempotencyKey().length).toBeGreaterThanOrEqual(8)
    expect(idempotencyKey().length).toBeLessThanOrEqual(64)
  })
})
