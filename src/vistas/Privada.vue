<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { estado, distanciaKm, formatearFecha, fechaConEtiqueta } from '../estado.js'
import { rs, configurado } from '../rs.js'
import { apuntarse, desapuntarse, cargarApuntes, participantesDe, estaExpulsado } from '../partidas.js'
import { cargarJugador, jugadorDe, inicialDe, rutaPerfil } from '../jugadores.js'
import { cargarSiguiendo, siguiendo } from '../siguiendo.js'
import {
  cargarPrivadas, privadas, leerPrivadaAnonima, guardarAccesoLocal, claveLocalDe, rutaPrivada,
  expulsarDePrivada, invitarPrivada, refrescarPrivada, actualizarPrivada,
  invitaciones, cargarInvitaciones, aceptarInvitacion, descartarInvitacion, leerInvitacionesPartida,
} from '../privadas.js'
import BotonCompartir from '../componentes/BotonCompartir.vue'
import ChatPartida from '../componentes/ChatPartida.vue'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import CategoriaPastilla from '../componentes/CategoriaPastilla.vue'
import { claseFondoPerfil, FONDO_PERFIL_DEFECTO, claseDibujoPartida, DIBUJO_PARTIDA_DEFECTO } from '../avatares.js'
import EsqueletoPartida from '../componentes/EsqueletoPartida.vue'
import AccionesJuego from '../componentes/AccionesJuego.vue'
import { listarMisGrupos, leerGrupo, enviarMensajeGrupo, textoInvitacionPartida } from '../grupos.js'

const { t } = useI18n()
const ruta = useRoute()
const router = useRouter()
const host = computed(() => String(ruta.params.host || '').trim().toLowerCase())
const usuario = computed(() => String(ruta.params.usuario || '').trim().toLowerCase())
const id = computed(() => String(ruta.params.id || ''))
const anfitrionRuta = computed(() => (usuario.value && host.value ? `${usuario.value}@${host.value}` : ''))
const cargando = ref(true)
const error = ref('')
const p = ref(null)
const apuntes = ref([])
const claveEnlace = ref('')
const conectado = computed(() => configurado())
const miDireccion = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const miInvitacion = computed(() => invitaciones.find((inv) => inv.privada && p.value && String(inv.partida) === String(p.value.id)))
const procesandoInvitacion = ref(false)

async function aceptarInvitacionPagina() {
  const inv = miInvitacion.value
  if (!inv || procesandoInvitacion.value) return
  procesandoInvitacion.value = true
  errorAccion.value = ''
  try {
    await aceptarInvitacion(inv)
    await cargarApuntesDe()
  } catch (e) {
    errorAccion.value = e.message || t('No se ha podido aceptar la invitación.')
  } finally {
    procesandoInvitacion.value = false
  }
}

async function descartarInvitacionPagina() {
  const inv = miInvitacion.value
  if (!inv || procesandoInvitacion.value) return
  procesandoInvitacion.value = true
  errorAccion.value = ''
  try {
    await descartarInvitacion(inv)
    router.push('/')
  } catch (e) {
    errorAccion.value = e.message || t('No se ha podido descartar la invitación.')
  } finally {
    procesandoInvitacion.value = false
  }
}
const guardando = ref(false)
const invitarA = ref('')
const invitando = ref(false)
const invitarAbierto = ref(false)
function cerrarSugerencias() {
  setTimeout(() => { invitarAbierto.value = false }, 150)
}
function elegirSugerencia(s) {
  invitarA.value = s.direccion
  invitarAbierto.value = false
}
const sugerenciasSeguidos = computed(() => {
  const q = invitarA.value.trim().toLowerCase()
  return siguiendo
    .filter((x) => x.direccion && x.direccion !== q)
    .map((x) => ({
      direccion: x.direccion,
      nombre: jugadorDe(x.direccion)?.nombre || x.alias || x.direccion.split('@')[0],
    }))
    .filter((x) => !q || x.direccion.includes(q) || x.nombre.toLowerCase().includes(q))
    .slice(0, 6)
})
const mensaje = ref('')
const errorAccion = ref('')
const invitadosAbierto = ref(false)
const invitandoSeguidoA = ref('')
const invitadosHechos = ref([])
const invitacionesEnviadas = ref([])
const misGrupos = ref([])
const cargandoGrupos = ref(false)
const gruposInvitados = ref([])
const invitandoGrupo = ref('')
const seguidosDisponibles = computed(() => siguiendo.filter((x) => x.direccion && x.direccion !== miDireccion.value && !participantes.value.includes(x.direccion)))

