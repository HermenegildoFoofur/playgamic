<script setup>
import iconoPerfil from '../assets/iconos/perfil.svg?raw'
import { computed, onMounted, reactive, ref, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { estado } from '../estado.js'
import { rs } from '../rs.js'
import { bgg, cargarCredencial, buscar as buscarBgg, coleccion as coleccionBgg } from '../bgg.js'
import {
  leerJugador, guardarJugador, leerJuegos, guardarJuegos as guardarJuegosNube, leerAvatar, guardarAvatar, borrarAvatar,
  RUTA_AVATAR, olvidarTarjeta,
} from '../publico.js'
import { olvidarJugador, rutaPerfil } from '../jugadores.js'
import {
  AVATARES, FONDOS_AVATAR, FONDOS_PERFIL, FONDOS_IMAGEN_PERFIL, FONDO_PERFIL_DEFECTO, FONDO_IMAGEN_DEFECTO,
  presetPorId, claseFondoPerfil, claseDibujoPerfil, esFondoPerfilValido, esFondoImagenValido,
} from '../avatares.js'
import { registrarUsuario } from '../partidas.js'
import PartidasJugador from '../componentes/PartidasJugador.vue'
import HistorialJugadas from '../componentes/HistorialJugadas.vue'
import EstadisticasJugador from '../componentes/EstadisticasJugador.vue'
import AccionesJuego from '../componentes/AccionesJuego.vue'
import { buscarLugares } from '../lugares.js'
import {
  leerPerfilUbicaciones, guardarPerfilUbicaciones, nuevoIdUbicacion, claveLugar,
} from '../ubicaciones.js'

const { t } = useI18n()

const conectado = computed(() => Boolean(rs.almacenes.usuario?.token))
const rutaPerfilPropio = computed(() => rutaPerfil(String(rs.almacenes.usuario?.direccion || '')))

const cargando = ref(false)
const guardando = ref(false)
const editando = ref(false)
const error = ref('')
const aviso = ref('')

const perfil = reactive({ nombre: '', ciudad: '', avatar: null, avatarPreset: '', avatarFondo: '', fondoPerfil: FONDO_PERFIL_DEFECTO, fondoImagen: FONDO_IMAGEN_DEFECTO })
const tieneAvatar = ref(false)
const borrador = reactive({ nombre: '', ciudad: '' })
const avatarUrl = ref('')
const avatarNuevo = ref(null) // Blob recortado a 256×256 listo para subir
const avatarNuevoUrl = ref('')
const avatarPresetNuevo = ref('')
const avatarFondoNuevo = ref('')
const fondoPerfilNuevo = ref(FONDO_PERFIL_DEFECTO)
const fondoImagenNuevo = ref(FONDO_IMAGEN_DEFECTO)
const avatarEliminado = ref(false)

const previewAvatarUrl = computed(() => {
  if (avatarNuevoUrl.value) return avatarNuevoUrl.value
  const preset = presetPorId(avatarPresetNuevo.value)
  if (preset) return preset.src
  if (avatarEliminado.value) return ''
  return avatarUrl.value
})
const previewAvatarFondo = computed(() => avatarFondoNuevo.value || perfil.avatarFondo || '')
const previewInicial = computed(() => (borrador.nombre || perfil.nombre || '?').trim().charAt(0).toUpperCase())

const inicial = computed(() => (perfil.nombre || '').trim().charAt(0).toUpperCase() || '?')

// Juegos: se guardan en el almacén del usuario.
const juegos = reactive({ tengo: [], quieroJugar: [], noQuieroJugar: [] })
const juegosError = ref('')

// BGG: token en el almacén del servidor; búsqueda e importación desde el navegador.
const textoBgg = ref('')
const resultadosBgg = ref([])
const buscandoBgg = ref(false)
const buscado = ref(false)
const bggError = ref('')
const usuarioBgg = ref('')
const importandoBgg = ref(false)
const bggAviso = ref('')
const sincronizandoBgg = ref(false)
const syncMensaje = ref('')
const syncError = ref('')

function limpiarLista(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((j) => j && Number.isFinite(Number(j.id)) && Number(j.id) > 0 && typeof j.nombre === 'string')
    .map((j) => ({ id: Number(j.id), nombre: j.nombre, prioridad: Number(j.prioridad) || 0 }))
}

function ordenar(lista) {
  return [...lista].sort((a, b) => (b.prioridad || 0) - (a.prioridad || 0))
}

const tengoOrdenado = computed(() => ordenar(juegos.tengo))
const quieroOrdenado = computed(() => ordenar(juegos.quieroJugar))

async function mover(lista, id, dir) {
  const arr = ordenar(juegos[lista])
  const i = arr.findIndex((j) => j.id === id)
  const k = i + dir
  if (i < 0 || k < 0 || k >= arr.length) return
  ;[arr[i], arr[k]] = [arr[k], arr[i]]
  const n = arr.length
  juegos[lista] = arr.map((j, idx) => ({ ...j, prioridad: n - idx }))
  await guardarJuegos()
}

function tiene(lista, id) {
  return lista.some((j) => j.id === id)
}

const enQuiero = (id) => juegos.quieroJugar.some((j) => j.id === id)

// Poner un juego de "tengo" también en "quiero jugar" (o quitarlo de ahí).
async function alternarQuiero(juego) {
  const i = juegos.quieroJugar.findIndex((j) => j.id === juego.id)
  if (i >= 0) juegos.quieroJugar.splice(i, 1)
  else juegos.quieroJugar.push({ id: juego.id, nombre: juego.nombre, prioridad: 0 })
  await guardarJuegos()
}

async function guardarJuegos() {
  try {
    await guardarJuegosNube({
      v: 1,
      tengo: juegos.tengo,
      quieroJugar: juegos.quieroJugar,
      noQuieroJugar: juegos.noQuieroJugar,
      actualizado: new Date().toISOString(),
    })
    juegosError.value = ''
    try { window.dispatchEvent(new CustomEvent('playgamic:misjuegos', { detail: { tengo: juegos.tengo, quieroJugar: juegos.quieroJugar, noQuieroJugar: juegos.noQuieroJugar } })) } catch (e) { /* nada */ }
    return true
  } catch (e) {
    juegosError.value = t('perfil.errorGuardarJuegos', { error: e.message || t('error desconocido') })
    return false
  }
}

async function anyadir(destino, juego) {
  if (tiene(juegos[destino], juego.id)) return
  juegos[destino].push({ id: juego.id, nombre: juego.nombre, prioridad: 0 })
  await guardarJuegos()
}

async function quitar(destino, id) {
  const i = juegos[destino].findIndex((j) => j.id === id)
  if (i < 0) return
  juegos[destino].splice(i, 1)
  await guardarJuegos()
}

async function buscarJuegos() {
  bggError.value = ''
  bggAviso.value = ''
  buscado.value = false
  buscandoBgg.value = true
  try {
    resultadosBgg.value = await buscarBgg(textoBgg.value)
    buscado.value = true
  } catch (e) {
    resultadosBgg.value = []
    bggError.value = e.message || t('No se ha podido buscar en BGG.')
  } finally {
    buscandoBgg.value = false
  }
}

async function importarColeccion() {
  bggError.value = ''
  bggAviso.value = ''
  importandoBgg.value = true
  try {
    const lista = await coleccionBgg(usuarioBgg.value)
    if (!lista.length) {
      bggAviso.value = ''
      bggError.value = t('perfil.bggSinResultados', { usuario: usuarioBgg.value.trim() })
      return
    }
    let nuevos = 0
    for (const j of lista) {
      if (!tiene(juegos.tengo, j.id)) {
        juegos.tengo.push({ id: j.id, nombre: j.nombre, prioridad: 0 })
        nuevos++
      }
    }
    await guardarJuegos()
    try { localStorage.setItem('playgamic:bgg-usuario', usuarioBgg.value.trim()) } catch (e) { /* nada */ }
    bggAviso.value = t('perfil.bggColeccionImportada', { total: lista.length, nuevos })
  } catch (e) {
    bggError.value = e.message || t('No se ha podido importar la colección.')
  } finally {
    importandoBgg.value = false
  }
}

async function sincronizarColeccionBgg() {
  if (sincronizandoBgg.value) return
  syncMensaje.value = ''
  syncError.value = ''
  let usuario = String(usuarioBgg.value || '').trim()
  if (!usuario) {
    try { usuario = String(localStorage.getItem('playgamic:bgg-usuario') || '').trim() } catch (e) { usuario = '' }
  }
  if (!usuario) {
    syncError.value = t('Escribe tu usuario de BoardGameGeek arriba para sincronizar.')
    return
  }
  sincronizandoBgg.value = true
  try {
    const lista = await coleccionBgg(usuario)
    if (!lista.length) {
      syncError.value = t('La colección de BGG está vacía o no tiene juegos; no se ha cambiado nada.')
      return
    }
    const porId = new Map(lista.map((j) => [Number(j.id), j]))
    const actuales = juegos.tengo.slice()
    const idsActuales = new Set(actuales.map((j) => Number(j.id)))
    const anadidos = lista.filter((j) => !idsActuales.has(Number(j.id)))
    const quitados = actuales.filter((j) => !porId.has(Number(j.id)))
    if (quitados.length) {
      const nombresQuitados = quitados.map((j) => j.nombre).join(', ')
      if (!window.confirm(t('perfil.bggQuitarConfirm', { n: quitados.length, nombres: nombresQuitados }))) return
    }
    const conservados = actuales.filter((j) => porId.has(Number(j.id)))
    const nuevos = anadidos.map((j) => ({ id: Number(j.id), nombre: j.nombre, prioridad: 0 }))
    const antes = juegos.tengo
    juegos.tengo = [...conservados, ...nuevos]
    const guardado = await guardarJuegos()
    if (!guardado) {
      juegos.tengo = antes
      throw new Error(juegosError.value || t('No se ha podido sincronizar con BoardGameGeek.'))
    }
    try { localStorage.setItem('playgamic:bgg-usuario', usuario) } catch (e) { /* nada */ }
    const partes = []
    if (anadidos.length) partes.push(t('perfil.bggAnadidos', { n: anadidos.length, nombres: anadidos.map((j) => j.nombre).join(', ') }))
    if (quitados.length) partes.push(t('perfil.bggQuitados', { n: quitados.length, nombres: quitados.map((j) => j.nombre).join(', ') }))
    if (!partes.length) syncMensaje.value = t('perfil.bggSincronizada', { total: juegos.tengo.length })
    else syncMensaje.value = `${partes.join('. ')}. ${t('perfil.bggSincronizadaFin', { total: juegos.tengo.length })}`
  } catch (e) {
    syncError.value = e.message || t('No se ha podido sincronizar con BoardGameGeek.')
  } finally {
    sincronizandoBgg.value = false
  }
}

// Recorta la imagen a un cuadrado de 256×256 (centrado) y la pasa a JPEG.
async function recortarAvatar(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error(t('Elige un archivo de imagen.'))
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, fallo) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => fallo(new Error(t('No se ha podido leer esa imagen.')))
      i.src = url
    })
    const lado = Math.min(img.naturalWidth, img.naturalHeight)
    const lienzo = document.createElement('canvas')
    lienzo.width = 256
    lienzo.height = 256
    const ctx = lienzo.getContext('2d')
    ctx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, 256, 256)
    const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.85))
    if (!blob) throw new Error(t('No se ha podido preparar la imagen.'))
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function elegirAvatar(ev) {
  error.value = ''
  aviso.value = ''
  const file = ev.target.files && ev.target.files[0]
  if (!file) return
  try {
    const blob = await recortarAvatar(file)
    if (avatarNuevoUrl.value) URL.revokeObjectURL(avatarNuevoUrl.value)
    avatarNuevo.value = blob
    avatarNuevoUrl.value = URL.createObjectURL(blob)
    avatarPresetNuevo.value = ''
    avatarEliminado.value = false
  } catch (e) {
    error.value = e.message || t('No se ha podido usar esa imagen.')
  } finally {
    ev.target.value = ''
  }
}

