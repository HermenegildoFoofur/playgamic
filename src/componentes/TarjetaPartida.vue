<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { fechaConEtiqueta } from '../estado.js'
import AvatarUsuario from './AvatarUsuario.vue'
import CategoriaPastilla from './CategoriaPastilla.vue'
import { claseFondoPerfil, FONDO_PERFIL_DEFECTO, claseDibujoPartida, DIBUJO_PARTIDA_DEFECTO } from '../avatares.js'
import AccionesJuego from './AccionesJuego.vue'

const props = defineProps({
  p: { type: Object, required: true },
  ruta: { type: String, default: '' },
  etiqueta: { type: String, default: '' },
  privada: { type: Boolean, default: false },
  distancia: { type: Number, default: null },
  participantes: { type: Array, default: () => [] },
  noQuerido: { type: Boolean, default: false },
  confirmado: { type: Boolean, default: false },
})

const router = useRouter()
const { t } = useI18n()
const destino = computed(() => props.ruta || `/partida/${props.p.id}`)
const chatDestino = computed(() => (props.privada ? props.ruta : `${destino.value}#chat`))
const enlaceMaps = computed(() => (props.p.lugar
  ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(props.p.lugar)}`
  : ''))

function abrir(event) {
  if (event?.target?.closest?.('a, button, input, textarea, select, label')) return
  router.push(destino.value)
}

const plazas = computed(() => {
  const total = Math.max(0, Number(props.p.maximo || 0))
  const minimo = Math.min(total, Math.max(1, Number(props.p.minimo || 0)))
  const ocupadas = props.participantes.length
  const libres = Math.max(0, total - ocupadas)
  const obligatorias = Math.max(0, Math.min(minimo, total) - ocupadas)
  const opcionales = Math.max(0, libres - obligatorias)
  return { libres, obligatorias, opcionales }
})

const km = computed(() => {
  if (!Number.isFinite(props.distancia)) return ''
  const n = props.distancia
  return n < 1 ? `${Math.round(n * 1000)} m` : `${n.toFixed(1).replace('.', ',')} km`
})
</script>

<template>
  <article
    class="caja tarjeta-partida flex h-full w-full cursor-pointer flex-col transition hover:shadow-md"
    :class="[claseFondoPerfil(p.fondo || FONDO_PERFIL_DEFECTO), claseDibujoPartida(p.fondoDibujo || DIBUJO_PARTIDA_DEFECTO), { 'opacity-80': noQuerido }]"
    role="link"
    tabindex="0"
    @click="abrir"
    @keydown.enter.prevent="abrir"
  >
    <div class="flex flex-wrap items-start justify-between gap-1.5">
      <RouterLink :to="destino" class="min-w-0 font-titulo text-lg font-bold text-texto break-words hover:text-acento">
        {{ p.titulo }}
      </RouterLink>
      <span v-if="privada || etiqueta" class="flex shrink-0 flex-wrap gap-1">
        <span v-if="privada" class="pastilla pastilla-bien">{{ $t('Privada') }}</span>
        <span v-if="etiqueta" class="pastilla">{{ etiqueta }}</span>
      </span>
    </div>
    <p class="mt-1 text-sm text-texto">
      <strong>{{ fechaConEtiqueta(p.fecha) }}</strong> · {{ p.hora }}<template v-if="km"> · <span class="font-mono">{{ km }}</span></template>
    </p>
    <p class="text-sm text-tenue break-words">{{ p.lugar }}</p>

    <div v-if="(p.juegos && p.juegos.length) || (p.categorias && p.categorias.length) || noQuerido" class="mt-2 flex flex-wrap gap-1.5">
      <span v-for="j in p.juegos || []" :key="j.id" class="pastilla inline-flex items-center gap-1.5">
        {{ j.nombre }}
        <AccionesJuego :juego="j" />
      </span>
      <CategoriaPastilla v-for="c in p.categorias || []" :key="c" :nombre="c" />
      <span v-if="noQuerido" class="pastilla pastilla-mal">{{ $t('tiene juegos que no quieres') }}</span>
    </div>

    <div v-if="confirmado" class="mt-3 flex flex-wrap gap-2">
      <RouterLink
        :to="chatDestino"
        class="boton-suave px-3 py-1.5 text-xs"
        @click.stop
      ><i class="fa-solid fa-comments" aria-hidden="true"></i> {{ $t('Chat') }}</RouterLink>
      <a
        v-if="enlaceMaps"
        :href="enlaceMaps"
        target="_blank"
        rel="noopener noreferrer"
        class="boton-suave px-3 py-1.5 text-xs"
        @click.stop
      ><i class="fa-solid fa-location-dot" aria-hidden="true"></i> {{ $t('Cómo llegar') }}</a>
    </div>

    <div class="mt-3 flex flex-wrap items-center gap-1.5">
      <AvatarUsuario
        v-for="d in participantes"
        :key="d"
        :direccion="d"
        tamano="size-7"
        letra="text-xs"
      />
      <span
        v-for="n in plazas.obligatorias"
        :key="'ob' + n"
        class="flex size-7 items-center justify-center rounded-full border border-solid border-acento bg-transparent text-xs font-bold text-acento"
        :title="$t('Plaza libre obligatoria')"
        aria-hidden="true"
      >+</span>
      <span
        v-for="n in plazas.opcionales"
        :key="'op' + n"
        class="flex size-7 items-center justify-center rounded-full border border-dashed border-borde text-xs text-tenue"
        :title="$t('Plaza libre opcional')"
        aria-hidden="true"
      >+</span>
    </div>

  </article>
</template>
