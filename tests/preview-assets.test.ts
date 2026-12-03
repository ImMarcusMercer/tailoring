import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { garmentTemplatePath, mannequinAssets, mannequinTemplatePath, previewSizes } from "../lib/garment-assets";
import { atlasCanvasRect, garmentAtlasRegions } from "../lib/garment-atlas";

type GLB = {
  bytes: Buffer;
  binaryOffset: number;
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  nodes: { name?: string; extras?: Record<string, unknown> }[];
  meshes: { name: string; primitives: { attributes: Record<string, number>; material?: number }[] }[];
  accessors: { min: number[]; max: number[]; count: number; type: string; componentType: number; bufferView: number; byteOffset?: number }[];
  materials: { name?: string; normalTexture?: object; pbrMetallicRoughness?: { metallicFactor?: number; roughnessFactor?: number } }[];
};
async function load(path: string): Promise<GLB> {
  const bytes = await readFile("public" + path);
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  const length = bytes.readUInt32LE(12);
  return { ...JSON.parse(bytes.toString("utf8", 20, 20 + length)), bytes, binaryOffset: 28 + length };
}

function accessor(glb: GLB, index: number) {
  const item = glb.accessors[index], view = glb.bufferViews[item.bufferView];
  assert.equal(item.componentType, 5126, "UV and position orientation checks require uncompressed float accessors");
  const width = item.type === "VEC2" ? 2 : 3;
  const offset = glb.binaryOffset + (view.byteOffset || 0) + (item.byteOffset || 0);
  const stride = view.byteStride || width * 4;
  return Array.from({ length: item.count }, (_, row) => Array.from({ length: width }, (_, col) => glb.bytes.readFloatLE(offset + row * stride + col * 4)));
}

function checkExteriorUVs(glb: GLB, category: string, sex: string, label: string) {
  const mesh = glb.meshes.find(mesh => mesh.name.startsWith(category.replaceAll(" ", "_") + "_"));
  assert.ok(mesh, label);
  const height = category === "Pants" ? (sex === "male" ? .90 : .75) : sex === "male" ? 1.07 : .94;
  const front: number[][] = [], back: number[][] = [];
  for (const primitive of mesh.primitives) {
    const positions = accessor(glb, primitive.attributes.POSITION), uv = accessor(glb, primitive.attributes.TEXCOORD_0);
    for (let index = 0; index < positions.length; index++) {
      const [x, y, z] = positions[index];
      // glTF V runs down from the image top; authored torso V=0..0.58
      // therefore occupies exported V=0.42..1.
      if (x < .02 || x > .14 || Math.abs(y - height) > .055 || uv[index][1] < .415) continue;
      if (z > .06) front.push([x, uv[index][0]]);
      if (z < -.015) back.push([x, uv[index][0]]);
    }
  }
  const covariance = (points: number[][]) => {
    assert.ok(points.length > 8, label + ": enough exterior UV samples");
    const x = points.reduce((sum, p) => sum + p[0], 0) / points.length;
    const u = points.reduce((sum, p) => sum + p[1], 0) / points.length;
    return { u, direction: points.reduce((sum, p) => sum + (p[0] - x) * (p[1] - u), 0) };
  };
  const f = covariance(front), b = covariance(back);
  assert.ok(f.u > .25 && f.u < .5 && f.direction > 0, label + ": front lettering must read outward, including each trouser leg");
  assert.ok(b.u > .5 && b.u < .75 && b.direction < 0, label + ": back lettering must read outward when viewed from behind");
}