function quitarAvatar() {
  if (avatarNuevoUrl.value) URL.revokeObjectURL(avatarNuevoUrl.value)
  avatarNuevoUrl.value = ''
  avatarNuevo.value = null
}

function elegirPreset(preset) {
  quitarAvatar()
  avatarEliminado.value = false
  avatarPresetNuevo.value = avatarPresetNuevo.value === preset.id ? '' : preset.id
  if (avatarPresetNuevo.value && !avatarFondoNuevo.value) avatarFondoNuevo.value = preset.color
}

function quitarAvatarTotal() {
  quitarAvatar()
  avatarPresetNuevo.value = ''
  avatarEliminado.value = true
}

async function cargarPerfil() {
  if (!conectado.value) return
  cargando.value = true
  error.value = ''
  try {
    const documento = await leerJugador()
    if (documento && typeof documento === 'object') {
      perfil.nombre = String(documento.nombre || '')
      perfil.ciudad = String(documento.ciudad || '')
      perfil.avatarPreset = String(documento.avatarPreset || '')
      perfil.avatarFondo = String(documento.avatarFondo || '')
      perfil.fondoPerfil = esFondoPerfilValido(documento.fondoPerfil) ? String(documento.fondoPerfil) : FONDO_PERFIL_DEFECTO
      perfil.fondoImagen = esFondoImagenValido(documento.fondoImagen) ? String(documento.fondoImagen) : FONDO_IMAGEN_DEFECTO
      avatarFondoNuevo.value = perfil.avatarFondo
      fondoPerfilNuevo.value = perfil.fondoPerfil
      fondoImagenNuevo.value = perfil.fondoImagen
      avatarPresetNuevo.value = perfil.avatarPreset
    }
    const blob = await leerAvatar()
    if (blob) {
      if (avatarUrl.value) URL.revokeObjectURL(avatarUrl.value)
      avatarUrl.value = URL.createObjectURL(blob)
      tieneAvatar.value = true
    } else {
      tieneAvatar.value = false
    }
    const docJuegos = await leerJuegos()
    if (docJuegos && typeof docJuegos === 'object') {
      juegos.tengo = limpiarLista(docJuegos.tengo)
      juegos.quieroJugar = limpiarLista(docJuegos.quieroJugar)
      juegos.noQuieroJugar = limpiarLista(docJuegos.noQuieroJugar)
    }
    try {
      usuarioBgg.value = localStorage.getItem('playgamic:bgg-usuario') || ''
    } catch (e) { /* nada */ }
  } catch (e) {
    error.value = t('perfil.errorLeerPerfil', { error: e.message || t('error desconocido') })
  } finally {
    cargando.value = false
  }
}

