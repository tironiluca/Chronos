import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NameEditorComponent } from './name-editor.component';

@Component({
  imports: [NameEditorComponent],
  template: `
    <chronos-name-editor
      name="Order parts"
      deleteQuestion="Delete this card?"
      [deleteBlocked]="blocked()"
      (renamed)="events.push('renamed ' + $event)"
      (deleted)="events.push('deleted')">
      <h3>Order parts</h3>
    </chronos-name-editor>
  `
})
class HostComponent {
  readonly blocked = signal<string | null>(null);
  readonly events: string[] = [];
}

describe('NameEditorComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let element: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    element = fixture.nativeElement;
    document.body.appendChild(element); // focus needs the document
    fixture.detectChanges();
  });

  afterEach(() => element.remove());

  const field = () => element.querySelector<HTMLInputElement>('input');
  const button = (text: string) =>
    Array.from(element.querySelectorAll('button')).find((b) => (b.textContent!.trim() || b.getAttribute('aria-label')) === text);

  function click(text: string) {
    button(text)!.click();
    fixture.detectChanges();
  }

  function rename(to: string) {
    click('Rename or delete Order parts');
    field()!.value = to;
    field()!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('renames, trimmed, and goes back to the pencil', () => {
    rename('  Order spare parts ');
    expect(element.querySelector('h3')).toBeNull();
    click('Save');

    expect(fixture.componentInstance.events).toEqual(['renamed Order spare parts']);
    expect(element.querySelector('h3')).not.toBeNull();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Rename or delete Order parts');
  });

  it('starts from the current name, with the field selected', () => {
    click('Rename or delete Order parts');

    expect(field()!.value).toBe('Order parts');
    expect(document.activeElement).toBe(field());
    expect(field()!.selectionEnd! - field()!.selectionStart!).toBe('Order parts'.length);
  });

  it('asks for nothing when the name is unchanged, empty or given up with Escape', () => {
    rename('Order parts');
    click('Save');

    rename('   ');
    expect(button('Save')!.disabled).toBe(true);
    element.querySelector('form')!.dispatchEvent(new Event('submit'));

    field()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(field()).toBeNull();
    expect(fixture.componentInstance.events).toEqual([]);
  });

  it('deletes only after a second yes, with the focus on Keep', () => {
    click('Rename or delete Order parts');
    click('Delete');
    expect(element.querySelector('[role=alert]')!.textContent).toBe('Delete this card?');
    expect(document.activeElement).toBe(button('Keep'));

    click('Keep');
    expect(fixture.componentInstance.events).toEqual([]);
    expect(document.activeElement).toBe(button('Delete'));

    click('Delete');
    click('Delete');
    expect(fixture.componentInstance.events).toEqual(['deleted']);
  });

  it('says why something cannot be deleted instead of asking', () => {
    fixture.componentInstance.blocked.set('Move or delete its cards first.');
    click('Rename or delete Order parts');
    click('Delete');

    expect(element.querySelector('[role=alert]')!.textContent).toBe('Move or delete its cards first.');
    expect(button('Delete')).toBeUndefined();
    click('OK');
    expect(button('Delete')).toBeDefined();
    expect(fixture.componentInstance.events).toEqual([]);
  });
});
