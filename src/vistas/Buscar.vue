<script setup>
import imgCrear from '../assets/crear-partida.svg'
import imgRegistrar from '../assets/registrar-jugada.svg'
import imgBuscar from '../assets/fondo-buscar-partida.svg'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { estado, distanciaKm, formatearFecha, fechaConEtiqueta } from '../estado.js'
import { leerJuegos } from '../publico.js'
import { bgg, cargarCredencial, buscar as buscarBgg } from '../bgg.js'
import { CATEGORIAS } from '../categorias.js'
import { partidas, partidasEstado, cargarPartidas, cargarApuntes, participantesDe, claveUsuario } from '../partidas.js'
import { rs, configurado, leerJson } from '../rs.js'
import {
  privadas, invitaciones, cargarPrivadas, cargarInvitaciones,
  aceptarInvitacion, descartarInvitacion, rutaPrivada,
} from '../privadas.js'
import { cargarJugador, jugadorDe, rutaPerfil } from '../jugadores.js'
import { buscarLugares } from '../lugares.js'
import { leerPerfilUbicaciones, registrarUbicacion } from '../ubicaciones.js'
import TarjetaPartida from '../componentes/TarjetaPartida.vue'
import TarjetaEsqueleto from '../componentes/TarjetaEsqueleto.vue'

const { t, locale } = useI18n()
const router = useRouter()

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

function diaDentroRango(fecha) {
  const { desde, hasta } = estado.filtros
  if (!desde && !hasta) return false
  if (desde && fecha < desde) return false
  if (hasta && fecha > hasta) return false
  return true
}

function esDiaActivo(fecha) {
  return diaDentroRango(fecha)
}

function alternarDia(fecha) {
  const actuales = diasRapidos.value.filter((d) => diaDentroRango(d.fecha)).map((d) => d.fecha)
  const siguiente = actuales.includes(fecha)
    ? actuales.filter((f) => f !== fecha)
    : [...actuales, fecha]
  if (!siguiente.length) {
    estado.filtros.desde = ''
    estado.filtros.hasta = ''
    return
  }
  siguiente.sort()
  estado.filtros.desde = siguiente[0]
  estado.filtros.hasta = siguiente[siguiente.length - 1]
}

const slideRef = ref(null)
const puedeIzq = ref(false)
const puedeDer = ref(false)

function actualizarFlechas() {
  const el = slideRef.value
  if (!el) {
    puedeIzq.value = false
    puedeDer.value = false
    return
  }
  puedeIzq.value = el.scrollLeft > 2
  puedeDer.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
}

function moverSlide(dir) {
  const el = slideRef.value
  if (!el) return
  const primera = el.querySelector(':scope > div')
  const ancho = (primera && primera.getBoundingClientRect().width) || 280
  el.scrollBy({ left: dir * (ancho + 16), behavior: 'smooth' })
}

const slideSugRef = ref(null)
const puedeIzqSug = ref(false)
const puedeDerSug = ref(false)

function actualizarFlechasSug() {
  const el = slideSugRef.value
  if (!el) {
    puedeIzqSug.value = false
    puedeDerSug.value = false
    return
  }
  puedeIzqSug.value = el.scrollLeft > 2
  puedeDerSug.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
}

function moverSlideSug(dir) {
  const el = slideSugRef.value
  if (!el) return
  const primera = el.querySelector(':scope > div')
  const ancho = (primera && primera.getBoundingClientRect().width) || 280
  el.scrollBy({ left: dir * (ancho + 16), behavior: 'smooth' })
}

const misJuegos = reactive({ tengo: [], quieroJugar: [], noQuieroJugar: [] })
const cargandoInicio = ref(true)

function limpiarLista(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((j) => j && Number.isFinite(Number(j.id)) && Number(j.id) > 0 && typeof j.nombre === 'string')
    .map((j) => ({ id: Number(j.id), nombre: j.nombre }))
}

const tieneAlguno = (p, lista) => (p?.juegos || []).some((j) => lista.includes(j.id))
const misQuiero = computed(() => misJuegos.quieroJugar.map((j) => j.id))
const misNoQuiero = computed(() => misJuegos.noQuieroJugar.map((j) => j.id))

