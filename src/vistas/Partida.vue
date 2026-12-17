<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { estado, distanciaKm, formatearFecha } from '../estado.js'
import { rs, configurado } from '../rs.js'
import {
  partidas, cargarPartidas, cargarApuntes, apuntarse, desapuntarse, participantesDe,
  leerPartidaPublica, cargarApuntesPublicos, guardarPartida, estaExpulsado,
} from '../partidas.js'
import { cargarJugador, jugadorDe, inicialDe, rutaPerfil } from '../jugadores.js'
import BotonCompartir from '../componentes/BotonCompartir.vue'
import ChatPartida from '../componentes/ChatPartida.vue'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import CategoriaPastilla from '../componentes/CategoriaPastilla.vue'
import { claseFondoPerfil, FONDO_PERFIL_DEFECTO, claseDibujoPartida, DIBUJO_PARTIDA_DEFECTO } from '../avatares.js'
import EsqueletoPartida from '../componentes/EsqueletoPartida.vue'
import { leerPublicoJson } from '../publico.js'
import { normalizar } from '../partidas.js'

const ruta = useRoute()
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

function recargarJugadores() {
  return Promise.all(participantes.value.map((d) => cargarJugador(d)))
}

async function cargarApuntesDe() {
  if (!p.value) return
  apuntes.value = conectado.value ? await cargarApuntes(p.value.id) : await cargarApuntesPublicos(p.value.id)
  await recargarJugadores()
}

async function alternarApunte() {
  if (!p.value || guardando.value || esAnfitrion.value) return
  if (expulsado.value) {
    error.value = 'Te han echado de esta partida.'
    return
  }
  if (!miDireccion.value) {
    error.value = 'Conecta tu almacén de usuario para apuntarte.'
    return
  }
  if (!estoyApuntado.value && plazasLibres.value <= 0) return
  guardando.value = true
  error.value = ''
  try {
    if (estoyApuntado.value) await desapuntarse(p.value.id, miDireccion.value)
    else await apuntarse(p.value.id, miDireccion.value)
    await cargarApuntesDe()
  } catch (e) {
    error.value = `No se ha podido guardar: ${e.message || 'error desconocido'}.`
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

async function actualizarFueraChat(lista) {
  if (!p.value) return
  await guardarPartida({ ...p.value, fueraChat: lista })
}

async function echar(direccion) {
  const nombre = jugadorDe(direccion)?.nombre || direccion
  if (!window.confirm(`¿Echar a ${nombre} de la partida?`)) return
  aviso.value = ''
  error.value = ''
  try {
    const fuera = (p.value.fueraPartida || []).map(String)
    if (!fuera.includes(direccion)) fuera.push(direccion)
    await guardarPartida({ ...p.value, fueraPartida: fuera })
    apuntes.value = await cargarApuntes(p.value.id)
    await recargarJugadores()
    aviso.value = `${nombre} ya no está en la partida.`
  } catch (e) {
    error.value = `No se ha podido echar: ${e.message || 'error desconocido'}.`
  }
}

onMounted(async () => {
  await cargarPartidas()
  if (!p.value) partidaSuelta.value = await leerPartidaPublica(ruta.params.id)
  await cargarApuntesDe()
  cargando.value = false
})

</script>

<template>
  <EsqueletoPartida v-if="cargando" />

  <section v-else-if="p" class="pila-ancha">
    <RouterLink to="/" class="boton-enlace text-sm">{{ conectado ? '◀ Volver a las partidas' : '◀ Conectar remoteStorage para buscar partidas' }}</RouterLink>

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
          aria-label="Editar partida"
          title="Editar partida"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        </RouterLink>
      </div>
      <p class="mt-2 text-texto">
        <strong>{{ formatearFecha(p.fecha) }}</strong> a las {{ p.hora }}
      </p>
      <p class="text-sm text-tenue">
        {{ p.lugar }} · <span class="font-mono">{{ distancia.toFixed(1).replace('.', ',') }} km</span> de {{ estado.ubicacion.nombre }}
      </p>

      <div class="mt-3 flex flex-wrap gap-1.5">
        <span v-for="j in p.juegos" :key="j.id" class="pastilla">{{ j.nombre }}</span>
        <CategoriaPastilla v-for="c in p.categorias" :key="c" :nombre="c" />
      </div>

      <p v-if="p.notas" class="mt-4 text-sm">{{ p.notas }}</p>
      <BotonCompartir
        class="mt-4"
        :ruta="`/partida/${p.id}`"
        :titulo="`${p.titulo} — Playgamic`"
        :texto="`${formatearFecha(p.fecha)} a las ${p.hora} · ${p.lugar}`"
      />
      <p class="mt-3 text-xs text-tenue">
        Organiza
        <RouterLink :to="rutaPerfil(p.autor)" class="boton-enlace">{{ jugadorDe(p.autor)?.nombre || p.autor }}</RouterLink>
      </p>
    </article>

    <article class="caja">
      <h2 class="text-lg font-bold">Jugadores ({{ participantes.length }} de {{ p.maximo }})</h2>
      <div class="mt-3 flex flex-wrap gap-2">
        <template v-for="d in participantes" :key="d">
          <RouterLink
            :to="rutaPerfil(d)"
            class="pastilla items-center gap-2 py-1 pl-1 pr-2.5 text-sm"
            :class="{ 'pastilla-bien': d === miDireccion }"
            :title="`Ver el perfil público de ${jugadorDe(d)?.nombre || d.split('@')[0]}`"
          >
            <AvatarUsuario :direccion="d" tamano="size-7" letra="text-xs" :enlace="false" />
            {{ jugadorDe(d)?.nombre || d.split('@')[0] }}
          </RouterLink>
          <button
            v-if="esAnfitrion && d !== miDireccion"
            type="button"
            class="text-xs text-peligro"
            :aria-label="`Echar a ${jugadorDe(d)?.nombre || d}`"
            @click="echar(d)"
          >Echar</button>
        </template>
        <span
          v-for="i in plazasObligatorias"
          :key="'obligatoria' + i"
          class="pastilla border border-solid border-acento/70 bg-transparent text-acento"
          title="Plaza libre obligatoria"
        >plaza libre</span>
        <span
          v-for="i in plazasOpcionales"
          :key="'opcional' + i"
          class="pastilla border border-dashed border-borde bg-transparent text-tenue"
          title="Plaza libre opcional"
        >plaza libre</span>
      </div>

      <p v-if="expulsado" class="mt-4 text-sm text-peligro">Te han echado de esta partida.</p>
      <p v-else-if="!conectado" class="mt-4">
        <RouterLink to="/conectar" class="boton-principal inline-block">Conectar remoteStorage para apuntarte</RouterLink>
      </p>
      <p v-else-if="esAnfitrion" class="mt-4 text-sm text-tenue">Organizas tú esta partida.</p>
      <button
        v-else
        class="mt-4 w-full sm:w-auto"
        :class="estoyApuntado ? 'boton-suave' : 'boton-principal'"
        :disabled="guardando || (!estoyApuntado && plazasLibres === 0)"
        @click="alternarApunte"
      >
        {{ estoyApuntado ? 'Quitarme de la partida' : (plazasLibres ? 'Me apunto' : 'Completa') }}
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
    <p class="text-sm text-tenue">Esa partida ya no existe.</p>
    <RouterLink to="/" class="boton-principal mt-3">{{ conectado ? 'Ver las partidas' : 'Ir a conectar' }}</RouterLink>
  </section>
</template>
