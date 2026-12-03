"use client";

// The app's own confirmation dialog (QA-029 / QA-036 / QA-038 / QA-049 … B5): replaces the browser's confirm() / prompt().
// A native <dialog> opened with showModal(): focus stays inside, Esc and "Cancel" say no, the page behind is inert,
// it is labelled for screen readers and styled like the rest of the app. Promise-based so a click handler can
// `if (!(await askConfirm({...}))) return;`.

export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** The person must type this word (e.g. ERASE) before the confirm button works. */
  typeWord?: string;
};

let seq = 0;

export function askConfirm(o: ConfirmOptions): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  const id = `confirm-${++seq}`;
  const d = document.createElement("dialog");
  d.className = "app-dialog";
  d.setAttribute("aria-labelledby", `${id}-t`);
  if (o.message) d.setAttribute("aria-describedby", `${id}-m`);
  d.dataset.testid = "confirm-dialog";

  const form = document.createElement("form");
  form.method = "dialog";
  form.className = "space-y-4";
  const h = document.createElement("h2");
  h.id = `${id}-t`;
  h.className = "text-lg font-semibold";
  h.textContent = o.title;
  form.append(h);
  if (o.message) {
    const p = document.createElement("p");
    p.id = `${id}-m`;
    p.className = "whitespace-pre-line text-slate-700";
    p.textContent = o.message;
    form.append(p);
  }
  let input: HTMLInputElement | null = null;
  if (o.typeWord) {
    const label = document.createElement("label");
    label.className = "block text-sm font-medium text-slate-700";
    label.htmlFor = `${id}-w`;
    label.textContent = `Type ${o.typeWord} to confirm`;
    input = document.createElement("input");
    input.id = `${id}-w`;
    input.className = "input mt-1";
    input.autocomplete = "off";
    label.append(input);
    form.append(label);
  }
  const row = document.createElement("div");
  row.className = "flex flex-wrap justify-end gap-3 pt-2";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "btn btn-secondary";
  cancel.textContent = o.cancelLabel ?? "Cancel";
  const ok = document.createElement("button");
  ok.type = "submit";
  ok.value = "ok";
  ok.className = o.danger ? "btn btn-danger" : "btn btn-primary";
  ok.textContent = o.confirmLabel ?? "Confirm";
  row.append(cancel, ok);
  form.append(row);
  d.append(form);
  document.body.append(d);

  if (input) {
    const want = o.typeWord!;
    const sync = () => (ok.disabled = input!.value.trim() !== want);
    input.addEventListener("input", sync);
    sync();
  }

  return new Promise((resolve) => {
    let done = false;
    const finish = (yes: boolean) => {
      if (done) return;
      done = true;
      if (d.open) d.close();
      d.remove();
      resolve(yes);
    };
    cancel.addEventListener("click", () => finish(false));
    d.addEventListener("cancel", () => finish(false)); // Esc
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (ok.disabled) return;
      finish(true);
    });
    d.showModal();
    (input ?? cancel).focus(); // the safe choice has focus; Enter on it does nothing harmful
  });
}