// Relevancia según tus listas:
// 1. Juegos de "quiero jugar", por su orden (0 = el primero de la lista).
// 2. Juegos que no están en ninguna lista de preferencias.
// 3. Juegos de "no quiero jugar", por orden reverso de esa lista.
const RELEVANCIA_NEUTRAL = 1_000_000
const RELEVANCIA_NO = 2_000_000
function relevanciaDe(p) {
  const juegos = (p?.juegos || []).map((j) => j.id)
  const quiero = misQuiero.value
  const noQuiero = misNoQuiero.value
  let mejorQuiero = Infinity
  for (const id of juegos) {
    const i = quiero.indexOf(id)
    if (i >= 0 && i < mejorQuiero) mejorQuiero = i
  }
  if (mejorQuiero !== Infinity) return mejorQuiero
  let tieneNo = false
  let mejorReverso = Infinity
  for (const id of juegos) {
    const i = noQuiero.indexOf(id)
    if (i >= 0) {
      tieneNo = true
      const reverso = noQuiero.length - 1 - i
      if (reverso < mejorReverso) mejorReverso = reverso
    }
  }
  if (tieneNo) return RELEVANCIA_NO + mejorReverso
  return RELEVANCIA_NEUTRAL
}

const orden = ref('relevancia')

function compararResultados(a, b) {
  const metodo = orden.value
  const fa = `${a.fecha}T${a.hora || ''}`
  const fb = `${b.fecha}T${b.hora || ''}`
  if (metodo === 'distancia' && a.distancia !== b.distancia) return a.distancia - b.distancia
  if (metodo === 'fecha' && fa !== fb) return fa.localeCompare(fb)
  if (metodo === 'relevancia' && a.relevancia !== b.relevancia) return a.relevancia - b.relevancia
  // En caso de igualdad: preferencia (relevancia), distancia y luego fecha.
  if (a.relevancia !== b.relevancia) return a.relevancia - b.relevancia
  if (a.distancia !== b.distancia) return a.distancia - b.distancia
  return fa.localeCompare(fb)
}

async function cargarMisJuegos() {
  try {
    const documento = await leerJuegos()
    if (documento && typeof documento === 'object') {
      misJuegos.tengo = limpiarLista(documento.tengo)
      misJuegos.quieroJugar = limpiarLista(documento.quieroJugar)
      misJuegos.noQuieroJugar = limpiarLista(documento.noQuieroJugar)
    }
  } catch (e) { /* si falla, se busca sin filtrar por juegos */ }
}

const juegosFiltro = ref([])
const consultaJuego = ref('')
const resultadosJuego = ref([])
const resumenJuego = ref('')
const buscandoJuego = ref(false)
const buscadoJuego = ref(false)
const errorJuego = ref('')
const categoriasFiltro = ref([])

