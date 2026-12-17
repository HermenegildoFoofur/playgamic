<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { formatearFecha } from '../estado.js'
import { jugadorDe, inicialDe, rutaPerfil } from '../jugadores.js'

const props = defineProps({
  p: { type: Object, required: true },
  ruta: { type: String, default: '' },
  etiqueta: { type: String, default: '' },
  privada: { type: Boolean, default: false },
  distancia: { type: Number, default: null },
  participantes: { type: Array, default: () => [] },
  noQuerido: { type: Boolean, default: false },
})

const destino = computed(() => props.ruta || `/partida/${props.p.id}`)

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
  <article class="caja tarjeta-partida flex h-full w-full flex-col" :class="{ 'opacity-80': noQuerido }">
    <div class="flex flex-wrap items-start justify-between gap-1.5">
      <RouterLink :to="destino" class="min-w-0 font-titulo text-lg font-bold text-texto break-words hover:text-acento">
        {{ p.titulo }}
      </RouterLink>
      <span v-if="privada || etiqueta" class="flex shrink-0 flex-wrap gap-1">
        <span v-if="privada" class="pastilla pastilla-bien">Privada</span>
        <span v-if="etiqueta" class="pastilla">{{ etiqueta }}</span>
      </span>
    </div>
    <p class="mt-1 text-sm text-texto">
      <strong>{{ formatearFecha(p.fecha) }}</strong> · {{ p.hora }}<template v-if="km"> · <span class="font-mono">{{ km }}</span></template>
    </p>
    <p class="text-sm text-tenue break-words">{{ p.lugar }}</p>

    <div v-if="(p.juegos && p.juegos.length) || (p.categorias && p.categorias.length) || noQuerido" class="mt-2 flex flex-wrap gap-1.5">
      <span v-for="j in p.juegos || []" :key="j.id" class="pastilla">{{ j.nombre }}</span>
      <span v-for="c in p.categorias || []" :key="c" class="pastilla">{{ c }}</span>
      <span v-if="noQuerido" class="pastilla pastilla-mal">tiene juegos que no quieres</span>
    </div>

    <div class="mt-3 flex flex-wrap items-center gap-1.5">
      <RouterLink
        v-for="d in participantes"
        :key="d"
        :to="rutaPerfil(d)"
        class="block"
        :title="`Ver el perfil público de ${jugadorDe(d)?.nombre || d.split('@')[0]}`"
      >
        <img v-if="jugadorDe(d)?.avatarUrl" :src="jugadorDe(d).avatarUrl" alt="" class="size-7 rounded-full object-cover bg-superficie-2" />
        <span
          v-else
          class="flex size-7 items-center justify-center rounded-full bg-superficie text-xs font-bold text-tenue"
          aria-hidden="true"
        >{{ inicialDe(d) }}</span>
      </RouterLink>
      <span
        v-for="n in plazas.obligatorias"
        :key="'ob' + n"
        class="flex size-7 items-center justify-center rounded-full border border-solid border-acento bg-transparent text-xs font-bold text-acento"
        title="Plaza libre obligatoria"
        aria-hidden="true"
      >+</span>
      <span
        v-for="n in plazas.opcionales"
        :key="'op' + n"
        class="flex size-7 items-center justify-center rounded-full border border-dashed border-borde text-xs text-tenue"
        title="Plaza libre opcional"
        aria-hidden="true"
      >+</span>
    </div>

    <div class="mt-auto pt-3">
      <slot name="acciones">
        <RouterLink :to="destino" class="boton-suave w-full">Ver partida</RouterLink>
      </slot>
    </div>
  </article>
</template>
