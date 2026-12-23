'use client';
import { useEffect, useRef } from 'react';
import { FORM_SENT_EVENT } from './form-errors';

/**
 * Keeps what a visitor typed in this browser (localStorage) until the form is sent (23 Dec 2026), so closing the tab
 * while the site restarts loses nothing. Never stores passwords, codes, hidden or file fields. Kept 7 days at most.
 * Put <FormDraft id="..." /> anywhere inside a <form>; fields are matched by their name attribute.
 */
const SKIP = new Set(['password', 'hidden', 'file', 'submit', 'button']);
const MAX_AGE_MS = 7 * 24 * 3600_000;
const keyFor = (id: string) => `bs-draft:${id}`;

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const fields = (form: HTMLFormElement) => (Array.from(form.elements) as Field[]).filter((f) =>
  f.name && !SKIP.has((f as HTMLInputElement).type) && !/password|code|otp|token|card|cvv/i.test(f.name));

function setNative(el: Field, value: string | boolean) {
  if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
    const want = el.type === 'checkbox' ? value === true : el.value === value;
    if (el.checked !== want) el.click();
    return;
  }
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, String(value));
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

export function FormDraft({ id }: { id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest('form');
    if (!form || typeof localStorage === 'undefined') return;
    const key = keyFor(id);
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as { at: number; v: Record<string, string | boolean> } | null;
      if (saved && Date.now() - saved.at < MAX_AGE_MS) {
        for (const f of fields(form)) {
          const v = f instanceof HTMLInputElement && f.type === 'radio' ? saved.v[`${f.name}`] : saved.v[f.name];
          if (v !== undefined && v !== '' && (f instanceof HTMLInputElement && (f.type === 'checkbox' || f.type === 'radio') ? true : !f.value)) setNative(f, v);
        }
      } else if (saved) localStorage.removeItem(key);
    } catch { /* a broken copy is ignored */ }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let submitted = false;
    const save = () => { clearTimeout(timer); timer = setTimeout(() => {
      const v: Record<string, string | boolean> = {};
      for (const f of fields(form)) {
        if (f instanceof HTMLInputElement && f.type === 'checkbox') v[f.name] = f.checked;
        else if (f instanceof HTMLInputElement && f.type === 'radio') { if (f.checked) v[f.name] = f.value; }
        else if (f.value) v[f.name] = f.value;
      }
      try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), v })); } catch { /* storage full or blocked */ }
    }, 400); };
    const onSubmit = () => { submitted = true; };
    const onSent = () => { if (submitted) { clearTimeout(timer); try { localStorage.removeItem(key); } catch { /* ignore */ } } };
    form.addEventListener('input', save); form.addEventListener('change', save); form.addEventListener('submit', onSubmit);
    window.addEventListener(FORM_SENT_EVENT, onSent);
    return () => { clearTimeout(timer); form.removeEventListener('input', save); form.removeEventListener('change', save); form.removeEventListener('submit', onSubmit); window.removeEventListener(FORM_SENT_EVENT, onSent); };
  }, [id]);
  return <span ref={ref} hidden />;
}
