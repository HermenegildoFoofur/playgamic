<script setup>
import { estado } from '../estado.js'

const ciudades = [
  { nombre: 'Valencia', lat: 39.4699, lng: -0.3763 },
  { nombre: 'Alicante', lat: 38.3452, lng: -0.4815 },
  { nombre: 'Castellón', lat: 39.9864, lng: -0.0513 },
  { nombre: 'Madrid', lat: 40.4168, lng: -3.7038 },
  { nombre: 'Barcelona', lat: 41.3874, lng: 2.1686 },
]

function cambiarCiudad(ev) {
  const c = ciudades.find((x) => x.nombre === ev.target.value)
  if (c) estado.ubicacion = { ...c }
}
</script>

<template>
  <section class="pila-ancha">
    <div class="caja">
      <h1 class="text-xl font-bold">Ajustes</h1>

      <div class="mt-4 space-y-4">
        <div>
          <label class="etiqueta" for="a-ciudad">Dónde buscas partidas</label>
          <select id="a-ciudad" class="campo" :value="estado.ubicacion.nombre" @change="cambiarCiudad">
            <option v-for="c in ciudades" :key="c.nombre" :value="c.nombre">{{ c.nombre }}</option>
          </select>
          <p class="ayuda">Más adelante se podrá usar tu ubicación del navegador, que no sale del dispositivo.</p>
        </div>

        <div>
          <label class="etiqueta" for="a-rs">Tu dirección de remoteStorage</label>
          <input id="a-rs" v-model="estado.usuario.direccion" class="campo" placeholder="usuario@servidor" autocomplete="off" />
          <p class="ayuda">La conexión pide permiso en tu servidor; la contraseña nunca pasa por esta app.</p>
        </div>

        <div>
          <label class="etiqueta" for="a-srv">Servidor de partidas</label>
          <input id="a-srv" v-model="estado.ajustes.servidorPartidas" class="campo mono" />
          <p class="ayuda">El índice donde se buscan las partidas publicadas. Puedes cambiar de servidor sin perder tus datos.</p>
        </div>
      </div>
    </div>
  </section>
</template>
