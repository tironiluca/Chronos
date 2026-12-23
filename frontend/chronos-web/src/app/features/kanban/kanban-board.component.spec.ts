import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { KanbanBoardComponent } from './kanban-board.component';
import { NameEditorComponent } from '../../shared/ui/name-editor.component';
import { BoardService } from '../../core/api/board.service';
import { UserService } from '../../core/api/user.service';
import { BoardDetailDto } from '../../core/api/board.model';
import { ProjectService } from '../../core/api/project.service';
import { createFakeProjectService, makeProject, makeTask } from '../../testing/fake-project-service';
import { createFakeUserService } from '../../testing/fake-user-service';

const board: BoardDetailDto = {
  id: 'board-1',
  organizationId: 'org-1',
  name: 'Sprint board',
  projectId: null,
  columns: [
    { id: 'col-1', boardId: 'board-1', name: 'To do', order: 0, cards: [{ id: 'card-1', columnId: 'col-1', title: 'Task A', assignedUserId: null, ganttTaskId: null }] }
  ]
};

function createFakeBoardService(boardValue: BoardDetailDto = board) {
  const reload = jest.fn();
  return {
    boardDetailResource: () => ({
      value: signal<BoardDetailDto | undefined>(boardValue),
      isLoading: signal(false),
      error: signal(undefined),
      reload
    }),
    createColumn: jest.fn().mockReturnValue(of('col-2')),
    createCard: jest.fn().mockReturnValue(of('card-2')),
    assignCardUser: jest.fn().mockReturnValue(of(undefined)),
    moveCard: jest.fn().mockReturnValue(of(undefined)),
    rename: jest.fn().mockReturnValue(of(undefined)),
    delete: jest.fn().mockReturnValue(of(undefined)),
    renameColumn: jest.fn().mockReturnValue(of(undefined)),
    deleteColumn: jest.fn().mockReturnValue(of(undefined)),
    renameCard: jest.fn().mockReturnValue(of(undefined)),
    deleteCard: jest.fn().mockReturnValue(of(undefined)),
    reloadSpy: reload
  };
}

