<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { cargarJugador, jugadorDe, rutaPerfil, rutaMensaje } from '../jugadores.js'
import { rs } from '../rs.js'
import { siguiendo, sigo, cargarSiguiendo, alternarSeguir, leerSiguiendo, leerSeguidores } from '../siguiendo.js'
import { configurado } from '../rs.js'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import BotonCompartir from '../componentes/BotonCompartir.vue'
import PartidasJugador from '../componentes/PartidasJugador.vue'
import HistorialJugadas from '../componentes/HistorialJugadas.vue'
import EstadisticasJugador from '../componentes/EstadisticasJugador.vue'
import { claseFondoPerfil, claseDibujoPerfil } from '../avatares.js'
import { leerPublicoJson, leerJuegos, guardarJuegos as guardarJuegosNube, RUTA_JUEGOS } from '../publico.js'

const { t } = useI18n()
const ruta = useRoute()
const direccion = computed(() => `${String(ruta.params.usuario || '').trim()}@${String(ruta.params.host || '').trim()}`.toLowerCase())
const conectado = computed(() => configurado())
const miDireccion = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const esYo = computed(() => direccion.value === miDireccion.value)
const siguiendoA = computed(() => sigo(direccion.value))
const j = computed(() => jugadorDe(direccion.value))

const cargando = ref(true)
const errorSeguir = ref('')
const listas = ref({ tengo: [], quieroJugar: [], noQuieroJugar: [] })
const misJuegos = reactive({ tengo: [], quieroJugar: [], noQuieroJugar: [] })
const juegosError = ref('')
const sigueA = ref([])
const leSiguen = ref([])
const enComun = ref([])
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const meSigue = computed(() => Boolean(mi.value) && sigueA.value.some((x) => x.direccion === mi.value))
const leSigo = computed(() => Boolean(mi.value) && sigo(direccion.value))
const relacion = computed(() => {
  if (!conectado.value || esYo.value) return ''
  if (leSigo.value && meSigue.value) return t('Sois amigos')
  if (meSigue.value) return t('Te sigue')
  if (leSigo.value) return t('Le sigues')
  return ''
})
const relacionEsAmigos = computed(() => conectado.value && !esYo.value && leSigo.value && meSigue.value)
const amistadesPerfil = computed(() => {
  const sigueSet = new Set(sigueA.value.map((x) => x.direccion))
  return leSiguen.value.filter((x) => sigueSet.has(x.direccion))
})
const amistadesPerfilOtros = computed(() => amistadesPerfil.value.filter((x) => x.direccion !== mi.value))
const amistadesPerfilSet = computed(() => new Set(amistadesPerfil.value.map((x) => x.direccion)))
const enComunSinAmistades = computed(() => enComun.value.filter((x) => !amistadesPerfilSet.value.has(x.direccion) && x.direccion !== mi.value))
const sigueSinAmistades = computed(() => sigueA.value.filter((x) => !amistadesPerfilSet.value.has(x.direccion) && x.direccion !== mi.value))
const leSiguenSinAmistades = computed(() => leSiguen.value.filter((x) => !amistadesPerfilSet.value.has(x.direccion) && x.direccion !== mi.value))

function limpiarLista(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((x) => x && typeof x.nombre === 'string' && x.nombre)
    .map((x) => ({ id: Number(x.id) || 0, nombre: String(x.nombre) }))
}

function limpiarMia(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((x) => x && Number.isFinite(Number(x.id)) && Number(x.id) > 0 && typeof x.nombre === 'string' && x.nombre)
    .map((x) => ({ id: Number(x.id), nombre: String(x.nombre), prioridad: Number(x.prioridad) || 0 }))
}

const tengoEnMi = (id) => misJuegos.tengo.some((x) => x.id === Number(id))
const quieroEnMi = (id) => misJuegos.quieroJugar.some((x) => x.id === Number(id))
const noQuieroEnMi = (id) => misJuegos.noQuieroJugar.some((x) => x.id === Number(id))

async function guardarMisJuegos() {
  try {
    await guardarJuegosNube({
      v: 1,
      tengo: misJuegos.tengo,
      quieroJugar: misJuegos.quieroJugar,
      noQuieroJugar: misJuegos.noQuieroJugar,
      actualizado: new Date().toISOString(),
    })
    juegosError.value = ''
  } catch (e) {
    juegosError.value = e.message || t('No se ha podido guardar.')
  }
}

