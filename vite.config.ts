import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// O GitHub Pages hospeda o projeto em um subdiretório com o nome do repositório.
export default defineConfig({
  base: '/listadepresente/',
  plugins: [react()],
})
