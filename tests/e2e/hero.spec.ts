import { expect, test } from '@playwright/test'

test('hero tampil dan CTA menuju menu', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('#menu')).toBeAttached()

  await page.getByRole('link', { name: /lihat menu/i }).first().click()
  await expect(page.locator('#menu')).toBeInViewport()
})

test('pencarian menu menyaring berdasarkan nama dan deskripsi', async ({ page }) => {
  await page.goto('/')
  await page.locator('#menu-search').scrollIntoViewIfNeeded()

  const search = page.getByLabel(
    /cari menu berdasarkan nama, kode, deskripsi, atau varian/i,
  )
  await expect(search).toBeVisible()
  await expect(page.locator('#menu li[data-card]')).toHaveCount(20)

  // "bumbu kacang" hanya ada di deskripsi Sate Ayam dan Gado-Gado.
  await search.fill('bumbu kacang')
  await expect(page.locator('#menu li[data-card]')).toHaveCount(2)
  await expect(page.locator('#menu')).toContainText('Sate Ayam')
  await expect(page.locator('#menu')).toContainText('Gado-Gado')
  await expect(page.locator('#menu')).not.toContainText('Kopi Hitam')
  await expect(page.getByText(/2 menu untuk “bumbu kacang”/i)).toBeVisible()

  // Kode menu dan nama varian ikut bisa dicari.
  await search.fill('#M03')
  await expect(page.locator('#menu li[data-card]')).toHaveCount(1)
  await expect(page.locator('#menu')).toContainText('Mie Ayam')

  await search.fill('besar')
  await expect(page.locator('#menu li[data-card]')).toHaveCount(2)
  await expect(page.locator('#menu')).toContainText('Es Jeruk')

  // Kata yang tidak cocok menampilkan keadaan kosong dan tombol reset.
  await search.fill('rendang')
  await expect(page.locator('#menu li[data-card]')).toHaveCount(0)
  await expect(page.getByText(/tidak ada menu yang cocok/i)).toBeVisible()

  await page.getByRole('button', { name: /reset pencarian/i }).click()
  await expect(search).toHaveValue('')
  await expect(page.locator('#menu li[data-card]')).toHaveCount(20)
})

test('panel pesanan mencari menu dan kartu menu menghubungkan ke panel', async ({
  page,
}) => {
  await page.goto('/?table=03&token=demo')

  const panel = page.getByRole('region', { name: /pesanan meja 03/i })
  await expect(panel).toBeVisible()

  // Panel QR memakai pencarian yang sama: "besar" adalah nama varian.
  const panelSearch = panel.getByLabel(
    /cari menu berdasarkan nama, kode, deskripsi, atau varian/i,
  )
  await expect(panelSearch).toBeVisible()
  await panelSearch.fill('besar')
  await expect(panel.locator('[data-menu-item-id]')).toHaveCount(2)

  await panelSearch.fill('tidakada123')
  await expect(panel.getByText(/tidak ada menu yang cocok/i)).toBeVisible()
  await panel.getByRole('button', { name: /reset pencarian/i }).click()
  await expect(panelSearch).toHaveValue('')
  await expect(panel.locator('[data-menu-item-id]')).toHaveCount(20)

  // Kartu di #menu: tombol Pesan membuka panel dan menyorot item yang sama.
  await page.locator('#menu-search').scrollIntoViewIfNeeded()
  const menuSearch = page.locator('#menu-search')
  await menuSearch.fill('kopi')
  await expect(page.locator('#menu li[data-card]')).toHaveCount(1)

  await page
    .getByRole('button', { name: /pesan kopi hitam lewat panel pesanan/i })
    .click()

  await expect(panel).toBeVisible({ timeout: 15_000 })
  const highlighted = panel.locator('[data-menu-item-id="12"]')
  await expect(highlighted).toBeVisible()
  await expect(highlighted).toHaveClass(/ring-2/)
})

test('fallback tampil saat 3D dimatikan', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'kopi-senja:hero',
      JSON.stringify({ state: { disable3D: true }, version: 0 }),
    )
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /lihat menu/i }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /nyalakan 3d/i })).toBeVisible()
  await page.getByRole('button', { name: /nyalakan 3d/i }).click()
  await expect(page.getByRole('button', { name: /nyalakan 3d/i })).toBeHidden()
})

test('QR meja membuka panel pesanan dan keranjang demo', async ({ page }) => {
  await page.goto('/?table=03&token=demo')

  const panel = page.getByRole('region', { name: /pesanan meja 03/i })
  await expect(panel).toBeVisible()
  await expect(panel.getByText(/meja dari tautan qr/i)).toBeVisible()

  await panel.getByRole('button', { name: /tambah es teh manis/i }).click()
  await expect(panel.getByRole('button', { name: /kurangi es teh manis/i })).toBeVisible()
  await expect(panel.getByText(/5\.000/).first()).toBeVisible()

  await panel.getByRole('button', { name: /lanjut ke pembayaran/i }).click()
  await expect(
    panel.getByRole('heading', { name: /pesanan demo diterima/i }),
  ).toBeVisible({ timeout: 5_000 })
})

