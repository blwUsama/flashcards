import { Component, ElementRef, afterRenderEffect, input, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ChatMessage } from './match-client';

/** Longest message the server accepts (MatchRoom.MaxChatLength). */
export const MAX_CHAT_LENGTH = 500;

/**
 * The room's chat: recent messages (newest at the bottom, kept in view) and a box to send one.
 * `send` resolves to whether the server accepted the message; only then is the box cleared, so a refused
 * message isn't lost. Uses a plain input (no ngModel) so the page's keyboard shortcuts leave it alone.
 */
@Component({
  selector: 'app-match-chat',
  imports: [DatePipe],
  host: { class: 'block' },
  template: `
    <section class="rounded-lg border border-gray-200 bg-white" aria-label="Match chat">
      <h3 class="border-b border-gray-100 px-4 py-2 text-sm font-semibold text-gray-700">Chat</h3>
      <ol #list class="max-h-56 space-y-1.5 overflow-y-auto px-4 py-3 text-sm" aria-live="polite" id="chatMessages">
        @for (m of messages(); track m.id) {
          @let mine = m.playerId === myId();
          <li class="flex" [class.justify-end]="mine">
            <div
              class="max-w-[80%] rounded-lg px-3 py-1.5 break-words"
              [class]="mine ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-800'"
            >
              @if (!mine) {
                <span class="block text-xs font-semibold text-gray-500">{{ m.name }}</span>
              }
              <span class="whitespace-pre-line">{{ m.text }}</span>
              <span class="ml-2 text-[10px] opacity-60">{{ m.sentAt | date: 'HH:mm' }}</span>
            </div>
          </li>
        } @empty {
          <li class="text-gray-400">No messages yet. Say hi!</li>
        }
      </ol>
      <form (submit)="submit($event)" class="flex gap-2 border-t border-gray-100 px-3 py-2">
        <input
          #box
          id="chatInput"
          name="chatInput"
          (input)="draft.set(box.value)"
          [attr.maxlength]="maxLength"
          autocomplete="off"
          placeholder="Message"
          aria-label="Chat message"
          class="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
        />
        <button
          type="submit"
          [disabled]="!draft().trim() || sending()"
          class="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  `,
})
export class MatchChat {
  readonly messages = input<ChatMessage[]>([]);
  /** Messages from this player are shown on the right, without a name. */
  readonly myId = input<number | null>(null);
  /** Sends the trimmed message; resolves to true when the server accepted it. */
  readonly send = input.required<(text: string) => Promise<boolean>>();

  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly maxLength = MAX_CHAT_LENGTH;
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  constructor() {
    // Keep the newest message in view.
    afterRenderEffect(() => {
      this.messages();
      const el = this.list().nativeElement;
      el.scrollTop = el.scrollHeight;
    });
    // Show the draft in the box. Set directly rather than via [value]: a send right after typing (before a
    // render) goes '' → text → '' between renders, and a [value] binding would see no change and keep the text.
    afterRenderEffect(() => {
      const text = this.draft();
      const el = this.box().nativeElement;
      if (el.value !== text) el.value = text;
    });
  }

  protected async submit(event: Event) {
    event.preventDefault();
    const text = this.draft().trim();
    if (!text || this.sending()) return;
    this.sending.set(true);
    const accepted = await this.send()(text);
    this.sending.set(false);
    if (accepted) this.draft.set('');
  }
}
