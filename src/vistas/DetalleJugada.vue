<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { configurado, rs } from '../rs.js'
import { cargarJugador, jugadorDe, rutaPerfil } from '../jugadores.js'
import { leerJugadaDe, borrarJugada, rutaHistorialDeJugador, claveJugador } from '../jugadas.js'
import { formatearFecha } from '../estado.js'
import { claseFondoPerfil, FONDO_PERFIL_DEFECTO, claseDibujoPartida, DIBUJO_PARTIDA_DEFECTO } from '../avatares.js'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import AccionesJuego from '../componentes/AccionesJuego.vue'
import ChatSesion from '../componentes/ChatSesion.vue'

const { t } = useI18n()
const ruta = useRoute()
const router = useRouter()
const host = computed(() => String(ruta.params.host || '').trim().toLowerCase())
const usuario = computed(() => String(ruta.params.usuario || '').trim().toLowerCase())
const id = computed(() => String(ruta.params.id || '').trim())
const direccion = computed(() => (usuario.value && host.value ? `${usuario.value}@${host.value}` : ''))
const miDireccion = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const esYo = computed(() => Boolean(configurado() && direccion.value && direccion.value === miDireccion.value))
const cargando = ref(true)
const error = ref('')
const jugada = ref(null)

const titulo = computed(() => {
  const j = jugada.value
  if (!j) return ''
  const propio = String(j.titulo || '').trim()
  if (propio) return propio
  const juegos = (j.juegos || []).map((g) => g.nombre).filter(Boolean)
  return juegos.length ? juegos.join(' + ') : t('Partida')
})
const usuarios = computed(() => (jugada.value?.jugadores || []).filter((x) => x.tipo === 'usuario' && x.direccion))
const externos = computed(() => (jugada.value?.jugadores || []).filter((x) => x.tipo === 'externo' && x.nombre))
const rondas = computed(() => jugada.value?.rondas || [])
const jugadoresPorClave = computed(() => {
  const mapa = {}
  for (const j of jugada.value?.jugadores || []) {
    const k = claveJugador(j)
    if (k) mapa[k] = j
  }
  return mapa
})
function jugadorDeClave(k) { return jugadoresPorClave.value[k] || null }
function nombreDeClave(k) {
  const j = jugadorDeClave(k)
  if (!j) return k
  if (j.tipo === 'usuario') return jugadorDe(j.direccion)?.nombre || j.direccion
  return j.nombre
}

async function cargar() {
  cargando.value = true
  error.value = ''
  jugada.value = null
  try {
    if (!direccion.value || !id.value) throw new Error(t('Esa sesión de juego no existe.'))
    await cargarJugador(direccion.value).catch(() => {})
    const res = await leerJugadaDe(direccion.value, id.value)
    if (!res) throw new Error(t('Esa sesión de juego no existe.'))
    jugada.value = res
    await Promise.all(usuarios.value.map((x) => cargarJugador(x.direccion).catch(() => {})))
  } catch (e) {
    error.value = e.message || t('Esa sesión de juego no existe.')
  } finally {
    cargando.value = false
  }
}

async function eliminar() {
  if (!jugada.value || !esYo.value) return
  if (!window.confirm(t('¿Eliminar esta sesión de juego?'))) return
  try {
    await borrarJugada(jugada.value.id)
    router.replace(rutaHistorialDeJugador(direccion.value))
  } catch (e) {
    error.value = e.message || t('No se ha podido eliminar la sesión de juego.')
  }
}

onMounted(cargar)
watch(() => [ruta.params.host, ruta.params.usuario, ruta.params.id], cargar)
</script>

