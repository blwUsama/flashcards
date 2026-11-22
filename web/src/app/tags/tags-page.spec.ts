import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Tag } from './tag';
import { TagsPage } from './tags-page';

const tag = (id: number, name: string, parentIds: number[] = [], cardCount = 0): Tag => ({
  id,
  name,
  parentIds,
  cardCount,
  dueCount: 0,
});

// Vehicles → Dacia ← Made in Romania
const TAGS = [tag(1, 'Vehicles', [], 2), tag(3, 'Dacia', [1, 4], 2), tag(4, 'Made in Romania', [], 2)];

describe('TagsPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TagsPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function render(tags: Tag[] = TAGS) {
    const fixture = TestBed.createComponent(TagsPage);
    http.expectOne('/api/tags').flush(tags);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const rows = () =>
      [...el.querySelectorAll('li')].map((li) => li.querySelector('a')!.textContent!.trim());
    const buttons = (label: string) =>
      [...el.querySelectorAll('button')].filter((b) => b.textContent!.trim() === label);
    return { fixture, el, rows, buttons };
  }

  it('shows the graph as an outline, a tag under each of its parents', async () => {
    const { el, rows } = await render();
    expect(rows()).toEqual(['Made in Romania', 'Dacia', 'Vehicles', 'Dacia']);
    expect(el.textContent).toContain('also under Vehicles');
    expect(el.textContent).toContain('also under Made in Romania');
  });

  it('creates a tag under existing parents', async () => {
    const { fixture, el } = await render();
    const name = el.querySelector('input[name="newName"]') as HTMLInputElement;
    name.value = 'Cars';
    name.dispatchEvent(new Event('input'));
    const parents = el.querySelector('#newParents input') as HTMLInputElement;
    parents.value = 'vehicles,';
    parents.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne({ method: 'POST', url: '/api/tags' });
    expect(req.request.body).toEqual({ name: 'Cars', parentIds: [1] });
    req.flush(tag(5, 'Cars', [1]));
    http.expectOne('/api/tags').flush([...TAGS, tag(5, 'Cars', [1])]);
    await fixture.whenStable();
  });

  it('refuses an unknown parent without calling the API', async () => {
    const { fixture, el } = await render();
    const name = el.querySelector('input[name="newName"]') as HTMLInputElement;
    name.value = 'Cars';
    name.dispatchEvent(new Event('input'));
    const parents = el.querySelector('#newParents input') as HTMLInputElement;
    parents.value = 'Nope,';
    parents.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('#tagError')!.textContent).toContain('no tag "Nope"');
  });

  it('inserts a new tag between a parent and a child (Cars between Vehicles and Dacia)', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('Cars');
    const { fixture, buttons } = await render();
    // Rows: Made in Romania, Dacia (under Made in Romania), Vehicles, Dacia (under Vehicles)
    buttons('Insert above')[1].click();

    const create = http.expectOne({ method: 'POST', url: '/api/tags' });
    expect(create.request.body).toEqual({ name: 'Cars', parentIds: [1] });
    create.flush(tag(5, 'Cars', [1]));
    const move = http.expectOne({ method: 'PUT', url: '/api/tags/3' });
    expect(move.request.body).toEqual({ parentIds: [5, 4] }); // Vehicles replaced by Cars, Made in Romania kept
    move.flush(tag(3, 'Dacia', [5, 4]));
    http.expectOne('/api/tags').flush([]);
    await fixture.whenStable();
  });

  it('edits a tag: rename and new parents', async () => {
    const { fixture, el, buttons } = await render();
    buttons('Edit')[1].click(); // Dacia
    await fixture.whenStable();
    const name = el.querySelector('input[name="editName"]') as HTMLInputElement;
    expect(name.value).toBe('Dacia');
    name.value = 'Dacia cars';
    name.dispatchEvent(new Event('input'));
    // drop "Made in Romania" (its chip), keep Vehicles
    (el.querySelector('#editParents button[aria-label="Remove Made in Romania"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    el.querySelectorAll('form')[1].dispatchEvent(new Event('submit'));

    const req = http.expectOne({ method: 'PUT', url: '/api/tags/3' });
    expect(req.request.body).toEqual({ name: 'Dacia cars', parentIds: [1] });
    req.flush(tag(3, 'Dacia cars', [1]));
    http.expectOne('/api/tags').flush(TAGS);
    await fixture.whenStable();
  });

  it('shows the API error when a change would make a loop', async () => {
    const { fixture, el, buttons } = await render();
    buttons('Edit')[2].click(); // Vehicles
    await fixture.whenStable();
    const parents = el.querySelector('#editParents input') as HTMLInputElement;
    parents.value = 'Dacia,';
    parents.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelectorAll('form')[1].dispatchEvent(new Event('submit'));
    http
      .expectOne({ method: 'PUT', url: '/api/tags/1' })
      .flush(
        { errors: { parentIds: ["A tag can't be put under itself or a tag below it."] } },
        { status: 400, statusText: 'Bad Request' },
      );
    http.expectOne('/api/tags').flush(TAGS);
    await fixture.whenStable();
    expect(el.querySelector('#tagError')!.textContent).toContain("can't be put under itself");
  });

  it('deletes after confirming', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { fixture, buttons } = await render();
    buttons('Delete')[0].click(); // Made in Romania
    http.expectOne({ method: 'DELETE', url: '/api/tags/4' }).flush(null);
    http.expectOne('/api/tags').flush(TAGS.slice(0, 2));
    await fixture.whenStable();
  });
});
