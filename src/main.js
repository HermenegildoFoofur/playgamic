import { createApp } from 'vue'
import App from './App.vue'
import router from './router.js'
import { cargar, procesarRetorno, configurado } from './rs.js'
import { i18n } from './i18n.js'
import './estilos.css'
import '@fortawesome/fontawesome-free/css/all.min.css'

// ?cargando=true (o ?cargando=1) deja la pantalla de carga quieta para poder
// ver la animación, sin montar la app encima.
const soloCargando = (() => {
  try {
    const v = new URLSearchParams(location.search).get('cargando')
    return v === 'true' || v === '1'
  } catch (e) {
    return false
  }
})()

if (!soloCargando) {
  cargar()

  // La app se monta siempre, aunque el servidor tarde o falle al canjear el
  // permiso: nunca se queda una pestaña en blanco esperando la respuesta.
  createApp(App).use(i18n).use(router).mount('#app')

  // Si volvemos del permiso (?code=&state=) se canjea en cuanto arranca.
  procesarRetorno().finally(() => {
    if (configurado() && ['conectar', 'conectar-otro'].includes(router.currentRoute.value.name)) router.replace('/')
  }).catch(() => {})
}

// PWA: se registra solo en compilación (en desarrollo molesta el caché).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch(() => {})
  })
}
