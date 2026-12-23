import { Component, ElementRef, Injector, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { IconComponent } from './icon.component';

// A Delete button that asks before it says so. The question takes the button's place, and the
// keyboard lands on the answer that changes nothing.
@Component({
  selector: 'chronos-confirm-delete',
  imports: [IconComponent],
  template: `
    @if (asking()) {
      <span class="question" role="alert">{{ blocked() ?? question() }}</span>
      @if (!blocked()) {
        <button type="button" class="btn-danger btn-sm" [attr.aria-label]="'Delete ' + name()" (click)="confirm()">Delete</button>
      }
      <button #keep type="button" class="btn-ghost btn-sm" (click)="answer(false)">{{ blocked() ? 'OK' : 'Keep' }}</button>
    } @else {
      <button #ask type="button" class="btn-ghost btn-sm" [attr.aria-label]="'Delete ' + name()" (click)="answer(true)">
        <chronos-icon name="trash" [size]="15" /> Delete
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }

    .question {
      font-size: var(--font-size-sm);
      font-weight: 600;
    }
  `
})
export class ConfirmDeleteComponent {
  name = input.required<string>(); // what goes, for screen readers
  question = input.required<string>();
  blocked = input<string | null>(null); // why it can't be deleted, shown instead of the question
  confirmed = output<void>();

  private readonly injector = inject(Injector);
  private readonly ask = viewChild<ElementRef<HTMLButtonElement>>('ask');
  private readonly keep = viewChild<ElementRef<HTMLButtonElement>>('keep');
  protected readonly asking = signal(false);

  protected answer(asking: boolean): void {
    this.asking.set(asking);
    afterNextRender(() => (asking ? this.keep() : this.ask())?.nativeElement.focus(), { injector: this.injector });
  }

  protected confirm(): void {
    this.asking.set(false);
    this.confirmed.emit();
  }
}
