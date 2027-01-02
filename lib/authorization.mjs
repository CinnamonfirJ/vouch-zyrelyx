// Mirrors the tiny exported C++ predicate; exhaustive WASM parity is tested.
export function mayOpen(mask, inspection = false) {
  return Number.isInteger(mask) && mask === (inspection ? 4 : 0);
}
