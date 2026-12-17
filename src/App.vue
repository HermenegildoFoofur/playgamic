<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import { configurado, rs } from './rs.js'
import { estado } from './estado.js'
import { leerPerfilUbicaciones } from './ubicaciones.js'
import { registrarUsuario, migrarIndicePropio } from './partidas.js'
import { asegurarIdentidad } from './claves.js'
import { cargarPrivadas, cargarInvitaciones } from './privadas.js'

const base = import.meta.env.BASE_URL
const listo = computed(() => configurado())
const tema = ref(document.documentElement.getAttribute('data-theme') || 'light')

function cambiarTema() {
  tema.value = tema.value === 'dark' ? 'light' : 'dark'
  document.documentElement.setAttribute('data-theme', tema.value)
  try {
    localStorage.setItem('playgamic:tema', tema.value)
  } catch (e) { /* sin almacenamiento, da igual */ }
}

onMounted(() => {
  document.documentElement.setAttribute('data-theme', tema.value)
  // Al entrar, la persona queda dada de alta en el índice de usuarios del indexador.
  if (configurado()) {
    registrarUsuario(rs.almacenes.usuario?.direccion)
    migrarIndicePropio()
    // Último sitio usado para buscar partidas, guardado en el perfil privado.
    leerPerfilUbicaciones().then((perfil) => {
      if (perfil.ultima) {
        estado.ubicacion = { nombre: perfil.ultima.nombre, lat: perfil.ultima.lat, lng: perfil.ultima.lng }
      }
    }).catch(() => {})
    // Identidad (claves), partidas privadas e invitaciones.
    asegurarIdentidad().catch(() => {})
    cargarPrivadas()
    cargarInvitaciones()
  }
})

const secciones = [
  { a: '/', texto: 'Buscar Partida' },
  { a: '/crear', texto: 'Crear partida' },
  { a: '/perfil', texto: 'Perfil' },
  { a: '/ajustes', texto: 'Ajustes' },
]
</script>

<template>
  <div class="min-h-screen">
    <header class="sticky top-0 z-20 border-b border-borde bg-superficie/90 backdrop-blur">
      <div class="mx-auto flex max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <RouterLink to="/" class="flex items-center gap-2 font-titulo text-lg font-bold text-texto">
          <img :src="`${base}icono-192.png`" width="28" height="28" alt="" class="size-7 rounded-lg shadow-sm" />
          Playgamic
        </RouterLink>

        <button
          type="button"
          class="ml-auto rounded-lg border border-borde bg-superficie-2 p-2 text-texto hover:border-acento"
          :aria-label="tema === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'"
          @click="cambiarTema"
        >
          <svg v-if="tema === 'dark'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
          <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          </svg>
        </button>

        <nav v-if="listo" class="flex w-full gap-2 overflow-x-auto pb-0.5 sm:w-auto sm:overflow-visible">
          <RouterLink
            v-for="s in secciones"
            :key="s.a"
            :to="s.a"
            class="boton-suave shrink-0 px-3 py-1.5 text-sm"
            active-class="boton-activo"
          >{{ s.texto }}</RouterLink>
        </nav>
        <nav v-else class="flex w-full sm:w-auto">
          <RouterLink to="/conectar" class="boton-suave shrink-0 px-3 py-1.5 text-sm">Conectar</RouterLink>
        </nav>
      </div>
    </header>

    <main class="mx-auto max-w-3xl px-4 py-5">
      <RouterView />
    </main>

    <footer class="mx-auto flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-8 text-xs text-tenue">
      <span>Playgamic v0.20.2 Beta · software libre (AGPL-3.0)</span>
      <span aria-hidden="true">·</span>
      <a
        class="boton-enlace"
        href="https://github.com/HermenegildoFoofur/playgamic"
        target="_blank"
        rel="noopener"
      >Código en GitHub</a>
    </footer>
  </div>
</template>
