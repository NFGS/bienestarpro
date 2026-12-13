import { Routes } from '@angular/router';
import { authGuard } from './auth/auth.guard';
import { ChangePasswordPage } from './auth/change-password.page';
import { LoginPage } from './login/login.page';
import { HomePage } from './home/home.page';

export const routes: Routes = [
  { path: 'ingresar', component: LoginPage, title: 'Ingresar · BienestarPro' },
  {
    path: 'cambiar-contrasena',
    component: ChangePasswordPage,
    canActivate: [authGuard],
    title: 'Cambiar contraseña · BienestarPro',
  },
  { path: '', component: HomePage, canActivate: [authGuard], title: 'Inicio · BienestarPro' },
  { path: '**', redirectTo: '' },
];
