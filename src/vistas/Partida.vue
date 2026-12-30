<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { estado, distanciaKm, formatearFecha, fechaConEtiqueta } from '../estado.js'
import { rs, configurado } from '../rs.js'
import {
  partidas, cargarPartidas, cargarApuntes, apuntarse, desapuntarse, participantesDe,
  leerPartidaPublica, cargarApuntesPublicos, guardarPartida, estaExpulsado,
  avisarSistemaChatPartida, notificarExpulsionPartida,
} from '../partidas.js'
import { cargarJugador, jugadorDe, inicialDe, rutaPerfil } from '../jugadores.js'
import { siguiendo, cargarSiguiendo } from '../siguiendo.js'
import { invitaciones, cargarInvitaciones, aceptarInvitacion, descartarInvitacion } from '../privadas.js'
import { invitarPublica, leerInvitacionesPartida } from '../privadas.js'
import BotonCompartir from '../componentes/BotonCompartir.vue'
import ChatPartida from '../componentes/ChatPartida.vue'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import CategoriaPastilla from '../componentes/CategoriaPastilla.vue'
import { claseFondoPerfil, FONDO_PERFIL_DEFECTO, claseDibujoPartida, DIBUJO_PARTIDA_DEFECTO } from '../avatares.js'
import EsqueletoPartida from '../componentes/EsqueletoPartida.vue'
import { leerPublicoJson } from '../publico.js'
import { normalizar } from '../partidas.js'
import AccionesJuego from '../componentes/AccionesJuego.vue'
import { listarMisGrupos, leerGrupo, enviarMensajeGrupo, textoInvitacionPartida } from '../grupos.js'

const { t } = useI18n()
const ruta = useRoute()
const router = useRouter()
// Si la partida no está en la lista (p. ej. visitante sin cuenta), se lee de su sitio público.
const partidaSuelta = ref(null)
const p = computed(() => partidas.find((x) => x.id === ruta.params.id) || partidaSuelta.value)
const conectado = computed(() => configurado())
const distancia = computed(() =>
  p.value ? distanciaKm(estado.ubicacion.lat, estado.ubicacion.lng, p.value.lat, p.value.lng) : 0
)

const cargando = ref(true)
const error = ref('')
const guardando = ref(false)
const apuntes = ref([])
const aviso = ref('')

const miDireccion = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())

const participantes = computed(() => (p.value ? participantesDe(p.value, apuntes.value) : []))

const esAnfitrion = computed(() => Boolean(p.value && p.value.autor && p.value.autor === miDireccion.value))
const estoyApuntado = computed(() => apuntes.value.some((a) => a.autor === miDireccion.value))
const plazasLibres = computed(() => Math.max(0, Number(p.value?.maximo || 0) - participantes.value.length))
const plazasObligatorias = computed(() => {
  const max = Math.max(0, Number(p.value?.maximo || 0))
  const min = Math.min(max, Math.max(1, Number(p.value?.minimo || 0)))
  return Math.max(0, Math.min(min, max) - participantes.value.length)
})
const plazasOpcionales = computed(() => Math.max(0, (plazasLibres.value || 0) - plazasObligatorias.value))
const expulsado = computed(() => estaExpulsado(p.value, miDireccion.value))
const invitadosAbierto = ref(false)
const procesandoInvitacion = ref(false)
const miInvitacion = computed(() => invitaciones.find((inv) => inv.publica && p.value && String(inv.partida) === String(p.value.id)))

async function aceptarInvitacionPagina() {
  const inv = miInvitacion.value
  if (!inv || procesandoInvitacion.value) return
  procesandoInvitacion.value = true
  error.value = ''
  try {
    await aceptarInvitacion(inv)
    await cargarApuntesDe()
  } catch (e) {
    error.value = e.message || t('No se ha podido aceptar la invitación.')
  } finally {
    procesandoInvitacion.value = false
  }
}

