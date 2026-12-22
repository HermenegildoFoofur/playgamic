<script setup>
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { cargarEstadisticasDe, TOTAL_LOGROS, puntosTotales } from '../gamificacion.js'
import InsigniaLogro from './InsigniaLogro.vue'
import PuntoIcono from './PuntoIcono.vue'
import iconoLogros from '../assets/iconos/logros.svg?raw'

const props = defineProps({
  direccion: { type: String, default: '' },
  propio: { type: Boolean, default: false },
})

const cargando = ref(true)
const error = ref('')
const stats = ref(null)
let cargaId = 0

const logros = computed(() => stats.value?.logros || [])
const conseguidos = computed(() => logros.value.filter((l) => l.conseguido).length)
const puntos = computed(() => stats.value ? puntosTotales(stats.value, logros.value) : 0)

async function cargar() {
  const id = ++cargaId
  cargando.value = true
  error.value = ''
  try {
    const res = await cargarEstadisticasDe(props.direccion)
    if (id === cargaId) stats.value = res
  } catch (e) {
    if (id === cargaId) { stats.value = null; error.value = e.message || '' }
  } finally {
    if (id === cargaId) cargando.value = false
  }
}

watch(() => props.direccion, cargar, { immediate: true })
</script>

<template>
  <section class="caja">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-lg font-bold">{{ $t('Estadísticas') }}</h2>
      <div class="flex flex-wrap items-center gap-2">
        <span v-if="stats" class="pastilla pastilla-bien inline-flex items-center gap-1">{{ puntos }} <PuntoIcono /> {{ $t('puntos') }}</span>
        <RouterLink to="/logros" class="boton-logros inline-flex items-center gap-1.5 rounded-lg border border-amber-200/50 bg-gradient-to-br from-amber-300 to-orange-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-110">
          <span class="icono-enlinea" v-html="iconoLogros"></span> {{ $t('Logros') }}
        </RouterLink>
      </div>
    </div>
    <p v-if="cargando" class="ayuda mt-2">{{ $t('Cargando…') }}</p>
    <p v-else-if="error" class="mt-2 text-sm text-peligro">{{ error }}</p>
    <template v-else-if="stats">
      <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div class="rounded-lg border border-borde bg-superficie-2 p-2.5">
          <p class="text-xs text-tenue">{{ $t('Partidas jugadas') }}</p>
          <p class="font-titulo text-2xl font-bold text-texto">{{ stats.jugadas }}</p>
        </div>
        <div class="rounded-lg border border-borde bg-superficie-2 p-2.5">
          <p class="text-xs text-tenue">{{ $t('Ganadas') }}</p>
          <p class="font-titulo text-2xl font-bold text-exito">{{ stats.ganadas }}</p>
        </div>
        <div class="rounded-lg border border-borde bg-superficie-2 p-2.5">
          <p class="text-xs text-tenue">{{ $t('Perdidas') }}</p>
          <p class="font-titulo text-2xl font-bold text-peligro">{{ stats.perdidas }}</p>
        </div>
        <div class="rounded-lg border border-borde bg-superficie-2 p-2.5">
          <p class="text-xs text-tenue">{{ $t('Sesiones registradas') }}</p>
          <p class="font-titulo text-2xl font-bold text-texto">{{ stats.sesiones }}</p>
        </div>
        <div class="rounded-lg border border-borde bg-superficie-2 p-2.5">
          <p class="text-xs text-tenue">{{ $t('Partidas creadas') }}</p>
          <p class="font-titulo text-2xl font-bold text-texto">{{ stats.creadas }}</p>
        </div>
      </div>

      <div v-if="stats.juegosMasJugados?.length" class="mt-4">
        <h3 class="text-sm font-semibold text-texto">{{ $t('Juegos más jugados') }}</h3>
        <ul class="mt-2 pila">
          <li v-for="j in stats.juegosMasJugados" :key="j.nombre" class="flex flex-wrap items-center gap-2 border-t border-borde pt-2">
            <span class="min-w-0 flex-1 text-sm text-texto break-words">{{ j.nombre }}</span>
            <span class="pastilla">{{ j.jugadas === 1 ? $t('1 partida') : $t('{n} partidas', { n: j.jugadas }) }}</span>
            <span v-if="j.ganadas" class="pastilla pastilla-bien">{{ j.ganadas === 1 ? $t('1 ganada') : $t('{n} ganadas', { n: j.ganadas }) }}</span>
            <span v-if="j.perdidas" class="pastilla pastilla-mal">{{ j.perdidas === 1 ? $t('1 perdida') : $t('{n} perdidas', { n: j.perdidas }) }}</span>
          </li>
        </ul>
      </div>

      <div class="mt-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-texto">{{ $t('Logros') }} ({{ conseguidos }}/{{ TOTAL_LOGROS }})</h3>
          <RouterLink to="/logros" class="boton-enlace text-xs text-acento">{{ $t('Ver logros y progreso') }}</RouterLink>
        </div>
        <div class="mt-2 flex flex-wrap gap-1.5">
          <InsigniaLogro
            v-for="l in logros"
            :key="l.id"
            :id="l.id"
            :nombre="l.nombre"
            :conseguido="l.conseguido"
            tamano="size-11"
          />
        </div>
      </div>
    </template>
  </section>
</template>
