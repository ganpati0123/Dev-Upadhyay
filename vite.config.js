import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5000,
    allowedHosts: true
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          'three-core':     ['three'],
          'react-three':    ['@react-three/fiber', '@react-three/drei'],
          'react-vendor':   ['react', 'react-dom'],
        }
      }
    }
  }
})
