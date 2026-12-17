import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ngXrayInterceptor, provideNgXray } from 'ng-xray-vision';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([ngXrayInterceptor])),
    provideNgXray(),
  ],
};
