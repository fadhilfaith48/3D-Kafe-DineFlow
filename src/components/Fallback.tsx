import { ArrowRight } from 'lucide-react'
import { useHeroStore } from '../store/useHeroStore'

// Dibuat oleh `npm run assets:fallback` (screenshot canvas tanpa UI).
const FALLBACK_IMAGE: string | null = '/fallback-hero.webp'

/**
 * Tampilan cadangan saat WebGL tidak tersedia atau 3D dimatikan.
 *
 * Tetap menampilkan judul, deskripsi, dan CTA menu yang sama seperti hero
 * 3D agar pengunjung tanpa WebGL tidak kehilangan konteks dan tetap bisa
 * membuka menu.
 */
export function Fallback() {
  const setDisable3D = useHeroStore((state) => state.setDisable3D)
  const disable3D = useHeroStore((state) => state.disable3D)
  const webglSupported = useHeroStore((state) => state.webglSupported)

  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* Gradien selalu ada: jadi latar cadangan bila gambar gagal dimuat. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 90% at 22% 18%, #FFFFFF 0%, #EFF6FF 40%, #F5F7FA 78%, #E2E8F0 100%)',
        }}
      />
      {FALLBACK_IMAGE ? (
        <img
          src={FALLBACK_IMAGE}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
          loading="eager"
          onError={(e) => {
            e.currentTarget.style.display = 'none'
          }}
        />
      ) : null}

      {/* overlay terang */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(110deg, rgba(255,255,255,0.95) 0%, rgba(245,247,250,0.84) 40%, rgba(245,247,250,0.28) 72%, rgba(255,255,255,0.12) 100%)',
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-bg-secondary via-bg-secondary/75 to-transparent" />

      <div className="relative z-10 flex h-full items-end lg:items-center">
        <div className="w-full px-6 pb-16 sm:px-10 lg:max-w-[36rem] lg:px-16 lg:pb-0">
          <p className="mb-4 inline-flex max-w-full items-center gap-2 rounded-full border border-border-subtle bg-bg-surface py-1 pr-3 pl-1.5 text-[11px] font-semibold tracking-[0.16em] text-text-primary uppercase shadow-card">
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

          <h1 className="font-display text-[2.6rem] leading-[1.06] font-bold tracking-[-0.03em] text-text-primary sm:text-6xl lg:text-[4.2rem]">
            Sajian hangat,
            <br />
            <span className="text-accent-primary">suasana 3D.</span>
          </h1>

          <p className="mt-5 max-w-xl text-sm leading-relaxed text-text-secondary sm:text-base">
            Ruangan 20 × 12 meter dengan dapur terbuka, bar marmer, dan sepuluh
            meja kayu. Menu dan suasana tetap bisa dilihat meski perangkat ini
            tidak menjalankan adegan 3D.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#menu"
              className="group inline-flex items-center gap-2 rounded-xl bg-accent-primary px-6 py-3 text-sm font-semibold text-text-on-accent shadow-card transition hover:bg-accent-primary-hover"
            >
              Lihat Menu
              <ArrowRight
                aria-hidden="true"
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
              />
            </a>

            {disable3D ? (
              <button
                type="button"
                onClick={() => setDisable3D(false)}
                className="rounded-xl border border-border-subtle bg-bg-surface px-5 py-3 text-sm font-medium text-text-primary shadow-card transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary"
              >
                Nyalakan 3D
              </button>
            ) : !webglSupported ? (
              <p className="max-w-xs text-xs leading-relaxed text-text-secondary">
                Browser ini belum mendukung WebGL. Coba browser terbaru untuk
                menjelajahi resto dalam 3D.
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
