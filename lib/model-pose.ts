import { Mesh, Vector3, type BufferGeometry, type Object3D } from 'three';

import type { ModelPose } from './model-pose-options';
export {modelPoses, poseLabels, type ModelPose} from './model-pose-options';
const smooth = (min: number, max: number, value: number) => { const t = Math.max(0, Math.min(1, (value - min) / (max - min))); return t * t * (3 - 2 * t); };

/** Preview-only soft articulation of the existing unrigged, baked cloth assets.
 * Body and clothes use the same measured world-space shoulder pivots and field.
 * Own every changed geometry; never alter cached GLBs, UVs or print artwork.
 */
export function applyModelPose(root: Object3D, body: Object3D, pose: ModelPose): BufferGeometry[] {
  if (pose === 'neutral') return [];
  let landmarks: Record<string, number[]> | undefined;
  body.traverse(object => { if (object.userData.preview_landmarks) {
    const value = object.userData.preview_landmarks;
    landmarks = typeof value === 'string' ? JSON.parse(value) : value;
  } });
  if (!landmarks) return [];
  // Blender landmarks are Z-up; exported GLB positions are Y-up.
  const landmark = (key: string) => { const p = landmarks![key]; return new Vector3(p[0], p[2], -p[1]); };
  const shoulderL = landmark('upperarm01.L'), shoulderR = landmark('upperarm01.R');
  const hip = landmark('upperleg01.L').y;
  const owned: BufferGeometry[] = [], point = new Vector3();
  root.updateWorldMatrix(true, true);
  root.traverse(node => {
    if (!(node as Mesh).isMesh) return;
    const object = node as Mesh;
    const geometry = object.geometry.clone(), positions = geometry.getAttribute('position');
    const inverse = object.matrixWorld.clone().invert();
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
      const side = point.x >= 0 ? 1 : -1, shoulder = side > 0 ? shoulderL : shoulderR;
      const originalY = point.y, originalX = point.x;
      const armBoundary = Math.abs(shoulder.x) + Math.max(0, shoulder.y - point.y) * .48;
      const weight = smooth(armBoundary - .02, armBoundary + .09, Math.abs(point.x)) * smooth(hip - .23, hip - .08, originalY);
      const angle = -side * (pose === 'staggered' && side < 0 ? 12 : 20) * Math.PI / 180 * weight;
      const x = point.x - shoulder.x, y = point.y - shoulder.y;
      point.x = shoulder.x + x * Math.cos(angle) - y * Math.sin(angle);
      point.y = shoulder.y + x * Math.sin(angle) + y * Math.cos(angle);
      if (pose === 'staggered') {
        // A modest split stance keeps skirts and trouser seams continuous.
        const leg = 1 - smooth(hip - .22, hip + .03, originalY);
        point.z += .065 * Math.tanh(originalX / .065) * leg;
        point.x += .018 * smooth(hip, shoulder.y, originalY);
        const twist = .08 * smooth(hip, shoulder.y, originalY);
        const px = point.x, pz = point.z;
        point.x = px * Math.cos(twist) + pz * Math.sin(twist);
        point.z = -px * Math.sin(twist) + pz * Math.cos(twist);
      }
      point.applyMatrix4(inverse); positions.setXYZ(i, point.x, point.y, point.z);
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    object.geometry = geometry; owned.push(geometry);
  });
  return owned;
}
