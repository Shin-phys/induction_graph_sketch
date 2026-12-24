import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages: https://shin-phys.github.io/induction_graph_sketch/
export default defineConfig({
  base: '/induction_graph_sketch/',
  plugins: [react(), tailwindcss()],
})
