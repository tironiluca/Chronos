import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { LoginResult } from './core/auth/auth.model';

describe('AppComponent', () => {
  function linksFor(session: Partial<LoginResult>): string[] {
    localStorage.setItem('chronos.session', JSON.stringify({ userId: 'u1', displayName: 'Ada', role: 'Employee', token: 't', ...session }));
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    return [...fixture.nativeElement.querySelectorAll('.nav-item')].map((link: HTMLElement) => link.textContent!.trim());
  }

  afterEach(() => localStorage.clear());

  // The first one is a session stored before group Admins existed.
  it.each<[string, Partial<LoginResult>, string[]]>([
    ['an Employee', {}, []],
    ['an Admin', { role: 'Admin', isGroupAdmin: false }, ['Invitations']],
    ['a group Admin, whatever their role', { role: 'Employee', isGroupAdmin: true }, ['Group leave']]
  ])('shows %s the pages for them', (_who, session, special) => {
    const links = linksFor(session);

    expect(links).toContain('Leave');
    expect(links.filter((link) => ['Group leave', 'Invitations'].includes(link))).toEqual(special);
  });
});