async function descartarInvitacionPagina() {
  const inv = miInvitacion.value
  if (!inv || procesandoInvitacion.value) return
  procesandoInvitacion.value = true
  error.value = ''
  try {
    await descartarInvitacion(inv)
  } catch (e) {
    error.value = e.message || t('No se ha podido descartar la invitación.')
  } finally {
    procesandoInvitacion.value = false
  }
}
const invitandoA = ref('')
const invitadosHechos = ref([])
const invitacionesEnviadas = ref([])
const misGrupos = ref([])
const cargandoGrupos = ref(false)
const gruposInvitados = ref([])
const invitandoGrupo = ref('')
const participo = computed(() => Boolean(miDireccion.value && participantes.value.includes(miDireccion.value)))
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

function enlacePartidaPublica(id) {
  const base = `${location.origin}${import.meta.env.BASE_URL || '/'}`.replace(/\/+$/, '')
  return `${base}/partida/${encodeURIComponent(String(id))}`
}

async function invitarGrupo(grupo) {
  if (!p.value || !grupo || invitandoGrupo.value) return
  invitandoGrupo.value = grupo.id
  aviso.value = ''
  error.value = ''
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
        await invitarPublica(p.value, d)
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
          ruta: `/partida/${p.value.id}`,
        },
      })
    } catch (e) { chatOk = false }
    if (!gruposInvitados.value.includes(grupo.id)) gruposInvitados.value.push(grupo.id)
    if (enviadas > 0) {
      aviso.value = t('partida.grupoInvitado', { grupo: grupo.nombre, n: enviadas })
      if (!chatOk) aviso.value += ' ' + t('No se ha podido escribir en el chat del grupo.')
    } else {
      aviso.value = chatOk ? t('Invitación publicada en el chat del grupo.') : t('No se ha podido escribir en el chat del grupo.')
    }
  } catch (e) {
    error.value = e.message || t('No se ha podido invitar al grupo.')
  } finally {
    invitandoGrupo.value = ''
  }
}

async function invitarSeguido(direccion) {
  if (!p.value || invitandoA.value) return
  invitandoA.value = direccion
  aviso.value = ''
  error.value = ''
  try {
    await invitarPublica(p.value, direccion)
    if (!invitadosHechos.value.includes(direccion)) invitadosHechos.value.push(direccion)
    await cargarInvitacionesEnviadasDe()
    const nombre = jugadorDe(direccion)?.nombre || direccion.split('@')[0]
    aviso.value = t('partida.invitacionEnviada', { nombre })
  } catch (e) {
    error.value = e.message || t('No se ha podido invitar.')
  } finally {
    invitandoA.value = ''
  }
}

function marcarComoJugada() {
  if (!p.value) return
  router.push({ path: '/historial/nueva', query: { partida: p.value.id } })
}

function recargarJugadores() {
  return Promise.all(participantes.value.map((d) => cargarJugador(d)))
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
  apuntes.value = conectado.value ? await cargarApuntes(p.value.id) : await cargarApuntesPublicos(p.value.id)
  await recargarJugadores()
  await cargarInvitacionesEnviadasDe()
}

async function alternarApunte() {
  if (!p.value || guardando.value || esAnfitrion.value) return
  if (expulsado.value) {
    error.value = t('Te han echado de esta partida.')
    return
  }
  if (!miDireccion.value) {
    error.value = t('Conecta tu almacén de usuario para apuntarte.')
    return
  }
  if (!estoyApuntado.value && plazasLibres.value <= 0) return
  guardando.value = true
  error.value = ''
  try {
    const ctx = { partida: p.value, privada: false }
    if (estoyApuntado.value) await desapuntarse(p.value.id, miDireccion.value, ctx)
    else await apuntarse(p.value.id, miDireccion.value, ctx)
    await cargarApuntesDe()
  } catch (e) {
    error.value = t('error.guardar', { error: e.message || t('error desconocido') })
  } finally {
    guardando.value = false
  }
}

async function refrescarPartida() {
  if (!p.value) return
  try {
    const doc = await leerPublicoJson(p.value.autor, `public/playgamic/partidas/${p.value.id}.json`)
    if (doc && doc.id) {
      const i = partidas.findIndex((x) => x.id === p.value.id)
      const item = { ...normalizar(doc), autor: String(doc.autor || p.value.autor).toLowerCase() }
      if (i >= 0) partidas.splice(i, 1, item)
    }
  } catch (e) { /* sin red */ }
}