async function abrirInvitados() {
  invitadosAbierto.value = !invitadosAbierto.value
  if (!invitadosAbierto.value) return
  cargandoGrupos.value = true
  listarMisGrupos().then((g) => { misGrupos.value = g }).catch(() => { misGrupos.value = [] }).finally(() => { cargandoGrupos.value = false })
  try {
    await cargarSiguiendo()
    await Promise.all(siguiendo.map((x) => cargarJugador(x.direccion).catch(() => {})))
  } catch (e) { /* sin seguidos */ }
}

function enlacePartidaPrivada(id) {
  const base = `${location.origin}${import.meta.env.BASE_URL || '/'}`.replace(/\/+$/, '')
  return `${base}${rutaPrivada(id, p.value?.anfitrion || p.value?.autor || miDireccion.value)}`
}

async function invitarGrupo(grupo) {
  if (!p.value || !grupo || invitandoGrupo.value) return
  invitandoGrupo.value = grupo.id
  mensaje.value = ''
  errorAccion.value = ''
  try {
    const doc = (await leerGrupo(grupo.id)) || grupo
    await cargarInvitacionesEnviadasDe()
    const ya = new Set(invitacionesEnviadas.value.map((x) => String(x.para || '').toLowerCase()))
    let enviadas = 0
    for (const m of (doc.miembros || [])) {
      const d = String(m || '').toLowerCase()
      if (!d || d === miDireccion.value || participantes.value.includes(d) || ya.has(d)) continue
      if (estaExpulsado(p.value, d)) continue
      try {
        await invitarPrivada(p.value.id, d)
        ya.add(d)
        enviadas++
      } catch (e) { /* se sigue con el resto */ }
    }
    const cuando = [p.value.fecha ? formatearFecha(p.value.fecha) : '', p.value.hora || ''].filter(Boolean).join(' · ')
    const texto = textoInvitacionPartida(p.value, cuando)
    let chatOk = true
    try {
      await enviarMensajeGrupo(doc.id, texto, doc, {
        tipo: 'invitacion-partida',
        invitacion: {
          partida: p.value.id,
          titulo: p.value.titulo || t('Partida'),
          cuando,
          lugar: p.value.lugar || '',
          ruta: rutaPrivada(p.value.id, p.value.anfitrion || p.value.autor || miDireccion.value),
        },
      })
    } catch (e) { chatOk = false }
    if (!gruposInvitados.value.includes(grupo.id)) gruposInvitados.value.push(grupo.id)
    if (enviadas > 0) {
      mensaje.value = t('partida.grupoInvitado', { grupo: grupo.nombre, n: enviadas })
      if (!chatOk) mensaje.value += ' ' + t('No se ha podido escribir en el chat del grupo.')
    } else {
      mensaje.value = chatOk ? t('Invitación publicada en el chat del grupo.') : t('No se ha podido escribir en el chat del grupo.')
    }
  } catch (e) {
    errorAccion.value = e.message || t('No se ha podido invitar al grupo.')
  } finally {
    invitandoGrupo.value = ''
  }
}

async function invitarSeguido(direccion) {
  if (!p.value || invitandoSeguidoA.value) return
  invitandoSeguidoA.value = direccion
  errorAccion.value = ''
  mensaje.value = ''
  try {
    await invitarPrivada(p.value.id, direccion)
    if (!invitadosHechos.value.includes(direccion)) invitadosHechos.value.push(direccion)
    await cargarInvitacionesEnviadasDe()
    const nombre = jugadorDe(direccion)?.nombre || direccion.split('@')[0]
    mensaje.value = t('partida.invitacionEnviada', { nombre })
  } catch (e) {
    errorAccion.value = e.message || t('No se ha podido invitar.')
  } finally {
    invitandoSeguidoA.value = ''
  }
}