function normalizarTexto(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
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

const sugerenciasJuego = computed(() => {
  const q = normalizarTexto(consultaJuego.value)
  if (!q) return []
  return misJuegosUnicos()
    .filter((j) => normalizarTexto(j.nombre).includes(q))
    .sort((a, b) => (b.prioridad || 0) - (a.prioridad || 0))
    .slice(0, 8)
})

const mostrarSugerencias = computed(() => Boolean(consultaJuego.value.trim()) && sugerenciasJuego.value.length > 0 && !buscadoJuego.value)

function elegirSugerencia(juego) {
  if (!juego) return
  if (!seleccionadoJuego(juego.id)) alternarJuegoFiltro(juego)
  consultaJuego.value = ''
}

function aceptarAutocompletado() {
  if (!consultaJuego.value.trim()) return
  const juego = sugerenciasJuego.value.find((j) => !seleccionadoJuego(j.id)) || sugerenciasJuego.value[0]
  if (juego) elegirSugerencia(juego)
}

watch(consultaJuego, () => {
  if (buscadoJuego.value) {
    buscadoJuego.value = false
    resultadosJuego.value = []
    resumenJuego.value = ''
    errorJuego.value = ''
  }
})

function seleccionadoJuego(id) {
  return juegosFiltro.value.some((j) => j.id === id)
}

function alternarJuegoFiltro(juego) {
  const i = juegosFiltro.value.findIndex((j) => j.id === juego.id)
  if (i >= 0) juegosFiltro.value.splice(i, 1)
  else juegosFiltro.value.push({ id: juego.id, nombre: juego.nombre })
}

function quitarJuegoFiltro(juego) {
  const i = juegosFiltro.value.findIndex((j) => j.id === juego.id)
  if (i >= 0) juegosFiltro.value.splice(i, 1)
}

function alternarCategoriaFiltro(nombre) {
  const i = categoriasFiltro.value.indexOf(nombre)
  if (i >= 0) categoriasFiltro.value.splice(i, 1)
  else categoriasFiltro.value.push(nombre)
}

async function buscarJuegosFiltro() {
  const q = consultaJuego.value.trim()
  if (q.length < 2) {
    errorJuego.value = t('Escribe al menos dos letras para buscar.')
    return
  }
  errorJuego.value = ''
  buscandoJuego.value = true
  buscadoJuego.value = false
  const nq = normalizarTexto(q)
  const encontrados = new Map()
  for (const j of misJuegosUnicos()) {
    if (normalizarTexto(j.nombre).includes(nq)) encontrados.set(j.id, { id: j.id, nombre: j.nombre, anio: '' })
  }
  const enListas = encontrados.size
  if (bgg.token) {
    try {
      const deBgg = await buscarBgg(q)
      for (const r of deBgg) {
        if (!encontrados.has(r.id)) encontrados.set(r.id, { id: r.id, nombre: r.nombre, anio: r.anio || '' })
      }
    } catch (e) {
      errorJuego.value = e.message || t('No se ha podido buscar en BGG.')
    }
  } else {
    errorJuego.value = t('Sin credencial de BGG en el almacén del servidor: se busca solo en tus listas.')
  }
  resultadosJuego.value = [...encontrados.values()]
  const totalBgg = resultadosJuego.value.length - enListas
  resumenJuego.value = t('crear.resumenBusqueda', { enListas, totalBgg })
  buscadoJuego.value = true
  buscandoJuego.value = false
}

function km(n) {
  return n < 1 ? `${Math.round(n * 1000)} m` : `${n.toFixed(1).replace('.', ',')} km`
}

function distanciaDe(p) {
  if (!p || typeof p.lat !== 'number' || typeof p.lng !== 'number') return null
  return distanciaKm(estado.ubicacion.lat, estado.ubicacion.lng, p.lat, p.lng)
}

// ---- Arriba de la página: mis partidas, a las que voy e invitaciones ----
const listo = computed(() => configurado())
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const misApuntes = ref(new Set())
const aceptando = ref('')
const errorInvitacion = ref('')

async function cargarMisApuntes() {
  const set = new Set()
  const m = mi.value
  if (!m) {
    misApuntes.value = set
    return
  }
  const ids = [...partidas.map((p) => p.id), ...privadas.map((x) => x.id)]
  await Promise.all(ids.map(async (id) => {
    try {
      const { documento } = await leerJson('servidor', `public/playgamic/apuntes/${id}/${claveUsuario(m)}.json`)
      if (documento && String(documento.autor || '').toLowerCase() === m) set.add(id)
    } catch (e) { /* sin apunte */ }
  }))
  misApuntes.value = set
}

const misPartidas = computed(() => {
  if (!listo.value) return []
  const items = []
  const vistos = new Set()
  for (const p of privadas) {
    const organiza = String(p.anfitrion || '').toLowerCase() === mi.value
    const etiqueta = organiza ? t('Organizo') : (misApuntes.value.has(p.id) ? t('Voy a jugar') : t('Con acceso'))
    items.push({
      key: 'priv-' + p.id, id: p.id, p,
      ruta: rutaPrivada(p.id, p.anfitrion), etiqueta, privada: true,
    })
    vistos.add(p.id)
  }
  for (const p of partidas) {
    if (vistos.has(p.id)) continue
    const autor = String(p.autor || '').toLowerCase()
    if (autor === mi.value) {
      items.push({ key: 'pub-' + p.id, id: p.id, p, ruta: `/partida/${p.id}`, etiqueta: t('Organizo'), privada: false })
    } else if (misApuntes.value.has(p.id)) {
      items.push({ key: 'pub-' + p.id, id: p.id, p, ruta: `/partida/${p.id}`, etiqueta: t('Voy a jugar'), privada: false })
    }
  }
  const hoy = claveDiaLocal(new Date())
  return items
    .filter((x) => !x.p.fecha || x.p.fecha >= hoy)
    .sort((a, b) => `${a.p.fecha}T${a.p.hora || ''}`.localeCompare(`${b.p.fecha}T${b.p.hora || ''}`))
})

const haySlide = computed(() => listo.value)

const invitacionesVisibles = computed(() => {
  const hoy = claveDiaLocal(new Date())
  return invitaciones.filter((inv) => !inv.fecha || inv.fecha >= hoy)
})

watch(
  () => [misPartidas.length, invitaciones.length, cargandoInicio.value],
  async () => {
    await nextTick()
    actualizarFlechas()
    actualizarFlechasSug()
  },
)

onMounted(async () => {
  await nextTick()
  actualizarFlechas()
  window.addEventListener('resize', actualizarFlechas)
  window.addEventListener('resize', actualizarFlechasSug)
})

const idsMias = computed(() => new Set([
  ...misPartidas.value.map((x) => x.id),
  ...invitaciones.map((x) => x.partida),
]))

// Sugerencias: lo que quiero jugar y lo que tengo cerca (10 km), sin las mías.
const sugeridas = computed(() => {
  const hoy = new Date().toISOString().slice(0, 10)
  const excluidas = idsMias.value
  return partidas
    .filter((p) => !excluidas.has(p.id))
    .filter((p) => !p.fecha || p.fecha >= hoy)
    .map((p) => ({
      ...p,
      distancia: distanciaDe(p),
      relevancia: relevanciaDe(p),
      noQuerido: tieneAlguno(p, misNoQuiero.value),
    }))
    .filter((p) => !p.noQuerido && p.distancia !== null)
    .filter((p) => p.relevancia < RELEVANCIA_NEUTRAL || p.distancia <= 10)
    .sort((a, b) =>
      (a.relevancia !== b.relevancia ? a.relevancia - b.relevancia : 0)
      || a.distancia - b.distancia
      || `${a.fecha}T${a.hora || ''}`.localeCompare(`${b.fecha}T${b.hora || ''}`))
    .slice(0, 6)
})

watch(
  () => sugeridas.value.length,
  async () => {
    await nextTick()
    actualizarFlechasSug()
  },
)

const idsFueraDeBusqueda = computed(() => new Set([
  ...idsMias.value,
  ...sugeridas.value.map((p) => p.id),
]))

const catalogoBusqueda = computed(() => {
  const lista = partidas.map((p) => ({ ...p, ruta: `/partida/${p.id}`, privada: false, etiqueta: '' }))
  for (const p of privadas) {
    const organiza = String(p.anfitrion || '').toLowerCase() === mi.value
    const etiqueta = organiza ? t('Organizo') : (misApuntes.value.has(p.id) ? t('Voy a jugar') : t('Con acceso'))
    lista.push({ ...p, ruta: rutaPrivada(p.id, p.anfitrion), privada: true, etiqueta })
  }
  return lista
})

const resultados = computed(() => {
  const { texto, radio, desde, hasta, minimo } = estado.filtros
  const hoy = claveDiaLocal(new Date())
  const q = normalizarTexto(consultaJuego.value)
  const cats = categoriasFiltro.value
  const games = juegosFiltro.value
  return catalogoBusqueda.value
    .map((p) => ({
      ...p,
      distancia: distanciaDe(p),
      noQuerido: tieneAlguno(p, misNoQuiero.value),
      relevancia: relevanciaDe(p),
    }))
    .filter((p) => {
      if (radio && p.distancia !== null && p.distancia > radio) return false
      if (q && !(p.juegos || []).some((j) => normalizarTexto(j.nombre).includes(q))) return false
      if (games.length && !games.every((sel) => (p.juegos || []).some((j) => j.id === sel.id))) return false
      if (cats.length && !cats.every((c) => (p.categorias || []).includes(c))) return false
      if (texto.trim()) return false
      if (p.fecha && p.fecha < hoy) return false
      if (desde && p.fecha < desde) return false
      if (hasta && p.fecha > hasta) return false
      if (minimo && p.maximo < minimo) return false
      return true
    })
    .sort(compararResultados)
})

// Sitios guardados en el perfil privado; desde aquí se cambia el sitio de búsqueda.
const sitios = ref([])
const cambiarSitio = ref(false)
const ub = reactive({ texto: '', resultados: [], buscando: false, buscado: false, error: '' })

async function cargarSitios(aplicarUltima = false) {
  const perfil = await leerPerfilUbicaciones()
  sitios.value = perfil.ubicaciones
  if (aplicarUltima && perfil.ultima) {
    estado.ubicacion = { nombre: perfil.ultima.nombre, lat: perfil.ultima.lat, lng: perfil.ultima.lng }
  }
}

async function usarSitio(s) {
  estado.ubicacion = { nombre: s.nombre, lat: s.lat, lng: s.lng }
  const perfil = await registrarUbicacion(estado.ubicacion)
  if (perfil) sitios.value = perfil.ubicaciones
  cambiarSitio.value = false
}

async function buscarUbicacion() {
  ub.error = ''
  ub.buscado = false
  ub.buscando = true
  try {
    ub.resultados = await buscarLugares(ub.texto)
    ub.buscado = true
  } catch (e) {
    ub.resultados = []
    ub.error = e.message || t('No se ha podido buscar el lugar.')
  } finally {
    ub.buscando = false
  }
}

async function usarLugar(r) {
  estado.ubicacion = { nombre: r.corto, lat: r.lat, lng: r.lng }
  const perfil = await registrarUbicacion(estado.ubicacion)
  if (perfil) sitios.value = perfil.ubicaciones
  ub.resultados = []
  ub.texto = ''
  ub.error = ''
  ub.buscado = false
  cambiarSitio.value = false
}

// Personas apuntadas por partida y sus avatares públicos, para las fichas.
const apuntesPorPartida = reactive({})

async function cargarParticipantes() {
  const fuentes = [...partidas, ...privadas]
  await Promise.all(fuentes.map(async (p) => {
    await cargarJugador(p.autor || p.anfitrion)
    let apuntes = []
    try { apuntes = await cargarApuntes(p.id) } catch (e) { apuntes = [] }
    apuntesPorPartida[p.id] = apuntes
    await Promise.all(participantesDe(p, apuntes).map((d) => cargarJugador(d)))
  }))
}

function participantesFicha(p) {
  return participantesDe(p, apuntesPorPartida[p.id] || [])
}

function rutaInvitacion(inv) {
  if (inv.privada && inv.claveB64) return `${rutaPrivada(inv.partida, inv.anfitrion)}#k=${encodeURIComponent(inv.claveB64)}`
  return `/partida/${inv.partida}`
}

function abrirInvitacion(inv) {
  if (!inv?.partida) return
  router.push(rutaInvitacion(inv))
}

async function aceptarInvitacionDe(inv) {
  if (aceptando.value) return
  aceptando.value = inv.ruta
  errorInvitacion.value = ''
  try {
    await aceptarInvitacion(inv)
    await cargarMisApuntes()
    await cargarParticipantes()
  } catch (e) {
    errorInvitacion.value = e.message || t('No se ha podido aceptar la invitación.')
  } finally {
    aceptando.value = ''
  }
}

onMounted(async () => {
  try {
    cargarMisJuegos()
    cargarCredencial()
    cargarSitios(true)
    await cargarPartidas()
    if (listo.value) {
      try { await Promise.all([cargarPrivadas(), cargarInvitaciones()]) } catch (e) { /* cada una lleva su error */ }
      await cargarMisApuntes()
    }
    await cargarParticipantes()
    await Promise.all(invitaciones.map(async (inv) => {
      await cargarJugador(inv.de)
      await cargarJugador(inv.anfitrion)
    }))
  } finally {
    cargandoInicio.value = false
  }
})
</script>

<template>
  <section class="pila-ancha">
    <!-- Arriba del todo: slide con mis partidas y las invitaciones -->
    <section v-if="cargandoInicio && listo" class="pila" aria-busy="true">
      <span class="sr-only">{{ $t('Cargando…') }}</span>
      <div class="esqueleto h-7 w-40"></div>
      <div class="slide-marco -mx-4">
        <div class="slide-x flex gap-4 overflow-hidden pb-2">
          <div class="tarjeta-slide ml-[2.3rem] flex shrink-0"><TarjetaEsqueleto /></div>
          <div class="tarjeta-slide flex shrink-0"><TarjetaEsqueleto /></div>
        </div>
      </div>
    </section>
    <section v-else-if="haySlide" class="pila">
      <h2 class="text-lg font-bold">{{ $t('Mis partidas') }}</h2>
      <div class="slide-marco -mx-4">
        <div ref="slideRef" class="slide-x slide-centrado flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2" @scroll="actualizarFlechas">
        <div
          v-for="item in misPartidas"
          :key="item.key"
          class="tarjeta-slide flex shrink-0"
        >
          <TarjetaPartida
            :p="item.p"
            :ruta="item.ruta"
            :etiqueta="item.etiqueta"
            :privada="item.privada"
            :distancia="distanciaDe(item.p)"
            :participantes="participantesFicha(item.p)"
            :no-querido="tieneAlguno(item.p, misNoQuiero)"
          />
        </div>
        <div
          v-for="inv in invitacionesVisibles"
          :key="inv.ruta"
          class="tarjeta-slide flex shrink-0"
        >
          <article
            class="caja tarjeta-partida flex h-full w-full cursor-pointer flex-col border-acento/50"
            role="link"
            tabindex="0"
            @click="abrirInvitacion(inv)"
            @keyup.enter="abrirInvitacion(inv)"
          >
            <div class="flex flex-wrap items-start justify-between gap-1.5">
              <h3 class="min-w-0 font-titulo text-lg font-bold text-texto break-words">{{ inv.titulo }}</h3>
              <span class="flex shrink-0 flex-wrap gap-1">
                <span v-if="inv.privada" class="pastilla pastilla-bien">{{ $t('Privada') }}</span>
                <span class="pastilla">{{ $t('Invitado') }}</span>
              </span>
            </div>
            <p class="mt-1 text-sm text-texto">
              <strong>{{ fechaConEtiqueta(inv.fecha) }}</strong> · {{ inv.hora }}
            </p>
            <p class="text-sm text-tenue break-words">{{ inv.lugar }}</p>
            <p class="mt-2 text-xs text-tenue break-words">
              {{ $t('te invita') }}
              <RouterLink :to="rutaPerfil(inv.de)" class="boton-enlace" @click.stop>{{ jugadorDe(inv.de)?.nombre || inv.de }}</RouterLink>
            </p>
            <div class="mt-auto flex gap-2 pt-3">
              <button
                type="button"
                class="boton-principal flex-1 px-3 py-2 text-sm"
                :disabled="aceptando === inv.ruta"
                @click.stop="aceptarInvitacionDe(inv)"
              >{{ aceptando === inv.ruta ? $t('Aceptando…') : $t('Aceptar') }}</button>
              <button
                type="button"
                class="boton-suave flex-1 px-3 py-2 text-sm"
                @click.stop="descartarInvitacion(inv)"
              >{{ $t('Descartar') }}</button>
            </div>
          </article>
        </div>
        <div
          class="tarjeta-slide flex shrink-0"
        >
          <RouterLink
            to="/crear"
            class="group relative flex h-full min-h-40 w-full cursor-pointer items-end overflow-hidden rounded-caja border border-borde bg-superficie text-left shadow-sm transition hover:border-acento hover:shadow-md active:scale-[0.98]"
          >
            <img
              :src="imgCrear"
              alt=""
              class="absolute inset-0 size-full object-cover transition duration-300 group-hover:scale-105"
            />
            <span class="velo-boton absolute inset-0"></span>
            <span class="relative z-10 p-3 font-titulo text-xl font-bold leading-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] sm:p-4 sm:text-2xl">
              {{ $t('＋ Crear partida') }}
            </span>
          </RouterLink>
        </div>
        <div
          class="tarjeta-slide flex shrink-0"
        >
          <RouterLink
            to="/historial/nueva"
            class="group relative flex h-full min-h-40 w-full cursor-pointer items-end overflow-hidden rounded-caja border border-borde bg-superficie text-left shadow-sm transition hover:border-acento hover:shadow-md active:scale-[0.98]"
          >
            <img
              :src="imgRegistrar"
              alt=""
              class="absolute inset-0 size-full object-cover transition duration-300 group-hover:scale-105"
            />
            <span class="velo-boton absolute inset-0"></span>
            <span class="relative z-10 p-3 font-titulo text-xl font-bold leading-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] sm:p-4 sm:text-2xl">
              {{ $t('＋ Registrar partida jugada') }}
            </span>
          </RouterLink>
        </div>
        </div>
        <button
          type="button"
          class="flecha-slide flecha-izq"
          :aria-label="$t('Desplazar partidas a la izquierda')"
          :disabled="!puedeIzq"
          @click="moverSlide(-1)"
        ><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
        <button
          type="button"
          class="flecha-slide flecha-der"
          :aria-label="$t('Desplazar partidas a la derecha')"
          :disabled="!puedeDer"
          @click="moverSlide(1)"
        ><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
      </div>
      <p v-if="errorInvitacion" class="text-sm text-peligro">{{ errorInvitacion }}</p>
    </section>

    <!-- Sugerencias: lo que quiero jugar y lo que está cerca -->
    <section v-if="cargandoInicio" class="pila" aria-busy="true">
      <span class="sr-only">{{ $t('Cargando…') }}</span>
      <div class="esqueleto h-7 w-40"></div>
      <div class="slide-marco -mx-4">
        <div class="slide-x flex gap-4 overflow-hidden pb-2">
          <div class="tarjeta-slide ml-[2.3rem] flex shrink-0"><TarjetaEsqueleto /></div>
          <div class="tarjeta-slide flex shrink-0"><TarjetaEsqueleto /></div>
        </div>
      </div>
    </section>
    <section v-else-if="sugeridas.length" class="pila">
      <h2 class="text-lg font-bold">{{ $t('Sugeridas para ti') }}</h2>
      <div class="slide-marco -mx-4">
        <div
          ref="slideSugRef"
          class="slide-x slide-centrado flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
          @scroll="actualizarFlechasSug"
        >
          <div v-for="p in sugeridas" :key="'sug-' + p.id" class="tarjeta-slide flex shrink-0">
            <TarjetaPartida
              :p="p"
              :ruta="`/partida/${p.id}`"
              :distancia="p.distancia"
              :participantes="participantesFicha(p)"
              :no-querido="p.noQuerido"
            />
          </div>
        </div>
        <button
          type="button"
          class="flecha-slide flecha-izq"
          :aria-label="$t('Desplazar sugerencias a la izquierda')"
          :disabled="!puedeIzqSug"
          @click="moverSlideSug(-1)"
        ><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
        <button
          type="button"
          class="flecha-slide flecha-der"
          :aria-label="$t('Desplazar sugerencias a la derecha')"
          :disabled="!puedeDerSug"
          @click="moverSlideSug(1)"
        ><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
      </div>
    </section>

    <!-- Búsqueda de otras partidas -->
    <div data-caja-buscar class="caja buscador-card scroll-mt-20">
      <img :src="imgBuscar" alt="" aria-hidden="true" class="buscador-fondo" />
      <span class="buscador-velo" aria-hidden="true"></span>
      <h1 class="text-xl font-bold">{{ $t('Buscar partidas') }}</h1>
      <i18n-t keypath="buscandoDesde" tag="p" class="ayuda mt-1">
        <template #lugar>
          <strong class="text-texto">{{ estado.ubicacion.nombre }}</strong>
        </template>
      </i18n-t>
      <button
        type="button"
        class="boton-suave mt-2 px-3 py-1.5 text-xs"
        :aria-expanded="cambiarSitio"
        @click="cambiarSitio = !cambiarSitio"
      >{{ cambiarSitio ? $t('Cerrar') : $t('Cambiar de sitio') }}</button>
      <div v-if="cambiarSitio" class="mt-3 border-t border-borde pt-3 pila">
        <div v-if="sitios.length">
          <p class="etiqueta">{{ $t('Tus sitios') }}</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="s in sitios"
              :key="s.id"
              type="button"
              class="boton-suave px-3 py-1.5 text-xs"
              @click="usarSitio(s)"
            >{{ s.nombre }}</button>
          </div>
        </div>
        <div>
          <label class="etiqueta" for="b-lugar">{{ $t('Otro sitio o dirección') }}</label>
          <div class="flex flex-wrap gap-3">
            <input
              id="b-lugar"
              v-model="ub.texto"
              class="campo min-w-0 flex-1"
              type="search"
              :placeholder="$t('Valencia, plaza del Ayuntamiento…')"
              @keyup.enter.prevent="buscarUbicacion"
            />
            <button type="button" class="boton-suave" :disabled="ub.buscando" @click="buscarUbicacion">
              {{ ub.buscando ? $t('Buscando…') : $t('Buscar lugar') }}
            </button>
          </div>
          <p v-if="ub.error" class="mt-2 text-sm text-peligro">{{ ub.error }}</p>
          <ul v-if="ub.resultados.length" class="mt-3 pila">
            <li v-for="(r, i) in ub.resultados" :key="i" class="border-t border-borde pt-2">
              <button type="button" class="w-full text-left" @click="usarLugar(r)">
                <span class="block text-sm text-texto break-words">{{ r.corto }}</span>
                <span class="block text-xs text-tenue break-words">{{ r.nombre }}</span>
              </button>
            </li>
          </ul>
          <p v-else-if="ub.buscado && !ub.buscando" class="mt-2 text-sm text-tenue">
            {{ $t('Ningún sitio con ese nombre. Prueba con la ciudad también.') }}
          </p>
        </div>
      </div>

      <div class="mt-4 grid gap-3 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label class="etiqueta" for="f-juego">{{ $t('Juegos') }}</label>
          <div class="relative">
            <div class="flex flex-wrap gap-3">
              <input
                id="f-juego"
                v-model="consultaJuego"
                class="campo min-w-0 flex-1"
                type="search"
                :placeholder="$t('azul, wingspan, catan…')"
                autocomplete="off"
                role="combobox"
                aria-autocomplete="list"
                :aria-expanded="mostrarSugerencias"
                aria-controls="lista-sugerencias-juego"
                @keyup.enter.prevent="aceptarAutocompletado"
              />
              <button type="button" class="boton-suave" :disabled="buscandoJuego" @click="buscarJuegosFiltro">
                {{ buscandoJuego ? $t('Buscando…') : $t('Buscar') }}
              </button>
            </div>
            <div
              v-if="mostrarSugerencias"
              id="lista-sugerencias-juego"
              role="listbox"
              class="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-caja border border-borde bg-superficie p-2 shadow-lg"
            >
              <button
                v-for="j in sugerenciasJuego"
                :key="j.id"
                type="button"
                role="option"
                :aria-selected="seleccionadoJuego(j.id)"
                class="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm text-texto transition hover:bg-superficie-2"
                @click="elegirSugerencia(j)"
              >
                <span class="min-w-0 break-words">{{ j.nombre }}</span>
                <i v-if="seleccionadoJuego(j.id)" class="fa-solid fa-check shrink-0 text-sm text-exito" aria-hidden="true"></i>
              </button>
            </div>
          </div>
          <div v-if="juegosFiltro.length" class="mt-2 flex flex-wrap items-center gap-2">
            <span class="ayuda">{{ $t('buscar.conJuegos') }}</span>
            <span
              v-for="j in juegosFiltro"
              :key="j.id"
              class="pastilla inline-flex items-center gap-1 py-0.5 pl-2.5 pr-1"
            >
              <span class="mr-0.5 break-words">{{ j.nombre }}</span>
              <button
                type="button"
                class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-sm leading-none text-peligro"
                :aria-label="$t('crear.quitarJuego', { juego: j.nombre })"
                :title="$t('Quitar de la partida')"
                @click="quitarJuegoFiltro(j)"
              >×</button>
            </span>
          </div>

          <p v-if="errorJuego" class="mt-2 text-sm text-peligro">{{ errorJuego }}</p>

          <template v-if="buscadoJuego">
            <p class="ayuda mt-3">{{ resumenJuego }}</p>
            <ul v-if="resultadosJuego.length" class="mt-3 pila">
              <li v-for="j in resultadosJuego" :key="j.id" class="border-t border-borde pt-2 pb-1">
                <p class="text-sm text-texto break-words">
                  {{ j.nombre }}<span v-if="j.anio" class="text-tenue"> ({{ j.anio }})</span>
                </p>
                <div class="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    class="boton-suave px-3 py-1 text-xs"
                    :class="{ 'boton-activo': seleccionadoJuego(j.id) }"
                    @click="alternarJuegoFiltro(j)"
                  >{{ seleccionadoJuego(j.id) ? $t('buscar.enLaBusqueda') : $t('buscar.anadirJuego') }}</button>
                </div>
              </li>
            </ul>
            <p v-else class="mt-2 text-sm text-tenue">{{ $t('Ningún juego con ese nombre.') }}</p>
          </template>
        </div>
        <div class="sm:col-span-2">
          <span class="etiqueta">{{ $t('buscar.categorias') }}</span>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="c in CATEGORIAS"
              :key="c.nombre"
              type="button"
              class="boton-categoria"
              :class="{ activa: categoriasFiltro.includes(c.nombre) }"
              :style="{ '--cat-color': c.color }"
              :aria-pressed="categoriasFiltro.includes(c.nombre)"
              @click="alternarCategoriaFiltro(c.nombre)"
            >
              <span aria-hidden="true">{{ c.icono }}</span>{{ $t(c.nombre) }}
            </button>
          </div>
        </div>
        <div>
          <label class="etiqueta" for="f-orden">{{ $t('Ordenar por') }}</label>
          <select id="f-orden" v-model="orden" class="campo">
            <option value="relevancia">{{ $t('Relevancia') }}</option>
            <option value="distancia">{{ $t('Cercanía') }}</option>
            <option value="fecha">{{ $t('Más próximas en fecha') }}</option>
          </select>
        </div>
        <div>
          <label class="etiqueta" for="f-radio">{{ $t('distanciaMaxima', { n: estado.filtros.radio }) }}</label>
          <input id="f-radio" v-model.number="estado.filtros.radio" class="w-full accent-[var(--tono-acento)]" type="range" min="1" max="30" step="1" />
        </div>
        <div>
          <label class="etiqueta" for="f-min">{{ $t('A partir de cuántos jugadores') }}</label>
          <input id="f-min" v-model.number="estado.filtros.minimo" class="campo" type="number" min="1" max="12" />
        </div>
        <div class="sm:col-span-2">
          <span class="etiqueta">{{ $t('Fechas rápidas') }}</span>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="d in diasRapidos"
              :key="d.fecha"
              type="button"
              class="boton-dia"
              :class="{ activo: esDiaActivo(d.fecha) }"
              :title="d.titulo"
              :aria-pressed="esDiaActivo(d.fecha)"
              @click="alternarDia(d.fecha)"
            >{{ d.etiqueta }}</button>
          </div>
        </div>
        <div>
          <label class="etiqueta" for="f-desde">{{ $t('Desde') }}</label>
          <input id="f-desde" v-model="estado.filtros.desde" class="campo" type="date" />
        </div>
        <div>
          <label class="etiqueta" for="f-hasta">{{ $t('Hasta') }}</label>
          <input id="f-hasta" v-model="estado.filtros.hasta" class="campo" type="date" />
        </div>
      </div>
    </div>

    <p v-if="!cargandoInicio && partidasEstado.error" class="caja text-sm text-peligro">{{ partidasEstado.error }}</p>

    <section v-else-if="resultados.length" class="pila">
      <p class="text-sm text-tenue">{{ $t('partidasResultados', { n: resultados.length }) }}</p>
      <div class="rejilla grid items-stretch gap-4 sm:grid-cols-2">
        <TarjetaPartida
          v-for="p in resultados"
          :key="p.id"
          :p="p"
          :ruta="p.ruta || `/partida/${p.id}`"
          :etiqueta="p.etiqueta || ''"
          :privada="Boolean(p.privada)"
          :distancia="p.distancia"
          :participantes="participantesFicha(p)"
          :no-querido="p.noQuerido"
        />
      </div>
    </section>

    <p v-else-if="!cargandoInicio" class="caja text-center text-sm text-tenue">
      {{ $t('No hay más partidas con esos filtros. Prueba a subir la distancia o quitar fechas.') }}
    </p>
  </section>
</template>
