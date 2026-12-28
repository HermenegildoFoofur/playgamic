<script setup>
import iconoComunidad from '../assets/iconos/comunidad.svg?raw'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { rs, listar, leerJson } from '../rs.js'
import { siguiendo, sigo, cargarSiguiendo, alternarSeguir, leerSeguidores, leerSiguiendo } from '../siguiendo.js'
import { cargarJugador, jugadorDe, rutaPerfil, rutaMensaje } from '../jugadores.js'
import { leerPublicoJson, leerJuegos, RUTA_JUEGOS } from '../publico.js'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'
import { listarMisGrupos, crearGrupo } from '../grupos.js'
import {
  FONDOS_PERFIL, FONDOS_IMAGEN_PERFIL, FONDO_PERFIL_DEFECTO, FONDO_IMAGEN_DEFECTO,
  claseFondoPerfil, claseDibujoPerfil,
} from '../avatares.js'

const { t } = useI18n()
const router = useRouter()
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const cargando = ref(true)
const error = ref('')
const seguidores = ref([])
const cercanos = ref([])
const miCiudad = ref('')
const trabajando = ref('')
const sugeridos = ref([])
const cargandoSugeridos = ref(false)
const slideRef = ref(null)
const puedeIzq = ref(false)
const puedeDer = ref(false)
const grupos = ref([])
const cargandoGrupos = ref(false)
const crearAbierto = ref(false)
const nuevoGrupoNombre = ref('')
const descripcionGrupo = ref('')
const fondoGrupo = ref(FONDO_PERFIL_DEFECTO)
const fondoImagenGrupo = ref(FONDO_IMAGEN_DEFECTO)
const iconoGrupo = ref('')
const invitadosGrupo = ref([])
const busquedaInvitados = ref('')
const dirInvitado = ref('')
const creandoGrupo = ref(false)
const errorGrupo = ref('')
const ICONOS_GRUPO = ['👥', '🎲', '🃏', '🎯', '🏰', '🐉', '🎭', '🧩', '♟️', '🎨', '🍕', '🎉']

// Gente que sigo y mis seguidores, para buscarlos al invitar.
const conocidas = computed(() => {
  const map = new Map()
  for (const x of [...siguiendo, ...seguidores.value]) {
    const d = String(x.direccion || '').toLowerCase()
    if (!d || d === mi.value) continue
    if (!map.has(d)) map.set(d, { direccion: d, nombre: jugadorDe(d)?.nombre || x.alias || d.split('@')[0] })
  }
  return [...map.values()].sort((a, b) => a.nombre.localeCompare(b.nombre))
})

const resultadosInvitados = computed(() => {
  const q = String(busquedaInvitados.value || '').trim().toLowerCase()
  const ya = new Set(invitadosGrupo.value)
  return conocidas.value
    .filter((p) => !ya.has(p.direccion))
    .filter((p) => !q || p.nombre.toLowerCase().includes(q) || p.direccion.includes(q))
    .slice(0, 12)
})

function anadirInvitado(direccion) {
  const d = String(direccion || '').trim().toLowerCase()
  if (!/^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(d)) {
    errorGrupo.value = t('Escribe la dirección como usuario@servidor.')
    return
  }
  if (d === mi.value) return
  if (!invitadosGrupo.value.includes(d)) invitadosGrupo.value = [...invitadosGrupo.value, d]
  errorGrupo.value = ''
  dirInvitado.value = ''
  busquedaInvitados.value = ''
}

function quitarInvitado(d) {
  invitadosGrupo.value = invitadosGrupo.value.filter((x) => x !== d)
}

async function cargarGrupos() {
  cargandoGrupos.value = true
  try {
    grupos.value = await listarMisGrupos()
  } catch (e) {
    grupos.value = []
  } finally {
    cargandoGrupos.value = false
  }
}

