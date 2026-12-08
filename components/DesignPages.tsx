"use client";
import { modelPoses, poseLabels, type ModelPose } from '@/lib/model-pose-options';

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageHeader from "./PageHeader";
import {garmentLabel} from "@/lib/dress-styles";
import {signInFor} from '@/lib/guest-access';
import Garment3D from "./Garment3D";
import CatalogGarmentPreview from "./CatalogGarmentPreview";
import { useShop } from "./ShopProvider";
import { Action, Field, LiquidDialog, LoadingSpinner, SaveForm, number, value } from "./ShopUI";
import { currency, isAdmin, sizes, type ShopDesign } from "@/lib/shop";
import { assetUrl, imageUrl, saveAsset } from "@/lib/assets";
import { studioCategories } from "@/lib/studio-document";
import type { PreviewSex } from "@/lib/garment-assets";

const CUSTOM_DRAFT_KEY = "salapang-custom-draft";
function usePreviewUrlCleanup(url: string | undefined) {
  useEffect(() => () => { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); }, [url]);
}
export const garmentCategories = [...studioCategories];

export function Designs() {
  const { state, user } = useShop();
  const [selected, setSelected] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [previewMode,setPreviewMode]=useState<'2d'|'3d'>('2d');

  const rows = state.designs.filter(
    (d) =>
      d.is_published &&
      `${d.name} ${d.category} ${d.fabric}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <>
      <PageHeader
        title="Design catalog"
        subtitle="Browse available styles, inspect them from every angle, choose your size, and place an order."
        action={
          <div className="kpi-row">
            <Link className="btn btn-ghost" href={user.guest?signInFor('/designs/studio'):'/designs/studio'}>{user.guest?'Sign in to design':'Design Studio'}</Link>
            {isAdmin(user.role) ? (
              <>
                <Link className="btn btn-primary" href="/designs/studio">
                  Create design
                </Link>
                <button className="btn btn-ghost" onClick={() => setCustomOpen(true)}>
                  Custom order
                </button>
                <Link className="btn btn-ghost" href="/designs/admin">
                  Manage designs
                </Link>
              </>
            ) : <Link className="btn btn-ghost" href="/designs/custom">Request custom design</Link>}
          </div>
        }
      />

      {isAdmin(user.role) && !user.demo && user.aal !== "aal2" && (
        <section className="glass card security-notice" role="alert">
          <div>
            <b>Two-factor authentication is required for design management.</b>
            <p className="muted">Creating designs changes the customer catalog and uploads protected artwork. Verify your authenticator before continuing.</p>
          </div>
          <Link className="btn btn-primary" href="/settings?security=mfa-required">Open security settings</Link>
        </section>
      )}

      <div className="catalog-toolbar"><input
        className="input filter"
        aria-label="Search designs"
        placeholder="Search designs, fabric or category"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      /><label className="catalog-view-selector">View<select className="input" aria-label="Catalog preview type" value={previewMode} onChange={e=>setPreviewMode(e.target.value as '2d'|'3d')}><option value="2d">2D cutout</option><option value="3d">3D model</option></select></label></div>

      <div className="design-grid">
        {rows.map((d) => {
          const reviews = state.design_reviews.filter((r) => r.design_id === d.id && r.is_visible);
          return (
            <button className="glass card design-card" key={d.id} onClick={() => setSelected(d.id)}>
              <div className="design-preview">
                <CatalogGarmentPreview key={JSON.stringify([previewMode,d])} design={d} mode={previewMode}/>
                <span className="catalog-preview-badge">{previewMode==='2d'?'2D cutout':'3D preview'}</span>
              </div>
              <div className="design-body">
                <h3>{d.name}</h3>
                <p>{garmentLabel(d.category,d.studio_snapshot?.dressStyle)}</p>
                <div className="design-meta">
                  <span>{currency(d.base_price)}</span>
                  <span>
                    {reviews.length ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1) : "New"}
                    {" · "}{reviews.length} review{reviews.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {!rows.length && (
        <section className="glass card empty-state">
          <h3>No designs found</h3>
          <p>Try a different search, or check back when new styles are published.</p>
        </section>
      )}

      {selected && <DesignPreview id={selected} initialMode="3d" onClose={() => setSelected(null)} />}
      {isAdmin(user.role) && <CustomDesignDialog open={customOpen} onClose={() => setCustomOpen(false)} />}
    </>
  );
}

function CatalogPoseDialog({design,onClose}:{design:ShopDesign;onClose:()=>void}) {
  const { execute } = useShop();
  const [pose,setPose] = useState<ModelPose>(design.model_asset_path ? 'neutral' : design.catalog_pose || 'neutral');
  return <LiquidDialog open onClose={onClose} title="Catalog model pose" className="catalog-pose-dialog">
    <div className="dialog-top"><h2>Catalog model pose</h2><button className="btn btn-ghost" onClick={onClose}>Close</button></div>
    <p>{design.name} ? Choose the pose customers see in the 3D catalog.</p>
    <div className="preview-3d"><Garment3D fullBody pose={pose} onPoseChange={setPose} size="M" category={design.category} dressStyle={design.studio_snapshot?.dressStyle} frontImage={imageUrl(design.front_asset_path)} backImage={imageUrl(design.back_asset_path)} modelPath={design.model_asset_path} atlasImage={design.studio_snapshot ? imageUrl(design.studio_snapshot.atlasUrl) : undefined} atlasVariants={design.studio_snapshot?.variantAtlases}/></div>
    <SaveForm button="Save catalog pose" onSave={async()=>{await execute({type:'design.pose',id:design.id,pose});onClose();}}>
      <label className="input-group">Catalog pose<select className="select" aria-label="Catalog pose" value={pose} disabled={Boolean(design.model_asset_path)} onChange={event=>setPose(event.target.value as ModelPose)}>{modelPoses.map(option=><option key={option} value={option}>{poseLabels[option]}</option>)}</select></label>
      <p className="muted">{design.model_asset_path ? 'Uploaded models keep their supplied pose.' : '2D cutouts and production artwork stay in the original neutral layout.'}</p>
    </SaveForm>
  </LiquidDialog>;
}

function DesignPreview({ id, initialMode, onClose }: { id: string; initialMode:'2d'|'3d'; onClose: () => void }) {
  const { state, user, execute } = useShop();
  const [size, setSize] = useState("M");
  const [previewMode,setPreviewMode]=useState(initialMode);
  const [previewPose,setPreviewPose]=useState<ModelPose>(state.designs.find(design=>design.id===id)?.catalog_pose || 'neutral');
  const [previewSex, setPreviewSex] = useState<PreviewSex>();
  const d = state.designs.find((design) => design.id === id);
  if (!d) return null;

  const reviews = state.design_reviews.filter((review) => review.design_id === id && review.is_visible);
  const mine = reviews.find((review) => review.author_id === user.id);
  const chosen = d.available_sizes.includes(size as (typeof sizes)[number]) ? size : d.available_sizes[0];
  const average = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0;

  return (
    <LiquidDialog open onClose={onClose} title={`${d.name} design preview`} className="design-dialog">
      <div className="dialog-top">
        <strong>{garmentLabel(d.category,d.studio_snapshot?.dressStyle)}</strong>
        <Link className="btn btn-ghost" href={user.guest?signInFor(`/designs/studio?design=${encodeURIComponent(d.id)}`):`/designs/studio?design=${encodeURIComponent(d.id)}`}>{user.guest?'Sign in to use this design':'Use this Design'}</Link>
        <button className="btn btn-ghost" onClick={onClose} aria-label="Close preview">Close</button>
      </div>

      <div className="reference-layout">
        <section className="model-pane" aria-label={`${d.name} garment preview`}>
          <Garment3D
            pose={previewPose}
            onPoseChange={setPreviewPose}
            previewMode={previewMode}
            onPreviewModeChange={setPreviewMode}
            size={chosen}
            frontImage={imageUrl(d.front_asset_path)}
            backImage={imageUrl(d.back_asset_path)}
            modelPath={d.model_asset_path}
            atlasImage={d.studio_snapshot ? imageUrl(d.studio_snapshot.atlasUrl) : undefined}
            atlasVariants={d.studio_snapshot?.variantAtlases}
            dressStyle={d.studio_snapshot?.dressStyle}
            category={d.category}
            sex={previewSex}
            onSexChange={setPreviewSex}
          />
          <div className="model-overlay">
            <b>{d.name}</b>
            <div>Size {chosen} · {previewMode==='2d'?'Finished garment cutout':'drag to rotate · scroll to zoom'}</div>
          </div>
        </section>

        <div className="size-strip" aria-label="Choose garment size">
          {sizes.map((candidate) => {
            const available = d.available_sizes.includes(candidate);
            const active = candidate === chosen;
            return (
              <button
                type="button"
                className={`size-card ${active ? "active" : ""}`}
                key={candidate}
                disabled={!available}
                onClick={() => available && setSize(candidate)}
                aria-pressed={active}
                aria-label={`${candidate} ${available ? "available" : "unavailable"}`}
              >
                <span className="size-sub">SIZE</span>
                <span className="size-main">{candidate}</span>
                <span className="size-sub">{available ? (active ? "SELECTED" : "AVAILABLE") : "UNAVAILABLE"}</span>
              </button>
            );
          })}
        </div>

        <section className="details-pane">
          <h2>{d.name}</h2>
          <p>{d.description}</p>
          <div className="spec-grid">
            <div className="spec-row"><span>Fabric</span><b>{d.fabric}</b></div>
            <div className="spec-row"><span>Category</span><b>{d.category}</b></div>
            <div className="spec-row"><span>Selected size</span><b>{chosen}</b></div>
            <div className="spec-row"><span>Starting price</span><b>{currency(d.base_price)}</b></div>
          </div>
          <p className="editor">Final fit can be refined using your saved measurements or an in-shop fitting.</p>
          <div className="dialog-actions">
            <Link className="btn btn-accent" href={user.guest?signInFor(`/orders/new?design=${d.id}&size=${chosen}${d.studio_snapshot?.dressStyle?'&sex=female':previewSex?`&sex=${previewSex}`:''}`):`/orders/new?design=${d.id}&size=${chosen}${d.studio_snapshot?.dressStyle ? "&sex=female" : previewSex ? `&sex=${previewSex}` : ""}`}>
              {user.guest?'Sign in to order':`Select ${chosen} · Continue`}
            </Link>
          </div>
        </section>

        <section className="ratings-pane">
          <div className="rating-summary">
            <div>
              <span className="rating-score">{reviews.length ? average.toFixed(1) : "—"}</span>
              <div className="stars" aria-label={reviews.length ? `${average.toFixed(1)} out of 5` : "No ratings yet"}>
                {reviews.length ? `${"★".repeat(Math.round(average))}${"☆".repeat(5 - Math.round(average))}` : "☆☆☆☆☆"}
              </div>
            </div>
            <div>
              <b>Ratings & comments</b>
              <p>{reviews.length} review{reviews.length === 1 ? "" : "s"}</p>
            </div>
          </div>

          <div className="comment-list">
            {reviews.map((review) => (
              <div className="comment" key={review.id}>
                <strong>{state.profiles.find((profile) => profile.id === review.author_id)?.display_name || "Customer"} · {review.rating}/5</strong>
                <p>{review.comment}</p>
              </div>
            ))}
            {!reviews.length && <p className="muted">No comments yet. Be the first to review this design.</p>}
          </div>

          <div className="editor">
            {user.guest?<p><Link className="btn btn-ghost" href={signInFor('/designs')}>Sign in to write a review</Link></p>:
            <SaveForm
              button={mine ? "Update review" : "Post review"}
              onSave={async (form) => execute({
                type: "review.save",
                id: mine?.id || crypto.randomUUID(),
                design_id: id,
                rating: number(form, "rating"),
                comment: value(form, "comment"),
              })}
            >
              <div className="form-grid compact-form">
                <Field label="Rating" name="rating" value={mine?.rating || 5}>
                  {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating}/5</option>)}
                </Field>
                <Field label="Comment" name="comment" type="textarea" value={mine?.comment} />
              </div>
            </SaveForm>}
          </div>
        </section>
      </div>
    </LiquidDialog>
  );
}

export function DesignAdmin({ initialCustom = false }: { initialCustom?: boolean }) {
  const { state, user, execute } = useShop();
  const router = useRouter();
  const [edit, setEdit] = useState<ShopDesign | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(initialCustom);
  const [notice, setNotice] = useState("");
  const [poseDesign, setPoseDesign] = useState<ShopDesign | null>(null);

  if (!isAdmin(user.role)) return <p role="alert">You do not have permission to manage designs.</p>;

  function openNew() {
    router.push("/designs/studio");
  }

  function openEdit(design: ShopDesign) {
    setEdit(design);
    setEditorOpen(true);
    setNotice("");
  }

  return (
    <>
      <PageHeader
        title="Design management"
        subtitle="Create catalog designs, save them to the shop database, and publish them to the customer catalog."
        action={
          <div className="kpi-row">
            <button className="btn btn-primary" onClick={openNew}>Create design</button>
            <button className="btn btn-ghost" onClick={() => setCustomOpen(true)}>Custom order</button>
            <Link className="btn btn-ghost" href="/designs">View catalog</Link>
          </div>
        }
      />

      <section className="glass card design-flow" aria-label="Design publishing flow">
        <div className="flow-step"><span>1</span><div><b>Create</b><p>Add design details, artwork and sizes.</p></div></div>
        <div className="flow-connector" aria-hidden="true">→</div>
        <div className="flow-step"><span>2</span><div><b>Save</b><p>The design is stored in the shop database.</p></div></div>
        <div className="flow-connector" aria-hidden="true">→</div>
        <div className="flow-step"><span>3</span><div><b>Showcase</b><p>Published designs appear immediately in the Designs catalog.</p></div></div>
      </section>

      {notice && (
        <section className="glass card success-banner" role="status">
          <div><b>{notice}</b><p>You can edit the design at any time or review it in the customer catalog.</p></div>
          <Link className="btn btn-accent" href="/designs">Open Designs</Link>
        </section>
      )}

      <section className="glass card editor">
        <div className="section-row">
          <div>
            <h2>Saved designs</h2>
            <p className="muted">Only designs marked Published are visible to customers.</p>
          </div>
          <button className="btn btn-primary" onClick={openNew}>Add design</button>
        </div>
        {!state.designs.length && <p>No designs have been created yet.</p>}
        <div className="admin-design-grid">
          {state.designs.map((d) => (
            <article className="mini-row admin-design-row" key={d.id}>
              <div>
                <b>{d.name}</b>
                <p>{d.category} · {currency(d.base_price)}</p>
                <span className={`badge ${d.is_published ? "success" : ""}`}>{d.is_published ? "Published" : "Archived"}</span>
              </div>
              <div className="kpi-row">
                {d.is_published && <Link className="btn btn-ghost" href="/designs">View</Link>}
                <button className="btn btn-ghost" onClick={() => setPoseDesign(d)}>Catalog pose</button>
                <button className="btn btn-ghost" onClick={() => openEdit(d)}>Edit</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="glass card editor">
        <h2>Review moderation</h2>
        <p>Hide comments that are abusive, irrelevant, or inappropriate.</p>
        {!state.design_reviews.length && <p>No design reviews yet.</p>}
        {state.design_reviews.map((review) => {
          const design = state.designs.find((d) => d.id === review.design_id);
          const author = state.profiles.find((p) => p.id === review.author_id);
          return (
            <div className="mini-row" key={review.id}>
              <div>
                <b>{design?.name || "Design"} · {review.rating}/5</b>
                <p>{author?.display_name || "Customer"}: {review.comment}</p>
                <span className="badge">{review.is_visible ? "Visible" : "Hidden"}</span>
              </div>
              <Action run={() => execute({ type: "review.moderate", id: review.id, is_visible: !review.is_visible })}>
                {review.is_visible ? "Hide" : "Show"}
              </Action>
            </div>
          );
        })}
      </section>

      {poseDesign && <CatalogPoseDialog key={poseDesign.id} design={poseDesign} onClose={() => setPoseDesign(null)} />}
      <CatalogDesignDialog
        key={edit?.id || (editorOpen ? "new-open" : "new-closed")}
        open={editorOpen}
        edit={edit}
        onClose={() => setEditorOpen(false)}
        onSaved={(published) => {
          setEditorOpen(false);
          setEdit(null);
          setNotice(published ? "Design saved and published." : "Design saved as archived.");
        }}
      />
      <CustomDesignDialog open={customOpen} onClose={() => setCustomOpen(false)} />
    </>
  );
}

function CatalogDesignDialog({
  open,
  edit,
  onClose,
  onSaved,
}: {
  open: boolean;
  edit: ShopDesign | null;
  onClose: () => void;
  onSaved: (published: boolean) => void;
}) {
  const { execute } = useShop();
  const [category, setCategory] = useState(edit?.category || "Dress Shirt");
  const [frontPreview, setFrontPreview] = useState<string | undefined>(imageUrl(edit?.front_asset_path));
  const [backPreview, setBackPreview] = useState<string | undefined>(imageUrl(edit?.back_asset_path));
  const [modelPreview, setModelPreview] = useState<string | undefined>(assetUrl(edit?.model_asset_path, "garment-models"));
  const [previewSize, setPreviewSize] = useState("M");
  usePreviewUrlCleanup(frontPreview);
  usePreviewUrlCleanup(backPreview);
  usePreviewUrlCleanup(modelPreview);

  function previewFile(file: File | undefined, setter: (url: string | undefined) => void) {
    if (!file) return;
    setter(URL.createObjectURL(file));
  }

  return (
    <LiquidDialog open={open} onClose={onClose} title={edit ? `Edit ${edit.name}` : "Create design"} className="catalog-design-dialog">
      <div className="dialog-top">
        <div>
          <strong>{edit ? "Edit catalog design" : "Create catalog design"}</strong>
          <p className="muted dialog-subtitle">Complete the details, preview the garment, then save it to the catalog.</p>
        </div>
        <button className="btn btn-ghost" onClick={onClose}>Close</button>
      </div>

      <div className="dialog-flow-mini" aria-label="Design creation steps">
        <span className="active">1 · Details</span><span>2 · Artwork & sizes</span><span>3 · Save & publish</span>
      </div>

      <div className="catalog-dialog-grid">
        <section className="catalog-preview-panel">
          <div className="preview-3d">
            <Garment3D
              size={previewSize}
              frontImage={frontPreview}
              backImage={backPreview}
              modelPath={modelPreview}
              category={category}
            />
          </div>
          <div className="kpi-row size-button-row" aria-label="Preview garment size">
            {sizes.map((s) => (
              <button type="button" key={s} className={`btn ${previewSize === s ? "btn-primary" : "btn-ghost"}`} onClick={() => setPreviewSize(s)}>
                {s}
              </button>
            ))}
          </div>
          <p className="muted">Preview changes are for inspection only. Available customer sizes are selected in the form.</p>
        </section>

        <section className="catalog-form-panel">
          <SaveForm
            button={edit ? "Update design" : "Save design"}
            onSave={async (f) => {
              const upload = async (name: string, previous: string | null, model = false) => {
                const file = f.get(name);
                return file instanceof File && file.size ? saveAsset(file, model ? "model" : "design") : previous;
              };
              const front = await upload("front", edit?.front_asset_path || null);
              const back = await upload("back", edit?.back_asset_path || null);
              if (!front || !back) throw new Error("Add both front and back artwork before saving the design.");
              const model = await upload("model", edit?.model_asset_path || null, true);
              const availableSizes = f.getAll("sizes").map(String) as (typeof sizes)[number][];
              if (!availableSizes.length) throw new Error("Choose at least one available size.");
              const published = value(f, "is_published") === "true";

              await execute({
                type: "design.save",
                data: {
                  id: edit?.id || value(f, "_requestId"),
                  name: value(f, "name"),
                  category: value(f, "category"),
                  description: value(f, "description"),
                  fabric: value(f, "fabric"),
                  base_price: number(f, "base_price"),
                  front_asset_path: front,
                  back_asset_path: back,
                  model_asset_path: model,
                  is_published: published,
                  available_sizes: availableSizes,
                },
              });
              onSaved(published);
            }}
          >
            <div className="form-grid">
              <Field label="Design name" name="name" value={edit?.name} minLength={2} maxLength={200} />
              <label className="input-group">
                <span>Category</span>
                <select aria-label="Category" name="category" className="select" value={category} onChange={(e) => setCategory(e.target.value)} required>
                  {garmentCategories.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <Field label="Base price" name="base_price" type="number" min={0.01} step="0.01" value={edit?.base_price || 1850} />
              <Field label="Fabric" name="fabric" value={edit?.fabric || "Premium cotton"} />
              <Field label="Description" name="description" type="textarea" value={edit?.description} minLength={10} maxLength={2000} />
              <Field label="Catalog visibility" name="is_published" value={String(edit?.is_published ?? true)}>
                <option value="true">Published — visible to customers</option>
                <option value="false">Archived — hidden from customers</option>
              </Field>
              <label className="input-group">
                <span>Front artwork (PNG, JPEG, or WebP)</span>
                <input name="front" className="file-input" type="file" accept="image/png,image/jpeg,image/webp" required={!edit?.front_asset_path} onChange={(e) => previewFile(e.target.files?.[0], setFrontPreview)} />
                {edit?.front_asset_path && <small>Leave empty to keep the current front artwork.</small>}
              </label>
              <label className="input-group">
                <span>Back artwork (PNG, JPEG, or WebP)</span>
                <input name="back" className="file-input" type="file" accept="image/png,image/jpeg,image/webp" required={!edit?.back_asset_path} onChange={(e) => previewFile(e.target.files?.[0], setBackPreview)} />
                {edit?.back_asset_path && <small>Leave empty to keep the current back artwork.</small>}
              </label>
              <label className="input-group">
                <span>Optional 3D garment file (.glb)</span>
                <input name="model" className="file-input" type="file" accept=".glb,model/gltf-binary" onChange={(e) => previewFile(e.target.files?.[0], setModelPreview)} />
                <small>Without a GLB file, the built-in garment preview is used.</small>
              </label>
            </div>
            <fieldset className="size-fieldset">
              <legend>Available sizes</legend>
              {sizes.map((s) => (
                <label key={s} className="size-check">
                  <input type="checkbox" name="sizes" value={s} defaultChecked={edit ? edit.available_sizes.includes(s) : true} />
                  {s}
                </label>
              ))}
            </fieldset>
          </SaveForm>
        </section>
      </div>
    </LiquidDialog>
  );
}

export function CustomDesignDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useShop();
  const router = useRouter();
  const [size, setSize] = useState("M");
  const [front, setFront] = useState<string>();
  const [back, setBack] = useState<string>();
  const [category, setCategory] = useState("Dress Shirt");
  const [previewSex, setPreviewSex] = useState<PreviewSex>();
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState<"front" | "back" | null>(null);

  if (!isAdmin(user.role)) return null;

  async function choose(file: File | undefined, side: "front" | "back") {
    if (!file) return;
    setError("");
    setUploading(side);
    try {
      const path = await saveAsset(file, "custom");
      if (side === "front") setFront(path);
      else setBack(path);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not upload that image. Please try again.");
    } finally {
      setUploading(null);
    }
  }

  return (
    <LiquidDialog open={open} onClose={onClose} title="Create custom order" className="custom-design-dialog">
      <div className="dialog-top">
        <div>
          <strong>Custom order</strong>
          <p className="muted dialog-subtitle">Prepare a one-off design for a customer before checkout.</p>
        </div>
        <button className="btn btn-ghost" onClick={onClose}>Close</button>
      </div>

      <div className="custom-dialog-grid">
        <section className="custom-preview-panel">
          <div className="preview-3d">
            <Garment3D size={size} frontImage={imageUrl(front)} backImage={imageUrl(back)} category={category} sex={previewSex} onSexChange={setPreviewSex} />
          </div>
          <div className="kpi-row size-button-row" aria-label="Choose garment size">
            {sizes.map((s) => (
              <button type="button" key={s} className={`btn ${size === s ? "btn-primary" : "btn-ghost"}`} onClick={() => setSize(s)} aria-pressed={size === s}>
                {s}
              </button>
            ))}
          </div>
        </section>

        <section className="custom-form-panel">
          <SaveForm
            button="Continue to checkout"
            disabled={Boolean(uploading)}
            onSave={async (f) => {
              if (!front || !back) throw new Error("Please add both front and back artwork before continuing.");
              sessionStorage.setItem(CUSTOM_DRAFT_KEY, JSON.stringify({
                name: value(f, "name"),
                category,
                fabric: value(f, "fabric"),
                front,
                back,
                notes: value(f, "notes"),
              }));
              router.push(`/orders/new?design=custom&size=${size}${previewSex ? `&sex=${previewSex}` : ""}`);
            }}
          >
            <div className="form-grid">
              <Field label="Design name" name="name" value="Custom Design" />
              <label className="input-group">
                <span>Garment base</span>
                <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {garmentCategories.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <Field label="Fabric" name="fabric" value="Premium cotton" />
              <label className="input-group">
                <span>Front artwork</span>
                <input className="file-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void choose(e.target.files?.[0], "front")} />
                {uploading === "front" ? <small className="upload-status"><LoadingSpinner label="Uploading front artwork" /> Uploading…</small> : front ? <small>Front artwork ready</small> : null}
              </label>
              <label className="input-group">
                <span>Back artwork</span>
                <input className="file-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void choose(e.target.files?.[0], "back")} />
                {uploading === "back" ? <small className="upload-status"><LoadingSpinner label="Uploading back artwork" /> Uploading…</small> : back ? <small>Back artwork ready</small> : null}
              </label>
              <Field label="Design notes" name="notes" type="textarea" required={false} />
            </div>
            <p>Custom orders start at {currency(2200)} per garment.</p>
          </SaveForm>
          {error && <p role="alert" className="field-error">{error}</p>}
        </section>
      </div>
    </LiquidDialog>
  );
}
