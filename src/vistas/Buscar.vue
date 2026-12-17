<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { estado, distanciaKm, formatearFecha } from '../estado.js'
import { leerJuegos } from '../publico.js'
import { partidas, partidasEstado, cargarPartidas, cargarApuntes, participantesDe, claveUsuario } from '../partidas.js'
import { rs, configurado, leerJson } from '../rs.js'
import {
  privadas, privadasEstado, invitaciones, invitacionesEstado, cargarPrivadas, cargarInvitaciones,
  aceptarInvitacion, descartarInvitacion, rutaPrivada,
} from '../privadas.js'
import { cargarJugador, jugadorDe, inicialDe, rutaPerfil } from '../jugadores.js'
import { buscarLugares } from '../lugares.js'
import { leerPerfilUbicaciones, registrarUbicacion } from '../ubicaciones.js'

const misJuegos = reactive({ tengo: [], quieroJugar: [], noQuieroJugar: [] })
const filtroJuegos = ref('todos')

function limpiarLista(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((j) => j && Number.isFinite(Number(j.id)) && Number(j.id) > 0 && typeof j.nombre === 'string')
    .map((j) => ({ id: Number(j.id), nombre: j.nombre }))
}

const tieneAlguno = (p, lista) => p.juegos.some((j) => lista.includes(j.id))
const misTengo = computed(() => misJuegos.tengo.map((j) => j.id))
const misQuiero = computed(() => misJuegos.quieroJugar.map((j) => j.id))
const misNoQuiero = computed(() => misJuegos.noQuieroJugar.map((j) => j.id))
const hayListas = computed(() => misJuegos.tengo.length > 0 || misJuegos.quieroJugar.length > 0)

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

const resultados = computed(() => {
  const { texto, radio, desde, hasta, minimo } = estado.filtros
  const t = texto.trim().toLowerCase()
  return partidas
    .map((p) => ({
      ...p,
      distancia: distanciaKm(estado.ubicacion.lat, estado.ubicacion.lng, p.lat, p.lng),
      noQuerido: tieneAlguno(p, misNoQuiero.value),
    }))
    .filter((p) => p.distancia <= radio)
    .filter((p) => !t || `${p.titulo} ${p.lugar} ${p.juegos.map((j) => j.nombre).join(' ')} ${p.categorias.join(' ')}`.toLowerCase().includes(t))
    .filter((p) => !desde || p.fecha >= desde)
    .filter((p) => !hasta || p.fecha <= hasta)
    .filter((p) => p.maximo >= minimo)
    .filter((p) => {
      if (filtroJuegos.value === 'tengo') return tieneAlguno(p, misTengo.value)
      if (filtroJuegos.value === 'quiero') return tieneAlguno(p, misQuiero.value)
      return true
    })
    // Las partidas con juegos que no quieres van al final, sin desaparecer.
    .sort((a, b) =>
      Number(a.noQuerido) - Number(b.noQuerido)
      || a.fecha.localeCompare(b.fecha)
      || a.distancia - b.distancia)
})

function km(n) {
  return n < 1 ? `${Math.round(n * 1000)} m` : `${n.toFixed(1).replace('.', ',')} km`
}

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
    ub.error = e.message || 'No se ha podido buscar el lugar.'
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
  await Promise.all(partidas.map(async (p) => {
    await cargarJugador(p.autor)
    let apuntes = []
    try { apuntes = await cargarApuntes(p.id) } catch (e) { apuntes = [] }
    apuntesPorPartida[p.id] = apuntes
    await Promise.all(participantesDe(p, apuntes).map((d) => cargarJugador(d)))
  }))
}

function participantesFicha(p) {
  return participantesDe(p, apuntesPorPartida[p.id] || [])
}

function huecosLibres(p) {
  return Math.max(0, Number(p.maximo || 0) - participantesFicha(p).length)
}

// ---- Arriba de la página: mis partidas, a las que voy y invitaciones ----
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