async function crearGrupoNuevo() {
  errorGrupo.value = ''
  const nombre = nuevoGrupoNombre.value.trim()
  if (!nombre) return
  creandoGrupo.value = true
  try {
    const doc = await crearGrupo(nombre, invitadosGrupo.value, {
      descripcion: descripcionGrupo.value,
      fondo: fondoGrupo.value,
      fondoImagen: fondoImagenGrupo.value,
      icono: iconoGrupo.value,
    })
    nuevoGrupoNombre.value = ''
    descripcionGrupo.value = ''
    fondoGrupo.value = FONDO_PERFIL_DEFECTO
    fondoImagenGrupo.value = FONDO_IMAGEN_DEFECTO
    iconoGrupo.value = ''
    invitadosGrupo.value = []
    busquedaInvitados.value = ''
    dirInvitado.value = ''
    crearAbierto.value = false
    await cargarGrupos()
    router.push(`/grupo/${doc.id}`)
  } catch (e) {
    errorGrupo.value = e.message || t('No se ha podido crear el grupo.')
  } finally {
    creandoGrupo.value = false
  }
}

const amigos = computed(() => seguidores.value.filter((s) => sigo(s.direccion)))
const amigosSet = computed(() => new Set(amigos.value.map((x) => x.direccion)))
const seguidoresNoAmigos = computed(() => seguidores.value.filter((s) => !sigo(s.direccion)))
const listaSiguiendo = computed(() =>
  siguiendo
    .filter((x) => !amigosSet.value.has(x.direccion))
    .map((x) => ({
      direccion: x.direccion,
      nombre: jugadorDe(x.direccion)?.nombre || x.alias || x.direccion.split('@')[0],
      ciudad: jugadorDe(x.direccion)?.ciudad || '',
    }))
)

function normalizarCiudad(c) {
  return String(c || '').trim().toLowerCase()
}

async function cargarCercanos() {
  const ya = new Set([
    mi.value,
    ...siguiendo.map((x) => x.direccion),
    ...seguidores.value.map((x) => x.direccion),
  ])
  const usuarios = []
  try {
    const items = await listar('servidor', 'playgamic/usuarios')
    const nombres = Object.keys(items || {}).filter((n) => n.endsWith('.json')).slice(0, 80)
    for (const nombre of nombres) {
      try {
        const { documento } = await leerJson('servidor', `playgamic/usuarios/${nombre}`)
        const d = String(documento?.direccion || documento?.usuario || '').toLowerCase()
        if (d && !ya.has(d)) { ya.add(d); usuarios.push(d) }
      } catch (e) { /* usuario ilegible */ }
    }
  } catch (e) { /* sin índice de usuarios */ }

  const muestra = usuarios.slice(0, 40)
  await Promise.all(muestra.map((d) => cargarJugador(d).catch(() => {})))
  const ciudadMia = normalizarCiudad(miCiudad.value)
  const lista = muestra.map((d) => {
    const j = jugadorDe(d) || {}
    const ciudad = String(j.ciudad || '')
    return {
      direccion: d,
      nombre: j.nombre || d.split('@')[0],
      ciudad,
      misma: Boolean(ciudadMia && normalizarCiudad(ciudad) === ciudadMia),
    }
  })
  lista.sort((a, b) => Number(b.misma) - Number(a.misma) || a.nombre.localeCompare(b.nombre))
  cercanos.value = lista
}

function actualizarFlechas() {
  const el = slideRef.value
  if (!el) {
    puedeIzq.value = false
    puedeDer.value = false
    return
  }
  puedeIzq.value = el.scrollLeft > 2
  puedeDer.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
}

function moverSlide(dir) {
  const el = slideRef.value
  if (!el) return
  const primera = el.querySelector(':scope > div')
  const ancho = (primera && primera.getBoundingClientRect().width) || 280
  el.scrollBy({ left: dir * (ancho + 16), behavior: 'smooth' })
}

function indiceJuegos(lista) {
  const mapa = new Map()
  const items = Array.isArray(lista) ? lista : []
  items.forEach((j, i) => {
    const id = Number(j?.id)
    if (Number.isFinite(id) && id > 0 && !mapa.has(id)) mapa.set(id, i)
  })
  return mapa
}

