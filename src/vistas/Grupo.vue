<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { rs } from '../rs.js'
import { siguiendo, cargarSiguiendo, leerSeguidores, normalizar as normalizarDir } from '../siguiendo.js'
import { cargarJugador, jugadorDe, rutaPerfil } from '../jugadores.js'
import {
  leerGrupo, invitarAGrupo, aceptarInvitacionGrupo, rechazarInvitacionGrupo,
  actualizarGrupo, salirDelGrupo, enviarMensajeGrupo, cargarMensajesGrupo,
  expulsarDeGrupo, asignarCreadorGrupo, borrarGrupo, textoSistemaGrupo,
} from '../grupos.js'
import {
  FONDOS_PERFIL, FONDOS_IMAGEN_PERFIL, FONDO_PERFIL_DEFECTO, FONDO_IMAGEN_DEFECTO,
  claseFondoPerfil, claseDibujoPerfil,
} from '../avatares.js'
import { asegurarIdentidad } from '../claves.js'
import { marcarGrupoLeido, quitarAvisoInvitacionGrupo } from '../avisos.js'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import TextoEnlaces from '../componentes/TextoEnlaces.vue'
import BadgeItem from '../componentes/BadgeItem.vue'

const { t } = useI18n()
const ruta = useRoute()
const router = useRouter()
const id = computed(() => String(ruta.params.id || ''))
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())

const grupo = ref(null)
const cargando = ref(true)
const error = ref('')
const aviso = ref('')
const mensajes = ref([])
const texto = ref('')
const enviando = ref(false)
const lista = ref(null)
const alFinal = ref(true)
let temporizador = null
let cargandoAhora = false

const miembros = computed(() => (grupo.value?.miembros || []).map((d) => String(d).toLowerCase()))
const invitaciones = computed(() => grupo.value?.invitaciones || [])
const esMiembro = computed(() => miembros.value.includes(mi.value))
const esCreador = computed(() => Boolean(grupo.value && grupo.value.creador === mi.value))
const otrosMiembros = computed(() => miembros.value.filter((d) => d !== mi.value))
const procesandoAdmin = ref('')
const borrando = ref(false)
const invitado = computed(() => !esMiembro.value && invitaciones.value.some((i) => i.para === mi.value))
const aceptando = ref(false)
const rechazando = ref(false)
const saliendo = ref(false)

function nombreDe(d) {
  return jugadorDe(d)?.nombre || String(d || '').split('@')[0]
}

function textoSistema(sistema) {
  return textoSistemaGrupo(sistema, (d) => nombreDe(d))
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
    const soyMiembro = doc.miembros.includes(mi.value)
    const soyInvitado = !soyMiembro && (doc.invitaciones || []).some((i) => i.para === mi.value)
    if (!soyMiembro && !soyInvitado) {
      error.value = t('No perteneces a este grupo.')
      grupo.value = null
      return
    }
    grupo.value = doc
    const gente = new Set([...doc.miembros, ...(doc.invitaciones || []).flatMap((i) => [i.para, i.de])].filter(Boolean))
    await Promise.all([...gente].map((d) => cargarJugador(d).catch(() => {})))
    if (soyMiembro) {
      mensajes.value = await cargarMensajesGrupo(id.value, doc)
      if (document.visibilityState === 'visible') marcarGrupoLeido(id.value, mensajes.value)
      const dirsSistema = new Set()
      for (const m of mensajes.value) {
        if (!m.sistema) continue
        for (const k of ['actor', 'sujeto', 'nuevo']) if (m.sistema[k]) dirsSistema.add(String(m.sistema[k]).toLowerCase())
      }
      if (dirsSistema.size) {
        await Promise.all([...dirsSistema].map((d) => cargarJugador(d).catch(() => {})))
      }
      await siguienteCuadro()
    } else {
      mensajes.value = []
    }
    error.value = ''
  } catch (e) {
    if (!grupo.value) error.value = e.message || t('No se ha podido abrir el grupo.')
  } finally {
    cargando.value = false
    cargandoAhora = false
  }
}

// ---- Gente conocida para invitar (los que sigo y mis seguidores) ----
const conocidas = ref([])
const cargandoConocidas = ref(true)
const busqueda = ref('')
const dirDirecta = ref('')