function irAlChat() {
  if (ruta.hash !== '#chat') return
  nextTick(() => {
    const el = document.getElementById('chat')
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

watch(() => [ruta.hash, cargando.value], () => {
  if (!cargando.value) irAlChat()
})

async function actualizarFueraChat(lista) {
  if (!p.value) return
  await guardarPartida({ ...p.value, fueraChat: lista })
}

async function echar(direccion) {
  const nombre = jugadorDe(direccion)?.nombre || direccion
  if (!window.confirm(t('partida.confirmarEchar', { nombre }))) return
  aviso.value = ''
  error.value = ''
  try {
    const fuera = (p.value.fueraPartida || []).map(String)
    if (!fuera.includes(direccion)) fuera.push(direccion)
    await guardarPartida({ ...p.value, fueraPartida: fuera })
    await avisarSistemaChatPartida(p.value.id, 'expulsion', direccion)
    await notificarExpulsionPartida(p.value, direccion)
    apuntes.value = await cargarApuntes(p.value.id)
    await recargarJugadores()
    aviso.value = t('partida.expulsadoAviso', { nombre })
  } catch (e) {
    error.value = t('partida.errorEchar', { error: e.message || t('error desconocido') })
  }
}

onMounted(async () => {
  cargarSiguiendo().catch(() => {})
  if (conectado.value) { try { await cargarInvitaciones() } catch (e) { /* sin invitaciones */ } }
  await cargarPartidas()
  if (!p.value) partidaSuelta.value = await leerPartidaPublica(ruta.params.id)
  await cargarApuntesDe()
  cargando.value = false
  irAlChat()
})

</script>

<template>
  <EsqueletoPartida v-if="cargando" />

  <section v-else-if="p" class="pila-ancha">
    <BotonCompartir
      class="-mb-2"
      :ruta="`/partida/${p.id}`"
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
      <div class="flex flex-wrap items-start justify-between gap-3">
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
        {{ $t('Organiza') }}
        <RouterLink :to="rutaPerfil(p.autor)" class="boton-enlace">{{ jugadorDe(p.autor)?.nombre || p.autor }}</RouterLink>
      </p>
    </article>

    <article class="caja">
      <h2 class="text-lg font-bold">{{ $t('partida.jugadores', { actual: participantes.length, maximo: p.maximo }) }}</h2>
      <div class="mt-3 flex flex-wrap gap-2">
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

      <div v-if="conectado && (participo || esAnfitrion)" class="mt-3">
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
                :disabled="invitandoA === s.direccion || invitadosHechos.includes(s.direccion)"
                @click="invitarSeguido(s.direccion)"
              >{{ invitadosHechos.includes(s.direccion) ? $t('Invitado ✓') : (invitandoA === s.direccion ? $t('Invitando…') : $t('Invitar')) }}</button>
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
      ><i class="fa-solid fa-dice" aria-hidden="true"></i> {{ $t('Registrarla como jugada') }}</button>
      <p v-if="expulsado" class="mt-4 text-sm text-peligro">{{ $t('Te han echado de esta partida.') }}</p>
      <p v-else-if="!conectado" class="mt-4">
        <RouterLink to="/conectar" class="boton-principal inline-block">{{ $t('Conectar remoteStorage para apuntarte') }}</RouterLink>
      </p>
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
      <p v-if="error" class="mt-2 text-sm text-peligro">{{ error }}</p>
      <p v-if="aviso" class="mt-2 text-sm text-exito">{{ aviso }}</p>
    </article>

    <ChatPartida
      v-if="conectado && p"
      :partida="p"
      :participantes="participantes"
      :actualizar-fuera-chat="actualizarFueraChat"
      :refrescar="refrescarPartida"
    />
  </section>

  <section v-else class="caja text-center">
    <p class="text-sm text-tenue">{{ $t('Esa partida ya no existe.') }}</p>
    <RouterLink to="/" class="boton-principal mt-3">{{ conectado ? $t('Ver las partidas') : $t('Ir a conectar') }}</RouterLink>
  </section>
</template>
