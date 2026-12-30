import { Html, useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { SceneObject } from '../../data/sceneLayout'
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

/** Barista beranimasi Idle + reaksi sapaan (hover/klik) dan tatapan mengikuti kursor. */
export function BaristaModel({
  object,
  textures,
}: {
  object: SceneObject
  textures: CafeTextureSets
}) {
  const { scene, animations } = useGLTF('/models/barista.glb')
  const root = useRef<THREE.Group>(null)
  const head = useRef<THREE.Object3D | null>(null)
  const shoulderR = useRef<THREE.Object3D | null>(null)
  const elbowR = useRef<THREE.Object3D | null>(null)
  const waveRemaining = useRef(0)
  const baseY = object.position[1]
  const look = useRef({ x: 0, y: 0 })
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
    head.current = prepared.getObjectByName('Head') ?? null
    shoulderR.current = prepared.getObjectByName('ShoulderR') ?? null
    elbowR.current = prepared.getObjectByName('ElbowR') ?? null
  }, [prepared])

  const { actions } = useAnimations(animations, root)

  useEffect(() => {
    const action = actions.Idle ?? actions.idle
    if (!action) return
    action.reset().fadeIn(0.4).play()
    return () => {
      action.fadeOut(0.3)
    }
  }, [actions])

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
  const didIntroWave = useRef(false)
  useEffect(() => {
    if (phase !== 'idle' || didIntroWave.current || reducedMotion) return
    didIntroWave.current = true
    waveRemaining.current = 2.2
    setGreeting(true)
    clearGreetTimer()
    greetTimer.current = window.setTimeout(() => setGreeting(false), 2200)
  }, [phase, reducedMotion])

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

    // Kepala mengikuti kursor (halus, dibatasi) — tidak aktif saat walk/reduced motion.
    const headNode = head.current
    if (headNode) {
      const follow = !reducedMotion && mode !== 'walk'
      const targetYaw = follow ? THREE.MathUtils.clamp(state.pointer.x * 0.65, -0.6, 0.6) : 0
      const targetPitch = follow ? THREE.MathUtils.clamp(-state.pointer.y * 0.28, -0.28, 0.28) : 0
      look.current.x = THREE.MathUtils.lerp(look.current.x, targetPitch, 0.12)
      look.current.y = THREE.MathUtils.lerp(look.current.y, targetYaw, 0.12)
      headNode.rotation.x = look.current.x
      headNode.rotation.y = look.current.y
    }

    // Lambaian tangan kanan (prosedural) + angguk kecil.
    const shoulder = shoulderR.current
    const elbow = elbowR.current
    if (shoulder) {
      const baseZ = -0.35
      shoulder.rotation.z = THREE.MathUtils.lerp(
        shoulder.rotation.z,
        waving ? -2.35 + Math.sin(t * 11) * 0.22 : baseZ,
        0.14,
      )
      shoulder.rotation.x = THREE.MathUtils.lerp(shoulder.rotation.x, waving ? -0.2 : 0, 0.14)
    }
    if (elbow) {
      elbow.rotation.z = THREE.MathUtils.lerp(
        elbow.rotation.z,
        waving ? -0.85 + Math.sin(t * 11 + 0.5) * 0.35 : -0.12,
        0.14,
      )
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
            {greeting ? 'Halo! Selamat datang 👋' : 'Klik untuk menyapa'}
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
        <BaristaModel key={object.id} object={object} textures={textures} />
      ))}
    </>
  )
}
