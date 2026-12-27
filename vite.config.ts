import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Konfigurasi Vite: React 19 + Tailwind 4.
// three.js tidak di-bundle di awal karena HeroScene3D dimuat dengan React.lazy().
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Peringatan ukuran chunk dinaikkan sedikit: chunk "three" memang besar
    // tetapi dimuat terpisah (lazy) setelah halaman pertama tampil.
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        // Pisahkan vendor berat agar chunk lazy tidak menjadi satu blob 1,2 MB
        // dan bisa di-cache terpisah dari kode aplikasi.
        codeSplitting: {
          groups: [
            { name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ },
            { name: 'drei', test: /[\\/]node_modules[\\/]@react-three[\\/]drei[\\/]/ },
            {
              name: 'postprocessing',
              test: /[\\/]node_modules[\\/](postprocessing|@react-three[\\/]postprocessing)[\\/]/,
            },
            { name: 'r3f', test: /[\\/]node_modules[\\/]@react-three[\\/]/ },
            { name: 'gsap', test: /[\\/]node_modules[\\/]gsap[\\/]/ },
          ],
        },
      },
    },
  },
})
