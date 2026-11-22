import { TestBed } from '@angular/core/testing';
import { TagInput } from './tag-input';

describe('TagInput', () => {
  async function setup(suggestions: string[] = []) {
    const fixture = TestBed.createComponent(TagInput);
    fixture.componentRef.setInput('suggestions', suggestions);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const box = el.querySelector('input') as HTMLInputElement;
    const type = async (text: string) => {
      box.value = text;
      box.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const key = async (key: string) => {
      box.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
      await fixture.whenStable();
    };
    return { fixture, el, box, type, key, tags: () => fixture.componentInstance.tags() };
  }

  it('adds tags with Enter and commas, skipping duplicates', async () => {
    const { type, key, tags } = await setup();
    await type('Flags');
    await key('Enter');
    await type('europe, Capitals,');
    await type('flags');
    await key('Enter');
    expect(tags()).toEqual(['Flags', 'europe', 'Capitals']);
  });

  it("uses an existing tag's spelling", async () => {
    const { type, key, tags } = await setup(['Made in Romania']);
    await type('made   in romania');
    await key('Enter');
    expect(tags()).toEqual(['Made in Romania']);
  });

  it('removes tags with × and with Backspace in an empty box', async () => {
    const { fixture, el, type, key, tags } = await setup();
    await type('A,B,C,');
    (el.querySelector('button[aria-label="Remove B"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(tags()).toEqual(['A', 'C']);
    await key('Backspace');
    expect(tags()).toEqual(['A']);
  });

  it('adds what was typed when the box loses focus', async () => {
    const { box, type, tags } = await setup();
    await type('History');
    box.dispatchEvent(new Event('blur'));
    expect(tags()).toEqual(['History']);
  });
});
