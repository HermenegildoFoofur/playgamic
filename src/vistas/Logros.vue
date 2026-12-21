<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { rs } from '../rs.js'
import { LOGROS, TOTAL_LOGROS, cargarEstadisticasDe, cargarRankingLogros, puntosTotales } from '../gamificacion.js'
import { cargarJugador, jugadorDe, rutaPerfil } from '../jugadores.js'
import InsigniaLogro from '../componentes/InsigniaLogro.vue'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import PuntoIcono from '../componentes/PuntoIcono.vue'

const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const cargando = ref(true)
const error = ref('')
const misLogros = ref([])
const statsMios = ref(null)
const ranking = ref([])

const conseguidosMios = computed(() => misLogros.value.filter((l) => l.conseguido).length)
const puntosMios = computed(() => puntosTotales(statsMios.value, misLogros.value))
const rankingConseguido = computed(() => ranking.value.filter((u) => u.puntos > 0))
const top = computed(() => rankingConseguido.value.slice(0, 10))
const miPosicion = computed(() => rankingConseguido.value.findIndex((u) => u.direccion === mi.value) + 1)

const catalogo = computed(() => LOGROS.map((l) => {
  const mio = misLogros.value.find((x) => x.id === l.id) || null
  const gente = ranking.value
    .filter((u) => u.logros.some((x) => x.id === l.id && x.conseguido))
    .slice(0, 5)
  return { ...l, mio, gente }
}))

function nombreDe(d) {
  return jugadorDe(d)?.nombre || String(d || '').split('@')[0]
}

onMounted(async () => {
  cargando.value = true
  error.value = ''
  try {
    const [mios, rank] = await Promise.all([
      cargarEstadisticasDe(mi.value),
      cargarRankingLogros(),
    ])
    statsMios.value = mios
    misLogros.value = mios.logros || []
    ranking.value = rank
    const gente = new Set()
    for (const u of rank.slice(0, 20)) gente.add(u.direccion)
    for (const l of LOGROS) {
      for (const u of rank.filter((x) => x.logros.some((y) => y.id === l.id && y.conseguido)).slice(0, 5)) gente.add(u.direccion)
    }
    await Promise.all([...gente].map((d) => cargarJugador(d).catch(() => {})))
  } catch (e) {
    error.value = e.message || ''
  } finally {
    cargando.value = false
  }
})
</script>

