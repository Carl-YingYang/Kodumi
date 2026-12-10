/**
 * Test-only global shim: React Native defines `__DEV__`; the standalone
 * (bun/node) test files that import modules touching it must define it first.
 * Import this module BEFORE anything that transitively loads catalog.ts.
 */
(globalThis as Record<string, unknown>).__DEV__ = true;
