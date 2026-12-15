import { createApp } from 'vue'
import App from './App.vue'
import router from './router.js'
import { cargar, procesarRetorno } from './rs.js'
import './estilos.css'

cargar()

// Si volvemos del permiso (?code=&state=) se canjea antes de montar: así la
// primera vista ya sabe si el almacén quedó conectado.
procesarRetorno().finally(() => {
  createApp(App).use(router).mount('#app')
})
