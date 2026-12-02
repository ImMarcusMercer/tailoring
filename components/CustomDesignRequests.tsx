"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import PageHeader from "./PageHeader";
import { useShop } from "./ShopProvider";
import { garmentCategories } from "./DesignPages";

type RequestRecord = {
  id?: string;
  name: string;
  category: string;
  description: string;
  colors: string;
  fabric: string;
  details: string;
  status: string;
  generated_image_path?: string | null;
  created_at?: string;
};

export default function CustomDesignRequests() {
  const { user } = useShop();
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [form, setForm] = useState<RequestRecord>({ name: "", category: "Jersey", description: "", colors: "", fabric: "", details: "", status: "submitted" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [generated, setGenerated] = useState("");

  async function load() {
    const response = await fetch("/api/custom-design/requests");
    if (response.ok) setRequests(((await response.json()) as { requests: RequestRecord[] }).requests || []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/custom-design/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await response.json() as { request?: RequestRecord; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not submit request.");
      setMessage("Design request submitted.");
      setForm({ name: "", category: "Jersey", description: "", colors: "", fabric: "", details: "", status: "submitted" });
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not submit request."); }
    finally { setBusy(false); }
  }

  async function generate(record: RequestRecord) {
    setBusy(true); setError(""); setMessage(""); setGenerated("");
    try {
      const response = await fetch("/api/custom-design/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(record) });
      const data = await response.json() as { image?: string; error?: string };
      if (!response.ok || !data.image) throw new Error(data.error || "Could not generate draft.");
      setGenerated(data.image);
      setMessage("Draft generated for review. It is not published.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not generate draft."); }
    finally { setBusy(false); }
  }

  return <>
    <PageHeader title="Custom design requests" subtitle="Submit a design brief. Staff can generate a private artwork draft for admin review." />
    <section className="glass card editor">
      <h2>New request</h2>
      <form className="form-grid" onSubmit={submit}>
        <label className="input-group"><span>Design name</span><input className="input" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="input-group"><span>Category</span><select className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{garmentCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label className="input-group"><span>Description</span><textarea className="textarea" required minLength={5} maxLength={1200} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <label className="input-group"><span>Colors</span><input className="input" maxLength={300} value={form.colors} onChange={(e) => setForm({ ...form, colors: e.target.value })} /></label>
        <label className="input-group"><span>Fabric</span><input className="input" maxLength={120} value={form.fabric} onChange={(e) => setForm({ ...form, fabric: e.target.value })} /></label>
        <label className="input-group"><span>Additional details</span><textarea className="textarea" maxLength={1200} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} /></label>
        <div className="form-actions"><button className="btn btn-accent" disabled={busy} type="submit">{busy ? "Submitting…" : "Submit request"}</button></div>
      </form>
      {message && <p className="success-message" role="status">{message}</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </section>
    <section className="glass card editor">
      <h2>{user.role === "customer" ? "My requests" : "Submitted requests"}</h2>
      {!requests.length && <p className="muted">No design requests yet.</p>}
      {requests.map((record) => <article className="mini-row" key={record.id || record.name}>
        <div><b>{record.name}</b><p>{record.category} · {record.status}</p><span className="muted">{record.description}</span></div>
        {user.role !== "customer" && <button className="btn btn-ghost" disabled={busy} onClick={() => void generate(record)}>Generate draft</button>}
      </article>)}
    </section>
    {generated && <section className="glass card editor"><h2>Generated draft</h2><p className="muted">This image is private and still requires admin approval.</p><Image unoptimized width={1024} height={1024} className="custom-generated-preview" src={generated} alt="Generated custom design draft" /></section>}
  </>;
}
