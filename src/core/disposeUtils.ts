import * as THREE from 'three';

/**
 * Recursively disposes geometries and materials inside an Object3D subtree
 * to keep GPU memory flat across scene transitions and boss retries.
 * Textures managed by TextureLibrary are disposed separately.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const disposable = obj as { dispose?: () => void };
    if (typeof disposable.dispose === 'function') {
      disposable.dispose();
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && typeof m.dispose === 'function') m.dispose();
      }
    } else if (mat && typeof mat.dispose === 'function') {
      mat.dispose();
    }
  });
}
