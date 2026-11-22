import { TestBed } from '@angular/core/testing';
import { ChatMessage } from './match-client';
import { MAX_CHAT_LENGTH, MatchChat } from './match-chat';

const msg = (id: number, playerId: number, name: string, text: string): ChatMessage => ({
  id,
  playerId,
  name,
  text,
  sentAt: '2026-11-22T15:00:00Z',
});

describe('MatchChat', () => {
  /** accept: what the server answers; hold: keep the send pending until finish() is called. */
  async function setup(options: { messages?: ChatMessage[]; accept?: boolean; hold?: boolean } = {}) {
    const fixture = TestBed.createComponent(MatchChat);
    const sent: string[] = [];
    let finish: (ok: boolean) => void = () => {};
    fixture.componentRef.setInput('messages', options.messages ?? []);
    fixture.componentRef.setInput('myId', 1);
    fixture.componentRef.setInput('send', (text: string) => {
      sent.push(text);
      return options.hold
        ? new Promise<boolean>((resolve) => (finish = resolve))
        : Promise.resolve(options.accept ?? true);
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const box = el.querySelector('#chatInput') as HTMLInputElement;
    const sendButton = el.querySelector('button[type="submit"]') as HTMLButtonElement;
    const type = async (text: string) => {
      box.value = text;
      box.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const submit = async () => {
      box.form!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
    };
    return { fixture, el, box, sendButton, sent, type, submit, finish: (ok: boolean) => finish(ok) };
  }

  it('shows an empty state, then messages: mine on the right without a name', async () => {
    const { fixture, el } = await setup();
    expect(el.textContent).toContain('No messages yet');

    fixture.componentRef.setInput('messages', [msg(1, 2, 'Ana', 'hi'), msg(2, 1, 'Petru', 'hey')]);
    await fixture.whenStable();
    const items = el.querySelectorAll('#chatMessages li');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Ana');
    expect(items[0].classList.contains('justify-end')).toBe(false);
    expect(items[1].textContent).not.toContain('Petru');
    expect(items[1].classList.contains('justify-end')).toBe(true);
  });

  it('sends the trimmed text and clears the box once accepted; nothing for a blank message', async () => {
    const { box, sendButton, sent, type, submit } = await setup();
    expect(box.maxLength).toBe(MAX_CHAT_LENGTH);
    await type('   ');
    expect(sendButton.disabled).toBe(true);
    await submit();
    expect(sent).toEqual([]);

    await type('  good luck  ');
    expect(sendButton.disabled).toBe(false);
    await submit();
    expect(sent).toEqual(['good luck']);
    expect(box.value).toBe('');
  });

  it('keeps the text when the message is refused', async () => {
    const { box, type, submit } = await setup({ accept: false });
    await type('hello');
    await submit();
    expect(box.value).toBe('hello');
  });

  it('does not send twice while the first message is on its way', async () => {
    const { fixture, box, sendButton, sent, type, submit, finish } = await setup({ hold: true });
    await type('one');
    await submit();
    expect(sendButton.disabled).toBe(true);
    await submit();
    expect(sent).toEqual(['one']);
    finish(true);
    await Promise.resolve(); // let the send's continuation run before waiting for the render
    await fixture.whenStable();
    expect(box.value).toBe('');
  });
});