async function cargarConocidas() {
  cargandoConocidas.value = true
  try {
    await cargarSiguiendo()
    const seg = await leerSeguidores(mi.value).catch(() => [])
    const map = new Map()
    for (const x of [...siguiendo, ...seg]) {
      const d = normalizarDir(x.direccion)
      if (!d || d === mi.value) continue
      if (!map.has(d)) map.set(d, { direccion: d, nombre: jugadorDe(d)?.nombre || x.alias || d.split('@')[0] })
    }
    const direcciones = [...map.keys()]
    await Promise.all(direcciones.map((d) => cargarJugador(d).catch(() => {})))
    conocidas.value = direcciones
      .map((d) => ({ direccion: d, nombre: jugadorDe(d)?.nombre || map.get(d)?.nombre || d.split('@')[0] }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  } catch (e) { /* sin lista */ }
  finally { cargandoConocidas.value = false }
}

const yaEstan = computed(() => new Set([
  ...miembros.value,
  ...invitaciones.value.map((i) => i.para),
]))

const resultados = computed(() => {
  const q = String(busqueda.value || '').trim().toLowerCase()
  if (!q) return conocidas.value.filter((p) => !yaEstan.value.has(p.direccion)).slice(0, 20)
  return conocidas.value
    .filter((p) => !yaEstan.value.has(p.direccion))
    .filter((p) => p.nombre.toLowerCase().includes(q) || p.direccion.includes(q))
    .slice(0, 20)
})

const invitar = ref('')
async function invitarA(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  if (!d || !grupo.value) return
  invitar.value = d
  error.value = ''
  aviso.value = ''
  try {
    grupo.value = await invitarAGrupo(grupo.value, d)
    await Promise.all((grupo.value.invitaciones || []).map((i) => cargarJugador(i.para).catch(() => {})))
    if (normalizarDir(dirDirecta.value) === d) dirDirecta.value = ''
    aviso.value = t('Invitación enviada a {nombre}.', { nombre: nombreDe(d) })
  } catch (e) {
    error.value = e.message || t('No se ha podido invitar.')
  } finally {
    invitar.value = ''
  }
}

// ---- Aceptar o rechazar la invitación ----
async function aceptar() {
  if (!grupo.value) return
  aceptando.value = true
  error.value = ''
  try {
    grupo.value = await aceptarInvitacionGrupo(id.value)
    quitarAvisoInvitacionGrupo(id.value)
    await Promise.all(miembros.value.map((d) => cargarJugador(d).catch(() => {})))
    await cargar()
    await cargarConocidas()
  } catch (e) {
    error.value = e.message || t('No se ha podido aceptar la invitación.')
  } finally {
    aceptando.value = false
  }
}

async function rechazar() {
  if (!grupo.value) return
  rechazando.value = true
  error.value = ''
  try {
    await rechazarInvitacionGrupo(id.value)
    quitarAvisoInvitacionGrupo(id.value)
    router.push('/comunidad')
  } catch (e) {
    error.value = e.message || t('No se ha podido rechazar la invitación.')
  } finally {
    rechazando.value = false
  }
}

// ---- Editar ficha del grupo ----
const editando = ref(false)
const forma = ref({ nombre: '', descripcion: '', fondo: FONDO_PERFIL_DEFECTO, fondoImagen: FONDO_IMAGEN_DEFECTO, icono: '' })
const guardando = ref(false)
const ICONOS = ['👥', '🎲', '🃏', '🎯', '🏰', '🐉', '🎭', '🧩', '♟️', '🎨', '🍕', '🎉']

function abrirEdicion() {
  const g = grupo.value
  if (!g) return
  forma.value = {
    nombre: g.nombre || '',
    descripcion: g.descripcion || '',
    fondo: g.fondo || FONDO_PERFIL_DEFECTO,
    fondoImagen: g.fondoImagen || FONDO_IMAGEN_DEFECTO,
    icono: g.icono || '',
  }
  editando.value = true
}

async function guardarEdicion() {
  if (!grupo.value) return
  guardando.value = true
  error.value = ''
  try {
    grupo.value = await actualizarGrupo(id.value, forma.value)
    editando.value = false
    aviso.value = t('Grupo actualizado.')
  } catch (e) {
    error.value = e.message || t('No se ha podido guardar el grupo.')
  } finally {
    guardando.value = false
  }
}

async function abandonar() {
  if (!grupo.value) return
  error.value = ''
  if (esCreador.value) {
    error.value = t('El propietario no puede abandonar el grupo sin asignar antes otro propietario con la estrella.')
    return
  }
  if (!window.confirm(t('¿Seguro que quieres abandonar el grupo? Se cambiará la clave para que no leas los mensajes nuevos.'))) return
  saliendo.value = true
  try {
    await salirDelGrupo(id.value)
    router.push('/comunidad')
  } catch (e) {
    error.value = e.message || t('No se ha podido abandonar el grupo.')
  } finally {
    saliendo.value = false
  }
}

async function expulsarMiembro(d) {
  if (!grupo.value || procesandoAdmin.value) return
  const nombre = nombreDe(d)
  if (!window.confirm(t('¿Expulsar a {nombre} del grupo? Se cambiará la clave para que no lea los mensajes nuevos.', { nombre }))) return
  procesandoAdmin.value = `expulsar:${d}`
  error.value = ''
  aviso.value = ''
  try {
    const doc = await expulsarDeGrupo(id.value, d)
    grupo.value = doc
    mensajes.value = await cargarMensajesGrupo(id.value, doc)
    aviso.value = t('{nombre} ya no está en el grupo. Se ha cambiado la clave.', { nombre })
  } catch (e) {
    error.value = e.message || t('No se ha podido expulsar.')
  } finally {
    procesandoAdmin.value = ''
  }
}

async function asignarCreadorA(d) {
  if (!grupo.value || procesandoAdmin.value || !d) return
  const nombre = nombreDe(d)
  if (!window.confirm(t('¿Hacer a {nombre} el propietario del grupo?', { nombre }))) return
  procesandoAdmin.value = `creador:${d}`
  error.value = ''
  aviso.value = ''
  try {
    const doc = await asignarCreadorGrupo(id.value, d)
    grupo.value = doc
    aviso.value = t('{nombre} es ahora el creador del grupo.', { nombre: nombreDe(d) })
  } catch (e) {
    error.value = e.message || t('No se ha podido asignar el creador.')
  } finally {
    procesandoAdmin.value = ''
  }
}

async function borrar() {
  if (!grupo.value || borrando.value) return
  if (!window.confirm(t('¿Seguro que quieres borrar el grupo y su chat? No se puede deshacer.'))) return
  borrando.value = true
  error.value = ''
  try {
    await borrarGrupo(id.value)
    router.push('/comunidad')
  } catch (e) {
    error.value = e.message || t('No se ha podido borrar el grupo.')
  } finally {
    borrando.value = false
  }
}

// ---- Chat ----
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

function cerrarMenus() {
  editando.value = false
}

watch(() => ruta.params.id, async () => {
  mensajes.value = []
  grupo.value = null
  editando.value = false
  await cargar()
})

onMounted(async () => {
  await asegurarIdentidad().catch(() => {})
  await cargar()
  if (esMiembro.value) cargarConocidas()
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
      <!-- Invitación pendiente: aún no soy miembro -->
      <article v-if="invitado" class="caja">
        <div class="flex items-start gap-3">
          <span
            class="flex size-12 shrink-0 items-center justify-center rounded-full border border-borde bg-superficie-2 text-2xl"
            aria-hidden="true"
          >{{ grupo.icono || '👥' }}</span>
          <div class="min-w-0 flex-1">
            <h1 class="text-xl font-bold break-words">{{ grupo.nombre }}</h1>
            <p v-if="grupo.descripcion" class="mt-1 text-sm text-texto break-words">{{ grupo.descripcion }}</p>
            <p class="ayuda mt-1">{{ $t('Te han invitado a este grupo.') }}</p>
          </div>
        </div>
        <p v-if="error" class="mt-2 text-sm text-peligro">{{ error }}</p>
        <div class="mt-4 flex flex-wrap gap-3">
          <button type="button" class="boton-principal" :disabled="aceptando || rechazando" @click="aceptar">
            {{ aceptando ? $t('Aceptando…') : $t('Aceptar invitación') }}
          </button>
          <button type="button" class="boton-suave" :disabled="aceptando || rechazando" @click="rechazar">
            {{ rechazando ? $t('Rechazando…') : $t('Rechazar') }}
          </button>
        </div>
      </article>

      <template v-else>
        <article class="caja tarjeta-perfil overflow-hidden" :class="[claseFondoPerfil(grupo.fondo), claseDibujoPerfil(grupo.fondoImagen)]">
          <div class="flex items-start gap-3">
            <span
              class="flex size-12 shrink-0 items-center justify-center rounded-full border border-borde bg-superficie text-2xl"
              aria-hidden="true"
            >{{ grupo.icono || '👥' }}</span>
            <div class="min-w-0 flex-1">
              <h1 class="text-xl font-bold break-words">{{ grupo.nombre }}</h1>
              <p v-if="grupo.descripcion" class="mt-1 text-sm text-texto break-words">{{ grupo.descripcion }}</p>
              <p class="ayuda mt-1">{{ $t('Chat cifrado del grupo: solo lo leen sus miembros.') }}</p>
            </div>
            <button type="button" class="boton-suave shrink-0 px-2.5 py-1 text-xs" @click="editando ? cerrarMenus() : abrirEdicion()">
              {{ editando ? $t('Cerrar') : $t('Editar grupo') }}
            </button>
          </div>
        </article>

        <article class="caja">
          <h2 class="text-lg font-bold">{{ $t('Miembros') }} ({{ miembros.length }})</h2>
          <ul class="mt-3 flex flex-wrap gap-2">
            <li v-for="d in miembros" :key="d" class="flex w-full sm:w-auto">
              <BadgeItem>
                <RouterLink
                  :to="rutaPerfil(d)"
                  class="flex min-w-0 items-center gap-1.5 text-xs hover:text-acento"
                >
                  <AvatarUsuario :direccion="d" tamano="size-6" letra="text-[0.6rem]" :enlace="false" />
                  <span class="max-w-40 truncate">{{ nombreDe(d) }}</span>
                </RouterLink>
                <template #acciones>
                  <button
                    v-if="d === grupo.creador"
                    type="button"
                    class="boton-pastilla text-acento"
                    :aria-label="$t('Propietario del grupo')"
                    :title="$t('Propietario del grupo')"
                    disabled
                  ><i class="fa-solid fa-star" aria-hidden="true"></i></button>
                  <button
                    v-else
                    type="button"
                    class="boton-pastilla text-acento disabled:opacity-40"
                    :disabled="!esCreador || !!procesandoAdmin"
                    :aria-label="$t('Hacer propietario a {nombre}', { nombre: nombreDe(d) })"
                    :title="$t('Hacer propietario a {nombre}', { nombre: nombreDe(d) })"
                    @click="asignarCreadorA(d)"
                  ><i class="fa-regular fa-star" aria-hidden="true"></i></button>
                  <button
                    v-if="d === mi"
                    type="button"
                    class="boton-pastilla text-peligro disabled:opacity-40"
                    :disabled="saliendo || esCreador"
                    :aria-label="esCreador ? $t('El propietario no puede abandonar el grupo sin asignar antes otro propietario') : $t('Abandonar grupo')"
                    :title="esCreador ? $t('El propietario no puede abandonar el grupo sin asignar antes otro propietario') : $t('Abandonar grupo')"
                    @click="abandonar"
                  ><i class="fa-solid fa-minus" aria-hidden="true"></i></button>
                  <button
                    v-else-if="esCreador"
                    type="button"
                    class="boton-pastilla text-peligro"
                    :disabled="!!procesandoAdmin"
                    :aria-label="$t('Expulsar a {nombre}', { nombre: nombreDe(d) })"
                    :title="$t('Expulsar a {nombre}', { nombre: nombreDe(d) })"
                    @click="expulsarMiembro(d)"
                  ><i class="fa-solid fa-minus" aria-hidden="true"></i></button>
                </template>
              </BadgeItem>
            </li>
          </ul>
        </article>

        <article
          v-if="editando"
          class="caja tarjeta-perfil overflow-hidden"
          :class="[claseFondoPerfil(forma.fondo), claseDibujoPerfil(forma.fondoImagen)]"
        >
          <h2 class="text-lg font-bold">{{ $t('Editar grupo') }}</h2>
          <form class="pila mt-3" @submit.prevent="guardarEdicion">
            <label class="etiqueta" for="grupo-nombre">{{ $t('Nombre del grupo') }}</label>
            <input id="grupo-nombre" v-model="forma.nombre" class="campo" maxlength="80" type="text" />
            <label class="etiqueta" for="grupo-desc">{{ $t('Descripción') }}</label>
            <textarea id="grupo-desc" v-model="forma.descripcion" class="campo" rows="3" maxlength="400"></textarea>
            <p class="etiqueta">{{ $t('Fondo') }}</p>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="f in FONDOS_PERFIL"
                :key="f.id"
                type="button"
                class="muestra-fondo h-10 w-16 rounded-lg border-2 text-xs"
                :class="[claseFondoPerfil(f.id), forma.fondo === f.id ? 'border-acento ring-2 ring-acento/40' : 'border-borde']"
                :title="$t(f.nombre)"
                :aria-label="$t(f.nombre)"
                @click="forma.fondo = f.id"
              >{{ forma.fondo === f.id ? '✓' : '' }}</button>
            </div>
            <p class="etiqueta">{{ $t('Imagen de fondo') }}</p>
            <div class="grid grid-cols-4 gap-2">
              <button
                v-for="d in FONDOS_IMAGEN_PERFIL"
                :key="d.id"
                type="button"
                class="tarjeta-perfil muestra-dibujo relative flex h-14 items-center justify-center rounded-xl border-2 px-1 text-xs transition"
                :class="[claseDibujoPerfil(d.id), forma.fondoImagen === d.id ? 'border-acento ring-2 ring-acento/40' : 'border-borde hover:border-acento/60']"
                :title="$t(d.nombre)"
                :aria-label="$t(d.nombre)"
                :aria-pressed="forma.fondoImagen === d.id"
                @click="forma.fondoImagen = d.id"
              ><span class="relative z-10 rounded bg-black/40 px-1 text-white">{{ $t(d.nombre) }}</span></button>
            </div>
            <p class="etiqueta">{{ $t('Icono') }}</p>
            <div class="flex flex-wrap items-center gap-2">
              <button
                v-for="ic in ICONOS"
                :key="ic"
                type="button"
                class="flex size-10 items-center justify-center rounded-lg border text-xl"
                :class="forma.icono === ic ? 'border-acento ring-2 ring-acento/40' : 'border-borde'"
                @click="forma.icono = ic"
              >{{ ic }}</button>
              <input v-model="forma.icono" class="campo w-20 text-center" type="text" maxlength="4" :placeholder="$t('Otro')" />
            </div>
            <p v-if="error" class="text-sm text-peligro">{{ error }}</p>
            <button class="boton-principal self-start" type="submit" :disabled="guardando || !forma.nombre.trim()">
              {{ guardando ? $t('Guardando…') : $t('Guardar grupo') }}
            </button>
          </form>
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
                <template v-for="(m, i) in mensajes" :key="m.id || i">
                  <li v-if="m.tipo === 'sistema' && m.sistema" class="flex justify-center">
                    <RouterLink
                      v-if="m.sistema.evento === 'invitacion-partida' && m.sistema.ruta"
                      :to="m.sistema.ruta"
                      class="rounded-full bg-superficie-2 px-3 py-1 text-center text-xs font-semibold text-acento break-words hover:underline"
                    >{{ textoSistema(m.sistema) }}</RouterLink>
                    <p v-else class="rounded-full bg-superficie-2 px-3 py-1 text-center text-xs text-tenue break-words">
                      {{ textoSistema(m.sistema) }}
                    </p>
                  </li>
                  <li
                    v-else
                    class="flex items-end gap-2"
                    :class="m.mio ? 'justify-end' : 'justify-start'"
                  >
                    <AvatarUsuario
                      v-if="!m.mio"
                      :direccion="m.autor"
                      tamano="size-7"
                      letra="text-[0.65rem]"
                    />
                    <div
                      class="max-w-[85%] rounded-2xl px-3 py-2 text-sm"
                      :class="m.mio ? 'bg-acento text-sobre-acento' : 'bg-superficie-2 text-texto'"
                    >
                      <p v-if="!m.mio" class="mb-0.5 text-xs font-semibold opacity-80">{{ nombreDe(m.autor) }}</p>
                      <p class="whitespace-pre-wrap break-words"><TextoEnlaces :texto="m.texto" /></p>
                      <div
                        v-if="m.tipo === 'invitacion-partida' && m.invitacion"
                        class="mt-2 rounded-lg border border-borde bg-superficie p-2 text-xs text-texto"
                      >
                        <p class="font-semibold">🎲 {{ $t('Invitación a partida') }}</p>
                        <p class="mt-0.5 break-words font-medium">{{ m.invitacion.titulo }}</p>
                        <p v-if="m.invitacion.cuando" class="mt-0.5 text-tenue">{{ m.invitacion.cuando }}</p>
                        <p v-if="m.invitacion.lugar" class="break-words text-tenue">{{ m.invitacion.lugar }}</p>
                        <RouterLink
                          v-if="m.invitacion.ruta"
                          :to="m.invitacion.ruta"
                          class="boton-principal mt-2 inline-flex px-2.5 py-1 text-xs"
                        >{{ $t('Ver la partida') }}</RouterLink>
                      </div>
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

        <article class="caja">
          <h2 class="text-lg font-bold">{{ $t('Invitar al grupo') }}</h2>
          <p class="ayuda mt-1">{{ $t('Cualquier miembro puede invitar. La persona invitada decide si entra.') }}</p>
          <p v-if="aviso" class="mt-2 text-sm text-exito">{{ aviso }}</p>
          <p v-if="error && !editando" class="mt-2 text-sm text-peligro">{{ error }}</p>

          <label class="etiqueta mt-3" for="buscar-invitado">{{ $t('Buscar entre personas que sigues y te siguen') }}</label>
          <input
            id="buscar-invitado"
            v-model="busqueda"
            class="campo"
            type="search"
            :placeholder="$t('Nombre o dirección…')"
            autocomplete="off"
          />
          <div v-if="cargandoConocidas" class="mt-2 grid gap-1" aria-busy="true">
            <span class="sr-only">{{ $t('Cargando…') }}</span>
            <div
              v-for="i in 3"
              :key="'sk-' + i"
              class="flex items-center justify-between gap-2 rounded-lg border border-borde bg-superficie px-2 py-1.5"
            >
              <div class="flex min-w-0 items-center gap-2">
                <div class="esqueleto size-7 shrink-0 rounded-full"></div>
                <div class="space-y-1">
                  <div class="esqueleto h-3 w-24"></div>
                  <div class="esqueleto h-2.5 w-36"></div>
                </div>
              </div>
              <div class="esqueleto h-7 w-16 rounded-lg"></div>
            </div>
          </div>
          <ul v-else-if="resultados.length" class="mt-2 grid max-h-56 gap-1 overflow-y-auto">
            <li v-for="p in resultados" :key="p.direccion" class="flex items-center justify-between gap-2 rounded-lg border border-borde bg-superficie-2 px-2 py-1.5">
              <span class="flex min-w-0 items-center gap-2 text-sm">
                <AvatarUsuario :direccion="p.direccion" tamano="size-7" letra="text-[0.6rem]" />
                <span class="min-w-0">
                  <span class="block truncate font-semibold">{{ p.nombre }}</span>
                  <span class="block truncate text-xs text-tenue">{{ p.direccion }}</span>
                </span>
              </span>
              <button
                type="button"
                class="boton-principal shrink-0 px-2.5 py-1 text-xs"
                :disabled="invitar === p.direccion"
                @click="invitarA(p.direccion)"
              >{{ invitar === p.direccion ? $t('Invitando…') : $t('Invitar') }}</button>
            </li>
          </ul>

          <form class="mt-3 flex flex-wrap items-end gap-2 border-t border-borde pt-3" @submit.prevent="invitarA(dirDirecta)">
            <div class="min-w-0 flex-1">
              <label class="etiqueta" for="invitar-direccion">{{ $t('O invitar por dirección') }}</label>
              <input
                id="invitar-direccion"
                v-model="dirDirecta"
                class="campo w-full"
                type="text"
                inputmode="email"
                autocapitalize="none"
                spellcheck="false"
                placeholder="usuario@servidor"
              />
            </div>
            <button
              class="boton-suave"
              type="submit"
              :disabled="!dirDirecta.trim() || invitar === dirDirecta.trim().toLowerCase()"
            >{{ $t('Invitar por dirección') }}</button>
          </form>

          <div v-if="invitaciones.length" class="mt-3 border-t border-borde pt-3">
            <p class="etiqueta">{{ $t('Invitaciones pendientes') }}</p>
            <ul class="mt-1 flex flex-wrap gap-2">
              <li v-for="i in invitaciones" :key="i.para" class="flex items-center gap-1.5 rounded-full border border-borde bg-superficie-2 py-1 pl-1 pr-2 text-xs">
                <AvatarUsuario :direccion="i.para" tamano="size-6" letra="text-[0.6rem]" />
                <span class="max-w-32 truncate">{{ nombreDe(i.para) }}</span>
              </li>
            </ul>
          </div>
        </article>

        <div v-if="esCreador" class="mt-4 flex justify-center">
          <button
            type="button"
            class="boton-peligro px-4 py-2 text-sm"
            :disabled="borrando"
            @click="borrar"
          ><i class="fa-solid fa-trash-can" aria-hidden="true"></i> {{ borrando ? $t('Borrando…') : $t('Eliminar grupo') }}</button>
        </div>
      </template>
    </template>
  </section>
</template>
