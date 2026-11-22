import { TestBed } from '@angular/core/testing';
import { ImageCarousel } from './image-carousel';

describe('ImageCarousel', () => {
  async function render(images: string[]) {
    const fixture = TestBed.createComponent(ImageCarousel);
    fixture.componentRef.setInput('images', images);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows a single image without controls', async () => {
    const { el } = await render(['/a.png']);
    expect(el.querySelector('img')!.getAttribute('src')).toBe('/a.png');
    expect(el.querySelectorAll('button').length).toBe(0);
  });

  it('switches with arrows and dots, wrapping around', async () => {
    const { fixture, el } = await render(['/a.png', '/b.png', '/c.png']);
    const src = () => el.querySelector('img')!.getAttribute('src');
    (el.querySelector('[aria-label="Next image"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(src()).toBe('/b.png');
    (el.querySelector('[aria-label="Previous image"]') as HTMLButtonElement).click();
    (el.querySelector('[aria-label="Previous image"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(src()).toBe('/c.png'); // wrapped
    (el.querySelector('[aria-label="Image 1"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(src()).toBe('/a.png');
  });

  it('cycles automatically', async () => {
    const { fixture, el } = await render(['/a.png', '/b.png']);
    vi.useFakeTimers(); // after rendering: whenStable() needs real timers
    [...el.querySelectorAll('button')].find((b) => b.textContent!.includes('Cycle'))!.click();
    vi.advanceTimersByTime(2600);
    fixture.detectChanges();
    expect(el.querySelector('img')!.getAttribute('src')).toBe('/b.png');
    vi.useRealTimers();
  });

  it('sizes the image to the viewport (fills the width, height capped by the screen)', async () => {
    const { el } = await render(['/a.png']);
    const img = el.querySelector('img')!;
    expect(img.className).toContain('w-full');
    expect(img.className).toContain('max-h-[min(60dvh,40rem)]');
    expect(img.className).toContain('object-contain');
  });
});
