import { Html, useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  CAFE_LAYOUT,
  getTableById,
  getTableChairs,
  type SceneObject,
} from '../../data/sceneLayout'
import { deriveActiveKitchenStage, isSeatedOrder } from '../../lib/activeOrder'
import { fetchOrderStatus } from '../../lib/orderApi'
import { useHeroStore } from '../../store/useHeroStore'
import { useOrderStore } from '../../store/useOrderStore'

/**
 * Pelanggan yang duduk di meja pesanannya sendiri (sesi ini) setelah
 * pesanannya lunas. Sumber kebenaran: `activeOrder` di useOrderStore,
 * yang diperbarui OrderPanel dari polling status DineFlow.
 * Maksimal 2 orang berhadapan per meja.
 */

const PALETTES = [
  { shirt: '#C0563B', pants: '#33415C', hair: '#1D130E', skin: '#E8B48C' },
  { shirt: '#3E7C5B', pants: '#5A4632', hair: '#3A2415', skin: '#C6885A' },
] as const

type Palette = (typeof PALETTES)[number]

/** Sepasang kursi berhadapan: satu sisi utara meja, satu sisi selatan. */
function oppositeSeatPair(tableId: string): SceneObject[] {
  const table = getTableById(tableId)
  const chairs = getTableChairs(tableId)
  if (!table || chairs.length < 2) return chairs.slice(0, 2)
  const north = chairs.find((chair) => chair.position[2] < table.position[2] - 0.1)
  const south = chairs.find((chair) => chair.position[2] > table.position[2] + 0.1)
  if (north && south) return [north, south]
  return chairs.slice(0, 2)
}

function tintMaterial(material: THREE.Material, palette: Palette) {
  const standard = material as THREE.MeshStandardMaterial
  if (!('color' in standard)) return
  const color = palette[standard.name as keyof Palette]
  if (color) standard.color.set(color)
}

interface SeatedCustomerProps {
  chair: SceneObject
  table: SceneObject
  seatIndex: number
  palette: Palette
  foodArrived: boolean
  dineflowTableNumber: string | null
  scene: THREE.Group
  animations: { name: string }[]
}

