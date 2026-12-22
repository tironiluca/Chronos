import { EnvironmentProviders, Provider } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';

// The public demo's providers and interceptors: none in a normal build. The `demo` configuration
// (angular.json) swaps this file for demo.on.ts, so no demo code or data reaches a deployment.
export const DEMO_PROVIDERS: (Provider | EnvironmentProviders)[] = [];
export const DEMO_INTERCEPTORS: HttpInterceptorFn[] = [];