async function cargarSugeridos() {
  cargandoSugeridos.value = true
  try {
    const excluidos = new Set([
      mi.value,
      ...siguiendo.map((x) => x.direccion),
      ...seguidores.value.map((x) => x.direccion),
    ])
    const misAmigos = new Set(amigos.value.map((x) => x.direccion))
    const yoFollowing = new Set(siguiendo.map((x) => x.direccion))
    let juegosMios = []
    try { juegosMios = (await leerJuegos())?.quieroJugar || [] } catch (e) { /* sin lista */ }
    const misQuiero = indiceJuegos(juegosMios)
    const candidatos = cercanos.value.filter((c) => !excluidos.has(c.direccion))
    const lista = []
    await Promise.all(candidatos.map(async (c) => {
      const d = c.direccion
      try {
        const [docJuegos, sig, seg] = await Promise.all([
          leerPublicoJson(d, RUTA_JUEGOS),
          leerSiguiendo(d),
          leerSeguidores(d),
        ])
        const suQuiero = indiceJuegos(docJuegos?.quieroJugar)
        const comunes = []
        for (const [id, iYo] of misQuiero.entries()) {
          if (!suQuiero.has(id)) continue
          const item = juegosMios.find((j) => Number(j.id) === id)
          comunes.push({ id, nombre: item?.nombre || `#${id}`, yo: iYo, tu: suQuiero.get(id) })
        }
        comunes.sort((a, b) => (a.yo + a.tu) - (b.yo + b.tu))
        const puestosAltos = comunes.filter((g) => g.yo < 5 && g.tu < 5).length
        const suSig = new Set(sig.map((x) => x.direccion))
        const suSeg = new Set(seg.map((x) => x.direccion))
        const amigosComunes = [...suSeg].filter((x) => suSig.has(x) && misAmigos.has(x) && x !== mi.value)
        const siguiendoComun = [...suSig].filter((x) => yoFollowing.has(x) && x !== mi.value)
        const viveCerca = Boolean(c.misma)
        if (!comunes.length && !amigosComunes.length && !siguiendoComun.length && !viveCerca) return
        const bonus = comunes.reduce((n, g) => n + Math.max(0, 10 - g.yo) + Math.max(0, 10 - g.tu), 0)
        const puntuacion = comunes.length * 20 + bonus + amigosComunes.length * 12 + siguiendoComun.length * 5 + (viveCerca ? 8 : 0)
        lista.push({
          direccion: d,
          nombre: c.nombre || jugadorDe(d)?.nombre || d.split('@')[0],
          ciudad: c.ciudad || '',
          comunes: comunes.slice(0, 5),
          totalComunes: comunes.length,
          puestosAltos,
          amigosComunes: amigosComunes.slice(0, 4),
          totalAmigosComunes: amigosComunes.length,
          siguiendoComun: siguiendoComun.slice(0, 4),
          totalSiguiendoComun: siguiendoComun.length,
          viveCerca,
          puntuacion,
        })
      } catch (e) { /* candidato ilegible */ }
    }))
    lista.sort((a, b) => b.puntuacion - a.puntuacion || a.nombre.localeCompare(b.nombre))
    sugeridos.value = lista.slice(0, 12)
  } finally {
    cargandoSugeridos.value = false
    await nextTick()
    actualizarFlechas()
  }
}

function nombreDe(direccion) {
  return jugadorDe(direccion)?.nombre || String(direccion || '').split('@')[0]
}

async function cargar() {
  cargando.value = true
  error.value = ''
  try {
    await cargarSiguiendo()
    const tarjeta = await leerPublicoJson(mi.value, 'public/playgamic/jugador.json').catch(() => null)
    miCiudad.value = String(tarjeta?.ciudad || '').trim()
    seguidores.value = await leerSeguidores(mi.value).catch(() => [])
    const direcciones = [...new Set([
      ...siguiendo.map((x) => x.direccion),
      ...seguidores.value.map((x) => x.direccion),
    ])]
    await Promise.all(direcciones.map((d) => cargarJugador(d).catch(() => {})))
    await cargarCercanos()
    cargarGrupos()
    cargarSugeridos()
  } catch (e) {
    error.value = e.message || t('No se ha podido cargar la comunidad.')
  } finally {
    cargando.value = false
  }
}

