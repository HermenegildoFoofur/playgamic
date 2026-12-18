<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { rs, listar, leerJson } from '../rs.js'
import { siguiendo, sigo, cargarSiguiendo, alternarSeguir, leerSeguidores } from '../siguiendo.js'
import { cargarJugador, jugadorDe, rutaPerfil, rutaMensaje } from '../jugadores.js'
import { leerPublicoJson } from '../publico.js'
import AvatarUsuario from '../componentes/AvatarUsuario.vue'

const { t } = useI18n()
const mi = computed(() => String(rs.almacenes.usuario?.direccion || '').toLowerCase())
const cargando = ref(true)
const error = ref('')
const seguidores = ref([])
const cercanos = ref([])
const miCiudad = ref('')
const trabajando = ref('')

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
  } catch (e) {
    error.value = e.message || t('No se ha podido guardar.')
  } finally {
    trabajando.value = ''
  }
}

onMounted(cargar)
</script>

<template>
  <section class="pila-ancha">
    <div class="caja tarjeta-perfil fondo-perfil-bosque dibujo-perfil-meeples tarjeta-comunidad">
      <h1 class="text-xl font-bold">{{ $t('Comunidad') }}</h1>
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
    </template>
  </section>
</template>
