/** Replays the archived preview fitting code to preserve a per-variant baseline.
 * These GLBs are evidence only. Production imports never reference this folder.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { Group } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { preparePreviewGarment } from "../../lib/preview-garment";

class ExportFileReader {
  result: ArrayBuffer | string | null = null;
  onloadend?: () => void;
  onerror?: (error: unknown) => void;
  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }).catch(error => this.onerror?.(error));
  }
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then(result => {
      this.result = `data:${blob.type};base64,${Buffer.from(result).toString("base64")}`;
      this.onloadend?.();
    }).catch(error => this.onerror?.(error));
  }
}
Object.assign(globalThis, { FileReader: ExportFileReader });
const output = "artifacts/garment-quality/baseline-glb";
const factors = { XS: .90, S: .95, M: 1, L: 1.06, XL: 1.13, XXL: 1.21 };
async function load(path: string) {
  const data = await readFile(path);
  return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
}
async function main() {
await mkdir(output, { recursive: true });
for (const sex of ["male", "female"] as const) {
  const sourceBody = await load(`models/${sex}-base-mesh-base_${sex}.glb`);
  for (const category of ["Dress Shirt", "Polo", "T-Shirt", "Jersey", "Blazer", "Pants", "Dress"]) {
    const slug = category.toLowerCase().replaceAll(" ", "-");
    for (const [size, factor] of Object.entries(factors).filter(([size]) => size === "M")) {
      const { scene } = await load(`public/assets/3d/glb/garment_${slug}_${sex}_M.glb`);
      const body = clone(sourceBody.scene);
      const garment = preparePreviewGarment(scene, body, sex, category);
      // The former runtime used one M template and uniform scale for every size.
      // Hide empty print targets; the stored before UI shots retain actual art.
      garment.traverse(object => { if (object.name.startsWith("Print_")) object.visible = false; });
      const model = new Group();model.add(body, garment);model.scale.setScalar(factor);
      const result = await new GLTFExporter().parseAsync(model, { binary: true, onlyVisible: true, animations: [] });
      await writeFile(`${output}/${slug}_${sex}_${size}.glb`, Buffer.from(result as ArrayBuffer));
    }
    console.log("BASELINE_REPLAY", category, sex);
  }
}
await writeFile(`${output}/replay-sizes.json`, JSON.stringify({ factors, note: "Archived runtime uniformly scaled the M preview; render the same M baseline at these factors." }, null, 2));
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
