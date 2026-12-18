<script setup>
import { computed, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  rs, NOMBRES, SERVIDOR_POR_DEFECTO, prepararPermiso, configurado, desconectar,
} from '../rs.js'

const { t } = useI18n()
const router = useRouter()

const direccion = reactive({
  usuario: rs.almacenes.usuario?.direccion || rs.usuarioSugerido || '',
  servidor: rs.almacenes.servidor?.direccion || '',
})
const errores = reactive({ usuario: '', servidor: '' })
const generando = reactive({ usuario: false, servidor: false })
const copiado = reactive({ usuario: '', servidor: '' })

const conectadoUsuario = computed(() => Boolean(rs.almacenes.usuario?.token))
const conectadoServidor = computed(() => Boolean(rs.almacenes.servidor?.token))
const todoListo = computed(() => configurado())

// El host del almacén del servidor completa tu dirección si escribes solo tu usuario.
const hostServidor = computed(() => {
  const s = (rs.almacenes.servidor?.direccion || direccion.servidor || '').trim().toLowerCase()
  const i = s.indexOf('@')
  return i >= 0 ? s.slice(i + 1) : ''
})

const direccionUsuarioFinal = computed(() => {
  const u = direccion.usuario.trim().toLowerCase()
  if (!u) return ''
  if (u.includes('@')) return u
  return hostServidor.value ? `${u}@${hostServidor.value}` : ''
})

const esServidorPorDefecto = computed(
  () => direccion.servidor.trim().toLowerCase() === SERVIDOR_POR_DEFECTO.toLowerCase()
)

function pendienteDe(ambito) {
  return rs.pendiente && rs.pendiente.ambito === ambito ? rs.pendiente : null
}

async function generar(ambito) {
  errores[ambito] = ''
  const dir = ambito === 'usuario' ? direccionUsuarioFinal.value : direccion[ambito].trim()
  if (!dir) {
    errores[ambito] = ambito === 'usuario'
      ? 'acceso.escribeUsuario'
      : 'Escribe la dirección del almacén del servidor.'
    return
  }
  if (ambito === 'usuario' && dir === SERVIDOR_POR_DEFECTO.toLowerCase()) {
    errores.usuario = 'Esa es la cuenta del almacén del servidor por defecto y no se puede usar como almacén personal. Usa tu propia cuenta.'
    return
  }
  generando[ambito] = true
  try {
    await prepararPermiso(dir, ambito)
    if (ambito === 'servidor') direccion.servidor = rs.pendiente.direccion
  } catch (e) {
    errores[ambito] = e.message || 'No se ha podido preparar el permiso.'
  } finally {
    generando[ambito] = false
  }
}

async function usarServidorPorDefecto() {
  direccion.servidor = SERVIDOR_POR_DEFECTO
  await generar('servidor')
}

async function copiar(ambito) {
  const p = pendienteDe(ambito)
  if (!p) return
  try {
    await navigator.clipboard.writeText(p.authorize)
    copiado[ambito] = 'Enlace copiado.'
  } catch (e) {
    copiado[ambito] = 'No se ha podido copiar: selecciona el texto del cuadro.'
  }
  setTimeout(() => { copiado[ambito] = '' }, 2500)
}

function olvidar(ambito) {
  errores[ambito] = ''
  desconectar(ambito)
}

function entrar() {
  router.push('/')
}
</script>

