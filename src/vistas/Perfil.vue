<script setup>
import { RouterLink } from 'vue-router'
import { estado } from '../estado.js'
</script>

<template>
  <section class="pila-ancha">
    <div class="caja">
      <h1 class="text-xl font-bold">Tu perfil</h1>

      <div v-if="!estado.usuario.conectado" class="mt-3">
        <p class="text-sm">
          Sin conectar. Tu perfil vive en tu propio remoteStorage: no hay base de datos nuestra.
        </p>
        <p class="ayuda mt-1">La conexión con la dirección <span class="mono">usuario@servidor</span> llega en el paso 2.</p>
        <RouterLink to="/ajustes" class="boton-principal mt-3">Ir a Ajustes</RouterLink>
      </div>

      <div v-else class="mt-3">
        <p class="text-sm"><strong>{{ estado.usuario.nick }}</strong> · <span class="mono">{{ estado.usuario.direccion }}</span></p>
      </div>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">Juegos que tengo</h2>
      <p class="ayuda">Se importarán de tu colección de BoardGameGeek en el paso 4.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <span v-for="j in estado.usuario.tengo" :key="j.id" class="pastilla">{{ j.nombre }}</span>
      </div>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">Juegos a los que quiero jugar</h2>
      <p class="ayuda">Pueden estar en tu colección o no: se buscan en BoardGameGeek por su referencia.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <span v-for="j in estado.usuario.quieroJugar" :key="j.id" class="pastilla">{{ j.nombre }}</span>
      </div>
    </div>
  </section>
</template>
