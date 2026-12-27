<script setup>
import { useI18n } from 'vue-i18n'
import { rs, activarCuenta } from '../rs.js'

const { t } = useI18n()

function cambiar(e) {
  const destino = e.target.value
  const ok = activarCuenta(destino)
  if (ok) {
    window.dispatchEvent(new CustomEvent('playgamic:toast', { detail: t('Cuenta cambiada a {cuenta}', { cuenta: destino }) }))
  }
}
</script>

<template>
  <label class="inline-flex min-w-0 items-center gap-2 text-sm">
    <span class="sr-only">{{ t('Cuenta') }}</span>
    <select
      class="campo max-w-64"
      :value="rs.cuentaActiva"
      :aria-label="t('Cuenta')"
      @change="cambiar"
    >
      <option v-for="a in rs.cuentas" :key="a.direccion" :value="a.direccion">{{ a.direccion }}</option>
    </select>
  </label>
</template>
