<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { rs } from '../rs.js'
import { cargarPartidas, partidas, leerPartidaPublica, cargarApuntes, participantesDe } from '../partidas.js'
import { cargarPrivadas, privadas } from '../privadas.js'
import { leerJuegos } from '../publico.js'
import { bgg, cargarCredencial, buscar as buscarBgg } from '../bgg.js'
import { siguiendo, cargarSiguiendo } from '../siguiendo.js'
import { cargarJugador, jugadorDe, rutaPerfil } from '../jugadores.js'
import { guardarJugada, listarJugadasDe, rutaJugadaDeJugador, claveJugador, nuevoIdRonda } from '../jugadas.js'
import {
  FONDOS_PERFIL, FONDO_PERFIL_DEFECTO, claseFondoPerfil,
  DIBUJOS_PARTIDA, DIBUJO_PARTIDA_DEFECTO, claseDibujoPartida,
} from '../avatares.js'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const volverPartida = computed(() => String(route.query.partida || '').trim())
const destinoCancelar = computed(() => (volverPartida.value
  ? { name: 'partida', params: { id: volverPartida.value } }
  : rutaPerfil(mi.value)))

function hoyLocal() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dia}`
}

function claveDiaLocal(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dia}`
}

const diasRapidos = computed(() => {
  const base = new Date()
  base.setHours(12, 0, 0, 0)
  return Array.from({ length: 4 }, (_, i) => {
    const d = new Date(base)
    d.setDate(base.getDate() + i)
    const diaSemana = d.toLocaleDateString('es-ES', { weekday: 'long' })
    const etiqueta = i === 0 ? t('Hoy') : i === 1 ? t('Mañana') : t(diaSemana.charAt(0).toUpperCase() + diaSemana.slice(1))
    const titulo = d.toLocaleDateString(locale.value, { weekday: 'long', day: 'numeric', month: 'long' })
    return { fecha: claveDiaLocal(d), etiqueta, titulo }
  })
})

const form = reactive({
  id: '', fecha: hoyLocal(), titulo: '', lugar: '', notas: '',
  juegos: [], jugadores: [], rondas: [], partidaId: '', creada: '',
  fondo: FONDO_PERFIL_DEFECTO, fondoDibujo: DIBUJO_PARTIDA_DEFECTO,
})
const cargando = ref(true)
const guardando = ref(false)
const error = ref('')

// Mis listas de juegos y búsqueda en listas + BGG.
const misJuegos = reactive({ tengo: [], quieroJugar: [], noQuieroJugar: [] })
const consulta = ref('')
const resultados = ref([])
const resumenBusqueda = ref('')
const buscando = ref(false)
const buscado = ref(false)
const errorBusqueda = ref('')

