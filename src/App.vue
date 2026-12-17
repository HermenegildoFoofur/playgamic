<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { configurado, rs } from './rs.js'
import { estado } from './estado.js'
import { leerPerfilUbicaciones } from './ubicaciones.js'
import { registrarUsuario, migrarIndicePropio } from './partidas.js'
import { asegurarIdentidad } from './claves.js'
import { cargarPrivadas, cargarInvitaciones } from './privadas.js'
import imgBuscar from './assets/buscar-partida.svg'
import imgCrear from './assets/crear-partida.svg'

const base = import.meta.env.BASE_URL
const listo = computed(() => configurado())
const tema = ref(document.documentElement.getAttribute('data-theme') || 'light')
const menuAbierto = ref(false)
const instalacion = ref(null)
const puedeInstalar = ref(false)
const route = useRoute()
const router = useRouter()

function irABuscar() {
  if (route.path === '/') {
    document.querySelector('[data-caja-buscar]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  } else {
    router.push('/')
  }
}

function cambiarTema() {
  tema.value = tema.value === 'dark' ? 'light' : 'dark'
  document.documentElement.setAttribute('data-theme', tema.value)
  try {
    localStorage.setItem('playgamic:tema', tema.value)
  } catch (e) { /* sin almacenamiento, da igual */ }
}

function capturarInstalacion(e) {
  e.preventDefault()
  instalacion.value = e
  puedeInstalar.value = true
}
function alInstalar() {
  instalacion.value = null
  puedeInstalar.value = false
}
async function instalarApp() {
  if (!instalacion.value) return
  try {
    instalacion.value.prompt()
    await instalacion.value.userChoice.catch(() => null)
  } catch (e) { /* nada */ }
  instalacion.value = null
  puedeInstalar.value = false
  menuAbierto.value = false
}

onMounted(() => {
  window.addEventListener('beforeinstallprompt', capturarInstalacion)
  window.addEventListener('appinstalled', alInstalar)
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
    <header class="cabecera sticky top-0 z-20 border-b border-borde">
      <div class="relative mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
        <RouterLink to="/" class="flex min-w-0 items-center gap-2 font-titulo text-lg font-bold text-texto">
          <img :src="`${base}icono-192.png`" width="28" height="28" alt="" class="size-7 shrink-0 rounded-lg shadow-sm" />
          <span>Playgamic</span>
        </RouterLink>

        <button
          type="button"
          class="ml-auto rounded-lg border border-borde bg-superficie-2 p-2 text-texto hover:border-acento"
          aria-label="Menú"
          aria-haspopup="true"
          :aria-expanded="menuAbierto"
          @click="menuAbierto = !menuAbierto"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>

        <template v-if="menuAbierto">
          <div class="fixed inset-0 z-20" aria-hidden="true" @click="menuAbierto = false"></div>
          <div class="absolute right-4 top-full z-50 mt-1 w-52 rounded-caja border border-borde bg-superficie p-2 shadow-lg">
            <template v-if="listo">
              <button
                type="button"
                class="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-texto hover:bg-superficie-2"
                @click="irABuscar(); menuAbierto = false"
              >🔍 Buscar Partida</button>
              <RouterLink
                to="/crear"
                class="flex w-full items-center rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              >➕ Crear partida</RouterLink>
              <div class="my-1 border-t border-borde"></div>
              <RouterLink
                to="/perfil"
                class="flex w-full items-center rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              >👤 Tu Perfil</RouterLink>
              <RouterLink
                to="/ajustes"
                class="flex w-full items-center rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              >⚙️ Ajustes</RouterLink>
              <div class="my-1 border-t border-borde"></div>
            </template>
            <button
              v-if="puedeInstalar"
              type="button"
              class="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-texto hover:bg-superficie-2"
              @click="instalarApp"
            >📲 Instalar app</button>
            <button
              type="button"
              class="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-texto hover:bg-superficie-2"
              @click="cambiarTema(); menuAbierto = false"
            >{{ tema === 'dark' ? '☀️ Tema claro' : '🌙 Tema oscuro' }}</button>
          </div>
        </template>
      </div>
    </header>

    <!-- Botones grandes de las dos acciones principales (no fijos: se van con la página) -->
    <div v-if="listo" class="mx-auto grid max-w-3xl grid-cols-2 gap-3 px-4 pt-3 sm:gap-4">
      <button
        type="button"
        class="group relative flex h-28 items-end overflow-hidden rounded-caja border text-left shadow-sm transition hover:border-acento hover:shadow-md active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento sm:h-36"
        :class="route.path === '/' ? 'border-acento bg-superficie' : 'border-borde bg-superficie'"
        @click="irABuscar"
      >
        <img
          :src="imgBuscar"
          alt=""
          class="absolute inset-0 size-full object-cover transition duration-300 group-hover:scale-105"
        />
        <span class="velo-boton absolute inset-0"></span>
        <span class="relative z-10 p-2.5 font-titulo text-base font-bold leading-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] sm:p-4 sm:text-2xl">
          Buscar Partida
        </span>
      </button>
      <RouterLink
        to="/crear"
        class="group relative flex h-28 items-end overflow-hidden rounded-caja border bg-superficie text-left shadow-sm transition hover:border-acento hover:shadow-md active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento sm:h-36"
        :class="route.path === '/crear' ? 'border-acento' : 'border-borde'"
      >
        <img
          :src="imgCrear"
          alt=""
          class="absolute inset-0 size-full object-cover transition duration-300 group-hover:scale-105"
        />
        <span class="velo-boton absolute inset-0"></span>
        <span class="relative z-10 p-2.5 font-titulo text-base font-bold leading-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] sm:p-4 sm:text-2xl">
          Crear partida
        </span>
      </RouterLink>
    </div>

    <main class="mx-auto max-w-3xl px-4 py-5">
      <RouterView />
    </main>

    <footer class="pie mt-8 border-t border-borde">
      <div class="relative mx-auto flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-5 text-xs text-tenue">
        <span>Playgamic v0.27.3 Beta · software libre (AGPL-3.0)</span>
        <span aria-hidden="true">·</span>
        <a
          class="boton-enlace"
          href="https://github.com/HermenegildoFoofur/playgamic"
          target="_blank"
          rel="noopener"
        >Código en GitHub</a>
      </div>
    </footer>
  </div>
</template>
