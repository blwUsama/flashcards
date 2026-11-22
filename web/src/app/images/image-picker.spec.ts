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
  /** A paste/drop event carrying these files (the test DOM has no real clipboard). */
  function transferEvent(type: 'paste' | 'drop', files: File[], types = files.length ? ['Files'] : ['text/plain']) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const data = { files, items: [], types };
    Object.defineProperty(event, type === 'paste' ? 'clipboardData' : 'dataTransfer', { value: data });
    return event;
  }

  async function zone() {
    const fixture = TestBed.createComponent(ImagePicker);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, box: el.querySelector('[data-paste-zone]') as HTMLElement };
  }

  it('uploads an image pasted from the clipboard, naming an unnamed one by its type', async () => {
    const { fixture, box } = await zone();
    const screenshot = new File(['png-bytes'], 'image', { type: 'image/png' });
    const event = transferEvent('paste', [screenshot]);
    box.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    const req = http.expectOne({ method: 'POST', url: '/api/images' });
    const sent = (req.request.body as FormData).get('file') as File;
    expect(sent.name).toBe('pasted.png');
    expect(sent.type).toBe('image/png');
    req.flush({ path: '/api/images/p.png' });
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('/api/images/p.png');
  });

  it('keeps a proper file name and uploads a dropped image', async () => {
    const { box } = await zone();
    const photo = new File(['jpg'], 'bird.jpeg', { type: 'image/jpeg' });
    box.dispatchEvent(transferEvent('drop', [photo]));
    const req = http.expectOne('/api/images');
    expect(((req.request.body as FormData).get('file') as File).name).toBe('bird.jpeg');
  });

  it('explains when the clipboard holds a non-image file; ignores pasted text', async () => {
    const { fixture, el, box } = await zone();
    box.dispatchEvent(transferEvent('paste', [new File(['x'], 'notes.pdf', { type: 'application/pdf' })]));
    await fixture.whenStable();
    expect(el.textContent).toContain('The clipboard has no image');

    const text = transferEvent('paste', []);
    box.dispatchEvent(text);
    expect(text.defaultPrevented).toBe(false);
    http.expectNone('/api/images');
  });
});
