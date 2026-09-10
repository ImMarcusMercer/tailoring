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
};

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
        <select
          {...common}
          className="select"
          defaultValue={value}
        >
          {children}
        </select>
      ) : type === "textarea" ? (
        <textarea
          {...common}
          className="textarea"
          defaultValue={value}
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

export function SaveForm({
  children,
  onSave,
  button = "Save",
  onDone,
}: {
  children: ReactNode;
  onSave: (data: FormData) => Promise<void>;
  button?: string;
  onDone?: () => void;
}) {
  const { busy } = useShop();
  const request = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [valid, setValid] = useState(true);

  useEffect(() => {
    setValid(formRef.current?.checkValidity() ?? true);
  }, [children]);

  return (
    <form
      ref={formRef}
      noValidate
      onInput={(e) => setValid(e.currentTarget.checkValidity())}
      onChange={(e) => setValid(e.currentTarget.checkValidity())}
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (!form.checkValidity()) {
          setValid(false);
          setError("Review the highlighted fields before continuing.");
          const firstInvalid = form.querySelector<HTMLElement>(":invalid");
          firstInvalid?.focus();
          firstInvalid?.dispatchEvent(new Event("blur", { bubbles: true }));
          return;
        }
        setError("");
        setSaved(false);
        setSaving(true);
        try {
          const data = new FormData(form);
          request.current ||= crypto.randomUUID();
          data.set("_requestId", request.current);
          await onSave(data);
          request.current = null;
          setSaved(true);
          onDone?.();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Unable to save.");
        } finally {
          setSaving(false);
        }
      }}
    >
      <fieldset disabled={busy || saving} className="form-fields">
        {children}
        <div className="form-actions">
          <button className="btn btn-accent" type="submit" disabled={!valid || busy || saving}>
            {saving ? `${button.replace(/^(Save|Send|Post|Update|Record|Create|Place)/, "$1")}…` : saved ? "Saved ✓" : button}
          </button>
        </div>
      </fieldset>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {saved && <p role="status">Saved successfully.</p>}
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
    <span>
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
            setError(e instanceof Error ? e.message : "Action failed.");
          } finally {
            setRunning(false);
          }
        }}
      >
        {running ? "Working…" : children}
      </button>
      {error && (
        <span role="alert" className="field-error">
          {error}
        </span>
      )}
    </span>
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
          <tr>
            {headings.map((h) => <th key={h}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {empty ? (
            <tr><td colSpan={headings.length}>No records found.</td></tr>
          ) : children}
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
