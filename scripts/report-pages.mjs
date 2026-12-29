// Keep the complete, ordered report together. Each responsive version is
// a SINGLE image containing all three sheets. The PDF remains untouched.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';

const id = 'HC20240614396A';
const root = new URL('../public/documents/', import.meta.url);
const pdf = await readFile(new URL(id + '.pdf', root));
const task = getDocument({
  data: new Uint8Array(pdf),
  standardFontDataUrl: fileURLToPath(new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url)).replaceAll('\\', '/'),
});
try {
  const doc = await task.promise;
  if (doc.numPages !== 3) throw new Error('Recheck page count in the report reader');
  const width = 1666, height = 2358;
  const target = doc.canvasFactory.create(width, height * doc.numPages);
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: 2.8 });
    if (Math.ceil(viewport.width) !== width || Math.ceil(viewport.height) !== height)
      throw new Error('Recheck page proportions in the report reader');
    const sheet = doc.canvasFactory.create(width, height);
    await page.render({ canvas: sheet.canvas, canvasContext: sheet.context, viewport }).promise;
    target.context.drawImage(sheet.canvas, 0, height * (n - 1));
    doc.canvasFactory.destroy(sheet);
    page.cleanup();
  }
  const image = sharp(target.canvas.toBuffer('image/png'));
  doc.canvasFactory.destroy(target);
  for (const [suffix, w, h, quality] of [['', width, height, 94], ['-sm', 420, 594, 84]]) {
    const path = fileURLToPath(new URL(id + suffix + '.webp', root));
    const { size } = await image.clone().resize(w, h * doc.numPages, { fit: 'fill' })
      .webp({ quality, effort: 6, smartSubsample: true }).toFile(path);
    console.log(path, size, 'bytes');
  }
} finally {
  await task.destroy();
}
