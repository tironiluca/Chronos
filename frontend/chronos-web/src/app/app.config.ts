import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { DEMO_INTERCEPTORS, DEMO_PROVIDERS } from './demo/demo';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    // The demo interceptor answers instead of the network, so it has to come last.
    provideHttpClient(withInterceptors([authInterceptor, ...DEMO_INTERCEPTORS])),
    ...DEMO_PROVIDERS
  ]
};