function normalizarTexto(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}
function limpiarLista(lista) {
  if (!Array.isArray(lista)) return []
  return lista.filter((j) => j && Number.isFinite(Number(j.id)) && Number(j.id) > 0 && typeof j.nombre === 'string')
    .map((j) => ({ id: Number(j.id), nombre: j.nombre, prioridad: Number(j.prioridad) || 0 }))
}
function misJuegosUnicos() {
  const mapa = new Map()
  for (const lista of [misJuegos.tengo, misJuegos.quieroJugar, misJuegos.noQuieroJugar]) {
    for (const j of lista) {
      const previo = mapa.get(j.id)
      if (!previo || (j.prioridad || 0) > (previo.prioridad || 0)) {
        mapa.set(j.id, { id: j.id, nombre: j.nombre, prioridad: j.prioridad || 0 })
      }
    }
  }
  return [...mapa.values()]
}
const sugerencias = computed(() => {
  const q = normalizarTexto(consulta.value)
  if (!q) return []
  return misJuegosUnicos().filter((j) => normalizarTexto(j.nombre).includes(q))
    .sort((a, b) => (b.prioridad || 0) - (a.prioridad || 0)).slice(0, 8)
})
function seleccionado(id) { return form.juegos.some((j) => Number(j.id) === Number(id)) }
function alternarJuego(juego) {
  const i = form.juegos.findIndex((j) => Number(j.id) === Number(juego.id))
  if (i >= 0) form.juegos.splice(i, 1)
  else form.juegos.push({ id: Number(juego.id), nombre: juego.nombre })
}
function quitarJuego(i) { form.juegos.splice(i, 1) }
function aceptarSugerenciaLocal() {
  if (!consulta.value.trim()) return
  const juego = sugerencias.value.find((j) => !seleccionado(j.id)) || sugerencias.value[0]
  if (juego) { alternarJuego(juego); consulta.value = '' }
}
watch(consulta, () => {
  if (buscado.value) {
    buscado.value = false
    resultados.value = []
    resumenBusqueda.value = ''
    errorBusqueda.value = ''
  }
})
async function buscarJuegos() {
  const q = consulta.value.trim()
  if (q.length < 2) { errorBusqueda.value = t('Escribe al menos dos letras para buscar.'); return }
  errorBusqueda.value = ''
  buscando.value = true
  buscado.value = false
  const nq = normalizarTexto(q)
  const encontrados = new Map()
  for (const j of misJuegosUnicos()) {
    if (normalizarTexto(j.nombre).includes(nq)) encontrados.set(j.id, { id: j.id, nombre: j.nombre, anio: '' })
  }
  const enListas = encontrados.size
  if (!bgg.cargado) await cargarCredencial()
  if (bgg.disponible) {
    try {
      const deBgg = await buscarBgg(q)
      for (const r of deBgg) if (!encontrados.has(r.id)) encontrados.set(r.id, { id: r.id, nombre: r.nombre, anio: r.anio || '' })
    } catch (e) { errorBusqueda.value = e.message || t('No se ha podido buscar en BGG.') }
  } else if (!enListas) {
    errorBusqueda.value = t('Sin credencial de BGG en el almacén del servidor: se busca solo en tus listas.')
  }
  resultados.value = [...encontrados.values()]
  resumenBusqueda.value = t('crear.resumenBusqueda', { enListas, totalBgg: resultados.value.length - enListas })
  buscado.value = true
  buscando.value = false
}

// Jugadores: usuarios de Playgamic (dirección o gente a la que sigo) y gente sin cuenta.
const usuarioNuevo = ref('')
const externoNuevo = ref('')
const errorJugador = ref('')
const usuariosJugadores = computed(() => form.jugadores.filter((j) => j.tipo === 'usuario'))
const externosJugadores = computed(() => form.jugadores.filter((j) => j.tipo === 'externo'))
const seguidosDisponibles = computed(() => siguiendo.filter((s) => s.direccion && !form.jugadores.some((j) => j.tipo === 'usuario' && j.direccion === s.direccion)))
const jugadoresSesion = computed(() => form.jugadores.map((j) => ({ ...j, clave: claveJugador(j) })).filter((j) => j.clave))

function nombreSesion(j) {
  if (j.tipo === 'usuario') return jugadorDe(j.direccion)?.nombre || j.direccion.split('@')[0]
  return j.nombre
}
function juegoClave(j) {
  return `${Number(j?.id) || 0}|${String(j?.nombre || '')}`
}
function claveJuegoRonda(r) {
  return juegoClave(r?.juego || {})
}
function cambiarJuegoRonda(r, clave) {
  const j = form.juegos.find((x) => juegoClave(x) === clave)
  if (j) r.juego = { id: Number(j.id) || 0, nombre: j.nombre }
}
function resultadoDe(r, clave) {
  if (!r.resultados[clave]) r.resultados[clave] = { gana: null, puntos: '' }
  return r.resultados[clave]
}
function nuevaRonda() {
  const juego = form.juegos[0] ? { id: Number(form.juegos[0].id) || 0, nombre: form.juegos[0].nombre } : { id: 0, nombre: '' }
  const incluidos = jugadoresSesion.value.map((p) => p.clave)
  const resultados = {}
  for (const k of incluidos) resultados[k] = { gana: null, puntos: '' }
  return { id: nuevoIdRonda(), juego, cooperativo: false, resultadoCoop: '', incluidos, resultados, notas: '' }
}
function anadirRonda() {
  if (!form.juegos.length) return
  form.rondas.push(nuevaRonda())
}
function quitarRonda(i) { form.rondas.splice(i, 1) }
function incluidoEnRonda(r, clave) { return r.incluidos.includes(clave) }
function alternarIncluido(r, clave) {
  const i = r.incluidos.indexOf(clave)
  if (i >= 0) r.incluidos.splice(i, 1)
  else {
    r.incluidos.push(clave)
    resultadoDe(r, clave)
  }
}
function marcarGana(r, clave, valor) {
  const res = resultadoDe(r, clave)
  res.gana = res.gana === valor ? null : valor
}
function elegirCoop(r, valor) {
  r.resultadoCoop = r.resultadoCoop === valor ? '' : valor
}
function sincronizarRondasConJugador(jugador, agregar) {
  const k = claveJugador(jugador)
  if (!k) return
  for (const r of form.rondas) {
    if (agregar) {
      if (!r.incluidos.includes(k)) r.incluidos.push(k)
      resultadoDe(r, k)
    } else {
      r.incluidos = r.incluidos.filter((x) => x !== k)
      delete r.resultados[k]
    }
  }
}

