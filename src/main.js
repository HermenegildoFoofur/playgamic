import { createApp } from 'vue'
import App from './App.vue'
import router from './router.js'
import { cargar, procesarRetorno } from './rs.js'
import { i18n } from './i18n.js'
import './estilos.css'
import '@fortawesome/fontawesome-free/css/all.min.css'

cargar()

// Si volvemos del permiso (?code=&state=) se canjea antes de montar: así la
// primera vista ya sabe si el almacén quedó conectado.
procesarRetorno().finally(() => {
  createApp(App).use(i18n).use(router).mount('#app')
})

// PWA: se registra solo en compilación (en desarrollo molesta el caché).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch(() => {})
  })
}