async function alternarMia(lista, juego) {
  const id = Number(juego && juego.id)
  if (!id || !juego || !juego.nombre) return
  const arr = misJuegos[lista]
  const i = arr.findIndex((x) => x.id === id)
  if (i >= 0) arr.splice(i, 1)
  else arr.push({ id, nombre: String(juego.nombre), prioridad: 0 })
  await guardarMisJuegos()
}

async function cargar() {
  cargando.value = true
  listas.value = { tengo: [], quieroJugar: [], noQuieroJugar: [] }
  const d = direccion.value
  if (!/^[^@\s]+@[^@\s]+$/.test(d)) {
    cargando.value = false
    return
  }
  await cargarJugador(d)
  if (conectado.value) await cargarSiguiendo()
  const [sig, seg] = await Promise.all([
    leerSiguiendo(d).catch(() => []),
    leerSeguidores(d).catch(() => []),
  ])
  sigueA.value = sig
  leSiguen.value = seg
  if (conectado.value) {
    const misSeguidos = new Set(siguiendo.map((x) => x.direccion))
    enComun.value = sig.filter((x) => misSeguidos.has(x.direccion))
  } else {
    enComun.value = []
  }
  const gente = [...new Set([...sig.map((x) => x.direccion), ...seg.map((x) => x.direccion)])]
  await Promise.all(gente.map((x) => cargarJugador(x).catch(() => {})))
  const doc = await leerPublicoJson(d, RUTA_JUEGOS)
  if (doc && typeof doc === 'object') {
    listas.value = {
      tengo: limpiarLista(doc.tengo),
      quieroJugar: limpiarLista(doc.quieroJugar),
      noQuieroJugar: limpiarLista(doc.noQuieroJugar),
    }
  }
  if (conectado.value && !esYo.value) {
    try {
      const mios = await leerJuegos()
      misJuegos.tengo = limpiarMia(mios && mios.tengo)
      misJuegos.quieroJugar = limpiarMia(mios && mios.quieroJugar)
      misJuegos.noQuieroJugar = limpiarMia(mios && mios.noQuieroJugar)
    } catch (e) { /* sin lista propia */ }
  }
  cargando.value = false
}

async function alternar() {
  errorSeguir.value = ''
  try {
    await alternarSeguir(direccion.value, j.value?.nombre || '')
  } catch (e) {
    errorSeguir.value = t('jugador.errorGuardar', { mensaje: e.message || t('error desconocido') })
  }
}

onMounted(cargar)
watch(() => [ruta.params.host, ruta.params.usuario], cargar)
</script>

