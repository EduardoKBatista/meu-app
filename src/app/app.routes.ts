import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'home',
    pathMatch: 'full',
  },
  {
    path: 'home',
    loadComponent: () =>
      import('./home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'medicamentos',
    loadComponent: () =>
      import('./medicamentos/medicamentos.page').then(
        (m) => m.MedicamentosPage
      ),
  },
  {
    path: 'lembretes',
    loadComponent: () =>
      import('./lembretes/lembretes.page').then(
        (m) => m.LembretesPage
      ),
  },
  {
    path: 'perfil',
    loadComponent: () =>
      import('./perfil/perfil.page').then(
        (m) => m.PerfilPage
      ),
  },
  {
    path: 'receitas',
    loadComponent: () => import('./receitas/receitas.page').then( m => m.ReceitasPage)
  },
];
