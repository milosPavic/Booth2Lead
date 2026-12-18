'use strict';
// One keyboard shared by all visitor pages. New editable fields opt in with data-touch-keys.
(() => {
  const selector = 'input[data-touch-keys], textarea[data-touch-keys]';
  const eligible = (field) =>
    field?.matches?.(selector) && !field.disabled && !field.readOnly && !field.closest('[hidden], [inert]');
  const pad = document.createElement('div');
  pad.className = 'touchKeys';
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', 'Touch keyboard');

  let target, form, holder, email, shift, symbols, next, frame, anchor;
  const observer = new ResizeObserver(reveal);
  const cleanup = new MutationObserver(() => {
    if (target && (!target.isConnected || !pad.isConnected)) close();
  });
  function reposition() {
    if (!target?.isConnected || !pad.isConnected) return;
    if (!holder) {
      pad.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (holder.matches('dialog')) {
      // Keep the tapped field at the same height when possible. Measure again on rotation.
      const bounds = holder.getBoundingClientRect();
      const offset = target.getBoundingClientRect().top - bounds.top + holder.scrollTop;
      const top = Math.max(8, Math.min(anchor * innerHeight - offset, innerHeight - bounds.height - 10));
      holder.style.setProperty('--keys-top', top + 'px');
    }
    const box = holder.getBoundingClientRect();
    const top = (target.closest('label') || target).getBoundingClientRect().top;
    const bottom = pad.getBoundingClientRect().bottom;
    const dy =
      bottom > box.bottom - 3
        ? Math.min(top - box.top - 4, bottom - box.bottom + 3)
        : Math.min(0, top - box.top - 4);
    if (Math.abs(dy) > 1) holder.scrollTop += dy;
  }
  function reveal() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(reposition);
  }
  function close(blur = false) {
    if (!target) return;
    const was = target;
    target = null;
    observer.disconnect();
    cleanup.disconnect();
    cancelAnimationFrame(frame);
    if (email) was.type = 'email';
    pad.remove();
    form.classList.remove('typing');
    holder?.style.removeProperty('--keys-top');
    holder?.closest('booth-scroll')?.update?.();
    form = next = holder = null;
    if (blur) was.blur();
  }
  function key(value, label = value, style = '') {
    return `<button type="button" tabindex="-1" class="touchKey ${style}" data-key="${esc(value)}">${esc(label)}</button>`;
  }
  function draw() {
    const row = (html, kind = '') => `<div class="keyRow ${kind}">${html}</div>`;
    const letters = (s) => [...s].map((c) => key(shift ? c.toUpperCase() : c)).join('');
    const rows = symbols
      ? ['!@#$%&*()?', 'čćšđžäéñüö', '+-=_/:;\'"', '[]{}<>,']
      : ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
    const shortcut = email
      ? row(
          ['@gmail.com', '@outlook.com', '@yahoo.com', '.com', '.net', '.org'].map((s) => key(s)).join(''),
          'domains',
        )
      : '';
    pad.innerHTML =
      shortcut +
      row(letters(rows[0])) +
      row(letters(rows[1])) +
      row(letters(rows[2]), 'homeKeys') +
      row(
        key('shift', '⇧', 'functionKey shiftKey' + (shift ? ' isShift' : '')) +
          letters(rows[3]) +
          key('erase', '⌫', 'functionKey eraseKey'),
      ) +
      row(
        key('symbols', symbols ? 'ABC' : '#+=', 'functionKey wideKey') +
          key(email ? '@' : "'") +
          key('-') +
          key(' ', 'Space', 'spaceKey') +
          key('.') +
          key('_') +
          (target.tagName === 'TEXTAREA' ? key('enter', '↵', 'functionKey') : '') +
          (next ? key('next', 'Next', 'functionKey wideKey') : '') +
          key('done', 'Done', 'doneKey wideKey'),
      );
    pad.querySelector('.eraseKey').setAttribute('aria-label', 'Backspace');
    pad.querySelector('.shiftKey').setAttribute('aria-label', 'Shift');
  }
  function open(input) {
    if (target === input) return;
    close();
    target = input;
    form = input.form || input.closest('[data-page]') || input.parentElement;
    holder = input.closest('dialog, .scrollBox');
    anchor = input.getBoundingClientRect().top / innerHeight;
    input.inputMode = 'none';
    input.spellcheck = false;
    const fields = [...form.querySelectorAll(selector)].filter(
      (f) => eligible(f) && f.getClientRects().length,
    );
    next = fields[fields.indexOf(input) + 1];
    email = input.type === 'email';
    if (email) input.type = 'text'; // Text inputs support caret placement and selection replacement.
    shift = !email && !input.value;
    symbols = false;
    form.classList.add('typing');
    draw();
    if (holder?.matches('dialog')) {
      holder.append(pad);
      holder.scrollTop = 0;
    } else (target.closest('label') || target).after(pad);
    holder?.closest('booth-scroll')?.update?.();
    reposition();
    observer.observe(pad);
    cleanup.observe(document.body, { childList: true, subtree: true });
  }
  function type(k) {
    const f = target;
    if (!f) return;
    if (k === 'done') {
      close(true);
      return;
    }
    if (k === 'next') {
      const n = next;
      close();
      n.focus({ preventScroll: true });
      if (document.activeElement === n) open(n);
      return;
    }
    if (k === 'shift') {
      shift = !shift;
      draw();
      return;
    }
    if (k === 'symbols') {
      symbols = !symbols;
      draw();
      return;
    }
    if (k === 'enter') k = '\n';
    let start = f.selectionStart ?? f.value.length,
      end = f.selectionEnd ?? start;
    if (k === 'erase') {
      if (start === end && start > 0) start -= [...f.value.slice(0, start)].pop().length;
      k = '';
    } else if (email && k.length > 1 && k[0] === '@') {
      const at = f.value.indexOf('@');
      start = at === -1 ? f.value.length : at;
      end = f.value.length;
    }
    if (f.maxLength >= 0 && f.value.length - (end - start) + k.length > f.maxLength) return;
    f.setRangeText(k, start, end, 'end');
    f.dispatchEvent(new Event('input', { bubbles: true }));
    if (f.tagName === 'TEXTAREA') f.scrollTop = f.scrollHeight;
    if (shift && k && k.toLowerCase() !== k.toUpperCase()) {
      shift = false;
      draw();
    }
  }

  document.addEventListener('focusin', (e) => {
    if (eligible(e.target)) open(e.target);
  });
  document.addEventListener('click', (e) => {
    if (!eligible(e.target)) return;
    if (document.activeElement !== e.target) e.target.focus({ preventScroll: true });
    if (document.activeElement === e.target) open(e.target);
  });
  document.addEventListener('focusout', (e) => {
    if (e.target === target) close();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.target !== target || e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      } else if (e.key === 'Enter' && target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        type(next ? 'next' : 'done');
      }
    },
    true,
  );
  window.addEventListener('resize', () => {
    if (target) reveal();
  });
  window.addEventListener('pagehide', () => close(true));
  pad.addEventListener('pointerdown', (e) => e.preventDefault());
  pad.addEventListener('mousedown', (e) => e.preventDefault());
  pad.addEventListener('click', (e) => {
    const button = e.target.closest('[data-key]');
    if (button) type(button.dataset.key);
  });

  document.addEventListener(
    'submit',
    (e) => {
      if (!target || e.target !== form) return;
      close(true);
      if (!e.target.reportValidity()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
})();
