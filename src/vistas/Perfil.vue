<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { estado } from '../estado.js'
import { rs } from '../rs.js'

const conectado = computed(() => Boolean(rs.almacenes.usuario?.token))
</script>

<template>
  <section class="pila-ancha">
    <div class="caja">
      <h1 class="text-xl font-bold">Tu perfil</h1>

      <div v-if="!conectado" class="mt-3">
        <p class="text-sm">Sin almacén de usuario conectado.</p>
        <RouterLink to="/conectar" class="boton-principal mt-3">Conectar almacenes</RouterLink>
      </div>

      <div v-else class="mt-3 pila">
        <p class="text-sm">
          <span class="mono">{{ rs.almacenes.usuario.direccion }}</span>
        </p>
        <p class="ayuda">
          Tu perfil se guardará en <span class="mono">playgamic/perfil.json</span> de este almacén cuando publiques
          juegos o preferencias.
        </p>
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
