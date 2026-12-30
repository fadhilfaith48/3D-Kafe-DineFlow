import {
  Box,
  Footprints,
  LogOut,
  Moon,
  Pause,
  Play,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useEffect } from 'react'
import { ZONE_IDS, getZone } from '../data/zones'
import { useGyroPermission } from '../hooks/useGyroPermission'
import { useHeroStore } from '../store/useHeroStore'
import { useSceneStore } from '../store/useSceneStore'
import type { ZoneId } from '../types/scene'
import { LightingMenu } from './LightingMenu'
import { MobileControlMenu } from './MobileControlMenu'

/**
 * Kendali 3D:
 * - pojok kanan atas: jeda, matikan 3D, siang/malam, musik, walk, gyro,
 * - pojok bawah: "Jelajahi area" + tombol kembali,
 * - mode walk: hint WASD + tombol keluar.
 */
export function HeroControls() {
  const paused = useHeroStore((state) => state.paused)
  const togglePaused = useHeroStore((state) => state.togglePaused)
  const disable3D = useHeroStore((state) => state.disable3D)
  const setDisable3D = useHeroStore((state) => state.setDisable3D)
  const activeZone = useHeroStore((state) => state.activeZone)
  const infoOpen = useHeroStore((state) => state.infoOpen)
  const mode = useHeroStore((state) => state.mode)
  const focusZone = useHeroStore((state) => state.focusZone)
  const exitFocus = useHeroStore((state) => state.exitFocus)
  const enterWalk = useHeroStore((state) => state.enterWalk)
  const exitWalk = useHeroStore((state) => state.exitWalk)
  const dayMode = useSceneStore((state) => state.dayMode)
  const toggleDayMode = useSceneStore((state) => state.toggleDayMode)
  const musicMuted = useSceneStore((state) => state.musicMuted)
  const toggleMusicMuted = useSceneStore((state) => state.toggleMusicMuted)
  const { supported, enabled, denied, enable, disable } = useGyroPermission()
  const coarsePointer =
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const walking = mode === 'walk'

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.metaKey || event.ctrlKey || event.altKey) return

      const key = event.key.toLowerCase()
      if (key === 'p') {
        event.preventDefault()
        togglePaused()
      } else if (key === '3') {
        event.preventDefault()
        setDisable3D(!disable3D)
      } else if (key === 'g' && supported) {
        event.preventDefault()
        if (enabled) disable()
        else void enable()
      } else if (key === 'f') {
        event.preventDefault()
        if (walking) exitWalk()
        else enterWalk()
      } else if (key === 'n') {
        event.preventDefault()
        toggleDayMode()
      } else if (key === 'm') {
        event.preventDefault()
        toggleMusicMuted()
      } else if (key >= '1' && key <= '4') {
        event.preventDefault()
        focusZone(ZONE_IDS[Number(key) - 1])
      } else if (key === '0') {
        event.preventDefault()
        exitWalk()
        exitFocus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    supported,
    enabled,
    enable,
    disable,
    togglePaused,
    setDisable3D,
    disable3D,
    focusZone,
    exitFocus,
    enterWalk,
    exitWalk,
    walking,
    toggleDayMode,
    toggleMusicMuted,
  ])

  const utilityClass =
    'inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2 text-xs font-medium text-text-primary shadow-card transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary focus-visible:outline-offset-2'

  const activeUtilityClass =
    'inline-flex items-center justify-center gap-1.5 rounded-lg border border-accent-primary bg-accent-primary px-3.5 py-2 text-xs font-semibold text-text-on-accent shadow-card transition hover:bg-accent-primary-hover focus-visible:outline-offset-2'

  const chipClass = (active: boolean) =>
    `rounded-full border px-3.5 py-2 text-xs font-medium shadow-card transition focus-visible:outline-offset-2 ${
      active
        ? 'border-accent-primary bg-accent-primary text-text-on-accent font-semibold'
        : 'border-border-subtle bg-bg-surface text-text-primary hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary'
    }`

  return (
    <>
      {/* Kendali utilitas (pojok kanan atas) */}
      <div className="absolute top-4 right-4 z-30 flex max-w-[calc(100%-2rem)] flex-wrap items-center justify-end gap-2 sm:top-6 sm:right-6">
        {coarsePointer ? (
          <>
            <button
              type="button"
              onClick={() => (walking ? exitWalk() : enterWalk())}
              aria-pressed={walking}
              aria-keyshortcuts="F"
              className={walking ? activeUtilityClass : utilityClass}
            >
              {walking ? 'Keluar walk' : (
                <>
                  <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
                  Jelajah kaki
                </>
              )}
            </button>

            {walking && supported ? (
              <button
                type="button"
                onClick={() => (enabled ? disable() : void enable())}
                aria-pressed={enabled}
                aria-keyshortcuts="G"
                className={enabled ? activeUtilityClass : utilityClass}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                {enabled ? 'Gyro aktif' : denied ? 'Gyro ditolak' : 'Gyro'}
              </button>
            ) : null}

            <MobileControlMenu />
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={togglePaused}
              aria-pressed={paused}
              aria-keyshortcuts="P"
              className={utilityClass}
            >
              {paused ? (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Lanjutkan animasi
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Jeda animasi
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDisable3D(!disable3D)}
              aria-pressed={disable3D}
              aria-keyshortcuts="3"
              className={utilityClass}
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              {disable3D ? 'Nyalakan 3D' : 'Matikan 3D'}
            </button>

            <button
              type="button"
              onClick={toggleDayMode}
              aria-pressed={dayMode === 'night'}
              aria-keyshortcuts="N"
              className={dayMode === 'night' ? activeUtilityClass : utilityClass}
            >
              {dayMode === 'day' ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  Mode malam
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  Mode siang
                </>
              )}
            </button>

            <LightingMenu />

            <button
              type="button"
              onClick={toggleMusicMuted}
              aria-pressed={!musicMuted}
              aria-keyshortcuts="M"
              className={musicMuted ? utilityClass : activeUtilityClass}
            >
              {musicMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  Nyalakan musik
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Matikan musik
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => (walking ? exitWalk() : enterWalk())}
              aria-pressed={walking}
              aria-keyshortcuts="F"
              className={walking ? activeUtilityClass : utilityClass}
            >
              {walking ? 'Keluar walk' : (
                <>
                  <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
                  Jelajah kaki
                </>
              )}
            </button>
          </>
        )}
      </div>

      {walking ? (
        <div className="pointer-events-auto absolute inset-x-0 bottom-4 z-30 flex justify-center px-3 sm:bottom-6">
          <div className="flex max-w-full flex-wrap items-center justify-center gap-2 rounded-xl border border-border-subtle bg-bg-surface px-4 py-2 text-[11px] text-text-secondary shadow-dropdown sm:text-xs">
            <span className="font-semibold text-text-primary">Walk mode</span>
            {coarsePointer ? (
              <span>Joystick kiri gerak · geser layar untuk lihat</span>
            ) : (
              <>
                <span className="hidden sm:inline">Klik adegan untuk melihat · WASD/panah gerak · Shift lari · Esc keluar</span>
                <span className="sm:hidden">Klik + WASD · Esc keluar</span>
              </>
            )}
            <button
              type="button"
              onClick={exitWalk}
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary px-3 py-1 font-semibold text-text-primary transition hover:border-accent-primary hover:bg-accent-tint hover:text-accent-primary"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" />
              Keluar
            </button>
          </div>
        </div>
      ) : (
        <nav
          aria-label="Jelajahi area"
          aria-hidden={infoOpen || undefined}
          className={`pointer-events-auto absolute inset-x-0 bottom-4 z-30 flex justify-center px-3 sm:bottom-6 ${
            infoOpen ? 'hidden' : ''
          }`}
        >
          <div className="flex max-w-full flex-wrap items-center justify-center gap-2">
            <span className="sr-only">Jelajahi area:</span>
            {ZONE_IDS.map((id: ZoneId) => {
              const zone = getZone(id)
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => focusZone(id)}
                  aria-pressed={activeZone === id}
                  aria-keyshortcuts={String(ZONE_IDS.indexOf(id) + 1)}
                  className={chipClass(activeZone === id)}
                >
                  <span aria-hidden="true" className="mr-1">
                    {zone.ikon}
                  </span>
                  {zone.nama}
                </button>
              )
            })}
            {activeZone ? (
              <button type="button" onClick={exitFocus} aria-keyshortcuts="0" className={chipClass(false)}>
                ⇦ Tampak penuh
              </button>
            ) : null}
          </div>
        </nav>
      )}
    </>
  )
}

