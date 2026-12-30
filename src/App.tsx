import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { AmbienceAudio } from './components/AmbienceAudio'
import { DebugPanel } from './components/DebugPanel'
import { Fallback } from './components/Fallback'
import { HeroControls } from './components/HeroControls'
import { HeroOverlay } from './components/HeroOverlay'
import { InfoCard } from './components/InfoCard'
import { Loader } from './components/Loader'
import { MenuSection } from './components/MenuSection'
import { OrderPanel } from './components/OrderPanel'
import { SceneBoundary } from './components/SceneBoundary'
import { WalkTouchControls } from './components/WalkTouchControls'
import { SCROLL } from './config/scene'
import { tableFromQuery, tableIdFromDineflowNumber } from './data/sceneLayout'
import { fetchMenuItems, isLiveCheckout, resolveTableByToken } from './lib/orderApi'
import { useHeroVisibility } from './hooks/useHeroVisibility'
import { usePerformanceTier } from './hooks/usePerformanceTier'
import { useReducedMotion } from './hooks/usePrefersReducedMotion'
import { useWebGLSupport } from './hooks/useWebGLSupport'
import { useHeroStore } from './store/useHeroStore'
import { useMenuStore } from './store/useMenuStore'
import { useOrderStore } from './store/useOrderStore'

// three.js dimuat secara lazy agar bundle awal tetap ringan.
const HeroScene3D = lazy(() => import('./three/hero/HeroScene3D'))

export default function App() {
  // QR meja: ?table=03&token=<qr_code> atau cukup ?token=<qr_code>
  // Tanpa `table`, nomor meja 3D diambil dari data DineFlow (mis. T1 -> table_01).
  const setMode = useOrderStore((s) => s.setMode)
  const setTableInfo = useOrderStore((s) => s.setTableInfo)
  const setDineflowTable = useOrderStore((s) => s.setDineflowTable)
  const expireSession = useOrderStore((s) => s.expireSession)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const table = tableFromQuery(params.get('table'))
    const token = params.get('token')
    if (!table && !token) return

    if (table) {
      setTableInfo(table, token)
      if (!token) return
      setMode('selfOrder')
    } else if (token) {
      // Mode demo: tidak ada API untuk resolusi, pakai meja 3D pertama.
      if (!isLiveCheckout()) {
        setTableInfo('table_01', token)
        setDineflowTable(1, 'T1')
        setMode('selfOrder')
        return
      }
      setTableInfo(null, token)
      let active = true
      void resolveTableByToken(token)
        .then((resolved) => {
          if (!active) return
          setTableInfo(tableIdFromDineflowNumber(resolved.number), token)
          setDineflowTable(resolved.id, resolved.number)
          setMode('selfOrder')
        })
        .catch(() => {
          if (!active) return
          setDineflowTable(null, null)
          setMode('selfOrder')
        })
      return () => {
        active = false
      }
    }

    // Token QR DineFlow di-resolve sekali untuk mendapat `tables.id` numerik.
    if (!isLiveCheckout() || !token) return
    let active = true
    void resolveTableByToken(token)
      .then((resolved) => {
        if (active) setDineflowTable(resolved.id, resolved.number)
      })
      .catch(() => {
        if (active) setDineflowTable(null, null)
      })
    return () => {
      active = false
    }
  }, [setMode, setTableInfo, setDineflowTable])

  // Katalog menu diambil live dari DineFlow; fallback ke snapshot bila gagal.
  useEffect(() => {
    if (!isLiveCheckout()) return
    let active = true
    void fetchMenuItems()
      .then((items) => {
        if (active) useMenuStore.getState().setItems(items)
      })
      .catch(() => {
        // Biarkan katalog fallback tetap tampil.
      })
    return () => {
      active = false
    }
  }, [])

  // Sesi QR lama (mis. tautan dibuka lagi besok) tidak boleh terus aktif.
  useEffect(() => {
    expireSession()
  }, [expireSession])

  const heroRef = useRef<HTMLElement>(null)
  const webglSupported = useWebGLSupport()
  useReducedMotion()
  usePerformanceTier()
  useHeroVisibility(heroRef)

  const disable3D = useHeroStore((state) => state.disable3D)
  const setPhase = useHeroStore((state) => state.setPhase)
  const show3D = webglSupported && !disable3D

  // Canvas 3D baru dipasang saat main thread sudah sengang (idle) atau saat
  // pengguna menyentuh halaman lebih dulu. Tujuannya agar evaluasi three.js +
  // init WebGL tidak memblokir input tepat setelah paint pertama (TBT turun).
  const [sceneReady, setSceneReady] = useState(false)

  useEffect(() => {
    // Bila 3D dimatikan lalu dinyalakan lagi, chunk sudah ter-cache:
    // tidak perlu menunda pemasangan ulang.
    if (!show3D) return

    let started = false
    const start = () => {
      if (started) return
      started = true
      setSceneReady(true)
    }

    const hasIdle = typeof window.requestIdleCallback === 'function'
    const idleId = hasIdle
      ? window.requestIdleCallback(start, { timeout: 800 })
      : window.setTimeout(start, 300)

    // Interaksi lebih awal berarti pengguna butuh adegan sekarang juga.
    window.addEventListener('pointerdown', start, { once: true, passive: true })
    window.addEventListener('keydown', start, { once: true })
    window.addEventListener('scroll', start, { once: true, passive: true })

    return () => {
      if (hasIdle) {
        window.cancelIdleCallback(idleId)
      } else {
        window.clearTimeout(idleId)
      }
      window.removeEventListener('pointerdown', start)
      window.removeEventListener('keydown', start)
      window.removeEventListener('scroll', start)
    }
  }, [show3D])

  // Saat 3D dimatikan/tidak didukung, fase langsung idle.
  useEffect(() => {
    if (!show3D) setPhase('idle')
  }, [show3D, setPhase])

  return (
    <main className="relative bg-bg-secondary text-text-primary">
      <section
        id="hero"
        ref={heroRef}
        className="relative w-full bg-bg-secondary"
        style={{ height: `${SCROLL.heroHeightVh}svh` }}
      >
        {/* Panggung sticky: canvas & UI tetap satu layar saat scroll tur. */}
        <div className="sticky top-0 h-[100svh] w-full overflow-hidden bg-bg-secondary">
          {show3D ? (
            <>
              {sceneReady ? (
                <Suspense fallback={null}>
                  <SceneBoundary fallback={<Fallback />}>
                    <HeroScene3D />
                  </SceneBoundary>
                </Suspense>
              ) : null}
              <Loader />
              <HeroOverlay />
              <HeroControls />
              <WalkTouchControls />
              <InfoCard />
            </>
          ) : (
            <Fallback />
          )}
          {/* Panel pesanan tetap tersedia meski 3D dimatikan. */}
          <OrderPanel />
          <AmbienceAudio />
          <DebugPanel />
        </div>
      </section>
      <MenuSection />
    </main>
  )
}