function direccionValida(d) {
  return /^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(String(d || '').toLowerCase())
}
function anadirUsuario(direccion) {
  errorJugador.value = ''
  const d = String(direccion || '').trim().toLowerCase()
  if (!direccionValida(d)) { errorJugador.value = t('Escribe una dirección completa usuario@servidor.'); return }
  if (!form.jugadores.some((j) => j.tipo === 'usuario' && j.direccion === d)) {
    const nuevoJugador = { tipo: 'usuario', direccion: d }
    form.jugadores.push(nuevoJugador)
    sincronizarRondasConJugador(nuevoJugador, true)
    cargarJugador(d).catch(() => {})
  }
  usuarioNuevo.value = ''
}
function anadirUsuarioInput() { anadirUsuario(usuarioNuevo.value) }
function anadirExterno() {
  const nombre = externoNuevo.value.trim()
  if (!nombre) return
  errorJugador.value = ''
  if (!form.jugadores.some((j) => j.tipo === 'externo' && j.nombre.toLowerCase() === nombre.toLowerCase())) {
    const nuevoJugador = { tipo: 'externo', nombre }
    form.jugadores.push(nuevoJugador)
    sincronizarRondasConJugador(nuevoJugador, true)
  }
  externoNuevo.value = ''
}
function quitarJugador(i) {
  const [quitado] = form.jugadores.splice(i, 1)
  if (quitado) sincronizarRondasConJugador(quitado, false)
}

function aplicarJugadaExistente(existente) {
  form.id = existente.id
  form.fecha = existente.fecha || form.fecha
  form.lugar = existente.lugar || form.lugar
  form.titulo = existente.titulo || form.titulo
  form.notas = existente.notas || ''
  form.juegos = (existente.juegos || []).map((j) => ({ ...j }))
  form.jugadores = (existente.jugadores || []).map((j) => ({ ...j }))
  form.rondas = (existente.rondas || []).map((r) => ({
    ...r,
    juego: { ...(r.juego || {}) },
    incluidos: [...(r.incluidos || [])],
    resultados: Object.fromEntries(Object.entries(r.resultados || {}).map(([k, v]) => [k, { ...v }])),
  }))
  form.partidaId = existente.partidaId || form.partidaId
  form.creada = existente.creada || ''
  form.fondo = existente.fondo || FONDO_PERFIL_DEFECTO
  form.fondoDibujo = existente.fondoDibujo || DIBUJO_PARTIDA_DEFECTO
}