const esAnfitrion = computed(() => Boolean(p.value && String(p.value.anfitrion || '').toLowerCase() === miDireccion.value))
const participantes = computed(() => (p.value ? participantesDe(p.value, apuntes.value) : []))
const estoyApuntado = computed(() => apuntes.value.some((a) => String(a.autor).toLowerCase() === miDireccion.value))
const expulsado = computed(() => estaExpulsado(p.value, miDireccion.value))
const plazasLibres = computed(() => Math.max(0, Number(p.value?.maximo || 0) - participantes.value.length))
const plazasObligatorias = computed(() => {
  const max = Math.max(0, Number(p.value?.maximo || 0))
  const min = Math.min(max, Math.max(1, Number(p.value?.minimo || 0)))
  return Math.max(0, Math.min(min, max) - participantes.value.length)
})
const plazasOpcionales = computed(() => Math.max(0, (plazasLibres.value || 0) - plazasObligatorias.value))
const distancia = computed(() =>
  p.value ? distanciaKm(estado.ubicacion.lat, estado.ubicacion.lng, p.value.lat, p.value.lng) : 0
)
const claveParaCompartir = computed(() => claveEnlace.value || claveLocalDe(id.value)?.claveB64 || '')

async function recargarJugadores() {
  await Promise.all(participantes.value.map((d) => cargarJugador(d)))
}

async function cargarInvitacionesEnviadasDe() {
  if (!p.value) return
  try {
    invitacionesEnviadas.value = await leerInvitacionesPartida(p.value.id, participantes.value)
    const direcciones = new Set()
    for (const x of invitacionesEnviadas.value) { if (x.para) direcciones.add(x.para); if (x.de) direcciones.add(x.de) }
    await Promise.all([...direcciones].map((d) => cargarJugador(d).catch(() => {})))
  } catch (e) { invitacionesEnviadas.value = [] }
}

async function cargarApuntesDe() {
  if (!p.value) return
  apuntes.value = await cargarApuntes(p.value.id)
  await recargarJugadores()
  await cargarInvitacionesEnviadasDe()
}

