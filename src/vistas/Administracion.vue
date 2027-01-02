<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { puedeEscribirConfig } from '../configServidor.js'
import ConfiguracionServidor from '../componentes/ConfiguracionServidor.vue'

const { t } = useI18n()
const puede = computed(() => puedeEscribirConfig())
</script>

<template>
  <section class="pila-ancha">
    <div class="caja tarjeta-perfil fondo-perfil-lavanda tarjeta-ajustes">
      <h1 class="text-xl font-bold">{{ $t('Administración') }}</h1>
    </div>

    <div v-if="puede" class="caja">
      <ConfiguracionServidor />
    </div>
    <div v-else class="caja">
      <p class="ayuda">{{ $t('Necesitas permiso de escritura en la configuración del servidor para entrar aquí.') }}</p>
    </div>

    <RouterLink to="/ajustes" class="boton-suave">{{ $t('Volver a Ajustes') }}</RouterLink>
  </section>
</template>
