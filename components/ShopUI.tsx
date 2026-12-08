"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useShop } from "./ShopProvider";

type FieldProps = {
  label: string;
  name: string;
  value?: string | number;
  type?: string;
  required?: boolean;
  children?: ReactNode;
  min?: number | string;
  max?: number | string;
  step?: string;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  autoComplete?: string;
  disabled?: boolean;
};

export function LoadingSpinner({ label = "Loading" }: { label?: string }) {
  return <span className="loading-spinner" role="img" aria-label={label} />;
}

export function Field({
  label,
  name,
  value,
  type = "text",
  required = true,
  children,
  ...props
}: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const [error, setError] = useState("");

  function validate(target: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
    setError(target.validity.valid ? "" : target.validationMessage);
  }

  const common = {
    id,
    name,
    required,
    disabled: props.disabled,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": error ? errorId : undefined,
    onBlur: (e: FormEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      validate(e.currentTarget),
    onInput: (e: FormEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      if (error) validate(e.currentTarget);
    },
  };

  return (
    <div className="input-group">
      <label htmlFor={id}>{label}</label>
      {children ? (
        <select {...common} className="select" defaultValue={value}>
          {children}
        </select>
      ) : type === "textarea" ? (
        <textarea
          {...common}
          className="textarea"
          defaultValue={value}
          minLength={props.minLength}
          maxLength={props.maxLength ?? 2000}
          placeholder={props.placeholder}
        />
      ) : (
        <input
          {...common}
          className="input"
          type={type}
          defaultValue={value}
          {...props}
        />
      )}
      {error && (
        <small id={errorId} className="field-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

function progressLabel(button: string) {
  const verb = button.trim().split(/\s+/)[0]?.toLowerCase();
  if (verb === "place") return "Placing order…";
  if (verb === "send") return "Sending…";
  if (verb === "post") return "Posting…";
  if (verb === "update") return "Updating…";
  if (verb === "record") return "Recording…";
  if (verb === "create") return "Creating…";
  if (verb === "verify") return "Verifying…";
  if (verb === "request") return "Sending request…";
  return "Saving changes…";
}

export function SaveForm({
  children,
  onSave,
  button = "Save",
  onDone,
  successMessage = "Your changes were saved successfully.",
  resetOnSuccess = false,
  disabled = false,
}: {
  children: ReactNode;
  onSave: (data: FormData) => Promise<void>;
  button?: string;
  onDone?: () => void;
  successMessage?: string;
  resetOnSuccess?: boolean;
  disabled?: boolean;
}) {
  const { busy } = useShop();
  const formRef = useRef<HTMLFormElement>(null);
  const request = useRef<string | null>(null);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [valid, setValid] = useState(true);

  useEffect(() => {
    // Quantity/customer changes can add or remove required controls after the
    // input event. Check the committed form, including after a successful reset.
    const frame = requestAnimationFrame(() => {
      if (formRef.current) setValid(formRef.current.checkValidity());
    });
    return () => cancelAnimationFrame(frame);
  }, [children, busy, saving, disabled]);

  return (
    <form
      ref={formRef}
      noValidate
      onInput={(e) => { setValid(e.currentTarget.checkValidity()); setSaved(false); setError(""); }}
      onChange={(e) => { setValid(e.currentTarget.checkValidity()); setSaved(false); setError(""); }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (submitting.current || busy || disabled) return;
        const form = e.currentTarget;
        if (!form.checkValidity()) {
          setValid(false);
          setError("Please review the highlighted fields before continuing.");
          const firstInvalid = form.querySelector<HTMLElement>(":invalid");
          firstInvalid?.focus();
          firstInvalid?.dispatchEvent(new Event("blur", { bubbles: true }));
          return;
        }

        setError("");
        submitting.current = true;
        setSaved(false);
        setSaving(true);
        try {
          const data = new FormData(form);
          request.current ||= crypto.randomUUID();
          data.set("_requestId", request.current);
          await onSave(data);
          request.current = null;
          setSaved(true);
          if (resetOnSuccess) form.reset();
          onDone?.();
        } catch (err) {
          setError(err instanceof Error ? err.message : "We could not save your changes. Please try again.");
        } finally {
          submitting.current = false;
          setSaving(false);
        }
      }}
    >
      <fieldset disabled={disabled || busy || saving} className="form-fields" aria-busy={saving}>
        {children}
        <div className="form-actions">
          <button className="btn btn-accent submit-button" type="submit" disabled={!valid || busy || saving}>
            {saving && <LoadingSpinner label="Saving" />}
            <span>{saving ? progressLabel(button) : saved ? "Saved ✓" : button}</span>
          </button>
        </div>
      </fieldset>
      {!valid && !error && <p className="form-validation-hint" role="status">Complete the required fields and correct invalid values to continue.</p>}
      {saving && (
        <p className="form-progress" role="status" aria-live="polite">
          <LoadingSpinner label="Processing" /> Please keep this page open while we finish.
        </p>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      {saved && <p className="success-message" role="status">{successMessage}</p>}
    </form>
  );
}

export function Action({
  children,
  run,
  danger = false,
}: {
  children: ReactNode;
  run: () => Promise<void>;
  danger?: boolean;
}) {
  const { busy } = useShop();
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  return (
    <span className="action-wrap">
      <button
        className={`btn ${danger ? "btn-danger" : "btn-ghost"}`}
        disabled={busy || running}
        onClick={async () => {
          if (danger && !window.confirm("Delete this record? This cannot be undone.")) return;
          setError("");
          setRunning(true);
          try {
            await run();
          } catch (e) {
            setError(e instanceof Error ? e.message : "We could not complete that action. Please try again.");
          } finally {
            setRunning(false);
          }
        }}
      >
        {running && <LoadingSpinner label="Working" />}
        {running ? "Working…" : children}
      </button>
      {error && <span role="alert" className="field-error">{error}</span>}
    </span>
  );
}

export function LiquidDialog({
  open,
  onClose,
  title,
  children,
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<Element | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        returnFocus.current = document.activeElement;
        dialog.showModal();
      }
      const trigger = returnFocus.current;
      return () => {
        // Unmounting an open native dialog does not restore focus. Wait for
        // removal, and ignore React Strict Mode's initial effect cleanup.
        queueMicrotask(() => {
          if ((!dialog.isConnected || !dialog.open) && trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
        });
      };
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`native-dialog liquid-dialog floating-glass ${className}`.trim()}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}
      aria-label={title}
    >
      {children}
    </dialog>
  );
}

export function Table({
  headings,
  children,
  empty,
}: {
  headings: string[];
  children: ReactNode;
  empty?: boolean;
}) {
  return (
    <div className="glass table-wrap">
      <table>
        <thead>
          <tr>{headings.map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {empty ? <tr><td colSpan={headings.length}>No records found.</td></tr> : children}
        </tbody>
      </table>
    </div>
  );
}

export const value = (form: FormData, key: string) => String(form.get(key) || "").trim();
export const number = (form: FormData, key: string) => Number(value(form, key));
export const nullable = (form: FormData, key: string) => value(form, key) || null;

export function exportCSV(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          let v = String(cell);
          if (/^[=+@\-\t\r]/.test(v)) v = `'${v}`;
          return `"${v.replaceAll('"', '""')}"`;
        })
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