<template>
  <section class="pila-ancha">
    <template v-if="cargando">
      <span class="sr-only">{{ $t('Cargando…') }}</span>
      <article class="caja" aria-busy="true">
        <div class="flex flex-wrap items-center gap-4">
          <div class="esqueleto size-20 shrink-0 rounded-full"></div>
          <div class="min-w-0 flex-1">
            <div class="esqueleto h-6 w-40 max-w-full"></div>
            <div class="esqueleto mt-2 h-4 w-28"></div>
            <div class="esqueleto mt-2 h-3 w-56 max-w-full"></div>
          </div>
        </div>
        <div class="esqueleto mt-4 h-9 w-56 max-w-full"></div>
        <div class="mt-4 flex flex-wrap gap-2">
          <div class="esqueleto h-8 w-24"></div>
          <div class="esqueleto h-8 w-36"></div>
        </div>
      </article>
      <article class="caja" aria-hidden="true">
        <div class="esqueleto h-6 w-44"></div>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <div v-for="n in 5" :key="'tj' + n" class="esqueleto h-5 w-20 rounded-full"></div>
        </div>
      </article>
      <article class="caja" aria-hidden="true">
        <div class="esqueleto h-6 w-56 max-w-full"></div>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <div v-for="n in 4" :key="'qj' + n" class="esqueleto h-5 w-20 rounded-full"></div>
        </div>
      </article>
    </template>

    <template v-else-if="j && j.existe">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div v-if="esYo" class="flex flex-wrap items-center gap-2">
          <span class="pastilla pastilla-bien">{{ $t('Tu perfil público') }}</span>
        </div>
        <div class="flex flex-wrap items-center gap-2" :class="{ 'ml-auto': !esYo }">
          <RouterLink v-if="esYo" to="/perfil" class="boton-suave px-3 py-1.5 text-xs">
            {{ $t('Editar mi perfil') }}
          </RouterLink>
          <BotonCompartir
            :ruta="rutaPerfil(direccion)"
            :titulo="esYo ? $t('Mi perfil en Playgamic') : $t('Perfil de {nombre} en Playgamic', { nombre: j.nombre || direccion })"
            :texto="esYo ? $t('Mira mi perfil en Playgamic') : $t('Mira el perfil de {nombre} en Playgamic', { nombre: j.nombre || direccion })"
          />
        </div>
      </div>
      <article
        class="caja tarjeta-perfil overflow-hidden"
        :class="[claseFondoPerfil(j.fondoPerfil), claseDibujoPerfil(j.fondoImagen)]"
      >
        <div class="relative z-10">
          <div class="flex flex-wrap items-center gap-4">
            <AvatarUsuario
              :direccion="direccion"
              tamano="size-20"
              letra="text-2xl"
              :enlace="false"
              class="rounded-full ring-4 ring-superficie"
            />
            <div class="min-w-0 pb-1">
              <h1 class="text-xl font-bold break-words">{{ j.nombre }}</h1>
              <p v-if="j.ciudad" class="text-sm text-tenue">{{ j.ciudad }}</p>
              <p class="mono mt-1 text-xs text-tenue break-all">{{ direccion }}</p>
            </div>
          </div>

        </div>
      </article>

      <article v-if="!esYo" class="caja">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-lg font-bold">{{ $t('Comunidad') }}</h2>
          <span
            v-if="relacion"
            class="pastilla ml-auto"
            :class="{ 'pastilla-bien': relacionEsAmigos }"
          >{{ relacion }}</span>
        </div>
        <div v-if="conectado && !esYo" class="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            class="boton-suave px-3 py-1.5 text-sm"
            :class="{ 'boton-activo': siguiendoA }"
            :aria-pressed="siguiendoA"
            @click="alternar"
          >{{ siguiendoA ? $t('Siguiendo ✓') : $t('Seguir') }}</button>
          <RouterLink :to="rutaMensaje(direccion)" class="boton-principal px-3 py-1.5 text-sm"><i class="fa-solid fa-comments" aria-hidden="true"></i> {{ $t('Chat') }}</RouterLink>
        </div>
        <p v-if="errorSeguir" class="mt-2 text-sm text-peligro">{{ errorSeguir }}</p>
        <div v-if="conectado" class="mt-3">
          <h3 class="text-sm font-semibold text-texto">{{ $t('En común: a quién seguís los dos') }} ({{ enComunSinAmistades.length }})</h3>
          <p v-if="!enComunSinAmistades.length" class="ayuda mt-1">{{ $t('No seguís a nadie en común todavía.') }}</p>
          <div v-else class="mt-1.5 flex flex-wrap gap-1.5">
            <RouterLink
              v-for="x in enComunSinAmistades"
              :key="'c-' + x.direccion"
              :to="rutaPerfil(x.direccion)"
              class="pastilla inline-flex items-center gap-1.5 hover:border-acento"
            >
              <AvatarUsuario :direccion="x.direccion" tamano="size-5" letra="text-[0.6rem]" :enlace="false" />
              {{ jugadorDe(x.direccion)?.nombre || x.alias || x.direccion.split('@')[0] }}
            </RouterLink>
          </div>
        </div>
        <div class="mt-4">
          <h3 class="text-sm font-semibold text-texto">{{ $t('Amistades') }} ({{ amistadesPerfilOtros.length }})</h3>
          <p v-if="!amistadesPerfilOtros.length" class="ayuda mt-1">
            {{ relacionEsAmigos ? $t('No tiene otras amistades mutuas aparte de ti.') : $t('No tiene amistades mutuas todavía.') }}
          </p>
          <div v-else class="mt-1.5 flex flex-wrap gap-1.5">
            <RouterLink
              v-for="x in amistadesPerfilOtros"
              :key="'a-' + x.direccion"
              :to="rutaPerfil(x.direccion)"
              class="pastilla inline-flex items-center gap-1.5 hover:border-acento"
            >
              <AvatarUsuario :direccion="x.direccion" tamano="size-5" letra="text-[0.6rem]" :enlace="false" />
              {{ jugadorDe(x.direccion)?.nombre || x.alias || x.direccion.split('@')[0] }}
            </RouterLink>
          </div>
        </div>
        <div class="mt-4">
          <h3 class="text-sm font-semibold text-texto">{{ $t('A quién sigue') }} ({{ sigueSinAmistades.length }})</h3>
          <p v-if="!sigueSinAmistades.length" class="ayuda mt-1">{{ $t('No sigue a nadie más.') }}</p>
          <div v-else class="mt-1.5 flex flex-wrap gap-1.5">
            <RouterLink
              v-for="x in sigueSinAmistades"
              :key="'s-' + x.direccion"
              :to="rutaPerfil(x.direccion)"
              class="pastilla inline-flex items-center gap-1.5 hover:border-acento"
            >
              <AvatarUsuario :direccion="x.direccion" tamano="size-5" letra="text-[0.6rem]" :enlace="false" />
              {{ jugadorDe(x.direccion)?.nombre || x.alias || x.direccion.split('@')[0] }}
            </RouterLink>
          </div>
        </div>
        <div class="mt-4">
          <h3 class="text-sm font-semibold text-texto">{{ $t('Quién le sigue') }} ({{ leSiguenSinAmistades.length }})</h3>
          <p v-if="!leSiguenSinAmistades.length" class="ayuda mt-1">{{ $t('Nadie más le sigue.') }}</p>
          <div v-else class="mt-1.5 flex flex-wrap gap-1.5">
            <RouterLink
              v-for="x in leSiguenSinAmistades"
              :key="'f-' + x.direccion"
              :to="rutaPerfil(x.direccion)"
              class="pastilla inline-flex items-center gap-1.5 hover:border-acento"
            >
              <AvatarUsuario :direccion="x.direccion" tamano="size-5" letra="text-[0.6rem]" :enlace="false" />
              {{ jugadorDe(x.direccion)?.nombre || x.alias || x.direccion.split('@')[0] }}
            </RouterLink>
          </div>
        </div>
      </article>

      <EstadisticasJugador :direccion="direccion" :propio="esYo" />

      <article class="caja">
        <h2 class="text-lg font-bold">{{ $t('Juegos que tiene') }} ({{ listas.tengo.length }})</h2>
        <p v-if="!listas.tengo.length" class="ayuda">{{ $t('No ha publicado juegos que tenga.') }}</p>
        <div v-else class="mt-3 flex h-44 flex-wrap content-start gap-1.5 overflow-y-auto pr-1">
          <span v-for="x in listas.tengo" :key="'t' + x.id" class="pastilla inline-flex items-center gap-1.5">
            {{ x.nombre }}
            <template v-if="conectado && !esYo && x.id">
              <button
                type="button"
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-base leading-none"
                :class="tengoEnMi(x.id) ? 'text-peligro' : 'text-tenue'"
                :aria-label="tengoEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ Lo tengo')"
                :title="tengoEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ Lo tengo')"
                @click="alternarMia('tengo', x)"
              ><i :class="tengoEnMi(x.id) ? 'fa-solid fa-minus' : 'fa-solid fa-plus'" aria-hidden="true"></i></button>
              <button
                type="button"
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-base leading-none"
                :class="quieroEnMi(x.id) ? 'text-acento' : 'text-tenue'"
                :aria-label="quieroEnMi(x.id) ? $t('Está en quiero jugar (pulsa para quitarlo)') : $t('Poner también en quiero jugar')"
                :title="quieroEnMi(x.id) ? $t('Está en quiero jugar (pulsa para quitarlo)') : $t('Poner también en quiero jugar')"
                @click="alternarMia('quieroJugar', x)"
              >
                <i v-if="quieroEnMi(x.id)" class="fa-solid fa-star" aria-hidden="true"></i>
                <i v-else class="fa-regular fa-star" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-base leading-none"
                :class="noQuieroEnMi(x.id) ? 'text-peligro' : 'text-tenue'"
                :aria-label="noQuieroEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ No quiero')"
                :title="noQuieroEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ No quiero')"
                @click="alternarMia('noQuieroJugar', x)"
              ><i class="fa-solid fa-thumbs-down" aria-hidden="true"></i></button>
            </template>
          </span>
        </div>
        <p v-if="juegosError" class="mt-2 text-sm text-peligro">{{ juegosError }}</p>
      </article>

      <article class="caja">
        <h2 class="text-lg font-bold">{{ $t('Juegos a los que quiere jugar') }} ({{ listas.quieroJugar.length }})</h2>
        <p v-if="!listas.quieroJugar.length" class="ayuda">{{ $t('No ha publicado juegos a los que quiera jugar.') }}</p>
        <div v-else class="mt-3 flex h-44 flex-wrap content-start gap-1.5 overflow-y-auto pr-1">
          <span v-for="x in listas.quieroJugar" :key="'q' + x.id" class="pastilla inline-flex items-center gap-1.5">
            {{ x.nombre }}
            <template v-if="conectado && !esYo && x.id">
              <button
                type="button"
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-base leading-none"
                :class="tengoEnMi(x.id) ? 'text-peligro' : 'text-tenue'"
                :aria-label="tengoEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ Lo tengo')"
                :title="tengoEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ Lo tengo')"
                @click="alternarMia('tengo', x)"
              ><i :class="tengoEnMi(x.id) ? 'fa-solid fa-minus' : 'fa-solid fa-plus'" aria-hidden="true"></i></button>
              <button
                type="button"
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-base leading-none"
                :class="quieroEnMi(x.id) ? 'text-acento' : 'text-tenue'"
                :aria-label="quieroEnMi(x.id) ? $t('Está en quiero jugar (pulsa para quitarlo)') : $t('Poner también en quiero jugar')"
                :title="quieroEnMi(x.id) ? $t('Está en quiero jugar (pulsa para quitarlo)') : $t('Poner también en quiero jugar')"
                @click="alternarMia('quieroJugar', x)"
              >
                <i v-if="quieroEnMi(x.id)" class="fa-solid fa-star" aria-hidden="true"></i>
                <i v-else class="fa-regular fa-star" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-base leading-none"
                :class="noQuieroEnMi(x.id) ? 'text-peligro' : 'text-tenue'"
                :aria-label="noQuieroEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ No quiero')"
                :title="noQuieroEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ No quiero')"
                @click="alternarMia('noQuieroJugar', x)"
              ><i class="fa-solid fa-thumbs-down" aria-hidden="true"></i></button>
            </template>
          </span>
        </div>
      </article>

      <article v-if="listas.noQuieroJugar.length" class="caja">
        <h2 class="text-lg font-bold">{{ $t('Juegos que no quiere jugar') }} ({{ listas.noQuieroJugar.length }})</h2>
        <div class="mt-3 flex h-44 flex-wrap content-start gap-1.5 overflow-y-auto pr-1">
          <span v-for="x in listas.noQuieroJugar" :key="'n' + x.id" class="pastilla pastilla-mal inline-flex items-center gap-1.5">
            {{ x.nombre }}
            <template v-if="conectado && !esYo && x.id">
              <button
                type="button"
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-base leading-none"
                :class="tengoEnMi(x.id) ? 'text-peligro' : 'text-tenue'"
                :aria-label="tengoEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ Lo tengo')"
                :title="tengoEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ Lo tengo')"
                @click="alternarMia('tengo', x)"
              ><i :class="tengoEnMi(x.id) ? 'fa-solid fa-minus' : 'fa-solid fa-plus'" aria-hidden="true"></i></button>
              <button
                type="button"
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-base leading-none"
                :class="quieroEnMi(x.id) ? 'text-acento' : 'text-tenue'"
                :aria-label="quieroEnMi(x.id) ? $t('Está en quiero jugar (pulsa para quitarlo)') : $t('Poner también en quiero jugar')"
                :title="quieroEnMi(x.id) ? $t('Está en quiero jugar (pulsa para quitarlo)') : $t('Poner también en quiero jugar')"
                @click="alternarMia('quieroJugar', x)"
              >
                <i v-if="quieroEnMi(x.id)" class="fa-solid fa-star" aria-hidden="true"></i>
                <i v-else class="fa-regular fa-star" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie text-base leading-none"
                :class="noQuieroEnMi(x.id) ? 'text-peligro' : 'text-tenue'"
                :aria-label="noQuieroEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ No quiero')"
                :title="noQuieroEnMi(x.id) ? $t('perfil.ariaQuitar', { nombre: x.nombre }) : $t('+ No quiero')"
                @click="alternarMia('noQuieroJugar', x)"
              ><i class="fa-solid fa-thumbs-down" aria-hidden="true"></i></button>
            </template>
          </span>
        </div>
      </article>

      <PartidasJugador :direccion="direccion" />
      <HistorialJugadas :direccion="direccion" :propio="false" />
    </template>

    <section v-else class="caja text-center">
      <p class="text-sm text-tenue">{{ $t('Esa persona no tiene perfil público en Playgamic.') }}</p>
      <RouterLink to="/" class="boton-principal mt-3">{{ $t('Ver las partidas') }}</RouterLink>
    </section>
  </section>
</template>