async function cargar() {
  cargando.value = true
  try {
    await Promise.all([
      leerJuegos().then((doc) => {
        if (doc && typeof doc === 'object') {
          misJuegos.tengo = limpiarLista(doc.tengo)
          misJuegos.quieroJugar = limpiarLista(doc.quieroJugar)
          misJuegos.noQuieroJugar = limpiarLista(doc.noQuieroJugar)
        }
      }).catch(() => {}),
      cargarCredencial().catch(() => {}),
      cargarSiguiendo().then(() => Promise.all(siguiendo.map((s) => cargarJugador(s.direccion).catch(() => {})))).catch(() => {}),
    ])
    const idEditar = String(route.query.id || '').trim()
    if (idEditar) {
      const propias = await listarJugadasDe(mi.value).catch(() => [])
      const existente = propias.find((x) => String(x.id) === idEditar)
      if (existente) aplicarJugadaExistente(existente)
    }
    const idPartida = String(route.query.partida || '').trim()
    if (idPartida) {
      let p = null
      if (route.query.privada) {
        await cargarPrivadas().catch(() => {})
        p = privadas.find((x) => String(x.id) === idPartida) || null
      } else {
        await cargarPartidas().catch(() => {})
        p = partidas.find((x) => String(x.id) === idPartida) || null
        if (!p) p = await leerPartidaPublica(idPartida).catch(() => null)
      }
      if (p) {
        const apuntes = await cargarApuntes(idPartida).catch(() => [])
        form.partidaId = idPartida
        form.fecha = String(p.fecha || '') || hoyLocal()
        form.titulo = String(p.titulo || '')
        form.lugar = String(p.lugar || '')
        form.juegos = (p.juegos || []).map((j) => ({ id: Number(j.id) || 0, nombre: String(j.nombre || '') })).filter((j) => j.nombre)
        form.jugadores = participantesDe(p, apuntes).map((d) => ({ tipo: 'usuario', direccion: d }))
        form.fondo = p.fondo || FONDO_PERFIL_DEFECTO
        form.fondoDibujo = p.fondoDibujo || DIBUJO_PARTIDA_DEFECTO
      }
      const propias = await listarJugadasDe(mi.value).catch(() => [])
      const existente = propias.find((x) => String(x.partidaId) === idPartida)
      if (existente) aplicarJugadaExistente(existente)
    }
    if (!form.jugadores.length && mi.value) form.jugadores.push({ tipo: 'usuario', direccion: mi.value })
  } finally {
    cargando.value = false
  }
}

async function guardar() {
  error.value = ''
  if (!form.fecha) { error.value = t('Escribe la fecha en la que jugaste.'); return }
  if (!form.lugar.trim()) { error.value = t('Escribe dónde jugaste.'); return }
  if (!form.juegos.length) { error.value = t('Añade al menos un juego.'); return }
  if (!form.jugadores.length) { error.value = t('Añade al menos una persona que jugara.'); return }
  guardando.value = true
  try {
    const doc = await guardarJugada({
      id: form.id,
      fecha: form.fecha,
      lugar: form.lugar.trim(),
      titulo: form.titulo.trim(),
      notas: form.notas.trim(),
      juegos: form.juegos.map((j) => ({ id: Number(j.id) || 0, nombre: j.nombre })),
      rondas: form.rondas.map((r) => ({
        id: r.id,
        juego: { id: Number(r.juego?.id) || 0, nombre: r.juego?.nombre || '' },
        cooperativo: Boolean(r.cooperativo),
        resultadoCoop: r.resultadoCoop || '',
        incluidos: [...r.incluidos],
        resultados: Object.fromEntries(Object.entries(r.resultados || {}).map(([k, v]) => [k, { gana: v.gana, puntos: String(v.puntos || '') }])),
        notas: String(r.notas || ''),
      })),
      jugadores: form.jugadores.map((j) => (j.tipo === 'usuario'
        ? { tipo: 'usuario', direccion: j.direccion }
        : { tipo: 'externo', nombre: j.nombre })),
      partidaId: form.partidaId,
      creada: form.creada,
      fondo: form.fondo,
      fondoDibujo: form.fondoDibujo,
    })
    if (volverPartida.value) {
      router.push({ name: 'partida', params: { id: volverPartida.value } })
    } else {
      router.push(rutaJugadaDeJugador(mi.value, doc.id))
    }
  } catch (e) {
    error.value = e.message || t('No se ha podido guardar la sesión de juego.')
  } finally {
    guardando.value = false
  }
}

onMounted(cargar)
</script>

