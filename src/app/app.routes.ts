import { Routes } from '@angular/router';

import {
  MainLayoutComponent
} from './layout/main-layout/main-layout.component';

// ==========================================
// GUARDS
// ==========================================

import { homeGuard } from './core/guards/home.guard';
import { guestGuard } from './core/guards/guest.guard';
import { adminGuard } from './core/guards/admin.guard';
import { distributorGuard } from './core/guards/distributor.guard';
import { pendingGuard } from './core/guards/pending.guard';


export const routes: Routes = [

  {
    path: '',
    component: MainLayoutComponent,

    children: [

      // ====================================
      // INICIO
      // ====================================

      {
        path: '',
        pathMatch: 'full',
        canActivate: [homeGuard],

        loadComponent: () =>
          import(
            './shared/component/home-redirect/home-redirect.component'
          ).then(m => m.HomeRedirectComponent)
      },

      // ====================================
      // AUTENTICACION
      // ====================================

      {
        path: 'login',

        canActivate: [guestGuard],

        loadComponent: () =>
          import(
            './features/auth/login/login.component'
          ).then(m => m.LoginComponent)
      },

      // ====================================
      // REGISTRO PUBLICO DESHABILITADO
      // ====================================

      {
        path: 'registro',
        redirectTo: 'login',
        pathMatch: 'full'
      },

      // ====================================
      // EMPRESAS PENDIENTES
      // ====================================

      {
        path: 'pendiente',

        canActivate: [pendingGuard],

        loadComponent: () =>
          import(
            './features/auth/pendiente/pendiente.component'
          ).then(m => m.PendienteComponent)
      },

      // ====================================
      // CATALOGO MAYORISTA
      // ====================================

      {
        path: 'catalogo',

        canActivate: [distributorGuard],

        loadComponent: () =>
          import(
            './features/catalogo/catalogo.component'
          ).then(m => m.CatalogoComponent)
      },

      // ====================================
      // ADMINISTRACION
      // ====================================

      {
        path: 'admin',

        canActivate: [adminGuard],

        canActivateChild: [adminGuard],

        children: [

          {
            path: '',
            redirectTo: 'productos',
            pathMatch: 'full'
          },

          // ====================================
          // REGISTRO MANUAL DE PRODUCTOS
          // ====================================

          {
            path: 'productos/registro',

            loadComponent: () =>
              import(
                './features/admin/productos/registro/registro.component'
              ).then(m => m.RegistroComponent)
          },

          // ====================================
          // EDITAR PRODUCTO
          // ====================================

          {
            path: 'productos/editar/:id',

            loadComponent: () =>
              import(
                './features/admin/productos/registro/registro.component'
              ).then(m => m.RegistroComponent)
          },

          // ====================================
          // INVENTARIO DE PRODUCTOS
          // ====================================

          {
            path: 'productos',

            pathMatch: 'full',

            loadComponent: () =>
              import(
                './features/admin/productos/productos.component'
              ).then(m => m.ProductosComponent)
          },

          // ====================================
          // TIPO DE CAMBIO
          // ====================================

          {
            path: 'tipo-cambio',

            loadComponent: () =>
              import(
                './features/admin/tipo-cambio/tipo-cambio.component'
              ).then(m => m.TipoCambioComponent)
          },

          // ====================================
          // NUEVO MODULO DE USUARIOS
          // ====================================

          {
            path: 'usuarios',

            loadComponent: () =>
              import(
                './features/admin/usuarios/usuarios.component'
              ).then(m => m.UsuariosComponent)
          },

          // ====================================
          // REDIRECCION ANTIGUOS DISTRIBUIDORES
          // ====================================

          {
            path: 'distribuidores',
            redirectTo: 'usuarios',
            pathMatch: 'full'
          },

          // ====================================
          // CLIENTES PARTICULARES EXISTENTES
          // ====================================

          

          // ====================================
          // SORTEOS
          // ====================================

          {
            path: 'sorteos',

            loadComponent: () =>
              import(
                './features/admin/sorteos/sorteos.component'
              ).then(m => m.SorteosComponent)
          },

          // ====================================
          // RUTAS ADMINISTRATIVAS INEXISTENTES
          // ====================================

          {
            path: '**',
            redirectTo: 'productos'
          }

        ]

      },

      // ====================================
      // RUTAS INEXISTENTES
      // ====================================

      {
        path: '**',
        redirectTo: ''
      }

    ]

  }

];