<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { cargarJugador, jugadorDe, rutaPerfil, rutaMensaje } from '../jugadores.js'
import { rs } from '../rs.js'
import { sigo, cargarSiguiendo, alternarSeguir } from '../siguiendo.js'
import { configurado } from '../rs.js'
import BotonCompartir from '../componentes/BotonCompartir.vue'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import { claseFondoPerfil } from '../avatares.js'
import { leerPublicoJson, RUTA_JUEGOS } from '../publico.js'

const ruta = useRoute()
const direccion = computed(() => `${String(ruta.params.usuario || '').trim()}@${String(ruta.params.host || '').trim()}`.toLowerCase())
const conectado = computed(() => configurado())
const miDireccion = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const esYo = computed(() => direccion.value === miDireccion.value)
const siguiendoA = computed(() => sigo(direccion.value))
const j = computed(() => jugadorDe(direccion.value))

const cargando = ref(true)
const errorSeguir = ref('')
const listas = ref({ tengo: [], quieroJugar: [], noQuieroJugar: [] })

function limpiarLista(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((x) => x && typeof x.nombre === 'string' && x.nombre)
    .map((x) => ({ id: Number(x.id) || 0, nombre: String(x.nombre) }))
}

async function cargar() {
  cargando.value = true
  listas.value = { tengo: [], quieroJugar: [], noQuieroJugar: [] }
  const d = direccion.value
  if (!/^[^@\s]+@[^@\s]+$/.test(d)) {
    cargando.value = false
    return
  }
  await cargarJugador(d)
  if (conectado.value) await cargarSiguiendo()
  const doc = await leerPublicoJson(d, RUTA_JUEGOS)
  if (doc && typeof doc === 'object') {
    listas.value = {
      tengo: limpiarLista(doc.tengo),
      quieroJugar: limpiarLista(doc.quieroJugar),
      noQuieroJugar: limpiarLista(doc.noQuieroJugar),
    }
  }
  cargando.value = false
}

async function alternar() {
  errorSeguir.value = ''
  try {
    await alternarSeguir(direccion.value, j.value?.nombre || '')
  } catch (e) {
    errorSeguir.value = `No se ha podido guardar: ${e.message || 'error desconocido'}.`
  }
}

onMounted(cargar)
watch(() => [ruta.params.host, ruta.params.usuario], cargar)
</script>

<template>
  <section class="pila-ancha">
    <RouterLink to="/" class="boton-enlace text-sm">{{ conectado ? '◀ Volver a las partidas' : '◀ Conectar remoteStorage para buscar partidas' }}</RouterLink>

    <template v-if="cargando">
      <span class="sr-only">Cargando…</span>
      <article class="caja" aria-busy="true">
        <div class="flex flex-wrap items-center gap-4">
          <div class="esqueleto size-20 shrink-0 rounded-full"></div>
          <div class="min-w-0 flex-1">
            <div class="esqueleto h-6 w-40 max-w-full"></div>
            <div class="esqueleto mt-2 h-4 w-28"></div>
            <div class="esqueleto mt-2 h-3 w-56 max-w-full"></div>
          </div>
        </div>
        <div class="esqueleto mt-4 h-9 w-56 max-w-full"></div>
        <div class="mt-4 flex flex-wrap gap-2">
          <div class="esqueleto h-8 w-24"></div>
          <div class="esqueleto h-8 w-36"></div>
        </div>
      </article>
      <article class="caja" aria-hidden="true">
        <div class="esqueleto h-6 w-44"></div>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <div v-for="n in 5" :key="'tj' + n" class="esqueleto h-5 w-20 rounded-full"></div>
        </div>
      </article>
      <article class="caja" aria-hidden="true">
        <div class="esqueleto h-6 w-56 max-w-full"></div>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <div v-for="n in 4" :key="'qj' + n" class="esqueleto h-5 w-20 rounded-full"></div>
        </div>
      </article>
    </template>

    <template v-else-if="j && j.existe">
      <article class="caja overflow-hidden p-0">
        <div class="fondo-perfil relative z-0 h-24 sm:h-28" :class="claseFondoPerfil(j.fondoPerfil)"></div>
        <div class="relative z-10 px-5 pb-5 sm:px-6 sm:pb-6">
          <div class="-mt-10 flex flex-wrap items-end gap-4">
            <AvatarUsuario
              :direccion="direccion"
              tamano="size-20"
              letra="text-2xl"
              :enlace="false"
              class="rounded-full ring-4 ring-superficie"
            />
            <div class="min-w-0 pb-1">
              <h1 class="text-xl font-bold break-words">{{ j.nombre }}</h1>
              <p v-if="j.ciudad" class="text-sm text-tenue">{{ j.ciudad }}</p>
              <p class="mono mt-1 text-xs text-tenue break-all">{{ direccion }}</p>
            </div>
          </div>
          <BotonCompartir
            class="mt-4"
            :ruta="rutaPerfil(direccion)"
            :titulo="`${j.nombre} — Playgamic`"
            texto="Mira este perfil de jugador en Playgamic"
          />
          <div v-if="conectado && !esYo" class="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              class="boton-suave px-3 py-1.5 text-sm"
              :class="{ 'boton-activo': siguiendoA }"
              :aria-pressed="siguiendoA"
              @click="alternar"
            >{{ siguiendoA ? 'Siguiendo ✓' : 'Seguir' }}</button>
            <RouterLink :to="rutaMensaje(direccion)" class="boton-principal px-3 py-1.5 text-sm">Mandar mensaje</RouterLink>
          </div>
          <p v-if="errorSeguir" class="mt-2 text-sm text-peligro">{{ errorSeguir }}</p>
        </div>
      </article>

      <article class="caja">
        <h2 class="text-lg font-bold">Juegos que tiene ({{ listas.tengo.length }})</h2>
        <p v-if="!listas.tengo.length" class="ayuda">No ha publicado juegos que tenga.</p>
        <div v-else class="mt-3 flex flex-wrap gap-1.5">
          <span v-for="x in listas.tengo" :key="'t' + x.id" class="pastilla">{{ x.nombre }}</span>
        </div>
      </article>

      <article class="caja">
        <h2 class="text-lg font-bold">Juegos a los que quiere jugar ({{ listas.quieroJugar.length }})</h2>
        <p v-if="!listas.quieroJugar.length" class="ayuda">No ha publicado juegos a los que quiera jugar.</p>
        <div v-else class="mt-3 flex flex-wrap gap-1.5">
          <span v-for="x in listas.quieroJugar" :key="'q' + x.id" class="pastilla">{{ x.nombre }}</span>
        </div>
      </article>

      <article v-if="listas.noQuieroJugar.length" class="caja">
        <h2 class="text-lg font-bold">Juegos que no quiere jugar ({{ listas.noQuieroJugar.length }})</h2>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <span v-for="x in listas.noQuieroJugar" :key="'n' + x.id" class="pastilla pastilla-mal">{{ x.nombre }}</span>
        </div>
      </article>
    </template>

    <section v-else class="caja text-center">
      <p class="text-sm text-tenue">Esa persona no tiene perfil público en Playgamic.</p>
      <RouterLink to="/" class="boton-principal mt-3">Ver las partidas</RouterLink>
    </section>
  </section>
</template>
