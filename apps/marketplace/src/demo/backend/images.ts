/** Demo replacement for backend/src/lib/images.ts: image processing needs the server. */
export const IMAGE_WIDTHS = [400, 800, 1600];
export async function storeImage(): Promise<never> {
  throw new Error('Image uploads are not available in the demo');
}