<template>
  <section class="pila-ancha">
    <p v-if="cargando" class="caja text-center text-sm text-tenue">{{ $t('Cargando…') }}</p>
    <div v-else-if="!jugada" class="caja">
      <p class="text-sm text-peligro">{{ error || $t('Esa sesión de juego no existe.') }}</p>
      <RouterLink :to="rutaHistorialDeJugador(direccion)" class="boton-suave mt-3 inline-flex">{{ $t('Volver al historial') }}</RouterLink>
    </div>
    <template v-else>
      <article
        class="caja tarjeta-partida"
        :class="[claseFondoPerfil(jugada.fondo || FONDO_PERFIL_DEFECTO), claseDibujoPartida(jugada.fondoDibujo || DIBUJO_PARTIDA_DEFECTO)]"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h1 class="min-w-0 font-titulo text-xl font-bold break-words text-texto">{{ titulo }}</h1>
          <span class="pastilla shrink-0">{{ formatearFecha(jugada.fecha) }}</span>
        </div>
        <p v-if="jugada.lugar" class="mt-2 text-sm text-texto break-words">
          <i class="fa-solid fa-location-dot mr-1" aria-hidden="true"></i>{{ jugada.lugar }}
        </p>
        <div v-if="jugada.juegos?.length" class="mt-3 flex flex-wrap gap-1.5">
          <span v-for="(g, i) in jugada.juegos" :key="g.id + '-' + i" class="pastilla inline-flex items-center gap-1.5">
            {{ g.nombre }}
            <AccionesJuego :juego="g" />
          </span>
        </div>
        <div v-if="jugada.notas" class="mt-3 whitespace-pre-line text-sm text-texto break-words">{{ jugada.notas }}</div>
      </article>

      <article v-if="rondas.length" class="caja">
        <h2 class="text-lg font-bold">{{ $t('Partidas de la sesión') }}</h2>
        <div v-for="(r, ri) in rondas" :key="r.id" class="mt-3 rounded-lg border border-borde bg-superficie-2 p-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="min-w-0 font-semibold text-texto break-words">
              {{ $t('Partida') }} {{ ri + 1 }}<template v-if="r.juego?.nombre"> · {{ r.juego.nombre }}</template>
            </h3>
            <span v-if="r.cooperativo" class="pastilla">{{ $t('Cooperativo') }}</span>
          </div>
          <p v-if="r.cooperativo && r.resultadoCoop" class="mt-2 text-sm font-semibold" :class="r.resultadoCoop === 'ganan' ? 'text-exito' : 'text-peligro'">
            {{ r.resultadoCoop === 'ganan' ? $t('Ganó todo el grupo') : $t('Perdió todo el grupo') }}
          </p>
          <ul class="mt-2 pila">
            <li v-for="k in r.incluidos" :key="k" class="flex flex-wrap items-center gap-2 border-t border-borde pt-2">
              <AvatarUsuario v-if="jugadorDeClave(k)?.tipo === 'usuario'" :direccion="jugadorDeClave(k).direccion" tamano="size-7" letra="text-xs" />
              <span class="min-w-0 flex-1 text-sm text-texto break-words">{{ nombreDeClave(k) }}</span>
              <template v-if="!r.cooperativo">
                <span v-if="r.resultados?.[k]?.gana === true" class="pastilla pastilla-bien">{{ $t('Ganó') }}</span>
                <span v-else-if="r.resultados?.[k]?.gana === false" class="pastilla pastilla-mal">{{ $t('Perdió') }}</span>
                <span v-else class="pastilla">{{ $t('Sin resultado') }}</span>
              </template>
              <span v-if="r.resultados?.[k]?.puntos" class="pastilla">{{ $t('Puntos') }}: {{ r.resultados[k].puntos }}</span>
            </li>
          </ul>
          <p v-if="r.notas" class="mt-2 text-sm text-tenue break-words">{{ r.notas }}</p>
        </div>
      </article>

      <article class="caja">
        <h2 class="text-lg font-bold">{{ $t('Quién ha jugado') }}</h2>
        <ul class="mt-3 pila">
          <li v-for="p in usuarios" :key="'u-' + p.direccion" class="flex flex-wrap items-center gap-2 border-t border-borde pt-2">
            <AvatarUsuario :direccion="p.direccion" tamano="size-8" letra="text-xs" />
            <span class="min-w-0 flex-1 text-sm text-texto break-words">
              {{ jugadorDe(p.direccion)?.nombre || p.direccion }} <span class="block text-xs text-tenue">{{ p.direccion }}</span>
            </span>
          </li>
          <li v-for="p in externos" :key="'e-' + p.nombre" class="flex flex-wrap items-center gap-2 border-t border-borde pt-2">
            <span class="pastilla">{{ p.nombre }}</span>
            <span class="text-xs text-tenue">{{ $t('Sin cuenta de Playgamic') }}</span>
          </li>
        </ul>
        <p v-if="jugada.autor" class="mt-3 text-xs text-tenue">
          {{ $t('Registrada por') }}
          <RouterLink :to="rutaPerfil(jugada.autor)" class="boton-enlace">{{ jugadorDe(jugada.autor)?.nombre || jugada.autor }}</RouterLink>
        </p>
      </article>

      <div class="flex flex-wrap gap-3">
        <RouterLink :to="rutaHistorialDeJugador(direccion)" class="boton-suave">{{ $t('Volver al historial') }}</RouterLink>
        <RouterLink v-if="esYo" :to="{ path: '/historial/nueva', query: { id: jugada.id } }" class="boton-principal">
          <i class="fa-solid fa-pen" aria-hidden="true"></i> {{ $t('Editar') }}
        </RouterLink>
        <button v-if="esYo" type="button" class="boton-peligro" @click="eliminar">
          <i class="fa-solid fa-trash" aria-hidden="true"></i> {{ $t('Eliminar') }}
        </button>
      </div>
      <ChatSesion v-if="jugada" :jugada="jugada" />
      <p v-if="error" class="text-sm text-peligro">{{ error }}</p>
    </template>
  </section>
</template>
