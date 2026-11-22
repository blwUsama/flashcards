import { TestBed } from '@angular/core/testing';
import { NotesEditor } from './notes-editor';

describe('NotesEditor', () => {
  it('adds, edits and removes notes', async () => {
    const fixture = TestBed.createComponent(NotesEditor);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!;

    button('+ Add note').click();
    button('+ Add note').click();
    await fixture.whenStable();
    const areas = el.querySelectorAll('textarea');
    expect(areas.length).toBe(2);
    areas[1].value = 'second';
    areas[1].dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.notes()).toEqual(['', 'second']);

    button('Remove').click();
    await fixture.whenStable();
    expect(fixture.componentInstance.notes()).toEqual(['second']);
  });
});
