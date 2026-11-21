import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ImagePicker } from './image-picker';

describe('ImagePicker', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ImagePicker],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function selectFile() {
    const fixture = TestBed.createComponent(ImagePicker);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['png-bytes'], 'bird.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    const req = http.expectOne({ method: 'POST', url: '/api/images' });
    expect((req.request.body as FormData).get('file')).toBe(file);
    return { fixture, el, req };
  }

  it('uploads the chosen file and shows a preview', async () => {
    const { fixture, el, req } = await selectFile();
    req.flush({ path: '/api/images/abc.png' });
    await fixture.whenStable();

    expect(fixture.componentInstance.value()).toBe('/api/images/abc.png');
    expect(el.querySelector('img')?.getAttribute('src')).toBe('/api/images/abc.png');
  });

  it('removes the image', async () => {
    const { fixture, el, req } = await selectFile();
    req.flush({ path: '/api/images/abc.png' });
    await fixture.whenStable();

    (el.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBeNull();
    expect(el.querySelector('img')).toBeNull();
  });

  it("shows the API's error message when the upload is rejected", async () => {
    const { fixture, el, req } = await selectFile();
    req.flush(
      { errors: { file: ['File is larger than 10 MB.'] } },
      { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();
    expect(el.textContent).toContain('File is larger than 10 MB.');
  });
});
