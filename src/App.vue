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
const menuAbierto = ref(false)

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

</script>

<template>
  <div class="min-h-screen">
    <header class="sticky top-0 z-20 border-b border-borde bg-superficie/90 backdrop-blur">
      <div class="relative mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
        <RouterLink to="/" class="flex min-w-0 items-center gap-2 font-titulo text-lg font-bold text-texto">
          <img :src="`${base}icono-192.png`" width="28" height="28" alt="" class="size-7 shrink-0 rounded-lg shadow-sm" />
          <span class="truncate">Playgamic</span>
        </RouterLink>

        <nav v-if="listo" class="ml-auto flex items-center gap-1.5 sm:gap-2">
          <RouterLink
            to="/"
            class="boton-suave shrink-0 px-3 py-1.5 text-sm"
            active-class="boton-activo"
          >Buscar Partida</RouterLink>
          <RouterLink
            to="/crear"
            class="boton-suave shrink-0 px-3 py-1.5 text-sm"
            active-class="boton-activo"
          >Crear partida</RouterLink>
          <button
            type="button"
            class="rounded-lg border border-borde bg-superficie-2 p-2 text-texto hover:border-acento"
            :aria-label="'Menú'"
            aria-haspopup="true"
            :aria-expanded="menuAbierto"
            @click="menuAbierto = !menuAbierto"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </nav>
        <nav v-else class="ml-auto flex items-center gap-2">
          <RouterLink to="/conectar" class="boton-suave shrink-0 px-3 py-1.5 text-sm">Conectar</RouterLink>
          <button
            type="button"
            class="rounded-lg border border-borde bg-superficie-2 p-2 text-texto hover:border-acento"
            aria-label="Menú"
            aria-haspopup="true"
            :aria-expanded="menuAbierto"
            @click="menuAbierto = !menuAbierto"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </nav>

        <template v-if="menuAbierto">
          <div class="fixed inset-0 z-20" aria-hidden="true" @click="menuAbierto = false"></div>
          <div class="absolute right-4 top-full z-30 mt-1 w-52 rounded-caja border border-borde bg-superficie p-2 shadow-lg">
            <template v-if="listo">
              <RouterLink
                to="/perfil"
                class="flex w-full items-center rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              >Perfil</RouterLink>
              <RouterLink
                to="/ajustes"
                class="flex w-full items-center rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              >Ajustes</RouterLink>
              <div class="my-1 border-t border-borde"></div>
            </template>
            <button
              type="button"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-texto hover:bg-superficie-2"
              @click="cambiarTema(); menuAbierto = false"
            >
              <svg v-if="tema === 'dark'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
              <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
              {{ tema === 'dark' ? 'Tema claro' : 'Tema oscuro' }}
            </button>
          </div>
        </template>
      </div>
    </header>

    <main class="mx-auto max-w-3xl px-4 py-5">
      <RouterView />
    </main>

    <footer class="mx-auto flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-8 text-xs text-tenue">
      <span>Playgamic v0.22.1 Beta · software libre (AGPL-3.0)</span>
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
