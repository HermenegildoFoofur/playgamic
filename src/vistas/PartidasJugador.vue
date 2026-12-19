<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import TarjetaPartida from '../componentes/TarjetaPartida.vue'
import { cargarJugador, jugadorDe, rutaPerfil } from '../jugadores.js'
import { cargarPartidasDeUsuario, cargarParticipantesDePartidas, rutaPartidaDeJugador } from '../partidasJugador.js'

const { t } = useI18n()
const ruta = useRoute()
const direccion = computed(() => `${String(ruta.params.usuario || '').trim()}@${String(ruta.params.host || '').trim()}`.toLowerCase())
const nombre = computed(() => jugadorDe(direccion.value)?.nombre || direccion.value.split('@')[0])
const rutaPerfilJugador = computed(() => rutaPerfil(direccion.value))
const cargando = ref(true)
const todas = ref([])
const apuntesPorPartida = reactive({})
const texto = ref('')

function normalizarTexto(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

const filtradas = computed(() => {
  const q = normalizarTexto(texto.value)
  if (!q) return todas.value
  return todas.value.filter((p) => {
    const campos = [
      p.titulo,
      p.lugar,
      ...(p.juegos || []).map((j) => j.nombre || ''),
    ]
    return campos.some((c) => normalizarTexto(c).includes(q))
  })
})

async function cargar() {
  cargando.value = true
  try {
    await cargarJugador(direccion.value).catch(() => {})
    const res = await cargarPartidasDeUsuario(direccion.value)
    const partes = await cargarParticipantesDePartidas(res)
    todas.value = res
    for (const k of Object.keys(apuntesPorPartida)) delete apuntesPorPartida[k]
    Object.assign(apuntesPorPartida, partes)
  } catch (e) {
    todas.value = []
  } finally {
    cargando.value = false
  }
}

onMounted(cargar)
watch(() => [ruta.params.host, ruta.params.usuario], cargar)
</script>

<template>
  <section class="pila-ancha">
    <div class="caja">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-xl font-bold break-words">{{ $t('Partidas de') }} {{ nombre }}</h1>
          <p class="ayuda mt-1">{{ $t('Todas las partidas de este jugador') }}</p>
        </div>
        <RouterLink :to="rutaPerfilJugador" class="boton-suave">{{ $t('Volver al perfil') }}</RouterLink>
      </div>
      <label class="etiqueta mt-4" for="buscar-partidas-jugador">{{ $t('Buscar en sus partidas') }}</label>
      <input
        id="buscar-partidas-jugador"
        v-model="texto"
        type="search"
        class="campo"
        :placeholder="$t('Título, juego o lugar…')"
        autocomplete="off"
      />
    </div>

    <p v-if="cargando" class="caja text-center text-sm text-tenue">{{ $t('Cargando…') }}</p>
    <p v-else-if="!todas.length" class="caja text-center text-sm text-tenue">{{ $t('No tiene partidas visibles.') }}</p>
    <p v-else-if="!filtradas.length" class="caja text-center text-sm text-tenue">{{ $t('No hay partidas que coincidan con la búsqueda.') }}</p>
    <div v-else class="rejilla grid items-stretch gap-4 sm:grid-cols-2">
      <TarjetaPartida
        v-for="p in filtradas"
        :key="p.id"
        :p="p"
        :ruta="rutaPartidaDeJugador(p)"
        :privada="Boolean(p.privada)"
        :participantes="apuntesPorPartida[p.id] || []"
      />
    </div>
  </section>
</template>
