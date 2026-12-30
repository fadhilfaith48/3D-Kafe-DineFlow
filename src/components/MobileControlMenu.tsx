import {
  Box,
  Moon,
  Pause,
  Play,
  Settings,
  Sun,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useHeroStore } from '../store/useHeroStore'
import { useSceneStore } from '../store/useSceneStore'
import { SwitchRow } from './LightingMenu'

interface ActionRowProps {
  icon: LucideIcon
  label: string
  hint: string
  active?: boolean
  onClick: () => void
}

function ActionRow({ icon: Icon, label, hint, active = false, onClick }: ActionRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-bg-secondary focus-visible:outline-offset-2 ${
        active ? 'text-text-primary' : 'text-text-secondary'
      }`}
    >
      <Icon
        className={`h-4 w-4 shrink-0 ${active ? 'text-accent-primary' : 'text-text-secondary'}`}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-text-primary">{label}</span>
        <span className="block text-[10px] leading-tight text-text-secondary">{hint}</span>
      </span>
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${
          active ? 'bg-accent-primary' : 'bg-border-subtle'
        }`}
      />
    </button>
  )
}

/**
 * Panel pengaturan untuk perangkat sentuh.
 *
 * Menggantikan deretan tujuh pill di kanan atas agar adegan tidak tertutup.
 * Walk tetap di luar panel karena itu aksi utama.
 */
export function MobileControlMenu() {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  const paused = useHeroStore((state) => state.paused)
  const togglePaused = useHeroStore((state) => state.togglePaused)
  const disable3D = useHeroStore((state) => state.disable3D)
  const setDisable3D = useHeroStore((state) => state.setDisable3D)
  const dayMode = useSceneStore((state) => state.dayMode)
  const toggleDayMode = useSceneStore((state) => state.toggleDayMode)
  const musicMuted = useSceneStore((state) => state.musicMuted)
  const toggleMusicMuted = useSceneStore((state) => state.toggleMusicMuted)
  const rectOn = useSceneStore((state) => state.lightformers.rect)
  const circleOn = useSceneStore((state) => state.lightformers.circle)
  const toggleLightformer = useSceneStore((state) => state.toggleLightformer)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Pengaturan tampilan"
        className={`flex h-10 w-10 items-center justify-center rounded-lg border text-base shadow-card transition focus-visible:outline-offset-2 ${
          open
            ? 'border-accent-primary bg-accent-tint text-accent-primary'
            : 'border-border-subtle bg-bg-surface text-text-primary hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary'
        }`}
      >
        <Settings className="h-4 w-4" aria-hidden="true" />
      </button>

      {open ? (
        <div className="absolute top-full right-0 z-40 mt-2 max-h-[70svh] w-72 overflow-y-auto rounded-xl border border-border-subtle bg-bg-surface p-3 shadow-dropdown">
          <p className="mb-1 px-2 text-[10px] font-bold tracking-[0.18em] text-text-secondary uppercase">
            Tampilan
          </p>
          <ActionRow
            icon={paused ? Play : Pause}
            label={paused ? 'Lanjutkan animasi' : 'Jeda animasi'}
            hint="Hentikan gerakan kamera & karakter"
            active={paused}
            onClick={togglePaused}
          />
          <ActionRow
            icon={dayMode === 'day' ? Sun : Moon}
            label={dayMode === 'day' ? 'Mode malam' : 'Mode siang'}
            hint="Ganti suhu dan intensitas cahaya"
            active={dayMode === 'night'}
            onClick={toggleDayMode}
          />
          <ActionRow
            icon={musicMuted ? VolumeX : Volume2}
            label={musicMuted ? 'Nyalakan musik' : 'Matikan musik'}
            hint="Ambience resto"
            active={!musicMuted}
            onClick={toggleMusicMuted}
          />
          <ActionRow
            icon={Box}
            label={disable3D ? 'Nyalakan 3D' : 'Matikan 3D'}
            hint={disable3D ? 'Kembali ke adegan interaktif' : 'Hemat baterai di perangkat lambat'}
            active={!disable3D}
            onClick={() => {
              setDisable3D(!disable3D)
              setOpen(false)
            }}
          />

          <p className="mt-3 mb-1 border-t border-border-subtle px-2 pt-3 text-[10px] font-bold tracking-[0.18em] text-text-secondary uppercase">
            Lightformer
          </p>
          <SwitchRow
            label="Bentuk kotak"
            hint="Cahaya jendela & bidang lebar"
            checked={rectOn}
            onToggle={() => toggleLightformer('rect')}
          />
          <SwitchRow
            label="Bentuk lingkaran"
            hint="Sorot lampu gantung"
            checked={circleOn}
            onToggle={() => toggleLightformer('circle')}
          />
        </div>
      ) : null}
    </div>
  )
}
