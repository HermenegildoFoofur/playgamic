<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps({
  ruta: { type: String, required: true },
  titulo: { type: String, default: 'Playgamic' },
  texto: { type: String, default: '' },
  fragmento: { type: String, default: '' },
  fecha: { type: String, default: '' },
  hora: { type: String, default: '' },
  lugar: { type: String, default: '' },
})

const aviso = ref('')
let temporizador = null
const puedeCompartir = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

const url = computed(() => {
  const base = `${location.origin}${import.meta.env.BASE_URL}`.replace(/\/+$/, '')
  const ruta = props.ruta.startsWith('/') ? props.ruta : `/${props.ruta}`
  return base + ruta + (props.fragmento ? `#${props.fragmento}` : '')
})
const textoBase = computed(() => String(props.texto || props.titulo || '').trim())
const mensajeCompleto = computed(() => (textoBase.value ? `${textoBase.value} ${url.value}` : url.value))
const enTelegram = computed(
  () => `https://t.me/share/url?url=${encodeURIComponent(url.value)}&text=${encodeURIComponent(textoBase.value)}`
)
const enWhatsapp = computed(
  () => `https://wa.me/?text=${encodeURIComponent(mensajeCompleto.value)}`
)
function formatoCalendario(d) {
  const p2 = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}00`
}

const enGoogleMaps = computed(() => (props.lugar
  ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(props.lugar)}`
  : ''))
const enGoogleCalendar = computed(() => {
  if (!props.fecha || !/^\d{4}-\d{2}-\d{2}$/.test(props.fecha)) return ''
  const [y, m, d] = props.fecha.split('-').map(Number)
  const hm = /^(\d{1,2}):(\d{2})/.exec(props.hora || '')
  const hh = hm ? Number(hm[1]) : 18
  const mm = hm ? Number(hm[2]) : 0
  const inicio = new Date(y, m - 1, d, hh, mm, 0, 0)
  const fin = new Date(inicio.getTime() + 2 * 60 * 60 * 1000)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `🎲 ${props.titulo || 'Playgamic'}`,
    dates: `${formatoCalendario(inicio)}/${formatoCalendario(fin)}`,
    details: `${t('Accede a la partida en')} ${url.value}`,
    location: props.lugar || '',
    ctz: 'Europe/Madrid',
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
})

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
    // El texto ya incluye el enlace: así los destinos que solo leen `text`
    // comparten también el mensaje, no únicamente la URL.
    await navigator.share({ title: props.titulo, text: mensajeCompleto.value })
  } catch (e) { /* compartir cancelado: no pasa nada */ }
}

onBeforeUnmount(() => { if (temporizador) clearTimeout(temporizador) })
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
        <a
      v-if="enGoogleCalendar"
      class="boton-emoji"
      :href="enGoogleCalendar"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="$t('Añadir a Google Calendar')"
      :title="$t('Añadir a Google Calendar')"
    ><i class="fa-solid fa-calendar-plus" aria-hidden="true"></i></a>
    <a
      v-if="enGoogleMaps"
      class="boton-emoji"
      :href="enGoogleMaps"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="$t('Cómo llegar')"
      :title="$t('Cómo llegar')"
    ><i class="fa-solid fa-location-dot" aria-hidden="true"></i></a>
<span class="text-sm text-tenue">{{ $t('Compartir') }}</span>
    <button
      v-if="puedeCompartir"
      type="button"
      class="boton-emoji"
      :aria-label="$t('Compartir')"
      :title="$t('Compartir')"
      @click="compartir"
    ><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button>
    <button
      type="button"
      class="boton-emoji"
      :aria-label="$t('Copiar enlace')"
      :title="$t('Copiar enlace')"
      @click="copiar"
    ><i class="fa-solid fa-link" aria-hidden="true"></i></button>
    <a
      class="boton-emoji boton-telegram"
      :href="enTelegram"
      target="_blank"
      rel="noopener"
      :aria-label="$t('Compartir en Telegram')"
      :title="$t('Compartir en Telegram')"
    ><i class="fa-brands fa-telegram" aria-hidden="true"></i></a>
    <a
      class="boton-emoji boton-whatsapp"
      :href="enWhatsapp"
      target="_blank"
      rel="noopener"
      :aria-label="$t('Compartir en WhatsApp')"
      :title="$t('Compartir en WhatsApp')"
    ><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></a>
    <span v-if="aviso" class="text-xs text-exito break-all"><i v-if="aviso === 'ok'" class="fa-solid fa-circle-check" :aria-label="$t('Enlace copiado')" :title="$t('Enlace copiado')"></i><template v-else>{{ aviso }}</template></span>
  </div>
</template>
