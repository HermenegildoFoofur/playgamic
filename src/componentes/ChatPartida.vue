<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { rs } from '../rs.js'
import { rs as _rs } from '../rs.js'
import { cargarJugador, jugadorDe, inicialDe, rutaPerfil } from '../jugadores.js'
import AvatarUsuario from './AvatarUsuario.vue'
import {
  misClavesChat, cargarMensajesChat, enviarMensajeChat, sincronizarClavesChat, maximaEpocaMia,
  registrarMiembroChat, leerMiembrosChat, nuevaEpocaChat, repartirClavesChat, pedirClavesChat,
  atenderSolicitudesChat, recogerBienvenidaChat, claveBase,
  registrarChatMio, olvidarChatMio, enviarMensajeSistemaChat,
} from '../chats.js'
import { marcarChatLeido } from '../avisos.js'
import { listarPublico, leerPublicoJson } from '../publico.js'
import { SERVIDOR_POR_DEFECTO, listar, escribirJson } from '../rs.js'
import { claveUsuario } from '../partidas.js'
import TextoEnlaces from './TextoEnlaces.vue'

const route = useRoute()
const { t } = useI18n()
const raiz = ref(null)
const lista = ref(null)
const alFinal = ref(true)

const props = defineProps({
  partida: { type: Object, required: true },
  participantes: { type: Array, default: () => [] },
  // Persiste la lista de vetados del chat en el documento de la partida.
  actualizarFueraChat: { type: Function, default: null },
  // Vuelve a leer el documento de la partida (para ver vetos de otros).
  refrescar: { type: Function, default: null },
  privada: { type: Boolean, default: false },
})

const id = computed(() => String(props.partida?.id || ''))
const anfitrion = computed(() => String(props.partida?.autor || props.partida?.anfitrion || '').toLowerCase())
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const esAnfitrion = computed(() => Boolean(anfitrion.value && anfitrion.value === mi.value))
const fueraChat = computed(() => new Set((props.partida?.fueraChat || []).map((x) => String(x).toLowerCase())))
const estoyFueraChat = computed(() => fueraChat.value.has(mi.value))
const expulsados = computed(() => [...fueraChat.value].filter(Boolean))

const mensajes = ref([])
const texto = ref('')
const cargando = ref(true)
const error = ref('')
const aviso = ref('')
const enviando = ref(false)
const expulsando = ref('')
const readmitiendo = ref('')
let miembroRegistrado = false
let expulsadoOlvidado = false
const miembrosChat = ref([])
let claves = {}
let temporizador = null
let temporizadorRapido = null
let temporizadorEscribiendo = null
let recargandoRapido = false
let ultimoAviso = 0
let mensajeEnfocado = ''
let avisoEscribiendo = false
let latidoEscribiendo = null
const TTL_ESCRIBIENDO = 6500

const nombresMiembros = computed(() => {
  const set = new Set([anfitrion.value, ...props.participantes.map((d) => String(d).toLowerCase()), ...miembrosChat.value])
  set.delete('')
  return [...set].filter((d) => !fueraChat.value.has(d))
})

const puedeEscribir = computed(() => !estoyFueraChat.value && Boolean(mi.value) && !cargando.value)

const rutaChat = computed(() => {
  if (!(props.privada || props.partida?.privada)) return `/partida/${id.value}`
  const [u, h] = anfitrion.value.split('@')
  if (u && h) return `/privada/${h}/${u}/${id.value}`
  return `/partida/${id.value}`
})

const escribiendo = ref([])
const textoEscribiendo = computed(() => {
  const nombres = escribiendo.value.map((d) => jugadorDe(d)?.nombre || d.split('@')[0])
  if (!nombres.length) return ''
  if (nombres.length === 1) return t('chat.escribiendoUno', { nombre: nombres[0] })
  return t('chat.escribiendoVarios', { nombres: nombres.slice(0, -1).join(', '), ultimo: nombres[nombres.length - 1] })
})

