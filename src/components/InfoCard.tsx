import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { getZone } from '../data/zones'
import { gsap } from '../lib/gsap'
import { useHeroStore } from '../store/useHeroStore'

/**
 * Kartu info zona yang muncul saat pin/karakter diklik.
 * - Desktop: kolom kanan (teks hero ada di kolom kiri).
 * - HP: bottom sheet di atas adegan.
 * - Tombol "Kembali ke tampak penuh" mengembalikan kamera & menutup kartu.
 * - Escape juga menutup; kontras teks minimal 4,5:1.
 */
export function InfoCard() {
  const open = useHeroStore((state) => state.infoOpen)
  const zoneId = useHeroStore((state) => state.activeZone)
  const exitFocus = useHeroStore((state) => state.exitFocus)
  const reducedMotion = useHeroStore((state) => state.reducedMotion)
  const root = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const previouslyFocused = useRef<HTMLElement | null>(null)

  // Escape menutup, Tab berputar di dalam kartu, dan fokus kembali ke
  // tombol pemicu saat kartu ditutup.
  useEffect(() => {
    if (!open) return
    const element = root.current
    if (!element) return

    previouslyFocused.current = document.activeElement as HTMLElement | null
    const focusTimer = window.setTimeout(() => closeButton.current?.focus(), 0)

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        exitFocus()
        return
      }
      if (event.key !== 'Tab') return

      const focusables = Array.from(
        element.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((item) => item.offsetParent !== null)

      if (focusables.length === 0) {
        event.preventDefault()
        element.focus()
        return
      }

      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement

      if (event.shiftKey && (active === first || !element.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused.current?.focus?.()
    }
  }, [open, exitFocus])

  // Animasi masuk/keluar (dengan jaring pengaman berbasis waktu supaya
  // kartu tidak tertinggal transparan di perangkat yang sangat lambat).
  useEffect(() => {
    const element = root.current
    if (!element) return
    if (!open) {
      element.style.visibility = 'hidden'
      return
    }
    element.style.visibility = 'visible'

    const settle = () => {
      gsap.killTweensOf(element)
      element.style.opacity = '1'
      element.style.transform = 'none'
    }
    const safety = window.setTimeout(settle, 900)

    const context = gsap.context(() => {
      gsap.fromTo(
        element,
        { autoAlpha: 0, y: reducedMotion ? 0 : 26 },
        { autoAlpha: 1, y: 0, duration: reducedMotion ? 0.01 : 0.5, ease: 'power3.out' },
      )
    }, element)
    return () => {
      window.clearTimeout(safety)
      context.revert()
    }
  }, [open, zoneId, reducedMotion])

  if (!zoneId) return null
  const zone = getZone(zoneId)

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-labelledby="zone-card-title"
      tabIndex={-1}
      className="pointer-events-auto absolute inset-x-3 bottom-3 z-30 max-h-[62svh] overflow-y-auto rounded-xl border border-border-subtle bg-bg-surface shadow-modal sm:inset-x-auto sm:right-5 sm:bottom-6 sm:w-[24rem] lg:right-8"
      style={{ visibility: 'hidden' }}
    >
      {/* Pita warna zona */}
      <div className="h-1.5 w-full bg-accent-primary" aria-hidden="true" />

      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-[0.2em] text-accent-primary uppercase">
              Area resto
            </p>
            <h2
              id="zone-card-title"
              className="mt-1 flex items-center gap-2 text-xl font-semibold text-text-primary"
            >
              <span aria-hidden="true">{zone.ikon}</span>
              {zone.nama}
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              <span className="font-semibold text-text-primary">{zone.petugas}</span>
              <span> · {zone.peran}</span>
            </p>
          </div>

          <button
            ref={closeButton}
            type="button"
            onClick={exitFocus}
            aria-label="Tutup kartu info"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle text-text-secondary transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-[13px] leading-relaxed text-text-secondary">{zone.deskripsi}</p>

        <dl className="mt-4 grid grid-cols-1 gap-2 text-[12px]">
          <div className="flex gap-2 rounded-lg border border-border-subtle bg-bg-secondary px-3 py-2">
            <dt className="shrink-0 text-text-secondary">Jam kerja</dt>
            <dd className="font-num ml-auto font-medium text-text-primary">{zone.jamKerja}</dd>
          </div>
          <div className="rounded-lg border border-border-subtle bg-bg-secondary px-3 py-2">
            <dt className="text-text-secondary">Spesialisasi</dt>
            <dd className="mt-0.5 leading-snug text-text-primary">{zone.spesialisasi}</dd>
          </div>
        </dl>

        <button
          type="button"
          onClick={exitFocus}
          className="mt-4 w-full rounded-lg bg-accent-primary px-5 py-2.5 text-sm font-semibold text-text-on-accent transition hover:bg-accent-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          Kembali ke tampak penuh
        </button>

        <p className="mt-2 text-center text-[11px] text-text-secondary">
          Geser untuk memutar · scroll untuk tur ke area berikutnya
        </p>
      </div>
    </div>
  )
}