function abrirEdicion() {
  borrador.nombre = perfil.nombre
  borrador.ciudad = perfil.ciudad
  quitarAvatar()
  avatarPresetNuevo.value = perfil.avatarPreset || ''
  avatarFondoNuevo.value = perfil.avatarFondo || ''
  fondoPerfilNuevo.value = perfil.fondoPerfil || FONDO_PERFIL_DEFECTO
  fondoImagenNuevo.value = perfil.fondoImagen || FONDO_IMAGEN_DEFECTO
  avatarEliminado.value = false
  error.value = ''
  aviso.value = ''
  editando.value = true
}

function cancelar() {
  quitarAvatar()
  avatarPresetNuevo.value = perfil.avatarPreset || ''
  avatarFondoNuevo.value = perfil.avatarFondo || ''
  fondoPerfilNuevo.value = perfil.fondoPerfil || FONDO_PERFIL_DEFECTO
  fondoImagenNuevo.value = perfil.fondoImagen || FONDO_IMAGEN_DEFECTO
  avatarEliminado.value = false
  editando.value = false
  error.value = ''
}

async function guardar() {
  error.value = ''
  aviso.value = ''
  const nombre = borrador.nombre.trim()
  const ciudad = borrador.ciudad.trim()
  if (!nombre) {
    error.value = t('Pon tu nombre.')
    return
  }
  guardando.value = true
  try {
    let hayAvatar = tieneAvatar.value && !avatarEliminado.value
    if (avatarNuevo.value) {
      await guardarAvatar(avatarNuevo.value)
      if (avatarUrl.value) URL.revokeObjectURL(avatarUrl.value)
      avatarUrl.value = URL.createObjectURL(avatarNuevo.value)
      tieneAvatar.value = true
      hayAvatar = true
      quitarAvatar()
      avatarEliminado.value = false
    } else if (avatarPresetNuevo.value || avatarEliminado.value) {
      // Avatar de la galería o sin avatar: el fichero subido anterior deja de usarse.
      if (tieneAvatar.value) await borrarAvatar().catch(() => {})
      if (avatarUrl.value) { URL.revokeObjectURL(avatarUrl.value); avatarUrl.value = '' }
      tieneAvatar.value = false
      hayAvatar = false
    }
    const previa = await leerJugador()
    const documento = {
      ...(previa && previa.clavePublica ? { clavePublica: previa.clavePublica } : {}),
      v: 3,
      nombre,
      ciudad,
      avatar: hayAvatar ? RUTA_AVATAR : null,
      avatarPreset: avatarPresetNuevo.value || null,
      avatarFondo: avatarFondoNuevo.value || null,
      fondoPerfil: fondoPerfilNuevo.value || FONDO_PERFIL_DEFECTO,
      fondoImagen: fondoImagenNuevo.value || FONDO_IMAGEN_DEFECTO,
      actualizado: new Date().toISOString(),
    }
    await guardarJugador(documento)
    perfil.nombre = nombre
    perfil.ciudad = ciudad
    perfil.avatarPreset = avatarPresetNuevo.value || ''
    perfil.avatarFondo = avatarFondoNuevo.value || ''
    perfil.fondoPerfil = documento.fondoPerfil
    perfil.fondoImagen = documento.fondoImagen
    estado.usuario.nick = nombre
    const miDir = String(rs.almacenes.usuario?.direccion || '').toLowerCase()
    if (miDir) {
      olvidarTarjeta(miDir)
      olvidarJugador(miDir)
    }
    // Que el índice de usuarios del indexador me conozca.
    registrarUsuario(rs.almacenes.usuario?.direccion)
    editando.value = false
    aviso.value = t('Perfil guardado en tu almacén.')
    window.dispatchEvent(new CustomEvent('playgamic:avatar'))
  } catch (e) {
    error.value = t('perfil.errorGuardar', { error: e.message || t('error desconocido') })
  } finally {
    guardando.value = false
  }
}

