<script setup>
import { onMounted, reactive, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { rs, leerJson, escribirJson } from '../rs.js'
import { nuevoId, guardarPartida } from '../partidas.js'
import { buscarLugares } from '../lugares.js'
import { bgg, cargarCredencial, buscar as buscarBgg } from '../bgg.js'
import { miniaturaAvatar } from '../avatar.js'

const router = useRouter()

const categorias = ['Familiar', 'Fiesta', 'Estrategia', 'Cooperativo', 'Rol', 'Abstracto']

const form = reactive({
  titulo: '',
  fecha: '2026-12-20',
  hora: '18:00',
  juegos: [],
  categorias: [],
  minimo: 2,
  maximo: 6,
  notas: '',
})

// Lugar buscado en OpenStreetMap.
const lugar = reactive({ texto: '', resultados: [], buscando: false, buscado: false, error: '', elegido: null })

// Listas de la persona (playgamic/juegos.json en su almacén).
const misJuegos = reactive({ tengo: [], quieroJugar: [], noQuieroJugar: [] })
const perfilNombre = ref('')
const cargandoListas = ref(true)
const guardando = ref(false)
const error = ref('')

// Búsqueda directa en BGG para añadir a mis listas sin salir de aquí.
const textoBgg = ref('')
const resultadosBgg = ref([])
const buscandoBgg = ref(false)
const bggError = ref('')

const tengoOrdenado = computed(() => [...misJuegos.tengo].sort((a, b) => (b.prioridad || 0) - (a.prioridad || 0)))
const quieroOrdenado = computed(() => [...misJuegos.quieroJugar].sort((a, b) => (b.prioridad || 0) - (a.prioridad || 0)))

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
    const { documento } = await leerJson('usuario', 'playgamic/juegos.json')
    if (documento && typeof documento === 'object') {
      misJuegos.tengo = limpiarLista(documento.tengo)
      misJuegos.quieroJugar = limpiarLista(documento.quieroJugar)
      misJuegos.noQuieroJugar = limpiarLista(documento.noQuieroJugar)
    }
    const { documento: perfil } = await leerJson('usuario', 'playgamic/perfil.json')
    if (perfil && typeof perfil.nombre === 'string') perfilNombre.value = perfil.nombre.trim()
  } catch (e) {
    error.value = `No se han podido leer tus juegos: ${e.message || 'error desconocido'}.`
  } finally {
    cargandoListas.value = false
  }
}

function seleccionado(id) {
  return form.juegos.some((j) => j.id === id)
}

function alternar(juego) {
  const i = form.juegos.findIndex((j) => j.id === juego.id)
  if (i >= 0) form.juegos.splice(i, 1)
  else form.juegos.push({ id: juego.id, nombre: juego.nombre })
}

function alternarCategoria(c) {
  const i = form.categorias.indexOf(c)
  if (i >= 0) form.categorias.splice(i, 1)
  else form.categorias.push(c)
}

async function guardarListas() {
  await escribirJson('usuario', 'playgamic/juegos.json', {
    v: 1,
    tengo: misJuegos.tengo,
    quieroJugar: misJuegos.quieroJugar,
    noQuieroJugar: misJuegos.noQuieroJugar,
    actualizado: new Date().toISOString(),
  })
}

function estaEn(lista, id) {
  return lista.some((j) => j.id === id)
}

async function anyadirAColeccion(destino, juego) {
  bggError.value = ''
  if (estaEn(misJuegos[destino], juego.id)) return
  misJuegos[destino].push({ id: juego.id, nombre: juego.nombre, prioridad: 0 })
  try {
    await guardarListas()
  } catch (e) {
    bggError.value = `No se ha podido guardar en tus listas: ${e.message || 'error desconocido'}.`
  }
}

