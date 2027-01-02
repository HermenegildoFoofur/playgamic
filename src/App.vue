<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { configurado, rs, activarCuenta } from './rs.js'
import { miniaturaAvatar } from './avatar.js'
import { tarjetaDe } from './publico.js'
import { presetPorId } from './avatares.js'
import { estado } from './estado.js'
import { leerPerfilUbicaciones } from './ubicaciones.js'
import { registrarUsuario, migrarIndicePropio } from './partidas.js'
import { asegurarIdentidad } from './claves.js'
import { cargarPrivadas, cargarInvitaciones } from './privadas.js'
import { cargarSiguiendo } from './siguiendo.js'
import { avisos, iniciarAvisos, revisarAvisos, refrescarAvisosCuenta, pedirPermisoNotificaciones, refrescarPermisoNotificaciones, marcarAvisoVisto, marcarRutaVista } from './avisos.js'
import imgBuscar from './assets/buscar-partida.svg'
import imgCrear from './assets/crear-partida.svg'
import imgRegistrar from './assets/registrar-jugada.svg'
import iconoComunidad from './assets/iconos/comunidad.svg?raw'
import iconoPerfil from './assets/iconos/perfil.svg?raw'
import iconoLogros from './assets/iconos/logros.svg?raw'
import iconoMenu from './assets/iconos/menu.svg?raw'
import iconoAvisos from './assets/iconos/avisos.svg?raw'
import iconoPartidas from './assets/iconos/partidas.svg?raw'
import iconoCrear from './assets/iconos/crear.svg?raw'
import iconoAjustes from './assets/iconos/ajustes.svg?raw'
import iconoInstalar from './assets/iconos/instalar.svg?raw'
import iconoAcerca from './assets/iconos/acerca.svg?raw'
import iconoTemaClaro from './assets/iconos/tema-claro.svg?raw'
import iconoTemaOscuro from './assets/iconos/tema-oscuro.svg?raw'
import iconoSinColor from './assets/iconos/sin-color.svg?raw'
const iconoCambiar = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M8 21H3v-5"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>'
import { IDIOMAS, idioma, cambiarIdioma, idiomaElegido } from './i18n.js'
import { misPuntos, refrescarMisPuntos } from './gamificacion.js'
import { puedeEscribirConfig } from './configServidor.js'

const { t } = useI18n()
const base = import.meta.env.BASE_URL
const version = '0.36.100'
const listo = computed(() => configurado())
const puedeAdmin = computed(() => puedeEscribirConfig())
const iconoAdmin = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>'
const tema = ref(document.documentElement.getAttribute('data-theme') || 'light')
const sinColor = ref(document.documentElement.getAttribute('data-sin-color') === '1')
const pasoIdioma = ref(idiomaElegido() ? '' : 'elegir')
const idiomaElegidoTmp = ref(idioma.value)

function elegirIdioma(codigo) {
  idiomaElegidoTmp.value = codigo
  cambiarIdioma(codigo)
}

function confirmarIdioma() {
  cambiarIdioma(idiomaElegidoTmp.value)
  pasoIdioma.value = 'info'
}

function cerrarIdioma() {
  pasoIdioma.value = ''
}
const menuAbierto = ref(false)
const avatarSrc = ref('')
const avatarPresetSrc = ref('')
const avatarFondoColor = ref('')
const toast = ref(null)
const instalacion = ref(null)
const puedeInstalar = ref(false)
const route = useRoute()
const router = useRouter()
router.afterEach((to) => {
  marcarRutaVista(to.fullPath)
  if (['perfil', 'logros', 'historial-jugador', 'historial-jugada'].includes(to.name)) refrescarMisPuntos()
})
const avisosAbiertos = ref(false)
const soportaNotificaciones = computed(() => typeof Notification !== 'undefined')
const puedeNotificar = computed(() => soportaNotificaciones.value && avisos.permiso !== 'granted' && avisos.permiso !== 'denied' && avisos.permiso !== 'no')
const listaAvisos = computed(() => [...avisos.todos].slice(0, 5))

