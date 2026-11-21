import { Component, inject, model, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ImagesService } from './images.service';

/**
 * Pick an image file → it's uploaded right away → shows a preview.
 * Two-way binds the uploaded image path: <app-image-picker [(value)]="imagePath" />
 */
@Component({
  selector: 'app-image-picker',
  host: { class: 'block' },
  templateUrl: './image-picker.html',
})
export class ImagePicker {
  private readonly imagesService = inject(ImagesService);

  readonly value = model<string | null>(null);

  protected readonly uploading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.uploading.set(true);
    this.error.set(null);
    this.imagesService.upload(file).subscribe({
      next: ({ path }) => {
        this.value.set(path);
        this.uploading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.errors?.file?.[0] ?? 'Upload failed.');
        this.uploading.set(false);
        input.value = '';
      },
    });
  }

  protected remove() {
    this.value.set(null);
  }
}
