<script setup>
import { computed, reactive, ref } from 'vue'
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
const modo = ref('facil')
const usuarioFacil = ref('')
const errorFacil = ref('')
const registroUrl = ref('')
const generandoFacil = ref(false)
const HOST_POR_DEFECTO = String(SERVIDOR_POR_DEFECTO).split('@')[1] || 'remotestorage.eines.net'


const conectadoUsuario = computed(() => Boolean(rs.almacenes.usuario?.token))
const conectadoServidor = computed(() => Boolean(rs.almacenes.servidor?.token))
const todoListo = computed(() => configurado())
const mostrarAvanzado = computed(() => modo.value === 'avanzado' || conectadoServidor.value || conectadoUsuario.value)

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

async function conectarFacil() {
  errorFacil.value = ''
  const u = usuarioFacil.value.trim().toLowerCase()
  if (!/^[a-z0-9._+-]+$/.test(u)) {
    errorFacil.value = t('Escribe un nombre de usuario válido (letras, números, . _ + -).')
    return
  }
  if (u === 'playgamic') {
    errorFacil.value = t('Ese nombre está reservado para el almacén del servidor. Elige otro.')
    return
  }
  generandoFacil.value = true
  registroUrl.value = ''
  try {
    const pendiente = await prepararPermiso(`${u}@${HOST_POR_DEFECTO}`, 'completo')
    if (pendiente?.authorize) window.location.assign(pendiente.authorize)
  } catch (e) {
    if (e?.codigo === 'no-existe') {
      errorFacil.value = t('Esa cuenta todavía no existe. Crea tu cuenta en el servidor y luego vuelve aquí para conectar.')
      registroUrl.value = `https://${HOST_POR_DEFECTO}/alta?usuario=${encodeURIComponent(u)}`
    } else {
      errorFacil.value = e.message || t('No se ha podido preparar el permiso.')
    }
  } finally {
    generandoFacil.value = false
  }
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
    const pendiente = await prepararPermiso(dir, ambito)
    if (ambito === 'servidor') direccion.servidor = pendiente.direccion
    if (pendiente?.authorize) {
      window.location.assign(pendiente.authorize)
      return
    }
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
      <p v-if="rs.canjeando" class="text-sm text-tenue" role="status">{{ $t('Conectando con tu almacén… un momento.') }}</p>
      <p class="text-sm" :class="rs.retorno.ok ? 'text-exito' : 'text-peligro'" role="status">
        <strong>{{ rs.retorno.ok ? $t('Hecho:') : $t('Atención:') }}</strong> {{ rs.retorno.mensaje }}
      </p>
    </div>

    <div v-if="!conectadoServidor && !conectadoUsuario && modo === 'facil'" class="caja">
      <h2 class="text-lg font-bold">{{ $t('Entra con tu cuenta en el servidor de Playgamic') }}</h2>
      <label class="etiqueta mt-3" for="dir-facil">{{ $t('Tu usuario en el servidor de Playgamic') }}</label>
      <input
        id="dir-facil"
        v-model="usuarioFacil"
        class="campo mono"
        type="text"
        :placeholder="$t('tu-usuario')"
        autocomplete="username"
        autocapitalize="off"
        spellcheck="false"
        @keyup.enter="conectarFacil"
      />
      <p v-if="errorFacil" class="mt-2 text-sm text-peligro">{{ errorFacil }}</p>
      <a
        v-if="registroUrl"
        :href="registroUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="boton-suave mt-2 inline-flex w-full sm:w-auto"
      >{{ $t('Crear cuenta en el servidor') }}</a>
      <button
        type="button"
        class="boton-principal mt-3 w-full sm:w-auto"
        :disabled="generandoFacil"
        @click="conectarFacil"
      >{{ generandoFacil ? $t('Conectando…') : $t('Entrar y conectar') }}</button>
      <p class="ayuda mt-2">
        {{ $t('Te llevaremos a la página del servidor para crear tu cuenta o entrar y autorizar a Playgamic una sola vez.') }}
      </p>
    </div>

    <div v-if="!conectadoServidor && !conectadoUsuario" class="caja">
      <button
        type="button"
        class="boton-suave w-full sm:w-auto"
        @click="modo = modo === 'facil' ? 'avanzado' : 'facil'"
      >{{ modo === 'facil' ? $t('Usar otro servidor diferente') : $t('Volver al servidor de Playgamic') }}</button>
    </div>

    <template v-if="mostrarAvanzado">
    <div v-if="modo === 'avanzado' && !conectadoServidor && !conectadoUsuario" class="caja">
      <p class="text-sm text-texto">
        {{ $t('Estos dos almacenes son servidores remoteStorage. Puedes usar cualquier servidor compatible con remoteStorage para el indexador y para tus datos personales.') }}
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
                {{ generando.servidor ? $t('Conectando…') : $t('Conectar') }}
              </button>
              <button
                v-if="!esServidorPorDefecto"
                type="button"
                class="boton-suave w-full sm:w-auto"
                :disabled="generando.servidor"
                @click="usarServidorPorDefecto"
              >{{ $t('Usar el servidor por defecto') }}</button>
            </div>
            <p v-if="generando.servidor" class="ayuda mt-2" role="status" aria-live="polite">
              {{ $t('Buscando el servidor de tu almacén… puede tardar unos segundos.') }}
            </p>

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
                {{ generando.usuario ? $t('Conectando…') : $t('Conectar') }}
              </button>
              <p v-if="generando.usuario" class="ayuda mt-2" role="status" aria-live="polite">
                {{ $t('Buscando el servidor de tu almacén… puede tardar unos segundos.') }}
              </p>
            </template>
          </template>
        </div>
      </div>
    </section>

    </template>

    <div v-if="todoListo" class="caja border-exito/50">
      <p class="text-sm text-exito"><strong>{{ $t('Los dos almacenes están conectados.') }}</strong></p>
      <button type="button" class="boton-principal mt-3 w-full sm:w-auto" @click="entrar">{{ $t('Entrar en Playgamic') }}</button>
    </div>
  </section>
</template>
