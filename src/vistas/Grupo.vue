<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { rs } from '../rs.js'
import { siguiendo, cargarSiguiendo, leerSeguidores } from '../siguiendo.js'
import { cargarJugador, jugadorDe } from '../jugadores.js'
import { leerGrupo, anadirMiembrosGrupo, enviarMensajeGrupo, cargarMensajesGrupo } from '../grupos.js'
import { asegurarIdentidad } from '../claves.js'
import { marcarGrupoLeido } from '../avisos.js'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import TextoEnlaces from '../componentes/TextoEnlaces.vue'

const { t } = useI18n()
const ruta = useRoute()
const id = computed(() => String(ruta.params.id || ''))
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())

const grupo = ref(null)
const cargando = ref(true)
const error = ref('')
const mensajes = ref([])
const texto = ref('')
const enviando = ref(false)
const lista = ref(null)
const alFinal = ref(true)
let temporizador = null
let cargandoAhora = false

const esCreador = computed(() =>
  Boolean(grupo.value && String(grupo.value.creador || '').toLowerCase() === mi.value)
)
const miembros = computed(() => (grupo.value?.miembros || []).map((d) => String(d).toLowerCase()))
const esMiembro = computed(() => miembros.value.includes(mi.value))
const conocidas = ref([])
const elegidos = ref([])
const anadiendo = ref(false)

function nombreDe(d) {
  return jugadorDe(d)?.nombre || String(d || '').split('@')[0]
}

