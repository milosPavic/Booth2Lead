'use strict';
// The visit controls the deadline. This floating button only shows the remaining time.
class BoothIdlePrompt extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host {
        position: fixed;
        inset: 12px auto auto 12px;
        z-index: 1000;
        margin: 0;
        width: max-content;
        max-width: calc(100vw - 78px);
        padding: 0;
        border: 0;
        border-radius: 999px;
        overflow: visible;
        background: transparent;
        color: var(--ink, #171b25);
        font: 620 clamp(14px, 1.25vw, 19px)/1.2 var(--bodyFont, system-ui);
      }
      button {
        display: flex;
        gap: .72em;
        align-items: center;
        padding: 6px 1.2em 6px 6px;
        font: inherit;
        color: inherit;
        letter-spacing: -.015em;
        border: 1px solid var(--border, #ccd0d8);
        border-radius: inherit;
        background: var(--background, white);
        box-shadow: 0 3px 8px #030a1a24, 0 8px 26px #030a1a30;
        cursor: pointer;
        user-select: none;
        touch-action: manipulation;
      }
      button:focus-visible { outline: 3px solid var(--detail, #db531b); outline-offset: 3px }
      .ring {
        display: grid;
        flex: none;
        box-sizing: border-box;
        width: 2.65em;
        aspect-ratio: 1;
        border-radius: 50%;
        padding: 3px;
        background: conic-gradient(var(--detail, #db531b) var(--remaining, 100%), var(--border, #e6e8ed) 0);
      }
      b {
        display: grid;
        place-items: center;
        border-radius: 50%;
        background: var(--background, white);
        font-variant-numeric: tabular-nums;
      }
      .long { font-size: .68em }
      @media (max-width: 380px) { button { gap: 7px; padding-right: 11px } }
    </style>
    <button type="button"><span class="ring" aria-hidden="true"><b></b></span>Touch to continue</button>`;
    this.number = root.querySelector('b');
    // Don't steal focus from the scanner or an open keyboard.
    root.querySelector('button').onpointerdown = (e) => e.preventDefault();
    root.querySelector('button').onclick = (e) => {
      e.stopPropagation();
      this.dispatchEvent(new Event('continue'));
    };
  }
  open(parent) {
    this.setAttribute('popover', 'manual');
    parent.append(this);
    this.showPopover?.();
  }
  update(seconds, total) {
    this.number.textContent = seconds;
    this.number.classList.toggle('long', seconds > 99);
    this.style.setProperty('--remaining', (100 * seconds) / total + '%');
  }
}
customElements.define('booth-idle-prompt', BoothIdlePrompt);
