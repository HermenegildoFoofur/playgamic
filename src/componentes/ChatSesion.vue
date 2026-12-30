<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { rs } from '../rs.js'
import { cargarJugador, jugadorDe } from '../jugadores.js'
import { misClavesChat, cargarMensajesChat, enviarMensajeChat } from '../chats.js'
import AvatarUsuario from './AvatarUsuario.vue'
import TextoEnlaces from './TextoEnlaces.vue'

const props = defineProps({
  jugada: { type: Object, required: true },
})

const { t } = useI18n()
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const conectado = computed(() => Boolean(rs.almacenes.usuario?.token))
const chatId = computed(() => (props.jugada?.id ? `sesion-${props.jugada.id}` : ''))
const participantes = computed(() => {
  const set = new Set()
  const autor = String(props.jugada?.autor || '').toLowerCase()
  if (autor) set.add(autor)
  for (const j of (props.jugada?.jugadores || [])) {
    if (j && j.tipo === 'usuario' && j.direccion) set.add(String(j.direccion).toLowerCase())
  }
  return [...set]
})
const puedeVer = computed(() => conectado.value && Boolean(mi.value) && participantes.value.includes(mi.value))

const cargando = ref(true)
const error = ref('')
const mensajes = ref([])
const texto = ref('')
const enviando = ref(false)
const lista = ref(null)
let temporizador = null
let recargando = false

function nombreDe(d) {
  return jugadorDe(d)?.nombre || String(d || '').split('@')[0]
}

function hora(iso) {
  try {
    return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch (e) { return '' }
}

function textoSistema(s) {
  if (!s) return ''
  const nombre = nombreDe(s.sujeto || s.actor)
  if (s.evento === 'sesion-creada') return t('{nombre} ha registrado la sesión.', { nombre })
  if (s.evento === 'sesion-entrada') return t('{nombre} se ha añadido a la sesión.', { nombre })
  if (s.evento === 'sesion-salida') return t('{nombre} se ha quitado de la sesión.', { nombre })
  if (s.evento === 'sesion-editada') {
    const etiquetas = {
      titulo: t('chat.campoTitulo'),
      fecha: t('chat.campoFecha'),
      lugar: t('chat.campoLugar'),
      juegos: t('chat.campoJuegos'),
      jugadores: t('Jugadores'),
      notas: t('chat.campoNotas'),
      rondas: t('Partidas de la sesión'),
      fondo: t('chat.campoFondo'),
    }
    const campos = (Array.isArray(s.campos) ? s.campos : []).map((c) => etiquetas[c] || String(c)).join(', ')
    return campos
      ? t('{nombre} ha modificado la sesión: {campos}.', { nombre, campos })
      : t('{nombre} ha modificado la sesión.', { nombre })
  }
  return ''
}

async function cargarMensajes() {
  if (!puedeVer.value || !chatId.value) return
  try {
    const claves = await misClavesChat(chatId.value)
    const listaMensajes = await cargarMensajesChat(chatId.value, claves)
    mensajes.value = listaMensajes
    const dirs = new Set()
    for (const m of listaMensajes) {
      if (m.autor) dirs.add(m.autor)
      if (m.sistema) {
        for (const k of ['actor', 'sujeto']) if (m.sistema[k]) dirs.add(String(m.sistema[k]).toLowerCase())
      }
    }
    await Promise.all([...dirs].map((d) => cargarJugador(d).catch(() => {})))
  } catch (e) { /* se mantiene lo cargado */ }
}

async function cargar() {
  if (!puedeVer.value) { cargando.value = false; return }
  cargando.value = true
  try {
    await cargarMensajes()
    error.value = ''
  } catch (e) {
    error.value = e.message || t('No se ha podido abrir el chat.')
  } finally {
    cargando.value = false
    await nextTick()
  }
}

async function enviar() {
  const contenido = texto.value.trim()
  if (!contenido || enviando.value || !puedeVer.value) return
  enviando.value = true
  error.value = ''
  try {
    const claves = await misClavesChat(chatId.value)
    const clave = claves[0]
    if (!clave) throw new Error(t('No se ha podido abrir el chat.'))
    await enviarMensajeChat(chatId.value, contenido, 0, clave)
    texto.value = ''
    await cargarMensajes()
  } catch (e) {
    error.value = e.message || t('No se ha podido enviar el mensaje.')
  } finally {
    enviando.value = false
  }
}

onMounted(async () => {
  await cargar()
  temporizador = setInterval(async () => {
    if (!puedeVer.value || recargando || document.visibilityState !== 'visible') return
    recargando = true
    try { await cargarMensajes() } finally { recargando = false }
  }, 4000)
})

onBeforeUnmount(() => {
  if (temporizador) clearInterval(temporizador)
})

watch(() => props.jugada?.id, async () => {
  mensajes.value = []
  texto.value = ''
  await cargar()
})
</script>

<template>
  <article v-if="puedeVer" class="caja chat-partida chat-dm">
    <h2 class="text-lg font-bold">{{ $t('Chat de la sesión') }}</h2>
    <div v-if="cargando" class="chat-mensajes mt-3" aria-busy="true">
      <span class="sr-only">{{ $t('Cargando el chat…') }}</span>
      <div class="flex justify-start"><div class="esqueleto h-10 w-48 max-w-[85%]"></div></div>
      <div class="mt-2 flex justify-end"><div class="esqueleto h-10 w-40 max-w-[85%]"></div></div>
    </div>
    <template v-else>
      <div ref="lista" class="chat-mensajes mt-3">
        <p v-if="!mensajes.length" class="text-sm text-tenue">{{ $t('Todavía no hay mensajes. Escribe el primero.') }}</p>
        <ul v-else class="pila">
          <template v-for="(m, i) in mensajes" :key="m.id || i">
            <li v-if="m.sistema" class="flex justify-center">
              <p class="rounded-full bg-superficie-2 px-3 py-1 text-center text-xs text-tenue break-words">
                {{ textoSistema(m.sistema) }}
              </p>
            </li>
            <li v-else class="flex items-end gap-2" :class="m.autor === mi ? 'justify-end' : 'justify-start'">
              <AvatarUsuario v-if="m.autor !== mi" :direccion="m.autor" tamano="size-7" letra="text-[0.65rem]" />
              <div
                class="max-w-[85%] rounded-2xl px-3 py-2 text-sm"
                :class="m.autor === mi ? 'bg-acento text-sobre-acento' : 'bg-superficie-2 text-texto'"
              >
                <p v-if="m.autor !== mi" class="mb-0.5 text-xs font-semibold opacity-80">{{ nombreDe(m.autor) }}</p>
                <p class="whitespace-pre-wrap break-words"><TextoEnlaces :texto="m.texto" /></p>
                <p class="mt-1 text-[0.65rem] opacity-70">{{ hora(m.enviado) }}</p>
              </div>
            </li>
          </template>
        </ul>
      </div>
      <div class="chat-pie">
        <p v-if="error" class="mb-2 text-sm text-peligro">{{ error }}</p>
        <form class="flex flex-wrap gap-3" @submit.prevent="enviar">
          <input
            v-model="texto"
            class="campo min-w-0 flex-1"
            type="text"
            :placeholder="$t('Escribe un mensaje…')"
            maxlength="2000"
            autocomplete="off"
          />
          <button class="boton-principal" type="submit" :disabled="enviando || !texto.trim()">
            {{ enviando ? $t('Enviando…') : $t('Enviar') }}
          </button>
        </form>
      </div>
    </template>
  </article>
</template>