function irABuscar() {
  if (route.path === '/') {
    document.querySelector('[data-caja-buscar]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  } else {
    router.push('/')
  }
}

function alternarAvisos() {
  avisosAbiertos.value = !avisosAbiertos.value
  menuAbierto.value = false
  if (avisosAbiertos.value) revisarAvisos()
}

async function abrirAviso(a) {
  avisosAbiertos.value = false
  if (!a) return
  if (a.cuenta && a.cuenta !== String(rs.cuentaActiva || '').toLowerCase()) {
    activarCuenta(a.cuenta)
    await refrescarAvisosCuenta()
  }
  marcarAvisoVisto(a)
  if (a.ruta) router.push(a.ruta)
}

async function activarNotificaciones() {
  await pedirPermisoNotificaciones()
}

function cambiarTema() {
  tema.value = tema.value === 'dark' ? 'light' : 'dark'
  document.documentElement.setAttribute('data-theme', tema.value)
  if (sinColor.value) document.documentElement.setAttribute('data-sin-color', '1')
  try {
    localStorage.setItem('playgamic:tema', tema.value)
  } catch (e) { /* sin almacenamiento, da igual */ }
}

function alternarSinColor() {
  sinColor.value = !sinColor.value
  if (sinColor.value) document.documentElement.setAttribute('data-sin-color', '1')
  else document.documentElement.removeAttribute('data-sin-color')
  try {
    localStorage.setItem('playgamic:sin-color', sinColor.value ? '1' : '0')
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

async function cargarAvatar() {
  if (!configurado()) {
    avatarSrc.value = ''
    avatarPresetSrc.value = ''
    avatarFondoColor.value = ''
    return
  }
  try {
    const url = await miniaturaAvatar(64)
    if (url) {
      avatarSrc.value = url
      avatarPresetSrc.value = ''
      avatarFondoColor.value = ''
      return
    }
  } catch (e) { /* sin imagen */ }
  avatarSrc.value = ''
  try {
    const tarjeta = await tarjetaDe(rs.almacenes.usuario?.direccion)
    const preset = tarjeta && tarjeta.avatarPreset ? presetPorId(tarjeta.avatarPreset) : null
    if (preset) {
      avatarPresetSrc.value = preset.src
      avatarFondoColor.value = tarjeta.avatarFondo || preset.color
      return
    }
  } catch (e) { /* sin tarjeta */ }
  avatarPresetSrc.value = ''
  avatarFondoColor.value = ''
}
let temporizadorToast = null
function mostrarToast(mensaje) {
  toast.value = mensaje
  if (temporizadorToast) clearTimeout(temporizadorToast)
  temporizadorToast = setTimeout(() => { toast.value = null }, 2800)
}
watch(() => [rs.cuentaActiva, listo.value], () => {
  cargarAvatar()
  if (configurado()) refrescarAvisosCuenta()
})

onMounted(() => {
  // Si se abre desde una notificación del sistema de otra cuenta, cambia a ella.
  try {
    const u = new URL(location.href)
    const c = String(u.searchParams.get('cuenta') || '').trim().toLowerCase()
    if (c && c !== String(rs.cuentaActiva || '').toLowerCase()) activarCuenta(c)
    if (c) {
      u.searchParams.delete('cuenta')
      history.replaceState(null, '', u.pathname + u.search + u.hash)
    }
  } catch (e) { /* sin cuenta en la URL */ }
  window.addEventListener('playgamic:avatar', () => cargarAvatar())
  window.addEventListener('playgamic:toast', (e) => { if (e.detail) mostrarToast(String(e.detail)) })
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
    asegurarIdentidad().then(() => revisarAvisos()).catch(() => {})
    cargarPrivadas()
    cargarInvitaciones()
    cargarSiguiendo().catch(() => {})
    iniciarAvisos()
    refrescarMisPuntos()
  }
  cargarAvatar()
  window.addEventListener('playgamic:datos', () => refrescarMisPuntos())
  window.addEventListener('playgamic:ir', async (e) => {
    avisosAbiertos.value = false
    const c = String(e.detail?.cuenta || '').toLowerCase()
    if (c && c !== String(rs.cuentaActiva || '').toLowerCase()) {
      activarCuenta(c)
      await refrescarAvisosCuenta()
    }
    if (e.detail?.ruta) router.push(e.detail.ruta)
  })
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', async (e) => {
      if (e.data?.tipo === 'playgamic:ir' && e.data.ruta) {
        avisosAbiertos.value = false
        const c = String(e.data.cuenta || '').toLowerCase()
        if (c && c !== String(rs.cuentaActiva || '').toLowerCase()) {
          activarCuenta(c)
          await refrescarAvisosCuenta()
        }
        router.push(e.data.ruta)
      }
    })
  }
})

