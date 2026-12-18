import { createI18n } from 'vue-i18n'
import { ref } from 'vue'

// Los textos viven en src/idiomas. Cada archivo exporta por defecto:
//   { idioma: 'fr', nombre: 'Français', mensajes: { 'texto original': 'traduction' } }
// Puede haber varios archivos por idioma; se mezclan automáticamente. Para
// añadir un idioma nuevo basta con crear src/idiomas/<codigo>.js (o una carpeta).
// Las claves son el texto en español; si falta una traducción se muestra en español.
const modulos = import.meta.glob('./idiomas/**/*.js', { eager: true })
const porIdioma = new Map()
for (const mod of Object.values(modulos)) {
  const m = mod && mod.default ? mod.default : mod
  if (!m || !m.idioma) continue
  const codigo = String(m.idioma)
  if (!porIdioma.has(codigo)) porIdioma.set(codigo, { codigo, nombre: codigo, mensajes: {} })
  const item = porIdioma.get(codigo)
  if (m.nombre) item.nombre = String(m.nombre)
  if (m.mensajes && typeof m.mensajes === 'object') Object.assign(item.mensajes, m.mensajes)
}
export const IDIOMAS = [...porIdioma.values()]

const CLAVE_IDIOMA = 'playgamic:idioma'
function idiomaDelNavegador() {
  try {
    const lista = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language || 'es']
    for (const idiomaNav of lista) {
      const base = String(idiomaNav || '').toLowerCase().split('-')[0]
      if (base && porIdioma.has(base)) return base
    }
  } catch (e) { /* sin navigator */ }
  return porIdioma.has('es') ? 'es' : (IDIOMAS[0]?.codigo || 'es')
}

function idiomaInicial() {
  try {
    const g = localStorage.getItem(CLAVE_IDIOMA)
    if (g && porIdioma.has(g)) return g
  } catch (e) { /* sin almacenamiento */ }
  return idiomaDelNavegador()
}

export function idiomaElegido() {
  try {
    const g = localStorage.getItem(CLAVE_IDIOMA)
    return Boolean(g && porIdioma.has(g))
  } catch (e) {
    return false
  }
}

export const idioma = ref(idiomaInicial())

const messages = {}
for (const item of IDIOMAS) messages[item.codigo] = item.mensajes

export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: idioma.value,
  fallbackLocale: 'es',
  messages,
  missingWarn: false,
  fallbackWarn: false,
})

export function cambiarIdioma(codigo) {
  const c = String(codigo || '')
  if (!porIdioma.has(c)) return false
  idioma.value = c
  i18n.global.locale.value = c
  try { localStorage.setItem(CLAVE_IDIOMA, c) } catch (e) { /* nada */ }
  try { document.documentElement.lang = c } catch (e) { /* nada */ }
  return true
}

try { if (typeof document !== 'undefined') document.documentElement.lang = idioma.value } catch (e) { /* nada */ }

// Para usar en módulos JS fuera de componentes (lee idioma.value para ser reactivo).
export function t(...args) {
  void idioma.value
  return i18n.global.t(...args)
}

export const locale = idioma
