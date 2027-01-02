import { createRouter, createWebHistory } from 'vue-router'
import { configurado, rs } from './rs.js'
import Buscar from './vistas/Buscar.vue'
import Partida from './vistas/Partida.vue'
import Crear from './vistas/Crear.vue'
import Perfil from './vistas/Perfil.vue'
import Ajustes from './vistas/Ajustes.vue'
import Conectar from './vistas/Conectar.vue'
import Jugador from './vistas/Jugador.vue'
import Privada from './vistas/Privada.vue'
import Mensaje from './vistas/Mensaje.vue'
import Comunidad from './vistas/Comunidad.vue'
import Acerca from './vistas/Acerca.vue'
import Notificaciones from './vistas/Notificaciones.vue'
import PartidasJugador from './vistas/PartidasJugador.vue'
import HistorialJugador from './vistas/HistorialJugador.vue'
import RegistrarJugada from './vistas/RegistrarJugada.vue'
import DetalleJugada from './vistas/DetalleJugada.vue'
import Logros from './vistas/Logros.vue'
import Grupo from './vistas/Grupo.vue'
import Administracion from './vistas/Administracion.vue'
import { puedeEscribirConfig } from './configServidor.js'

// Rutas limpias (/partida/…). En Pages, el build genera además 404.html con
// la misma app para que recargar o entrar por un enlace directo no rompa.
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'buscar', component: Buscar },
    { path: '/partida/:id', name: 'partida', component: Partida },
    { path: '/crear', name: 'crear', component: Crear },
    { path: '/editar/:id', name: 'editar', component: Crear },
    { path: '/perfil', name: 'perfil', component: Perfil },
    { path: '/ajustes', name: 'ajustes', component: Ajustes },
    { path: '/administracion', name: 'administracion', component: Administracion },
    { path: '/conectar', name: 'conectar', component: Conectar },
    { path: '/conectar/otro-servidor', name: 'conectar-otro', component: Conectar },
    { path: '/jugador/:host/:usuario', name: 'jugador', component: Jugador },
    { path: '/jugador/:host/:usuario/partidas', name: 'jugador-partidas', component: PartidasJugador },
    { path: '/jugador/:host/:usuario/historial', name: 'historial-jugador', component: HistorialJugador },
    { path: '/jugador/:host/:usuario/historial/:id', name: 'historial-jugada', component: DetalleJugada },
    { path: '/historial/nueva', name: 'historial-nueva', component: RegistrarJugada },
    { path: '/privada/:host/:usuario/:id', name: 'privada', component: Privada },
    { path: '/mensaje/:host/:usuario', name: 'mensaje', component: Mensaje },
    { path: '/comunidad', name: 'comunidad', component: Comunidad },
    { path: '/grupo/:id', name: 'grupo', component: Grupo },
    { path: '/logros', name: 'logros', component: Logros },
    { path: '/acerca', name: 'acerca', component: Acerca },
    { path: '/notificaciones', name: 'notificaciones', component: Notificaciones },
    { path: '/:resto(.*)*', redirect: '/' },
  ],
  scrollBehavior() {
    return { top: 0 }
  },
})

// Sin los dos almacenes conectados no se entra en la app: primero el asistente.
// El perfil público (lectura anónima de public/playgamic/…) sí se abre sin conectar.
router.beforeEach((to) => {
  if (!configurado() && !['conectar', 'conectar-otro', 'jugador', 'jugador-partidas', 'historial-jugador', 'historial-jugada', 'partida', 'privada', 'acerca'].includes(to.name)) return { name: 'conectar' }
  if (to.name === 'administracion' && !puedeEscribirConfig()) return { name: 'ajustes' }
  // Un mensaje a uno mismo no tiene sentido: al perfil privado.
  if (to.name === 'mensaje' && configurado()) {
    const destino = `${String(to.params.usuario || '').toLowerCase()}@${String(to.params.host || '').toLowerCase()}`
    if (destino === String(rs.almacenes.usuario?.direccion || '').toLowerCase()) return { name: 'perfil' }
  }
  return true
})

export default router
