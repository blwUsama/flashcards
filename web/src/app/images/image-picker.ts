import { Component, inject, model, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ImagesService } from './images.service';

/** Image types the API accepts, with the extension it expects for each. */
const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

/**
 * Add an image by choosing a file, pasting it (click the box, then Ctrl+V / ⌘V) or dropping it on the box.
 * It's uploaded right away and shows a preview.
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
  /** An image is being dragged over the box. */
  protected readonly dragging = signal(false);

  protected onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.upload(file, () => (input.value = ''));
  }

  /** Ctrl+V / ⌘V while the box has focus: uploads the first image on the clipboard. */
  protected onPaste(event: ClipboardEvent) {
    const file = imageFrom(event.clipboardData);
    if (file === undefined) return; // nothing pasteable at all: let the browser do its default
    event.preventDefault();
    if (file) this.upload(file);
    else this.error.set('The clipboard has no image. Copy the image itself (not its link) and paste again.');
  }

  protected onDragOver(event: DragEvent) {
    event.preventDefault(); // allows dropping
    this.dragging.set(true);
  }

  protected onDrop(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
    const file = imageFrom(event.dataTransfer);
    if (file) this.upload(file);
    else this.error.set('Drop an image file (PNG, JPEG, GIF or WebP).');
  }

  protected remove() {
    this.value.set(null);
  }

  private upload(file: File, onError?: () => void) {
    if (this.uploading()) return;
    this.uploading.set(true);
    this.error.set(null);
    this.imagesService.upload(withExtension(file)).subscribe({
      next: ({ path }) => {
        this.value.set(path);
        this.uploading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.errors?.file?.[0] ?? 'Upload failed.');
        this.uploading.set(false);
        onError?.();
      },
    });
  }
}

/**
 * The first image in pasted or dropped data. null = there were files or items but no image;
 * undefined = nothing file-like at all (e.g. plain text was pasted).
 */
function imageFrom(data: DataTransfer | null): File | null | undefined {
  if (!data) return undefined;
  const files = [...(data.files ?? [])];
  const fromItems = [...(data.items ?? [])]
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((f): f is File => !!f);
  const all = files.length ? files : fromItems;
  if (!all.length) return data.types?.includes('Files') ? null : undefined;
  return all.find((f) => f.type in EXTENSIONS) ?? null;
}

/**
 * Pasted images often have no name or a generic one ("image", "blob"); the API checks the extension,
 * so give them a name that matches their type.
 */
function withExtension(file: File): File {
  const ext = EXTENSIONS[file.type];
  const hasExtension = /\.(png|jpe?g|gif|webp)$/i.test(file.name);
  return !ext || hasExtension ? file : new File([file], `pasted.${ext}`, { type: file.type });
}
