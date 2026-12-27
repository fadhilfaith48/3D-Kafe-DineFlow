import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { chromium } from 'playwright'

/**
 * Tangkap adegan 3D (tanpa teks overlay) menjadi `public/fallback-hero.webp`
 * untuk pengunjung tanpa WebGL / yang mematikan 3D.
 *
 * Menjalankan `vite preview` dari `dist/` — jalankan `npm run build` dulu
 * (skrip ini melakukannya otomatis bila `dist/index.html` belum ada).
 */

const PORT = 4175
const URL = `http://localhost:${PORT}/`
const OUT = path.resolve('public/fallback-hero.webp')
const TARGET_BYTES = 150 * 1024
const VIEWPORT = { width: 1600, height: 1000 }

const exists = async (file) =>
  fs
    .access(file)
    .then(() => true)
    .catch(() => false)

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', shell: process.platform === 'win32' })
    child.on('error', reject)
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} keluar dengan kode ${code}`)),
    )
  })
}

async function waitForServer(timeoutMs = 30_000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(URL)
      if (response.ok) return
    } catch {
      // server belum siap
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Preview tidak merespons di ${URL}`)
}

if (!(await exists('dist/index.html'))) {
  console.log('dist/index.html belum ada — menjalankan build…')
  await run('npm', ['run', 'build'])
}

const viteBin = path.resolve('node_modules/vite/bin/vite.js')
const server = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
})

let browser
try {
  await waitForServer()
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 })
  page.on('pageerror', (error) => console.warn('pageerror:', error.message))

  await page.goto(URL, { waitUntil: 'load' })
  const canvas = page.locator('canvas')
  await canvas.waitFor({ state: 'visible', timeout: 30_000 })

  // Tunggu intro (INTRO.duration = 5 dtk) selesai dan lampu menyala penuh.
  await page.waitForTimeout(7_500)

  // Sembunyikan seluruh UI HTML (teks hero, tombol, panel) agar gambar
  // cadangan hanya berisi adegan — teks asli dirender ulang di atasnya.
  await page.addStyleTag({
    content: '#hero .sticky > *:not([role="img"]) { visibility: hidden !important; }',
  })
  await page.waitForTimeout(300)

  const png = await canvas.screenshot({ type: 'png' })
  await browser.close()
  browser = undefined

  let chosen = null
  let lastSize = 0
  for (const quality of [80, 72, 64, 56, 48]) {
    const webp = await sharp(png)
      .resize({ width: VIEWPORT.width, withoutEnlargement: true })
      .webp({ quality, effort: 6 })
      .toBuffer()
    lastSize = webp.length
    if (webp.length <= TARGET_BYTES) {
      await fs.writeFile(OUT, webp)
      chosen = quality
      break
    }
  }

  if (chosen === null) {
    // Bahkan kualitas terendah masih di atas target: tetap simpan agar ada fallback.
    console.warn(`Perhatian: ${(lastSize / 1024).toFixed(1)} KB masih di atas target 150 KB.`)
    const webp = await sharp(png)
      .resize({ width: VIEWPORT.width })
      .webp({ quality: 48, effort: 6 })
      .toBuffer()
    await fs.writeFile(OUT, webp)
  }

  const { size } = await fs.stat(OUT)
  console.log(`Fallback ditulis: ${path.relative(process.cwd(), OUT)} (${(size / 1024).toFixed(1)} KB)`)
} finally {
  if (browser) await browser.close()
  server.kill()
}
