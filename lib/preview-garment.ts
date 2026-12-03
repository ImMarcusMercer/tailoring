import { Box3, CylinderGeometry, Euler, FrontSide, Group, Matrix4, Mesh, Vector3, type Object3D } from "three";
import { DecalGeometry } from "three/examples/jsm/geometries/DecalGeometry.js";
import type { PreviewSex } from "./garment-assets";

/** Retain the garment and UV print panels, replacing its embedded primitive body.
 * The original templates were exported with height along -Z; the supplied bases
 * are Y-up. All fitting here uses the M base and the outer preview applies size.
 */
export function preparePreviewGarment(source: Object3D, body: Object3D, sex: PreviewSex, category?: string) {
  const result = new Group();
  result.name = "Fitted_Garment";
  source.updateMatrixWorld(true);
  body.updateMatrixWorld(true);
  const rotation = new Matrix4().makeRotationX(Math.PI / 2);
  const heightFactor = sex === "female" ? 0.91 : 0.98;
  const depthOffset = sex === "female" ? 0.045 : 0.025;

  source.traverse(object => {
    if (!(object instanceof Mesh) || !object.name.startsWith("Garment_")) return;
    // Sleeves follow the new rig's arms rather than the old straight-arm body.
    if (/^Garment_Sleeve_/.test(object.name)) {
      const side = object.name.endsWith("_L") ? "R" : "L";
      const shoulder = body.getObjectByName(`upperarm01${side}`);
      const elbow = body.getObjectByName(`lowerarm01${side}`);
      const wrist = body.getObjectByName(`wrist${side}`);
      if (shoulder && elbow && wrist) {
        const start = shoulder.getWorldPosition(new Vector3());
        const bend = elbow.getWorldPosition(new Vector3());
        const end = wrist.getWorldPosition(new Vector3());
        const short = ["Jersey", "Polo", "T-Shirt"].includes(category || "");
        const radius = sex === "female" ? 0.075 : 0.09;
        const segments = short ? [[start, start.clone().lerp(bend, 0.72)]] : [[start, bend], [bend, end]];
        segments.forEach(([from, to], index) => {
          const direction = to.clone().sub(from);
          const geometry = new CylinderGeometry(radius * (index ? 0.76 : 1), radius * (index ? 0.65 : 0.9), direction.length() + 0.025, 24, 1, true);
          const material = Array.isArray(object.material) ? object.material.map(item => item.clone()) : object.material.clone();
          const sleeve = new Mesh(geometry, material);
          sleeve.name = `${object.name}_${index}`;
          sleeve.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize());
          sleeve.position.copy(from).add(to).multiplyScalar(0.5);
          sleeve.castShadow = sleeve.receiveShadow = true;
          result.add(sleeve);
        });
        return;
      }
    }
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(rotation.clone().multiply(object.matrixWorld));
    geometry.scale(0.57, heightFactor, 0.31);
    geometry.translate(0, 0, depthOffset);
    const material = Array.isArray(object.material) ? object.material.map(item => item.clone()) : object.material.clone();
    const mesh = new Mesh(geometry, material);
    mesh.name = object.name;
    mesh.castShadow = mesh.receiveShadow = true;
    result.add(mesh);
  });

  // Pants templates use the old torso's broad hip spacing. Match the new legs.
  if (category === "Pants") {
    for (const side of ["L", "R"]) {
      const leg = result.getObjectByName(`Garment_Pants_${side}`) as Mesh | undefined;
      const hip = body.getObjectByName(`upperleg01${side === "L" ? "R" : "L"}`);
      if (leg && hip) {
        const bounds = new Box3().setFromObject(leg);
        const center = bounds.getCenter(new Vector3());
        const position = hip.getWorldPosition(new Vector3());
        leg.geometry.translate(position.x - center.x, 0, 0);
      }
    }
  }

  // The legacy print planes are horizontal in their exported world space.
  // Reproject onto the fitted garment instead of reusing those plane transforms.
  const targetName = category === "Pants" ? "Garment_Pants_L" : category === "Dress" ? "Garment_Dress" : "Garment_Torso";
  const names = category === "Pants" ? ["Print_Left_Leg"] : ["Print_Front", "Print_Back"];
  for (const name of names) {
    const original = source.getObjectByName(name);
    if (!(original instanceof Mesh)) continue;
    const material = Array.isArray(original.material) ? original.material.map(item => item.clone()) : original.material.clone();
    const print = new Mesh();
    print.name = name;
    print.material = material;
    print.userData.surfacePrintTarget = targetName;
    print.renderOrder = 1;
    for (const item of Array.isArray(material) ? material : [material]) {
      item.side = FrontSide;
      item.transparent = true;
      item.depthWrite = false;
      item.polygonOffset = true;
      item.polygonOffsetFactor = -2;
      item.polygonOffsetUnits = -2;
    }
    result.add(print);
    fitPreviewArtwork(result, print, 1);
  }
  return result;
}

/** Project in garment-local coordinates so centering and XS–XXL scaling cannot
 * move artwork away from its surface. Contain the image without stretching it.
 */
export function fitPreviewArtwork(model: Object3D, print: Mesh, aspect: number) {
  const target = model.getObjectByName(print.userData.surfacePrintTarget);
  if (!(target instanceof Mesh)) return;
  target.geometry.computeBoundingBox();
  const bounds = target.geometry.boundingBox!;
  const dimensions = bounds.getSize(new Vector3());
  const position = bounds.getCenter(new Vector3());
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const maxWidth = dimensions.x * 0.78, maxHeight = dimensions.y * 0.72;
  const width = Math.min(maxWidth, maxHeight * ratio);
  const height = width / ratio;
  const back = print.name === "Print_Back";
  position.z = back ? bounds.min.z : bounds.max.z;
  const projection = new Mesh(target.geometry);
  const geometry = new DecalGeometry(projection, position, new Euler(0, back ? Math.PI : 0, 0), new Vector3(width, height, 0.012));
  print.geometry.dispose();
  print.geometry = geometry;
}

export function disposePreviewGarment(garment: Object3D) {
  garment.traverse(object => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach(material => material.dispose());
  });
}
