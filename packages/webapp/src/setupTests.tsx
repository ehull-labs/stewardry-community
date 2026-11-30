/*
 * Jest's setup file, deliberately empty.
 *
 * It used to import '@testing-library/jest-dom/extend-expect'. That package is
 * not a dependency of this workspace and the subpath does not exist in the
 * versions that ship it, so the import threw before any test ran — and because
 * setup runs before every suite, it took all ten webapp test files with it.
 * The suite was not failing; it was never starting, which is quieter.
 *
 * Nothing here uses jest-dom's matchers. If a test ever needs one, add
 * @testing-library/jest-dom to package.json and import 'jest-dom' here — not
 * the '/extend-expect' subpath, which was removed in v6.
 */
export {};
