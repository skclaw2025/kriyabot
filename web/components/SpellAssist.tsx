"use client";

import { useEffect } from "react";
import { correctionBefore } from "@/lib/autocorrect";

/**
 * Spell-check and autocorrect for every text box and text area in Kriyabot.
 *  - Turns on the browser's own spell-check (red underline + right-click suggestions)
 *    and the phone keyboard's autocorrect / auto-capitalise.
 *  - Fixes common typos as you type ("teh " → "the ", "tommorow" → "tomorrow").
 *  - Backspace straight after a correction puts your word back, and that word is
 *    left alone in that box from then on.
 * Fields for e-mails, passwords, links, numbers, codes and bill numbers are skipped.
 * Add data-no-autocorrect to any element to opt a field (or a whole form) out.
 */

const SKIP_TYPES = new Set(["email", "password", "url", "tel", "number", "date", "datetime-local", "time", "month", "week", "color", "file", "hidden", "checkbox", "radio", "range", "search"]);
const SKIP_NAMES = /(e-?mail|password|url|link|website|phone|mobile|otp|code|token|gst|pan|ifsc|bill_?no|invoice_?no|amount|price|username|login)/i;

type Field = HTMLInputElement | HTMLTextAreaElement;
type Last = { el: Field; from: string; to: string; start: number; caretAfter: number };

function eligible(target: EventTarget | null): Field | null {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return null;
  if (target.readOnly || target.disabled || target.closest("[data-no-autocorrect]")) return null;
  if (target instanceof HTMLInputElement) {
    if (SKIP_TYPES.has((target.type || "text").toLowerCase())) return null;
    if (["email", "numeric", "decimal", "tel", "url"].includes(target.inputMode)) return null;
  }
  const hint = `${target.name} ${target.id} ${target.autocomplete} ${target.getAttribute("aria-label") ?? ""} ${target.placeholder}`;
  if (SKIP_NAMES.test(hint) && !(target instanceof HTMLTextAreaElement)) return null;
  return target;
}

function prepare(el: Field) {
  if (el.dataset.kbSpell) return;
  el.dataset.kbSpell = "1";
  el.spellcheck = true;
  el.setAttribute("autocorrect", "on");
  if (!el.getAttribute("autocapitalize")) el.setAttribute("autocapitalize", "sentences");
}

/** Change the value so React (controlled inputs) sees it as if the person typed it. */
function writeValue(el: Field, value: string, caret: number) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  try { el.setSelectionRange(caret, caret); } catch { /* some inputs have no caret */ }
}

export function SpellAssist() {
  useEffect(() => {
    const ignored = new WeakMap<Field, Set<string>>();
    let last: Last | null = null;

    const onFocus = (event: FocusEvent) => { const el = eligible(event.target); if (el) prepare(el); };

    const onInput = (event: Event) => {
      const el = eligible(event.target);
      if (!el || !(event instanceof InputEvent)) return;
      prepare(el);
      const typedBoundary = (event.inputType === "insertText" && !!event.data && /[\s.,!?;:)]/.test(event.data)) || event.inputType === "insertLineBreak";
      if (!typedBoundary || event.isComposing) { if (event.inputType !== "insertText") last = null; return; }
      // Let React finish its own update first, then correct.
      window.setTimeout(() => {
        const caret = el.selectionStart ?? el.value.length;
        const fix = correctionBefore(el.value, caret, true);
        if (!fix || ignored.get(el)?.has(fix.from.toLowerCase())) return;
        const value = el.value.slice(0, fix.start) + fix.to + el.value.slice(fix.end);
        const caretAfter = caret + (fix.to.length - fix.from.length);
        writeValue(el, value, caretAfter);
        last = { el, from: fix.from, to: fix.to, start: fix.start, caretAfter };
      }, 0);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!last || event.target !== last.el) { if (event.key !== "Shift") last = null; return; }
      const el = last.el;
      if (event.key === "Backspace" && el.selectionStart === last.caretAfter && el.selectionEnd === last.caretAfter
        && el.value.slice(last.start, last.start + last.to.length) === last.to) {
        event.preventDefault();
        const value = el.value.slice(0, last.start) + last.from + el.value.slice(last.start + last.to.length);
        const words = ignored.get(el) ?? new Set<string>(); words.add(last.from.toLowerCase()); ignored.set(el, words);
        writeValue(el, value, last.caretAfter - (last.to.length - last.from.length));
      }
      if (event.key !== "Shift") last = null;
    };

    document.addEventListener("focusin", onFocus, true);
    document.addEventListener("input", onInput, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("focusin", onFocus, true);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);
  return null;
}
