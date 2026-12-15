<script setup>
import { reactive, computed } from 'vue'
import { useRouter } from 'vue-router'
import { estado, partidas, distanciaKm } from '../estado.js'

const router = useRouter()

const sitios = [
  { nombre: 'Café La Bicicleta, Ruzafa', lat: 39.4632, lng: -0.3735 },
  { nombre: 'Ludoteca El Carmen', lat: 39.4795, lng: -0.3798 },
  { nombre: 'Centro Cívico de Benimaclet', lat: 39.4865, lng: -0.3601 },
  { nombre: 'Casa de la Playa, Cabanyal', lat: 39.4672, lng: -0.3315 },
  { nombre: 'Local vecinal, Mestalla', lat: 39.4728, lng: -0.3582 },
]

const catalogo = [
  { id: 230802, nombre: 'Azul' },
  { id: 178900, nombre: 'Codenames' },
  { id: 266192, nombre: 'Wingspan' },
  { id: 822, nombre: 'Carcassonne' },
  { id: 13, nombre: 'Catan' },
  { id: 224517, nombre: 'Brass: Birmingham' },
  { id: 237182, nombre: 'Root' },
  { id: 68448, nombre: '7 Wonders' },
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

const sitio = computed(() => sitios.find((s) => s.nombre === form.sitio) || sitios[0])

function alternar(lista, valor) {
  const i = lista.indexOf(valor)
  if (i >= 0) lista.splice(i, 1)
  else lista.push(valor)
}

function crear() {
  if (!form.titulo.trim() || form.maximo < form.minimo) return
  const id = `local-${Date.now()}`
  partidas.push({
    id,
    titulo: form.titulo.trim(),
    fecha: form.fecha,
    hora: form.hora,
    lugar: form.sitio,
    lat: sitio.value.lat,
    lng: sitio.value.lng,
    juegos: catalogo.filter((j) => form.juegos.includes(j.id)),
    categorias: [...form.categorias],
    minimo: form.minimo,
    maximo: form.maximo,
    apuntados: ['Tú'],
    anfitrion: 'Tú',
    direccionAnfitrion: estado.usuario.direccion || 'tu@servidor (sin conectar)',
    notas: form.notas.trim(),
  })
  router.push(`/partida/${id}`)
}
</script>

<template>
  <section class="caja">
    <h1 class="text-xl font-bold">Crear una partida</h1>
    <p class="ayuda mt-1">Se guarda solo en esta pestaña mientras no haya conexión con tu almacén.</p>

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
        <p class="ayuda">En el paso siguiente se busca cualquier sitio por nombre (OpenStreetMap).</p>
      </div>

      <div>
        <span class="etiqueta">Juegos</span>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="j in catalogo"
            :key="j.id"
            type="button"
            class="boton-suave px-3 py-1.5 text-sm"
            :class="{ 'boton-activo': form.juegos.includes(j.id) }"
            @click="alternar(form.juegos, j.id)"
          >{{ j.nombre }}</button>
        </div>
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
            @click="alternar(form.categorias, c)"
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

      <button class="boton-principal w-full sm:w-auto" type="submit">Publicar partida</button>
    </form>
  </section>
</template>
