import '@testing-library/jest-dom/vitest'

// jsdom has no ResizeObserver; Popover uses it to keep its panel in place.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
