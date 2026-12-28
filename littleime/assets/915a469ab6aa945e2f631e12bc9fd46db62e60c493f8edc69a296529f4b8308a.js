// Presentation only. Native fields retain their committed value and selection.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const pixels = value => value + "px";
const fontProperties = ["font", "fontKerning", "fontFeatureSettings", "fontVariationSettings",
  "letterSpacing", "wordSpacing", "lineHeight", "textAlign", "textIndent", "textTransform",
  "direction", "tabSize", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft"];

function node(tag, className) {
  const result = document.createElement(tag);
  result.className = className;
  return result;
}

export function compositionView(editor, state, preedit) {
  const selection = editor.selection;
  if (selection && editor.selected === 0 && selection.segments.length) {
    const reading = encoder.encode(selection.reading);
    let start = 0;
    return selection.segments.map((segment, index) => {
      const raw = decoder.decode(reading.subarray(start, segment.end));
      start = segment.end;
      return { text: segment.text, active: index === editor.activeSegment,
        kind: segment.locked ? "locked" : segment.text === raw ? "reading" : "converted" };
    });
  }
  if (selection || editor.kanaChoice) return [{ active: true,
    kind: editor.selected === 1 || editor.kanaChoice ? "reading" : "converted",
    text: editor.kanaChoice?.text ?? selection.candidates[editor.selected] }];

  const before = decoder.decode(encoder.encode(state.pending).subarray(0, state.caret));
  const caret = before.length + preedit.length - state.pending.length;
  return [{ text: preedit.slice(0, caret), kind: "reading" }, { caret: true },
    { text: preedit.slice(caret), kind: "reading" }];
}

export class CaretMirror {
  constructor(field) {
    this.field = field;
    this.layer = node("div", "ime-preedit-layer");
    this.layer.hidden = true;
    this.layer.setAttribute("aria-hidden", "true");
    this.line = node("div", "ime-mirror-text");
    this.layer.append(this.line);
    document.body.append(this.layer);
  }

  hide() {
    this.layer.hidden = true;
    this.field.classList.remove("ime-has-mirror");
  }

  update(anchor, parts) {
    const { before, start, end } = anchor;
    this.line.replaceChildren(document.createTextNode(before.slice(0, start)));
    for (const part of parts) {
      const span = node("span", part.caret ? "ime-virtual-caret" : "ime-part ime-" + part.kind);
      if (part.active) span.classList.add("ime-active-segment");
      if (part.active || part.caret) this.marker = span;
      span.textContent = part.text ?? "";
      this.line.append(span);
    }
    // A final marker preserves the line box for a trailing textarea newline.
    this.line.append(document.createTextNode(before.slice(end) + "\u200b"));
  }

  measure() {
    const field = this.field;
    const style = getComputedStyle(field);
    const box = field.getBoundingClientRect();
    const x = box.left + field.clientLeft;
    const y = box.top + field.clientTop;
    const width = field.clientWidth;
    const height = field.clientHeight;
    const viewport = { left: x, top: y, right: x + width, bottom: y + height };
    for (let parent = field.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      const parentStyle = getComputedStyle(parent);
      const clipX = parentStyle.overflowX !== "visible";
      const clipY = parentStyle.overflowY !== "visible";
      if (!clipX && !clipY) continue;
      const rect = parent.getBoundingClientRect();
      if (clipX) {
        viewport.left = Math.max(viewport.left, rect.left + parent.clientLeft);
        viewport.right = Math.min(viewport.right, rect.left + parent.clientLeft + parent.clientWidth);
      }
      if (clipY) {
        viewport.top = Math.max(viewport.top, rect.top + parent.clientTop);
        viewport.bottom = Math.min(viewport.bottom, rect.top + parent.clientTop + parent.clientHeight);
      }
    }
    Object.assign(this.layer.style, { left: pixels(x), top: pixels(y), width: pixels(width), height: pixels(height),
      clipPath: `inset(${viewport.top - y}px ${x + width - viewport.right}px ${y + height - viewport.bottom}px ${viewport.left - x}px)` });
    for (const property of fontProperties) this.line.style[property] = style[property];
    const multiline = field.tagName === "TEXTAREA";
    this.line.style.whiteSpace = multiline ? (field.wrap === "off" ? "pre" : "pre-wrap") : "pre";
    this.line.style.overflowWrap = multiline && field.wrap !== "off" ? "break-word" : "normal";
    if (!multiline) this.line.style.lineHeight = pixels(Math.max(0,
      height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)));
    const sx = field.scrollLeft;
    const sy = field.scrollTop;
    if (this.scrollTop !== sy || this.reveal) this.verticalOffset = 0;
    this.scrollTop = sy;
    this.line.style.transform = `translate(${-sx}px, ${-sy}px)`;
    this.layer.hidden = false;
    // The first fragment is meaningful even when the selected segment wraps.
    const rect = this.marker.getClientRects()[0];
    if (!rect || viewport.right <= viewport.left || viewport.bottom <= viewport.top) {
      this.hide();
      return null;
    }
    const shiftX = multiline ? 0 : Math.min(0, x + width - 2 - rect.left);
    if (multiline && this.reveal) this.verticalOffset = Math.min(0, y + height - 2 - rect.bottom);
    const shiftY = this.verticalOffset ?? 0;
    this.reveal = false;
    if (shiftX || shiftY) this.line.style.transform = `translate(${-sx + shiftX}px, ${-sy + shiftY}px)`;
    field.classList.add("ime-has-mirror");
    const left = rect.left + shiftX;
    const top = rect.top + shiftY;
    const bottom = rect.bottom + shiftY;
    if (left < viewport.left - 1 || left > viewport.right || bottom < viewport.top || top > viewport.bottom) return null;
    return { left, top, bottom };
  }
}

