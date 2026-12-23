<script setup>
import { onMounted, reactive, ref, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { rs } from '../rs.js'
import { nuevoId, guardarPartida, borrarPartida, partidas, cargarPartidas } from '../partidas.js'
import { crearPrivada, rutaPrivada, privadas, cargarPrivadas, actualizarPrivada, olvidarPrivadaConvertida, convertirAccesoPublicoAPrivada } from '../privadas.js'
import { buscarLugares } from '../lugares.js'
import { bgg, cargarCredencial, buscar as buscarBgg } from '../bgg.js'
import { leerJuegos, guardarJuegos } from '../publico.js'
import { leerUbicaciones, guardarUbicaciones, claveLugar, nuevoIdUbicacion } from '../ubicaciones.js'
import { CATEGORIAS } from '../categorias.js'
import {
  FONDOS_PERFIL, FONDO_PERFIL_DEFECTO, claseFondoPerfil,
  DIBUJOS_PARTIDA, DIBUJO_PARTIDA_DEFECTO, claseDibujoPartida,
} from '../avatares.js'

const router = useRouter()
const route = useRoute()
const { t, locale } = useI18n()
const editandoId = computed(() => String(route.params.id || ''))
const esEdicion = computed(() => Boolean(editandoId.value))
const partidaOriginal = ref(null)
const esPrivadaOriginal = ref(false)
const cargandoPartida = ref(false)

function claveDiaLocal(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dia}`
}

const hoyFecha = computed(() => claveDiaLocal(new Date()))
const formInicial = () => ({
  titulo: '',
  fecha: claveDiaLocal(new Date()),
  hora: '18:00',
  juegos: [],
  categorias: [],
  minimo: 2,
  maximo: 6,
  notas: '',
  privada: false,
  fondo: FONDO_PERFIL_DEFECTO,
  fondoDibujo: DIBUJO_PARTIDA_DEFECTO,
})
const form = reactive(formInicial())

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

// Lugar buscado en OpenStreetMap.
const lugar = reactive({ texto: '', resultados: [], buscando: false, buscado: false, error: '', elegido: null })

// Sitios guardados en el perfil (privado: playgamic/ubicaciones.json).
const sitios = ref([])

async function cargarSitios() {
  try {
    sitios.value = await leerUbicaciones()
  } catch (e) { /* sin historial: se busca como siempre */ }
}

function usarSitio(s) {
  lugar.elegido = { corto: s.nombre, nombre: s.nombre, lat: s.lat, lng: s.lng }
  lugar.resultados = []
  lugar.texto = ''
  lugar.error = ''
}

// Listas de la persona (public/playgamic/juegos.json en su almacén).
const misJuegos = reactive({ tengo: [], quieroJugar: [], noQuieroJugar: [] })
const cargandoListas = ref(true)
const guardando = ref(false)
const error = ref('')

// Buscador de juegos: sugerencias en vivo de mis listas y búsqueda en listas + BGG.
const consulta = ref('')
const resultados = ref([])
const resumenBusqueda = ref('')
const buscando = ref(false)
const buscado = ref(false)
const errorBusqueda = ref('')

function normalizarTexto(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function limpiarLista(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((j) => j && Number.isFinite(Number(j.id)) && Number(j.id) > 0 && typeof j.nombre === 'string')
    .map((j) => ({ id: Number(j.id), nombre: j.nombre, prioridad: Number(j.prioridad) || 0 }))
}

async function cargarListas() {
  if (!rs.almacenes.usuario?.token) {
    cargandoListas.value = false
    return
  }
  try {
    const documento = await leerJuegos()
    if (documento && typeof documento === 'object') {
      misJuegos.tengo = limpiarLista(documento.tengo)
      misJuegos.quieroJugar = limpiarLista(documento.quieroJugar)
      misJuegos.noQuieroJugar = limpiarLista(documento.noQuieroJugar)
    }
  } catch (e) {
    error.value = t('crear.errorLeerJuegos', { error: e.message || t('crear.errorDesconocido') })
  } finally {
    cargandoListas.value = false
  }
}

function estaEn(lista, id) {
  return lista.some((j) => j.id === id)
}

function seleccionado(id) {
  return form.juegos.some((j) => j.id === id)
}

function alternar(juego) {
  const i = form.juegos.findIndex((j) => j.id === juego.id)
  if (i >= 0) quitarJuego(juego)
  else form.juegos.push({ id: juego.id, nombre: juego.nombre })
}

function quitarJuego(juego) {
  const i = form.juegos.findIndex((j) => j.id === juego.id)
  if (i >= 0) form.juegos.splice(i, 1)
}

// Cambiar la preferencia de los juegos de la partida: el orden de la lista es la prioridad.
function moverJuego(indice, delta) {
  const destino = indice + delta
  if (destino < 0 || destino >= form.juegos.length) return
  const copia = [...form.juegos]
  const [elegido] = copia.splice(indice, 1)
  copia.splice(destino, 0, elegido)
  form.juegos = copia
}

function alternarCategoria(c) {
  const i = form.categorias.indexOf(c)
  if (i >= 0) form.categorias.splice(i, 1)
  else form.categorias.push(c)
}

function listasDe(id) {
  const l = []
  if (estaEn(misJuegos.tengo, id)) l.push(t('Tengo'))
  if (estaEn(misJuegos.quieroJugar, id)) l.push(t('Quiero jugar'))
  if (estaEn(misJuegos.noQuieroJugar, id)) l.push(t('No quiero'))
  return l
}

// Mis juegos de las tres listas, sin repetir y con su prioridad.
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
  return misJuegosUnicos()
    .filter((j) => normalizarTexto(j.nombre).includes(q))
    .sort((a, b) => (b.prioridad || 0) - (a.prioridad || 0))
    .slice(0, 8)
})

watch(consulta, () => {
  if (buscado.value) {
    buscado.value = false
    resultados.value = []
    resumenBusqueda.value = ''
    errorBusqueda.value = ''
  }
})

function aceptarSugerenciaLocal() {
  if (!consulta.value.trim()) return
  const juego = sugerencias.value.find((j) => !seleccionado(j.id)) || sugerencias.value[0]
  if (juego) {
    alternar(juego)
    consulta.value = ''
  }
}

// El título se rellena solo con los juegos elegidos mientras no lo escribas tú.
const tituloAutomatico = ref('')

watch(
  () => form.juegos.map((j) => j.nombre).join(' + '),
  (nombres) => {
    const actual = form.titulo.trim()
    if (!actual || actual === tituloAutomatico.value) {
      form.titulo = nombres
      tituloAutomatico.value = nombres
    }
  }
)

async function buscarJuegos() {
  const q = consulta.value.trim()
  if (q.length < 2) {
    errorBusqueda.value = t('Escribe al menos dos letras para buscar.')
    return
  }
  errorBusqueda.value = ''
  buscando.value = true
  buscado.value = false
  const nq = normalizarTexto(q)
  const encontrados = new Map()
  for (const j of misJuegosUnicos()) {
    if (normalizarTexto(j.nombre).includes(nq)) {
      encontrados.set(j.id, { id: j.id, nombre: j.nombre, anio: '' })
    }
  }
  const enListas = encontrados.size
  if (!bgg.cargado) await cargarCredencial()
  if (bgg.token) {
    try {
      const deBgg = await buscarBgg(q)
      for (const r of deBgg) {
        if (!encontrados.has(r.id)) encontrados.set(r.id, { id: r.id, nombre: r.nombre, anio: r.anio || '' })
      }
    } catch (e) {
      errorBusqueda.value = e.message || t('No se ha podido buscar en BGG.')
    }
  } else {
    errorBusqueda.value = t('Sin credencial de BGG en el almacén del servidor: se busca solo en tus listas.')
  }
  resultados.value = [...encontrados.values()]
  const totalBgg = resultados.value.length - enListas
  resumenBusqueda.value = t('crear.resumenBusqueda', { enListas, totalBgg })
  buscado.value = true
  buscando.value = false
}

async function guardarListas() {
  await guardarJuegos({
    v: 1,
    tengo: misJuegos.tengo,
    quieroJugar: misJuegos.quieroJugar,
    noQuieroJugar: misJuegos.noQuieroJugar,
    actualizado: new Date().toISOString(),
  })
}

async function anyadirAColeccion(destino, juego) {
  errorBusqueda.value = ''
  if (estaEn(misJuegos[destino], juego.id)) return
  misJuegos[destino].push({ id: juego.id, nombre: juego.nombre, prioridad: 0 })
  try {
    await guardarListas()
  } catch (e) {
    errorBusqueda.value = t('crear.errorGuardarListas', { error: e.message || t('crear.errorDesconocido') })
  }
}

async function buscarLugar() {
  lugar.error = ''
  lugar.buscado = false
  lugar.buscando = true
  try {
    lugar.resultados = await buscarLugares(lugar.texto)
    lugar.buscado = true
  } catch (e) {
    lugar.resultados = []
    lugar.error = e.message || t('No se ha podido buscar el lugar.')
  } finally {
    lugar.buscando = false
  }
}

function elegirLugar(r) {
  lugar.elegido = r
  lugar.resultados = []
  lugar.texto = ''
  lugar.error = ''
}

async function cargarParaEditar() {
  if (!esEdicion.value) return
  cargandoPartida.value = true
  error.value = ''
  try {
    const id = editandoId.value
    const mi = String(rs.almacenes.usuario?.direccion || '').toLowerCase()
    let original = null
    await cargarPartidas()
    const pub = partidas.find((p) => p.id === id)
    if (pub && String(pub.autor || '').toLowerCase() === mi) {
      original = pub
      esPrivadaOriginal.value = false
    }
    if (!original) {
      try { await cargarPrivadas() } catch (e) { /* sin privadas */ }
      const priv = privadas.find((p) => p.id === id)
      if (priv && String(priv.anfitrion || '').toLowerCase() === mi) {
        original = priv
        esPrivadaOriginal.value = true
      }
    }
    if (!original) throw new Error(t('No puedes editar esta partida: solo quien la organiza puede hacerlo.'))
    partidaOriginal.value = original
    form.titulo = original.titulo || ''
    form.fecha = original.fecha || ''
    form.hora = original.hora || ''
    form.juegos = (original.juegos || []).map((j) => ({ id: j.id, nombre: j.nombre }))
    form.categorias = [...(original.categorias || [])]
    form.minimo = Number(original.minimo) || 2
    form.maximo = Number(original.maximo) || 6
    form.notas = original.notas || ''
    form.fondo = original.fondo || FONDO_PERFIL_DEFECTO
    form.fondoDibujo = original.fondoDibujo || DIBUJO_PARTIDA_DEFECTO
    form.privada = Boolean(esPrivadaOriginal.value)
    lugar.elegido = {
      corto: original.lugar || '', nombre: original.lugar || '',
      lat: Number(original.lat) || 0, lng: Number(original.lng) || 0,
    }
    tituloAutomatico.value = form.juegos.map((j) => j.nombre).join(' + ')
  } catch (e) {
    error.value = e.message || t('No se ha podido cargar la partida.')
  } finally {
    cargandoPartida.value = false
  }
}

async function crear() {
  if (guardando.value) return
  error.value = ''
  if (!form.titulo.trim()) {
    error.value = t('Elige algún juego o escribe un título para la partida.')
    return
  }
  if (!lugar.elegido) {
    error.value = t('Busca el lugar o la dirección y elige uno de los resultados.')
    return
  }
  if (form.maximo < form.minimo) {
    error.value = t('El máximo de jugadores no puede ser menor que el mínimo.')
    return
  }
  guardando.value = true
  try {
    const datos = {
      titulo: form.titulo.trim(),
      fecha: form.fecha,
      hora: form.hora,
      lugar: lugar.elegido.corto,
      lat: lugar.elegido.lat,
      lng: lugar.elegido.lng,
      juegos: form.juegos.map((j) => ({ id: j.id, nombre: j.nombre })),
      categorias: [...form.categorias],
      minimo: form.minimo,
      maximo: form.maximo,
      notas: form.notas.trim(),
      fondo: form.fondo || FONDO_PERFIL_DEFECTO,
      fondoDibujo: form.fondoDibujo || DIBUJO_PARTIDA_DEFECTO,
    }
    // El sitio queda en el historial privado para reutilizarlo en otras partidas.
    try {
      const clave = claveLugar(lugar.elegido.lat, lugar.elegido.lng)
      if (!sitios.value.some((s) => claveLugar(s.lat, s.lng) === clave)) {
        sitios.value = [{ id: nuevoIdUbicacion(), nombre: lugar.elegido.corto, lat: lugar.elegido.lat, lng: lugar.elegido.lng }, ...sitios.value]
        await guardarUbicaciones(sitios.value)
      }
    } catch (e) { /* el historial no debe impedir publicar */ }
    if (esEdicion.value) {
      const original = partidaOriginal.value
      const mi = String(rs.almacenes.usuario?.direccion || '').toLowerCase()
      if (esPrivadaOriginal.value && form.privada) {
        await actualizarPrivada(original.id, datos)
        router.push(rutaPrivada(original.id, original.anfitrion))
      } else if (!esPrivadaOriginal.value && !form.privada) {
        await guardarPartida({ ...original, ...datos, id: original.id, autor: original.autor })
        router.push(`/partida/${original.id}`)
      } else if (!esPrivadaOriginal.value && form.privada) {
        // Pública → privada: se cifra y se quita del índice público.
        const item = await crearPrivada({ ...datos, id: original.id, creada: original.creada || new Date().toISOString() })
        await convertirAccesoPublicoAPrivada(original.id)
        await borrarPartida(original.id)
        router.push(rutaPrivada(item.id, item.anfitrion))
      } else {
        // Privada → pública: se publica y se limpian los restos cifrados.
        await guardarPartida({ ...datos, id: original.id, autor: mi, creada: original.creada || new Date().toISOString() })
        await olvidarPrivadaConvertida(original.id)
        router.push(`/partida/${original.id}`)
      }
      return
    }
    const id = nuevoId()
    const partida = { id, ...datos, creada: new Date().toISOString() }
    if (form.privada) {
      const item = await crearPrivada(partida)
      router.push(rutaPrivada(item.id, item.anfitrion))
    } else {
      await guardarPartida(partida, { nueva: true })
      router.push(`/partida/${id}`)
    }
  } catch (e) {
    error.value = t(esEdicion.value ? 'crear.errorGuardarPartida' : 'crear.errorPublicarPartida', { error: e.message || t('crear.errorDesconocido') })
  } finally {
    guardando.value = false
  }
}

// El mismo componente sirve para crear y editar: al cambiar de ruta hay que
// vaciar el formulario (o cargar la otra partida) en vez de arrastrar datos.
function reiniciarFormulario() {
  Object.assign(form, formInicial())
  consulta.value = ''
  resultados.value = []
  resumenBusqueda.value = ''
  buscando.value = false
  buscado.value = false
  errorBusqueda.value = ''
  tituloAutomatico.value = ''
  error.value = ''
  partidaOriginal.value = null
  esPrivadaOriginal.value = false
  lugar.texto = ''
  lugar.resultados = []
  lugar.buscando = false
  lugar.buscado = false
  lugar.error = ''
  lugar.elegido = null
}

watch(editandoId, async () => {
  reiniciarFormulario()
  if (esEdicion.value) {
    cargandoPartida.value = true
    await cargarParaEditar()
  } else {
    cargandoPartida.value = false
  }
})

onMounted(async () => {
  cargarListas()
  cargarCredencial()
  cargarSitios()
  await cargarParaEditar()
})
</script>

<template>
  <section
    class="caja tarjeta-partida relative overflow-hidden"
    :class="[claseFondoPerfil(form.fondo), claseDibujoPartida(form.fondoDibujo)]"
  >
    <h1 class="text-xl font-bold">{{ esEdicion ? $t('Editar partida') : $t('Crear una partida') }}</h1>

    <div v-if="cargandoPartida" class="mt-4 pila-ancha" aria-busy="true">
      <span class="sr-only">{{ $t('Cargando la partida…') }}</span>
      <div class="esqueleto h-10 w-full"></div>
      <div class="esqueleto h-10 w-full"></div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="esqueleto h-10"></div>
        <div class="esqueleto h-10"></div>
      </div>
      <div class="esqueleto h-24 w-full"></div>
      <div class="esqueleto h-10 w-40 max-w-full"></div>
    </div>
    <p v-else-if="esEdicion && !partidaOriginal" class="mt-3 text-sm text-peligro">{{ error }}</p>
    <form v-if="!cargandoPartida && (!esEdicion || partidaOriginal)" class="mt-4 pila-ancha" @submit.prevent="crear">
      <div>
        <label class="etiqueta" for="c-juego">{{ $t('Juegos') }}</label>
        <div class="flex flex-wrap gap-3">
          <input
            id="c-juego"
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
        <div v-if="cargandoListas" class="mt-2 flex flex-wrap gap-2" aria-busy="true">
          <span class="sr-only">{{ $t('Cargando tus juegos…') }}</span>
          <div class="esqueleto h-5 w-24 rounded-full"></div>
          <div class="esqueleto h-5 w-28 rounded-full"></div>
          <div class="esqueleto h-5 w-20 rounded-full"></div>
        </div>
        <div v-if="form.juegos.length" class="mt-2 flex flex-wrap items-center gap-2">
          <span class="ayuda">{{ $t('En esta partida:') }}</span>
          <span
            v-for="(j, i) in form.juegos"
            :key="j.id"
            class="pastilla inline-flex items-center gap-1 py-0.5 pl-2.5 pr-1"
          >
            <span class="mr-0.5 break-words">{{ j.nombre }}</span>
            <button
              type="button"
              class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-sm leading-none text-tenue disabled:opacity-30"
              :disabled="i === 0"
              :aria-label="$t('crear.subirPreferencia', { juego: j.nombre })"
              :title="$t('Más prioridad')"
              @click="moverJuego(i, -1)"
            >↑</button>
            <button
              type="button"
              class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-sm leading-none text-tenue disabled:opacity-30"
              :disabled="i === form.juegos.length - 1"
              :aria-label="$t('crear.bajarPreferencia', { juego: j.nombre })"
              :title="$t('Menos prioridad')"
              @click="moverJuego(i, 1)"
            >↓</button>
            <button
              type="button"
              class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-sm leading-none text-peligro"
              :aria-label="$t('crear.quitarJuego', { juego: j.nombre })"
              :title="$t('Quitar de la partida')"
              @click="quitarJuego(j)"
            >×</button>
          </span>
        </div>

        <!-- Mientras se escribe: solo mis juegos -->
        <ul v-if="!buscado && sugerencias.length" class="mt-3 pila">
          <li v-for="j in sugerencias" :key="j.id" class="border-t border-borde pt-2 pb-1">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span class="min-w-0 flex-1 text-sm text-texto break-words">{{ j.nombre }}</span>
              <button
                type="button"
                class="boton-suave px-3 py-1 text-xs"
                :class="{ 'boton-activo': seleccionado(j.id) }"
                @click="alternar(j)"
              >{{ seleccionado(j.id) ? $t('En la partida ✓') : $t('+ A la partida') }}</button>
            </div>
            <div v-if="listasDe(j.id).length" class="mt-1 flex flex-wrap gap-1.5">
              <span v-for="l in listasDe(j.id)" :key="l" class="pastilla">{{ l }}</span>
            </div>
          </li>
        </ul>

        <p v-if="errorBusqueda" class="mt-2 text-sm text-peligro">{{ errorBusqueda }}</p>

        <!-- Tras pulsar Buscar: mis listas + BGG -->
        <template v-if="buscado">
          <p class="ayuda mt-3">{{ resumenBusqueda }}</p>
          <ul v-if="resultados.length" class="mt-3 pila">
            <li v-for="j in resultados" :key="j.id" class="border-t border-borde pt-2 pb-1">
              <p class="text-sm text-texto break-words">
                {{ j.nombre }}<span v-if="j.anio" class="text-tenue"> ({{ j.anio }})</span>
              </p>
              <div v-if="listasDe(j.id).length" class="mt-1 flex flex-wrap gap-1.5">
                <span v-for="l in listasDe(j.id)" :key="l" class="pastilla">{{ l }}</span>
              </div>
              <div class="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  class="boton-suave px-3 py-1 text-xs"
                  :class="{ 'boton-activo': seleccionado(j.id) }"
                  @click="alternar(j)"
                >{{ seleccionado(j.id) ? $t('En la partida ✓') : $t('+ A la partida') }}</button>
                <button
                  type="button"
                  class="boton-suave px-3 py-1 text-xs"
                  :disabled="estaEn(misJuegos.tengo, j.id)"
                  @click="anyadirAColeccion('tengo', j)"
                >{{ estaEn(misJuegos.tengo, j.id) ? $t('En mi colección') : $t('+ Lo tengo') }}</button>
                <button
                  type="button"
                  class="boton-suave px-3 py-1 text-xs"
                  :disabled="estaEn(misJuegos.quieroJugar, j.id)"
                  @click="anyadirAColeccion('quieroJugar', j)"
                >{{ estaEn(misJuegos.quieroJugar, j.id) ? $t('Ya está') : $t('+ Quiero jugar') }}</button>
                <button
                  type="button"
                  class="boton-suave px-3 py-1 text-xs"
                  :disabled="estaEn(misJuegos.noQuieroJugar, j.id)"
                  @click="anyadirAColeccion('noQuieroJugar', j)"
                >{{ estaEn(misJuegos.noQuieroJugar, j.id) ? $t('Ya está') : $t('+ No quiero') }}</button>
              </div>
            </li>
          </ul>
          <p v-else class="mt-2 text-sm text-tenue">{{ $t('Ningún juego con ese nombre.') }}</p>
        </template>
      </div>

      <div>
        <label class="etiqueta" for="c-titulo">{{ $t('Título') }}</label>
        <input id="c-titulo" v-model="form.titulo" class="campo" :placeholder="$t('Se pone solo con los juegos que elijas')" />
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
          <label class="etiqueta" for="c-fecha">{{ $t('Fecha') }}</label>
          <input id="c-fecha" v-model="form.fecha" class="campo" type="date" :min="esEdicion ? undefined : hoyFecha" required />
        </div>
        <div>
          <label class="etiqueta" for="c-hora">{{ $t('Hora') }}</label>
          <input id="c-hora" v-model="form.hora" class="campo" type="time" required />
        </div>
      </div>

      <div>
        <span class="etiqueta">{{ $t('Lugar o dirección') }}</span>
        <div v-if="lugar.elegido" class="pila">
          <p class="text-sm">
            <span class="pastilla pastilla-bien">{{ $t('elegido') }}</span>
            <span class="ml-2 break-words">{{ lugar.elegido.corto }}</span>
          </p>
          <button type="button" class="boton-suave w-full sm:w-auto" @click="lugar.elegido = null">
            {{ $t('Buscar otro lugar') }}
          </button>
        </div>
        <template v-else>
          <div v-if="sitios.length" class="mb-3">
            <p class="ayuda mb-2">{{ $t('Tus sitios:') }}</p>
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
          <div class="flex flex-wrap gap-3">
            <input
              id="c-lugar"
              v-model="lugar.texto"
              class="campo min-w-0 flex-1"
              type="search"
              :placeholder="$t('Calle, plaza, bar o ciudad…')"
              @keyup.enter.prevent="buscarLugar"
            />
            <button type="button" class="boton-suave" :disabled="lugar.buscando" @click="buscarLugar">
              {{ lugar.buscando ? $t('Buscando…') : $t('Buscar lugar') }}
            </button>
          </div>
          <p v-if="lugar.error" class="mt-2 text-sm text-peligro">{{ lugar.error }}</p>
          <ul v-if="lugar.resultados.length" class="mt-3 pila">
            <li v-for="(r, i) in lugar.resultados" :key="i" class="border-t border-borde pt-2">
              <button type="button" class="w-full text-left" @click="elegirLugar(r)">
                <span class="block text-sm text-texto break-words">{{ r.corto }}</span>
                <span class="block text-xs text-tenue break-words">{{ r.nombre }}</span>
              </button>
            </li>
          </ul>
          <p v-else-if="lugar.buscado && !lugar.buscando" class="mt-2 text-sm text-tenue">
            {{ $t('Ningún sitio con ese nombre. Prueba con la calle y la ciudad.') }}
          </p>
        </template>
      </div>

      <div>
        <span class="etiqueta">{{ $t('O por categorías') }}</span>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="c in CATEGORIAS"
            :key="c.nombre"
            type="button"
            class="boton-categoria"
            :class="{ activa: form.categorias.includes(c.nombre) }"
            :style="{ '--cat-color': c.color }"
            :aria-pressed="form.categorias.includes(c.nombre)"
            @click="alternarCategoria(c.nombre)"
          >
            <span aria-hidden="true">{{ c.icono }}</span>{{ $t(c.nombre) }}
          </button>
        </div>
      </div>

      <div>
        <p class="etiqueta">{{ $t('Fondo de la partida') }}</p>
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

      <div>
        <p class="etiqueta">{{ $t('Dibujo de la partida') }}</p>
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

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="etiqueta" for="c-min">{{ $t('Mínimo de jugadores') }}</label>
          <input id="c-min" v-model.number="form.minimo" class="campo" type="number" min="1" max="12" />
        </div>
        <div>
          <label class="etiqueta" for="c-max">{{ $t('Máximo de jugadores') }}</label>
          <input id="c-max" v-model.number="form.maximo" class="campo" type="number" :min="form.minimo" max="24" />
        </div>
      </div>
      <p v-if="form.maximo < form.minimo" class="text-xs text-peligro">{{ $t('El máximo no puede ser menor que el mínimo.') }}</p>

      <div>
        <label class="etiqueta" for="c-notas">{{ $t('Notas (opcional)') }}</label>
        <textarea id="c-notas" v-model="form.notas" class="campo" rows="3" :placeholder="$t('Nivel, si explicáis reglas, qué traer…')"></textarea>
      </div>

      <label class="flex items-start gap-2 text-sm">
        <input v-model="form.privada" type="checkbox" class="mt-1 accent-[var(--tono-acento)]" />
        <span>
          <strong>{{ $t('Partida privada') }}</strong>{{ $t('crear.privadaDetalle') }}
          <span v-if="esEdicion && form.privada !== esPrivadaOriginal" class="mt-1 block text-xs text-tenue">
            {{ form.privada ? $t('crear.cambioAPrivada') : $t('crear.cambioAPublica') }}
          </span>
        </span>
      </label>

      <p v-if="error" class="text-sm text-peligro">{{ error }}</p>

      <button class="boton-principal w-full sm:w-auto" type="submit" :disabled="guardando">
        {{ guardando ? (esEdicion ? $t('Guardando…') : $t('Publicando…')) : (esEdicion ? $t('Guardar cambios') : $t('Publicar partida')) }}
      </button>
    </form>
  </section>
</template>
