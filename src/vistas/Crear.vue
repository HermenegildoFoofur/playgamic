<script setup>
import { onMounted, reactive, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { rs, leerJson, escribirJson } from '../rs.js'
import { nuevoId, guardarPartida } from '../partidas.js'

const router = useRouter()

const sitios = [
  { nombre: 'Café La Bicicleta, Ruzafa', lat: 39.4632, lng: -0.3735 },
  { nombre: 'Ludoteca El Carmen', lat: 39.4795, lng: -0.3798 },
  { nombre: 'Centro Cívico de Benimaclet', lat: 39.4865, lng: -0.3601 },
  { nombre: 'Casa de la Playa, Cabanyal', lat: 39.4672, lng: -0.3315 },
  { nombre: 'Local vecinal, Mestalla', lat: 39.4728, lng: -0.3582 },
]
const categorias = ['Familiar', 'Fiesta', 'Estrategia', 'Cooperativo', 'Rol', 'Abstracto']

const form = reactive({
  titulo: '',
  fecha: '2026-12-20',
  hora: '18:00',
  sitio: sitios[0].nombre,
  juegos: [],
  categorias: [],
  minimo: 2,
  maximo: 6,
  notas: '',
})

// Listas de la persona (playgamic/juegos.json en su almacén).
const misJuegos = reactive({ tengo: [], quieroJugar: [] })
const perfilNombre = ref('')
const cargandoListas = ref(true)
const guardando = ref(false)
const error = ref('')

const sitio = computed(() => sitios.find((s) => s.nombre === form.sitio) || sitios[0])
const hayJuegos = computed(() => misJuegos.tengo.length > 0 || misJuegos.quieroJugar.length > 0)

function limpiarLista(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((j) => j && Number.isFinite(Number(j.id)) && Number(j.id) > 0 && typeof j.nombre === 'string')
    .map((j) => ({ id: Number(j.id), nombre: j.nombre }))
}

onMounted(async () => {
  if (!rs.almacenes.usuario?.token) {
    cargandoListas.value = false
    return
  }
  try {
    const { documento } = await leerJson('usuario', 'playgamic/juegos.json')
    if (documento && typeof documento === 'object') {
      misJuegos.tengo = limpiarLista(documento.tengo)
      misJuegos.quieroJugar = limpiarLista(documento.quieroJugar)
    }
    const { documento: perfil } = await leerJson('usuario', 'playgamic/perfil.json')
    if (perfil && typeof perfil.nombre === 'string') perfilNombre.value = perfil.nombre.trim()
  } catch (e) {
    error.value = `No se han podido leer tus juegos: ${e.message || 'error desconocido'}.`
  } finally {
    cargandoListas.value = false
  }
})

function seleccionado(id) {
  return form.juegos.some((j) => j.id === id)
}

function alternar(juego) {
  const i = form.juegos.findIndex((j) => j.id === juego.id)
  if (i >= 0) form.juegos.splice(i, 1)
  else form.juegos.push({ id: juego.id, nombre: juego.nombre })
}

function alternarCategoria(c) {
  const i = form.categorias.indexOf(c)
  if (i >= 0) form.categorias.splice(i, 1)
  else form.categorias.push(c)
}

async function crear() {
  if (guardando.value) return
  error.value = ''
  if (!form.titulo.trim()) {
    error.value = 'Pon un título a la partida.'
    return
  }
  if (form.maximo < form.minimo) {
    error.value = 'El máximo de jugadores no puede ser menor que el mínimo.'
    return
  }
  guardando.value = true
  const id = nuevoId()
  const direccion = rs.almacenes.usuario?.direccion || ''
  const nombre = perfilNombre.value || (direccion ? direccion.split('@')[0] : 'Anónimo')
  try {
    await guardarPartida({
      id,
      titulo: form.titulo.trim(),
      fecha: form.fecha,
      hora: form.hora,
      lugar: form.sitio,
      lat: sitio.value.lat,
      lng: sitio.value.lng,
      juegos: form.juegos.map((j) => ({ id: j.id, nombre: j.nombre })),
      categorias: [...form.categorias],
      minimo: form.minimo,
      maximo: form.maximo,
      apuntados: [nombre],
      anfitrion: nombre,
      direccionAnfitrion: direccion,
      notas: form.notas.trim(),
      creada: new Date().toISOString(),
    })
    router.push(`/partida/${id}`)
  } catch (e) {
    error.value = `No se ha podido publicar la partida: ${e.message || 'error desconocido'}.`
  } finally {
    guardando.value = false
  }
}
</script>

<template>
  <section class="caja">
    <h1 class="text-xl font-bold">Crear una partida</h1>
    <p class="ayuda mt-1">Se publica en el almacén del servidor: la verán las demás personas al buscar.</p>

    <form class="mt-4 pila-ancha" @submit.prevent="crear">
      <div>
        <label class="etiqueta" for="c-titulo">Título</label>
        <input id="c-titulo" v-model="form.titulo" class="campo" required placeholder="Noche de ligeros en tu barrio" />
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="etiqueta" for="c-fecha">Fecha</label>
          <input id="c-fecha" v-model="form.fecha" class="campo" type="date" required />
        </div>
        <div>
          <label class="etiqueta" for="c-hora">Hora</label>
          <input id="c-hora" v-model="form.hora" class="campo" type="time" required />
        </div>
      </div>

      <div>
        <label class="etiqueta" for="c-sitio">Lugar</label>
        <select id="c-sitio" v-model="form.sitio" class="campo">
          <option v-for="s in sitios" :key="s.nombre" :value="s.nombre">{{ s.nombre }}</option>
        </select>
        <p class="ayuda">Más adelante se buscará cualquier sitio por nombre (OpenStreetMap).</p>
      </div>

      <div>
        <span class="etiqueta">Juegos de tu colección</span>
        <p v-if="cargandoListas" class="ayuda">Leyendo tus juegos del almacén…</p>
        <template v-else>
          <div v-if="misJuegos.tengo.length" class="flex flex-wrap gap-2">
            <button
              v-for="j in misJuegos.tengo"
              :key="'t' + j.id"
              type="button"
              class="boton-suave px-3 py-1.5 text-sm"
              :class="{ 'boton-activo': seleccionado(j.id) }"
              @click="alternar(j)"
            >{{ j.nombre }}</button>
          </div>
          <p v-else class="ayuda">No tienes juegos en tu colección. Añádelos en Perfil (o importa tu colección de BGG).</p>

          <template v-if="misJuegos.quieroJugar.length">
            <span class="etiqueta mt-4">De los que quieres jugar</span>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="j in misJuegos.quieroJugar"
                :key="'q' + j.id"
                type="button"
                class="boton-suave px-3 py-1.5 text-sm"
                :class="{ 'boton-activo': seleccionado(j.id) }"
                @click="alternar(j)"
              >{{ j.nombre }}</button>
            </div>
          </template>
        </template>
      </div>

      <div>
        <span class="etiqueta">O por categorías</span>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="c in categorias"
            :key="c"
            type="button"
            class="boton-suave px-3 py-1.5 text-sm"
            :class="{ 'boton-activo': form.categorias.includes(c) }"
            @click="alternarCategoria(c)"
          >{{ c }}</button>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="etiqueta" for="c-min">Mínimo de jugadores</label>
          <input id="c-min" v-model.number="form.minimo" class="campo" type="number" min="1" max="12" />
        </div>
        <div>
          <label class="etiqueta" for="c-max">Máximo de jugadores</label>
          <input id="c-max" v-model.number="form.maximo" class="campo" type="number" :min="form.minimo" max="24" />
        </div>
      </div>
      <p v-if="form.maximo < form.minimo" class="text-xs text-peligro">El máximo no puede ser menor que el mínimo.</p>

      <div>
        <label class="etiqueta" for="c-notas">Notas (opcional)</label>
        <textarea id="c-notas" v-model="form.notas" class="campo" rows="3" placeholder="Nivel, si explicáis reglas, qué traer…"></textarea>
      </div>

      <p v-if="error" class="text-sm text-peligro">{{ error }}</p>

      <button class="boton-principal w-full sm:w-auto" type="submit" :disabled="guardando">
        {{ guardando ? 'Publicando…' : 'Publicar partida' }}
      </button>
    </form>
  </section>
</template>
