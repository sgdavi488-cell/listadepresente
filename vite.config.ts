import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// O GitHub Pages publica este repositório em /listadepresente/,
// enquanto hospedagens como Vercel servem o site na raiz do domínio.
export default defineConfig({
  base: process.env.GITHUB_ACTIONS === 'true' ? '/listadepresente/' : '/',
  plugins: [react()],
})
