import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { KanbanBoardsPageComponent } from './kanban-boards-page.component';
import { BoardService } from '../../core/api/board.service';
import { BoardDto } from '../../core/api/board.model';
import { ProjectService } from '../../core/api/project.service';
import { createFakeProjectService } from '../../testing/fake-project-service';

function createFakeBoardService(boards: BoardDto[]) {
  const reload = jest.fn();
  return {
    boardsResource: () => ({
      value: signal<BoardDto[]>(boards),
      isLoading: signal(false),
      error: signal(undefined),
      reload
    }),
    create: jest.fn(),
    // Not exercised directly here (selecting a board would render <chronos-kanban-board>, which
    // needs this), but present so an incidental extra change-detection pass doesn't blow up.
    boardDetailResource: () => ({ value: signal(undefined), isLoading: signal(false), error: signal(undefined), reload: jest.fn() }),
    reloadSpy: reload
  };
}

describe('KanbanBoardsPageComponent', () => {
  function setup(fakeService: ReturnType<typeof createFakeBoardService>, boardIdQueryParam?: string) {
    TestBed.configureTestingModule({
      imports: [KanbanBoardsPageComponent],
      providers: [
        { provide: BoardService, useValue: fakeService },
        { provide: ProjectService, useValue: createFakeProjectService() },
        provideRouter([])
      ]
    });

    const fixture = TestBed.createComponent(KanbanBoardsPageComponent);
    if (boardIdQueryParam) fixture.componentRef.setInput('boardId', boardIdQueryParam);
    fixture.detectChanges();
    return fixture;
  }

  it('creates a board without a project id, reloads, and selects the new board', () => {
    const fakeService = createFakeBoardService([]);
    fakeService.create.mockReturnValue(of('board-9'));
    const fixture = setup(fakeService);
    fixture.componentInstance['newBoardName'].set('Marketing');

    fixture.componentInstance.onCreateBoard(new Event('submit'));

    expect(fakeService.create).toHaveBeenCalledWith({ name: 'Marketing', projectId: null });
    expect(fakeService.reloadSpy).toHaveBeenCalled();
    expect(fixture.componentInstance['selectedBoardId']()).toBe('board-9');
  });

  it('does not submit an empty board name', () => {
    const fakeService = createFakeBoardService([]);
    const fixture = setup(fakeService);

    fixture.componentInstance.onCreateBoard(new Event('submit'));

    expect(fakeService.create).not.toHaveBeenCalled();
  });

  it('surfaces the server error on failed creation', () => {
    const fakeService = createFakeBoardService([]);
    fakeService.create.mockReturnValue(throwError(() => ({ error: 'Board limit reached' })));
    const fixture = setup(fakeService);
    fixture.componentInstance['newBoardName'].set('Too many');

    fixture.componentInstance.onCreateBoard(new Event('submit'));

    expect(fixture.componentInstance['error']()).toBe('Board limit reached');
  });

  it('creates a board linked to the picked project', () => {
    const fakeService = createFakeBoardService([]);
    fakeService.create.mockReturnValue(of('board-10'));
    const fixture = setup(fakeService);
    fixture.componentInstance['newBoardName'].set('Line 3 board');
    fixture.componentInstance['newBoardProjectId'].set('project-1');

    fixture.componentInstance.onCreateBoard(new Event('submit'));

    expect(fakeService.create).toHaveBeenCalledWith({ name: 'Line 3 board', projectId: 'project-1' });
    expect(fixture.componentInstance['newBoardProjectId']()).toBeNull();
  });

  it('preselects the board named by the ?boardId= query param', () => {
    const fixture = setup(createFakeBoardService([]), 'board-from-gantt');

    expect(fixture.componentInstance['selectedBoardId']()).toBe('board-from-gantt');
  });

  it('opens the first board when no board is selected or requested', () => {
    const fixture = setup(createFakeBoardService([
      { id: 'board-a', organizationId: 'org-1', name: 'A', projectId: null },
      { id: 'board-b', organizationId: 'org-1', name: 'B', projectId: null }
    ]));

    expect(fixture.componentInstance['selectedBoardId']()).toBeNull();
    expect(fixture.componentInstance['activeBoardId']()).toBe('board-a');
  });

  it('drops a deleted board at once, opens the next one and forgets the address that asked for it', () => {
    const fakeService = createFakeBoardService([
      { id: 'board-a', organizationId: 'org-1', name: 'A', projectId: null },
      { id: 'board-b', organizationId: 'org-1', name: 'B', projectId: null }
    ]);
    const fixture = setup(fakeService, 'board-a');
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.onDeleted('board-a');
    fixture.detectChanges();

    expect(fixture.componentInstance['activeBoardId']()).toBe('board-b');
    expect(Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.chip')).map((chip) => chip.textContent!.trim())).toEqual(['B']);
    expect(fakeService.reloadSpy).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { boardId: null }, replaceUrl: true }));
  });

  it('is back to the empty state after the last board is deleted', () => {
    const fixture = setup(createFakeBoardService([{ id: 'board-a', organizationId: 'org-1', name: 'A', projectId: null }]));

    fixture.componentInstance.onDeleted('board-a');
    fixture.detectChanges();

    expect(fixture.componentInstance['activeBoardId']()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No boards yet');
  });
});