function SeatedCustomer({
  chair,
  table,
  seatIndex,
  palette,
  foodArrived,
  dineflowTableNumber,
  scene,
  animations,
}: SeatedCustomerProps) {
  const root = useRef<THREE.Group>(null)
  const head = useRef<THREE.Object3D | null>(null)
  const shoulderL = useRef<THREE.Object3D | null>(null)
  const shoulderR = useRef<THREE.Object3D | null>(null)
  const elbowL = useRef<THREE.Object3D | null>(null)
  const elbowR = useRef<THREE.Object3D | null>(null)
  const waveRemaining = useRef(0)
  const bornAt = useRef<number | null>(null)
  const greetTimer = useRef<number | null>(null)
  const [hovered, setHovered] = useState(false)
  const [greeting, setGreeting] = useState(false)

  const reducedMotion = useHeroStore((state) => state.reducedMotion)
  const paused = useHeroStore((state) => state.paused)
  const mode = useHeroStore((state) => state.mode)

  const prepared = useMemo(() => {
    const clone = scene.clone(true)
    clone.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      object.castShadow = true
      object.receiveShadow = true
      if (Array.isArray(object.material)) {
        object.material = object.material.map((material) => {
          const copy = material.clone()
          tintMaterial(copy, palette)
          return copy
        })
      } else {
        const copy = object.material.clone()
        tintMaterial(copy, palette)
        object.material = copy
      }
    })
    return clone
  }, [scene, palette])

  useLayoutEffect(() => {
    head.current = prepared.getObjectByName('Head') ?? null
    shoulderL.current = prepared.getObjectByName('ShoulderL') ?? null
    shoulderR.current = prepared.getObjectByName('ShoulderR') ?? null
    elbowL.current = prepared.getObjectByName('ElbowL') ?? null
    elbowR.current = prepared.getObjectByName('ElbowR') ?? null
  }, [prepared])

  const { actions } = useAnimations(animations as never, root)

  useEffect(() => {
    const action = actions.Sitting ?? actions.sitting ?? Object.values(actions)[0]
    if (!action) return
    action.reset().fadeIn(0.35).play()
    return () => {
      action.fadeOut(0.25)
    }
  }, [actions])

  useEffect(() => {
    const action = actions.Sitting ?? actions.sitting
    if (action) action.paused = reducedMotion
  }, [actions, reducedMotion])

  useEffect(
    () => () => {
      if (greetTimer.current !== null) window.clearTimeout(greetTimer.current)
      document.body.style.cursor = ''
    },
    [],
  )

  const triggerWave = () => {
    if (reducedMotion || mode === 'walk') return
    waveRemaining.current = 2.0
    setGreeting(true)
    if (greetTimer.current !== null) window.clearTimeout(greetTimer.current)
    greetTimer.current = window.setTimeout(() => setGreeting(false), 2000)
  }

  useFrame((state, delta) => {
    if (paused || !root.current) return
    const t = state.clock.elapsedTime
    if (bornAt.current === null) bornAt.current = t
    const bornK = Math.min(1, (t - bornAt.current) * 2.2)
    const bornEase = 1 - Math.pow(1 - bornK, 3)
    root.current.scale.setScalar(0.85 + 0.15 * bornEase)

    const waving = !reducedMotion && waveRemaining.current > 0
    if (waveRemaining.current > 0) {
      waveRemaining.current = Math.max(0, waveRemaining.current - delta)
    }

    const phase = seatIndex === 0 ? 0 : 0.5
    // Siklus makan (~4,5 dtk, bergantian antar teman duduk): garpu terangkat
    // ke mulut pada jendela 10–55% siklus. Sebelum makanan datang: mengobrol.
    let lift = 0
    if (foodArrived && !reducedMotion) {
      const cycle = (((t * 0.22 + phase) % 1) + 1) % 1
      if (cycle > 0.1 && cycle < 0.55) {
        lift = Math.pow(Math.sin(((cycle - 0.1) / 0.45) * Math.PI), 1.5)
      }
    }
    const nod =
      !foodArrived && !reducedMotion
        ? Math.max(0, Math.sin(t * 0.9 + phase * 6)) * 0.06
        : 0

    if (shoulderR.current && elbowR.current) {
      if (waving) {
        shoulderR.current.rotation.z = THREE.MathUtils.lerp(
          shoulderR.current.rotation.z,
          -2.35 + Math.sin(t * 11) * 0.22,
          0.14,
        )
        shoulderR.current.rotation.x = THREE.MathUtils.lerp(
          shoulderR.current.rotation.x,
          -0.2,
          0.14,
        )
        elbowR.current.rotation.z = THREE.MathUtils.lerp(
          elbowR.current.rotation.z,
          -0.85 + Math.sin(t * 11 + 0.5) * 0.35,
          0.14,
        )
        elbowR.current.rotation.x = THREE.MathUtils.lerp(
          elbowR.current.rotation.x,
          -0.2,
          0.14,
        )
      } else {
        shoulderR.current.rotation.x = THREE.MathUtils.lerp(
          shoulderR.current.rotation.x,
          -0.5 - lift * 0.3,
          0.16,
        )
        shoulderR.current.rotation.z = THREE.MathUtils.lerp(
          shoulderR.current.rotation.z,
          -0.12,
          0.16,
        )
        elbowR.current.rotation.x = THREE.MathUtils.lerp(
          elbowR.current.rotation.x,
          -0.85 - lift * 1.05,
          0.2,
        )
        elbowR.current.rotation.z = THREE.MathUtils.lerp(
          elbowR.current.rotation.z,
          0,
          0.16,
        )
      }
    }

    if (shoulderL.current && elbowL.current) {
      const gesture =
        !foodArrived && !reducedMotion ? Math.sin(t * 1.7 + phase * 6) * 0.05 : 0
      shoulderL.current.rotation.x = THREE.MathUtils.lerp(
        shoulderL.current.rotation.x,
        -0.5,
        0.12,
      )
      elbowL.current.rotation.x = THREE.MathUtils.lerp(
        elbowL.current.rotation.x,
        -0.85 + gesture,
        0.12,
      )
    }

    if (head.current) {
      const follow = !reducedMotion && mode !== 'walk'
      const pointerYaw = follow
        ? THREE.MathUtils.clamp(state.pointer.x * 0.5, -0.45, 0.45) * 0.5
        : 0
      const wander = reducedMotion ? 0 : Math.sin(t * 0.45 + phase * 9) * 0.14 * (1 - lift)
      head.current.rotation.y = THREE.MathUtils.lerp(
        head.current.rotation.y,
        pointerYaw + wander,
        0.08,
      )
      head.current.rotation.x = THREE.MathUtils.lerp(
        head.current.rotation.x,
        0.14 + lift * 0.18 + nod,
        0.08,
      )
    }
  }, 1)

  // Root duduk di kursi: panggul (node Hips y=0,92 pada model) turun ke dudukan.
  const seatTop = CAFE_LAYOUT.standards.chairSeatHeight
  const rootY = seatTop + 0.02 - 0.92
  const tableTopY = CAFE_LAYOUT.standards.tableHeight

  // Arah dari pusat meja ke kursi ini (untuk menaruh cangkir/piring di depan orangnya).
  const toChairX = chair.position[0] - table.position[0]
  const toChairZ = chair.position[2] - table.position[2]
  const len = Math.hypot(toChairX, toChairZ) || 1
  const fwdX = toChairX / len
  const fwdZ = toChairZ / len
  const perpX = -fwdZ
  const perpZ = fwdX
  const lateral = seatIndex === 0 ? 0.17 : -0.17
  const cupPos: [number, number, number] = [
    table.position[0] + fwdX * 0.2 + perpX * lateral,
    tableTopY + 0.025,
    table.position[2] + fwdZ * 0.2 + perpZ * lateral,
  ]
  const platePos: [number, number, number] = [
    table.position[0] + fwdX * 0.3,
    tableTopY + 0.008,
    table.position[2] + fwdZ * 0.3,
  ]

  return (
    <>
      <group ref={root} position={[chair.position[0], rootY, chair.position[2]]} rotation={chair.rotation}>
        <primitive object={prepared} />
        <mesh
          position={[0, 1.2, 0.12]}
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
          <capsuleGeometry args={[0.34, 0.75, 4, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {(hovered || greeting) && !reducedMotion ? (
          <Html position={[0, 2.0, 0]} center distanceFactor={10} zIndexRange={[20, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-full border border-accent-primary/40 bg-bg-surface/95 px-3 py-1 text-[11px] font-semibold text-text-primary shadow-dropdown">
              {greeting
                ? 'Halo! Selamat menikmati 🍽️'
                : `Meja ${dineflowTableNumber ?? table.id.slice(-2)} · Pesanan lunas — klik untuk menyapa`}
            </div>
          </Html>
        ) : null}
      </group>

      {/* Cangkir di depan pelanggan (selalu ada saat duduk). */}
      <group position={cupPos}>
        <mesh receiveShadow>
          <cylinderGeometry args={[0.034, 0.028, 0.05, 12]} />
          <meshStandardMaterial color="#F3E9DC" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.026, 0]}>
          <cylinderGeometry args={[0.029, 0.029, 0.006, 12]} />
          <meshStandardMaterial color="#3A2116" roughness={0.35} />
        </mesh>
      </group>

      {/* Piring hidangan muncul setelah makanan diantar dapur. */}
      {foodArrived ? (
        <group position={platePos}>
          <mesh receiveShadow>
            <cylinderGeometry args={[0.105, 0.08, 0.016, 18]} />
            <meshStandardMaterial color="#EDE7DD" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.028, 0]} scale={[1, 0.55, 1]}>
            <sphereGeometry args={[0.055, 10, 7]} />
            <meshStandardMaterial color="#D79A54" roughness={0.65} />
          </mesh>
        </group>
      ) : null}
    </>
  )
}

