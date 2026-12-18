<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { rs, NOMBRES, SERVIDOR_POR_DEFECTO, probarAlmacen, desconectar } from '../rs.js'
import { avisos, pedirPermisoNotificaciones, refrescarPermisoNotificaciones } from '../avisos.js'
import { borrarCuenta } from '../cuenta.js'

const prueba = reactive({ usuario: '', servidor: '' })
const probando = reactive({ usuario: false, servidor: false })
const soportaNotificaciones = computed(() => typeof Notification !== 'undefined')
const borrando = ref(false)
const resultadoBorrado = ref('')
const errorBorrado = ref('')
onMounted(() => refrescarPermisoNotificaciones())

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

function limpiarDatosLocales() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i)
      if (k && k.startsWith('playgamic:') && k !== 'playgamic:tema') localStorage.removeItem(k)
    }
  } catch (e) { /* sin almacenamiento */ }
}

async function borrar(tambienAlmacen) {
  resultadoBorrado.value = ''
  errorBorrado.value = ''
  const aviso = tambienAlmacen
    ? '¿Borrar tu cuenta y TODOS los datos de tu almacén?\n\nSe borrará tu rastro en el almacén del servidor y también tu perfil público, avatar, juegos, partidas, claves, mensajes, chats y seguimiento de tu almacén. Tu parte pública dejará de estar accesible y se desconectarán los almacenes en este navegador.\n\nEsta acción no se puede deshacer.'
    : '¿Borrar solo lo relativo a ti del almacén del servidor?\n\nSe quitarán tus referencias del índice, apuntes, avisos, invitaciones y seguimientos. NO se tocará tu almacén personal: tu parte pública seguirá accesible y podrás seguir usando tu almacén.\n\nEsta acción no se puede deshacer.'
  if (!window.confirm(aviso)) return
  borrando.value = true
  try {
    const r = await borrarCuenta({ tambienAlmacen })
    if (tambienAlmacen) {
      desconectar('usuario')
      desconectar('servidor')
      limpiarDatosLocales()
      window.location.href = `${location.origin}${import.meta.env.BASE_URL}conectar`
      return
    }
    resultadoBorrado.value = `Hecho: se han borrado ${r.borrados} elementos del almacén del servidor.${r.errores.length ? ` Algunos no se pudieron borrar (${r.errores.length}).` : ''} Tu almacén personal y tu parte pública siguen intactos.`
  } catch (e) {
    errorBorrado.value = e.message || 'No se ha podido borrar la cuenta.'
  } finally {
    borrando.value = false
  }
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
      <h2 class="text-lg font-bold">Borrar mi cuenta</h2>
      <p class="ayuda mt-1">
        Puedes borrar tu cuenta y toda la información relativa a ti. Tu almacén personal está bajo tu control:
        si lo mantienes, puedes seguir usándolo y su parte pública continúa accesible.
      </p>
      <ul class="ayuda mt-2 list-disc space-y-1 pl-5">
        <li>
          <strong>Borrar solo lo del almacén del servidor:</strong> quita tus referencias del índice, apuntes,
          avisos, invitaciones y seguimientos. No toca tu almacén personal ni tu parte pública.
        </li>
        <li>
          <strong>Borrar también los datos de mi almacén:</strong> además borra tu perfil público, avatar, juegos,
          partidas, claves, mensajes, chats y seguimiento de tu almacén. Tu parte pública deja de estar accesible.
        </li>
      </ul>
      <div class="mt-3 flex flex-wrap gap-2">
        <button type="button" class="boton-peligro px-3 py-1.5 text-xs" :disabled="borrando" @click="borrar(false)">
          Borrar solo lo del servidor
        </button>
        <button type="button" class="boton-peligro px-3 py-1.5 text-xs" :disabled="borrando" @click="borrar(true)">
          Borrar también mi almacén
        </button>
      </div>
      <p v-if="borrando" class="ayuda mt-2">Borrando…</p>
      <p v-if="resultadoBorrado" class="mt-2 text-sm text-exito" role="status">{{ resultadoBorrado }}</p>
      <p v-if="errorBorrado" class="mt-2 text-sm text-peligro" role="alert">{{ errorBorrado }}</p>
    </div>

    <div class="caja">
      <h2 class="text-lg font-bold">Avisos de mensajes</h2>
      <p v-if="!soportaNotificaciones" class="ayuda mt-1">
        Este navegador no permite avisos del navegador. En iPhone, añade Playgamic a la pantalla de inicio para poder activarlos.
      </p>
      <template v-else>
        <p v-if="avisos.permiso === 'granted'" class="mt-1 text-sm text-exito"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Avisos del navegador activados.</p>
        <p v-else-if="avisos.permiso === 'denied'" class="mt-1 text-sm text-peligro">
          <i class="fa-solid fa-ban" aria-hidden="true"></i> Notificaciones bloqueadas por el navegador. Pulsa el icono del candado o de ajustes junto a la dirección → Permisos → Notificaciones → Permitir.
        </p>
        <p v-else class="ayuda mt-1">Avisos del navegador desactivados. Actívalos para recibir notificaciones cuando llegue un mensaje.</p>
        <button
          v-if="avisos.permiso === 'default'"
          type="button"
          class="boton-principal mt-3"
          @click="pedirPermisoNotificaciones"
        ><i class="fa-solid fa-bell" aria-hidden="true"></i> Activar avisos del navegador</button>
      </template>
    </div>
  </section>
</template>
