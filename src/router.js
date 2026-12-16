import { createRouter, createWebHistory } from 'vue-router'
import { configurado } from './rs.js'
import Buscar from './vistas/Buscar.vue'
import Partida from './vistas/Partida.vue'
import Crear from './vistas/Crear.vue'
import Perfil from './vistas/Perfil.vue'
import Ajustes from './vistas/Ajustes.vue'
import Conectar from './vistas/Conectar.vue'
import Jugador from './vistas/Jugador.vue'

// Rutas limpias (/partida/…). En Pages, el build genera además 404.html con
// la misma app para que recargar o entrar por un enlace directo no rompa.
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'buscar', component: Buscar },
    { path: '/partida/:id', name: 'partida', component: Partida },
    { path: '/crear', name: 'crear', component: Crear },
    { path: '/perfil', name: 'perfil', component: Perfil },
    { path: '/ajustes', name: 'ajustes', component: Ajustes },
    { path: '/conectar', name: 'conectar', component: Conectar },
    { path: '/jugador/:host/:usuario', name: 'jugador', component: Jugador },
    { path: '/:resto(.*)*', redirect: '/' },
  ],
  scrollBehavior() {
    return { top: 0 }
  },
})

// Sin los dos almacenes conectados no se entra en la app: primero el asistente.
// El perfil público (lectura anónima de public/playgamic/…) sí se abre sin conectar.
router.beforeEach((to) => {
  if (!configurado() && !['conectar', 'jugador', 'partida'].includes(to.name)) return { name: 'conectar' }
  return true
})

export default router
