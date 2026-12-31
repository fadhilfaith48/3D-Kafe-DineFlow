import { Html, useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { SceneObject } from '../../data/sceneLayout'
import { WAITER_ROUTE, WAITER_SPEED } from '../../data/waiterRoute'
import { useHeroStore } from '../../store/useHeroStore'
import {
  applyCafeMaterial,
  type CafeTextureSets,
} from './cafeMaterials'

// Decoder Draco lokal (disalin dari three ke public/draco oleh build-assets).
useGLTF.setDecoderPath('/draco/')

interface MeshPart {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrix: THREE.Matrix4
}

function collectParts(scene: THREE.Object3D, textures: CafeTextureSets): MeshPart[] {
  scene.updateMatrixWorld(true)
  const parts: MeshPart[] = []

  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    if (Array.isArray(object.material)) return
    applyCafeMaterial(object.material, textures)
    object.castShadow = true
    object.receiveShadow = true
    parts.push({
      geometry: object.geometry,
      material: object.material,
      matrix: object.matrixWorld.clone(),
    })
  })

  return parts
}

const tmpMatrix = new THREE.Matrix4()
const tmpQuaternion = new THREE.Quaternion()
const tmpPosition = new THREE.Vector3()
const tmpScale = new THREE.Vector3(1, 1, 1)

function InstancedPart({
  geometry,
  material,
  localMatrix,
  objects,
}: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  localMatrix: THREE.Matrix4
  objects: SceneObject[]
}) {
  const ref = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    objects.forEach((object, index) => {
      tmpPosition.set(...object.position)
      tmpQuaternion.setFromEuler(
        new THREE.Euler(object.rotation[0], object.rotation[1], object.rotation[2]),
      )
      tmpMatrix.compose(tmpPosition, tmpQuaternion, tmpScale)
      tmpMatrix.multiply(localMatrix)
      mesh.setMatrixAt(index, tmpMatrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [objects, localMatrix])

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, objects.length]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  )
}

/** Satu file GLB, dirender sebagai instanced mesh untuk semua kemunculannya. */
function InstancedModel({
  file,
  objects,
  textures,
}: {
  file: string
  objects: SceneObject[]
  textures: CafeTextureSets
}) {
  const { scene } = useGLTF(`/models/${file}`)
  const parts = useMemo(() => collectParts(scene, textures), [scene, textures])

  return (
    <group>
      {parts.map((part, index) => (
        <InstancedPart
          key={index}
          geometry={part.geometry}
          material={part.material}
          localMatrix={part.matrix}
          objects={objects}
        />
      ))}
    </group>
  )
}

/**
 * Karakter manusia (barista/chef) dengan klip animasi dari GLB,
 * reaksi sapaan (hover/klik), tatapan mengikuti kursor, dan —
 * khusus chef — pose memasak prosedural: lengan kanan mengaduk
 * melingkar, lengan kiri menahan gagang wajan, kepala menunduk.
 * Khusus pelayan: berjalan mengikuti WAITER_ROUTE membawa nampan.
 */
