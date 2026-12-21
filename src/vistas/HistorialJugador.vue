<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import TarjetaJugada from '../componentes/TarjetaJugada.vue'
import { cargarJugador, jugadorDe, rutaPerfil } from '../jugadores.js'
import { listarJugadasDe, rutaJugadaDeJugador } from '../jugadas.js'

const { t } = useI18n()
const ruta = useRoute()
const direccion = computed(() => `${String(ruta.params.usuario || '').trim()}@${String(ruta.params.host || '').trim()}`.toLowerCase())
const nombre = computed(() => jugadorDe(direccion.value)?.nombre || direccion.value.split('@')[0])
const rutaPerfilJugador = computed(() => rutaPerfil(direccion.value))
const cargando = ref(true)
const todas = ref([])
const texto = ref('')

function normalizarTexto(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

function nombresDeJugada(j) {
  return (j.jugadores || []).map((p) => p.tipo === 'usuario' ? `${jugadorDe(p.direccion)?.nombre || ''} ${p.direccion}` : p.nombre).join(' ')
}

const filtradas = computed(() => {
  const q = normalizarTexto(texto.value)
  if (!q) return todas.value
  return todas.value.filter((j) => {
    const campos = [
      j.fecha, j.titulo, j.lugar, j.notas,
      ...(j.juegos || []).map((g) => g.nombre || ''),
      nombresDeJugada(j),
    ]
    return campos.some((c) => normalizarTexto(c).includes(q))
  })
})

async function cargar() {
  cargando.value = true
  try {
    await cargarJugador(direccion.value).catch(() => {})
    const res = await listarJugadasDe(direccion.value)
    todas.value = res
    const gentes = new Set()
    for (const j of res) for (const p of j.jugadores || []) if (p.tipo === 'usuario' && p.direccion) gentes.add(p.direccion)
    await Promise.all([...gentes].map((d) => cargarJugador(d).catch(() => {})))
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
          <h1 class="text-xl font-bold break-words">{{ $t('Partidas jugadas de') }} {{ nombre }}</h1>
          <p class="ayuda mt-1">{{ $t('Historial de partidas jugadas de este jugador') }}</p>
        </div>
        <RouterLink :to="rutaPerfilJugador" class="boton-suave">{{ $t('Volver al perfil') }}</RouterLink>
      </div>
      <label class="etiqueta mt-4" for="buscar-historial-jugador">{{ $t('Buscar en el historial') }}</label>
      <input
        id="buscar-historial-jugador"
        v-model="texto"
        type="search"
        class="campo"
        :placeholder="$t('Juego, lugar, persona, fecha…')"
        autocomplete="off"
      />
    </div>

    <p v-if="cargando" class="caja text-center text-sm text-tenue">{{ $t('Cargando…') }}</p>
    <p v-else-if="!todas.length" class="caja text-center text-sm text-tenue">{{ $t('Todavía no hay partidas jugadas.') }}</p>
    <p v-else-if="!filtradas.length" class="caja text-center text-sm text-tenue">{{ $t('No hay partidas jugadas que coincidan con la búsqueda.') }}</p>
    <div v-else class="rejilla grid items-stretch gap-4 sm:grid-cols-2">
      <TarjetaJugada v-for="j in filtradas" :key="j.id" :j="j" :ruta="rutaJugadaDeJugador(direccion, j.id)" />
    </div>
  </section>
</template>
