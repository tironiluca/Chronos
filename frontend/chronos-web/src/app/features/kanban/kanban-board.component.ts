import { Component, ElementRef, afterRenderEffect, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { IconComponent } from '../../shared/ui/icon.component';
import { NameEditorComponent } from '../../shared/ui/name-editor.component';
import { BoardService } from '../../core/api/board.service';
import { UserService } from '../../core/api/user.service';
import { UserPickerComponent } from '../users/user-picker.component';
import { ProjectService } from '../../core/api/project.service';
import { BoardDetailDto, KanbanCardDto, KanbanColumnDto } from '../../core/api/board.model';
import { errorMessage } from '../../shared/http-error';

interface DropTarget {
  columnId: string;
  beforeCardId: string | null; // null = below the last card
}

// Renders one board's columns/cards; cards are assigned via a picker over the org's user
// directory (GET /api/users/directory, any org member), fetched once per board.
//
// Gantt cross-link: a board with a ProjectId links to that project's Gantt page, and new cards
// on it can be linked to one of the project's tasks (KanbanCard.GanttTaskId). Standalone boards
// have neither -- GanttTaskId stays null, since the server doesn't existence-check it and there
// would be no project to pick a task from.
@Component({
  selector: 'chronos-kanban-board',
  imports: [RouterLink, UserPickerComponent, IconComponent, NameEditorComponent],
  template: `
    @if (resource.isLoading() && !resource.value()) {
      <p class="empty-state">Loading board…</p>
    }
    @if (resource.error()) {
      <p class="error">Could not load board.</p>
    }
    @if (resource.value(); as board) {
      <div class="kanban-board">
        <div class="board-header">
          <div class="board-title">
            <chronos-name-editor
              [name]="board.name"
              [deleteQuestion]="deleteBoardQuestion()"
              (renamed)="renameBoard(board.id, $event)"
              (deleted)="deleteBoard(board.id)">
              <h2>{{ board.name }}</h2>
            </chronos-name-editor>
            @if (linkedProject(); as project) {
              <a class="gantt-link" [routerLink]="['/projects', project.id, 'gantt']">Gantt: {{ project.code }} ›</a>
            }
          </div>
          <form class="add-column" (submit)="onCreateColumn($event, board)">
            <input
              type="text"
              placeholder="New column"
              aria-label="New column name"
              [value]="newColumnName()"
              (input)="newColumnName.set($any($event.target).value)" />
            <button type="submit" class="btn-icon" aria-label="Add column"><chronos-icon name="plus" [size]="18" /></button>
          </form>
        </div>
        @if (actionError()) {
          <p class="error">{{ actionError() }}</p>
        }

        <div class="kanban-columns">
          @for (column of board.columns; track column.id) {
            <div
              class="kanban-column"
              [class.kanban-column-drop]="dropTarget()?.columnId === column.id && dragging()?.columnId !== column.id"
              (dragover)="onDragOver($event, column)"
              (dragleave)="onDragLeave($event, column.id)"
              (drop)="onDrop($event, board.id)">
              <div class="column-header">
                <chronos-name-editor
                  [name]="column.name"
                  deleteQuestion="Delete this column?"
                  [deleteBlocked]="column.cards.length > 0 ? 'Move or delete its cards first.' : null"
                  (renamed)="renameColumn(board.id, column.id, $event)"
                  (deleted)="deleteColumn(board.id, column.id)">
                  <h3>{{ column.name }}</h3>
                  <span class="count">{{ column.cards.length }}</span>
                </chronos-name-editor>
              </div>
              <ul class="kanban-cards" [class.drop-end]="column.cards.length > 0 && dropTarget()?.columnId === column.id && dropTarget()?.beforeCardId === null">
                @for (card of column.cards; track card.id) {
                  <li
                    class="kanban-card"
                    [class.dragging]="dragging()?.cardId === card.id"
                    [class.drop-before]="dropTarget()?.beforeCardId === card.id"
                    [attr.data-card-id]="card.id"
                    [attr.draggable]="!cardName.editing()"
                    (dragstart)="onDragStart($event, column.id, card.id)"
                    (dragend)="onDragEnd()">
                    <chronos-name-editor
                      #cardName
                      [name]="card.title"
                      deleteQuestion="Delete this card?"
                      (renamed)="renameCard(board.id, column.id, card.id, $event)"
                      (deleted)="deleteCard(board.id, column.id, card.id)">
                      <div class="kanban-card-title">{{ card.title }}</div>
                    </chronos-name-editor>
                    @if (card.ganttTaskId && taskNames().get(card.ganttTaskId); as taskName) {
                      <a class="kanban-card-task" [routerLink]="['/projects', board.projectId, 'gantt']">↳ {{ taskName }}</a>
                    }
                    <div class="kanban-card-actions">
                      <chronos-user-picker
                        [users]="directory.value() ?? []"
                        [selectedId]="card.assignedUserId"
                        [ariaLabel]="'Assignee for ' + card.title"
                        (selectionChange)="assign(board.id, column.id, card.id, $event)" />
                      @if (board.columns.length > 1 || column.cards.length > 1) {
                        <select
                          class="move-select"
                          [attr.aria-label]="'Move ' + card.title"
                          (change)="onMovePicked(board.id, column, card, $any($event.target).value); $any($event.target).value = ''">
                          <option value="" selected>Move…</option>
                          @if (column.cards.length > 1) {
                            <optgroup label="In this column">
                              @if ($index > 1) {
                                <option value="top">To the top</option>
                              }
                              @if (!$first) {
                                <option value="up">Up</option>
                              }
                              @if (!$last) {
                                <option value="down">Down</option>
                              }
                            </optgroup>
                          }
                          @if (board.columns.length > 1) {
                            <optgroup label="To another column">
                              @for (target of board.columns; track target.id) {
                                @if (target.id !== column.id) {
                                  <option [value]="target.id">{{ target.name }}</option>
                                }
                              }
                            </optgroup>
                          }
                        </select>
                      }
                    </div>
                  </li>
                } @empty {
                  <li class="column-empty">Drop cards here</li>
                }
              </ul>
              <form class="kanban-add-card" (submit)="onCreateCard($event, board.id, column.id)">
                <input
                  type="text"
                  placeholder="Add a card…"
                  [attr.aria-label]="'New card in ' + column.name"
                  [value]="newCardTitles()[column.id] ?? ''"
                  (input)="setNewCardTitle(column.id, $any($event.target).value)" />
                @if (linkedProject(); as project) {
                  <select
                    aria-label="Linked Gantt task"
                    [value]="newCardTaskIds()[column.id] ?? ''"
                    (change)="setNewCardTask(column.id, $any($event.target).value)">
                    <option value="">No linked task</option>
                    @for (task of project.tasks; track task.id) {
                      <option [value]="task.id">{{ task.name }}</option>
                    }
                  </select>
                }
                @if (newCardTitles()[column.id]) {
                  <button type="submit" class="btn-sm">Add card</button>
                }
              </form>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .kanban-board {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .board-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      flex-wrap: wrap;
    }

    .board-title {
      display: flex;
      align-items: baseline;
      gap: var(--space-3);
      flex-wrap: wrap;

      h2 {
        margin: 0;
        overflow-wrap: anywhere;
        font-size: var(--font-size-xl);
      }
    }

    .gantt-link {
      font-size: var(--font-size-sm);
      font-weight: 600;
    }

    .add-column {
      display: flex;
      gap: var(--space-2);

      input {
        width: 180px;

        @media (max-width: 767px) {
          width: auto;
          flex: 1;
        }
      }

      @media (max-width: 767px) {
        width: 100%;
      }
    }

    /* Columns scroll sideways; on phones each column is ~85% of the screen and snaps into place. */
    .kanban-columns {
      display: flex;
      gap: var(--space-4);
      overflow-x: auto;
      padding-bottom: var(--space-3);
      scroll-snap-type: x mandatory;
      -webkit-overflow-scrolling: touch;
      overscroll-behavior-x: contain;

      @media (max-width: 767px) {
        gap: var(--space-3);
        margin-inline: calc(-1 * var(--space-4));
        padding-inline: var(--space-4);
        scroll-padding-inline: var(--space-4);
      }
    }

    .kanban-column {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      flex: 0 0 290px;
      scroll-snap-align: start;
      background: var(--color-surface-2);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      padding: var(--space-3);
      transition: border-color var(--transition-fast), background var(--transition-fast);

      @media (max-width: 767px) {
        flex-basis: 84vw;
      }
    }

    .kanban-column-drop {
      border-color: var(--color-primary);
      border-style: dashed;
      background: var(--color-primary-bg);
    }

    .column-header {
      padding: 2px 0 0 var(--space-1);

      h3 {
        flex: 1;
        min-width: 0;
        margin: 0;
        overflow-wrap: anywhere;
        font-size: var(--font-size-sm);
        font-weight: 650;
      }

      .count {
        min-width: 22px;
        height: 22px;
        padding: 0 6px;
        display: inline-grid;
        place-items: center;
        border-radius: var(--radius-full);
        background: var(--color-surface);
        border: 1px solid var(--color-border);
        font-size: var(--font-size-xs);
        font-weight: 600;
        color: var(--color-text-muted);
      }
    }

    .kanban-cards {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      min-height: 48px;
      position: relative;
    }

    /* Where the dragged card lands: a line in the gap, so that nothing moves under the pointer. */
    .drop-before::before,
    .drop-end::after {
      content: '';
      position: absolute;
      inset-inline: 0;
      height: 3px;
      border-radius: var(--radius-full);
      background: var(--color-primary);
    }

    .drop-before::before {
      top: calc(var(--space-2) / -2 - 2.5px);
    }

    .drop-end::after {
      bottom: calc(var(--space-2) / -2 - 1.5px);
    }

    .kanban-card {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-xs);
      padding: var(--space-3);
      transition: box-shadow var(--transition-fast), border-color var(--transition-fast);

      &:hover {
        box-shadow: var(--shadow-sm);
        border-color: var(--color-border-strong);
      }

      &[draggable='true'] {
        cursor: grab;
      }

      &.dragging {
        opacity: 0.5;
      }
    }

    .kanban-card-title {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
      font-size: var(--font-size-sm);
      font-weight: 600;
      line-height: 1.35;
    }

    .kanban-card-task {
      align-self: flex-start;
      font-size: var(--font-size-xs);
      font-weight: 600;
      padding: 2px 8px;
      border-radius: var(--radius-full);
      background: var(--color-primary-bg);
    }

    .kanban-card-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-2);

      @media (max-width: 767px) {
        grid-template-columns: 1fr;
      }

      select {
        width: 100%;
        font-size: var(--font-size-sm);
        box-shadow: none;
      }

      chronos-user-picker {
        min-width: 0;
      }
    }

    .column-empty {
      display: grid;
      place-items: center;
      height: 56px;
      border: 1px dashed var(--color-border-strong);
      border-radius: var(--radius-md);
      color: var(--color-text-subtle);
      font-size: var(--font-size-xs);
    }

    .kanban-add-card {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);

      input,
      select {
        width: 100%;
        background: transparent;
        box-shadow: none;
        border-style: dashed;
      }

      input:focus {
        background: var(--color-surface);
        border-style: solid;
      }

      button {
        align-self: flex-start;
      }
    }
  `
})
export class KanbanBoardComponent {
  boardId = input.required<string>();
  // For the page's own list of boards; everything else about a board stays in here.
  renamed = output<void>();
  deleted = output<string>();

  private readonly boardService = inject(BoardService);
  private readonly userService = inject(UserService);
  private readonly projectService = inject(ProjectService);

  protected readonly resource = this.boardService.boardDetailResource(() => this.boardId());
  protected readonly directory = this.userService.directoryResource();

  // Only fetched for project-linked boards (a null id skips the request).
  private readonly projectResource = this.projectService.projectResource(() => this.resource.value()?.projectId ?? null);
  protected readonly linkedProject = computed(() =>
    this.resource.value()?.projectId ? this.projectResource.value() : undefined
  );
  protected readonly taskNames = computed(
    () => new Map((this.linkedProject()?.tasks ?? []).map((task) => [task.id, task.name] as const))
  );

  protected readonly deleteBoardQuestion = computed(() => {
    const cards = (this.resource.value()?.columns ?? []).reduce((count, column) => count + column.cards.length, 0);
    if (cards === 0) return 'Delete this board?';
    return `Delete this board and its ${cards === 1 ? 'card' : `${cards} cards`}?`;
  });

  protected readonly newColumnName = signal('');
  protected readonly newCardTitles = signal<Record<string, string>>({});
  protected readonly newCardTaskIds = signal<Record<string, string>>({});
  protected readonly actionError = signal<string | null>(null);

  // The card just moved up or down with the list, until the board is loaded again.
  private movedInColumn: string | null = null;

  constructor() {
    // Reordering takes the card out of the page and puts it back, and the focus is lost with it. Given
    // back, so that a keyboard can go on moving the same card.
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterRenderEffect(() => {
      if (!this.resource.value() || !this.movedInColumn) return;
      if (document.activeElement === document.body)
        host.querySelector<HTMLElement>(`[data-card-id="${this.movedInColumn}"] .move-select`)?.focus();
      this.movedInColumn = null;
    });
  }

  onCreateColumn(event: Event, board: BoardDetailDto): void {
    event.preventDefault();
    const name = this.newColumnName();
    if (!name) return;

    // Not the number of columns: once one in the middle is deleted, that is an order already taken.
    const order = Math.max(-1, ...board.columns.map((column) => column.order)) + 1;
    this.boardService.createColumn(board.id, { name, order }).subscribe({
      next: () => {
        this.newColumnName.set('');
        this.resource.reload();
      },
      error: (err) => this.actionError.set(errorMessage(err, 'Could not create column.'))
    });
  }

  setNewCardTitle(columnId: string, value: string): void {
    this.newCardTitles.update((titles) => ({ ...titles, [columnId]: value }));
  }

  setNewCardTask(columnId: string, taskId: string): void {
    this.newCardTaskIds.update((ids) => ({ ...ids, [columnId]: taskId }));
  }

  onCreateCard(event: Event, boardId: string, columnId: string): void {
    event.preventDefault();
    const title = this.newCardTitles()[columnId];
    if (!title) return;

    const ganttTaskId = this.newCardTaskIds()[columnId] || null;
    this.boardService.createCard(boardId, columnId, { title, ganttTaskId }).subscribe({
      next: () => {
        this.setNewCardTitle(columnId, '');
        this.setNewCardTask(columnId, '');
        this.resource.reload();
      },
      error: (err) => this.actionError.set(errorMessage(err, 'Could not create card.'))
    });
  }

  // Card being dragged (HTML5 DnD). Kept in a signal rather than only in dataTransfer, which
  // browsers don't let you read during dragover.
  protected readonly dragging = signal<{ columnId: string; cardId: string } | null>(null);
  // dragover fires all the time: only another place is a change.
  protected readonly dropTarget = signal<DropTarget | null>(null, {
    equal: (a, b) => a?.columnId === b?.columnId && a?.beforeCardId === b?.beforeCardId
  });

  onDragStart(event: DragEvent, columnId: string, cardId: string): void {
    this.dragging.set({ columnId, cardId });
    event.dataTransfer?.setData('text/plain', cardId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  // Above the first card whose middle is below the pointer.
  onDragOver(event: DragEvent, column: KanbanColumnDto): void {
    const dragged = this.dragging();
    if (!dragged) return;

    const elements = Array.from((event.currentTarget as HTMLElement).querySelectorAll('.kanban-card'));
    const index = elements.findIndex((element) => {
      const { top, height } = element.getBoundingClientRect();
      return event.clientY < top + height / 2;
    });
    const beforeCardId = column.cards[index]?.id ?? null;

    // Above itself or above the next card is where it already is.
    const own = column.cards.findIndex((card) => card.id === dragged.cardId);
    if (own >= 0 && (beforeCardId === dragged.cardId || beforeCardId === (column.cards[own + 1]?.id ?? null))) {
      this.dropTarget.set(null);
      return;
    }

    event.preventDefault(); // marks the column as a valid drop target
    this.dropTarget.set({ columnId: column.id, beforeCardId });
  }

  // Also fires on the way from the column to something in it, and after the next column was entered.
  onDragLeave(event: DragEvent, columnId: string): void {
    const inside = (event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null);
    if (!inside && this.dropTarget()?.columnId === columnId) this.dropTarget.set(null);
  }

  onDrop(event: DragEvent, boardId: string): void {
    event.preventDefault();
    const dragged = this.dragging();
    const target = this.dropTarget();
    this.onDragEnd();
    if (dragged && target) this.moveCard(boardId, dragged.columnId, dragged.cardId, target.columnId, target.beforeCardId);
  }

  onDragEnd(): void {
    this.dragging.set(null);
    this.dropTarget.set(null);
  }

  // The same moves without dragging, for a keyboard or a phone. picked = a direction or a column id.
  onMovePicked(boardId: string, column: KanbanColumnDto, card: KanbanCardDto, picked: string): void {
    if (!picked) return;
    const index = column.cards.indexOf(card);
    const inColumn: Record<string, string | null> = {
      top: column.cards[0].id,
      up: column.cards[index - 1]?.id ?? null,
      down: column.cards[index + 2]?.id ?? null
    };
    if (picked in inColumn) {
      this.movedInColumn = card.id;
      this.moveCard(boardId, column.id, card.id, column.id, inColumn[picked]);
    } else {
      this.moveCard(boardId, column.id, card.id, picked);
    }
  }

  // columnId = the card's current column; beforeCardId null = to the bottom of the target.
  moveCard(boardId: string, columnId: string, cardId: string, targetColumnId: string, beforeCardId: string | null = null): void {
    this.mutate(this.boardService.moveCard(boardId, columnId, cardId, { targetColumnId, beforeCardId }), 'Could not move card.');
  }


  // userId null unassigns.
  assign(boardId: string, columnId: string, cardId: string, userId: string | null): void {
    this.mutate(this.boardService.assignCardUser(boardId, columnId, cardId, { userId }), 'Could not assign card.');
  }

  renameBoard(boardId: string, name: string): void {
    this.mutate(this.boardService.rename(boardId, { name }), 'Could not rename board.', () => this.renamed.emit());
  }

  // No reload: the board is gone, and the page moves on to another one.
  deleteBoard(boardId: string): void {
    this.actionError.set(null);
    this.boardService.delete(boardId).subscribe({
      next: () => this.deleted.emit(boardId),
      error: (err) => this.actionError.set(errorMessage(err, 'Could not delete board.'))
    });
  }

  renameColumn(boardId: string, columnId: string, name: string): void {
    this.mutate(this.boardService.renameColumn(boardId, columnId, { name }), 'Could not rename column.');
  }

  deleteColumn(boardId: string, columnId: string): void {
    this.mutate(this.boardService.deleteColumn(boardId, columnId), 'Could not delete column.');
  }

  renameCard(boardId: string, columnId: string, cardId: string, title: string): void {
    this.mutate(this.boardService.renameCard(boardId, columnId, cardId, { title }), 'Could not rename card.');
  }

  deleteCard(boardId: string, columnId: string, cardId: string): void {
    this.mutate(this.boardService.deleteCard(boardId, columnId, cardId), 'Could not delete card.');
  }

  // Reloads on failure too: the usual reason is that someone else has just moved or deleted it.
  private mutate(request: Observable<unknown>, fallbackError: string, done?: () => void): void {
    this.actionError.set(null);
    request.subscribe({
      next: () => {
        this.resource.reload();
        done?.();
      },
      error: (err) => {
        this.actionError.set(errorMessage(err, fallbackError));
        this.resource.reload();
      }
    });
  }
}