function ficha(p, privada) {
  return { id: p.id, titulo: p.titulo, fecha: p.fecha, hora: p.hora, privada, ruta: privada ? rutaPrivada(p.id, p.anfitrion) : `/partida/${p.id}` }
}

const misCreadas = computed(() => {
  if (!listo.value) return []
  const publicas = partidas.filter((p) => String(p.autor || '') === mi.value).map((p) => ficha(p, false))
  // Privadas: todas a las que tengo acceso (creadas por mí o compartidas conmigo).
  const privadasConAcceso = privadas.map((p) => ficha(p, true))
  return [...privadasConAcceso, ...publicas]
})

const voyAJugar = computed(() => {
  if (!listo.value) return []
  const visibles = [
    ...partidas.map((p) => ({ p, privada: false, anfitrion: p.autor })),
    ...privadas.map((p) => ({ p, privada: true, anfitrion: p.anfitrion })),
  ]
  return visibles
    .filter(({ p, anfitrion }) => String(anfitrion || '').toLowerCase() !== mi.value && misApuntes.value.has(p.id))
    .map(({ p, privada }) => ficha(p, privada))
})

async function aceptarInvitacionDe(inv) {
  if (aceptando.value) return
  aceptando.value = inv.ruta
  errorInvitacion.value = ''
  try {
    await aceptarInvitacion(inv)
    await cargarMisApuntes()
  } catch (e) {
    errorInvitacion.value = e.message || 'No se ha podido aceptar la invitación.'
  } finally {
    aceptando.value = ''
  }
}

onMounted(async () => {
  cargarMisJuegos()
  cargarSitios(true)
  await cargarPartidas()
  cargarParticipantes()
  if (listo.value) {
    try { await Promise.all([cargarPrivadas(), cargarInvitaciones()]) } catch (e) { /* cada una lleva su error */ }
    await cargarMisApuntes()
  }
})
</script>

