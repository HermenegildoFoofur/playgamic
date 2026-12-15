<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { rs, NOMBRES, SERVIDOR_POR_DEFECTO, probarAlmacen, desconectar } from '../rs.js'
import { bgg, cargarCredencial, probarToken } from '../bgg.js'

const servidorConectado = computed(() => Boolean(rs.almacenes.servidor?.token))

onMounted(async () => {
  await cargarCredencial()
})

async function probarBgg() {
  await probarToken()
}

const prueba = reactive({ usuario: '', servidor: '' })
const probando = reactive({ usuario: false, servidor: false })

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
        Tus datos (perfil, juegos, partidas y tus sitios) están en tu almacén de usuario; el índice de partidas y
        apuntes, en el del servidor. Los permisos se dan en la página de cada servidor y puedes retirarlos cuando
        quieras. El sitio desde el que buscas partidas y su historial se guardan en tu perfil privado y se cambian
        al buscar partidas.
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
        La credencial de la API de BGG se lee siempre del almacén del servidor
        (<span class="mono">playgamic/bgg.json</span>); no se pide ni se escribe desde esta interfaz. Con ella la app
        busca juegos e importa tu colección de BGG directamente desde el navegador.
      </p>

      <p v-if="!servidorConectado" class="mt-3 text-sm text-tenue">
        Conecta el almacén del servidor para poder leer la credencial.
      </p>

      <template v-else>
        <p class="mt-3 text-sm">
          <span class="pastilla" :class="bgg.token ? 'pastilla-bien' : 'pastilla-mal'">
            {{ bgg.token ? 'configurado' : 'sin token' }}
          </span>
          <span v-if="bgg.token" class="mono ml-2">…{{ bgg.token.slice(-4) }}</span>
        </p>
        <p v-if="bgg.token && bgg.ruta" class="ayuda mt-1">
          Leído de <span class="mono">{{ bgg.ruta }}</span> en el almacén del servidor.
        </p>
        <p v-if="bgg.error" class="mt-2 text-sm text-peligro">{{ bgg.error }}</p>

        <div class="mt-3">
          <button
            type="button"
            class="boton-suave"
            :disabled="bgg.probando || !bgg.token"
            @click="probarBgg"
          >{{ bgg.probando ? 'Probando…' : 'Probar' }}</button>
        </div>
        <p
          v-if="bgg.prueba"
          class="mt-2 text-sm"
          :class="bgg.prueba.startsWith('La credencial funciona') ? 'text-exito' : 'text-peligro'"
        >{{ bgg.prueba }}</p>

        <p class="ayuda mt-2">
          Quien tenga permiso de lectura en el almacén del servidor puede leer este documento. Si se filtra, se
          regenera en BGG y se sustituye el documento en el almacén.
        </p>
      </template>
    </div>

  </section>
</template>
