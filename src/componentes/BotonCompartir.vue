<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'

const props = defineProps({
  ruta: { type: String, required: true },
  titulo: { type: String, default: 'Playgamic' },
  texto: { type: String, default: '' },
  fragmento: { type: String, default: '' },
})

const aviso = ref('')
let temporizador = null
const puedeCompartir = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

const url = computed(() => {
  const base = `${location.origin}${import.meta.env.BASE_URL}`.replace(/\/+$/, '')
  const ruta = props.ruta.startsWith('/') ? props.ruta : `/${props.ruta}`
  return base + ruta + (props.fragmento ? `#${props.fragmento}` : '')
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
    mostrarAviso('ok')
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
    <span class="text-sm text-tenue">Compartir</span>
    <button
      v-if="puedeCompartir"
      type="button"
      class="boton-emoji"
      aria-label="Compartir"
      title="Compartir"
      @click="compartir"
    ><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button>
    <button
      type="button"
      class="boton-emoji"
      aria-label="Copiar enlace"
      title="Copiar enlace"
      @click="copiar"
    ><i class="fa-solid fa-copy" aria-hidden="true"></i></button>
    <a
      class="boton-emoji boton-telegram"
      :href="enTelegram"
      target="_blank"
      rel="noopener"
      aria-label="Compartir en Telegram"
      title="Compartir en Telegram"
    ><i class="fa-brands fa-telegram" aria-hidden="true"></i></a>
    <a
      class="boton-emoji boton-whatsapp"
      :href="enWhatsapp"
      target="_blank"
      rel="noopener"
      aria-label="Compartir en WhatsApp"
      title="Compartir en WhatsApp"
    ><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></a>
    <span v-if="aviso" class="text-xs text-exito break-all"><i v-if="aviso === 'ok'" class="fa-solid fa-circle-check" aria-label="Enlace copiado" title="Enlace copiado"></i><template v-else>{{ aviso }}</template></span>
  </div>
</template>
