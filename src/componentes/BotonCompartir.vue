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
    mostrarAviso('✅')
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
    >📤</button>
    <button
      type="button"
      class="boton-emoji"
      aria-label="Copiar enlace"
      title="Copiar enlace"
      @click="copiar"
    >🔗</button>
    <a
      class="boton-emoji boton-telegram"
      :href="enTelegram"
      target="_blank"
      rel="noopener"
      aria-label="Compartir en Telegram"
      title="Compartir en Telegram"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M21.9 4.3 18.9 19c-.2 1-.9 1.3-1.8.8l-5-3.7-2.4 2.3c-.3.3-.5.5-1 .5l.4-5.1L18.3 6c.4-.4-.1-.6-.6-.2L6.6 12.8l-4.9-1.5c-1.1-.4-1.1-1.1.2-1.6L20.5 2.7c.9-.3 1.7.2 1.4 1.6z" />
      </svg>
    </a>
    <a
      class="boton-emoji boton-whatsapp"
      :href="enWhatsapp"
      target="_blank"
      rel="noopener"
      aria-label="Compartir en WhatsApp"
      title="Compartir en WhatsApp"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2.1a9.8 9.8 0 0 0-8.4 14.8L2.3 22l5.2-1.3A9.8 9.8 0 1 0 12 2.1zm0 17.9a8.1 8.1 0 0 1-4.1-1.1l-.3-.2-3 .8.8-3-.2-.3A8.1 8.1 0 1 1 12 20zm4.5-6c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-1.9-1.2 7.2 7.2 0 0 1-1.3-1.7c-.1-.2 0-.4.1-.5l.4-.4.2-.4v-.4l-.8-1.8c-.2-.4-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.1 5 5 0 0 0 1.1 2.7 10.7 10.7 0 0 0 4.1 3.6c1.7.7 2.4.8 3.3.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.2-.2-.2-.5-.3zM12 5.7a6.3 6.3 0 0 0-5.4 9.5l.2.3-.5 1.8 1.9-.5.3.2A6.3 6.3 0 1 0 12 5.7zm3.6 8.5" />
      </svg>
    </a>
    <span v-if="aviso" class="text-xs text-exito break-all">{{ aviso }}</span>
  </div>
</template>
