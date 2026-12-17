<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { rs } from '../rs.js'
import { rs as _rs } from '../rs.js'
import { cargarJugador, jugadorDe, inicialDe, rutaPerfil } from '../jugadores.js'
import {
  misClavesChat, cargarMensajesChat, enviarMensajeChat, sincronizarClavesChat, maximaEpocaMia,
  registrarMiembroChat, leerMiembrosChat, nuevaEpocaChat, repartirClavesChat, pedirClavesChat,
  atenderSolicitudesChat, recogerBienvenidaChat, claveBase,
} from '../chats.js'
import { listarPublico, leerPublicoJson } from '../publico.js'
import { SERVIDOR_POR_DEFECTO, listar, escribirJson } from '../rs.js'
import { claveUsuario } from '../partidas.js'

const props = defineProps({
  partida: { type: Object, required: true },
  participantes: { type: Array, default: () => [] },
  // Persiste la lista de vetados del chat en el documento de la partida.
  actualizarFueraChat: { type: Function, default: null },
  // Vuelve a leer el documento de la partida (para ver vetos de otros).
  refrescar: { type: Function, default: null },
})

const id = computed(() => String(props.partida?.id || ''))
const anfitrion = computed(() => String(props.partida?.autor || props.partida?.anfitrion || '').toLowerCase())
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const esAnfitrion = computed(() => Boolean(anfitrion.value && anfitrion.value === mi.value))
const fueraChat = computed(() => new Set((props.partida?.fueraChat || []).map((x) => String(x).toLowerCase())))
const estoyFueraChat = computed(() => fueraChat.value.has(mi.value))

const mensajes = ref([])
const texto = ref('')
const cargando = ref(true)
const error = ref('')
const aviso = ref('')
const enviando = ref(false)
const expulsando = ref('')
const miembrosChat = ref([])
let claves = {}
let temporizador = null
let temporizadorRapido = null
let recargandoRapido = false
let ultimoAviso = 0
let avisoEscribiendo = false
let pendienteAviso = null

const nombresMiembros = computed(() => {
  const set = new Set([anfitrion.value, ...props.participantes.map((d) => String(d).toLowerCase()), ...miembrosChat.value])
  set.delete('')
  return [...set].filter((d) => !fueraChat.value.has(d))
})

const puedeEscribir = computed(() => !estoyFueraChat.value && Boolean(mi.value) && !cargando.value)