export function CharacterModel({
  object,
  textures,
}: {
  object: SceneObject
  textures: CafeTextureSets
}) {
  const { scene, animations } = useGLTF(`/models/${object.model}`)
  const isChef = object.id === 'chef_bima' || object.model === 'chef.glb'
  const isWaiter = object.id === 'waiter_andi' || object.model === 'waiter.glb'
  const root = useRef<THREE.Group>(null)
  const head = useRef<THREE.Object3D | null>(null)
  const shoulderL = useRef<THREE.Object3D | null>(null)
  const shoulderR = useRef<THREE.Object3D | null>(null)
  const elbowL = useRef<THREE.Object3D | null>(null)
  const elbowR = useRef<THREE.Object3D | null>(null)
  const waveRemaining = useRef(0)
  const baseY = object.position[1]
  const look = useRef({ x: 0, y: 0 })
  // State rute pelayan: mulai berhenti di titik ambil pesanan (waypoint 0).
  const [waiterMoving, setWaiterMoving] = useState(false)
  const waiterState = useRef({
    x: object.position[0],
    z: object.position[2],
    target: 1,
    at: 0,
    pauseRemaining: WAITER_ROUTE[0].d,
    moving: false,
    yaw: -Math.PI / 2,
    desiredYaw: -Math.PI / 2,
  })
  const prevAction = useRef<THREE.AnimationAction | null>(null)
  const [hovered, setHovered] = useState(false)
  const [greeting, setGreeting] = useState(false)
  const greetTimer = useRef<number | null>(null)

  const reducedMotion = useHeroStore((state) => state.reducedMotion)
  const phase = useHeroStore((state) => state.phase)
  const paused = useHeroStore((state) => state.paused)
  const mode = useHeroStore((state) => state.mode)

  const prepared = useMemo(() => {
    const clone = scene.clone(true)
    collectParts(clone, textures)
    return clone
  }, [scene, textures])

  useLayoutEffect(() => {
    // Yaw (arah jalan pelayan) diterapkan sebelum pitch (anggukan sapaan).
    if (root.current) root.current.rotation.order = 'YXZ'
    head.current = prepared.getObjectByName('Head') ?? null
    shoulderL.current = prepared.getObjectByName('ShoulderL') ?? null
    shoulderR.current = prepared.getObjectByName('ShoulderR') ?? null
    elbowL.current = prepared.getObjectByName('ElbowL') ?? null
    elbowR.current = prepared.getObjectByName('ElbowR') ?? null
  }, [prepared])

  const { actions } = useAnimations(animations, root)

  useEffect(() => {
    // Nama klip di layout huruf kecil ('idle'/'cooking'); di GLB 'Idle'/'Cooking'.
    const wanted = object.animation?.toLowerCase()
    const action =
      Object.entries(actions).find(([name]) => name.toLowerCase() === wanted)?.[1] ??
      actions.Idle ??
      actions.idle ??
      Object.values(actions)[0]
    if (!action) return
    prevAction.current = action
    action.reset().fadeIn(0.4).play()
    return () => {
      action.fadeOut(0.3)
    }
  }, [actions, object.animation])

  // Pelayan: crossfade Walking <-> Idle mengikuti status geraknya di rute.
  useEffect(() => {
    if (!isWaiter) return
    const wanted = waiterMoving ? 'Walking' : 'Idle'
    const action = Object.entries(actions).find(
      ([name]) => name.toLowerCase() === wanted.toLowerCase(),
    )?.[1]
    if (!action || action === prevAction.current) return
    const previous = prevAction.current
    prevAction.current = action
    action.reset().fadeIn(0.3).play()
    previous?.fadeOut(0.25)
  }, [actions, isWaiter, waiterMoving])

  const clearGreetTimer = () => {
    if (greetTimer.current !== null) {
      window.clearTimeout(greetTimer.current)
      greetTimer.current = null
    }
  }

  const triggerWave = () => {
    if (reducedMotion || mode === 'walk') return
    waveRemaining.current = 2.0
    setGreeting(true)
    clearGreetTimer()
    greetTimer.current = window.setTimeout(() => setGreeting(false), 2000)
  }

  // Melambai sekali saat intro selesai (sesuai PRD), lalu bisa dipicu klik.
  // Chef tetap memasak dan pelayan tetap mengantar — keduanya hanya
  // melambai saat diklik.
  const didIntroWave = useRef(false)
  useEffect(() => {
    if (phase !== 'idle' || didIntroWave.current || reducedMotion || isChef || isWaiter) return
    didIntroWave.current = true
    waveRemaining.current = 2.2
    setGreeting(true)
    clearGreetTimer()
    greetTimer.current = window.setTimeout(() => setGreeting(false), 2200)
  }, [phase, reducedMotion, isChef, isWaiter])

  useEffect(
    () => () => {
      clearGreetTimer()
      document.body.style.cursor = ''
    },
    [],
  )

  // Priority 1 agar berjalan setelah AnimationMixer (default 0) dan bisa override node.
  useFrame((state, delta) => {
    if (paused || !root.current) return
    const t = state.clock.elapsedTime

    const waving = !reducedMotion && waveRemaining.current > 0
    if (waveRemaining.current > 0) waveRemaining.current = Math.max(0, waveRemaining.current - delta)

    // Gerakan pelayan mengikuti WAITER_ROUTE: jalan ke waypoint berikutnya,
    // berhenti menghadap meja/pickup selama `d` detik, lalu lanjut.
    let waiterWalking = false
    if (isWaiter && root.current) {
      const s = waiterState.current
      const camX = state.camera.position.x
      const camZ = state.camera.position.z
      const cameraNear =
        mode === 'walk' && Math.hypot(camX - s.x, camZ - s.z) < 1.3
      if (!reducedMotion && !cameraNear) {
        if (s.pauseRemaining > 0) {
          s.pauseRemaining = Math.max(0, s.pauseRemaining - delta)
          s.moving = s.pauseRemaining <= 0
          const facing = WAITER_ROUTE[s.at].f
          if (facing) s.desiredYaw = Math.atan2(facing[0] - s.x, facing[1] - s.z)
        } else {
          s.moving = true
          const target = WAITER_ROUTE[s.target]
          const dx = target.p[0] - s.x
          const dz = target.p[1] - s.z
          const dist = Math.hypot(dx, dz)
          const step = WAITER_SPEED * delta
          if (dist > 0.001) s.desiredYaw = Math.atan2(dx, dz)
          if (dist <= step) {
            s.x = target.p[0]
            s.z = target.p[1]
            s.at = s.target
            s.target = (s.target + 1) % WAITER_ROUTE.length
            if (target.d > 0) {
              s.pauseRemaining = target.d
              s.moving = false
            }
          } else {
            s.x += (dx / dist) * step
            s.z += (dz / dist) * step
          }
        }
      } else {
        s.moving = false
      }
      waiterWalking = s.moving
      if (s.moving !== waiterMoving) setWaiterMoving(s.moving)
      // Putar badan halus ke arah tujuan (jalan atau meja), ambil jalur sudut terpendek.
      const yawDiff = Math.atan2(
        Math.sin(s.desiredYaw - s.yaw),
        Math.cos(s.desiredYaw - s.yaw),
      )
      s.yaw += yawDiff * Math.min(1, delta * 5)
      root.current.position.x = s.x
      root.current.position.z = s.z
      root.current.rotation.y = s.yaw
    }

    // Kepala mengikuti kursor (halus, dibatasi) — tidak aktif saat walk/reduced motion.
    // Chef pada dasarnya menunduk ke wajan; kursor hanya menggeser sedikit.
    const headNode = head.current
    if (headNode) {
      // Pelayan yang sedang berjalan menatap lurus ke depan; saat berhenti ia boleh menoleh.
      const follow = !reducedMotion && mode !== 'walk' && !(isWaiter && waiterWalking)
      const basePitch = isChef ? 0.3 : isWaiter ? 0.05 : 0
      const targetYaw = follow ? THREE.MathUtils.clamp(state.pointer.x * 0.65, -0.6, 0.6) : 0
      const pointerPitch = follow
        ? THREE.MathUtils.clamp(-state.pointer.y * 0.28, -0.28, 0.28) *
          (isChef ? 0.35 : isWaiter ? 0.5 : 1)
        : 0
      const targetPitch = basePitch + pointerPitch
      look.current.x = THREE.MathUtils.lerp(look.current.x, targetPitch, 0.12)
      look.current.y = THREE.MathUtils.lerp(look.current.y, targetYaw, 0.12)
      headNode.rotation.x = look.current.x
      headNode.rotation.y = look.current.y
    }

    // Aduk melingkar chef (prosedural, halus per-frame). Reduced motion => pose diam.
    const stirring = isChef && !waving && !reducedMotion
    const stirRx = -0.82 + (stirring ? Math.sin(t * 2.6) * 0.13 : 0)
    const stirRz = -0.08 + (stirring ? Math.cos(t * 2.6) * 0.09 : 0)
    const stirElbowRx = -0.45 + (stirring ? Math.sin(t * 2.6 + 0.6) * 0.16 : 0)

    // Lambaian tangan kanan (prosedural); saat tidak melambai chef kembali mengaduk.
    const shoulder = shoulderR.current
    const elbow = elbowR.current
    // Pelayan tidak ditimpa di sini saat tidak melambai: klip Walking/Idle
    // yang menggerakkan lengan kanan (ayunan) dan lengan kiri (nampan).
    if (shoulder && (waving || isChef || !isWaiter)) {
      shoulder.rotation.z = THREE.MathUtils.lerp(
        shoulder.rotation.z,
        waving ? -2.35 + Math.sin(t * 11) * 0.22 : isChef ? stirRz : -0.35,
        0.14,
      )
      shoulder.rotation.x = THREE.MathUtils.lerp(
        shoulder.rotation.x,
        waving ? -0.2 : isChef ? stirRx : 0,
        0.14,
      )
    }
    if (elbow && (waving || isChef || !isWaiter)) {
      elbow.rotation.z = THREE.MathUtils.lerp(
        elbow.rotation.z,
        waving ? -0.85 + Math.sin(t * 11 + 0.5) * 0.35 : isChef ? 0 : -0.12,
        0.14,
      )
      if (isChef) {
        elbow.rotation.x = THREE.MathUtils.lerp(
          elbow.rotation.x,
          waving ? -0.2 : stirElbowRx,
          0.14,
        )
      }
    }

    // Lengan kiri chef menahan gagang wajan (pose pegang diam).
    if (isChef && shoulderL.current) {
      shoulderL.current.rotation.x = THREE.MathUtils.lerp(shoulderL.current.rotation.x, -0.52, 0.1)
      shoulderL.current.rotation.z = THREE.MathUtils.lerp(shoulderL.current.rotation.z, 0.18, 0.1)
      if (elbowL.current) {
        elbowL.current.rotation.x = THREE.MathUtils.lerp(elbowL.current.rotation.x, -0.42, 0.1)
      }
    }

    // Lengan kiri pelayan SELALU pose bawa nampan (dikunci prosedural agar
    // nampan tetap datar apa pun klipnya; nilai sama dengan klip GLB).
    if (isWaiter && shoulderL.current && elbowL.current) {
      shoulderL.current.rotation.x = THREE.MathUtils.lerp(shoulderL.current.rotation.x, -0.25, 0.2)
      shoulderL.current.rotation.z = THREE.MathUtils.lerp(shoulderL.current.rotation.z, 0.1, 0.2)
      elbowL.current.rotation.x = THREE.MathUtils.lerp(elbowL.current.rotation.x, -1.3, 0.2)
      elbowL.current.rotation.z = THREE.MathUtils.lerp(elbowL.current.rotation.z, 0, 0.2)
    }

    // Badan sedikit membungkuk saat menyapa.
    const bow = waving ? Math.sin(t * 6) * 0.035 + 0.04 : 0
    root.current.rotation.x = THREE.MathUtils.lerp(root.current.rotation.x, bow, 0.1)
    root.current.position.y = baseY + (waving ? Math.abs(Math.sin(t * 8)) * 0.01 : 0)
  }, 1)

  return (
    <group ref={root} position={object.position} rotation={object.rotation}>
      <primitive object={prepared} />
      {/* Hitbox interaksi (hover/klik) tanpa merusak instancing model lain. */}
      <mesh
        position={[0, 0.95, 0]}
        onPointerOver={(event) => {
          event.stopPropagation()
          setHovered(true)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          document.body.style.cursor = ''
        }}
        onClick={(event) => {
          event.stopPropagation()
          triggerWave()
        }}
      >
        <capsuleGeometry args={[0.34, 1.15, 4, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {(hovered || greeting) && !reducedMotion ? (
        <Html position={[0, 2.05, 0]} center distanceFactor={10} zIndexRange={[20, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-full border border-accent-primary/40 bg-bg-surface/95 px-3 py-1 text-[11px] font-semibold text-text-primary shadow-dropdown">
            {greeting
              ? isChef
                ? 'Halo! Lagi masak nasi goreng 🍳'
                : isWaiter
                  ? 'Halo! Siap diantar 🛎️'
                  : 'Halo! Selamat datang 👋'
              : isChef
                ? 'Chef Bima — klik untuk menyapa'
                : isWaiter
                  ? 'Andi pelayan — klik untuk menyapa'
                  : 'Klik untuk menyapa'}
          </div>
        </Html>
      ) : null}
    </group>
  )
}

interface LayoutModelsProps {
  objects: SceneObject[]
  textures: CafeTextureSets
}

/**
 * Render seluruh objek layout. Objek dengan model sama digabung menjadi
 * satu InstancedMesh per primitive, sehingga 42 kursi tetap ±3 draw call.
 */
export function LayoutModels({ objects, textures }: LayoutModelsProps) {
  const { groups, characters } = useMemo(() => {
    const groups = new Map<string, SceneObject[]>()
    const characters: SceneObject[] = []
    for (const object of objects) {
      if (object.type === 'character') {
        characters.push(object)
        continue
      }
      const list = groups.get(object.model) ?? []
      list.push(object)
      groups.set(object.model, list)
    }
    return { groups, characters }
  }, [objects])

  return (
    <>
      {[...groups.entries()].map(([file, list]) => (
        <InstancedModel key={file} file={file} objects={list} textures={textures} />
      ))}
      {characters.map((object) => (
        <CharacterModel key={object.id} object={object} textures={textures} />
      ))}
    </>
  )
}