describe('KanbanBoardComponent', () => {
  function setup(
    fakeBoardService: ReturnType<typeof createFakeBoardService>,
    fakeUserService: Partial<Record<keyof UserService, unknown>> = createFakeUserService(),
    fakeProjectService = createFakeProjectService()
  ) {
    TestBed.configureTestingModule({
      imports: [KanbanBoardComponent],
      providers: [
        { provide: BoardService, useValue: fakeBoardService },
        { provide: UserService, useValue: fakeUserService },
        { provide: ProjectService, useValue: fakeProjectService },
        provideRouter([])
      ]
    });

    const fixture = TestBed.createComponent(KanbanBoardComponent);
    fixture.componentRef.setInput('boardId', 'board-1');
    fixture.detectChanges();
    return fixture;
  }

  it('creates a column with the next order index and reloads', () => {
    const fakeBoardService = createFakeBoardService();
    const fixture = setup(fakeBoardService);
    fixture.componentInstance['newColumnName'].set('Done');

    fixture.componentInstance.onCreateColumn(new Event('submit'), board);

    expect(fakeBoardService.createColumn).toHaveBeenCalledWith('board-1', { name: 'Done', order: 1 });
    expect(fakeBoardService.reloadSpy).toHaveBeenCalled();
  });

  it('offers every directory user in each card\'s assignee picker', () => {
    const fixture = setup(createFakeBoardService());

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[aria-label="Assignee for Task A"]');
    expect(Array.from(select.options).map((o) => o.textContent?.trim())).toEqual(['Unassigned', 'Anna', 'Bruno']);
  });

  it('assigns the picked user and reloads', () => {
    const fakeBoardService = createFakeBoardService();
    const fixture = setup(fakeBoardService);

    fixture.componentInstance.assign('board-1', 'col-1', 'card-1', 'user-2');

    expect(fakeBoardService.assignCardUser).toHaveBeenCalledWith('board-1', 'col-1', 'card-1', { userId: 'user-2' });
    expect(fakeBoardService.reloadSpy).toHaveBeenCalled();
  });

  it('unassigns a card by sending a null userId', () => {
    const fakeBoardService = createFakeBoardService();
    const fixture = setup(fakeBoardService);

    fixture.componentInstance.assign('board-1', 'col-1', 'card-1', null);

    expect(fakeBoardService.assignCardUser).toHaveBeenCalledWith('board-1', 'col-1', 'card-1', { userId: null });
  });

  it('surfaces the server error when assignment fails', () => {
    const fakeBoardService = createFakeBoardService();
    fakeBoardService.assignCardUser.mockReturnValue(throwError(() => ({ error: "User 'x' was not found." })));
    const fixture = setup(fakeBoardService);

    fixture.componentInstance.assign('board-1', 'col-1', 'card-1', 'user-1');

    expect(fixture.componentInstance['actionError']()).toBe("User 'x' was not found.");
  });

  describe('when the board is linked to a project', () => {
    const linkedTask = makeTask({ id: 'task-1', name: 'Install PLC', startDate: '2026-01-05', endDate: '2026-01-10' });
    const project = makeProject({ id: 'project-1', code: 'L3U', tasks: [linkedTask] });
    const linkedBoard: BoardDetailDto = {
      ...board,
      projectId: 'project-1',
      columns: [
        {
          ...board.columns[0],
          cards: [{ id: 'card-1', columnId: 'col-1', title: 'Task A', assignedUserId: null, ganttTaskId: 'task-1' }]
        }
      ]
    };

    it('links to the project Gantt page and shows the linked task name on the card', () => {
      const fixture = setup(createFakeBoardService(linkedBoard), createFakeUserService(), createFakeProjectService([project]));
      const element: HTMLElement = fixture.nativeElement;

      const links = Array.from(element.querySelectorAll('a')).map((a) => a.textContent?.trim());
      expect(links).toContain('Gantt: L3U ›');
      expect(links).toContain('↳ Install PLC');
    });

    it('creates a card linked to the selected Gantt task', () => {
      const fakeBoardService = createFakeBoardService(linkedBoard);
      const fixture = setup(fakeBoardService, createFakeUserService(), createFakeProjectService([project]));
      fixture.componentInstance.setNewCardTitle('col-1', 'Wire cabinet');
      fixture.componentInstance.setNewCardTask('col-1', 'task-1');

      fixture.componentInstance.onCreateCard(new Event('submit'), 'board-1', 'col-1');

      expect(fakeBoardService.createCard).toHaveBeenCalledWith('board-1', 'col-1', { title: 'Wire cabinet', ganttTaskId: 'task-1' });
      expect(fixture.componentInstance['newCardTaskIds']()['col-1']).toBe('');
    });
  });

  it('does not fetch a project or offer task linking for a standalone board', () => {
    const fakeProjectService = createFakeProjectService();
    const fixture = setup(createFakeBoardService(), createFakeUserService(), fakeProjectService);

    expect(fakeProjectService.requestedIds[0]()).toBeNull();
    expect(fixture.nativeElement.querySelector('select[aria-label="Linked Gantt task"]')).toBeNull();
  });

  it('creates an unlinked card when no task is selected', () => {
    const fakeBoardService = createFakeBoardService();
    const fixture = setup(fakeBoardService);
    fixture.componentInstance.setNewCardTitle('col-1', 'Loose card');

    fixture.componentInstance.onCreateCard(new Event('submit'), 'board-1', 'col-1');

    expect(fakeBoardService.createCard).toHaveBeenCalledWith('board-1', 'col-1', { title: 'Loose card', ganttTaskId: null });
  });

  describe('moving cards', () => {
    const twoColumnBoard: BoardDetailDto = {
      ...board,
      columns: [...board.columns, { id: 'col-2', boardId: 'board-1', name: 'Done', order: 1, cards: [] }]
    };

    function dragEvent(type: string): DragEvent {
      const event = new Event(type, { bubbles: true, cancelable: true }) as DragEvent;
      Object.defineProperty(event, 'dataTransfer', { value: { setData: jest.fn(), effectAllowed: 'none' } });
      return event;
    }

    it('offers only the other columns as move targets', () => {
      const fixture = setup(createFakeBoardService(twoColumnBoard));

      const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[aria-label="Move Task A"]');
      expect(Array.from(select.options).map((o) => o.textContent?.trim())).toEqual(['Move…', 'Done']);
    });

    it('hides the move picker on a single-column board', () => {
      const fixture = setup(createFakeBoardService());

      expect(fixture.nativeElement.querySelector('select[aria-label="Move Task A"]')).toBeNull();
    });

    it('moves a card picked from the select and reloads', () => {
      const fakeBoardService = createFakeBoardService(twoColumnBoard);
      const fixture = setup(fakeBoardService);
      const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[aria-label="Move Task A"]');

      select.value = 'col-2';
      select.dispatchEvent(new Event('change'));

      expect(fakeBoardService.moveCard).toHaveBeenCalledWith('board-1', 'col-1', 'card-1', { targetColumnId: 'col-2', beforeCardId: null });
      expect(fakeBoardService.reloadSpy).toHaveBeenCalled();
      expect(select.value).toBe('');
    });

    it('moves a card dropped onto another column', () => {
      const fakeBoardService = createFakeBoardService(twoColumnBoard);
      const fixture = setup(fakeBoardService);
      const element: HTMLElement = fixture.nativeElement;
      const [, doneColumn] = Array.from(element.querySelectorAll<HTMLElement>('.kanban-column'));

      element.querySelector('.kanban-card')!.dispatchEvent(dragEvent('dragstart'));
      const over = dragEvent('dragover');
      doneColumn.dispatchEvent(over);
      fixture.detectChanges();
      expect(over.defaultPrevented).toBe(true);
      expect(doneColumn.classList).toContain('kanban-column-drop');

      doneColumn.dispatchEvent(dragEvent('drop'));

      expect(fakeBoardService.moveCard).toHaveBeenCalledWith('board-1', 'col-1', 'card-1', { targetColumnId: 'col-2', beforeCardId: null });
    });

    it('does not accept a drop back onto the card\'s own column', () => {
      const fakeBoardService = createFakeBoardService(twoColumnBoard);
      const fixture = setup(fakeBoardService);
      const element: HTMLElement = fixture.nativeElement;
      const [todoColumn] = Array.from(element.querySelectorAll<HTMLElement>('.kanban-column'));

      element.querySelector('.kanban-card')!.dispatchEvent(dragEvent('dragstart'));
      const over = dragEvent('dragover');
      todoColumn.dispatchEvent(over);
      todoColumn.dispatchEvent(dragEvent('drop'));

      expect(over.defaultPrevented).toBe(false);
      expect(fakeBoardService.moveCard).not.toHaveBeenCalled();
    });

    // "To do" with A, B and C, 100 px high each, and "Done" with D.
    const sortable: BoardDetailDto = {
      ...board,
      columns: [
        { ...board.columns[0], cards: ['A', 'B', 'C'].map((title) => ({ ...board.columns[0].cards[0], id: title, title })) },
        { ...board.columns[0], id: 'col-2', name: 'Done', order: 1, cards: [{ ...board.columns[0].cards[0], id: 'D', columnId: 'col-2', title: 'D' }] }
      ]
    };

    function setupSortable() {
      const fakeBoardService = createFakeBoardService(sortable);
      const fixture = setup(fakeBoardService);
      const columns = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.kanban-column'));
      const card = (id: string) => fixture.nativeElement.querySelector(`[data-card-id="${id}"]`) as HTMLElement;
      for (const column of columns)
        column.querySelectorAll('.kanban-card').forEach((element, i) => {
          element.getBoundingClientRect = () => ({ top: i * 100, height: 100 }) as DOMRect;
        });
      const drag = (id: string) => card(id).dispatchEvent(dragEvent('dragstart'));
      const over = (column: number, clientY: number) => {
        const event = Object.assign(dragEvent('dragover'), { clientY });
        columns[column].dispatchEvent(event);
        fixture.detectChanges();
        return event.defaultPrevented;
      };
      const drop = (column: number) => columns[column].dispatchEvent(dragEvent('drop'));
      return { fixture, fakeBoardService, columns, card, drag, over, drop };
    }

    it('drops a card above the one whose upper half it is over, showing a line there', () => {
      const { fakeBoardService, columns, card, drag, over, drop } = setupSortable();
      drag('C');

      expect(over(0, 120)).toBe(true);
      expect(card('B').classList).toContain('drop-before');
      expect(card('C').classList).toContain('dragging');
      expect(columns[0].classList).not.toContain('kanban-column-drop');
      over(0, 40);
      expect(card('B').classList).not.toContain('drop-before');
      drop(0);

      expect(fakeBoardService.moveCard.mock.calls).toEqual([['board-1', 'col-1', 'C', { targetColumnId: 'col-1', beforeCardId: 'A' }]]);
    });

    it('drops below the last card, and between the cards of another column', () => {
      const { fakeBoardService, columns, drag, over, drop } = setupSortable();
      drag('A');
      expect(over(0, 260)).toBe(true);
      expect(columns[0].querySelector('.kanban-cards')!.classList).toContain('drop-end');
      drop(0);

      drag('A');
      expect(over(1, 10)).toBe(true);
      expect(columns[1].classList).toContain('kanban-column-drop');
      drop(1);

      expect(fakeBoardService.moveCard.mock.calls.map((call) => call[3])).toEqual([
        { targetColumnId: 'col-1', beforeCardId: null },
        { targetColumnId: 'col-2', beforeCardId: 'D' }
      ]);
    });

    it('does nothing where the card already is', () => {
      const { fakeBoardService, drag, over, drop } = setupSortable();
      drag('B');

      expect(over(0, 120)).toBe(false); // above itself
      expect(over(0, 220)).toBe(false); // above the next one
      drop(0);

      expect(fakeBoardService.moveCard).not.toHaveBeenCalled();
    });

    it('forgets the place when the pointer leaves the column, not when it moves over a card', () => {
      const { columns, card, drag, over, fixture } = setupSortable();
      const leave = (relatedTarget: Element | null) => {
        columns[0].dispatchEvent(Object.assign(dragEvent('dragleave'), { relatedTarget }));
        fixture.detectChanges();
      };
      drag('C');
      over(0, 10);

      leave(card('B'));
      expect(card('A').classList).toContain('drop-before');
      leave(document.body);
      expect(card('A').classList).not.toContain('drop-before');

      over(1, 10);
      leave(columns[1]);
      expect(card('D').classList).toContain('drop-before');
    });

    it('moves a card up, down and to the top without dragging, offering only what applies', () => {
      const { fixture, fakeBoardService } = setupSortable();
      const select = (title: string) => fixture.nativeElement.querySelector(`select[aria-label="Move ${title}"]`) as HTMLSelectElement;
      const options = (title: string) => Array.from(select(title).options).map((o) => o.textContent!.trim());
      const pick = (title: string, value: string) => {
        select(title).value = value;
        select(title).dispatchEvent(new Event('change'));
      };
      expect(['A', 'B', 'C'].map(options)).toEqual([
        ['Move…', 'Down', 'Done'],
        ['Move…', 'Up', 'Down', 'Done'],
        ['Move…', 'To the top', 'Up', 'Done']
      ]);

      pick('A', 'down');
      pick('B', 'down');
      pick('C', 'up');
      pick('C', 'top');

      expect(fakeBoardService.moveCard.mock.calls.map((call) => [call[2], call[3].targetColumnId, call[3].beforeCardId])).toEqual([
        ['A', 'col-1', 'C'],
        ['B', 'col-1', null],
        ['C', 'col-1', 'B'],
        ['C', 'col-1', 'A']
      ]);
    });

    it('surfaces the server error when a move fails', () => {
      const fakeBoardService = createFakeBoardService(twoColumnBoard);
      fakeBoardService.moveCard.mockReturnValue(throwError(() => ({ error: "Column 'x' was not found." })));
      const fixture = setup(fakeBoardService);

      fixture.componentInstance.moveCard('board-1', 'col-1', 'card-1', 'col-2');

      expect(fixture.componentInstance['actionError']()).toBe("Column 'x' was not found.");
    });
  });

  it('gives a new column an order of its own after one in the middle was deleted', () => {
    const [first] = board.columns;
    const gap = { ...board, columns: [first, { ...first, id: 'col-3', name: 'Done', order: 2, cards: [] }] };
    const fakeBoardService = createFakeBoardService(gap);
    const fixture = setup(fakeBoardService);
    fixture.componentInstance['newColumnName'].set('Archive');

    fixture.componentInstance.onCreateColumn(new Event('submit'), gap);

    expect(fakeBoardService.createColumn).toHaveBeenCalledWith('board-1', { name: 'Archive', order: 3 });
  });

  function editors(fixture: ReturnType<typeof setup>) {
    const all = fixture.debugElement.queryAll(By.directive(NameEditorComponent)).map((d) => d.componentInstance as NameEditorComponent);
    return { boardName: all[0], columnName: all[1], cardName: all[2] };
  }

  it('renames the board, a column and a card, and tells the page about the board', () => {
    const fakeBoardService = createFakeBoardService();
    const fixture = setup(fakeBoardService);
    let renamed = 0;
    fixture.componentInstance.renamed.subscribe(() => renamed++);
    const { boardName, columnName, cardName } = editors(fixture);

    boardName.renamed.emit('Sprint 2');
    columnName.renamed.emit('Backlog');
    cardName.renamed.emit('Task B');

    expect(fakeBoardService.rename).toHaveBeenCalledWith('board-1', { name: 'Sprint 2' });
    expect(fakeBoardService.renameColumn).toHaveBeenCalledWith('board-1', 'col-1', { name: 'Backlog' });
    expect(fakeBoardService.renameCard).toHaveBeenCalledWith('board-1', 'col-1', 'card-1', { title: 'Task B' });
    expect(fakeBoardService.reloadSpy).toHaveBeenCalledTimes(3);
    expect(renamed).toBe(1);
  });

  it('deletes a card, an empty column and the board, which leaves the rest to the page', () => {
    const fakeBoardService = createFakeBoardService();
    const fixture = setup(fakeBoardService);
    const deleted: string[] = [];
    fixture.componentInstance.deleted.subscribe((id) => deleted.push(id));
    const { boardName, columnName, cardName } = editors(fixture);

    expect(boardName.deleteQuestion()).toBe('Delete this board and its card?');
    expect(columnName.deleteBlocked()).toBe('Move or delete its cards first.');
    cardName.deleted.emit();
    columnName.deleted.emit();
    expect(fakeBoardService.reloadSpy).toHaveBeenCalledTimes(2);
    boardName.deleted.emit();

    expect(fakeBoardService.deleteCard).toHaveBeenCalledWith('board-1', 'col-1', 'card-1');
    expect(fakeBoardService.deleteColumn).toHaveBeenCalledWith('board-1', 'col-1');
    expect(fakeBoardService.delete).toHaveBeenCalledWith('board-1');
    expect(fakeBoardService.reloadSpy).toHaveBeenCalledTimes(2);
    expect(deleted).toEqual(['board-1']);
  });

  it('shows why a delete was refused, and reloads what may have changed', () => {
    const fakeBoardService = createFakeBoardService();
    fakeBoardService.deleteCard.mockReturnValue(throwError(() => ({ error: "Card 'card-1' was not found." })));
    const fixture = setup(fakeBoardService);

    editors(fixture).cardName.deleted.emit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.error').textContent).toContain("Card 'card-1' was not found.");
    expect(fakeBoardService.reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('cannot be dragged while its title is being edited', () => {
    const fixture = setup(createFakeBoardService());
    const card: HTMLElement = fixture.nativeElement.querySelector('.kanban-card');
    expect(card.getAttribute('draggable')).toBe('true');

    card.querySelector<HTMLButtonElement>('button[aria-label="Rename or delete Task A"]')!.click();
    fixture.detectChanges();

    expect(card.getAttribute('draggable')).toBe('false');
  });
});
