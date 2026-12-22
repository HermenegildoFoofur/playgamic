<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { jugadorDe, inicialDe, rutaPerfil } from '../jugadores.js'
import { presetPorId } from '../avatares.js'

const { t } = useI18n()

const props = defineProps({
  direccion: { type: String, required: true },
  tamano: { type: String, default: 'size-7' },
  letra: { type: String, default: 'text-xs' },
  enlace: { type: Boolean, default: true },
})

const j = computed(() => jugadorDe(props.direccion))
const preset = computed(() => presetPorId(j.value?.avatarPreset))
const fondo = computed(() => j.value?.avatarFondo || '')
const inicial = computed(() => inicialDe(props.direccion))
const titulo = computed(() => t('Ver el perfil público de {nombre}', { nombre: j.value?.nombre || String(props.direccion).split('@')[0] }))
</script>

<template>
  <component
    :is="enlace ? RouterLink : 'span'"
    v-bind="enlace ? { to: rutaPerfil(direccion) } : {}"
    class="avatar-color block shrink-0"
    :title="titulo"
  >
    <span
      class="avatar-color flex items-center justify-center overflow-hidden rounded-full bg-superficie-2"
      :class="tamano"
      :style="fondo ? { backgroundColor: fondo } : null"
    >
      <img v-if="preset" :src="preset.src" alt="" class="avatar-imagen size-full object-cover" />
      <img v-else-if="j?.avatarUrl" :src="j.avatarUrl" alt="" class="avatar-imagen size-full object-cover" />
      <span v-else class="font-bold leading-none" :class="letra">{{ inicial }}</span>
    </span>
  </component>
</template>
