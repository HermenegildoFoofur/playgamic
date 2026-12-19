<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import TarjetaPartida from './TarjetaPartida.vue'
import { cargarPartidasDeUsuario, cargarParticipantesDePartidas, rutaPartidaDeJugador, rutaPartidasDeJugador } from '../partidasJugador.js'

const props = defineProps({
  direccion: { type: String, default: '' },
})

const cargando = ref(true)
const lista = ref([])
const apuntesPorPartida = reactive({})
const slideRef = ref(null)
const puedeIzq = ref(false)
const puedeDer = ref(false)
let cargaId = 0

const rutaTodas = computed(() => rutaPartidasDeJugador(props.direccion))

async function cargar() {
  const id = ++cargaId
  cargando.value = true
  try {
    const res = await cargarPartidasDeUsuario(props.direccion)
    const partes = await cargarParticipantesDePartidas(res)
    if (id === cargaId) {
      lista.value = res
      for (const k of Object.keys(apuntesPorPartida)) delete apuntesPorPartida[k]
      Object.assign(apuntesPorPartida, partes)
    }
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

onBeforeUnmount(() => {
  window.removeEventListener('resize', actualizarFlechas)
})
</script>

<template>
  <section class="pila">
    <h2 class="text-lg font-bold">
      {{ $t('Sus partidas') }}
      <span v-if="!cargando" class="text-sm font-normal text-tenue">({{ lista.length }})</span>
    </h2>
    <p v-if="cargando" class="ayuda">{{ $t('Cargando…') }}</p>
    <p v-else-if="!lista.length" class="text-sm text-tenue">{{ $t('No tiene partidas visibles.') }}</p>
    <div v-else class="slide-marco -mx-4">
      <div
        ref="slideRef"
        class="slide-x slide-centrado flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
        @scroll="actualizarFlechas"
      >
        <div v-for="p in lista" :key="p.id" class="tarjeta-slide flex shrink-0">
          <TarjetaPartida
            :p="p"
            :ruta="rutaPartidaDeJugador(p)"
            :privada="Boolean(p.privada)"
            :participantes="apuntesPorPartida[p.id] || []"
          />
        </div>
        <div class="tarjeta-slide flex shrink-0">
          <RouterLink
            :to="rutaTodas"
            class="caja tarjeta-partida flex h-full w-full flex-col items-center justify-center gap-2 text-center transition hover:border-acento hover:shadow-md"
          >
            <i class="fa-solid fa-list-ul text-2xl text-acento" aria-hidden="true"></i>
            <span class="font-titulo text-lg font-bold text-texto">{{ $t('Ver todas') }}</span>
            <span class="text-xs text-tenue">{{ $t('Todas las partidas de este jugador') }}</span>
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