<template>
  <section class="pila-ancha">
    <div class="caja">
      <h1 class="text-xl font-bold">{{ $t('Conecta tus almacenes') }}</h1>
      <p class="mt-1 text-sm">
        <i18n-t keypath="acceso.intro">
          <template #importante><strong>{{ $t('El almacén del servidor es el más importante') }}</strong></template>
        </i18n-t>
      </p>
      <p class="ayuda mt-1">
        <i18n-t keypath="acceso.permisoCarpeta">
          <template #carpeta><span class="mono">playgamic</span></template>
        </i18n-t>
      </p>
    </div>

    <div
      v-if="rs.retorno"
      class="caja"
      :class="rs.retorno.ok ? 'border-exito/50' : 'border-peligro/50'"
    >
      <p class="text-sm" :class="rs.retorno.ok ? 'text-exito' : 'text-peligro'">
        <strong>{{ rs.retorno.ok ? $t('Hecho:') : $t('Atención:') }}</strong> {{ rs.retorno.mensaje }}
      </p>
    </div>

    <!-- 1. Almacén del servidor -->
    <section class="caja">
      <div class="flex items-start gap-3">
        <span class="paso">1</span>
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-bold">{{ $t('Almacén del servidor') }}</h2>
          <p class="mt-1 text-sm">
            <i18n-t keypath="acceso.servidorExplica">
              <template #fuerte><strong>{{ $t('Es el más importante:') }}</strong></template>
              <template #servidor><span class="mono">{{ SERVIDOR_POR_DEFECTO }}</span></template>
            </i18n-t>
          </p>

          <div v-if="conectadoServidor" class="mt-3 pila">
            <p class="text-sm">
              <span class="pastilla pastilla-bien">{{ $t('conectado') }}</span>
              <span class="mono ml-2">{{ rs.almacenes.servidor.direccion }}</span>
            </p>
            <button type="button" class="boton-suave w-full sm:w-auto" @click="olvidar('servidor')">{{ $t('Desconectar') }}</button>
          </div>

          <template v-else>
            <label class="etiqueta mt-3" for="dir-servidor">{{ $t('Dirección del almacén del servidor') }}</label>
            <input
              id="dir-servidor"
              v-model="direccion.servidor"
              class="campo mono"
              :placeholder="$t('acceso.placeholderServidor')"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              @keyup.enter="generar('servidor')"
            />
            <p v-if="errores.servidor" class="mt-2 text-sm text-peligro">{{ $t(errores.servidor) }}</p>

            <div class="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                class="boton-principal w-full sm:w-auto"
                :disabled="generando.servidor"
                @click="generar('servidor')"
              >
                {{ generando.servidor ? $t('Buscando el servidor…') : (pendienteDe('servidor') ? $t('Generar otro enlace') : $t('Generar enlace de permiso')) }}
              </button>
              <button
                v-if="!esServidorPorDefecto"
                type="button"
                class="boton-suave w-full sm:w-auto"
                :disabled="generando.servidor"
                @click="usarServidorPorDefecto"
              >{{ $t('Usar el servidor por defecto') }}</button>
            </div>

            <div v-if="pendienteDe('servidor')" class="mt-3 pila">
              <p class="text-sm">
                <i18n-t keypath="acceso.abrirEnlaceServidor">
                  <template #navegador><strong>{{ $t('este mismo navegador') }}</strong></template>
                </i18n-t>
              </p>
              <div class="dato" data-enlace="servidor">{{ pendienteDe('servidor').authorize }}</div>
              <div class="flex flex-wrap gap-3">
                <a class="boton-principal" :href="pendienteDe('servidor').authorize">{{ $t('Abrir permiso') }}</a>
                <button type="button" class="boton-suave" @click="copiar('servidor')">{{ $t('Copiar enlace') }}</button>
              </div>
              <p v-if="copiado.servidor" class="ayuda">{{ $t(copiado.servidor) }}</p>
              <p class="ayuda">{{ $t('El enlace caduca en unos minutos. Si se pasa, genera otro.') }}</p>
            </div>
          </template>
        </div>
      </div>
    </section>

    <!-- 2. Tu almacén (usuario) -->
    <section class="caja" :class="{ 'opacity-70': !conectadoServidor }">
      <div class="flex items-start gap-3">
        <span class="paso">2</span>
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-bold">{{ $t('Tu almacén') }}</h2>
          <p class="ayuda">
            {{ $t('Tu remoteStorage personal: ahí vivirán tu perfil, tus juegos, tus sitios y tus partidas.') }}
          </p>

          <div v-if="conectadoUsuario" class="mt-3 pila">
            <p class="text-sm">
              <span class="pastilla pastilla-bien">{{ $t('conectado') }}</span>
              <span class="mono ml-2">{{ rs.almacenes.usuario.direccion }}</span>
            </p>
            <button type="button" class="boton-suave w-full sm:w-auto" @click="olvidar('usuario')">{{ $t('Desconectar') }}</button>
          </div>

          <template v-else>
            <p v-if="!conectadoServidor" class="mt-3 text-sm text-tenue">
              {{ $t('Primero conecta el almacén del servidor: este paso se abre después.') }}
            </p>
            <template v-else>
              <label class="etiqueta mt-3" for="dir-usuario">{{ hostServidor ? $t('Tu usuario') : $t('Dirección de tu almacén') }}</label>
              <input
                id="dir-usuario"
                v-model="direccion.usuario"
                class="campo mono"
                :placeholder="hostServidor ? $t('tu-usuario') : $t('acceso.placeholderDireccion')"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                @keyup.enter="generar('usuario')"
              />
              <p v-if="rs.usuarioSugerido" class="ayuda mt-1">
                <i18n-t keypath="acceso.usuarioSegunPermiso">
                  <template #usuario><span class="mono">{{ rs.usuarioSugerido }}</span></template>
                </i18n-t>
              </p>
              <p v-if="hostServidor" class="ayuda mt-1">
                <i18n-t v-if="direccionUsuarioFinal" keypath="acceso.seConectara">
                  <template #direccion><span class="mono">{{ direccionUsuarioFinal }}</span></template>
                </i18n-t>
                <i18n-t v-else keypath="acceso.escribeUsuarioCompleta">
                  <template #servidor><span class="mono">{{ hostServidor }}</span></template>
                </i18n-t>
                {{ ' ' }}{{ $t('acceso.otroServidor') }}
              </p>
              <p v-if="errores.usuario" class="mt-2 text-sm text-peligro">{{ $t(errores.usuario) }}</p>

              <button
                type="button"
                class="boton-principal mt-3 w-full sm:w-auto"
                :disabled="generando.usuario"
                @click="generar('usuario')"
              >
                {{ generando.usuario ? $t('Buscando el servidor…') : (pendienteDe('usuario') ? $t('Generar otro enlace') : $t('Generar enlace de permiso')) }}
              </button>

              <div v-if="pendienteDe('usuario')" class="mt-3 pila">
                <p class="text-sm">
                  <i18n-t keypath="acceso.abrirEnlaceUsuario">
                    <template #navegador><strong>{{ $t('este mismo navegador') }}</strong></template>
                  </i18n-t>
                </p>
                <div class="dato" data-enlace="usuario">{{ pendienteDe('usuario').authorize }}</div>
                <div class="flex flex-wrap gap-3">
                  <a class="boton-principal" :href="pendienteDe('usuario').authorize">{{ $t('Abrir permiso') }}</a>
                  <button type="button" class="boton-suave" @click="copiar('usuario')">{{ $t('Copiar enlace') }}</button>
                </div>
                <p v-if="copiado.usuario" class="ayuda">{{ $t(copiado.usuario) }}</p>
                <p class="ayuda">{{ $t('El enlace caduca en unos minutos. Si se pasa, genera otro.') }}</p>
              </div>
            </template>
          </template>
        </div>
      </div>
    </section>

    <div v-if="todoListo" class="caja border-exito/50">
      <p class="text-sm text-exito"><strong>{{ $t('Los dos almacenes están conectados.') }}</strong></p>
      <button type="button" class="boton-principal mt-3 w-full sm:w-auto" @click="entrar">{{ $t('Entrar en Playgamic') }}</button>
    </div>
  </section>
</template>