<template>
  <section class="pila-ancha">
    <div class="caja">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-xl font-bold"><i class="fa-solid fa-medal mr-1 text-acento" aria-hidden="true"></i> {{ $t('Logros de Playgamic') }}</h1>
          <p class="ayuda mt-1">
            {{ $t('Gana partidas, registra sesiones y crea partidas para desbloquear insignias. Cada logro vale 10 puntos y aparece aquí con lo que te falta para conseguirlo.') }}
          </p>
          <p class="ayuda mt-0.5">
            {{ $t('Ganas 10 puntos por cada logro, 5 por cada sesión registrada, 2 por cada partida registrada y 1 por cada partida creada.') }}
          </p>
        </div>
        <RouterLink to="/perfil" class="boton-suave">{{ $t('Volver al perfil') }}</RouterLink>
      </div>
      <div v-if="!cargando && !error && misLogros.length" class="mt-3 flex flex-wrap gap-2">
        <span class="pastilla pastilla-bien">{{ $t('Tus logros') }}: {{ conseguidosMios }}/{{ TOTAL_LOGROS }}</span>
        <span class="pastilla inline-flex items-center gap-1">{{ $t('Tus puntos') }}: {{ puntosMios }} <PuntoIcono /> {{ $t('puntos') }}</span>
        <span v-if="miPosicion" class="pastilla">{{ $t('Puesto en el TOP') }}: #{{ miPosicion }}</span>
      </div>
    </div>

    <p v-if="cargando" class="caja text-center text-sm text-tenue" aria-busy="true">
      {{ $t('Cargando logros y ranking…') }}
    </p>
    <p v-else-if="error" class="caja text-sm text-peligro">{{ error }}</p>

    <template v-else>
      <section class="caja">
        <h2 class="text-lg font-bold">{{ $t('TOP de puntos') }}</h2>
        <p class="ayuda mt-1">{{ $t('Personas con más puntos conseguidos.') }}</p>
        <p v-if="!top.length" class="mt-2 text-sm text-tenue">{{ $t('Todavía no hay nadie en el TOP.') }}</p>
        <ol v-else class="mt-3 pila">
          <li
            v-for="(u, i) in top"
            :key="u.direccion"
            class="flex flex-wrap items-center gap-2 border-t border-borde pt-2"
            :class="{ 'font-semibold': u.direccion === mi }"
          >
            <span class="w-6 shrink-0 text-center font-titulo text-base font-bold" :class="i === 0 ? 'text-acento' : 'text-tenue'">{{ i + 1 }}</span>
            <AvatarUsuario :direccion="u.direccion" tamano="size-7" letra="text-xs" />
            <RouterLink :to="rutaPerfil(u.direccion)" class="min-w-0 flex-1 text-sm text-texto break-words hover:text-acento">
              {{ nombreDe(u.direccion) }}<span v-if="u.direccion === mi" class="text-xs text-acento"> ({{ $t('tú') }})</span>
            </RouterLink>
            <span class="pastilla inline-flex items-center gap-1 font-semibold">{{ u.puntos }} <PuntoIcono /> {{ $t('puntos') }}</span>
            <span class="pastilla pastilla-bien">{{ u.conseguidos }}/{{ TOTAL_LOGROS }}</span>
          </li>
        </ol>
      </section>

      <section class="pila">
        <h2 class="text-lg font-bold">{{ $t('Todos los logros') }}</h2>
        <div class="rejilla grid items-stretch gap-3 sm:grid-cols-2">
          <article
            v-for="l in catalogo"
            :key="l.id"
            class="caja flex h-full flex-col gap-2"
            :class="{ 'border-exito/50': l.mio?.conseguido }"
          >
            <div class="flex items-start gap-3">
              <InsigniaLogro :id="l.id" :nombre="l.nombre" :conseguido="Boolean(l.mio?.conseguido)" tamano="size-16" />
              <div class="min-w-0 flex-1">
                <h3 class="font-titulo text-base font-bold text-texto break-words">{{ $t(l.nombre) }}</h3>
                <p class="text-sm text-tenue break-words">{{ $t(l.descripcion) }}</p>
              </div>
            </div>
            <div v-if="l.mio">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-mono text-tenue">{{ l.mio.progreso }}/{{ l.meta }}</span>
                <span v-if="l.mio.conseguido" class="font-semibold text-exito">{{ $t('¡Conseguido!') }}</span>
                <span v-else class="text-tenue">{{ l.mio.falta === 1 ? $t('Te falta 1 para conseguirlo') : $t('Te faltan {n} para conseguirlo', { n: l.mio.falta }) }}</span>
              </div>
              <div class="mt-1 h-2 overflow-hidden rounded-full bg-superficie-2">
                <div
                  class="h-full rounded-full transition-all"
                  :class="l.mio.conseguido ? 'bg-exito' : 'bg-acento'"
                  :style="{ width: Math.max(4, Math.round((l.mio.progreso / l.meta) * 100)) + '%' }"
                ></div>
              </div>
            </div>
            <div class="mt-auto border-t border-borde pt-2">
              <p class="text-xs font-semibold text-tenue">{{ $t('Conseguido por') }}:</p>
              <div v-if="l.gente.length" class="mt-1 flex flex-wrap items-center gap-1.5">
                <RouterLink
                  v-for="u in l.gente"
                  :key="u.direccion"
                  :to="rutaPerfil(u.direccion)"
                  class="inline-flex items-center gap-1 rounded-full border border-borde bg-superficie-2 px-2 py-0.5 text-xs text-texto hover:border-acento"
                >
                  <AvatarUsuario :direccion="u.direccion" tamano="size-4" letra="text-[9px]" />
                  {{ nombreDe(u.direccion) }}
                </RouterLink>
              </div>
              <p v-else class="mt-1 text-xs text-tenue">{{ $t('Nadie lo ha conseguido todavía.') }}</p>
            </div>
          </article>
        </div>
      </section>
    </template>
  </section>
</template>
