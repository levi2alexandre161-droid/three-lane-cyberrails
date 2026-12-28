import { Frustum, Matrix4, type Camera, type InstancedBufferAttribute } from "three";

const views = new WeakMap<Camera, { frame: number; matrix: Matrix4; frustum: Frustum }>();

export function viewFrustum(camera: Camera, frame: number): Frustum {
  let view = views.get(camera);
  if (!view) {
    view = { frame: -1, matrix: new Matrix4(), frustum: new Frustum() };
    views.set(camera, view);
  }
  if (view.frame !== frame) {
    camera.updateMatrixWorld();
    view.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.frustum.setFromProjectionMatrix(view.matrix);
    view.frame = frame;
  }
  return view.frustum;
}

export function uploadInstances(attribute: InstancedBufferAttribute, count: number) {
  if (count === 0) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
