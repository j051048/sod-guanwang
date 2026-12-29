// Responsive thumbnails only. The viewer and its file links always use the originals.
import sharp from 'sharp';
for (const name of ['production','business','artwork']) {
  await sharp('public/documents/' + name + '.png')
    .resize({ width: 1320, height: 1220, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88 }).toFile('public/documents/' + name + '.webp');
}
