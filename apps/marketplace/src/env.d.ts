/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set by `vite build --mode demo`: run the API inside the browser. */
  readonly VITE_DEMO?: string;
}
/** Build id of the demo data; a new id resets visitors' local demo databases. */
declare const __DEMO_VERSION__: string;
declare module '*.sql?raw' {
  const sql: string;
  export default sql;
}
