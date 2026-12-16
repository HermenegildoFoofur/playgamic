<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'

const props = defineProps({
  ruta: { type: String, required: true },
  titulo: { type: String, default: 'Playgamic' },
  texto: { type: String, default: '' },
})

const aviso = ref('')
let temporizador = null
const puedeCompartir = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

const url = computed(() => {
  const base = `${location.origin}${import.meta.env.BASE_URL}`.replace(/\/+$/, '')
  const ruta = props.ruta.startsWith('/') ? props.ruta : `/${props.ruta}`
  return base + ruta
})
const enTelegram = computed(
  () => `https://t.me/share/url?url=${encodeURIComponent(url.value)}&text=${encodeURIComponent(props.texto || props.titulo)}`
)
const enWhatsapp = computed(
  () => `https://wa.me/?text=${encodeURIComponent(`${props.texto ? props.texto + ' ' : ''}${url.value}`)}`
)

function mostrarAviso(t) {
  aviso.value = t
  if (temporizador) clearTimeout(temporizador)
  temporizador = setTimeout(() => { aviso.value = '' }, 2500)
}

async function copiar() {
  try {
    await navigator.clipboard.writeText(url.value)
    mostrarAviso('Enlace copiado.')
  } catch (e) {
    mostrarAviso(url.value)
  }
}

async function compartir() {
  aviso.value = ''
  try {
    await navigator.share({ title: props.titulo, text: props.texto || props.titulo, url: url.value })
  } catch (e) { /* compartir cancelado: no pasa nada */ }
}

onBeforeUnmount(() => { if (temporizador) clearTimeout(temporizador) })
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <button v-if="puedeCompartir" type="button" class="boton-suave px-3 py-1.5 text-sm" @click="compartir">
      Compartir
    </button>
    <button v-else type="button" class="boton-suave px-3 py-1.5 text-sm" @click="copiar">
      Copiar enlace
    </button>
    <button v-if="puedeCompartir" type="button" class="boton-suave px-3 py-1.5 text-sm" @click="copiar">
      Copiar enlace
    </button>
    <a class="boton-suave px-3 py-1.5 text-sm" :href="enTelegram" target="_blank" rel="noopener">Telegram</a>
    <a class="boton-suave px-3 py-1.5 text-sm" :href="enWhatsapp" target="_blank" rel="noopener">WhatsApp</a>
    <span v-if="aviso" class="text-xs text-exito break-all">{{ aviso }}</span>
  </div>
</template>