// Lugares guardados (privado: playgamic/ubicaciones.json).
const sitios = ref([])
const ultimaSitio = ref(null)
const sitiosError = ref('')
const sitiosAviso = ref('')
const sitioEditando = ref('')
const sitioNombre = ref('')
const busqSitio = reactive({ texto: '', resultados: [], buscando: false, buscado: false, error: '' })

async function cargarSitios() {
  try {
    const perfil = await leerPerfilUbicaciones()
    sitios.value = perfil.ubicaciones
    ultimaSitio.value = perfil.ultima
  } catch (e) { /* sin sitios guardados */ }
}

async function guardarSitios(lista, ultima = ultimaSitio.value) {
  const perfil = await guardarPerfilUbicaciones({ ultima, ubicaciones: lista })
  sitios.value = perfil.ubicaciones
  ultimaSitio.value = perfil.ultima
}

async function guardarSitioEditado(s) {
  const nombre = sitioNombre.value.trim()
  if (!nombre) return
  sitiosError.value = ''
  sitiosAviso.value = ''
  const clave = claveLugar(s.lat, s.lng)
  const lista = sitios.value.map((u) => (u.id === s.id ? { ...u, nombre } : u))
  const ultima = ultimaSitio.value && claveLugar(ultimaSitio.value.lat, ultimaSitio.value.lng) === clave
    ? { ...ultimaSitio.value, nombre }
    : ultimaSitio.value
  try {
    await guardarSitios(lista, ultima)
    sitioEditando.value = ''
    sitioNombre.value = ''
    sitiosAviso.value = t('Sitio actualizado.')
  } catch (e) {
    sitiosError.value = t('perfil.errorGuardar', { error: e.message || t('error desconocido') })
  }
}

async function quitarSitio(s) {
  sitiosError.value = ''
  sitiosAviso.value = ''
  const clave = claveLugar(s.lat, s.lng)
  const lista = sitios.value.filter((u) => u.id !== s.id)
  const ultima = ultimaSitio.value && claveLugar(ultimaSitio.value.lat, ultimaSitio.value.lng) === clave
    ? null
    : ultimaSitio.value
  try {
    await guardarSitios(lista, ultima)
    sitiosAviso.value = t('Sitio quitado.')
  } catch (e) {
    sitiosError.value = t('perfil.errorGuardar', { error: e.message || t('error desconocido') })
  }
}

async function buscarSitioNuevo() {
  busqSitio.error = ''
  busqSitio.buscado = false
  busqSitio.buscando = true
  try {
    busqSitio.resultados = await buscarLugares(busqSitio.texto)
    busqSitio.buscado = true
  } catch (e) {
    busqSitio.resultados = []
    busqSitio.error = e.message || t('No se ha podido buscar el lugar.')
  } finally {
    busqSitio.buscando = false
  }
}

async function anyadirSitio(r) {
  sitiosError.value = ''
  sitiosAviso.value = ''
  const clave = claveLugar(r.lat, r.lng)
  if (sitios.value.some((u) => claveLugar(u.lat, u.lng) === clave)) {
    busqSitio.error = t('Ese sitio ya está en tu lista.')
    return
  }
  const lista = [{ id: nuevoIdUbicacion(), nombre: r.corto, lat: r.lat, lng: r.lng }, ...sitios.value]
  try {
    await guardarSitios(lista)
    busqSitio.texto = ''
    busqSitio.resultados = []
    busqSitio.buscado = false
    busqSitio.error = ''
    sitiosAviso.value = t('Sitio añadido.')
  } catch (e) {
    sitiosError.value = t('perfil.errorGuardar', { error: e.message || t('error desconocido') })
  }
}

async function recargarJuegosDesdeAlmacen(ev) {
  const d = ev && ev.detail
  if (d && Array.isArray(d.tengo)) {
    juegos.tengo = limpiarLista(d.tengo)
    juegos.quieroJugar = limpiarLista(d.quieroJugar)
    juegos.noQuieroJugar = limpiarLista(d.noQuieroJugar)
    return
  }
  try {
    const docJuegos = await leerJuegos()
    if (docJuegos) {
      juegos.tengo = limpiarLista(docJuegos.tengo)
      juegos.quieroJugar = limpiarLista(docJuegos.quieroJugar)
      juegos.noQuieroJugar = limpiarLista(docJuegos.noQuieroJugar)
    }
  } catch (e) { /* sin lista */ }
}