/** Pasangan pelanggan duduk di meja pesanan sesi ini (maks. 2 orang berhadapan). */
export function SeatedCustomers() {
  const activeOrder = useOrderStore((state) => state.activeOrder)
  const orderNumber = activeOrder?.orderNumber
  const { scene, animations } = useGLTF('/models/customer.glb')
  const checkedOrder = useRef<string | null>(null)

  // Validasi sekali saat komponen terpasang: pesanan tersimpan dari sesi
  // sebelumnya dicek ulang ke DineFlow; gagal jaringan tidak menghapusnya.
  useEffect(() => {
    if (!orderNumber || checkedOrder.current === orderNumber) return
    checkedOrder.current = orderNumber
    void fetchOrderStatus(orderNumber)
      .then((status) => {
        const state = useOrderStore.getState()
        if (state.activeOrder?.orderNumber !== orderNumber) return
        if (status.status === 'expired' || status.status === 'failed') {
          state.clearActiveOrder()
        } else {
          state.updateActiveOrder({
            paymentStatus: status.status,
            kitchenStatus: deriveActiveKitchenStage(status),
            orderStatus: status.orderStatus,
            updatedAt: Date.now(),
          })
        }
      })
      .catch(() => {})
  }, [orderNumber])

  if (!isSeatedOrder(activeOrder) || !activeOrder) return null
  const table = getTableById(activeOrder.tableId)
  if (!table) return null
  const seats = oppositeSeatPair(activeOrder.tableId)
  if (seats.length === 0) return null

  const foodArrived =
    activeOrder.kitchenStatus === 'diantar' || activeOrder.kitchenStatus === 'selesai'

  return (
    <>
      {seats.map((chair, index) => (
        <SeatedCustomer
          key={`${activeOrder.orderNumber}-${chair.id}`}
          chair={chair}
          table={table}
          seatIndex={index}
          palette={PALETTES[index % PALETTES.length]}
          foodArrived={foodArrived}
          dineflowTableNumber={activeOrder.dineflowTableNumber}
          scene={scene}
          animations={animations}
        />
      ))}
    </>
  )
}
