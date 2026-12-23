import { Component, computed, input } from '@angular/core';
import { ProjectStatus } from '../../core/api/project.model';

@Component({
  selector: 'chronos-project-status',
  template: `<span [class]="'badge badge-' + status().toLowerCase()">{{ label() }}</span>`
})
export class ProjectStatusComponent {
  status = input.required<ProjectStatus>();

  protected readonly label = computed(() => (this.status() === 'OnHold' ? 'On hold' : this.status()));
}
