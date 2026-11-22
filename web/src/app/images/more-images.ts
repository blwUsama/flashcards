import { Component, model } from '@angular/core';
import { ImagePicker } from './image-picker';

/** Extra images for a card: upload any number, remove any. <app-more-images [(paths)]="paths" /> */
@Component({
  selector: 'app-more-images',
  imports: [ImagePicker],
  host: { class: 'block' },
  template: `
    <div class="flex flex-wrap gap-3">
      @for (path of paths(); track path) {
        <app-image-picker [value]="path" (valueChange)="$event === null && remove(path)" />
      }
    </div>
    <div class="mt-2">
      <span class="text-xs text-gray-500">Add another image:</span>
      <!-- a fresh picker each time an image is added (track by count) -->
      @for (slot of [paths().length]; track slot) {
        <app-image-picker (valueChange)="$event && add($event)" />
      }
    </div>
  `,
})
export class MoreImages {
  readonly paths = model<string[]>([]);

  protected add(path: string) {
    this.paths.update((list) => [...list, path]);
  }

  protected remove(path: string) {
    this.paths.update((list) => list.filter((p) => p !== path));
  }
}
