<script setup>
import { computed } from 'vue'
import { categoriaDe } from '../categorias.js'

const props = defineProps({ nombre: { type: String, required: true } })
const c = computed(() => categoriaDe(props.nombre))
</script>

<template>
  <span class="pastilla cat-etiqueta" :style="{ '--cat-color': c.color }">
    <span aria-hidden="true">{{ c.icono }}</span>{{ nombre }}
  </span>
</template>
