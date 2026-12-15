<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { estado } from '../estado.js'
import { rs, NOMBRES, SERVIDOR_POR_DEFECTO, probarAlmacen, desconectar } from '../rs.js'
import { bgg, cargarCredencial, guardarToken, probarToken } from '../bgg.js'

const tokenBgg = ref('')
const guardandoBgg = ref(false)
const errorBgg = ref('')
const servidorConectado = computed(() => Boolean(rs.almacenes.servidor?.token))

onMounted(async () => {
  await cargarCredencial()
})

async function guardarBgg() {
  errorBgg.value = ''
  guardandoBgg.value = true
  try {
    await guardarToken(tokenBgg.value)
    tokenBgg.value = ''
  } catch (e) {
    errorBgg.value = e.message || 'No se ha podido guardar el token.'
  } finally {
    guardandoBgg.value = false
  }
}

async function probarBgg() {
  await probarToken()
}

const ciudades = [
  { nombre: 'Valencia', lat: 39.4699, lng: -0.3763 },
  { nombre: 'Alicante', lat: 38.3452, lng: -0.4815 },
  { nombre: 'Castellón', lat: 39.9864, lng: -0.0513 },
  { nombre: 'Madrid', lat: 40.4168, lng: -3.7038 },
  { nombre: 'Barcelona', lat: 41.3874, lng: 2.1686 },
]

const prueba = reactive({ usuario: '', servidor: '' })
const probando = reactive({ usuario: false, servidor: false })

function cambiarCiudad(ev) {
  const c = ciudades.find((x) => x.nombre === ev.target.value)
  if (c) estado.ubicacion = { ...c }
}

async function probar(ambito) {
  probando[ambito] = true
  prueba[ambito] = ''
  const r = await probarAlmacen(ambito)
  probando[ambito] = false
  if (r.ok) prueba[ambito] = r.vacio ? 'Responde bien (almacén vacío todavía).' : 'Responde bien.'
  else prueba[ambito] = `No responde: ${r.motivo}.`
}

function quitar(ambito) {
  prueba[ambito] = ''
  desconectar(ambito)
}
</script>

<template>
  <section class="pila-ancha">
    <div class="caja">
      <h1 class="text-xl font-bold">Ajustes</h1>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">Almacenes</h2>
      <p class="ayuda">
        Tu perfil se guarda en tu almacén de usuario y las partidas en el del servidor. Los permisos se dan en la
        página de cada servidor y puedes retirarlos cuando quieras.
      </p>

      <div class="mt-4 pila">
        <div v-for="ambito in ['usuario', 'servidor']" :key="ambito" class="border-t border-borde pt-3">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-sm">{{ NOMBRES[ambito] }}</strong>
            <span class="pastilla" :class="rs.almacenes[ambito]?.token ? 'pastilla-bien' : 'pastilla-mal'">
              {{ rs.almacenes[ambito]?.token ? 'conectado' : 'sin conectar' }}
            </span>
          </div>
          <p class="mono mt-1 text-sm break-all">
            {{ rs.almacenes[ambito]?.direccion || (ambito === 'servidor' ? SERVIDOR_POR_DEFECTO : 'Sin dirección') }}
          </p>

          <template v-if="rs.almacenes[ambito]?.token">
            <div class="mt-2 flex flex-wrap gap-3">
              <button type="button" class="boton-suave px-3 py-1.5 text-xs" :disabled="probando[ambito]" @click="probar(ambito)">
                {{ probando[ambito] ? 'Probando…' : 'Probar' }}
              </button>
              <button type="button" class="boton-peligro px-3 py-1.5 text-xs" @click="quitar(ambito)">Desconectar</button>
            </div>
            <p v-if="prueba[ambito]" class="ayuda mt-1">{{ prueba[ambito] }}</p>
          </template>
        </div>
      </div>

      <RouterLink to="/conectar" class="boton-suave mt-4 w-full sm:w-auto">Conectar o cambiar almacenes</RouterLink>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">BoardGameGeek</h2>
      <p class="ayuda">
        El token de acceso a la API de BGG se guarda en el almacén del servidor
        (<span class="mono">playgamic/bgg.json</span>), nunca en el repositorio. Con él la app busca juegos e importa
        tu colección de BGG directamente desde el navegador.
      </p>

      <p v-if="!servidorConectado" class="mt-3 text-sm text-tenue">
        Conecta el almacén del servidor para poder leer y guardar el token.
      </p>

      <template v-else>
        <p class="mt-3 text-sm">
          <span class="pastilla" :class="bgg.token ? 'pastilla-bien' : 'pastilla-mal'">
            {{ bgg.token ? 'configurado' : 'sin token' }}
          </span>
          <span v-if="bgg.token" class="mono ml-2">…{{ bgg.token.slice(-4) }}</span>
        </p>
        <p v-if="bgg.error" class="mt-2 text-sm text-peligro">{{ bgg.error }}</p>

        <label class="etiqueta mt-3" for="bgg-token">Token de la API de BGG</label>
        <input
          id="bgg-token"
          v-model="tokenBgg"
          class="campo mono"
          type="password"
          autocomplete="off"
          placeholder="Pega aquí el token de boardgamegeek.com/applications"
        />

        <div class="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            class="boton-principal"
            :disabled="guardandoBgg || !tokenBgg.trim()"
            @click="guardarBgg"
          >{{ guardandoBgg ? 'Guardando…' : 'Guardar token en el almacén' }}</button>
          <button
            type="button"
            class="boton-suave"
            :disabled="bgg.probando || !bgg.token"
            @click="probarBgg"
          >{{ bgg.probando ? 'Probando…' : 'Probar' }}</button>
        </div>
        <p v-if="errorBgg" class="mt-2 text-sm text-peligro">{{ errorBgg }}</p>
        <p
          v-if="bgg.prueba"
          class="mt-2 text-sm"
          :class="bgg.prueba.startsWith('La credencial funciona') ? 'text-exito' : 'text-peligro'"
        >{{ bgg.prueba }}</p>

        <p class="ayuda mt-2">
          Quien tenga permiso de lectura en el almacén del servidor puede leer este token: es el precio de no tener
          servidor propio. Si se filtra, se regenera en BGG y se cambia aquí.
        </p>
      </template>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">Dónde buscas partidas</h2>
      <label class="etiqueta mt-3" for="a-ciudad">Ciudad</label>
      <select id="a-ciudad" class="campo" :value="estado.ubicacion.nombre" @change="cambiarCiudad">
        <option v-for="c in ciudades" :key="c.nombre" :value="c.nombre">{{ c.nombre }}</option>
      </select>
      <p class="ayuda">Más adelante se podrá usar tu ubicación del navegador, que no sale del dispositivo.</p>
      <p class="ayuda mt-1">
        Las partidas se buscarán en <span class="mono">{{ rs.almacenes.servidor?.direccion || SERVIDOR_POR_DEFECTO }}</span>.
      </p>
    </div>
  </section>
</template>
