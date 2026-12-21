<script setup>
import { computed, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatearFecha } from '../estado.js'
import { cargarJugador, jugadorDe } from '../jugadores.js'
import AvatarUsuario from './AvatarUsuario.vue'

const props = defineProps({
  j: { type: Object, required: true },
})
const { t } = useI18n()
const nombres = reactive({})

const titulo = computed(() => {
  const propio = String(props.j?.titulo || '').trim()
  if (propio) return propio
  const lista = (props.j?.juegos || []).map((g) => g.nombre).filter(Boolean)
  return lista.length ? lista.join(' + ') : t('Partida')
})

const usuarios = computed(() => (props.j?.jugadores || []).filter((x) => x.tipo === 'usuario' && x.direccion))
const externos = computed(() => (props.j?.jugadores || []).filter((x) => x.tipo === 'externo' && x.nombre))

async function cargar() {
  await Promise.all(usuarios.value.map(async (x) => {
    const d = x.direccion
    if (!nombres[d]) nombres[d] = d.split('@')[0]
    try {
      await cargarJugador(d)
      nombres[d] = jugadorDe(d)?.nombre || nombres[d]
    } catch (e) { /* sin tarjeta */ }
  }))
}
watch(() => props.j?.id, cargar, { immediate: true })
</script>

<template>
  <article class="caja tarjeta-partida flex h-full w-full flex-col">
    <div class="flex flex-wrap items-start justify-between gap-1.5">
      <h3 class="min-w-0 font-titulo text-lg font-bold break-words text-texto">{{ titulo }}</h3>
      <span class="pastilla shrink-0">{{ formatearFecha(j.fecha) }}</span>
    </div>
    <p v-if="j.lugar" class="mt-1 text-sm text-tenue break-words">
      <i class="fa-solid fa-location-dot mr-1" aria-hidden="true"></i>{{ j.lugar }}
    </p>
    <div v-if="j.juegos?.length" class="mt-2 flex flex-wrap gap-1.5">
      <span v-for="(g, i) in j.juegos" :key="g.id + '-' + i" class="pastilla">{{ g.nombre }}</span>
    </div>
    <div v-if="j.notas" class="mt-2 text-sm text-tenue break-words">{{ j.notas }}</div>
    <div v-if="usuarios.length || externos.length" class="mt-auto pt-3">
      <p class="text-xs text-tenue">{{ $t('Jugadores') }}</p>
      <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
        <span
          v-for="p in usuarios"
          :key="p.direccion"
          :title="nombres[p.direccion] || p.direccion"
        >
          <AvatarUsuario :direccion="p.direccion" tamano="size-7" letra="text-xs" />
        </span>
        <span v-for="p in externos" :key="'ext-' + p.nombre" class="pastilla">{{ p.nombre }}</span>
      </div>
    </div>
  </article>
</template>