onMounted(() => {
  cargarPerfil()
  cargarCredencial()
  cargarSitios()
  window.addEventListener('playgamic:misjuegos', recargarJuegosDesdeAlmacen)
})
onBeforeUnmount(() => {
  window.removeEventListener('playgamic:misjuegos', recargarJuegosDesdeAlmacen)
  if (avatarUrl.value) URL.revokeObjectURL(avatarUrl.value)
  if (avatarNuevoUrl.value) URL.revokeObjectURL(avatarNuevoUrl.value)
})
</script>

<template>
  <section class="pila-ancha">
    <div
      class="caja tarjeta-perfil overflow-hidden"
      :class="[
        claseFondoPerfil(editando ? fondoPerfilNuevo : perfil.fondoPerfil),
        claseDibujoPerfil(editando ? fondoImagenNuevo : perfil.fondoImagen),
      ]"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="flex items-center gap-2 text-xl font-bold">
            <span class="icono-titulo-seccion icono-perfil-titulo" v-html="iconoPerfil"></span>
            {{ $t('Tu perfil') }}
          </h1>
          <p class="ayuda mt-1">{{ $t('Vista privada: solo tú ves y editas esto.') }}</p>
        </div>
        <RouterLink v-if="conectado" :to="rutaPerfilPropio" class="boton-suave shrink-0 px-3 py-1.5 text-xs">
          {{ $t('Ver mi perfil público') }}
        </RouterLink>
      </div>

      <div v-if="!conectado" class="mt-3">
        <p class="text-sm">{{ $t('Sin almacén de usuario conectado.') }}</p>
        <RouterLink to="/conectar" class="boton-principal mt-3">{{ $t('Conectar almacenes') }}</RouterLink>
      </div>

      <div v-else-if="cargando" class="mt-4" aria-busy="true">
        <span class="sr-only">{{ $t('Cargando…') }}</span>
        <div class="flex flex-wrap items-center gap-4">
          <div class="esqueleto size-20 shrink-0 rounded-full"></div>
          <div class="min-w-0 flex-1">
            <div class="esqueleto h-6 w-40 max-w-full"></div>
            <div class="esqueleto mt-2 h-4 w-28"></div>
          </div>
        </div>
        <div class="esqueleto mt-3 h-3 w-52 max-w-full"></div>
        <div class="esqueleto mt-4 h-10 w-44 max-w-full"></div>
        <div class="esqueleto mt-4 h-5 w-32"></div>
        <div class="mt-2 flex flex-wrap gap-2">
          <div class="esqueleto h-6 w-20 rounded-full"></div>
          <div class="esqueleto h-6 w-24 rounded-full"></div>
          <div class="esqueleto h-6 w-16 rounded-full"></div>
        </div>
      </div>

      <template v-else>
        <!-- Vista -->
        <div v-if="!editando" class="mt-4">
          <div class="flex flex-wrap items-center gap-4">
            <span
              class="avatar-color flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-borde bg-superficie-2"
              :style="perfil.avatarFondo ? { backgroundColor: perfil.avatarFondo } : null"
            >
              <img v-if="presetPorId(perfil.avatarPreset)" :src="presetPorId(perfil.avatarPreset).src" :alt="$t('Tu avatar')" class="avatar-imagen size-full object-cover" />
              <img v-else-if="avatarUrl" :src="avatarUrl" :alt="$t('Tu avatar')" class="avatar-imagen size-full object-cover bg-superficie-2" />
              <span v-else class="text-2xl font-bold text-tenue" aria-hidden="true">{{ inicial }}</span>
            </span>
            <div class="min-w-0">
              <p class="text-lg font-bold break-words">{{ perfil.nombre || $t('Sin nombre') }}</p>
              <p class="text-sm text-tenue">{{ perfil.ciudad || $t('Sin ciudad') }}</p>
            </div>
          </div>

          <p class="ayuda">{{ rs.almacenes.usuario.direccion }}</p>

          <button type="button" class="boton-principal mt-4 w-full sm:w-auto" @click="abrirEdicion">
            {{ perfil.nombre ? $t('Editar perfil') : $t('Completar perfil') }}
          </button>
          <p v-if="aviso" class="mt-3 text-sm text-exito">{{ aviso }}</p>
          <p v-if="error" class="mt-3 text-sm text-peligro">{{ error }}</p>
        </div>

        <!-- Edición -->
        <form v-else class="mt-4 pila-ancha" @submit.prevent="guardar">
          <div class="flex flex-wrap items-center gap-4">
            <span
              class="avatar-color flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-borde bg-superficie-2"
              :style="previewAvatarFondo ? { backgroundColor: previewAvatarFondo } : null"
            >
              <img v-if="previewAvatarUrl" :src="previewAvatarUrl" :alt="$t('Vista previa del avatar')" class="avatar-imagen size-full object-cover" />
              <span v-else class="text-2xl font-bold text-tenue" aria-hidden="true">{{ previewInicial }}</span>
            </span>

            <div class="flex flex-wrap gap-3">
              <label class="boton-suave cursor-pointer">
                {{ previewAvatarUrl ? $t('Cambiar foto') : $t('Subir foto') }}
                <input class="sr-only" type="file" accept="image/*" @change="elegirAvatar" />
              </label>
              <button
                v-if="previewAvatarUrl"
                type="button"
                class="boton-suave"
                @click="quitarAvatarTotal"
              >{{ $t('Quitar avatar') }}</button>
            </div>
          </div>

          <div>
            <p class="etiqueta">{{ $t('O elige un avatar') }}</p>
            <div class="grid grid-cols-6 gap-2">
              <button
                v-for="a in AVATARES"
                :key="a.id"
                type="button"
                class="avatar-color flex aspect-square items-center justify-center overflow-hidden rounded-full border-2 transition"
                :class="avatarPresetNuevo === a.id ? 'border-acento ring-2 ring-acento/40' : 'border-borde hover:border-acento/60'"
                :style="{ backgroundColor: avatarFondoNuevo || a.color }"
                :aria-label="$t('perfil.ariaAvatar', { nombre: $t(a.nombre) })"
                :title="$t(a.nombre)"
                :aria-pressed="avatarPresetNuevo === a.id"
                @click="elegirPreset(a)"
              >
                <img :src="a.src" alt="" class="avatar-imagen size-full object-cover" />
              </button>
            </div>
          </div>

          <div>
            <p class="etiqueta">{{ $t('Color de fondo del avatar') }}</p>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="c in FONDOS_AVATAR"
                :key="c.color"
                type="button"
                class="avatar-color size-9 rounded-full border-2 transition"
                :class="avatarFondoNuevo === c.color ? 'border-acento ring-2 ring-acento/40' : 'border-borde'"
                :style="{ backgroundColor: c.color }"
                :aria-label="$t('perfil.ariaColor', { nombre: $t(c.nombre) })"
                :title="$t(c.nombre)"
                :aria-pressed="avatarFondoNuevo === c.color"
                @click="avatarFondoNuevo = c.color"
              ></button>
            </div>
          </div>

          <div>
            <p class="etiqueta">{{ $t('Fondo del perfil') }}</p>
            <div class="grid grid-cols-4 gap-2 sm:grid-cols-8">
              <button
                v-for="f in FONDOS_PERFIL"
                :key="f.id"
                type="button"
                class="muestra-fondo h-12 rounded-xl border-2 transition"
                :class="[claseFondoPerfil(f.id), fondoPerfilNuevo === f.id ? 'border-acento ring-2 ring-acento/40' : 'border-borde hover:border-acento/60']"
                :aria-label="f.nombre === 'Sin fondo' ? $t('Sin fondo') : $t('perfil.ariaFondo', { nombre: $t(f.nombre) })"
                :title="$t(f.nombre)"
                :aria-pressed="fondoPerfilNuevo === f.id"
                @click="fondoPerfilNuevo = f.id"
              ></button>
            </div>
          </div>

          <div>
            <p class="etiqueta">{{ $t('Dibujo del fondo') }}</p>
            <div class="grid grid-cols-4 gap-2">
              <button
                v-for="d in FONDOS_IMAGEN_PERFIL"
                :key="d.id"
                type="button"
                class="tarjeta-perfil muestra-dibujo relative flex h-14 items-center justify-center rounded-xl border-2 transition"
                :class="[claseDibujoPerfil(d.id), fondoImagenNuevo === d.id ? 'border-acento ring-2 ring-acento/40' : 'border-borde hover:border-acento/60']"
                :aria-label="d.id === 'ninguno' ? $t('Sin dibujo') : $t('perfil.ariaDibujo', { nombre: $t(d.nombre) })"
                :title="$t(d.nombre)"
                :aria-pressed="fondoImagenNuevo === d.id"
                @click="fondoImagenNuevo = d.id"
              >
                <span class="relative z-10 text-xs font-semibold text-texto">{{ $t(d.nombre) }}</span>
              </button>
            </div>
          </div>

          <div>
            <label class="etiqueta" for="p-nombre">{{ $t('Nombre') }}</label>
            <input
              id="p-nombre"
              v-model="borrador.nombre"
              class="campo"
              maxlength="60"
              autocomplete="name"
              :placeholder="$t('Cómo quieres que te llamen')"
            />
          </div>

          <div>
            <label class="etiqueta" for="p-ciudad">{{ $t('Ciudad') }}</label>
            <input
              id="p-ciudad"
              v-model="borrador.ciudad"
              class="campo"
              maxlength="60"
              autocomplete="address-level2"
              :placeholder="$t('Valencia')"
            />
            <p class="ayuda">{{ $t('La ciudad es solo texto de tu perfil; para buscar se usa la de Ajustes.') }}</p>
          </div>

          <p v-if="error" class="text-sm text-peligro">{{ error }}</p>

          <div class="flex flex-wrap gap-3">
            <button type="submit" class="boton-principal" :disabled="guardando">
              {{ guardando ? $t('Guardando…') : $t('Guardar perfil') }}
            </button>
            <button type="button" class="boton-suave" :disabled="guardando" @click="cancelar">{{ $t('Cancelar') }}</button>
          </div>
        </form>
      </template>
    </div>

    <EstadisticasJugador
      v-if="conectado"
      :direccion="String(rs.almacenes.usuario?.direccion || '').toLowerCase()"
      propio
    />

    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('Juegos de mesa') }}</h2>

      <p v-if="!bgg.cargado" class="mt-3 text-sm text-tenue" aria-busy="true">
        {{ $t('Cargando credencial de BGG…') }}
      </p>
      <p v-else-if="!bgg.token" class="mt-3 text-sm text-tenue">
        {{ bgg.error || $t('Sin credencial de BGG en el almacén del servidor: cuando esté ahí podrás buscar juegos e importar tu colección.') }}
      </p>

      <template v-else>
        <label class="etiqueta mt-4" for="bgg-busca">{{ $t('Buscar juego en BoardGameGeek') }}</label>
        <div class="flex flex-wrap gap-3">
          <input
            id="bgg-busca"
            v-model="textoBgg"
            class="campo min-w-0 flex-1"
            type="search"
            :placeholder="$t('wingspan, catan…')"
            @keyup.enter="buscarJuegos"
          />
          <button type="button" class="boton-suave" :disabled="buscandoBgg" @click="buscarJuegos">
            {{ buscandoBgg ? $t('Buscando…') : $t('Buscar') }}
          </button>
        </div>

        <ul v-if="resultadosBgg.length" class="mt-3 pila">
          <li
            v-for="j in resultadosBgg"
            :key="j.id"
            class="border-t border-borde pt-2 pb-1"
          >
            <p class="text-sm text-texto break-words">
              {{ j.nombre }}<span v-if="j.anio" class="text-tenue"> ({{ j.anio }})</span>
            </p>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <AccionesJuego :juego="j" />
            </div>
          </li>
        </ul>
        <p v-else-if="buscado && !buscandoBgg" class="mt-2 text-sm text-tenue">
          {{ $t('Ningún juego con ese nombre.') }}
        </p>

        <p class="etiqueta mt-5">{{ $t('Importar tu colección de BGG') }}</p>
        <label class="sr-only" for="bgg-usuario">{{ $t('Tu usuario de BoardGameGeek') }}</label>
        <div class="flex flex-wrap gap-3">
          <input
            id="bgg-usuario"
            v-model="usuarioBgg"
            class="campo min-w-0 flex-1"
            :placeholder="$t('nombre de usuario en BoardGameGeek')"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            @keyup.enter="importarColeccion"
          />
          <button
            type="button"
            class="boton-principal"
            :disabled="importandoBgg || !usuarioBgg.trim()"
            @click="importarColeccion"
          >{{ importandoBgg ? $t('Importando…') : $t('Importar colección') }}</button>
        </div>
        <p class="ayuda mt-1">
          {{ $t('Tu nombre de usuario de BGG (el que aparece en boardgamegeek.com/user/…), no tu correo. Tu colección tiene que ser pública. Se añaden a "Juegos que tengo".') }}
        </p>
      </template>

      <p v-if="bggError" class="mt-3 text-sm text-peligro">{{ bggError }}</p>
      <p v-if="bggAviso" class="mt-3 text-sm text-exito">{{ bggAviso }}</p>
      <p v-if="juegosError" class="mt-3 text-sm text-peligro">{{ juegosError }}</p>
      <p class="mt-4 text-xs text-tenue">
        {{ $t('Datos de juegos:') }}
        <a class="boton-enlace" href="https://boardgamegeek.com" target="_blank" rel="noopener">{{ $t('Powered by BoardGameGeek') }}</a>
      </p>
    </div>

    <div class="caja">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-lg font-bold">{{ $t('perfil.tituloTengo', { n: juegos.tengo.length }) }}</h2>
        <button
          type="button"
          class="boton-suave px-3 py-1.5 text-xs"
          :disabled="sincronizandoBgg"
          @click="sincronizarColeccionBgg"
        ><i class="fa-solid fa-rotate" :class="{ 'fa-spin': sincronizandoBgg }" aria-hidden="true"></i> {{ sincronizandoBgg ? $t('Sincronizando…') : $t('Sincronizar con BGG') }}</button>
      </div>
      <p class="ayuda">
        {{ $t('El orden es tu prioridad: con ↑ ↓ subes o bajas un juego, y al crear una partida salen en este orden. La estrella lo pone también en "quiero jugar" (puedes tenerlo en las dos listas).') }}
      </p>
      <p v-if="syncError" class="mt-2 text-sm text-peligro">{{ syncError }}</p>
      <p v-if="syncMensaje" class="mt-2 text-sm text-exito">{{ syncMensaje }}</p>
      <p v-if="!juegos.tengo.length" class="mt-2 text-sm text-tenue">{{ $t('Todavía no has añadido ninguno.') }}</p>
      <div v-else class="mt-3 flex h-72 flex-wrap content-start gap-2 overflow-y-auto pr-1">
        <span v-for="(j, idx) in tengoOrdenado" :key="j.id" class="pastilla flex w-full max-w-full flex-wrap items-center gap-1 !rounded-xl py-1 sm:w-auto">
          <span class="w-full min-w-0 max-w-full break-words sm:w-auto sm:shrink-0">{{ j.nombre }}</span>
          <span class="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              class="boton-pastilla text-tenue disabled:opacity-30"
              :disabled="idx === 0"
              :aria-label="$t('perfil.ariaSubir', { nombre: j.nombre })"
              @click="mover('tengo', j.id, -1)"
            >↑</button>
            <button
              type="button"
              class="boton-pastilla text-tenue disabled:opacity-30"
              :disabled="idx === tengoOrdenado.length - 1"
              :aria-label="$t('perfil.ariaBajar', { nombre: j.nombre })"
              @click="mover('tengo', j.id, 1)"
            >↓</button>
            <AccionesJuego :juego="j" />
          </span>
        </span>
      </div>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('perfil.tituloQuiero', { n: juegos.quieroJugar.length }) }}</h2>
      <p class="ayuda">
        {{ $t('También con prioridad: ↑ ↓ cambian el orden. Pueden estar en tu colección o no.') }}
      </p>
      <p v-if="!juegos.quieroJugar.length" class="mt-2 text-sm text-tenue">
        {{ $t('Todavía no has añadido ninguno.') }}
      </p>
      <div v-else class="mt-3 flex h-72 flex-wrap content-start gap-2 overflow-y-auto pr-1">
        <span v-for="(j, idx) in quieroOrdenado" :key="j.id" class="pastilla flex w-full max-w-full flex-wrap items-center gap-1 !rounded-xl py-1 sm:w-auto">
          <span class="w-full min-w-0 max-w-full break-words sm:w-auto sm:shrink-0">{{ j.nombre }}</span>
          <span class="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              class="boton-pastilla text-tenue disabled:opacity-30"
              :disabled="idx === 0"
              :aria-label="$t('perfil.ariaSubir', { nombre: j.nombre })"
              @click="mover('quieroJugar', j.id, -1)"
            >↑</button>
            <button
              type="button"
              class="boton-pastilla text-tenue disabled:opacity-30"
              :disabled="idx === quieroOrdenado.length - 1"
              :aria-label="$t('perfil.ariaBajar', { nombre: j.nombre })"
              @click="mover('quieroJugar', j.id, 1)"
            >↓</button>
            <AccionesJuego :juego="j" />
          </span>
        </span>
      </div>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('perfil.tituloNoQuiero', { n: juegos.noQuieroJugar.length }) }}</h2>
      <p class="ayuda">
        {{ $t('Las partidas que ofrezcan alguno de estos juegos salen al final en la búsqueda, sin desaparecer.') }}
      </p>
      <p v-if="!juegos.noQuieroJugar.length" class="mt-2 text-sm text-tenue">{{ $t('Todavía no has añadido ninguno.') }}</p>
      <div v-else class="mt-3 flex h-72 flex-wrap content-start gap-2 overflow-y-auto pr-1">
        <span v-for="j in juegos.noQuieroJugar" :key="j.id" class="pastilla pastilla-mal flex w-full max-w-full flex-wrap items-center gap-1 !rounded-xl py-1 sm:w-auto">
          <span class="w-full min-w-0 max-w-full break-words sm:w-auto sm:shrink-0">{{ j.nombre }}</span>
          <span class="ml-auto flex shrink-0 items-center gap-1">
            <AccionesJuego :juego="j" />
          </span>
        </span>
      </div>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">{{ $t('Lugares para partidas (privado)') }}</h2>
      <p class="ayuda mt-2">
        {{ $t('Último sitio usado:') }} <strong class="text-texto">{{ ultimaSitio?.nombre || estado.ubicacion.nombre }}</strong>
      </p>

      <p v-if="!sitios.length" class="mt-3 text-sm text-tenue">{{ $t('Todavía no hay sitios guardados.') }}</p>
      <ul v-else class="mt-3 pila">
        <li v-for="s in sitios" :key="s.id" class="border-t border-borde pt-2">
          <div v-if="sitioEditando === s.id" class="flex flex-wrap gap-2">
            <input
              v-model="sitioNombre"
              class="campo min-w-0 flex-1"
              type="text"
              :aria-label="$t('perfil.ariaNombreSitio', { nombre: s.nombre })"
              @keyup.enter.prevent="guardarSitioEditado(s)"
            />
            <button type="button" class="boton-principal px-3 py-1.5 text-xs" @click="guardarSitioEditado(s)">{{ $t('Guardar') }}</button>
            <button type="button" class="boton-suave px-3 py-1.5 text-xs" @click="sitioEditando = ''; sitioNombre = ''">{{ $t('Cancelar') }}</button>
          </div>
          <div v-else class="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span class="min-w-0 flex-1 text-sm text-texto break-words">{{ s.nombre }}</span>
            <button
              type="button"
              class="boton-suave px-3 py-1 text-xs"
              :aria-label="$t('perfil.ariaEditarSitio', { nombre: s.nombre })"
              @click="sitioEditando = s.id; sitioNombre = s.nombre"
            >{{ $t('Editar') }}</button>
            <button
              type="button"
              class="boton-peligro px-3 py-1 text-xs"
              :aria-label="$t('perfil.ariaQuitar', { nombre: s.nombre })"
              @click="quitarSitio(s)"
            >{{ $t('Quitar') }}</button>
          </div>
        </li>
      </ul>

      <label class="etiqueta mt-4" for="p-sitio">{{ $t('Añadir un sitio') }}</label>
      <div class="flex flex-wrap gap-3">
        <input
          id="p-sitio"
          v-model="busqSitio.texto"
          class="campo min-w-0 flex-1"
          type="search"
          :placeholder="$t('Valencia, plaza del Ayuntamiento…')"
          @keyup.enter.prevent="buscarSitioNuevo"
        />
        <button type="button" class="boton-suave" :disabled="busqSitio.buscando" @click="buscarSitioNuevo">
          {{ busqSitio.buscando ? $t('Buscando…') : $t('Buscar lugar') }}
        </button>
      </div>
      <p v-if="busqSitio.error" class="mt-2 text-sm text-peligro">{{ busqSitio.error }}</p>
      <ul v-if="busqSitio.resultados.length" class="mt-3 pila">
        <li v-for="(r, i) in busqSitio.resultados" :key="i" class="border-t border-borde pt-2">
          <button type="button" class="w-full text-left" @click="anyadirSitio(r)">
            <span class="block text-sm text-texto break-words">{{ r.corto }}</span>
            <span class="block text-xs text-tenue break-words">{{ r.nombre }}</span>
          </button>
        </li>
      </ul>
      <p v-else-if="busqSitio.buscado && !busqSitio.buscando" class="mt-2 text-sm text-tenue">
        {{ $t('Ningún sitio con ese nombre. Prueba con la ciudad también.') }}
      </p>
      <p v-if="sitiosError" class="mt-2 text-sm text-peligro">{{ sitiosError }}</p>
      <p v-if="sitiosAviso" class="mt-2 text-sm text-exito">{{ sitiosAviso }}</p>
    </div>

    <PartidasJugador
      v-if="conectado"
      :direccion="String(rs.almacenes.usuario?.direccion || '').toLowerCase()"
    />
    <HistorialJugadas
      v-if="conectado"
      :direccion="String(rs.almacenes.usuario?.direccion || '').toLowerCase()"
      propio
    />
  </section>
</template>