<template>
  <section class="pila-ancha">
    <!-- Arriba del todo: lo mío y las invitaciones -->
    <div v-if="listo && (invitaciones.length || misCreadas.length || voyAJugar.length)" class="pila">
      <section v-if="invitaciones.length" class="caja border-acento/50">
        <h2 class="text-lg font-bold">Invitaciones ({{ invitaciones.length }})</h2>
        <p class="ayuda">Partidas privadas a las que te han invitado. Al aceptar, la partida queda en tus partidas.</p>
        <ul class="mt-2 pila">
          <li v-for="inv in invitaciones" :key="inv.ruta" class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-borde pt-2">
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold text-texto break-words">
                {{ inv.titulo }} <span class="pastilla">Privada</span>
              </p>
              <p class="text-xs text-tenue break-words">
                {{ formatearFecha(inv.fecha) }} · {{ inv.hora }} · {{ inv.lugar }}
              </p>
              <p class="text-xs text-tenue break-words">
                te invita
                <RouterLink :to="rutaPerfil(inv.de)" class="boton-enlace">{{ jugadorDe(inv.de)?.nombre || inv.de }}</RouterLink>
                · organiza {{ jugadorDe(inv.anfitrion)?.nombre || inv.anfitrion }}
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="boton-principal px-3 py-1.5 text-xs" :disabled="aceptando === inv.ruta" @click="aceptarInvitacionDe(inv)">
                {{ aceptando === inv.ruta ? 'Aceptando…' : 'Aceptar' }}
              </button>
              <button type="button" class="boton-suave px-3 py-1.5 text-xs" @click="descartarInvitacion(inv)">Descartar</button>
            </div>
          </li>
        </ul>
        <p v-if="errorInvitacion" class="mt-2 text-sm text-peligro">{{ errorInvitacion }}</p>
      </section>

      <section v-if="misCreadas.length" class="caja">
        <h2 class="text-lg font-bold">Mis partidas ({{ misCreadas.length }})</h2>
        <ul class="mt-2 flex flex-wrap gap-2">
          <li v-for="p in misCreadas" :key="p.id">
            <RouterLink :to="p.ruta" class="pastilla inline-flex items-center gap-1.5 text-sm">
              {{ p.titulo }} <span v-if="p.privada" class="pastilla pastilla-bien">Privada</span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section v-if="voyAJugar.length" class="caja">
        <h2 class="text-lg font-bold">Voy a jugar ({{ voyAJugar.length }})</h2>
        <ul class="mt-2 flex flex-wrap gap-2">
          <li v-for="p in voyAJugar" :key="p.id">
            <RouterLink :to="p.ruta" class="pastilla inline-flex items-center gap-1.5 text-sm">
              {{ p.titulo }} <span v-if="p.privada" class="pastilla pastilla-bien">Privada</span>
            </RouterLink>
          </li>
        </ul>
      </section>
    </div>

    <div class="caja">
      <h1 class="text-xl font-bold">Partidas cerca de ti</h1>
      <p class="ayuda mt-1">
        Buscando desde <strong class="text-texto">{{ estado.ubicacion.nombre }}</strong>. El radio se mide en línea recta
        desde ahí.
      </p>
      <button
        type="button"
        class="boton-suave mt-2 px-3 py-1.5 text-xs"
        :aria-expanded="cambiarSitio"
        @click="cambiarSitio = !cambiarSitio"
      >{{ cambiarSitio ? 'Cerrar' : 'Cambiar de sitio' }}</button>
      <div v-if="cambiarSitio" class="mt-3 border-t border-borde pt-3 pila">
        <div v-if="sitios.length">
          <p class="etiqueta">Tus sitios</p>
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
          <label class="etiqueta" for="b-lugar">Otro sitio o dirección</label>
          <div class="flex flex-wrap gap-3">
            <input
              id="b-lugar"
              v-model="ub.texto"
              class="campo min-w-0 flex-1"
              type="search"
              placeholder="Valencia, plaza del Ayuntamiento…"
              @keyup.enter.prevent="buscarUbicacion"
            />
            <button type="button" class="boton-suave" :disabled="ub.buscando" @click="buscarUbicacion">
              {{ ub.buscando ? 'Buscando…' : 'Buscar lugar' }}
            </button>
          </div>
          <p class="ayuda">Se busca en OpenStreetMap. El sitio queda como último lugar en tu perfil privado.</p>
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
            Ningún sitio con ese nombre. Prueba con la ciudad también.
          </p>
        </div>
      </div>

      <div class="mt-4 grid gap-3 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label class="etiqueta" for="f-texto">Juego, categoría o sitio</label>
          <input id="f-texto" v-model="estado.filtros.texto" class="campo" type="search" placeholder="wingspan, familiar, Ruzafa…" />
        </div>
        <div>
          <label class="etiqueta" for="f-radio">Distancia máxima ({{ estado.filtros.radio }} km)</label>
          <input id="f-radio" v-model.number="estado.filtros.radio" class="w-full accent-[var(--tono-acento)]" type="range" min="1" max="30" step="1" />
        </div>
        <div>
          <label class="etiqueta" for="f-min">A partir de cuántos jugadores</label>
          <input id="f-min" v-model.number="estado.filtros.minimo" class="campo" type="number" min="1" max="12" />
        </div>
        <div>
          <label class="etiqueta" for="f-desde">Desde</label>
          <input id="f-desde" v-model="estado.filtros.desde" class="campo" type="date" />
        </div>
        <div>
          <label class="etiqueta" for="f-hasta">Hasta</label>
          <input id="f-hasta" v-model="estado.filtros.hasta" class="campo" type="date" />
        </div>
        <div v-if="hayListas" class="sm:col-span-2">
          <label class="etiqueta" for="f-juegos">Juegos de mis listas</label>
          <select id="f-juegos" v-model="filtroJuegos" class="campo">
            <option value="todos">Cualquier juego</option>
            <option v-if="misJuegos.tengo.length" value="tengo">Alguno de los que tengo ({{ misJuegos.tengo.length }})</option>
            <option v-if="misJuegos.quieroJugar.length" value="quiero">Alguno de los que quiero jugar ({{ misJuegos.quieroJugar.length }})</option>
          </select>
          <p v-if="misJuegos.noQuieroJugar.length" class="ayuda">
            Las partidas con juegos de tu lista "no quiero jugar" salen al final.
          </p>
        </div>
      </div>
    </div>

    <p v-if="partidasEstado.cargando" class="text-sm text-tenue">Leyendo las partidas del almacén del servidor…</p>
    <p v-else-if="partidasEstado.error" class="caja text-sm text-peligro">{{ partidasEstado.error }}</p>

    <p v-if="!partidasEstado.cargando" class="text-sm text-tenue">
      {{ resultados.length }} {{ resultados.length === 1 ? 'partida' : 'partidas' }}
    </p>

    <div class="rejilla grid items-stretch gap-4 sm:grid-cols-2">
      <article
        v-for="p in resultados"
        :key="p.id"
        class="caja flex flex-col"
        :class="{ 'opacity-80': p.noQuerido }"
      >
        <RouterLink :to="`/partida/${p.id}`" class="font-titulo text-lg font-bold text-texto hover:text-acento">
          {{ p.titulo }}
        </RouterLink>
        <p class="mt-1 text-sm text-texto">
          <strong>{{ formatearFecha(p.fecha) }}</strong> · {{ p.hora }} · <span class="font-mono">{{ km(p.distancia) }}</span>
        </p>
        <p class="text-sm text-tenue">{{ p.lugar }}</p>

        <div class="mt-2 flex flex-wrap gap-1.5">
          <span v-for="j in p.juegos" :key="j.id" class="pastilla">{{ j.nombre }}</span>
          <span v-for="c in p.categorias" :key="c" class="pastilla">{{ c }}</span>
          <span v-if="p.noQuerido" class="pastilla pastilla-mal">tiene juegos que no quieres</span>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-1.5">
          <RouterLink
            v-for="d in participantesFicha(p)"
            :key="d"
            :to="rutaPerfil(d)"
            class="block"
            :title="`Ver el perfil público de ${jugadorDe(d)?.nombre || d.split('@')[0]}`"
          >
            <img v-if="jugadorDe(d)?.avatarUrl" :src="jugadorDe(d).avatarUrl" alt="" class="size-7 rounded-full object-cover" />
            <span
              v-else
              class="flex size-7 items-center justify-center rounded-full bg-superficie text-xs font-bold text-tenue"
              aria-hidden="true"
            >{{ inicialDe(d) }}</span>
          </RouterLink>
          <span
            v-for="n in huecosLibres(p)"
            :key="'hueco' + n"
            class="flex size-7 items-center justify-center rounded-full border border-dashed border-borde text-xs text-tenue"
            :title="`Plaza libre (quedan ${huecosLibres(p)})`"
            aria-hidden="true"
          >+</span>
        </div>
        <p class="mt-2 text-xs text-tenue">
          De {{ p.minimo }} a {{ p.maximo }} jugadores ·
          <span :class="huecosLibres(p) > 0 ? 'text-exito' : 'text-peligro'">{{ huecosLibres(p) > 0 ? `quedan ${huecosLibres(p)} plazas` : 'completa' }}</span>
        </p>

        <RouterLink :to="`/partida/${p.id}`" class="boton-suave mt-3 w-full">Ver partida</RouterLink>
      </article>
    </div>

    <p v-if="!partidasEstado.cargando && !resultados.length" class="caja text-center text-sm text-tenue">
      No hay partidas con esos filtros. Prueba a subir la distancia o quitar fechas.
    </p>
  </section>
</template>
