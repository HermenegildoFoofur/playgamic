<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { estado, distanciaKm, formatearFecha, plazas } from '../estado.js'
import { rs, leerJson } from '../rs.js'
import { partidas, cargarPartidas, guardarPartida } from '../partidas.js'
import { miniaturaAvatar } from '../avatar.js'

const ruta = useRoute()
const p = computed(() => partidas.find((x) => x.id === ruta.params.id))
const distancia = computed(() =>
  p.value ? distanciaKm(estado.ubicacion.lat, estado.ubicacion.lng, p.value.lat, p.value.lng) : 0
)

const cargando = ref(true)
const error = ref('')
const guardando = ref(false)
const miNombre = ref('Tú')
const miAvatar = ref('')

async function cargarPerfil() {
  if (!rs.almacenes.usuario?.token) return
  try {
    const { documento } = await leerJson('usuario', 'playgamic/perfil.json')
    if (documento && typeof documento.nombre === 'string' && documento.nombre.trim()) miNombre.value = documento.nombre.trim()
  } catch (e) { /* se queda el nombre genérico */ }
}

async function apuntarse() {
  if (!p.value || guardando.value) return
  const nombre = miNombre.value
  const i = p.value.apuntados.findIndex((x) => x.nombre === nombre)
  if (i >= 0) p.value.apuntados.splice(i, 1)
  else if (p.value.apuntados.length < p.value.maximo) p.value.apuntados.push({ nombre, avatar: miAvatar.value })
  else return
  guardando.value = true
  try {
    await guardarPartida(p.value)
    error.value = ''
  } catch (e) {
    error.value = `No se ha podido guardar: ${e.message || 'error desconocido'}.`
  } finally {
    guardando.value = false
  }
}

onMounted(async () => {
  await cargarPartidas()
  await cargarPerfil()
  miAvatar.value = await miniaturaAvatar()
  cargando.value = false
})
</script>

<template>
  <section v-if="cargando" class="caja text-center text-sm text-tenue">Cargando la partida…</section>

  <section v-else-if="p" class="pila-ancha">
    <RouterLink to="/" class="boton-enlace text-sm">◀ Volver a las partidas</RouterLink>

    <article class="caja">
      <h1 class="text-2xl font-bold">{{ p.titulo }}</h1>
      <p class="mt-2 text-texto">
        <strong>{{ formatearFecha(p.fecha) }}</strong> a las {{ p.hora }}
      </p>
      <p class="text-sm text-tenue">
        {{ p.lugar }} · <span class="font-mono">{{ distancia.toFixed(1).replace('.', ',') }} km</span> de {{ estado.ubicacion.nombre }}
      </p>

      <div class="mt-3 flex flex-wrap gap-1.5">
        <span v-for="j in p.juegos" :key="j.id" class="pastilla">{{ j.nombre }}</span>
        <span v-for="c in p.categorias" :key="c" class="pastilla">{{ c }}</span>
      </div>

      <p v-if="p.notas" class="mt-4 text-sm">{{ p.notas }}</p>
      <p class="mt-3 text-xs text-tenue">
        Organiza {{ p.anfitrion || 'alguien' }}<span v-if="p.direccionAnfitrion"> ({{ p.direccionAnfitrion }})</span>
      </p>
    </article>

    <article class="caja">
      <h2 class="text-lg font-bold">Jugadores ({{ p.apuntados.length }} de {{ p.maximo }})</h2>
      <p class="ayuda">La partida admite de {{ p.minimo }} a {{ p.maximo }} personas.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <span
          v-for="(j, i) in p.apuntados"
          :key="i"
          class="pastilla items-center gap-2 py-1 pl-1 pr-2.5 text-sm"
          :class="{ 'pastilla-bien': j.nombre === miNombre }"
        >
          <img v-if="j.avatar" :src="j.avatar" alt="" class="size-7 rounded-full object-cover" />
          <span
            v-else
            class="flex size-7 items-center justify-center rounded-full bg-superficie text-xs font-bold text-tenue"
            aria-hidden="true"
          >{{ j.nombre.charAt(0).toUpperCase() }}</span>
          {{ j.nombre }}
        </span>
        <span v-for="i in plazas(p)" :key="'hueco' + i" class="pastilla opacity-60">plaza libre</span>
      </div>

      <button
        class="mt-4 w-full sm:w-auto"
        :class="p.apuntados.some((x) => x.nombre === miNombre) ? 'boton-suave' : 'boton-principal'"
        :disabled="guardando || (!p.apuntados.some((x) => x.nombre === miNombre) && plazas(p) === 0)"
        @click="apuntarse"
      >
        {{ p.apuntados.some((x) => x.nombre === miNombre) ? 'Quitarme de la partida' : (plazas(p) ? 'Me apunto' : 'Completa') }}
      </button>
      <p v-if="error" class="mt-2 text-sm text-peligro">{{ error }}</p>
      <p class="ayuda mt-2">Apuntarse guarda la partida en el almacén del servidor.</p>
    </article>
  </section>

  <section v-else class="caja text-center">
    <p class="text-sm text-tenue">Esa partida ya no existe.</p>
    <RouterLink to="/" class="boton-principal mt-3">Ver las partidas</RouterLink>
  </section>
</template>
