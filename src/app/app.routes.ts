import { Routes } from '@angular/router';
import { EstudioComponent } from './estudio/estudio';

// O estúdio é a home: era o que "BIT Studio.dc.html" fazia sendo o único
// arquivo do projeto, e continua sendo o que se abre ao entrar.
export const routes: Routes = [
  { path: '', component: EstudioComponent, title: 'BIT Studio' },
  { path: '**', redirectTo: '' },
];