const escribiendo = ref([])
const textoEscribiendo = computed(() => {
  const nombres = escribiendo.value.map((d) => jugadorDe(d)?.nombre || d.split('@')[0])
  if (!nombres.length) return ''
  if (nombres.length === 1) return `${nombres[0]} está escribiendo…`
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]} están escribiendo…`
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
  } catch (e) { /* sin red */ }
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

async function cargar() {
  cargando.value = true
  try {
    if (!props.partida) return
    if (!estoyFueraChat.value) await registrarMiembroChat(id.value)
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
  } catch (e) {
    error.value = e.message || 'No se ha podido abrir el chat.'
  } finally {
    cargando.value = false
  }
}

async function enviar() {
  const t = texto.value.trim()
  if (!t || enviando.value || !puedeEscribir.value) return
  enviando.value = true
  error.value = ''
  aviso.value = ''
  try {
    await sincronizarTodo()
    await clavesAlDia()
    const epocaElegida = await epocaActualChat()
    const clave = claves[epocaElegida]
    if (!clave) throw new Error('Aún no tienes la clave de la época actual del chat. Espera un momento (se está pidiendo) o inténtalo de nuevo.')
    await enviarMensajeChat(id.value, t, epocaElegida, clave)
    texto.value = ''
    await pararEscribiendo()
    await recargarMensajes()
  } catch (e) {
    error.value = e.message || 'No se ha podido enviar el mensaje.'
  } finally {
    enviando.value = false
  }
}

async function echarDelChat(direccion) {
  if (!esAnfitrion.value || !props.actualizarFueraChat) return
  const nombre = jugadorDe(direccion)?.nombre || direccion
  if (!window.confirm(`¿Echar a ${nombre} del chat? Dejará de leer los mensajes nuevos (los anteriores seguirá pudiéndolos ver).`)) return
  expulsando.value = direccion
  error.value = ''
  aviso.value = ''
  try {
    const prohibidos = new Set([...fueraChat.value, direccion])
    const nuevaLista = [...prohibidos]
    await props.actualizarFueraChat(nuevaLista)
    const quedan = [...unionMiembros()].filter((d) => !prohibidos.has(d) && d !== mi.value)
    await nuevaEpocaChat(id.value, quedan)
    await clavesAlDia()
    await recargarMensajes()
    aviso.value = `${nombre} ya no está en el chat. Se han repartido claves nuevas a los que quedan.`
  } catch (e) {
    error.value = e.message || 'No se ha podido echar del chat.'
  } finally {
    expulsando.value = ''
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

async function pararEscribiendo() {
  if (pendienteAviso) {
    clearTimeout(pendienteAviso)
    pendienteAviso = null
  }
  if (!avisoEscribiendo) return
  avisoEscribiendo = false
  ultimoAviso = 0
  await escribirEstadoEscribiendo(0)
}

function alEscribir() {
  if (!puedeEscribir.value) return
  if (!texto.value.trim()) {
    pararEscribiendo()
    return
  }
  const ahora = Date.now()
  if (!avisoEscribiendo || ahora - ultimoAviso > 1500) {
    avisoEscribiendo = true
    ultimoAviso = ahora
    escribirEstadoEscribiendo(ahora + 4000)
  } else if (!pendienteAviso) {
    pendienteAviso = setTimeout(() => {
      pendienteAviso = null
      if (texto.value.trim() && avisoEscribiendo) {
        ultimoAviso = Date.now()
        escribirEstadoEscribiendo(ultimoAviso + 4000)
      }
    }, 1000)
  }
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
        if (!nombresMiembros.value.includes(autor)) return
        activos.push(autor)
        await cargarJugador(autor)
      } catch (e) { /* ilegible */ }
    }))
    escribiendo.value = [...new Set(activos)]
  } catch (e) {
    escribiendo.value = []
  }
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
  await Promise.all([...new Set([...nombresMiembros.value, ...mensajes.value.map((m) => m.autor)])].map((d) => cargarJugador(d)))
  temporizador = setInterval(async () => {
    if (props.refrescar) { try { await props.refrescar() } catch (e) { /* nada */ } }
    await sincronizarTodo()
    try { miembrosChat.value = await leerMiembrosChat(id.value) } catch (e) { /* nada */ }
    await atenderSolicitudesChat(id.value, new Set(nombresMiembros.value), new Set(fueraChat.value))
    await Promise.all([...new Set(mensajes.value.map((m) => m.autor))].map((d) => cargarJugador(d)))
  }, 5000)
  // Novedades casi en tiempo real: mensajes y "está escribiendo…" cada ~1,8 s.
  temporizadorRapido = setInterval(async () => {
    if (document.visibilityState !== 'visible' || recargandoRapido) return
    recargandoRapido = true
    try {
      await recargarMensajes()
      await leerEscribiendo()
    } finally {
      recargandoRapido = false
    }
  }, 1800)
})

onBeforeUnmount(() => {
  if (temporizador) clearInterval(temporizador)
  if (temporizadorRapido) clearInterval(temporizadorRapido)
  if (pendienteAviso) clearTimeout(pendienteAviso)
  if (avisoEscribiendo) escribirEstadoEscribiendo(0)
})
</script>

<template>
  <article class="caja">
    <h2 class="text-lg font-bold">Chat de la partida</h2>
    <p v-if="!estoyFueraChat" class="ayuda mt-1">En el chat: <span class="text-texto">{{ nombresMiembros.length }}</span></p>
    <p v-if="estoyFueraChat" class="mt-2 text-sm text-peligro">
      Te han echado del chat: puedes seguir leyendo los mensajes anteriores, pero no escribir ni ver los nuevos.
    </p>

    <div v-if="esAnfitrion && !estoyFueraChat" class="mt-3 flex flex-wrap gap-2">
      <template v-for="d in nombresMiembros" :key="d">
        <span v-if="d !== mi" class="inline-flex items-center gap-1.5">
          <RouterLink :to="rutaPerfil(d)" class="pastilla">{{ jugadorDe(d)?.nombre || d.split('@')[0] }}</RouterLink>
          <button
            type="button"
            class="text-xs text-peligro"
            :disabled="expulsando === d"
            :aria-label="`Echar del chat a ${jugadorDe(d)?.nombre || d}`"
            @click="echarDelChat(d)"
          >Echar del chat</button>
        </span>
      </template>
    </div>

    <div v-if="cargando" class="mt-3" aria-busy="true">
      <span class="sr-only">Cargando el chat…</span>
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
    <div v-else class="mt-3">
      <p v-if="!mensajes.length" class="text-sm text-tenue">Todavía no hay mensajes.</p>
      <ul v-else class="pila">
        <li v-for="m in mensajes" :key="m.id" class="flex gap-2" :class="m.autor === mi ? 'flex-row-reverse' : ''">
          <RouterLink :to="rutaPerfil(m.autor)" class="shrink-0">
            <img v-if="jugadorDe(m.autor)?.avatarUrl" :src="jugadorDe(m.autor).avatarUrl" alt="" class="size-7 rounded-full object-cover bg-superficie-2" />
            <span
              v-else
              class="flex size-7 items-center justify-center rounded-full bg-superficie text-[0.65rem] font-bold text-tenue"
              aria-hidden="true"
            >{{ inicialDe(m.autor) }}</span>
          </RouterLink>
          <div class="max-w-[80%]">
            <p class="text-[0.65rem] text-tenue">
              {{ jugadorDe(m.autor)?.nombre || m.autor.split('@')[0] }} · {{ hora(m.enviado) }}
              <span v-if="m.epoca > 0" class="pastilla ml-1">clave nueva</span>
            </p>
            <p
              class="mt-0.5 whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm"
              :class="m.autor === mi ? 'bg-acento text-sobre-acento' : 'bg-superficie-2 text-texto'"
            >{{ m.texto }}</p>
          </div>
        </li>
      </ul>

      <p v-if="escribiendo.length" class="mt-2 text-xs italic text-tenue" aria-live="polite">{{ textoEscribiendo }}</p>

      <template v-if="puedeEscribir">
        <p v-if="error" class="mt-2 text-sm text-peligro">{{ error }}</p>
        <p v-if="aviso" class="mt-2 text-sm text-exito">{{ aviso }}</p>
        <form class="mt-3 flex flex-wrap gap-3" @submit.prevent="enviar">
          <input
            v-model="texto"
            class="campo min-w-0 flex-1"
            type="text"
            placeholder="Escribe en el chat…"
            maxlength="2000"
            autocomplete="off"
            @input="alEscribir"
          />
          <button class="boton-principal" type="submit" :disabled="enviando || !texto.trim()">
            {{ enviando ? 'Enviando…' : 'Enviar' }}
          </button>
        </form>
      </template>
      <template v-else>
        <p v-if="error" class="mt-2 text-sm text-peligro">{{ error }}</p>
        <p v-if="aviso" class="mt-2 text-sm text-exito">{{ aviso }}</p>
      </template>
    </div>
  </article>
</template>
