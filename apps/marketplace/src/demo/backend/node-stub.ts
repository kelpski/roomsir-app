/** Stubs for Node built-ins referenced (but not needed) by the backend in the demo. */
export const relative = () => '';
export const join = (...p: string[]) => p.join('/');
export const dirname = (p: string) => p.replace(/\/[^/]*$/, '');
export const fileURLToPath = (u: string | URL) => String(u);
export const existsSync = () => false;
export const serveStatic = () => async (_c: unknown, next: () => Promise<void>) => next();
export default {};
