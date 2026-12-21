<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import TarjetaJugada from './TarjetaJugada.vue'
import { listarJugadasDe, rutaHistorialDeJugador, rutaJugadaDeJugador } from '../jugadas.js'

const props = defineProps({
  direccion: { type: String, default: '' },
  propio: { type: Boolean, default: false },
})

const cargando = ref(true)
const lista = ref([])
const slideRef = ref(null)
const puedeIzq = ref(false)
const puedeDer = ref(false)
let cargaId = 0

const rutaTodas = computed(() => rutaHistorialDeJugador(props.direccion))

async function cargar() {
  const id = ++cargaId
  cargando.value = true
  try {
    const res = await listarJugadasDe(props.direccion)
    if (id === cargaId) lista.value = res
  } catch (e) {
    if (id === cargaId) lista.value = []
  } finally {
    if (id === cargaId) {
      cargando.value = false
      await nextTick()
      actualizarFlechas()
    }
  }
}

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

watch(() => props.direccion, cargar)
watch(lista, async () => {
  await nextTick()
  actualizarFlechas()
})

onMounted(() => {
  cargar()
  window.addEventListener('resize', actualizarFlechas)
})
onBeforeUnmount(() => window.removeEventListener('resize', actualizarFlechas))
</script>

<template>
  <section class="pila">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-lg font-bold">
        {{ $t('Partidas jugadas') }}
        <span v-if="!cargando" class="text-sm font-normal text-tenue">({{ lista.length }})</span>
      </h2>
      <RouterLink v-if="propio" to="/historial/nueva" class="boton-suave px-3 py-1.5 text-xs">
        <i class="fa-solid fa-plus" aria-hidden="true"></i> {{ $t('Registrar sesión de juego') }}
      </RouterLink>
    </div>
    <p v-if="cargando" class="ayuda">{{ $t('Cargando…') }}</p>
    <div v-else class="slide-marco -mx-4">
      <div
        ref="slideRef"
        class="slide-x slide-centrado flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
        @scroll="actualizarFlechas"
      >
        <div v-for="j in lista" :key="j.id" class="tarjeta-slide flex shrink-0">
          <TarjetaJugada :j="j" :ruta="rutaJugadaDeJugador(direccion, j.id)" />
        </div>
        <div class="tarjeta-slide flex shrink-0">
          <RouterLink
            :to="rutaTodas"
            class="caja tarjeta-partida flex h-full w-full flex-col items-center justify-center gap-2 text-center transition hover:border-acento hover:shadow-md"
          >
            <i class="fa-solid fa-clock-rotate-left text-2xl text-acento" aria-hidden="true"></i>
            <span class="font-titulo text-lg font-bold text-texto">{{ $t('Ver todo el historial') }}</span>
            <span class="text-xs text-tenue">{{ $t('Buscar en las partidas jugadas') }}</span>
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
  </section>
</template>