</script>

<template>
  <div class="flex min-h-screen flex-col" style="min-height: 100dvh">
    <div
      v-if="pasoIdioma"
      class="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      :aria-label="$t('i18n.elegirTitulo')"
    >
      <div class="caja w-full max-w-sm shadow-xl">
        <template v-if="pasoIdioma === 'elegir'">
          <h2 class="text-lg font-bold">{{ $t('i18n.elegirTitulo') }}</h2>
          <p class="ayuda mt-1">{{ $t('i18n.elegirTexto') }}</p>
          <div class="mt-3 grid gap-2">
            <button
              v-for="i in IDIOMAS"
              :key="i.codigo"
              type="button"
              class="flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-sm transition"
              :class="i.codigo === idioma ? 'border-acento bg-acento/10 font-semibold text-acento' : 'border-borde bg-superficie-2 text-texto hover:border-acento'"
              :aria-pressed="i.codigo === idioma"
              @click="elegirIdioma(i.codigo)"
            >
              <span>{{ i.nombre }}</span>
              <i v-if="i.codigo === idioma" class="fa-solid fa-circle-check" aria-hidden="true"></i>
            </button>
          </div>
          <button type="button" class="boton-principal mt-4 w-full cursor-pointer" @click="confirmarIdioma">
            {{ $t('i18n.continuar') }}
          </button>
        </template>
        <template v-else>
          <h2 class="flex items-center gap-2 text-lg font-bold">
            <i class="fa-solid fa-circle-check text-exito" aria-hidden="true"></i>
            {{ $t('i18n.idiomaGuardado') }}
          </h2>
          <p class="mt-2 text-sm text-texto">{{ $t('i18n.cambiarEnAjustes') }}</p>
          <button type="button" class="boton-principal mt-4 w-full cursor-pointer" @click="cerrarIdioma">
            {{ $t('i18n.entendido') }}
          </button>
        </template>
      </div>
    </div>

    <header class="cabecera sticky top-0 z-20 border-b border-borde">
      <div class="relative mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
        <RouterLink to="/" class="flex min-w-0 items-center gap-2 font-titulo text-base font-bold text-texto sm:text-lg">
          <img :src="`${base}icono-192.png`" width="28" height="28" alt="" class="size-7 shrink-0 rounded-lg shadow-sm" />
          <span>Playgamic</span>
        </RouterLink>

        <div class="ml-auto flex items-center gap-1 sm:gap-2">
          <RouterLink
            v-if="listo"
            to="/comunidad"
            class="boton-cabecera flex size-9 shrink-0 items-center justify-center rounded-full border border-emerald-300/40 bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-sm transition hover:brightness-110 sm:size-10"
            :aria-label="$t('Comunidad')"
            :title="$t('Comunidad')"
          >
            <span class="icono-header" v-html="iconoComunidad"></span>
          </RouterLink>
          <RouterLink
            v-if="listo"
            to="/logros"
            class="boton-cabecera relative flex size-9 shrink-0 items-center justify-center rounded-full border border-amber-200/50 bg-gradient-to-br from-amber-300 to-orange-500 text-white shadow-sm transition hover:brightness-110 sm:size-10"
            :aria-label="$t('Logros')"
            :title="$t('Logros')"
          >
            <span class="icono-header" v-html="iconoLogros"></span>
            <span
              v-if="misPuntos.cargado"
              class="puntos-cabecera absolute -right-1 -top-1 min-w-4 rounded-full bg-white px-1 text-center text-[9px] font-bold leading-4 text-orange-700 shadow-sm"
              aria-hidden="true"
            >{{ misPuntos.valor > 999 ? '999+' : misPuntos.valor }}</span>
          </RouterLink>
          <RouterLink
            v-if="listo"
            to="/perfil"
            class="boton-cabecera flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-violet-300/40 text-white shadow-sm transition hover:brightness-110 sm:size-10"
            :class="avatarFondoColor ? null : 'bg-gradient-to-br from-violet-400 to-fuchsia-600'"
            :style="avatarFondoColor ? { backgroundColor: avatarFondoColor } : null"
            :aria-label="$t('Tu perfil')"
            :title="$t('Tu perfil')"
          >
            <img v-if="avatarSrc" :src="avatarSrc" alt="" class="size-full rounded-full object-cover" aria-hidden="true" />
            <img v-else-if="avatarPresetSrc" :src="avatarPresetSrc" alt="" class="size-full object-cover" aria-hidden="true" />
            <span v-else class="icono-header" v-html="iconoPerfil"></span>
          </RouterLink>
          <button
            type="button"
            class="boton-cabecera flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie-2 text-texto hover:border-acento sm:size-10"
            :aria-label="$t('Menú')"
            aria-haspopup="true"
            :aria-expanded="menuAbierto"
            @click="menuAbierto = !menuAbierto; avisosAbiertos = false"
          >
            <span class="icono-header" v-html="iconoMenu"></span>
          </button>
          <button
            v-if="listo"
            type="button"
            class="boton-cabecera boton-avisos relative flex size-9 shrink-0 items-center justify-center rounded-full border border-acento bg-acento text-white shadow-sm transition hover:brightness-110 sm:size-10"
            :aria-label="$t('Notificaciones')"
            aria-haspopup="true"
            :aria-expanded="avisosAbiertos"
            @click="alternarAvisos"
          >
            <span class="icono-header" v-html="iconoAvisos"></span>
            <span
              v-if="avisos.total"
              class="aviso-badge"
            >{{ avisos.total > 9 ? '9+' : avisos.total }}</span>
          </button>
        </div>

        <template v-if="avisosAbiertos">
          <div class="fixed inset-0 z-20" aria-hidden="true" @click="avisosAbiertos = false"></div>
          <div
            class="avisos-panel absolute right-4 top-full z-50 mt-1 w-80 max-w-[calc(100vw-2rem)] rounded-caja border border-borde bg-superficie p-2 shadow-lg"
            role="dialog"
            :aria-label="$t('Notificaciones')"
          >
            <div class="avisos-cabecera flex items-center gap-2">
              <span class="text-sm font-bold text-white">{{ $t('Notificaciones') }}</span>
            </div>
            <p v-if="!listaAvisos.length" class="px-2 py-2 text-sm text-tenue">{{ $t('No tienes notificaciones.') }}</p>
            <ul v-else class="max-h-80 overflow-y-auto">
              <li v-for="a in listaAvisos" :key="a.idGlobal || a.id || a.clave">
                <button
                  type="button"
                  class="flex w-full flex-col rounded-lg px-2 py-2 text-left hover:bg-superficie-2"
                  @click="abrirAviso(a)"
                >
                  <span class="flex items-center justify-between gap-2 text-sm font-semibold text-texto">
                    <span class="min-w-0 truncate">
                      {{ a.tipo === 'evento' ? a.texto : (a.tipo === 'dm' ? $t('Mensaje de {nombre}', { nombre: a.nombre }) : (a.tipo === 'invitacion' ? $t('avisos.invitacionDe', { nombre: a.nombre }) : (a.tipo === 'grupo-alta' ? $t('avisosTeHaAnadidoAlGrupo', { titulo: a.titulo }) : (a.tipo === 'grupo-invitacion' ? $t('avisosTeHaInvitadoAlGrupo', { nombre: a.nombre, titulo: a.titulo }) : $t('{nombre} en {titulo}', { nombre: a.nombre, titulo: a.titulo }))))) }}
                    </span>
                    <span v-if="!a.leido" class="pastilla-mal shrink-0">{{ a.noLeidos || 1 }}</span>
                  </span>
                  <span class="line-clamp-2 text-xs text-tenue">{{ a.tipo === 'evento' ? a.titulo : (a.tipo === 'grupo-alta' ? a.nombre : a.texto) }}</span>
                </button>
              </li>
            </ul>
            <div class="mt-1 border-t border-borde pt-1">
              <RouterLink
                to="/notificaciones"
                class="avisos-enlace-azul flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-semibold hover:bg-superficie-2"
                @click="avisosAbiertos = false"
              ><i class="fa-solid fa-list-ul" aria-hidden="true"></i> {{ $t('Ver todas las notificaciones') }}</RouterLink>
            </div>
            <div class="mt-1 border-t border-borde pt-2">
              <template v-if="!soportaNotificaciones">
                <p class="px-2 py-1 text-xs text-tenue">
                  {{ $t('Este navegador no permite notificaciones del navegador. En iPhone, instálala primero en la pantalla de inicio.') }}
                </p>
              </template>
              <template v-else>
                <button
                  v-if="puedeNotificar"
                  type="button"
                  class="flex w-full items-center rounded-lg px-2 py-2 text-left text-sm text-texto hover:bg-superficie-2"
                  @click="activarNotificaciones"
                ><i class="fa-solid fa-bell" aria-hidden="true"></i> {{ $t('Activar notificaciones') }}</button>
                <p v-else-if="avisos.permiso === 'granted'" class="px-2 py-1 text-xs text-exito">
                  <i class="fa-solid fa-circle-check" aria-hidden="true"></i> {{ $t('Notificaciones activadas') }}
                </p>
                <p v-else-if="avisos.permiso === 'denied'" class="px-2 py-1 text-xs text-peligro">
                  <i class="fa-solid fa-ban" aria-hidden="true"></i> {{ $t('Notificaciones bloqueadas por el navegador. Pulsa el icono del candado o de ajustes junto a la dirección → Permisos → Notificaciones → Permitir.') }}
                </p>
                <p v-else class="px-2 py-1 text-xs text-tenue">
                  {{ $t('Permiso de notificaciones: {permiso}', { permiso: avisos.permiso }) }}
                </p>
              </template>
            </div>
          </div>
        </template>

        <template v-if="menuAbierto">
          <div class="fixed inset-0 z-20" aria-hidden="true" @click="menuAbierto = false"></div>
          <div class="absolute right-4 top-full z-50 mt-1 w-52 rounded-caja border border-borde bg-superficie p-2 shadow-lg">
            <button
              type="button"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-texto hover:bg-superficie-2"
              @click="cambiarTema(); menuAbierto = false"
            ><span class="icono-menu" v-html="tema === 'dark' ? iconoTemaClaro : iconoTemaOscuro"></span> {{ tema === 'dark' ? $t('Tema claro') : $t('Tema oscuro') }}</button>
            <button
              type="button"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-texto hover:bg-superficie-2"
              :aria-pressed="sinColor"
              @click="alternarSinColor(); menuAbierto = false"
            ><span class="icono-menu" v-html="iconoSinColor"></span> {{ $t('Modo sin color') }}<span v-if="sinColor" class="ml-auto text-xs font-semibold text-acento" aria-hidden="true">✓</span></button>
            <div v-if="listo" class="my-1 border-t border-borde"></div>
            <template v-if="listo">
              <RouterLink
                to="/conectar"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              ><span class="icono-menu" v-html="iconoCambiar"></span> {{ $t('Cambiar de usuario') }}</RouterLink>
              <button
                type="button"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-texto hover:bg-superficie-2"
                @click="irABuscar(); menuAbierto = false"
              ><span class="icono-menu" v-html="iconoPartidas"></span> {{ $t('Partidas') }}</button>
              <RouterLink
                to="/crear"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              ><span class="icono-menu" v-html="iconoCrear"></span> {{ $t('Crear partida') }}</RouterLink>
              <div class="my-1 border-t border-borde"></div>
              <RouterLink
                to="/perfil"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              ><span class="icono-menu" v-html="iconoPerfil"></span> {{ $t('Tu Perfil') }}</RouterLink>
              <RouterLink
                to="/comunidad"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              ><span class="icono-menu" v-html="iconoComunidad"></span> {{ $t('Comunidad') }}</RouterLink>
              <RouterLink
                to="/logros"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              ><span class="icono-menu" v-html="iconoLogros"></span> {{ $t('Logros') }}</RouterLink>
              <div class="my-1 border-t border-borde"></div>
              <RouterLink
                to="/ajustes"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              ><span class="icono-menu" v-html="iconoAjustes"></span> {{ $t('Ajustes') }}</RouterLink>
              <RouterLink
                v-if="puedeAdmin"
                to="/administracion"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
                active-class="boton-activo"
                @click="menuAbierto = false"
              ><span class="icono-menu" v-html="iconoAdmin"></span> {{ $t('Administración') }}</RouterLink>
            </template>
            <template v-if="puedeInstalar">
              <div class="my-1 border-t border-borde"></div>
              <button
                type="button"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-texto hover:bg-superficie-2"
                @click="instalarApp"
              ><span class="icono-menu" v-html="iconoInstalar"></span> {{ $t('Instalar app') }}</button>
            </template>
            <div class="my-1 border-t border-borde"></div>
            <RouterLink
              to="/acerca"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-texto hover:bg-superficie-2"
              active-class="boton-activo"
              @click="menuAbierto = false"
            ><span class="icono-menu" v-html="iconoAcerca"></span> {{ $t('Acerca de') }}</RouterLink>
          </div>
        </template>
      </div>
    </header>

    <!-- Botones grandes de las acciones principales en todas las páginas (no fijos: se van con la página) -->
    <div v-if="listo" class="mx-auto grid w-full max-w-3xl grid-cols-3 gap-2 px-4 pt-3 sm:gap-4">
      <button
        type="button"
        class="group relative flex h-28 cursor-pointer items-end overflow-hidden rounded-caja border text-left shadow-sm transition hover:border-acento hover:shadow-md active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento sm:h-36"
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
          {{ $t('Partidas') }}
        </span>
      </button>
      <RouterLink
        to="/crear"
        class="group relative flex h-28 cursor-pointer items-end overflow-hidden rounded-caja border bg-superficie text-left shadow-sm transition hover:border-acento hover:shadow-md active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento sm:h-36"
        :class="route.path === '/crear' ? 'border-acento' : 'border-borde'"
      >
        <img
          :src="imgCrear"
          alt=""
          class="absolute inset-0 size-full object-cover transition duration-300 group-hover:scale-105"
        />
        <span class="velo-boton absolute inset-0"></span>
        <span class="relative z-10 p-2.5 font-titulo text-base font-bold leading-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] sm:p-4 sm:text-2xl">
          {{ $t('Crear partida') }}
        </span>
      </RouterLink>
      <RouterLink
        to="/historial/nueva"
        class="group relative flex h-28 cursor-pointer items-end overflow-hidden rounded-caja border bg-superficie text-left shadow-sm transition hover:border-acento hover:shadow-md active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento sm:h-36"
        :class="route.path === '/historial/nueva' ? 'border-acento' : 'border-borde'"
      >
        <img
          :src="imgRegistrar"
          alt=""
          class="absolute inset-0 size-full object-cover transition duration-300 group-hover:scale-105"
        />
        <span class="velo-boton absolute inset-0"></span>
        <span class="relative z-10 p-2.5 font-titulo text-sm font-bold leading-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] sm:p-4 sm:text-xl">
          {{ $t('Registrar sesión de juego') }}
        </span>
      </RouterLink>
    </div>

    <main class="mx-auto w-full max-w-3xl flex-1 px-4 py-5">
      <RouterView />
    </main>

    <footer class="pie border-t border-borde">
      <div class="relative mx-auto flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-5 text-xs text-tenue">
        <span>{{ $t('pie.version', { version }) }}</span>
        <span aria-hidden="true">·</span>
        <a
          class="boton-enlace"
          href="https://github.com/HermenegildoFoofur/playgamic"
          target="_blank"
          rel="noopener noreferrer"
        >{{ $t('Código en GitHub') }}</a>
      </div>
    </footer>

    <div
      v-if="toast"
      role="status"
      class="fixed left-1/2 top-20 z-[130] -translate-x-1/2 rounded-full bg-acento px-4 py-2 text-sm font-semibold text-white shadow-lg"
    >{{ toast }}</div>
  </div>
</template>
