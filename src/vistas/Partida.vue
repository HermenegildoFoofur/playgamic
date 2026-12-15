<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { estado, distanciaKm, formatearFecha } from '../estado.js'
import { rs } from '../rs.js'
import { partidas, cargarPartidas, cargarApuntes, apuntarse, desapuntarse } from '../partidas.js'
import { tarjetaDe, avatarPublicoDe } from '../publico.js'

const ruta = useRoute()
const p = computed(() => partidas.find((x) => x.id === ruta.params.id))
const distancia = computed(() =>
  p.value ? distanciaKm(estado.ubicacion.lat, estado.ubicacion.lng, p.value.lat, p.value.lng) : 0
)

const cargando = ref(true)
const error = ref('')
const guardando = ref(false)
const apuntes = ref([])

const miDireccion = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())

// direccion → { nombre, avatarUrl }
const jugadores = reactive({})
const urlsCreadas = []

const participantes = computed(() => {
  if (!p.value) return []
  const lista = []
  const vista = new Set()
  for (const d of [p.value.autor, ...apuntes.value.map((a) => a.autor)]) {
    const k = String(d || '').toLowerCase()
    if (!k || vista.has(k)) continue
    vista.add(k)
    lista.push(k)
  }
  return lista
})

const esAnfitrion = computed(() => Boolean(p.value && p.value.autor && p.value.autor === miDireccion.value))
const estoyApuntado = computed(() => apuntes.value.some((a) => a.autor === miDireccion.value))
const plazasLibres = computed(() => Math.max(0, Number(p.value?.maximo || 0) - participantes.value.length))

async function cargarJugador(direccion) {
  const d = String(direccion || '').toLowerCase()
  if (jugadores[d]?.cargado) return
  jugadores[d] = { nombre: '', avatarUrl: '', cargado: false }
  const [tarjeta, blob] = await Promise.all([tarjetaDe(d), avatarPublicoDe(d)])
  let avatarUrl = ''
  if (blob) {
    avatarUrl = URL.createObjectURL(blob)
    urlsCreadas.push(avatarUrl)
  }
  jugadores[d] = {
    nombre: (tarjeta && tarjeta.nombre) || d.split('@')[0],
    avatarUrl,
    cargado: true,
  }
}

async function recargarJugadores() {
  await Promise.all(participantes.value.map((d) => cargarJugador(d)))
}

async function cargarApuntesDe() {
  if (!p.value) return
  apuntes.value = await cargarApuntes(p.value.id)
  await recargarJugadores()
}

async function alternarApunte() {
  if (!p.value || guardando.value || esAnfitrion.value) return
  if (!miDireccion.value) {
    error.value = 'Conecta tu almacén de usuario para apuntarte.'
    return
  }
  if (!estoyApuntado.value && plazasLibres.value <= 0) return
  guardando.value = true
  error.value = ''
  try {
    if (estoyApuntado.value) await desapuntarse(p.value.id, miDireccion.value)
    else await apuntarse(p.value.id, miDireccion.value)
    apuntes.value = await cargarApuntes(p.value.id)
    await recargarJugadores()
  } catch (e) {
    error.value = `No se ha podido guardar: ${e.message || 'error desconocido'}.`
  } finally {
    guardando.value = false
  }
}

onMounted(async () => {
  await cargarPartidas()
  await cargarApuntesDe()
  cargando.value = false
})

onBeforeUnmount(() => {
  for (const u of urlsCreadas) URL.revokeObjectURL(u)
})
</script>

<template>
  <section v-if="cargando" class="caja text-center text-sm text-tenue">Cargando la partida…</section>

  <section v-else-if="p" class="pila-ancha">
    <RouterLink to="/" class="boton-enlace text-sm">◀ Volver a las partidas</RouterLink>

    <article class="caja">
      <h1 class="text-2xl font-bold">{{ p.titulo }}</h1>
      <p class="mt-2 text-texto">
        <strong>{{ formatearFecha(p.fecha) }}</strong> a las {{ p.hora }}
      </p>
      <p class="text-sm text-tenue">
        {{ p.lugar }} · <span class="font-mono">{{ distancia.toFixed(1).replace('.', ',') }} km</span> de {{ estado.ubicacion.nombre }}
      </p>

      <div class="mt-3 flex flex-wrap gap-1.5">
        <span v-for="j in p.juegos" :key="j.id" class="pastilla">{{ j.nombre }}</span>
        <span v-for="c in p.categorias" :key="c" class="pastilla">{{ c }}</span>
      </div>

      <p v-if="p.notas" class="mt-4 text-sm">{{ p.notas }}</p>
      <p class="mt-3 text-xs text-tenue">
        Organiza {{ jugadores[p.autor]?.nombre || p.autor }}
      </p>
    </article>

    <article class="caja">
      <h2 class="text-lg font-bold">Jugadores ({{ participantes.length }} de {{ p.maximo }})</h2>
      <p class="ayuda">La partida admite de {{ p.minimo }} a {{ p.maximo }} personas.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <span
          v-for="d in participantes"
          :key="d"
          class="pastilla items-center gap-2 py-1 pl-1 pr-2.5 text-sm"
          :class="{ 'pastilla-bien': d === miDireccion }"
        >
          <img v-if="jugadores[d]?.avatarUrl" :src="jugadores[d].avatarUrl" alt="" class="size-7 rounded-full object-cover" />
          <span
            v-else
            class="flex size-7 items-center justify-center rounded-full bg-superficie text-xs font-bold text-tenue"
            aria-hidden="true"
          >{{ (jugadores[d]?.nombre || d).charAt(0).toUpperCase() }}</span>
          {{ jugadores[d]?.nombre || d.split('@')[0] }}
        </span>
        <span v-for="i in plazasLibres" :key="'hueco' + i" class="pastilla opacity-60">plaza libre</span>
      </div>

      <p v-if="esAnfitrion" class="mt-4 text-sm text-tenue">Organizas tú esta partida.</p>
      <button
        v-else
        class="mt-4 w-full sm:w-auto"
        :class="estoyApuntado ? 'boton-suave' : 'boton-principal'"
        :disabled="guardando || (!estoyApuntado && plazasLibres === 0)"
        @click="alternarApunte"
      >
        {{ estoyApuntado ? 'Quitarme de la partida' : (plazasLibres ? 'Me apunto' : 'Completa') }}
      </button>
      <p v-if="error" class="mt-2 text-sm text-peligro">{{ error }}</p>
      <p class="ayuda mt-2">Tu apunte es un documento tuyo en el índice; la partida sigue en el almacén de quien la organiza.</p>
    </article>
  </section>

  <section v-else class="caja text-center">
    <p class="text-sm text-tenue">Esa partida ya no existe.</p>
    <RouterLink to="/" class="boton-principal mt-3">Ver las partidas</RouterLink>
  </section>
</template>