function unionMiembros() {
  const set = new Set([anfitrion.value, ...props.participantes.map((d) => String(d).toLowerCase()), ...miembrosChat.value])
  set.delete('')
  return set
}

const almacenIndice = () => String(_rs.almacenes.servidor?.direccion || SERVIDOR_POR_DEFECTO).toLowerCase()

async function epocaMaximaDelChat() {
  try {
    const items = await listarPublico(almacenIndice(), `public/playgamic/chats/${id.value}/mensajes`)
    const eps = Object.keys(items).map((k) => k.replace(/\/+$/, '')).filter((k) => /^\d+$/.test(k)).map(Number)
    return eps.length ? Math.max(...eps) : 0
  } catch (e) {
    return 0
  }
}

// Época vigente del chat: la última que el anfitrión ha repartido (0 si aún no
// ha hecho falta rotar). Así nadie escribe con una clave vieja después de echar.
async function epocaActualChat() {
  try {
    const items = await listarPublico(anfitrion.value, `public/playgamic/chats/${id.value}/llaves`)
    const eps = Object.keys(items).map((k) => k.replace(/\/+$/, '')).filter((k) => /^\d+$/.test(k)).map(Number)
    return eps.length ? Math.max(...eps) : 0
  } catch (e) {
    return 0
  }
}

async function clavesAlDia() {
  claves = await misClavesChat(id.value)
  return claves
}

async function recargarMensajes() {
  try {
    mensajes.value = await cargarMensajesChat(id.value, claves)
    if (document.visibilityState === 'visible' && id.value) marcarChatLeido(id.value, mensajes.value)
    await siguienteCuadro()
  } catch (e) { /* sin red */ }
}

