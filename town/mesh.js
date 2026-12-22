// Kit output to a mesh the renderer can draw.

import { BufferAttribute, BufferGeometry } from "./vendor/three.js";

export function toGeometry(kit) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(kit.position), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(kit.normal), 3));
  geometry.setAttribute("color", new BufferAttribute(new Uint8Array(kit.color), 4, true));
  geometry.setAttribute("surface", new BufferAttribute(new Float32Array(kit.surface), 3));
  geometry.setIndex(new BufferAttribute(new Uint32Array(kit.index), 1));
  return geometry;
}
