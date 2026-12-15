import { createRouter, createWebHashHistory } from 'vue-router'
import Buscar from './vistas/Buscar.vue'
import Partida from './vistas/Partida.vue'
import Crear from './vistas/Crear.vue'
import Perfil from './vistas/Perfil.vue'
import Ajustes from './vistas/Ajustes.vue'

// Historial con almohadilla: en GitHub Pages cualquier ruta profunda da 404
// al recargar, y así funciona igual en /playgamic/ y en un dominio propio.
export default createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'buscar', component: Buscar },
    { path: '/partida/:id', name: 'partida', component: Partida },
    { path: '/crear', name: 'crear', component: Crear },
    { path: '/perfil', name: 'perfil', component: Perfil },
    { path: '/ajustes', name: 'ajustes', component: Ajustes },
    { path: '/:resto(.*)*', redirect: '/' },
  ],
  scrollBehavior() {
    return { top: 0 }
  },
})
