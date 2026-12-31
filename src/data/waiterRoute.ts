/**
 * Rute Andi pelayan (SATU-SATU-NYA, berulang, tidak acak):
 * ambil pesanan di sisi timur kitchen island → lorong utama →
 * berhenti di sisi utara meja 02, 03, 04, 05 (deretan selatan) → kembali.
 *
 * `p` = titik [x, z] dalam meter. `d` = lama berhenti (detik);
 * 0 = hanya belokan. `f` = titik yang dihadapi saat berhenti.
 *
 * Titik-titik ini sudah diaudit terhadap layout GLB sekarang
 * (`cafe_hero.json`): kursi menempati ±0,86 m dari pusat meja, jadi
 * berhenti melayani di z = 1,35 (kursi utara meja selatan di z = 1,89)
 * dan berjalan di lorong utama z = -1…+1 / celah antar-meja.
 * Diuji di tests/unit/layout.test.ts.
 */
export interface WaiterWaypoint {
  p: [number, number]
  /** Lama berhenti di titik ini (detik). 0 = belokan saja. */
  d: number
  /** Titik [x, z] yang dihadapi saat berhenti (opsional). */
  f?: [number, number]
}

export const WAITER_ROUTE: WaiterWaypoint[] = [
  { p: [-6.55, -4.35], d: 2.0, f: [-8.3, -4.35] }, // ambil pesanan dari Chef Bima
  { p: [-6.35, -0.9], d: 0 },
  { p: [-4.15, 1.35], d: 2.2, f: [-4.0, 2.75] }, // meja 02
  { p: [-1.0, 0.2], d: 0 },
  { p: [-0.25, 1.35], d: 2.0, f: [-0.4, 2.75] }, // meja 03
  { p: [1.6, -0.1], d: 0 },
  { p: [3.05, 1.35], d: 2.0, f: [3.2, 2.75] }, // meja 04
  { p: [5.2, 0.4], d: 0 },
  { p: [6.65, 1.35], d: 2.0, f: [6.8, 2.75] }, // meja 05
  { p: [0, -0.5], d: 0 }, // pulang lewat lorong utama
  { p: [-5.8, -1.6], d: 0 }, // celah barat meja utara
]

/** Kecepatan jalan pelayan (satuan/detik). */
export const WAITER_SPEED = 1.5
