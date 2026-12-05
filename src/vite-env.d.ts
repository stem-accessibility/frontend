/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Slug of the public STEM image the home page uses as its example; see src/lib/exampleLinks.ts. */
  readonly VITE_EXAMPLE_SLUG?: string;
}