test("source mannequins remain byte-identical and provisional grading preserves stature", async () => {
  for (const sex of ["male", "female"] as const) {
    assert.deepEqual(await readFile("public" + mannequinAssets[sex]), await readFile("models/" + sex + "-base-mesh-base_" + sex + ".glb"));
    const bodies = await Promise.all(previewSizes.map(size => load(mannequinTemplatePath(sex, size))));
    const bounds = bodies.map(body => body.accessors[body.meshes[0].primitives[0].attributes.POSITION]);
    const height = bounds[2].max[1] - bounds[2].min[1];
    for (const bound of bounds) assert.ok(Math.abs(bound.max[1] - bound.min[1] - height) < .001, "grading must not uniformly enlarge height");
    assert.ok(bounds[5].max[0] > bounds[0].max[0], "shoulder grading must change independently of height");
    const chart = JSON.parse(await readFile("scripts/blender/provisional-size-chart.json", "utf8"));
    const manifest = JSON.parse(await readFile("public/assets/3d/v2/manifest.json", "utf8"));
    const records = previewSizes.map(size => manifest.variants.find((record: { category: string; sex: string; size: string }) => record.category === "Dress Shirt" && record.sex === sex && record.size === size));
    const baseWidth = records[2].grading.measured.shoulder_joint_width_m;
    for (let index = 0; index < records.length; index++) {
      const expected = baseWidth + (index - 2) * chart.shoulder_width_step_m;
      assert.ok(Math.abs(records[index].grading.measured.shoulder_joint_width_m - expected) < .0001, `${sex} ${previewSizes[index]} shoulders must narrow below M and widen above M`);
    }
  }
});

test("all 84 garments have fabric UVs and separate normals, without embedded bodies or print planes", async () => {
  const manifest = JSON.parse(await readFile("public/assets/3d/v2/manifest.json", "utf8")) as { variants: { category: string; sex: string; size: string; asset: { url: string; sha256: string }; validation: { technical_pass: boolean; inside_samples: number }; grading: { step: number; method?: string } }[] };
  assert.equal(manifest.variants.length, 84);
  for (const sex of ["male", "female"] as const) for (const size of previewSizes) {
    for (const category of ["Dress Shirt", "Polo", "T-Shirt", "Jersey", "Blazer", "Pants", "Dress"]) {
      const glb = await load(garmentTemplatePath(category, size, sex)!);
      const label = [category, sex, size].join(" ");
      const record = manifest.variants.find(record => record.category === category && record.sex === sex && record.size === size);
      assert.ok(record?.validation.technical_pass, label + ": reject collision or topology defects");
      assert.equal(record.validation.inside_samples, 0, label);
      if (record.grading.step) assert.equal(record.grading.method, "source-skin-weighted-regional", label);
      assert.equal(createHash("sha256").update(await readFile("public" + record.asset.url)).digest("hex"), record.asset.sha256, label + ": validation must describe this exact exported asset");
      assert.ok(glb.nodes.some(node => node.extras?.category === category && node.extras?.size === size && node.extras?.sex === sex), label);
      assert.ok(glb.nodes.some(node => node.extras?.uv_orientation_version === 2), label + ": corrected panel orientation");
      checkExteriorUVs(glb, category, sex, label);
      for (const mesh of glb.meshes) {
        assert.doesNotMatch(mesh.name, /^(Print_|Body_|Mannequin|Display_Floor)/, label);
        for (const primitive of mesh.primitives) {
          assert.ok(primitive.attributes.TEXCOORD_0 !== undefined, label + ": UVs");
          assert.ok(primitive.attributes.NORMAL !== undefined, label + ": normals");
          const position = glb.accessors[primitive.attributes.POSITION];
          assert.ok(position.min[1] > 0 && position.max[1] < 1.7, label + ": metres, floor origin and Y-up");
        }
      }
      for (const material of glb.materials.filter(material => material.name?.startsWith("Fabric_"))) {
        assert.equal(material.pbrMetallicRoughness?.metallicFactor, 0, label);
        assert.ok(material.pbrMetallicRoughness!.roughnessFactor! >= .8, label);
        assert.ok(material.normalTexture, label + ": normal independent of artwork");
      }
    }
  }
});

test("panel atlas converts Blender UV origin to canvas without swapping front/back", () => {
  const [x, y, w, h] = atlasCanvasRect(garmentAtlasRegions.front, 1000);
  assert.equal(x, 0); assert.ok(Math.abs(y - 420) < 1e-9); assert.equal(w, 500); assert.equal(h, 580);
  assert.equal(atlasCanvasRect(garmentAtlasRegions.back, 1000)[0], 500);
  for (const region of Object.values(garmentAtlasRegions)) {
    const [x, y, w, h] = atlasCanvasRect(region, 1000);
    assert.ok(x >= 0 && y >= -1e-9 && x + w <= 1000 && y + h <= 1000 + 1e-9);
  }
});