async function buscarEnBgg() {
  bggError.value = ''
  buscandoBgg.value = true
  try {
    resultadosBgg.value = await buscarBgg(textoBgg.value)
  } catch (e) {
    resultadosBgg.value = []
    bggError.value = e.message || 'No se ha podido buscar en BGG.'
  } finally {
    buscandoBgg.value = false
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
    lugar.error = e.message || 'No se ha podido buscar el lugar.'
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

async function crear() {
  if (guardando.value) return
  error.value = ''
  if (!form.titulo.trim()) {
    error.value = 'Pon un título a la partida.'
    return
  }
  if (!lugar.elegido) {
    error.value = 'Busca el lugar o la dirección y elige uno de los resultados.'
    return
  }
  if (form.maximo < form.minimo) {
    error.value = 'El máximo de jugadores no puede ser menor que el mínimo.'
    return
  }
  guardando.value = true
  const id = nuevoId()
  const direccion = rs.almacenes.usuario?.direccion || ''
  const nombre = perfilNombre.value || (direccion ? direccion.split('@')[0] : 'Anónimo')
  const avatar = await miniaturaAvatar()
  try {
    await guardarPartida({
      id,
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
      apuntados: [{ nombre, avatar }],
      anfitrion: nombre,
      direccionAnfitrion: direccion,
      notas: form.notas.trim(),
      creada: new Date().toISOString(),
    })
    router.push(`/partida/${id}`)
  } catch (e) {
    error.value = `No se ha podido publicar la partida: ${e.message || 'error desconocido'}.`
  } finally {
    guardando.value = false
  }
}

onMounted(() => {
  cargarListas()
  cargarCredencial()
})
</script>

<template>
  <section class="caja">
    <h1 class="text-xl font-bold">Crear una partida</h1>
    <p class="ayuda mt-1">Se publica en el almacén del servidor: la verán las demás personas al buscar.</p>

    <form class="mt-4 pila-ancha" @submit.prevent="crear">
      <div>
        <label class="etiqueta" for="c-titulo">Título</label>
        <input id="c-titulo" v-model="form.titulo" class="campo" required placeholder="Noche de ligeros en tu barrio" />
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="etiqueta" for="c-fecha">Fecha</label>
          <input id="c-fecha" v-model="form.fecha" class="campo" type="date" required />
        </div>
        <div>
          <label class="etiqueta" for="c-hora">Hora</label>
          <input id="c-hora" v-model="form.hora" class="campo" type="time" required />
        </div>
      </div>

      <div>
        <span class="etiqueta">Lugar o dirección</span>
        <div v-if="lugar.elegido" class="pila">
          <p class="text-sm">
            <span class="pastilla pastilla-bien">elegido</span>
            <span class="ml-2 break-words">{{ lugar.elegido.corto }}</span>
          </p>
          <button type="button" class="boton-suave w-full sm:w-auto" @click="lugar.elegido = null">
            Buscar otro lugar
          </button>
        </div>
        <template v-else>
          <div class="flex flex-wrap gap-3">
            <input
              id="c-lugar"
              v-model="lugar.texto"
              class="campo min-w-0 flex-1"
              type="search"
              placeholder="Calle, plaza, bar o ciudad…"
              @keyup.enter.prevent="buscarLugar"
            />
            <button type="button" class="boton-suave" :disabled="lugar.buscando" @click="buscarLugar">
              {{ lugar.buscando ? 'Buscando…' : 'Buscar lugar' }}
            </button>
          </div>
          <p class="ayuda">Se busca en OpenStreetMap. Elige uno de los resultados para fijar el sitio.</p>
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
            Ningún sitio con ese nombre. Prueba con la calle y la ciudad.
          </p>
        </template>
      </div>

      <div>
        <span class="etiqueta">Juegos de tu colección</span>
        <p v-if="cargandoListas" class="ayuda">Leyendo tus juegos del almacén…</p>
        <template v-else>
          <div v-if="tengoOrdenado.length" class="flex flex-wrap gap-2">
            <button
              v-for="j in tengoOrdenado"
              :key="'t' + j.id"
              type="button"
              class="boton-suave px-3 py-1.5 text-sm"
              :class="{ 'boton-activo': seleccionado(j.id) }"
              @click="alternar(j)"
            >{{ j.nombre }}</button>
          </div>
          <p v-else class="ayuda">No tienes juegos en tu colección. Añádelos aquí abajo o en Perfil.</p>

          <template v-if="quieroOrdenado.length">
            <span class="etiqueta mt-4">De los que quieres jugar</span>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="j in quieroOrdenado"
                :key="'q' + j.id"
                type="button"
                class="boton-suave px-3 py-1.5 text-sm"
                :class="{ 'boton-activo': seleccionado(j.id) }"
                @click="alternar(j)"
              >{{ j.nombre }}</button>
            </div>
          </template>
          <p v-if="tengoOrdenado.length || quieroOrdenado.length" class="ayuda mt-2">
            Salen en el orden de tu lista (el primero es tu prioridad más alta).
          </p>
          <p v-if="form.juegos.length" class="ayuda mt-2 text-texto">
            <strong>En esta partida:</strong> {{ form.juegos.map((j) => j.nombre).join(', ') }}
          </p>
        </template>
      </div>

      <div v-if="bgg.token">
        <span class="etiqueta">Buscar en BoardGameGeek</span>
        <div class="flex flex-wrap gap-3">
          <input
            id="c-bgg"
            v-model="textoBgg"
            class="campo min-w-0 flex-1"
            type="search"
            placeholder="wingspan, catan…"
            @keyup.enter.prevent="buscarEnBgg"
          />
          <button type="button" class="boton-suave" :disabled="buscandoBgg" @click="buscarEnBgg">
            {{ buscandoBgg ? 'Buscando…' : 'Buscar en BGG' }}
          </button>
        </div>
        <p class="ayuda">
          «+ A la partida» la elige para esta partida sin tocar tus listas; los demás botones la guardan en tu
          colección, en los que quieres jugar o en los que no.
        </p>
        <p v-if="bggError" class="mt-2 text-sm text-peligro">{{ bggError }}</p>
        <ul v-if="resultadosBgg.length" class="mt-3 pila">
          <li
            v-for="j in resultadosBgg"
            :key="j.id"
            class="border-t border-borde pt-2 pb-1"
          >
            <p class="text-sm text-texto break-words">
              {{ j.nombre }}<span v-if="j.anio" class="text-tenue"> ({{ j.anio }})</span>
            </p>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                class="boton-suave px-3 py-1 text-xs"
                :class="{ 'boton-activo': seleccionado(j.id) }"
                @click="alternar(j)"
              >{{ seleccionado(j.id) ? 'En la partida ✓' : '+ A la partida' }}</button>
              <button
                type="button"
                class="boton-suave px-3 py-1 text-xs"
                :disabled="estaEn(misJuegos.tengo, j.id)"
                @click="anyadirAColeccion('tengo', j)"
              >{{ estaEn(misJuegos.tengo, j.id) ? 'En mi colección' : '+ Tengo' }}</button>
              <button
                type="button"
                class="boton-suave px-3 py-1 text-xs"
                :disabled="estaEn(misJuegos.quieroJugar, j.id)"
                @click="anyadirAColeccion('quieroJugar', j)"
              >{{ estaEn(misJuegos.quieroJugar, j.id) ? 'Ya está' : '+ Quiero jugar' }}</button>
              <button
                type="button"
                class="boton-suave px-3 py-1 text-xs"
                :disabled="estaEn(misJuegos.noQuieroJugar, j.id)"
                @click="anyadirAColeccion('noQuieroJugar', j)"
              >{{ estaEn(misJuegos.noQuieroJugar, j.id) ? 'Ya está' : '+ No quiero' }}</button>
            </div>
          </li>
        </ul>
      </div>

      <div>
        <span class="etiqueta">O por categorías</span>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="c in categorias"
            :key="c"
            type="button"
            class="boton-suave px-3 py-1.5 text-sm"
            :class="{ 'boton-activo': form.categorias.includes(c) }"
            @click="alternarCategoria(c)"
          >{{ c }}</button>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="etiqueta" for="c-min">Mínimo de jugadores</label>
          <input id="c-min" v-model.number="form.minimo" class="campo" type="number" min="1" max="12" />
        </div>
        <div>
          <label class="etiqueta" for="c-max">Máximo de jugadores</label>
          <input id="c-max" v-model.number="form.maximo" class="campo" type="number" :min="form.minimo" max="24" />
        </div>
      </div>
      <p v-if="form.maximo < form.minimo" class="text-xs text-peligro">El máximo no puede ser menor que el mínimo.</p>

      <div>
        <label class="etiqueta" for="c-notas">Notas (opcional)</label>
        <textarea id="c-notas" v-model="form.notas" class="campo" rows="3" placeholder="Nivel, si explicáis reglas, qué traer…"></textarea>
      </div>

      <p v-if="error" class="text-sm text-peligro">{{ error }}</p>

      <button class="boton-principal w-full sm:w-auto" type="submit" :disabled="guardando">
        {{ guardando ? 'Publicando…' : 'Publicar partida' }}
      </button>
    </form>
  </section>
</template>
