"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import PageHeader from "./PageHeader";
import Garment3D from "./Garment3D";
import { useShop } from "./ShopProvider";
import { Field, SaveForm, value, number } from "./ShopUI";
import { currency, isAdmin, sizes, type ShopDesign } from "@/lib/shop";
import { imageUrl, saveAsset } from "@/lib/assets";

export function Designs() {
  const { state, user } = useShop();
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const rows = state.designs.filter(
    (d) =>
      d.is_published &&
      `${d.name} ${d.category} ${d.fabric}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="Design catalog"
        subtitle="Browse designs, inspect proportions, choose a size and place an order."
        action={
          <div className="kpi-row">
            <Link className="btn btn-primary" href="/designs/custom">
              Custom design
            </Link>
            {isAdmin(user.role) && (
              <Link className="btn btn-ghost" href="/designs/admin">
                Manage designs
              </Link>
            )}
          </div>
        }
      />
      <input
        className="input filter"
        aria-label="Search designs"
        placeholder="Search designs, fabric or category"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="design-grid">
        {rows.map((d) => {
          const reviews = state.design_reviews.filter(
            (r) => r.design_id === d.id && r.is_visible,
          );
          return (
            <button
              className="glass card design-card"
              key={d.id}
              onClick={() => setSelected(d.id)}
            >
              <div className="design-preview">
                {d.front_asset_path ? (
                  <Image
                    unoptimized
                    width={400}
                    height={240}
                    className="design-art"
                    src={imageUrl(d.front_asset_path)!}
                    alt={d.name}
                  />
                ) : (
                  <span className="shirt-glyph">♧</span>
                )}
              </div>
              <div className="design-body">
                <h3>{d.name}</h3>
                <p>{d.category}</p>
                <div className="design-meta">
                  <span>{currency(d.base_price)}</span>
                  <span>
                    {reviews.length
                      ? (
                          reviews.reduce((sum, r) => sum + r.rating, 0) /
                          reviews.length
                        ).toFixed(1)
                      : "New"}{" "}
                    · {reviews.length} reviews
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
      {!rows.length && <p>No published designs match your search.</p>}
      {selected && (
        <DesignPreview
          key={selected}
          id={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
function DesignPreview({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, user, execute } = useShop();
  const [size, setSize] = useState("M");
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const d = state.designs.find((design) => design.id === id)!;
  const reviews = state.design_reviews.filter(
    (review) => review.design_id === id && review.is_visible,
  );
  const mine = reviews.find((review) => review.author_id === user.id);
  const chosen = d.available_sizes.includes(size as (typeof sizes)[number])
    ? size
    : d.available_sizes[0];
  const average = reviews.length
    ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
    : 0;

  return (
    <dialog
      ref={ref}
      className="design-dialog native-dialog"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-label={`${d.name} design preview`}
    >
      <div className="dialog-top">
        <strong>Design view · {d.category}</strong>
        <button className="btn btn-ghost" onClick={onClose} aria-label="Close preview">
          Close
        </button>
      </div>

      <div className="reference-layout">
        <section className="model-pane" aria-label={`${d.name} interactive 3D preview`}>
          <Garment3D
            size={chosen}
            frontImage={imageUrl(d.front_asset_path)}
            backImage={imageUrl(d.back_asset_path)}
            modelPath={d.model_asset_path}
            category={d.category}
          />
          <div className="model-overlay">
            <b>{d.name}</b>
            <div>Selected size: {chosen} · drag to rotate · scroll to zoom</div>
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
          <p className="editor">Preview proportions are approximate. Final fit can use a saved measurement profile or fitting appointment.</p>
          <div className="dialog-actions">
            <Link className="btn btn-accent" href={`/orders/new?design=${d.id}&size=${chosen}`}>
              Select {chosen} · Continue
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
            <div><b>Ratings & comments</b><p>{reviews.length} review{reviews.length === 1 ? "" : "s"}</p></div>
          </div>

          <div className="comment-list">
            {reviews.map((review) => (
              <div className="comment" key={review.id}>
                <strong>
                  {state.profiles.find((profile) => profile.id === review.author_id)?.display_name || "Customer"} · {review.rating}/5
                </strong>
                <p>{review.comment}</p>
              </div>
            ))}
            {!reviews.length && <p className="muted">No comments yet. Be the first to review this design.</p>}
          </div>

          <div className="editor">
            <SaveForm
              button={mine ? "Update review" : "Post review"}
              onSave={async (form) =>
                execute({
                  type: "review.save",
                  id: mine?.id || crypto.randomUUID(),
                  design_id: id,
                  rating: number(form, "rating"),
                  comment: value(form, "comment"),
                })
              }
            >
              <div className="form-grid compact-form">
                <Field label="Rating" name="rating" value={mine?.rating || 5}>
                  {[5, 4, 3, 2, 1].map((rating) => (
                    <option key={rating} value={rating}>{rating}/5</option>
                  ))}
                </Field>
                <Field label="Comment" name="comment" type="textarea" value={mine?.comment} />
              </div>
            </SaveForm>
          </div>
        </section>
      </div>
    </dialog>
  );
}

export function DesignAdmin() {
  const { state, user, execute } = useShop();
  const [edit, setEdit] = useState<ShopDesign | null>(null);
  const [version, setVersion] = useState(0);
  if (!isAdmin(user.role))
    return <p role="alert">Administrator access required.</p>;
  return (
    <>
      <PageHeader
        title="Design administration"
        subtitle="Upload front/back artwork and optional GLB models. Publish or archive designs."
      />
      <div className="grid-2">
        <section className="glass card">
          <h2>{edit ? `Edit ${edit.name}` : "New design"}</h2>
          <SaveForm
            key={`${edit?.id}-${version}`}
            button="Save design"
            onDone={() => {
              setEdit(null);
              setVersion((v) => v + 1);
            }}
            onSave={async (f) => {
              const upload = async (
                name: string,
                previous: string | null,
                model = false,
              ) => {
                const file = f.get(name);
                return file instanceof File && file.size
                  ? saveAsset(file, model ? "model" : "design")
                  : previous;
              };
              const front = await upload(
                "front",
                edit?.front_asset_path || null,
              );
              const back = await upload("back", edit?.back_asset_path || null);
              if (!front || !back)
                throw new Error("Front and back artwork are required.");
              const model = await upload(
                "model",
                edit?.model_asset_path || null,
                true,
              );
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
                  is_published: value(f, "is_published") === "true",
                  available_sizes: f
                    .getAll("sizes")
                    .map(String) as (typeof sizes)[number][],
                },
              });
            }}
          >
            <div className="form-grid">
              <Field label="Design name" name="name" value={edit?.name} />
              <Field
                label="Category"
                name="category"
                value={edit?.category || "Dress Shirt"}
              >
                <option>Dress Shirt</option>
                <option>Polo</option>
                <option>T-Shirt</option>
                <option>Blazer</option>
                <option>Pants</option>
                <option>Dress</option>
              </Field>
              <Field
                label="Base price"
                name="base_price"
                type="number"
                min={0.01}
                step="0.01"
                value={edit?.base_price || 1850}
              />
              <Field
                label="Fabric"
                name="fabric"
                value={edit?.fabric || "Premium cotton"}
              />
              <Field
                label="Description"
                name="description"
                type="textarea"
                value={edit?.description}
              />
              <Field
                label="Visibility"
                name="is_published"
                value={String(edit?.is_published ?? true)}
              >
                <option value="true">Published</option>
                <option value="false">Archived</option>
              </Field>
              <label className="input-group">
                <span>Front artwork (PNG/JPEG/WebP, up to 750 KB)</span>
                <input
                  name="front"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  required={!edit?.front_asset_path}
                />
              </label>
              <label className="input-group">
                <span>Back artwork</span>
                <input
                  name="back"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  required={!edit?.back_asset_path}
                />
              </label>
              <label className="input-group">
                <span>Optional GLB model</span>
                <input name="model" type="file" accept=".glb" />
              </label>
            </div>
            <fieldset>
              <legend>Available sizes</legend>
              {sizes.map((s) => (
                <label key={s} className="size-check">
                  <input
                    type="checkbox"
                    name="sizes"
                    value={s}
                    defaultChecked={
                      edit ? edit.available_sizes.includes(s) : true
                    }
                  />
                  {s}
                </label>
              ))}
            </fieldset>
          </SaveForm>
          {edit && (
            <button className="btn btn-ghost" onClick={() => setEdit(null)}>
              Cancel edit
            </button>
          )}
        </section>
        <section className="glass card">
          <h2>All designs</h2>
          {state.designs.map((d) => (
            <div className="mini-row" key={d.id}>
              <div>
                <b>{d.name}</b>
                <p>
                  {currency(d.base_price)} ·{" "}
                  {d.is_published ? "Published" : "Archived"}
                </p>
              </div>
              <button className="btn btn-ghost" onClick={() => setEdit(d)}>
                Edit
              </button>
            </div>
          ))}
        </section>
      </div>
      <section className="glass card editor">
        <h2>Review moderation</h2>
        <p>Hide abusive or irrelevant comments without deleting the audit trail.</p>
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
              <button
                className="btn btn-ghost"
                onClick={() => void execute({ type: "review.moderate", id: review.id, is_visible: !review.is_visible })}
              >
                {review.is_visible ? "Hide" : "Show"}
              </button>
            </div>
          );
        })}
      </section>
    </>
  );
}

export function CustomDesign() {
  const router = useRouter();
  const [size, setSize] = useState("M");
  const [front, setFront] = useState<string>();
  const [back, setBack] = useState<string>();
  const [category, setCategory] = useState("Dress Shirt");
  const [error, setError] = useState("");
  async function choose(file: File | undefined, side: "front" | "back") {
    if (!file) return;
    setError("");
    try {
      const path = await saveAsset(file, "custom");
      if (side === "front") setFront(path);
      else setBack(path);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    }
  }
  return (
    <>
      <PageHeader
        title="Custom design maker"
        subtitle="Choose a base, add your artwork, and carry the complete design into your order."
      />
      <div className="grid-2">
        <section className="glass card">
          <div className="preview-3d">
            <Garment3D
              size={size}
              frontImage={imageUrl(front)}
              backImage={imageUrl(back)}
              category={category}
            />
          </div>
          <div className="kpi-row">
            {sizes.map((s) => (
              <button
                key={s}
                className={`btn ${size === s ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setSize(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </section>
        <section className="glass card">
          <SaveForm
            button="Continue with custom design"
            onSave={async (f) => {
              if (!front || !back)
                throw new Error("Choose front and back artwork first.");
              sessionStorage.setItem(
                "atelier-custom-draft",
                JSON.stringify({
                  name: value(f, "name"),
                  category,
                  fabric: value(f, "fabric"),
                  front,
                  back,
                  notes: value(f, "notes"),
                }),
              );
              router.push(`/orders/new?design=custom&size=${size}`);
            }}
          >
            <div className="form-grid">
              <Field label="Design name" name="name" value="Custom Design" />
              <label className="input-group">
                <span>Garment base</span>
                <select
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {[
                    "Dress Shirt",
                    "Polo",
                    "T-Shirt",
                    "Blazer",
                    "Pants",
                    "Dress",
                  ].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <Field label="Fabric" name="fabric" value="Premium cotton" />
              <label className="input-group">
                <span>Front artwork</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void choose(e.target.files?.[0], "front")}
                />
                {front && <small>Front artwork ready</small>}
              </label>
              <label className="input-group">
                <span>Back artwork</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void choose(e.target.files?.[0], "back")}
                />
                {back && <small>Back artwork ready</small>}
              </label>
              <Field
                label="Design notes"
                name="notes"
                type="textarea"
                required={false}
              />
            </div>
            <p>Custom orders start at {currency(2200)} per garment.</p>
          </SaveForm>
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
