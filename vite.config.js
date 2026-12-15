import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// En GitHub Pages de proyecto la app vive en /<repo>/. Con dominio propio
// (playgamic.eines.net) se compila con BASE_PATH=/ .
export default defineConfig({
  base: process.env.BASE_PATH || '/playgamic/',
  plugins: [vue(), tailwindcss()],
})
