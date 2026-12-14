import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api diteruskan ke backend FastAPI (uvicorn di port 8000).
// fs.allow '..' supaya panel "Detail teknis" bisa menampilkan isi file di folder cypher/.
export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 2000 },
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:8000' },
    fs: { allow: ['..'] },
  },
})
