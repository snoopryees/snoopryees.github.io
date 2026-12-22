// Kit output to a mesh the renderer can draw.

import { BufferAttribute, BufferGeometry } from "./vendor/three.js";

export function toGeometry(kit) {
  const geometry = new BufferGeometry();
  const n = kit.count;
  geometry.setAttribute("position", new BufferAttribute(kit.position.slice(0, n * 3), 3));
  geometry.setAttribute("normal", new BufferAttribute(kit.normal.slice(0, n * 3), 3));
  geometry.setAttribute("color", new BufferAttribute(kit.color.slice(0, n * 4), 4, true));
  geometry.setAttribute("surface", new BufferAttribute(kit.surface.slice(0, n * 3), 3));
  geometry.setIndex(new BufferAttribute(new Uint32Array(kit.index), 1));
  return geometry;
}
