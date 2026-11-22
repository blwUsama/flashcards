import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PlayersPage } from './players-page';

describe('PlayersPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PlayersPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('lists players and adds a new one', async () => {
    const fixture = TestBed.createComponent(PlayersPage);
    http.expectOne('/api/players').flush([{ id: 1, name: 'Petru', createdAt: '' }]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Petru');

    const input = el.querySelector('input[name="name"]') as HTMLInputElement;
    input.value = 'Ana';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne({ method: 'POST', url: '/api/players' });
    expect(req.request.body).toEqual({ name: 'Ana' });
    req.flush({ id: 2, name: 'Ana', createdAt: '' });
    await fixture.whenStable();

    expect([...el.querySelectorAll('li span')].map((s) => s.textContent!.trim())).toEqual([
      'Ana',
      'Petru',
    ]);
  });
});