async function cargar() {
  cargando.value = true
  error.value = ''
  p.value = null
  apuntes.value = []
  invitacionesEnviadas.value = []
  const claveUrl = new URLSearchParams(location.hash.replace(/^#/, '')).get('k') || ''
  if (anfitrionRuta.value) cargarJugador(anfitrionRuta.value).catch(() => {})

  if (conectado.value) {
    await cargarPrivadas()
    try { await cargarInvitaciones() } catch (e) { /* sin invitaciones */ }
    cargarSiguiendo().then(async () => {
      await Promise.all(siguiendo.map((x) => cargarJugador(x.direccion).catch(() => {})))
    }).catch(() => {})
    const local = privadas.find((x) => x.id === id.value)
    if (local) p.value = local
  }
  if (!p.value && claveUrl) {
    try {
      const doc = await leerPrivadaAnonima(host.value, usuario.value, id.value, claveUrl)
      p.value = doc
      claveEnlace.value = claveUrl
      if (conectado.value) {
        // Con cuenta: se guarda el acceso para que no haga falta el enlace cada vez.
        try {
          await guardarAccesoLocal(id.value, doc.anfitrion, claveUrl, doc.version)
          await cargarPrivadas()
          p.value = privadas.find((x) => x.id === id.value) || doc
        } catch (e) { /* se queda con la copia de esta sesión */ }
      }
    } catch (e) { /* enlace sin acceso válido: se explica que es privada */ }
  }
  if (!p.value) error.value = ''
  if (p.value) await cargarApuntesDe()
  cargando.value = false
}

async function alternarApunte() {
  if (!p.value || guardando.value) return
  if (expulsado.value) {
    errorAccion.value = t('Te han echado de esta partida.')
    return
  }
  if (!conectado.value || !miDireccion.value) {
    errorAccion.value = t('Conecta tu almacén para apuntarte.')
    return
  }
  if (!estoyApuntado.value && plazasLibres.value <= 0) return
  guardando.value = true
  errorAccion.value = ''
  try {
    const ctx = { partida: p.value, privada: true }
    if (estoyApuntado.value) await desapuntarse(p.value.id, miDireccion.value, ctx)
    else await apuntarse(p.value.id, miDireccion.value, ctx)
    await cargarApuntesDe()
  } catch (e) {
    errorAccion.value = t('error.guardar', { error: e.message || t('error desconocido') })
  } finally {
    guardando.value = false
  }
}

async function refrescarPartidaPrivada() {
  if (!p.value || !conectado.value) return
  await refrescarPrivada(p.value.id)
  const actual = privadas.find((x) => x.id === p.value.id)
  if (actual) p.value = actual
}

async function actualizarFueraChat(lista) {
  if (!p.value) return
  const item = await actualizarPrivada(p.value.id, { fueraChat: lista })
  p.value = item
}

async function echar(direccion) {
  const nombre = jugadorDe(direccion)?.nombre || direccion
  if (!window.confirm(t('privada.confirmarEchar', { nombre }))) return
  errorAccion.value = ''
  mensaje.value = ''
  try {
    const item = await expulsarDePrivada(p.value.id, direccion)
    p.value = item
    await cargarApuntesDe()
    mensaje.value = t('Hecho: se ha cambiado la clave. Los demás siguen dentro sin hacer nada.')
  } catch (e) {
    errorAccion.value = e.message || t('No se ha podido expulsar.')
  }
}

function marcarComoJugada() {
  if (!p.value) return
  router.push({ path: '/historial/nueva', query: { partida: p.value.id, privada: '1' } })
}

async function invitar() {
  const d = invitarA.value.trim().toLowerCase()
  if (!d || invitando.value) return
  invitando.value = true
  errorAccion.value = ''
  mensaje.value = ''
  try {
    await invitarPrivada(p.value.id, d)
    invitarA.value = ''
    await cargarInvitacionesEnviadasDe()
    mensaje.value = t('privada.invitacionEnviada', { direccion: d })
  } catch (e) {
    errorAccion.value = e.message || t('No se ha podido invitar.')
  } finally {
    invitando.value = false
  }
}

onMounted(cargar)
watch(() => ruta.fullPath, (nuevo, viejo) => {
  if (nuevo.split('#')[0] !== (viejo || '').split('#')[0]) cargar()
})
</script>

<template>
  <EsqueletoPartida v-if="cargando" />

  <section v-else-if="p" class="pila-ancha">
    <BotonCompartir
      v-if="claveParaCompartir"
      class="-mb-2"
      :ruta="rutaPrivada(p.id, p.anfitrion)"
      :fragmento="`k=${claveParaCompartir}`"
      :titulo="`${p.titulo} — Playgamic`"
      :texto="$t('compartir.texto', { fecha: formatearFecha(p.fecha), hora: p.hora, lugar: p.lugar })"
      :fecha="p.fecha"
      :hora="p.hora"
      :lugar="p.lugar"
    />
    <article
      class="caja tarjeta-partida"
      :class="[claseFondoPerfil(p.fondo || FONDO_PERFIL_DEFECTO), claseDibujoPartida(p.fondoDibujo || DIBUJO_PARTIDA_DEFECTO)]"
    >
      <p class="text-xs text-tenue"><span class="pastilla">{{ $t('Privada') }}</span></p>
      <div class="mt-1 flex flex-wrap items-start justify-between gap-3">
        <h1 class="min-w-0 text-2xl font-bold break-words">{{ p.titulo }}</h1>
        <RouterLink
          v-if="esAnfitrion"
          :to="`/editar/${p.id}`"
          class="boton-suave size-9 shrink-0 p-0"
          :aria-label="$t('Editar partida')"
          :title="$t('Editar partida')"
        >
          <i class="fa-solid fa-pen" aria-hidden="true"></i>
        </RouterLink>
      </div>
      <p class="mt-2 text-texto">
        <strong>{{ fechaConEtiqueta(p.fecha) }}</strong> {{ $t('a las') }} {{ p.hora }}
      </p>
      <p class="text-sm text-tenue">
        {{ p.lugar }} · <span class="font-mono">{{ distancia.toFixed(1).replace('.', ',') }} km</span> {{ $t('de') }} {{ estado.ubicacion.nombre }}
      </p>

      <div class="mt-3 flex flex-wrap items-center gap-1.5">
        <span v-if="p.juegos && p.juegos.length" class="text-sm text-tenue">{{ $t('Jugamos a') }}</span>
        <span v-for="j in p.juegos" :key="j.id" class="pastilla inline-flex items-center gap-1.5">
          {{ j.nombre }}
          <AccionesJuego :juego="j" />
        </span>
        <CategoriaPastilla v-for="c in p.categorias" :key="c" :nombre="c" />
      </div>

      <p v-if="p.notas" class="mt-4 text-sm">{{ p.notas }}</p>
      <p class="mt-3 text-xs text-tenue">
        <RouterLink :to="rutaPerfil(p.anfitrion)" class="boton-enlace">{{ $t('Organiza') }} {{ jugadorDe(p.anfitrion)?.nombre || p.anfitrion }}</RouterLink>
      </p>
    </article>

    <article class="caja">
      <h2 class="text-lg font-bold">{{ $t('partida.jugadores', { actual: participantes.length, maximo: p.maximo }) }}</h2>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <template v-for="d in participantes" :key="d">
          <RouterLink
            :to="rutaPerfil(d)"
            class="pastilla items-center gap-2 py-1 pl-1 pr-2.5 text-sm"
            :class="{ 'pastilla-bien': d === miDireccion }"
            :title="$t('partida.verPerfil', { nombre: jugadorDe(d)?.nombre || d.split('@')[0] })"
          >
            <AvatarUsuario :direccion="d" tamano="size-7" letra="text-xs" :enlace="false" />
            {{ jugadorDe(d)?.nombre || d.split('@')[0] }}
          </RouterLink>
          <button
            v-if="esAnfitrion && d !== miDireccion"
            type="button"
            class="text-xs text-peligro"
            :aria-label="$t('partida.echarAria', { nombre: jugadorDe(d)?.nombre || d })"
            @click="echar(d)"
          >{{ $t('Echar') }}</button>
        </template>
        <span
          v-for="i in plazasObligatorias"
          :key="'obligatoria' + i"
          class="pastilla border border-solid border-acento/70 bg-transparent text-acento"
          :title="$t('Plaza libre obligatoria')"
        >{{ $t('plaza libre') }}</span>
        <span
          v-for="i in plazasOpcionales"
          :key="'opcional' + i"
          class="pastilla border border-dashed border-borde bg-transparent text-tenue"
          :title="$t('Plaza libre opcional')"
        >{{ $t('plaza libre') }}</span>
      </div>

      <div v-if="conectado && !expulsado" class="mt-3">
        <button type="button" class="boton-suave" :aria-expanded="invitadosAbierto" @click="abrirInvitados">
          <i class="fa-solid fa-user-plus" aria-hidden="true"></i>
          {{ $t('Invitar a gente a la que sigo') }}
        </button>
        <div v-if="invitadosAbierto" class="mt-3 rounded-lg border border-borde bg-superficie-2 p-3">
          <p class="text-xs text-tenue">{{ $t('Personas a las que sigues:') }}</p>
          <p v-if="!seguidosDisponibles.length" class="mt-2 text-sm text-tenue">
            {{ $t('No tienes personas seguidas disponibles para invitar.') }}
          </p>
          <ul v-else class="mt-2 pila">
            <li
              v-for="s in seguidosDisponibles"
              :key="s.direccion"
              class="flex flex-wrap items-center gap-2 border-t border-borde pt-2"
            >
              <AvatarUsuario :direccion="s.direccion" tamano="size-7" letra="text-xs" />
              <span class="min-w-0 flex-1 text-sm text-texto break-words">
                {{ jugadorDe(s.direccion)?.nombre || s.alias || s.direccion.split('@')[0] }}
              </span>
              <button
                type="button"
                class="boton-principal px-3 py-1 text-xs"
                :disabled="invitandoSeguidoA === s.direccion || invitadosHechos.includes(s.direccion)"
                @click="invitarSeguido(s.direccion)"
              >{{ invitadosHechos.includes(s.direccion) ? $t('Invitado ✓') : (invitandoSeguidoA === s.direccion ? $t('Invitando…') : $t('Invitar')) }}</button>
            </li>
          </ul>
          <div class="mt-3 border-t border-borde pt-3">
            <p class="text-xs text-tenue">{{ $t('Tus grupos:') }}</p>
            <p v-if="cargandoGrupos" class="mt-2 text-sm text-tenue">{{ $t('Cargando…') }}</p>
            <p v-else-if="!misGrupos.length" class="mt-2 text-sm text-tenue">{{ $t('No perteneces a ningún grupo.') }}</p>
            <ul v-else class="mt-2 pila">
              <li
                v-for="g in misGrupos"
                :key="g.id"
                class="flex flex-wrap items-center gap-2 border-t border-borde pt-2"
              >
                <span class="min-w-0 flex-1 text-sm text-texto break-words">{{ g.nombre }}</span>
                <button
                  type="button"
                  class="boton-principal px-3 py-1 text-xs"
                  :disabled="!!invitandoGrupo || gruposInvitados.includes(g.id)"
                  @click="invitarGrupo(g)"
                >{{ gruposInvitados.includes(g.id) ? $t('Invitado ✓') : (invitandoGrupo === g.id ? $t('Invitando…') : $t('Invitar al grupo')) }}</button>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div v-if="conectado && invitacionesEnviadas.length" class="mt-3 rounded-lg border border-borde bg-superficie-2 p-3">
        <p class="text-xs font-semibold text-tenue">{{ $t('Invitaciones de esta partida') }}</p>
        <ul class="mt-2 pila">
          <li v-for="inv in invitacionesEnviadas" :key="inv.de + '|' + inv.para + '|' + inv.creada" class="flex flex-wrap items-center gap-2 border-t border-borde pt-2">
            <AvatarUsuario :direccion="inv.para" tamano="size-7" letra="text-xs" />
            <span class="min-w-0 flex-1 text-sm text-texto break-words">
              {{ jugadorDe(inv.para)?.nombre || inv.para.split('@')[0] }}
              <span class="block text-xs text-tenue">{{ inv.para }}</span>
              <span class="block text-xs text-tenue">{{ inv.de === miDireccion ? $t('Enviada por ti') : $t('Enviada por {nombre}', { nombre: jugadorDe(inv.de)?.nombre || inv.de || '?' }) }}</span>
            </span>
            <span
              class="pastilla"
              :class="inv.estado === 'aceptada' ? 'pastilla-bien' : (inv.estado === 'descartada' ? 'pastilla-mal' : '')"
            >{{ inv.estado === 'aceptada' ? $t('Aceptada') : (inv.estado === 'descartada' ? $t('Descartada') : $t('Pendiente')) }}</span>
          </li>
        </ul>
      </div>
      <button
        v-if="conectado && esAnfitrion"
        type="button"
        class="boton-suave mt-4"
        @click="marcarComoJugada"
      ><i class="fa-solid fa-dice" aria-hidden="true"></i> {{ $t('Marcar como jugada') }}</button>
      <p v-if="!conectado" class="mt-4">
        <RouterLink to="/conectar" class="boton-principal inline-block">{{ $t('Conectar remoteStorage para apuntarte') }}</RouterLink>
      </p>
      <p v-else-if="expulsado" class="mt-4 text-sm text-peligro">{{ $t('Te han echado de esta partida.') }}</p>
      <p v-else-if="esAnfitrion" class="mt-4 text-sm text-tenue">{{ $t('Organizas tú esta partida.') }}</p>
      <div v-else-if="miInvitacion" class="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          class="boton-principal"
          :disabled="procesandoInvitacion"
          @click="aceptarInvitacionPagina"
        >{{ procesandoInvitacion ? $t('Aceptando…') : $t('Aceptar invitación') }}</button>
        <button
          type="button"
          class="boton-suave"
          :disabled="procesandoInvitacion"
          @click="descartarInvitacionPagina"
        >{{ $t('Descartar') }}</button>
      </div>
      <button
        v-else
        class="mt-4 w-full sm:w-auto"
        :class="estoyApuntado ? 'boton-suave' : 'boton-principal'"
        :disabled="guardando || (!estoyApuntado && plazasLibres === 0)"
        @click="alternarApunte"
      >
        {{ estoyApuntado ? $t('Quitarme de la partida') : (plazasLibres ? $t('Me apunto') : $t('Completa')) }}
      </button>
      <p v-if="errorAccion" class="mt-2 text-sm text-peligro">{{ errorAccion }}</p>
      <p v-if="mensaje" class="mt-2 text-sm text-exito">{{ mensaje }}</p>
    </article>

    <article v-if="conectado && !expulsado" class="caja">
      <h2 class="text-lg font-bold">{{ $t('Invitar a esta partida') }}</h2>
      <p class="ayuda">
        {{ $t('Cualquiera que tenga acceso puede invitar: se manda la clave cifrada con la clave pública de la persona.') }}
      </p>
      <div class="mt-3 flex flex-wrap gap-3">
        <input
          id="p-invitar"
          v-model="invitarA"
          class="campo min-w-0 flex-1"
          type="text"
          inputmode="email"
          list="p-invitar-sugerencias"
          :placeholder="$t('privada.placeholderDireccion')"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          @focus="invitarAbierto = true"
          @blur="cerrarSugerencias"
          @keyup.enter.prevent="invitar"
        />
        <datalist id="p-invitar-sugerencias">
          <option v-for="s in siguiendo" :key="'dl-' + s.direccion" :value="s.direccion">
            {{ jugadorDe(s.direccion)?.nombre || s.alias || s.direccion }}
          </option>
        </datalist>
        <button type="button" class="boton-principal" :disabled="invitando" @click="invitar">
          {{ invitando ? $t('Invitando…') : $t('Invitar') }}
        </button>
      </div>
      <div v-if="sugerenciasSeguidos.length && (invitarAbierto || invitarA.trim())" class="mt-2">
        <p class="text-xs text-tenue">{{ $t('A los que sigues:') }}</p>
        <div class="mt-1 flex flex-wrap gap-2">
          <button
            v-for="s in sugerenciasSeguidos"
            :key="s.direccion"
            type="button"
            class="pastilla hover:border-acento"
            :title="s.direccion"
            @mousedown.prevent="elegirSugerencia(s)"
          >{{ s.nombre }}</button>
        </div>
      </div>
    </article>

    <ChatPartida
      v-if="conectado && p"
      :partida="p"
      :participantes="participantes"
      :actualizar-fuera-chat="actualizarFueraChat"
      :refrescar="refrescarPartidaPrivada"
      :privada="true"
    />
  </section>

  <section v-else class="caja text-center">
    <p class="text-sm font-semibold text-texto">{{ $t('Esta partida es privada.') }}</p>
    <p class="mt-1 text-sm text-tenue">{{ $t('Pide al creador que te dé permiso para ver la partida.') }}</p>
    <p v-if="anfitrionRuta" class="mt-2 text-sm">
      <RouterLink :to="rutaPerfil(anfitrionRuta)" class="boton-enlace">
        {{ jugadorDe(anfitrionRuta)?.nombre || anfitrionRuta }}
      </RouterLink>
    </p>
    <RouterLink to="/" class="boton-principal mt-3">{{ conectado ? $t('Ver las partidas') : $t('Ir a conectar') }}</RouterLink>
  </section>
</template>
