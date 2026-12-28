<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { cargarJugador, jugadorDe, inicialDe, rutaPerfil } from '../jugadores.js'
import { cargarConversacion, enviarMensaje } from '../mensajes.js'
import { rs } from '../rs.js'
import { asegurarIdentidad } from '../claves.js'
import { registrarContactoDM, marcarDMLeido, revisarAvisos } from '../avisos.js'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import TextoEnlaces from '../componentes/TextoEnlaces.vue'

const { t } = useI18n()
const ruta = useRoute()
const router = useRouter()
const host = computed(() => String(ruta.params.host || '').trim().toLowerCase())
const usuario = computed(() => String(ruta.params.usuario || '').trim().toLowerCase())
const direccion = computed(() => `${usuario.value}@${host.value}`)

const mensajes = ref([])
const texto = ref('')
const error = ref('')
const cargando = ref(true)
const enviando = ref(false)
const lista = ref(null)
const alFinal = ref(true)
let temporizador = null
let mensajeEnfocado = ''

async function cargar() {
  if (direccion.value === String(rs.almacenes.usuario?.direccion || '').toLowerCase()) {
    router.replace({ name: 'perfil' })
    return
  }
  try {
    await cargarJugador(direccion.value)
    registrarContactoDM(direccion.value)
    mensajes.value = await cargarConversacion(direccion.value)
    if (document.visibilityState === 'visible') marcarDMLeido(direccion.value, mensajes.value)
    error.value = ''
    await siguienteCuadro()
  } catch (e) {
    error.value = e.message || t('No se ha podido leer la conversación.')
  } finally {
    cargando.value = false
  }
}

async function enviar() {
  const contenido = texto.value.trim()
  if (!contenido || enviando.value) return
  enviando.value = true
  error.value = ''
  try {
    registrarContactoDM(direccion.value)
    await enviarMensaje(direccion.value, contenido)
    texto.value = ''
    mensajes.value = await cargarConversacion(direccion.value)
    marcarDMLeido(direccion.value, mensajes.value)
    alFinal.value = true
    await siguienteCuadro()
    setTimeout(() => revisarAvisos(), 300)
  } catch (e) {
    error.value = e.message || t('No se ha podido enviar.')
  } finally {
    enviando.value = false
  }
}

async function siguienteCuadro() {
  await nextTick()
  const el = lista.value
  if (!el) return
  const buscado = String(ruta.query.mensaje || '')
  if (buscado && mensajeEnfocado !== buscado) {
    const nodo = document.getElementById(`dm-${buscado}`)
    if (nodo) {
      mensajeEnfocado = buscado
      nodo.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
  }
  if (alFinal.value) el.scrollTop = el.scrollHeight
}

function alDesplazar() {
  const el = lista.value
  if (!el) return
  alFinal.value = el.scrollHeight - el.scrollTop - el.clientHeight < 90
}

function hora(iso) {
  try {
    return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch (e) {
    return ''
  }
}

watch(() => ruta.query.mensaje, async (nuevo) => {
  mensajeEnfocado = ''
  if (nuevo) await siguienteCuadro()
})

onMounted(async () => {
  await asegurarIdentidad().catch(() => {})
  await cargar()
  temporizador = setInterval(() => {
    if (document.visibilityState === 'visible') cargar()
  }, 3000)
})

onBeforeUnmount(() => {
  if (temporizador) clearInterval(temporizador)
})
</script>

<template>
  <section class="pila-ancha">
    <RouterLink :to="rutaPerfil(direccion)" class="boton-enlace inline-flex items-center gap-1.5 text-sm"><i class="fa-solid fa-caret-left" aria-hidden="true"></i> {{ $t('Volver al perfil') }}</RouterLink>

    <article class="caja">
      <div class="flex items-center gap-3">
        <AvatarUsuario :direccion="direccion" tamano="size-10" letra="text-sm" :enlace="false" />
        <div class="min-w-0">
          <h1 class="text-lg font-bold break-words">
            <RouterLink :to="rutaPerfil(direccion)" class="boton-enlace">
              {{ jugadorDe(direccion)?.nombre || direccion.split('@')[0] }}
            </RouterLink>
          </h1>
          <p class="mono text-xs text-tenue break-all">{{ direccion }}</p>
        </div>
      </div>
      <p class="ayuda mt-2">{{ $t('Mensajes cifrados de punto a punto: solo los leéis tú y esta persona.') }}</p>
    </article>

    <article class="caja chat-partida chat-dm">
      <div v-if="cargando" class="chat-mensajes" aria-busy="true">
        <span class="sr-only">{{ $t('Cargando la conversación…') }}</span>
        <div class="flex justify-start"><div class="esqueleto h-10 w-48 max-w-[85%]"></div></div>
        <div class="mt-2 flex justify-end"><div class="esqueleto h-10 w-40 max-w-[85%]"></div></div>
        <div class="mt-2 flex justify-start"><div class="esqueleto h-10 w-56 max-w-[85%]"></div></div>
      </div>
      <template v-else>
        <div ref="lista" class="chat-mensajes" @scroll="alDesplazar">
          <p v-if="!mensajes.length" class="text-sm text-tenue">{{ $t('Todavía no hay mensajes. Escribe el primero.') }}</p>
          <ul v-else class="pila">
            <li
              v-for="(m, i) in mensajes"
              :key="i"
              :id="`dm-${m.enviado}`"
              class="flex"
              :class="m.mio ? 'justify-end' : 'justify-start'"
            >
              <div
                class="max-w-[85%] rounded-2xl px-3 py-2 text-sm"
                :class="[
                  m.mio ? 'bg-acento text-sobre-acento' : 'bg-superficie-2 text-texto',
                  ruta.query.mensaje && ruta.query.mensaje === m.enviado ? 'mensaje-resaltado' : '',
                ]"
              >
                <p class="whitespace-pre-wrap break-words"><TextoEnlaces :texto="m.texto" /></p>
                <p class="mt-1 text-[0.65rem] opacity-70">{{ hora(m.enviado) }}</p>
              </div>
            </li>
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
  </section>
</template>