async function seguirA(direccion, alias = '') {
  trabajando.value = direccion
  error.value = ''
  try {
    await alternarSeguir(direccion, alias)
    if (sigo(direccion)) {
      sugeridos.value = sugeridos.value.filter((x) => x.direccion !== direccion)
      await nextTick()
      actualizarFlechas()
    }
  } catch (e) {
    error.value = e.message || t('No se ha podido guardar.')
  } finally {
    trabajando.value = ''
  }
}

watch(sugeridos, async () => {
  await nextTick()
  actualizarFlechas()
})

onMounted(() => {
  cargar()
  window.addEventListener('resize', actualizarFlechas)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', actualizarFlechas)
})
</script>

<template>
  <section class="pila-ancha">
    <div class="caja tarjeta-perfil fondo-perfil-bosque dibujo-perfil-meeples tarjeta-comunidad">
      <h1 class="flex items-center gap-2 text-xl font-bold">
        <span class="icono-titulo-seccion" v-html="iconoComunidad"></span>
        {{ $t('Comunidad') }}
      </h1>
      <p class="ayuda mt-1">{{ $t('Gente a la que sigues, quien te sigue y otras personas cerca de ti.') }}</p>
    </div>

    <div v-if="cargando" class="caja" aria-busy="true">
      <span class="sr-only">{{ $t('Cargando comunidad…') }}</span>
      <div class="esqueleto h-5 w-32"></div>
      <div class="mt-3 flex items-center gap-3">
        <div class="esqueleto size-10 rounded-full"></div>
        <div class="esqueleto h-4 w-40"></div>
      </div>
      <div class="mt-2 flex items-center gap-3">
        <div class="esqueleto size-10 rounded-full"></div>
        <div class="esqueleto h-4 w-32"></div>
      </div>
    </div>

    <template v-else>
      <p v-if="error" class="caja text-sm text-peligro">{{ error }}</p>

      <div class="caja">
        <h2 class="text-lg font-bold">{{ $t('Amistades') }} <span class="text-sm font-normal text-tenue">({{ amigos.length }})</span></h2>
        <p class="ayuda mt-1">{{ $t('Personas a las que seguís las dos.') }}</p>
        <p v-if="!amigos.length" class="mt-2 text-sm text-tenue">
          {{ $t('Todavía no hay amistades mutuas. Cuando alguien a quien sigues también te siga, aparecerá aquí.') }}
        </p>
        <ul v-else class="mt-3 grid gap-2">
          <li v-for="s in amigos" :key="s.direccion" class="persona-fila">
            <RouterLink :to="rutaPerfil(s.direccion)" class="persona-info">
              <AvatarUsuario :direccion="s.direccion" tamano="size-9" letra="text-xs" :enlace="false" />
              <span class="min-w-0">
                <span class="persona-nombre">{{ jugadorDe(s.direccion)?.nombre || s.alias || s.direccion.split('@')[0] }}</span>
                <span class="persona-sub">{{ jugadorDe(s.direccion)?.ciudad || s.direccion }}</span>
              </span>
            </RouterLink>
            <div class="persona-acciones">
            <RouterLink :to="rutaMensaje(s.direccion)" class="pastilla inline-flex items-center gap-1.5 hover:border-acento"><i class="fa-solid fa-comments" aria-hidden="true"></i> {{ $t('Chat') }}</RouterLink>
            <button
              type="button"
              class="boton-peligro px-2.5 py-1 text-xs"
              :disabled="trabajando === s.direccion"
              @click="seguirA(s.direccion)"
            >{{ $t('Dejar de seguir') }}</button>
            </div>
          </li>
        </ul>
      </div>

      <div class="caja">
        <h2 class="text-lg font-bold">{{ $t('A quién sigo') }} <span class="text-sm font-normal text-tenue">({{ listaSiguiendo.length }})</span></h2>
        <p v-if="!listaSiguiendo.length" class="mt-2 text-sm text-tenue">
          {{ $t('Todavía no sigues a nadie. Entra en el perfil de alguien y pulsa «Seguir».') }}
        </p>
        <ul v-else class="mt-3 grid gap-2">
          <li v-for="s in listaSiguiendo" :key="s.direccion" class="persona-fila">
            <RouterLink :to="rutaPerfil(s.direccion)" class="persona-info">
              <AvatarUsuario :direccion="s.direccion" tamano="size-9" letra="text-xs" :enlace="false" />
              <span class="min-w-0">
                <span class="persona-nombre">{{ s.nombre }}</span>
                <span class="persona-sub">{{ s.ciudad || s.direccion }}</span>
              </span>
            </RouterLink>
            <div class="persona-acciones">
            <RouterLink :to="rutaMensaje(s.direccion)" class="pastilla inline-flex items-center gap-1.5 hover:border-acento"><i class="fa-solid fa-comments" aria-hidden="true"></i> {{ $t('Chat') }}</RouterLink>
            <button
              type="button"
              class="boton-peligro px-2.5 py-1 text-xs"
              :disabled="trabajando === s.direccion"
              @click="seguirA(s.direccion)"
            >{{ $t('Dejar de seguir') }}</button>
            </div>
          </li>
        </ul>
      </div>

      <div class="caja">
        <h2 class="text-lg font-bold">{{ $t('Quién me sigue') }} <span class="text-sm font-normal text-tenue">({{ seguidoresNoAmigos.length }})</span></h2>
        <p v-if="!seguidoresNoAmigos.length" class="mt-2 text-sm text-tenue">
          {{ $t('Nadie te sigue todavía.') }}
        </p>
        <ul v-else class="mt-3 grid gap-2">
          <li v-for="s in seguidoresNoAmigos" :key="s.direccion" class="persona-fila">
            <RouterLink :to="rutaPerfil(s.direccion)" class="persona-info">
              <AvatarUsuario :direccion="s.direccion" tamano="size-9" letra="text-xs" :enlace="false" />
              <span class="min-w-0">
                <span class="persona-nombre">{{ jugadorDe(s.direccion)?.nombre || s.alias || s.direccion.split('@')[0] }}</span>
                <span class="persona-sub">{{ jugadorDe(s.direccion)?.ciudad || s.direccion }}</span>
              </span>
            </RouterLink>
            <div class="persona-acciones">
            <button
              type="button"
              class="px-2.5 py-1 text-xs"
              :class="sigo(s.direccion) ? 'boton-suave' : 'boton-principal'"
              :disabled="trabajando === s.direccion"
              @click="seguirA(s.direccion, jugadorDe(s.direccion)?.nombre || s.alias || '')"
            >{{ sigo(s.direccion) ? $t('Siguiendo ✓') : $t('Seguir') }}</button>
            </div>
          </li>
        </ul>
      </div>

      <div class="caja">
        <h2 class="text-lg font-bold">{{ $t('Otras personas cerca de ti') }}</h2>
        <p v-if="miCiudad" class="ayuda mt-1">{{ $t('social.tuCiudad', { ciudad: miCiudad }) }}</p>
        <p v-else class="ayuda mt-1">
          <RouterLink to="/perfil" class="boton-enlace">{{ $t('Añade tu ciudad en Tu Perfil') }}</RouterLink> {{ $t('para ordenarlas por cercanía.') }}
        </p>
        <p v-if="!cercanos.length" class="mt-2 text-sm text-tenue">
          {{ $t('No hay más personas por aquí todavía.') }}
        </p>
        <ul v-else class="mt-3 grid gap-2">
          <li v-for="s in cercanos" :key="s.direccion" class="persona-fila">
            <RouterLink :to="rutaPerfil(s.direccion)" class="persona-info">
              <AvatarUsuario :direccion="s.direccion" tamano="size-9" letra="text-xs" :enlace="false" />
              <span class="min-w-0">
                <span class="persona-nombre">{{ s.nombre }}</span>
                <span class="persona-sub">{{ s.ciudad || $t('Sin ciudad') }}</span>
              </span>
            </RouterLink>
            <div class="persona-acciones">
            <span v-if="s.misma" class="pastilla shrink-0">{{ $t('Cerca de ti') }}</span>
            <button
              type="button"
              class="boton-principal px-2.5 py-1 text-xs"
              :disabled="trabajando === s.direccion"
              @click="seguirA(s.direccion, s.nombre)"
            >{{ $t('Seguir') }}</button>
            </div>
          </li>
        </ul>
      </div>

      <section class="pila">
        <h2 class="text-lg font-bold">{{ $t('Sugeridos para ti') }}</h2>
        <p class="ayuda mt-1">{{ $t('Gente con la que compartes juegos por jugar, amistades o personas a las que seguís en común.') }}</p>
        <p v-if="cargandoSugeridos" class="mt-2 text-sm text-tenue">{{ $t('Buscando personas sugeridas…') }}</p>
        <p v-else-if="!sugeridos.length" class="mt-2 text-sm text-tenue">{{ $t('No hay sugerencias por ahora.') }}</p>
        <div v-else class="slide-marco -mx-4 mt-3">
          <div ref="slideRef" class="slide-x slide-centrado flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2" @scroll="actualizarFlechas">
            <div v-for="s in sugeridos" :key="s.direccion" class="tarjeta-slide flex shrink-0">
              <article class="caja tarjeta-partida flex h-full w-full flex-col">
                <div class="flex items-start gap-3">
                  <RouterLink :to="rutaPerfil(s.direccion)" class="shrink-0">
                    <AvatarUsuario :direccion="s.direccion" tamano="size-11" letra="text-sm" :enlace="false" />
                  </RouterLink>
                  <div class="min-w-0 flex-1">
                    <RouterLink :to="rutaPerfil(s.direccion)" class="font-titulo text-lg font-bold text-texto break-words hover:text-acento">{{ s.nombre }}</RouterLink>
                    <p v-if="s.ciudad" class="text-xs text-tenue break-words">{{ s.ciudad }}</p>
                  </div>
                </div>
                <ul class="mt-3 pila text-sm text-texto">
                  <li v-if="s.totalComunes" class="flex gap-2">
                    <i class="fa-solid fa-dice mt-1 shrink-0 text-xs text-acento" aria-hidden="true"></i>
                    <span class="min-w-0 break-words">
                      {{ s.totalComunes === 1 ? $t('comunidad.sugJuegosUno', { lista: s.comunes.map((g) => g.nombre).join(', ') }) : $t('comunidad.sugJuegosVarios', { n: s.totalComunes, lista: s.comunes.map((g) => g.nombre).join(', ') }) }}
                      <span v-if="s.puestosAltos" class="block text-xs text-tenue">{{ $t('comunidad.sugJuegosTop', { n: s.puestosAltos }) }}</span>
                    </span>
                  </li>
                  <li v-if="s.totalAmigosComunes" class="flex gap-2">
                    <i class="fa-solid fa-user-group mt-1 shrink-0 text-xs text-acento" aria-hidden="true"></i>
                    <span class="min-w-0 break-words">{{ s.totalAmigosComunes === 1 ? $t('comunidad.sugAmigoUno', { lista: s.amigosComunes.map(nombreDe).join(', ') }) : $t('comunidad.sugAmigosVarios', { n: s.totalAmigosComunes, lista: s.amigosComunes.map(nombreDe).join(', ') }) }}</span>
                  </li>
                  <li v-if="s.totalSiguiendoComun" class="flex gap-2">
                    <i class="fa-solid fa-user-plus mt-1 shrink-0 text-xs text-acento" aria-hidden="true"></i>
                    <span class="min-w-0 break-words">{{ s.totalSiguiendoComun === 1 ? $t('comunidad.sugSiguiendoUno', { lista: s.siguiendoComun.map(nombreDe).join(', ') }) : $t('comunidad.sugSiguiendoVarios', { n: s.totalSiguiendoComun, lista: s.siguiendoComun.map(nombreDe).join(', ') }) }}</span>
                  </li>
                  <li v-if="s.viveCerca" class="flex gap-2">
                    <i class="fa-solid fa-location-dot mt-1 shrink-0 text-xs text-acento" aria-hidden="true"></i>
                    <span class="min-w-0 break-words">{{ $t('comunidad.sugCerca', { ciudad: s.ciudad }) }}</span>
                  </li>
                </ul>
                <div class="mt-auto flex gap-2 pt-3">
                  <button
                    type="button"
                    class="boton-principal flex-1 px-3 py-2 text-xs"
                    :disabled="trabajando === s.direccion"
                    @click="seguirA(s.direccion, s.nombre)"
                  >{{ $t('Seguir') }}</button>
                  <RouterLink :to="rutaMensaje(s.direccion)" class="boton-suave inline-flex items-center gap-1.5 px-3 py-2 text-xs"><i class="fa-solid fa-comments" aria-hidden="true"></i> {{ $t('Chat') }}</RouterLink>
                </div>
              </article>
            </div>
          </div>
          <button
            type="button"
            class="flecha-slide flecha-izq"
            :aria-label="$t('Desplazar sugerencias a la izquierda')"
            :disabled="!puedeIzq"
            @click="moverSlide(-1)"
          ><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
          <button
            type="button"
            class="flecha-slide flecha-der"
            :aria-label="$t('Desplazar sugerencias a la derecha')"
            :disabled="!puedeDer"
            @click="moverSlide(1)"
          ><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
        </div>
      </section>

      <div class="caja">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-lg font-bold">{{ $t('Grupos') }}</h2>
          <button
            type="button"
            class="boton-principal px-3 py-1.5 text-xs"
            @click="crearAbierto = !crearAbierto"
          >{{ crearAbierto ? $t('Cerrar') : $t('Crear grupo') }}</button>
        </div>
        <p class="ayuda mt-1">{{ $t('Crea grupos con personas que conoces y hablad en su chat cifrado.') }}</p>
        <p v-if="cargandoGrupos" class="mt-2 text-sm text-tenue">{{ $t('Cargando grupos…') }}</p>
        <p v-else-if="!grupos.length" class="mt-2 text-sm text-tenue">{{ $t('Todavía no tienes grupos.') }}</p>
        <ul v-else class="mt-3 grid gap-2">
          <li v-for="g in grupos" :key="g.id">
            <RouterLink
              :to="`/grupo/${g.id}`"
              class="caja tarjeta-perfil relative flex items-center gap-3 overflow-hidden !p-3 transition hover:border-acento"
              :class="[claseFondoPerfil(g.fondo), claseDibujoPerfil(g.fondoImagen)]"
            >
              <span
                class="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full border border-borde bg-superficie text-2xl"
                aria-hidden="true"
              >{{ g.icono || '👥' }}</span>
              <span class="relative z-10 min-w-0 flex-1">
                <span class="block truncate font-titulo text-base font-bold text-texto">{{ g.nombre }}</span>
                <span v-if="g.descripcion" class="mt-0.5 line-clamp-2 block text-xs text-texto break-words">{{ g.descripcion }}</span>
                <span class="mt-1 block text-xs text-tenue">{{ (g.miembros || []).length }} {{ $t('miembros') }}</span>
              </span>
            </RouterLink>
          </li>
        </ul>
        <form v-if="crearAbierto" class="mt-3 pila border-t border-borde pt-3" @submit.prevent="crearGrupoNuevo">
          <label class="etiqueta" for="grupo-nombre">{{ $t('Nombre del grupo') }}</label>
          <input
            id="grupo-nombre"
            v-model="nuevoGrupoNombre"
            class="campo"
            type="text"
            maxlength="80"
            :placeholder="$t('Nombre del grupo')"
            autocomplete="off"
          />
          <label class="etiqueta" for="grupo-desc">{{ $t('Descripción') }}</label>
          <textarea id="grupo-desc" v-model="descripcionGrupo" class="campo" rows="3" maxlength="400"></textarea>
          <p class="etiqueta">{{ $t('Fondo') }}</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="f in FONDOS_PERFIL"
              :key="f.id"
              type="button"
              class="muestra-fondo h-10 w-16 rounded-lg border-2"
              :class="[claseFondoPerfil(f.id), fondoGrupo === f.id ? 'border-acento ring-2 ring-acento/40' : 'border-borde']"
              :title="$t(f.nombre)"
              :aria-label="$t(f.nombre)"
              @click="fondoGrupo = f.id"
            ></button>
          </div>
          <p class="etiqueta">{{ $t('Imagen de fondo') }}</p>
          <div class="grid grid-cols-4 gap-2">
            <button
              v-for="d in FONDOS_IMAGEN_PERFIL"
              :key="d.id"
              type="button"
              class="tarjeta-perfil muestra-dibujo relative flex h-14 items-center justify-center rounded-xl border-2 px-1 text-xs transition"
              :class="[claseDibujoPerfil(d.id), fondoImagenGrupo === d.id ? 'border-acento ring-2 ring-acento/40' : 'border-borde hover:border-acento/60']"
              :title="$t(d.nombre)"
              :aria-label="$t(d.nombre)"
              :aria-pressed="fondoImagenGrupo === d.id"
              @click="fondoImagenGrupo = d.id"
            ><span class="relative z-10 rounded bg-black/40 px-1 text-white">{{ $t(d.nombre) }}</span></button>
          </div>
          <p class="etiqueta">{{ $t('Icono') }}</p>
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="ic in ICONOS_GRUPO"
              :key="ic"
              type="button"
              class="flex size-10 items-center justify-center rounded-lg border text-xl"
              :class="iconoGrupo === ic ? 'border-acento ring-2 ring-acento/40' : 'border-borde'"
              @click="iconoGrupo = ic"
            >{{ ic }}</button>
            <input v-model="iconoGrupo" class="campo w-20 text-center" type="text" maxlength="4" :placeholder="$t('Otro')" />
          </div>
          <p class="etiqueta">{{ $t('Invitar al grupo') }}</p>
          <p class="ayuda">{{ $t('Busca entre la gente que sigues y tus seguidores, o escribe una dirección.') }}</p>
          <input
            v-model="busquedaInvitados"
            class="campo"
            type="search"
            :placeholder="$t('Buscar por nombre o dirección…')"
            autocomplete="off"
          />
          <ul v-if="resultadosInvitados.length" class="grid max-h-40 gap-1 overflow-y-auto">
            <li v-for="p in resultadosInvitados" :key="p.direccion">
              <button
                type="button"
                class="flex w-full items-center justify-between gap-2 rounded-lg border border-borde bg-superficie-2 px-2 py-1.5 text-left text-sm hover:border-acento"
                @click="anadirInvitado(p.direccion)"
              >
                <span class="min-w-0">
                  <span class="block truncate font-semibold">{{ p.nombre }}</span>
                  <span class="block truncate text-xs text-tenue">{{ p.direccion }}</span>
                </span>
                <span class="boton-suave shrink-0 px-2 py-0.5 text-xs">{{ $t('Invitar') }}</span>
              </button>
            </li>
          </ul>
          <div class="flex flex-wrap items-end gap-2">
            <div class="min-w-0 flex-1">
              <label class="etiqueta" for="grupo-dir">{{ $t('O invitar por dirección') }}</label>
              <input
                id="grupo-dir"
                v-model="dirInvitado"
                class="campo w-full"
                type="text"
                inputmode="email"
                autocapitalize="none"
                spellcheck="false"
                placeholder="usuario@servidor"
              />
            </div>
            <button type="button" class="boton-suave" :disabled="!dirInvitado.trim()" @click="anadirInvitado(dirInvitado)">
              {{ $t('Añadir a la lista') }}
            </button>
          </div>
          <ul v-if="invitadosGrupo.length" class="flex flex-wrap gap-2">
            <li v-for="d in invitadosGrupo" :key="d" class="flex items-center gap-1.5 rounded-full border border-borde bg-superficie-2 py-1 pl-2 pr-1 text-xs">
              <span class="max-w-40 truncate">{{ d }}</span>
              <button type="button" class="rounded-full px-1.5 text-tenue hover:text-peligro" :aria-label="$t('Quitar')" @click="quitarInvitado(d)">✕</button>
            </li>
          </ul>
          <p v-if="errorGrupo" class="text-sm text-peligro">{{ errorGrupo }}</p>
          <button
            type="submit"
            class="boton-principal self-start"
            :disabled="creandoGrupo || !nuevoGrupoNombre.trim()"
          >{{ creandoGrupo ? $t('Creando…') : $t('Crear grupo') }}</button>
        </form>
      </div>
    </template>
  </section>
</template>