async function siguienteCuadro() {
  await nextTick()
  const el = lista.value
  if (!el) return
  const buscado = String(route.query.mensaje || '')
  if (buscado && mensajeEnfocado !== buscado) {
    const nodo = document.getElementById(`msg-${buscado}`)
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

async function sincronizarTodo() {
  if (!id.value || !mi.value) return
  if (estoyFueraChat.value) {
    await clavesAlDia()
    await recargarMensajes()
    return
  }
  try {
    // Si el anfitrión ya giró épocas (tras echar a alguien), recoger claves.
    if (!esAnfitrion.value) {
      await sincronizarClavesChat(id.value, anfitrion.value)
      await clavesAlDia()
      const miMax = Math.max(...Object.keys(claves).map(Number))
      const delChat = await epocaActualChat()
      if (delChat > miMax) {
        await pedirClavesChat(id.value)
        await recogerBienvenidaChat(id.value)
        await clavesAlDia()
      }
    } else {
      // El anfitrión reparte su bolsa a los miembros que aún no tengan sobre.
      await clavesAlDia()
      const bolsa = await misClavesChat(id.value)
      if (Math.max(...Object.keys(bolsa).map(Number)) >= 1) {
        await repartirClavesChat(id.value, nombresMiembros.value)
      }
      // Y reparte a nuevos si no hay épocas aún mostradas... no aplica.
    }
    await recargarMensajes()
  } catch (e) { /* siguiente vuelta */ }
}

async function asegurarRegistroChat() {
  if (!id.value) return
  if (estoyFueraChat.value) {
    if (!expulsadoOlvidado) {
      expulsadoOlvidado = true
      miembroRegistrado = false
      await olvidarChatMio(id.value)
    }
    return
  }
  expulsadoOlvidado = false
  if (miembroRegistrado) return
  miembroRegistrado = true
  try {
    await registrarMiembroChat(id.value)
    await registrarChatMio(id.value, { titulo: props.partida?.titulo || t('Partida'), anfitrion: anfitrion.value, ruta: rutaChat.value })
  } catch (e) { miembroRegistrado = false }
}

async function cargar() {
  cargando.value = true
  try {
    if (!props.partida) return
    await asegurarRegistroChat()
    miembrosChat.value = await leerMiembrosChat(id.value)
    await clavesAlDia()
    // Si hay épocas y soy miembro sin la última, pedir/bienvenida.
    if (!estoyFueraChat.value) {
      const miMax = Math.max(...Object.keys(claves).map(Number))
      const delChat = await epocaActualChat()
      if (delChat > miMax) await pedirClavesChat(id.value)
      await recogerBienvenidaChat(id.value)
      await clavesAlDia()
    }
    await atenderSolicitudesChat(id.value, new Set(nombresMiembros.value), new Set(fueraChat.value))
    await sincronizarTodo()
    alFinal.value = true
    await siguienteCuadro()
  } catch (e) {
    error.value = e.message || t('No se ha podido abrir el chat.')
  } finally {
    cargando.value = false
    await siguienteCuadro()
  }
}

async function enviar() {
  const contenido = texto.value.trim()
  if (!contenido || enviando.value || !puedeEscribir.value) return
  enviando.value = true
  error.value = ''
  aviso.value = ''
  try {
    await sincronizarTodo()
    await clavesAlDia()
    const epocaElegida = await epocaActualChat()
    const clave = claves[epocaElegida]
    if (!clave) throw new Error(t('Aún no tienes la clave de la época actual del chat. Espera un momento (se está pidiendo) o inténtalo de nuevo.'))
    await enviarMensajeChat(id.value, contenido, epocaElegida, clave)
    texto.value = ''
    await pararEscribiendo()
    await recargarMensajes()
  } catch (e) {
    error.value = e.message || t('No se ha podido enviar el mensaje.')
  } finally {
    enviando.value = false
  }
}

async function echarDelChat(direccion) {
  if (!esAnfitrion.value || !props.actualizarFueraChat) return
  const nombre = jugadorDe(direccion)?.nombre || direccion
  if (!window.confirm(t('chat.confirmarEchar', { nombre }))) return
  expulsando.value = direccion
  error.value = ''
  aviso.value = ''
  try {
    const prohibidos = new Set([...fueraChat.value, direccion])
    const nuevaLista = [...prohibidos]
    await props.actualizarFueraChat(nuevaLista)
    const quedan = [...unionMiembros()].filter((d) => !prohibidos.has(d) && d !== mi.value)
    await nuevaEpocaChat(id.value, quedan)
    await enviarMensajeSistemaChat(id.value, 'expulsion', direccion)
    await clavesAlDia()
    await recargarMensajes()
  } catch (e) {
    error.value = e.message || t('No se ha podido echar del chat.')
  } finally {
    expulsando.value = ''
  }
}

async function readmitir(direccion) {
  if (!esAnfitrion.value || !props.actualizarFueraChat || readmitiendo.value) return
  const d = String(direccion || '').toLowerCase()
  if (!d) return
  const nombre = jugadorDe(d)?.nombre || d
  readmitiendo.value = d
  error.value = ''
  aviso.value = ''
  try {
    const nuevaLista = [...fueraChat.value].filter((x) => x !== d)
    await props.actualizarFueraChat(nuevaLista)
    const prohibidos = new Set(nuevaLista)
    const destinos = [...new Set([...unionMiembros(), d])]
      .filter((x) => x && x !== mi.value && !prohibidos.has(x))
    await nuevaEpocaChat(id.value, destinos)
    await enviarMensajeSistemaChat(id.value, 'readmitido', direccion)
    await clavesAlDia()
    await recargarMensajes()
  } catch (e) {
    error.value = e.message || t('No se ha podido volver a admitir.')
  } finally {
    readmitiendo.value = ''
  }
}

// ---- "Está escribiendo…" ----
// Archivo efímero público por persona en el indexador:
// public/playgamic/chats/<id>/escribiendo/<usuario>.json con "hasta" = ms.
async function escribirEstadoEscribiendo(hasta) {
  if (!id.value || !mi.value || estoyFueraChat.value) return
  try {
    await escribirJson('servidor', `public/playgamic/chats/${id.value}/escribiendo/${claveUsuario(mi.value)}.json`, {
      v: 1, sala: id.value, autor: mi.value, hasta: Number(hasta) || 0,
    })
  } catch (e) { /* sin red: no pasa nada */ }
}

function pararEscribiendo() {
  if (latidoEscribiendo) {
    clearInterval(latidoEscribiendo)
    latidoEscribiendo = null
  }
  if (!avisoEscribiendo) return
  avisoEscribiendo = false
  ultimoAviso = 0
  escribirEstadoEscribiendo(0)
}

function latido() {
  if (!texto.value.trim() || !puedeEscribir.value) {
    pararEscribiendo()
    return
  }
  if (document.visibilityState !== 'visible') return
  const ahora = Date.now()
  if (!avisoEscribiendo || ahora - ultimoAviso > 1200) {
    avisoEscribiendo = true
    ultimoAviso = ahora
    escribirEstadoEscribiendo(ahora + TTL_ESCRIBIENDO)
  }
}

function alEscribir() {
  if (!puedeEscribir.value) return
  if (!texto.value.trim()) {
    pararEscribiendo()
    return
  }
  latido()
  if (!latidoEscribiendo) latidoEscribiendo = setInterval(latido, 1200)
}

async function leerEscribiendo() {
  if (!id.value || !mi.value) {
    escribiendo.value = []
    return
  }
  try {
    const carpeta = `public/playgamic/chats/${id.value}/escribiendo`
    const items = await listarPublico(almacenIndice(), carpeta)
    const nombres = Object.keys(items).filter((n) => n.endsWith('.json'))
    const ahora = Date.now()
    const activos = []
    await Promise.all(nombres.map(async (n) => {
      try {
        const doc = await leerPublicoJson(almacenIndice(), `${carpeta}/${n}`)
        if (!doc || !doc.autor) return
        const autor = String(doc.autor).toLowerCase()
        if (autor === mi.value) return
        if (Number(doc.hasta || 0) <= ahora) return
        if (fueraChat.value.has(autor)) return
        activos.push(autor)
        await cargarJugador(autor)
      } catch (e) { /* ilegible */ }
    }))
    escribiendo.value = [...new Set(activos)]
  } catch (e) {
    escribiendo.value = []
  }
}

function textoSistema(s) {
  if (!s) return ''
  const nombre = jugadorDe(s.sujeto)?.nombre || String(s.sujeto || '').split('@')[0]
  if (s.evento === 'expulsion') return t('chat.sistemaExpulsion', { nombre })
  if (s.evento === 'readmitido') return t('chat.sistemaReadmitido', { nombre })
  if (s.evento === 'entrada') return t('chat.sistemaEntrada', { nombre })
  if (s.evento === 'salida') return t('chat.sistemaSalida', { nombre })
  if (s.evento === 'creada') return t('chat.sistemaCreada', { nombre })
  if (s.evento === 'edicion') {
    const etiquetas = {
      titulo: t('chat.campoTitulo'),
      fecha: t('chat.campoFecha'),
      hora: t('chat.campoHora'),
      lugar: t('chat.campoLugar'),
      plazas: t('chat.campoPlazas'),
      juegos: t('chat.campoJuegos'),
      notas: t('chat.campoNotas'),
      categorias: t('chat.campoCategorias'),
      fondo: t('chat.campoFondo'),
    }
    const campos = (Array.isArray(s.campos) ? s.campos : []).map((c) => etiquetas[c] || String(c)).join(', ')
    return campos ? t('chat.sistemaEdicion', { nombre, campos }) : t('chat.sistemaEditada', { nombre })
  }
  return ''
}

function hora(iso) {
  try {
    return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch (e) {
    return ''
  }
}

onMounted(async () => {
  await cargar()
  await Promise.all([...new Set([...nombresMiembros.value, ...expulsados.value, ...mensajes.value.map((m) => m.autor)])].map((d) => cargarJugador(d)))
  temporizador = setInterval(async () => {
    if (props.refrescar) { try { await props.refrescar() } catch (e) { /* nada */ } }
    await asegurarRegistroChat()
    await sincronizarTodo()
    try { miembrosChat.value = await leerMiembrosChat(id.value) } catch (e) { /* nada */ }
    await atenderSolicitudesChat(id.value, new Set(nombresMiembros.value), new Set(fueraChat.value))
    await Promise.all([...new Set([...mensajes.value.map((m) => m.autor), ...expulsados.value, ...nombresMiembros.value])].map((d) => cargarJugador(d)))
  }, 4000)
  // Mensajes casi en tiempo real: cada ~1 s.
  temporizadorRapido = setInterval(async () => {
    if (document.visibilityState !== 'visible' || recargandoRapido) return
    recargandoRapido = true
    try {
      await recargarMensajes()
    } finally {
      recargandoRapido = false
    }
  }, 1000)
  // "Está escribiendo…" se refresca aparte, más a menudo y sin esperar al fetch de mensajes.
  temporizadorEscribiendo = setInterval(() => {
    if (document.visibilityState !== 'visible') return
    leerEscribiendo()
  }, 700)
  if (route.query.chat || route.query.mensaje) {
    setTimeout(() => {
      raiz.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      siguienteCuadro()
    }, 250)
  }
})

watch(() => route.query.mensaje, async (nuevo) => {
  mensajeEnfocado = ''
  if (nuevo) {
    raiz.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    await siguienteCuadro()
  }
})

onBeforeUnmount(() => {
  if (temporizador) clearInterval(temporizador)
  if (temporizadorRapido) clearInterval(temporizadorRapido)
  if (temporizadorEscribiendo) clearInterval(temporizadorEscribiendo)
  if (latidoEscribiendo) clearInterval(latidoEscribiendo)
  if (avisoEscribiendo) escribirEstadoEscribiendo(0)
})
</script>

<template>
  <article id="chat" ref="raiz" class="caja chat-partida">
    <h2 class="text-lg font-bold">{{ $t('Chat de la partida') }}</h2>
    <p v-if="!estoyFueraChat" class="ayuda mt-1">{{ $t('En el chat:') }} <span class="text-texto">{{ nombresMiembros.length }}</span></p>
    <p v-if="estoyFueraChat" class="mt-2 text-sm text-peligro">
      {{ $t('Te han echado del chat: puedes seguir leyendo los mensajes anteriores, pero no escribir ni ver los nuevos.') }}
    </p>

    <div v-if="esAnfitrion && !estoyFueraChat" class="mt-3 flex flex-wrap gap-2">
      <template v-for="d in nombresMiembros" :key="d">
        <span v-if="d !== mi" class="inline-flex items-center gap-1.5">
          <RouterLink :to="rutaPerfil(d)" class="pastilla">{{ jugadorDe(d)?.nombre || d.split('@')[0] }}</RouterLink>
          <button
            type="button"
            class="text-xs text-peligro"
            :disabled="expulsando === d"
            :aria-label="$t('chat.ariaEchar', { nombre: jugadorDe(d)?.nombre || d })"
            @click="echarDelChat(d)"
          >{{ $t('Echar del chat') }}</button>
        </span>
      </template>
    </div>

    <div v-if="esAnfitrion && expulsados.length" class="mt-2 rounded-xl border border-borde p-2">
      <p class="text-xs font-semibold text-tenue">{{ $t('Echados del chat') }}</p>
      <ul class="mt-1 flex flex-wrap gap-2">
        <li v-for="d in expulsados" :key="d" class="inline-flex items-center gap-1.5">
          <RouterLink :to="rutaPerfil(d)" class="pastilla">{{ jugadorDe(d)?.nombre || d.split('@')[0] }}</RouterLink>
          <button
            type="button"
            class="text-xs text-acento"
            :disabled="readmitiendo === d"
            :aria-label="$t('chat.ariaReadmitir', { nombre: jugadorDe(d)?.nombre || d })"
            @click="readmitir(d)"
          >{{ readmitiendo === d ? $t('Admitiendo…') : $t('Volver a admitir') }}</button>
        </li>
      </ul>
    </div>

    <div v-if="cargando" class="mt-3" aria-busy="true">
      <span class="sr-only">{{ $t('Cargando el chat…') }}</span>
      <div class="flex gap-2">
        <div class="esqueleto size-7 shrink-0 rounded-full"></div>
        <div class="w-full max-w-[80%]">
          <div class="esqueleto h-3 w-24"></div>
          <div class="esqueleto mt-1.5 h-10 w-44 max-w-full"></div>
        </div>
      </div>
      <div class="mt-3 flex justify-end">
        <div class="w-full max-w-[80%]">
          <div class="esqueleto ml-auto h-3 w-20"></div>
          <div class="esqueleto ml-auto mt-1.5 h-9 w-36 max-w-full"></div>
        </div>
      </div>
      <div class="esqueleto mt-3 h-10 w-full"></div>
    </div>
    <template v-else>
      <div ref="lista" class="chat-mensajes mt-3" @scroll="alDesplazar">
        <p v-if="!mensajes.length" class="text-sm text-tenue">{{ $t('Todavía no hay mensajes.') }}</p>
        <ul v-else class="pila">
          <template v-for="m in mensajes" :key="m.id">
            <li
              v-if="m.sistema"
              :id="`msg-${m.id}`"
              class="flex justify-center"
            >
              <p class="rounded-full bg-superficie-2 px-3 py-1 text-center text-xs text-tenue break-words">
                {{ textoSistema(m.sistema) }}
              </p>
            </li>
            <li
              v-else
              :id="`msg-${m.id}`"
              class="flex gap-2"
              :class="m.autor === mi ? 'flex-row-reverse' : ''"
            >
              <AvatarUsuario v-if="m.autor !== mi" :direccion="m.autor" tamano="size-7" letra="text-[0.65rem]" />
              <div class="max-w-[80%]">
                <p class="text-[0.65rem] text-tenue">
                  {{ jugadorDe(m.autor)?.nombre || m.autor.split('@')[0] }} · {{ hora(m.enviado) }}
                </p>
                <p
                  class="mt-0.5 whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm"
                  :class="[
                    m.autor === mi ? 'bg-acento text-sobre-acento' : 'bg-superficie-2 text-texto',
                    route.query.mensaje && route.query.mensaje === m.id ? 'mensaje-resaltado' : '',
                  ]"
                ><TextoEnlaces :texto="m.texto" /></p>
              </div>
            </li>
          </template>
        </ul>
        <p v-if="escribiendo.length" class="mt-2 text-xs italic text-tenue" aria-live="polite">{{ textoEscribiendo }}</p>
      </div>

      <div class="chat-pie">
        <p v-if="error" class="mb-2 text-sm text-peligro">{{ error }}</p>
        <p v-if="aviso" class="mb-2 text-sm text-exito">{{ aviso }}</p>
        <form v-if="puedeEscribir" class="flex flex-wrap gap-3" @submit.prevent="enviar">
          <input
            v-model="texto"
            class="campo min-w-0 flex-1"
            type="text"
            :placeholder="$t('Escribe en el chat…')"
            maxlength="2000"
            autocomplete="off"
            @input="alEscribir"
            @blur="pararEscribiendo"
          />
          <button class="boton-principal" type="submit" :disabled="enviando || !texto.trim()">
            {{ enviando ? $t('Enviando…') : $t('Enviar') }}
          </button>
        </form>
      </div>
    </template>
  </article>
</template>
