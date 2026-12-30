import { ArrowRight, Footprints } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { ScrollTrigger } from '../lib/gsap'
import { useHeroStore } from '../store/useHeroStore'

/**
 * Teks hero (HTML asli agar terbaca pembaca layar).
 *
 * Desktop: kolom di sisi kiri dengan gradien gelap → transparan
 * (tanpa backdrop-filter) — kafe digeser ke kanan oleh `camera.setViewOffset`.
 * HP: teks di bawah adegan dengan gradien naik.
 */
export function HeroOverlay() {
  const phase = useHeroStore((state) => state.phase)
  const reducedMotion = useHeroStore((state) => state.reducedMotion)
  const infoOpen = useHeroStore((state) => state.infoOpen)
  const mode = useHeroStore((state) => state.mode)
  const enterWalk = useHeroStore((state) => state.enterWalk)
  const root = useRef<HTMLDivElement>(null)
  const revealed = useRef(false)

  // Animasi masuk per elemen, SEKALI saja setelah intro selesai.
  // Memakai transisi CSS (bukan tween GSAP) agar tetap selesai tepat waktu
  // di perangkat sangat lambat — GSAP meng-clamp delta frame sehingga
  // tween bisa tertinggal dan teks tetap transparan.
  useEffect(() => {
    if (phase !== 'idle' || revealed.current) return
    const element = root.current
    if (!element) return
    revealed.current = true

    const items = Array.from(element.querySelectorAll<HTMLElement>('[data-reveal]'))

    if (reducedMotion) {
      items.forEach((item) => {
        item.style.opacity = '1'
        item.style.transform = 'none'
      })
      return
    }

    items.forEach((item) => {
      item.style.opacity = '0'
      item.style.transform = 'translateY(28px)'
    })

    // Satu frame setelah gaya awal dipasang, mulai transisi.
    const start = window.setTimeout(() => {
      items.forEach((item, index) => {
        const delay = 0.15 + index * 0.12
        item.style.transition = `opacity 900ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}s, transform 900ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}s`
        item.style.opacity = '1'
        item.style.transform = 'none'
      })
    }, 40)

    return () => window.clearTimeout(start)
  }, [phase, reducedMotion])

  // Teks memudar sejak awal scroll (hero kini 480svh, tur mulai cepat).
  useEffect(() => {
    const element = root.current
    if (!element) return
    const trigger = ScrollTrigger.create({
      trigger: '#hero',
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        const opacity = Math.max(0, 1 - self.progress * 9)
        element.style.opacity = String(opacity)
        element.style.pointerEvents = opacity < 0.35 ? 'none' : ''
      },
    })
    return () => trigger.kill()
  }, [])

  // Masuk ke tur: scroll ke perhentian pertama (Pintu & Menu).
  const mulaiTur = () => {
    const hero = document.getElementById('hero')
    if (!hero) return
    const range = Math.max(1, hero.offsetHeight - window.innerHeight)
    window.scrollTo({
      top: hero.offsetTop + range * 0.12,
      behavior: reducedMotion ? 'auto' : 'smooth',
    })
  }

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-20">
      {/* Scrim desktop: terang di kiri → transparan di kanan */}
      <div
        className="absolute inset-0 hidden lg:block"
        aria-hidden="true"
        style={{
          background:
            'linear-gradient(90deg, rgba(255,255,255,0.96) 0%, rgba(245,247,250,0.88) 26%, rgba(245,247,250,0.48) 46%, rgba(245,247,250,0) 64%)',
        }}
      />
      {/* Scrim HP: terang di bawah → transparan di atas (teks di bawah adegan) */}
      <div
        className="absolute inset-x-0 bottom-0 h-[70%] lg:hidden"
        aria-hidden="true"
        style={{
          background:
            'linear-gradient(0deg, rgba(255,255,255,0.98) 0%, rgba(245,247,250,0.94) 32%, rgba(245,247,250,0.78) 58%, rgba(245,247,250,0.3) 82%, rgba(245,247,250,0) 100%)',
        }}
      />

      <div
        className={`relative flex h-full items-end lg:items-center ${
          infoOpen || mode === 'walk' ? 'invisible' : ''
        }`}
      >
        <div className="w-full px-6 pb-32 sm:px-10 sm:pb-36 lg:max-w-[36rem] lg:px-16 lg:pb-0">
          <p
            data-reveal
            className="pointer-events-auto mb-4 inline-flex max-w-full items-center gap-2 rounded-full border border-border-subtle bg-bg-surface py-1 pr-3 pl-1.5 text-[11px] font-semibold tracking-[0.16em] text-text-primary uppercase shadow-card"
          >
            <img
              src="/logo.png"
              alt="Logo DineFlow Resto"
              className="h-5 w-5 shrink-0 rounded-full object-contain"
            />
            <span className="truncate">
              DineFlow <span className="text-accent-primary">Resto</span>
            </span>
            <span className="hidden truncate text-text-secondary sm:inline">
              · Buka tiap hari 08.00–22.00
            </span>
          </p>

          <h1
            data-reveal
            className="font-display text-[2.6rem] leading-[1.06] font-bold tracking-[-0.03em] text-text-primary sm:text-6xl lg:text-[4.2rem]"
          >
            Sajian hangat,
            <br />
            <span className="text-accent-primary">suasana 3D.</span>
          </h1>

          <p data-reveal className="mt-5 max-w-xl text-sm leading-relaxed text-text-secondary sm:text-base">
            Masuk ke resto kami sebelum datang: ruangan 20 × 12 meter terlihat sekaligus —
            Chef Bima mengaduk wajan di dapur terbuka, Rani menyeduh di balik bar marmer,
            Dina menyambut di pintu, dan Andi mengantar pesanan ke sepuluh meja.
          </p>

          <div data-reveal className="pointer-events-auto mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#menu"
              className="group inline-flex items-center gap-2 rounded-xl bg-accent-primary px-6 py-3 text-sm font-semibold text-text-on-accent shadow-card transition hover:bg-accent-primary-hover"
            >
              Lihat Menu
              <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </a>
            <button
              type="button"
              onClick={enterWalk}
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-surface px-5 py-3 text-sm font-semibold text-text-primary shadow-card transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary"
            >
              <Footprints className="h-4 w-4" aria-hidden="true" />
              Jelajahi Resto
            </button>
            <button
              type="button"
              onClick={mulaiTur}
              className="rounded-xl border border-border-subtle bg-bg-surface/80 px-5 py-3 text-sm font-medium text-text-secondary transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary"
            >
              Tur 4 area
            </button>
          </div>

          <p
            data-reveal
            className="mt-10 hidden items-center gap-3 text-[11px] font-medium tracking-[0.18em] text-text-secondary uppercase sm:flex"
          >
            <span className="relative flex h-6 w-4 items-center justify-center rounded-full border border-border-subtle bg-bg-surface">
              <span className="mt-1 h-1.5 w-1 rounded-full bg-accent-primary motion-safe:animate-bounce" />
            </span>
            Gulir untuk tur · atau jalan kaki dengan WASD
          </p>
        </div>
      </div>
    </div>
  )
}