test('QR dengan token saja membuka meja 3D secara otomatis', async ({ page }) => {
  await page.goto('/?token=demo')

  const panel = page.getByRole('region', { name: /pesanan meja 01/i })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('T1', { exact: true })).toBeVisible()
  await panel.getByRole('button', { name: /tambah es teh manis/i }).click()
  await expect(panel.getByRole('button', { name: /kurangi es teh manis/i })).toBeVisible()
})

test('semua meja 3D punya label pesan yang bisa diklik', async ({ page }) => {
  await page.goto('/?token=demo')
  const panel = page.getByRole('region', { name: /pesanan meja 01/i })
  await expect(panel).toBeVisible()

  // Sepuluh label meja tampil sekaligus; T1 aktif, sisanya penanda meja lain.
  // Adegan 3D dipasang setelah idle + memuat GLB, jadi tunggu sampai label muncul.
  await expect(page.getByRole('button', { name: /Pesan di T/ })).toHaveCount(10, {
    timeout: 30_000,
  })
  await expect(page.getByText('T1 · Pesan di sini')).toBeVisible()

  // Klik label T10 → panel pesanan pindah ke meja 10.
  const t10 = page.getByRole('button', { name: 'Pesan di T10' })
  await t10.scrollIntoViewIfNeeded()
  await t10.click()
  await expect(page.getByRole('region', { name: /pesanan meja 10/i })).toBeVisible()
  await expect(page.getByText('T10 · Pesan di sini')).toBeVisible()
})

test('panel pesanan menyingkir saat walk atau kartu info terbuka', async ({ page }) => {
  await page.goto('/?table=03&token=demo')
  const panel = page.getByRole('region', { name: /pesanan meja 03/i })
  await expect(panel).toBeVisible()

  await page.getByRole('button', { name: /jelajah kaki/i }).click()
  await expect(panel).toHaveCount(0)

  // Pointer lock aktif saat walk: Escape adalah jalan keluar yang terdokumentasi.
  await page.keyboard.press('Escape')
  await expect(panel).toBeVisible()

  await page.keyboard.press('2')
  await expect(panel).toHaveCount(0)

  await page.keyboard.press('0')
  await expect(panel).toBeVisible()
})

test('sesi QR kedaluwarsa tidak membuka panel pesanan', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'kopi-senja:order',
      JSON.stringify({
        state: {
          mode: 'selfOrder',
          tableId: 'table_03',
          tableToken: 'demo',
          sessionAt: 1,
          cart: { '8': 1 },
          note: '',
        },
        version: 0,
      }),
    )
  })

  await page.goto('/')
  await expect(page.getByRole('region', { name: /pesanan meja 03/i })).toHaveCount(0)
})

test('tombol kontrol 3D bisa diakses keyboard', async ({ page }) => {
  await page.goto('/')
  const pause = page.getByRole('button', { name: /jeda animasi/i })
  await expect(pause).toBeVisible()
  await pause.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /lanjutkan animasi/i })).toBeVisible()
})

test('tombol area membuka kartu info lalu kembali ke tampak penuh', async ({ page }) => {
  await page.goto('/')

  const areaNav = page.getByRole('navigation', { name: /jelajahi area/i })
  await expect(areaNav).toBeVisible()
  await expect(areaNav.getByRole('button', { name: /bar minuman/i })).toBeVisible()

  await areaNav.getByRole('button', { name: /bar minuman/i }).click()

  const card = page.getByRole('dialog', { name: /bar minuman/i })
  await expect(card).toBeVisible()
  await expect(card.getByText('Rani', { exact: true })).toBeVisible()

  await card.getByRole('button', { name: /kembali ke tampak penuh/i }).last().click()
  await expect(card).toBeHidden()
})

test('fokus kartu info terperangkap lalu kembali ke pemicu', async ({ page }) => {
  await page.goto('/')

  const trigger = page
    .getByRole('navigation', { name: /jelajahi area/i })
    .getByRole('button', { name: /bar minuman/i })
  await trigger.click()

  const card = page.getByRole('dialog', { name: /bar minuman/i })
  await expect(card.getByRole('button', { name: /tutup kartu info/i })).toBeFocused()

  for (let step = 0; step < 5; step += 1) {
    await page.keyboard.press('Tab')
    const inside = await page.evaluate(
      () => document.activeElement?.closest('[role="dialog"]') !== null,
    )
    expect(inside).toBe(true)
  }

  await page.keyboard.press('Escape')
  await expect(card).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('pin label zona muncul saat tur dimulai dan bisa diklik', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: /jelajahi dapur/i })).toHaveCount(0)

  await page.evaluate(() => {
    const hero = document.getElementById('hero')
    if (!hero) return
    const range = hero.offsetHeight - window.innerHeight
    window.scrollTo({ top: range * 0.32, behavior: 'instant' })
  })

  const pin = page.getByRole('button', { name: /jelajahi dapur/i })
  await expect(pin).toBeVisible({ timeout: 20_000 })

  await pin.click()
  await expect(page.getByRole('dialog', { name: /dapur/i })).toBeVisible()
})

test('keyboard 1–4 memilih area', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await page.keyboard.press('2')
  await expect(page.getByRole('dialog', { name: /bar minuman/i })).toBeVisible()

  await page.keyboard.press('0')
  await expect(page.getByRole('dialog')).toBeHidden()
})