<template>
  <section
    class="caja tarjeta-partida relative overflow-hidden"
    :class="[claseFondoPerfil(form.fondo), claseDibujoPartida(form.fondoDibujo)]"
  >
    <div class="min-w-0">
      <h1 class="text-xl font-bold">{{ form.id ? $t('Editar sesión de juego') : $t('Registrar sesión de juego') }}</h1>
      <p class="ayuda mt-1">{{ $t('Apunta los juegos, el lugar y quienes jugasteis.') }}</p>
    </div>

    <p v-if="cargando" class="mt-4 text-center text-sm text-tenue">{{ $t('Cargando…') }}</p>
    <form v-else class="mt-4 pila-ancha" @submit.prevent="guardar">
      <div>
        <span class="etiqueta">{{ $t('Juegos jugados') }}</span>
        <div class="flex flex-wrap gap-3">
          <input
            id="j-juego"
            v-model="consulta"
            class="campo min-w-0 flex-1"
            type="search"
            :placeholder="$t('azul, wingspan, catan…')"
            autocomplete="off"
            @keyup.enter.prevent="aceptarSugerenciaLocal"
          />
          <button type="button" class="boton-suave" :disabled="buscando" @click="buscarJuegos">
            {{ buscando ? $t('Buscando…') : $t('Buscar') }}
          </button>
        </div>
        <div v-if="form.juegos.length" class="mt-2 flex flex-wrap items-center gap-2">
          <span class="ayuda">{{ $t('En esta partida:') }}</span>
          <span v-for="(j, i) in form.juegos" :key="j.id + '-' + i" class="pastilla inline-flex items-center gap-1 py-0.5 pl-2.5 pr-1">
            <span class="mr-0.5 break-words">{{ j.nombre }}</span>
            <button
              type="button"
              class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-sm leading-none text-peligro"
              :aria-label="$t('Quitar')"
              @click="quitarJuego(i)"
            >×</button>
          </span>
        </div>
        <ul v-if="!buscado && sugerencias.length" class="mt-3 pila">
          <li v-for="j in sugerencias" :key="j.id" class="border-t border-borde pt-2 pb-1">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span class="min-w-0 flex-1 text-sm text-texto break-words">{{ j.nombre }}</span>
              <button
                type="button"
                class="boton-suave px-3 py-1 text-xs"
                :class="{ 'boton-activo': seleccionado(j.id) }"
                @click="alternarJuego(j)"
              >{{ seleccionado(j.id) ? $t('Añadido ✓') : $t('+ Añadir') }}</button>
            </div>
          </li>
        </ul>
        <p v-if="errorBusqueda" class="mt-2 text-sm text-peligro">{{ errorBusqueda }}</p>
        <template v-if="buscado">
          <p class="ayuda mt-3">{{ resumenBusqueda }}</p>
          <ul v-if="resultados.length" class="mt-3 pila">
            <li v-for="j in resultados" :key="j.id" class="border-t border-borde pt-2 pb-1">
              <p class="text-sm text-texto break-words">{{ j.nombre }}<span v-if="j.anio" class="text-tenue"> ({{ j.anio }})</span></p>
              <div class="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  class="boton-suave px-3 py-1 text-xs"
                  :class="{ 'boton-activo': seleccionado(j.id) }"
                  @click="alternarJuego(j)"
                >{{ seleccionado(j.id) ? $t('Añadido ✓') : $t('+ Añadir') }}</button>
              </div>
            </li>
          </ul>
          <p v-else class="mt-2 text-sm text-tenue">{{ $t('Ningún juego con ese nombre.') }}</p>
        </template>
      </div>

      <div>
        <label class="etiqueta" for="j-titulo">{{ $t('Título (opcional)') }}</label>
        <input id="j-titulo" v-model="form.titulo" class="campo" type="text" :placeholder="$t('Si lo dejas vacío, se usan los juegos')" />
      </div>

      <div>
        <span class="etiqueta">{{ $t('Fechas rápidas') }}</span>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="d in diasRapidos"
            :key="d.fecha"
            type="button"
            class="boton-dia"
            :class="{ activo: form.fecha === d.fecha }"
            :title="d.titulo"
            :aria-pressed="form.fecha === d.fecha"
            @click="form.fecha = d.fecha"
          >{{ d.etiqueta }}</button>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="etiqueta" for="j-fecha">{{ $t('Fecha') }}</label>
          <input id="j-fecha" v-model="form.fecha" class="campo" type="date" required />
        </div>
        <div>
          <label class="etiqueta" for="j-lugar">{{ $t('Dónde se jugó') }}</label>
          <input id="j-lugar" v-model="form.lugar" class="campo" type="text" :placeholder="$t('Casa de Ana, Valencia…')" required />
        </div>
      </div>

      <div class="pila">
        <span class="etiqueta">{{ $t('Quién ha jugado') }}</span>

        <div>
          <label class="ayuda" for="j-usuario">{{ $t('Usuarios de Playgamic') }}</label>
          <div class="mt-1 flex flex-wrap gap-2">
            <input
              id="j-usuario"
              v-model="usuarioNuevo"
              class="campo min-w-0 flex-1"
              type="text"
              inputmode="email"
              :placeholder="$t('usuario@servidor')"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              @keyup.enter.prevent="anadirUsuarioInput"
            />
            <button type="button" class="boton-suave" @click="anadirUsuarioInput">{{ $t('Añadir') }}</button>
          </div>
          <div v-if="seguidosDisponibles.length" class="mt-2">
            <p class="ayuda">{{ $t('Personas a las que sigues:') }}</p>
            <div class="mt-1 flex flex-wrap gap-2">
              <button
                v-for="s in seguidosDisponibles"
                :key="s.direccion"
                type="button"
                class="boton-suave px-2.5 py-1 text-xs"
                @click="anadirUsuario(s.direccion)"
              >
                <AvatarUsuario :direccion="s.direccion" tamano="size-5" letra="text-[10px]" />
                {{ jugadorDe(s.direccion)?.nombre || s.alias || s.direccion.split('@')[0] }}
              </button>
            </div>
          </div>
          <div v-if="usuariosJugadores.length" class="mt-2 flex flex-wrap gap-2">
            <span v-for="(j, i) in form.jugadores" :key="'u-' + j.direccion + '-' + i">
              <span v-if="j.tipo === 'usuario'" class="pastilla inline-flex items-center gap-1 py-1 pl-2 pr-1">
                <AvatarUsuario :direccion="j.direccion" tamano="size-5" letra="text-[10px]" />
                <span class="max-w-48 truncate">{{ jugadorDe(j.direccion)?.nombre || j.direccion }}</span>
                <button type="button" class="ml-1 px-1 text-peligro" :aria-label="$t('Quitar')" @click="quitarJugador(i)">×</button>
              </span>
            </span>
          </div>
        </div>

        <div>
          <label class="ayuda" for="j-externo">{{ $t('Gente sin cuenta de Playgamic') }}</label>
          <div class="mt-1 flex flex-wrap gap-2">
            <input
              id="j-externo"
              v-model="externoNuevo"
              class="campo min-w-0 flex-1"
              type="text"
              :placeholder="$t('Nombre de la persona')"
              autocomplete="off"
              @keyup.enter.prevent="anadirExterno"
            />
            <button type="button" class="boton-suave" @click="anadirExterno">{{ $t('Añadir') }}</button>
          </div>
          <div v-if="externosJugadores.length" class="mt-2 flex flex-wrap gap-2">
            <span v-for="(j, i) in form.jugadores" :key="'e-' + j.nombre + '-' + i">
              <span v-if="j.tipo === 'externo'" class="pastilla inline-flex items-center gap-1 py-1 pl-2.5 pr-1">
                {{ j.nombre }}
                <button type="button" class="ml-1 px-1 text-peligro" :aria-label="$t('Quitar')" @click="quitarJugador(i)">×</button>
              </span>
            </span>
          </div>
          <p v-if="errorJugador" class="mt-2 text-sm text-peligro">{{ errorJugador }}</p>
        </div>
      </div>

      <div class="pila">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="etiqueta">{{ $t('Partidas de la sesión') }}</span>
          <button type="button" class="boton-suave px-3 py-1.5 text-xs" :disabled="!form.juegos.length" @click="anadirRonda">
            <i class="fa-solid fa-plus" aria-hidden="true"></i> {{ $t('Añadir partida') }}
          </button>
        </div>
        <p class="ayuda">{{ $t('Registra cada partida jugada: juego, quién jugó, quién ganó o perdió y la puntuación.') }}</p>
        <p v-if="!form.juegos.length" class="ayuda">{{ $t('Añade primero algún juego arriba.') }}</p>
        <p v-else-if="!form.rondas.length" class="ayuda">{{ $t('Todavía no has añadido ninguna partida a la sesión.') }}</p>
        <div v-for="(r, ri) in form.rondas" :key="r.id" class="rounded-lg border border-borde bg-superficie-2 p-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-semibold text-texto">{{ $t('Partida') }} {{ ri + 1 }}</span>
            <button type="button" class="boton-peligro px-2.5 py-1 text-xs" @click="quitarRonda(ri)">{{ $t('Quitar') }}</button>
          </div>
          <div class="mt-2 grid gap-3 sm:grid-cols-2">
            <div>
              <label class="etiqueta" :for="'j-ronda-juego-' + r.id">{{ $t('Juego') }}</label>
              <select
                :id="'j-ronda-juego-' + r.id"
                class="campo"
                :value="claveJuegoRonda(r)"
                @change="cambiarJuegoRonda(r, $event.target.value)"
              >
                <option v-if="!form.juegos.some((j) => juegoClave(j) === claveJuegoRonda(r))" :value="claveJuegoRonda(r)">{{ r.juego?.nombre || $t('Sin juego') }}</option>
                <option v-for="j in form.juegos" :key="juegoClave(j)" :value="juegoClave(j)">{{ j.nombre }}</option>
              </select>
            </div>
            <label class="mt-6 flex items-center gap-2 text-sm text-texto">
              <input v-model="r.cooperativo" type="checkbox" class="accent-[var(--tono-acento)]" />
              {{ $t('Juego cooperativo') }}
            </label>
          </div>
          <div v-if="r.cooperativo" class="mt-3">
            <p class="ayuda">{{ $t('En cooperativo gana o pierde todo el grupo:') }}</p>
            <div class="mt-1 flex flex-wrap gap-2">
              <button type="button" class="boton-suave px-3 py-1 text-xs" :class="{ 'boton-activo': r.resultadoCoop === 'ganan' }" @click="elegirCoop(r, 'ganan')">{{ $t('Ganáis todos') }}</button>
              <button type="button" class="boton-suave px-3 py-1 text-xs" :class="{ 'boton-activo': r.resultadoCoop === 'pierden' }" @click="elegirCoop(r, 'pierden')">{{ $t('Perdéis todos') }}</button>
            </div>
          </div>
          <div class="mt-3">
            <p class="ayuda">{{ $t('Jugadores en esta partida:') }}</p>
            <div class="mt-1 flex flex-wrap gap-2">
              <button
                v-for="p in jugadoresSesion"
                :key="p.clave"
                type="button"
                class="boton-suave px-2.5 py-1 text-xs"
                :class="{ 'boton-activo': incluidoEnRonda(r, p.clave) }"
                :aria-pressed="incluidoEnRonda(r, p.clave)"
                @click="alternarIncluido(r, p.clave)"
              >
                <i :class="incluidoEnRonda(r, p.clave) ? 'fa-solid fa-check' : 'fa-solid fa-plus'" aria-hidden="true"></i>
                {{ nombreSesion(p) }}
              </button>
            </div>
            <p v-if="!r.incluidos.length" class="ayuda mt-1">{{ $t('Elige al menos una persona para esta partida.') }}</p>
          </div>
          <div v-if="r.incluidos.length" class="mt-3 pila">
            <div
              v-for="p in jugadoresSesion.filter((x) => r.incluidos.includes(x.clave))"
              :key="'res-' + p.clave"
              class="flex flex-col gap-2 border-t border-borde pt-2 sm:flex-row sm:items-center"
            >
              <span class="min-w-0 text-sm text-texto break-words sm:flex-1">{{ nombreSesion(p) }}</span>
              <div class="flex min-w-0 items-center gap-2">
                <template v-if="!r.cooperativo">
                  <button
                    type="button"
                    class="boton-suave shrink-0 whitespace-nowrap px-2.5 py-1 text-xs"
                    :class="{ 'boton-activo': resultadoDe(r, p.clave).gana === true }"
                    @click="marcarGana(r, p.clave, true)"
                  >{{ $t('Gana') }}</button>
                  <button
                    type="button"
                    class="boton-suave shrink-0 whitespace-nowrap px-2.5 py-1 text-xs"
                    :class="{ 'boton-activo': resultadoDe(r, p.clave).gana === false }"
                    @click="marcarGana(r, p.clave, false)"
                  >{{ $t('Pierde') }}</button>
                </template>
                <input
                  v-model="resultadoDe(r, p.clave).puntos"
                  class="campo min-w-0 w-auto flex-1 sm:w-32 sm:flex-none md:w-40"
                  type="text"
                  :aria-label="$t('Puntuación de {nombre}', { nombre: nombreSesion(p) })"
                  :placeholder="$t('Puntuación')"
                />
              </div>
            </div>
          </div>
          <div class="mt-3">
            <label class="ayuda" :for="'j-ronda-notas-' + r.id">{{ $t('Notas de esta partida') }}</label>
            <input :id="'j-ronda-notas-' + r.id" v-model="r.notas" class="campo" type="text" :placeholder="$t('Opcional')" />
          </div>
        </div>
      </div>

      <div class="pila">
        <div class="mt-3">
          <p class="etiqueta">{{ $t('Fondo de la sesión') }}</p>
          <div class="grid grid-cols-4 gap-2 sm:grid-cols-8">
            <button
              v-for="f in FONDOS_PERFIL"
              :key="f.id"
              type="button"
              class="muestra-fondo h-10 rounded-xl border-2 transition"
              :class="[claseFondoPerfil(f.id), form.fondo === f.id ? 'border-acento ring-2 ring-acento/40' : 'border-borde hover:border-acento/60']"
              :aria-label="f.nombre === 'Sin fondo' ? $t('Sin fondo') : $t('crear.ariaFondo', { nombre: $t(f.nombre) })"
              :title="$t(f.nombre)"
              :aria-pressed="form.fondo === f.id"
              @click="form.fondo = f.id"
            ></button>
          </div>
        </div>
        <div class="mt-3">
          <p class="etiqueta">{{ $t('Dibujo de la sesión') }}</p>
          <div class="grid grid-cols-4 gap-2">
            <button
              v-for="d in DIBUJOS_PARTIDA"
              :key="d.id"
              type="button"
              class="tarjeta-partida muestra-dibujo relative flex h-14 items-center justify-center rounded-xl border-2 transition"
              :class="[claseDibujoPartida(d.id), form.fondoDibujo === d.id ? 'border-acento ring-2 ring-acento/40' : 'border-borde hover:border-acento/60']"
              :aria-label="d.id === 'ninguno' ? $t('Sin dibujo') : $t('crear.ariaDibujo', { nombre: $t(d.nombre) })"
              :title="$t(d.nombre)"
              :aria-pressed="form.fondoDibujo === d.id"
              @click="form.fondoDibujo = d.id"
            >
              <span class="relative z-10 text-xs font-semibold text-texto">{{ $t(d.nombre) }}</span>
            </button>
          </div>
        </div>
      </div>

      <div>
        <label class="etiqueta" for="j-notas">{{ $t('Notas (opcional)') }}</label>
        <textarea id="j-notas" v-model="form.notas" class="campo" rows="2" :placeholder="$t('Cómo fue la partida, quién ganó…')"></textarea>
      </div>

      <p v-if="error" class="text-sm text-peligro">{{ error }}</p>
      <div class="flex flex-wrap gap-3">
        <button type="submit" class="boton-principal" :disabled="guardando">
          {{ guardando ? $t('Guardando…') : $t('Guardar sesión de juego') }}
        </button>
        <RouterLink :to="destinoCancelar" class="boton-suave">{{ $t('Cancelar') }}</RouterLink>
      </div>
    </form>
  </section>
</template>
