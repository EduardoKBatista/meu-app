import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'lembretes',
    pathMatch: 'full',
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
    path: 'receitas',
    loadComponent: () => import('./receitas/receitas.page').then( m => m.ReceitasPage)
  },
  {
  path: 'medicamentos',
  loadComponent: () => import('./medicamentos/medicamentos.page').then(m => m.MedicamentosPage)
  }
];
