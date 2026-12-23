import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { apiResource } from './api-resource';

describe('apiResource', () => {
  async function setup() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const board = signal<{ projectId: string | null }>({ projectId: 'p1' });
    const project = TestBed.runInInjectionContext(() =>
      apiResource<string>(() => (board().projectId ? `/api/projects/${board().projectId}` : undefined))
    );
    const answer = async (url: string, body: string) => {
      TestBed.tick();
      http.expectOne(url).flush(body);
      await Promise.resolve();
      TestBed.tick();
    };
    await answer('/api/projects/p1', 'first');
    return { http, board, project, answer };
  }

  it('keeps its value, without asking again, when the source changes but the url does not', async () => {
    const { http, board, project } = await setup();

    board.set({ projectId: 'p1' });
    TestBed.tick();

    http.expectNone('/api/projects/p1');
    expect(project.value()).toBe('first');
  });

  it('asks again for another url, and when told to reload', async () => {
    const { board, project, answer } = await setup();

    project.reload();
    await answer('/api/projects/p1', 'again');
    expect(project.value()).toBe('again');

    board.set({ projectId: 'p2' });
    await answer('/api/projects/p2', 'second');
    expect(project.value()).toBe('second');

    board.set({ projectId: null });
    TestBed.tick();
    expect(project.value()).toBeUndefined();
  });
});
