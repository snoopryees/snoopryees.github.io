// The search runs here, off the page's own thread, so nothing stutters while it thinks.

import { bestMove } from "./engine.js";

self.onmessage = ({ data }) => {
  const { id, state, options } = data;
  self.postMessage({ id, move: bestMove(state, options) });
};
