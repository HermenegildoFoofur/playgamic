<script setup>
import { computed } from 'vue'

const props = defineProps({
  texto: { type: String, default: '' },
})

const RE_ENLACE = /(https?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+)/gi

function limpiarFinal(crudo) {
  let url = crudo
  let cola = ''
  while (/[.,;:!?]$/.test(url)) {
    cola = url.slice(-1) + cola
    url = url.slice(0, -1)
  }
  while (url.endsWith(')') && ((url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length)) {
    cola = ')' + cola
    url = url.slice(0, -1)
  }
  return [url, cola]
}

function enlaceSeguro(crudo) {
  let href = crudo
  if (/^www\./i.test(href)) href = `https://${href}`
  try {
    const u = new URL(href)
    if (!['http:', 'https:'].includes(u.protocol)) return null
    if (u.username || u.password) return null
    return { href: u.href, texto: crudo }
  } catch (e) {
    return null
  }
}

const partes = computed(() => {
  const texto = String(props.texto || '')
  const salida = []
  let ultimo = 0
  for (const m of texto.matchAll(RE_ENLACE)) {
    const i = m.index ?? 0
    if (i > ultimo) salida.push({ tipo: 'texto', texto: texto.slice(ultimo, i) })
    const [crudo, cola] = limpiarFinal(m[0])
    const enlace = enlaceSeguro(crudo)
    if (enlace) {
      salida.push({ tipo: 'enlace', ...enlace })
      if (cola) salida.push({ tipo: 'texto', texto: cola })
    } else {
      salida.push({ tipo: 'texto', texto: crudo + cola })
    }
    ultimo = i + m[0].length
  }
  if (ultimo < texto.length) salida.push({ tipo: 'texto', texto: texto.slice(ultimo) })
  return salida
})
</script>

<template>
  <template v-for="(parte, i) in partes" :key="i">
    <a
      v-if="parte.tipo === 'enlace'"
      :href="parte.href"
      target="_blank"
      rel="noopener noreferrer nofollow ugc"
      class="break-all underline decoration-1 underline-offset-2 hover:opacity-80"
    >{{ parte.texto }}</a>
    <template v-else>{{ parte.texto }}</template>
  </template>
</template>
