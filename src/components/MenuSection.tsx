import { useEffect, useRef } from 'react'
import { formatRupiah } from '../data/menu'
import { gsap } from '../lib/gsap'
import { useHeroStore } from '../store/useHeroStore'
import { useMenuStore } from '../store/useMenuStore'

/**
 * Bagian menu tujuan scroll kamera. Kartu muncul bertahap
 * memakai GSAP ScrollTrigger.
 */
export function MenuSection() {
  const section = useRef<HTMLElement>(null)
  const reducedMotion = useHeroStore((state) => state.reducedMotion)
  const menu = useMenuStore((state) => state.items)

  useEffect(() => {
    const element = section.current
    if (!element) return

    const context = gsap.context(() => {
      const cards = element.querySelectorAll<HTMLElement>('[data-card]')
      gsap.from(cards, {
        y: 30,
        duration: reducedMotion ? 0.01 : 0.8,
        stagger: reducedMotion ? 0 : 0.08,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: element,
          start: 'top 78%',
          once: true,
        },
      })
    }, element)

    return () => context.revert()
  }, [reducedMotion])

  return (
    <section
      id="menu"
      ref={section}
      aria-labelledby="menu-title"
      className="relative z-10 bg-bg-secondary px-6 py-20 sm:px-10 sm:py-24 lg:px-16"
    >
      <div
        className="pointer-events-none absolute inset-x-0 -top-24 h-24 bg-gradient-to-b from-transparent to-bg-secondary"
        aria-hidden="true"
      />

      <div id="tentang" className="mx-auto max-w-6xl scroll-mt-24">
        <div className="flex flex-col gap-6 border-b border-border-subtle pb-10 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold tracking-[0.24em] text-accent-primary uppercase">
              Menu DineFlow
            </p>
            <h2
              id="menu-title"
              className="mt-3 font-display text-3xl leading-tight font-bold text-text-primary sm:text-4xl"
            >
              Pilih hidangan, pesan langsung dari meja.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-text-secondary sm:text-base">
              Menu diambil langsung dari DineFlow. Pesan lewat QR di meja dan
              bayar dengan QRIS — total akhir sudah termasuk pajak.
            </p>
          </div>
          <dl className="flex gap-8 text-sm">
            <div>
              <dt className="text-text-secondary">Buka</dt>
              <dd className="font-num mt-1 font-semibold text-text-primary">08.00 – 22.00</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Lokasi</dt>
              <dd className="mt-1 font-semibold text-text-primary">Jl. Senja No. 12</dd>
            </div>
          </dl>
        </div>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {menu.map((item) => (
            <li
              key={item.id}
              data-card
              className="group relative flex flex-col justify-between rounded-xl border border-border-subtle bg-bg-surface p-6 shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-accent-primary/40 hover:shadow-dropdown"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-lg font-semibold text-text-primary">
                    {item.name}
                  </h3>
                  <span className="font-num shrink-0 rounded-full bg-accent-tint px-2.5 py-1 text-[10px] font-bold tracking-[0.1em] text-accent-primary uppercase">
                    {item.code}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-text-secondary">
                  {item.description || 'Tersedia untuk pemesanan mandiri.'}
                </p>
              </div>
              <div className="mt-6 flex items-baseline justify-between gap-2">
                <p className="font-num text-lg font-semibold text-accent-primary">
                  {formatRupiah(item.price)}
                </p>
                {!item.available ? (
                  <span className="rounded-full bg-status-danger/15 px-2.5 py-0.5 text-[11px] font-bold text-status-danger uppercase">
                    Habis
                  </span>
                ) : item.variants.length > 0 ? (
                  <span className="text-[11px] font-medium text-text-secondary">
                    {item.variants.length} varian
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-xl border border-border-subtle bg-bg-surface p-6 shadow-card sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-lg font-semibold text-text-primary">
              Mau pesan untuk dibawa pulang?
            </p>
            <p className="mt-1 text-sm text-text-secondary">
              Datang langsung atau hubungi kami di <span className="font-num">0812-3456-7890</span>.
            </p>
          </div>
          <a
            href="#hero"
            className="rounded-lg border border-border-subtle bg-bg-surface px-5 py-2.5 text-sm font-semibold text-text-primary transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary"
          >
            Kembali ke suasana resto
          </a>
        </div>
      </div>
    </section>
  )
}
