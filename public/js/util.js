export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function toast(text, kind = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = text;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 3200);
}

export function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Show a modal built from an HTML string; resolves with the submitted FormData or null. */
export function modal(html, { onOpen } = {}) {
  const dlg = $('#modal');
  dlg.innerHTML = `<span class="frame-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></span><form method="dialog">${html}</form>`;
  const form = dlg.querySelector('form');
  return new Promise((resolve) => {
    let result = null;
    form.addEventListener('submit', (e) => {
      if (e.submitter?.value === 'cancel') return;
      result = new FormData(form);
    });
    dlg.addEventListener('close', () => resolve(result), { once: true });
    dlg.showModal();
    onOpen?.(dlg);
  });
}

export function timeAgo(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
