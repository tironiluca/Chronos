import { DOCUMENT, HashLocationStrategy, LocationStrategy } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { EnvironmentProviders, InjectionToken, Provider, effect, inject, provideAppInitializer } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, defer, delay, firstValueFrom, map, of } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { todayIso } from '../shared/format';
import { DemoApi } from './demo-api';
import { DemoUser, createDemoState } from './demo-data';

const DEMO_USERS = createDemoState(todayIso()).users;
const DEMO_API = new InjectionToken<DemoApi>('DemoApi', {
  providedIn: 'root',
  factory: () => new DemoApi(createDemoState(todayIso()))
});

// Long enough for loading states to show, short enough not to be in the way.
const LATENCY_MS = 120;

const demoInterceptor: HttpInterceptorFn = (req) => {
  const api = inject(DEMO_API);
  return defer(() => {
    const url = new URL(req.urlWithParams, 'http://demo');
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? null;
    return of(api.handle({ method: req.method, path: url.pathname, params: url.searchParams, body: req.body, token }));
  }).pipe(
    delay(LATENCY_MS),
    map(({ status, body }) => {
      if (status >= 400) throw new HttpErrorResponse({ status, error: body, url: req.url });
      return new HttpResponse({ status, body, url: req.url });
    })
  );
};

// See demo.ts.
export const DEMO_INTERCEPTORS: HttpInterceptorFn[] = [demoInterceptor];

export const DEMO_PROVIDERS: (Provider | EnvironmentProviders)[] = [
  // A static host only knows index.html, so routes live after the #.
  { provide: LocationStrategy, useClass: HashLocationStrategy },
  provideAppInitializer(async () => {
    const auth = inject(AuthService);
    const api = inject(DEMO_API);
    showDemoBox(auth, inject(Router), inject(DOCUMENT));
    // A returning visitor keeps the person they were, anyone else starts as the Admin.
    if (!auth.isAuthenticated() || !api.userForToken(auth.token())) await firstValueFrom(signIn(auth, DEMO_USERS[0]));
  })
];

function signIn(auth: AuthService, user: DemoUser): Observable<unknown> {
  return auth.login({ email: user.email, password: 'demo' });
}

// Says that this is a demo, and switches between people: what you see and may do depends on the
// role. Plain DOM, so the app itself carries no trace of the demo.
function showDemoBox(auth: AuthService, router: Router, document: Document): void {
  const box = document.createElement('aside');
  box.className = 'demo-box';
  box.setAttribute('aria-label', 'About this demo');
  box.innerHTML = `
    <style>
      .demo-box {
        position: fixed; right: 16px; bottom: 16px; z-index: 35; width: min(300px, calc(100vw - 32px));
        padding: 12px 14px; border: 1px solid var(--color-border-strong); border-radius: var(--radius-md);
        background: var(--color-surface); color: var(--color-text); box-shadow: var(--shadow-md);
        font-size: var(--font-size-sm); line-height: 1.45;
      }
      .demo-box summary { cursor: pointer; font-weight: 650; }
      .demo-box p { margin: 6px 0 10px; color: var(--color-text-muted); }
      .demo-box label { display: block; font-weight: 600; }
      .demo-box select { width: 100%; margin-top: 4px; }
      .demo-box:not(:has([open])) { width: auto; padding: 8px 14px; }
      /* Room to scroll the end of a page out from under the box. */
      .content::after { content: ''; display: block; height: 150px; }
      @media (max-width: 1023px) { .demo-box { bottom: calc(var(--tabbar-height) + env(safe-area-inset-bottom) + 12px); } }
    </style>
    <details>
      <summary>Demo</summary>
      <p>Invented data, all in your browser. Changes last until you reload.
        <a href="https://github.com/tironiluca/Chronos">Source</a></p>
      <label>Signed in as <select></select></label>
    </details>`;

  // Open where there's room for it, out of the way on a phone.
  box.querySelector('details')!.open = document.defaultView!.matchMedia('(min-width: 1024px)').matches;

  const select = box.querySelector('select')!;
  select.append(new Option('Nobody', ''), ...DEMO_USERS.map((user) => new Option(`${user.displayName} (${user.role})`, user.id)));
  select.options[0].hidden = true;
  effect(() => (select.value = auth.userId() ?? ''));
  select.addEventListener('change', () => {
    const user = DEMO_USERS.find((candidate) => candidate.id === select.value)!;
    const current = router.url.startsWith('/login') || router.url.startsWith('/register') ? '/leave' : router.url;
    signIn(auth, user).subscribe(async () => {
      // Leave the page and come back, so it loads again as the new person.
      await router.navigateByUrl('/login', { skipLocationChange: true });
      await router.navigateByUrl(current);
    });
  });

  document.body.appendChild(box);
}
