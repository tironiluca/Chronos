import { Component, ElementRef, Injector, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { ConfirmDeleteComponent } from './confirm-delete.component';
import { IconComponent } from './icon.component';

// Shows its content with a pencil next to it, which turns into a field to rename the thing or
// delete it. Emits what was asked for; the parent saves it and feeds the new name back in.
@Component({
  selector: 'chronos-name-editor',
  imports: [ConfirmDeleteComponent, IconComponent],
  template: `
    @if (editing()) {
      <form class="editor" (submit)="save($event)" (keydown.escape)="close()">
        <input
          #field
          type="text"
          maxlength="200"
          [attr.aria-label]="'New name for ' + name()"
          [value]="draft()"
          (input)="draft.set($any($event.target).value)" />
        <div class="editor-actions">
          <button type="submit" class="btn-primary btn-sm" [disabled]="!draft().trim()">Save</button>
          <button type="button" class="btn-ghost btn-sm" (click)="close()">Cancel</button>
          <chronos-confirm-delete [name]="name()" [question]="deleteQuestion()" [blocked]="deleteBlocked()" (confirmed)="delete()" />
        </div>
      </form>
    } @else {
      <div class="shown">
        <ng-content />
        <button #pencil type="button" class="pencil" title="Rename or delete" [attr.aria-label]="'Rename or delete ' + name()" (click)="open()">
          <chronos-icon name="edit" [size]="15" />
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .shown {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .pencil {
      flex: none;
      width: 28px;
      height: 28px;
      min-height: 0;
      padding: 0;
      border-color: transparent;
      background: transparent;
      box-shadow: none;
      color: var(--color-text-subtle);

      &:hover:not(:disabled) {
        background: var(--color-surface-hover);
        color: var(--color-text);
      }

      @media (pointer: coarse) {
        width: 36px;
        height: 36px;
      }
    }

    .editor {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: 0;

      input {
        width: 100%;
      }
    }

    .editor-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
  `
})
export class NameEditorComponent {
  name = input.required<string>();
  deleteQuestion = input.required<string>();
  deleteBlocked = input<string | null>(null);
  renamed = output<string>();
  deleted = output<void>();

  private readonly injector = inject(Injector);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly pencil = viewChild<ElementRef<HTMLButtonElement>>('pencil');
  private readonly editingState = signal(false);
  readonly editing = this.editingState.asReadonly();
  protected readonly draft = signal('');

  protected open(): void {
    this.draft.set(this.name());
    this.editingState.set(true);
    afterNextRender(() => {
      this.field()?.nativeElement.focus();
      this.field()?.nativeElement.select(); // which doesn't focus by itself everywhere
    }, { injector: this.injector });
  }

  protected close(): void {
    this.editingState.set(false);
    afterNextRender(() => this.pencil()?.nativeElement.focus(), { injector: this.injector });
  }

  protected save(event: Event): void {
    event.preventDefault();
    const name = this.draft().trim();
    if (!name) return;
    this.close();
    if (name !== this.name()) this.renamed.emit(name);
  }

  protected delete(): void {
    this.editingState.set(false);
    this.deleted.emit();
  }
}
