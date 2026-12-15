import { createRouter, createWebHistory } from 'vue-router'
import Buscar from './vistas/Buscar.vue'
import Partida from './vistas/Partida.vue'
import Crear from './vistas/Crear.vue'
import Perfil from './vistas/Perfil.vue'
import Ajustes from './vistas/Ajustes.vue'

// Rutas limpias (/partida/…). En Pages, el build genera además 404.html con
// la misma app para que recargar o entrar por un enlace directo no rompa.
export default createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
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