function hora(iso) {
  try {
    return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch (e) {
    return ''
  }
}

async function cargar() {
  if (!id.value) return
  if (cargandoAhora) return
  cargandoAhora = true
  try {
    const doc = await leerGrupo(id.value)
    if (!doc) {
      error.value = t('Este grupo no existe.')
      grupo.value = null
      return
    }
    const misMiembros = (doc.miembros || []).map((d) => String(d).toLowerCase())
    if (!misMiembros.includes(mi.value)) {
      error.value = t('No perteneces a este grupo.')
      grupo.value = null
      return
    }
    grupo.value = doc
    await Promise.all(misMiembros.map((d) => cargarJugador(d).catch(() => {})))
    mensajes.value = await cargarMensajesGrupo(id.value, doc)
    if (document.visibilityState === 'visible') marcarGrupoLeido(id.value, mensajes.value)
    error.value = ''
    await siguienteCuadro()
  } catch (e) {
    if (!grupo.value) error.value = e.message || t('No se ha podido abrir el grupo.')
  } finally {
    cargando.value = false
    cargandoAhora = false
  }
}

async function cargarConocidas() {
  try {
    await cargarSiguiendo()
    const seg = await leerSeguidores(mi.value).catch(() => [])
    const sigoSet = new Set(siguiendo.map((x) => String(x.direccion || '').toLowerCase()))
    const map = new Map()
    // Solo amistades: me siguen y les sigo.
    for (const s of seg) {
      const d = String(s.direccion || '').toLowerCase()
      if (!d || d === mi.value || miembros.value.includes(d)) continue
      if (!sigoSet.has(d)) continue
      map.set(d, { direccion: d, nombre: jugadorDe(d)?.nombre || s.alias || d.split('@')[0] })
    }
    conocidas.value = [...map.values()].sort((a, b) => a.nombre.localeCompare(b.nombre))
  } catch (e) { /* sin lista */ }
}

async function anadir() {
  if (!elegidos.value.length || !grupo.value) return
  anadiendo.value = true
  error.value = ''
  try {
    grupo.value = await anadirMiembrosGrupo(grupo.value, elegidos.value)
    elegidos.value = []
    await Promise.all(miembros.value.map((d) => cargarJugador(d).catch(() => {})))
    await cargarConocidas()
  } catch (e) {
    error.value = e.message || t('No se han podido añadir miembros.')
  } finally {
    anadiendo.value = false
  }
}

async function enviar() {
  const contenido = texto.value.trim()
  if (!contenido || enviando.value || !grupo.value) return
  enviando.value = true
  error.value = ''
  try {
    await asegurarIdentidad()
    await enviarMensajeGrupo(id.value, contenido, grupo.value)
    texto.value = ''
    mensajes.value = await cargarMensajesGrupo(id.value, grupo.value)
    marcarGrupoLeido(id.value, mensajes.value)
    alFinal.value = true
    await siguienteCuadro()
  } catch (e) {
    error.value = e.message || t('No se ha podido enviar el mensaje.')
  } finally {
    enviando.value = false
  }
}

async function siguienteCuadro() {
  await nextTick()
  const el = lista.value
  if (el && alFinal.value) el.scrollTop = el.scrollHeight
}

function alDesplazar() {
  const el = lista.value
  if (!el) return
  alFinal.value = el.scrollHeight - el.scrollTop - el.clientHeight < 90
}

onMounted(async () => {
  await asegurarIdentidad().catch(() => {})
  await cargar()
  if (esMiembro.value || esCreador.value) cargarConocidas()
  temporizador = setInterval(() => cargar(), 3000)
})

onBeforeUnmount(() => {
  if (temporizador) clearInterval(temporizador)
})
</script>

<template>
  <section class="pila-ancha">
    <RouterLink to="/comunidad" class="boton-enlace inline-flex items-center gap-1.5 text-sm">
      <i class="fa-solid fa-caret-left" aria-hidden="true"></i> {{ $t('Volver a Comunidad') }}
    </RouterLink>

    <article v-if="error && !grupo" class="caja border-peligro/50">
      <p class="text-sm text-peligro">{{ error }}</p>
    </article>

    <template v-else-if="grupo">
      <article class="caja">
        <h1 class="text-xl font-bold break-words">{{ grupo.nombre }}</h1>
        <p class="ayuda mt-1">{{ $t('Chat cifrado del grupo: solo lo leen sus miembros.') }}</p>
        <ul class="mt-3 flex flex-wrap gap-2">
          <li v-for="d in miembros" :key="d" class="flex items-center gap-1.5 rounded-full border border-borde bg-superficie-2 py-1 pl-1 pr-2 text-xs">
            <AvatarUsuario :direccion="d" tamano="size-6" letra="text-[0.6rem]" :enlace="false" />
            <span class="max-w-32 truncate">{{ nombreDe(d) }}</span>
          </li>
        </ul>
      </article>

      <article class="caja chat-partida chat-dm">
        <div v-if="cargando" class="chat-mensajes" aria-busy="true">
          <span class="sr-only">{{ $t('Cargando el chat…') }}</span>
          <div class="flex justify-start"><div class="esqueleto h-10 w-48 max-w-[85%]"></div></div>
          <div class="mt-2 flex justify-end"><div class="esqueleto h-10 w-40 max-w-[85%]"></div></div>
        </div>
        <template v-else>
          <div ref="lista" class="chat-mensajes" @scroll="alDesplazar">
            <p v-if="!mensajes.length" class="text-sm text-tenue">{{ $t('Todavía no hay mensajes. Escribe el primero.') }}</p>
            <ul v-else class="pila">
              <li
                v-for="(m, i) in mensajes"
                :key="m.id || i"
                class="flex"
                :class="m.mio ? 'justify-end' : 'justify-start'"
              >
                <div
                  class="max-w-[85%] rounded-2xl px-3 py-2 text-sm"
                  :class="m.mio ? 'bg-acento text-sobre-acento' : 'bg-superficie-2 text-texto'"
                >
                  <p v-if="!m.mio" class="mb-0.5 text-xs font-semibold opacity-80">{{ nombreDe(m.autor) }}</p>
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

      <article v-if="esMiembro" class="caja">
        <h2 class="text-lg font-bold">{{ $t('Añadir miembros') }}</h2>
        <p class="ayuda mt-1">{{ $t('Cualquier miembro puede añadir amistades.') }}</p>
        <ul v-if="conocidas.length" class="mt-3 grid max-h-56 gap-1 overflow-y-auto">
          <li v-for="p in conocidas" :key="p.direccion">
            <label class="flex items-center gap-2 text-sm">
              <input type="checkbox" :value="p.direccion" v-model="elegidos" />
              <span>{{ p.nombre }}</span>
            </label>
          </li>
        </ul>
        <p v-else class="mt-2 text-sm text-tenue">{{ $t('No hay amistades nuevas que añadir.') }}</p>
        <button
          v-if="conocidas.length"
          type="button"
          class="boton-principal mt-3"
          :disabled="anadiendo || !elegidos.length"
          @click="anadir"
        >{{ anadiendo ? $t('Añadiendo…') : $t('Añadir al grupo') }}</button>
      </article>
    </template>
  </section>
</template>
