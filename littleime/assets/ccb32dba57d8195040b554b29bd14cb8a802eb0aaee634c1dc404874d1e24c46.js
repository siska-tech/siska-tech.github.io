// Field-local policy, keyboard handling and ABI 2 host acknowledgement.
import { Action } from "./36b8d1dcfa4e9308631dd1305f28f37d9c46fefb3a71d46a00ba9355bd230911.js";

const editActions = new Map([["Backspace", Action.Backspace], ["Delete", Action.Delete],
  ["ArrowLeft", Action.MoveLeft], ["ArrowRight", Action.MoveRight]]);
const japanesePunctuation = new Map([[",", "、"], [".", "。"], ["[", "「"], ["]", "」"]]);

export function attachDirectPolicy(field, mode) {
  const valid = mode === "numeric" ? /^[0-9]*$/u : /^[\x20-\x7e]*$/u;
  field.addEventListener("beforeinput", event => {
    if (!event.isComposing && event.data !== null && !valid.test(event.data)) event.preventDefault();
  });
}

export function deliverHostCommit(editor, state) {
  if (!state.commitId) return true;
  const field = editor.field;
  const { before, start, end } = editor.anchor;
  const text = editor.display(state.output);
  const expected = before.slice(0, start) + text + before.slice(end);
  const caret = start + text.length;
  editor.delivery ??= { id: state.commitId, applied: false, uncertain: false };
  const tx = editor.delivery;
  if (tx.id !== state.commitId || tx.uncertain) return false;
  if (!tx.applied) {
    if (!editor.atAnchor()) {
      tx.uncertain = true;
      return false;
    }
    let threw = false;
    try {
      field.setRangeText(text, start, end, "end");
    } catch {
      threw = true;
    }
    const exact = field.value === expected && (!editor.preview ||
      (field.selectionStart === caret && field.selectionEnd === caret));
    tx.applied = exact && (!threw || expected !== before ||
      (editor.preview && !editor.atAnchor()));
    // A normal return without the exact result is ambiguous even if the
    // destination reads as unchanged. Once uncertain, never retry it.
    if (editor.preview && !tx.applied && !(threw && editor.atAnchor())) tx.uncertain = true;
  }
  if (!tx.applied || editor.session.acknowledge(state.commitId) !== 0) return false;
  editor.delivery = null;
  editor.anchor = editor.session.getState().hasPreedit ? {
    before: expected, start: caret, end: caret,
  } : null;
  editor.keys.length = 0;
  if (editor.preview) editor.undoPoint = { before, expected, start, end, caret };
  field.dispatchEvent(new InputEvent("input", {
    bubbles: true, inputType: "insertText", data: text,
  }));
  editor.engine.publish();
  return true;
}

export function handleFieldKey(editor, event) {
  if (editor.composing || event.isComposing || event.keyCode === 229 ||
      event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
  if (editor.preview && editor.mode === "ascii") return;
  const state = editor.session.getState();
  const key = event.key;
  if (state.commitId) {
    if (key === "Enter") editor.finish();
    if (key === "Enter" || key.length === 1 || ["Delete", "Backspace"].includes(key)) event.preventDefault();
    return;
  }
  if (state.hasPreedit && key === "Enter") {
    event.preventDefault();
    if (editor.ui && event.shiftKey && editor.selection?.segments[editor.activeSegment]) {
      editor.selected = 0;
      editor.finish(editor.activeSegment + 1);
    } else editor.finish();
    return;
  }
  if (state.hasPreedit && key === "Escape") {
    event.preventDefault();
    editor.cancel();
    return;
  } else if (editor.preview && (editor.field.tagName === "TEXTAREA" || editor.mode === "contextual") &&
      state.hasPreedit && (key === "F6" || key === "F7")) {
    event.preventDefault();
    const reading = editor.engine.read(editor.engine.api.ce_read(editor.session.id));
    if (reading === null) return;
    const katakana = key === "F7";
    editor.clearSelection();
    editor.kanaChoice = { katakana, text: katakana ?
      reading.replace(/[ぁ-ゖ]/gu, c => String.fromCodePoint(c.codePointAt(0) + 0x60)) :
      reading.replace(/[ァ-ヶ]/gu, c => String.fromCodePoint(c.codePointAt(0) - 0x60)) };
  } else if (editor.preview && editor.selection && (/^[1-5]$/u.test(key) || ["PageUp", "PageDown"].includes(key))) {
    event.preventDefault();
    if (editor.selection.stop === "Deferred") editor.dispatch("ce_more");
    if (key === "PageDown" || key === "PageUp") {
      editor.page(key === "PageDown" ? 1 : -1);
    }
    else {
      const candidates = editor.indices();
      editor.selected = candidates[Math.floor(candidates.indexOf(editor.selected) / 5) * 5 + Number(key) - 1] ?? editor.selected;
    }
  } else if (editor.preview && state.hasPreedit && key === " " && editor.mode === "contextual") {
    event.preventDefault();
    editor.convert();
    return;
  } else if (state.hasPreedit && key === " " && editor.mode === "contextual"
      && (editor.field.dataset.imeDictionary === "default" || editor.field.dataset.imeDictionary === editor.engine.active)
      && editor.engine.active) {
    event.preventDefault();
    if (!editor.selection) editor.dispatch("ce_convert");
    else {
      if (editor.selection.stop === "Deferred") editor.dispatch("ce_more");
      editor.cycle();
    }
  } else if (editor.ui && editor.selection?.segments.length && ["ArrowLeft", "ArrowRight"].includes(key)) {
    event.preventDefault();
    const right = key === "ArrowRight";
    if (event.shiftKey) {
      if (editor.activeSegment + 1 < editor.selection.segments.length &&
          editor.dispatch("ce_resize", editor.activeSegment, Number(right))) editor.selected = 0;
    } else {
      editor.activeSegment = Math.max(0, Math.min(editor.selection.segments.length - 1,
        editor.activeSegment + (right ? 1 : -1)));
      editor.selected = 0;
    }
  } else if (editor.ui && editor.selection?.segments.length && key === "ArrowUp" && event.shiftKey) {
    event.preventDefault();
    if (editor.dispatch("ce_lock", editor.activeSegment)) editor.selected = 0;
  } else if (editor.selection && ["ArrowUp", "ArrowDown"].includes(key)) {
    event.preventDefault();
    if (editor.selection.stop === "Deferred") editor.dispatch("ce_more");
    editor.cycle(key === "ArrowUp" ? -1 : 1);
  } else if (state.hasPreedit && editActions.has(key)) {
    event.preventDefault();
    editor.clearSelection();
    const rc = editor.session.action(editActions.get(key));
    if (rc === 0 && (key === "Backspace" || (editor.preview && key === "Delete"))) editor.keys.pop();
    if (!editor.session.getState().hasPreedit) {
      editor.anchor = null;
      editor.keys.length = 0;
      editor.engine.publish();
    }
  } else if (/^[\x21-\x7e]$/u.test(key)) {
    event.preventDefault();
    if (!editor.insert(editor.preview ? (japanesePunctuation.get(key) ?? key) : key)) return;
  } else if (state.hasPreedit && key === " ") {
    // When contextual assets are still loading, preserve preedit and let
    // Space act as a commit boundary in the kana-only startup path.
    if (!editor.finish()) event.preventDefault();
    return;
  } else return;
  editor.draw();
}
