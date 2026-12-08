"use client";
import {isCustomerRole,canGenerateArtwork} from "@/lib/permissions";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import PageHeader from "./PageHeader";
import { useShop } from "./ShopProvider";
import { garmentCategories } from "./DesignPages";
import Garment3D from "./Garment3D";
import { prepareFabricPattern } from "@/lib/prepare-fabric-pattern";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {createStudioDocument} from "@/lib/studio-document";
import {localDrafts,saveLocalDraft} from "@/lib/studio-store";
import {readStudioFile,studioImageBlob} from "@/lib/studio-images";
import {designRequestSchema,sameBrief} from '@/lib/design-request';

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
  const router=useRouter();
  const { user } = useShop();
  const requestId=useRef<string|null>(null);
  const demoKey=`salapang-design-briefs-${user.id}`;
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [form, setForm] = useState<RequestRecord>({ name: "", category: "Jersey", description: "", colors: "", fabric: "", details: "", status: "submitted" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [generated, setGenerated] = useState("");
  const [generatedRequest,setGeneratedRequest]=useState<RequestRecord|null>(null);
  const [generatedPrompt,setGeneratedPrompt]=useState("");
  const [generatedOriginal, setGeneratedOriginal] = useState("");
  const [generatedCategory, setGeneratedCategory] = useState("Jersey");
  const [generatedMode, setGeneratedMode] = useState<"garment-reference" | "fabric-pattern">("garment-reference");
  const generatedMime = /^data:image\/(png|webp|jpeg)/.exec(generated)?.[1];
  const generatedExtension = generatedMime === "jpeg" ? "jpg" : generatedMime || "png";
  async function editInStudio() {
    setBusy(true);setError("");
    try { const blob=await studioImageBlob(generatedOriginal||generated);const image=await readStudioFile(new File([blob],"AI draft.png",{type:blob.type}));const document=createStudioDocument(generatedCategory as ReturnType<typeof createStudioDocument>["category"]);document.mode="B";document.inputKind="ai";document.name=generatedRequest?.name||"AI artwork draft";document.requestId=generatedRequest?.id;const id=crypto.randomUUID();document.sources=[{id,name:"Original generated output",url:image.url,originalUrl:image.url,width:image.width,height:image.height,provenance:"generated",prompt:generatedPrompt}];const previous=(await localDrafts()).find(d=>d.id===`recovery-${user.id}`);await saveLocalDraft({id:`recovery-${user.id}`,owner_id:user.id,revision:(previous?.revision||0)+1,name:document.name,status:"draft",document,updated_at:new Date().toISOString()});router.push("/designs/studio"); }
    catch(e){setError(e instanceof Error?e.message:"Cannot open draft.");setBusy(false);}
  }

  const load=useCallback(async()=>{
    if(user.demo){setRequests(JSON.parse(localStorage.getItem(demoKey)||'[]'));return;}
    const response = await fetch("/api/custom-design/requests");
    if (!response.ok)throw new Error('We could not load saved requests. Retry loading before submitting again.');
    setRequests(((await response.json()) as { requests: RequestRecord[] }).requests || []);
  },[user.demo,demoKey]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load().catch(e=>setError(e instanceof Error?e.message:'Saved requests are unavailable.')); }, [load]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      requestId.current ||=crypto.randomUUID();
      const input=designRequestSchema.parse({...form,id:requestId.current});
      if(user.demo){
        const rows:RequestRecord[]=JSON.parse(localStorage.getItem(demoKey)||'[]');
        const existing=rows.find(row=>row.id===input.id);
        if(existing&&!sameBrief(existing,input))throw new Error('Request ID already used for a different brief. Reload saved requests before submitting again.');
        if(!existing)rows.unshift({...input,status:'submitted',created_at:new Date().toISOString()});
        localStorage.setItem(demoKey,JSON.stringify(rows));
      }else{
      const response = await fetch("/api/custom-design/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const data = await response.json() as { request?: RequestRecord; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not submit request.");
      }
      requestId.current=null;
      setMessage(user.demo?'Design request saved in this browser for local testing.':'Design request submitted.');
      setForm({ name: "", category: "Jersey", description: "", colors: "", fabric: "", details: "", status: "submitted" });
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not submit request."); }
    finally { setBusy(false); }
  }

  async function generate(record: RequestRecord, outputMode: "garment-reference" | "fabric-pattern" = "garment-reference") {
    setBusy(true); setError(""); setMessage(""); setGenerated(""); setGeneratedOriginal("");
    try {
      const response = await fetch("/api/custom-design/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...record, outputMode }) });
      const data = await response.json() as { image?: string; prompt?:string; error?: string };
      if (!response.ok || !data.image) throw new Error(data.error || "Could not generate draft.");
      setGeneratedOriginal(data.image);setGeneratedRequest(record);setGeneratedPrompt(data.prompt||record.description);
      setGenerated(outputMode === "fabric-pattern" ? await prepareFabricPattern(data.image) : data.image);
      setGeneratedCategory(record.category);
      setGeneratedMode(outputMode);
      setMessage("Draft generated for review. It is not published.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not generate draft."); }
    finally { setBusy(false); }
  }

  return <>
    <PageHeader title="Custom design requests" subtitle="Submit a design brief. Staff can generate a private artwork draft for admin review." />
    <p><Link href="/designs/studio">Open Design Studio for uploads, logos and panel editing</Link></p>
    <section className="glass card editor">
      <h2>New request</h2>
      <form className="form-grid" onSubmit={submit}>
        <label className="input-group"><span>Design name</span><input className="input" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="input-group"><span>Category</span><select aria-label="Category" className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{garmentCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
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
      <h2>{isCustomerRole(user.role) ? "My requests" : "Submitted requests"}</h2>
      {!requests.length && <p className="muted">No design requests yet.</p>}
      {requests.map((record) => <article className="mini-row" key={record.id || record.name}>
        <div><b>{record.name}</b><p>{record.category} · {record.status}</p><span className="muted">{record.description}</span></div>
        {canGenerateArtwork(user.role) && <div className="kpi-row"><button className="btn btn-ghost" disabled={busy} onClick={() => void generate(record)}>Generate draft</button><button className="btn btn-ghost" disabled={busy} onClick={() => void generate(record, "fabric-pattern")}>Generate fabric pattern</button></div>}
      </article>)}
    </section>
    {generated && <section className="glass card editor"><button className="btn btn-accent" disabled={busy} onClick={()=>void editInStudio()}>Edit generated draft in Studio</button><h2>{generatedMode === "fabric-pattern" ? "Fabric pattern draft" : "Generated draft"}</h2><p className="muted">This image is private and still requires admin approval.</p><Image unoptimized width={1024} height={1024} className="custom-generated-preview" src={generated} alt={generatedMode === "fabric-pattern" ? "Generated fabric pattern" : "Generated garment reference"} />{generatedMode === "fabric-pattern" && <><div className="preview-3d" style={{ minHeight: 420 }}><Garment3D size="M" category={generatedCategory} frontImage={generated} backImage={generated} /></div><p className="muted">Review the pattern, then download the editor-ready image for front/back artwork. It meets the 750 KB upload limit.</p></>}<a className="btn btn-ghost" href={generated} download={`${generatedMode === "fabric-pattern" ? "fabric-pattern" : "garment-reference"}.${generatedExtension}`}>Download draft</a>{generatedOriginal && generatedOriginal !== generated && <a className="btn btn-ghost" href={generatedOriginal} download={`fabric-pattern-source.${/^data:image\/(webp|jpeg)/.exec(generatedOriginal)?.[1]?.replace("jpeg", "jpg") || "png"}`}>Download original</a>}</section>}
  </>;
}