export class FloatingCandidates {
  constructor(field, label) {
    this.field = field;
    this.root = node("div", "ime-candidate-window");
    this.root.hidden = true;
    this.list = node("div", "ime-candidate-list");
    this.list.id = field.id + "-candidates";
    this.list.setAttribute("role", "listbox");
    this.list.setAttribute("aria-label", label);
    this.tools = node("div", "ime-candidate-tools");
    this.root.append(this.list, this.tools);
    this.root.addEventListener("mousedown", event => event.preventDefault());
    document.body.append(this.root);
  }

  update(rows, choose) {
    this.list.replaceChildren();
    this.field.removeAttribute("aria-activedescendant");
    for (const { index, number, text, selected } of rows) {
      const option = node("div", "ime-candidate");
      option.id = this.list.id + "-" + index;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", String(selected));
      option.textContent = `${number}. ${text}`;
      option.onclick = () => choose(index);
      this.list.append(option);
    }
    this.tools.replaceChildren();
  }

  hide() {
    this.root.hidden = true;
    this.field.removeAttribute("aria-activedescendant");
    this.field.removeAttribute("aria-controls");
  }

  place(anchor) {
    if (!anchor) return this.hide();
    const viewport = window.visualViewport;
    const x = viewport?.offsetLeft ?? 0;
    const y = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? document.documentElement.clientWidth;
    const height = viewport?.height ?? document.documentElement.clientHeight;
    const margin = 6;
    if (anchor.left < x || anchor.left > x + width || anchor.bottom < y || anchor.top > y + height) return this.hide();
    this.root.hidden = false;
    this.root.style.maxWidth = pixels(Math.max(0, width - 2 * margin));
    const above = anchor.top - y - 2 * margin;
    const below = y + height - anchor.bottom - 2 * margin;
    const up = this.root.scrollHeight > below && above > below;
    this.root.dataset.side = up ? "above" : "below";
    this.root.style.maxHeight = pixels(Math.max(0, up ? above : below));
    const left = Math.max(x + margin, Math.min(anchor.left, x + width - margin - this.root.offsetWidth));
    const top = up ? anchor.top - margin - this.root.offsetHeight : anchor.bottom + margin;
    Object.assign(this.root.style, { left: pixels(left), top: pixels(top) });
    this.field.setAttribute("aria-controls", this.list.id);
    const selected = this.list.querySelector('[aria-selected="true"]');
    if (selected) {
      this.field.setAttribute("aria-activedescendant", selected.id);
      const rowTop = selected.offsetTop;
      if (rowTop < this.root.scrollTop) this.root.scrollTop = rowTop;
      else if (rowTop + selected.offsetHeight > this.root.scrollTop + this.root.clientHeight) {
        this.root.scrollTop = rowTop + selected.offsetHeight - this.root.clientHeight;
      }
    }
  }
}

export class NativePresentation {
  segmentToolsOpen = false;

  constructor(editor) {
    this.editor = editor;
    this.field = editor.field;
    this.mirror = new CaretMirror(this.field);
    this.candidates = new FloatingCandidates(this.field, editor.t("変換候補"));
    this.schedule = this.schedule.bind(this);
    this.field.addEventListener("focus", () => editor.draw());
    this.field.addEventListener("blur", () => this.hide());
    this.field.addEventListener("compositionstart", () => this.hide());
    this.field.addEventListener("select", this.schedule);
    document.addEventListener("selectionchange", this.schedule);
    window.addEventListener("scroll", this.schedule, { capture: true, passive: true });
    window.addEventListener("resize", this.schedule);
    window.visualViewport?.addEventListener("resize", this.schedule);
    window.visualViewport?.addEventListener("scroll", this.schedule);
    this.resize = new ResizeObserver(this.schedule);
    this.resize.observe(this.field);
  }

  hide() {
    this.visible = false;
    this.segmentToolsOpen = false;
    this.mirror.hide();
    this.candidates.hide();
  }

  update(state, text, rows) {
    if (!state.hasPreedit || document.activeElement !== this.field || this.editor.composing) return this.hide();
    if (!rows.length) this.segmentToolsOpen = false;
    const start = performance.now();
    this.visible = true;
    this.mirror.update(this.editor.anchor, compositionView(this.editor, state, text));
    this.mirror.reveal = true;
    this.candidates.update(rows, index => {
      this.editor.selected = index;
      this.editor.finish();
    });
    this.domMs = performance.now() - start;
    this.schedule();
  }

  schedule(event) {
    if (!this.visible || this.frame || this.candidates.root.contains(event?.target instanceof Node ? event.target : null)) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (!this.visible) return;
      if (!this.editor.atAnchor()) {
        this.hide();
        this.editor.draw();
        return;
      }
      const start = performance.now();
      const rect = this.mirror.measure();
      const geometry = performance.now();
      if (this.editor.selection) this.candidates.place(rect);
      else this.candidates.hide();
      this.editor.renderTiming = { dom: this.domMs, geometry: geometry - start, position: performance.now() - geometry };
    });
  }
}
