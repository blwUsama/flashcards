import { Component, OnDestroy, computed, effect, input, signal } from '@angular/core';

/**
 * Shows one of several images with ‹ › arrows and dots, and a "Cycle" button that rotates
 * through them automatically. With a single image it's just the image.
 */
@Component({
  selector: 'app-image-carousel',
  host: { class: 'block' },
  template: `
    @if (current(); as src) {
      <!-- Big but never taller than ~60% of the visible screen; small images are scaled up, never cropped. -->
      <div class="relative mt-3 w-full">
        <img
          [src]="src"
          alt="Question image"
          class="mx-auto block h-auto max-h-[min(60dvh,40rem)] w-full object-contain"
        />
        @if (images().length > 1) {
          <button
            type="button"
            (click)="step(-1)"
            aria-label="Previous image"
            class="absolute top-1/2 left-1 -translate-y-1/2 rounded-full bg-black/50 px-2 py-0.5 text-lg text-white hover:bg-black/70"
          >
            ‹
          </button>
          <button
            type="button"
            (click)="step(1)"
            aria-label="Next image"
            class="absolute top-1/2 right-1 -translate-y-1/2 rounded-full bg-black/50 px-2 py-0.5 text-lg text-white hover:bg-black/70"
          >
            ›
          </button>
        }
      </div>
      @if (images().length > 1) {
        <div class="mt-2 flex items-center justify-center gap-2">
          @for (img of images(); track $index) {
            <button
              type="button"
              (click)="show($index)"
              [attr.aria-label]="'Image ' + ($index + 1)"
              class="h-2.5 w-2.5 rounded-full"
              [class]="$index === index() ? 'bg-blue-600' : 'bg-gray-300 hover:bg-gray-400'"
            ></button>
          }
          <button
            type="button"
            (click)="toggleCycle()"
            class="ml-2 text-xs text-blue-600 hover:underline"
          >
            {{ cycling() ? '❚❚ Stop' : '▶ Cycle' }}
          </button>
        </div>
      }
    }
  `,
})
export class ImageCarousel implements OnDestroy {
  readonly images = input<string[]>([]);

  protected readonly index = signal(0);
  protected readonly cycling = signal(false);
  protected readonly current = computed(
    () => this.images()[this.index()] ?? this.images()[0] ?? null,
  );
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // New card → back to the first image, stop cycling.
    effect(() => {
      this.images();
      this.index.set(0);
      this.stopCycle();
    });
  }

  protected step(delta: number) {
    const n = this.images().length;
    if (n) this.index.update((i) => (i + delta + n) % n);
  }

  protected show(i: number) {
    this.index.set(i);
  }

  protected toggleCycle() {
    if (this.cycling()) {
      this.stopCycle();
    } else {
      this.cycling.set(true);
      this.timer = setInterval(() => this.step(1), 2500);
    }
  }

  private stopCycle() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.cycling.set(false);
  }

  ngOnDestroy() {
    this.stopCycle();
  }
}
