import { BadRequestException } from '@nestjs/common';
import { imageSize } from 'image-size';
import { randomUUID } from 'node:crypto';
import { mkdir, open, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export const artworkPrefix = '/api/movie-artwork/';
export const artworkDirectory = resolve(process.env.MOVIE_ARTWORK_DIR || 'uploads/movie-artwork');
export const maxArtworkSize = 5 * 1024 * 1024;
export const artworkFields = [{ name: 'poster', maxCount: 1 }, { name: 'backdrop', maxCount: 1 }];

type ArtworkKind = 'poster' | 'backdrop';
export type ArtworkFiles = Partial<Record<ArtworkKind, { buffer: Buffer }[]>>;
type ArtworkPaths = Partial<Record<ArtworkKind, string>>;
const extensions = new Map([['jpg', 'jpg'], ['png', 'png'], ['webp', 'webp']]);

function prepareArtwork(kind: ArtworkKind, buffer: Buffer) {
  let info: ReturnType<typeof imageSize>;
  try {
    info = imageSize(buffer);
  } catch {
    throw new BadRequestException(`Invalid image in ${kind}`);
  }
  const extension = extensions.get(info.type ?? '');
  if (!extension) {
    throw new BadRequestException(`${kind} must be a JPEG, PNG or WebP image`);
  }
  const rotated = info.orientation !== undefined && info.orientation >= 5;
  const width = rotated ? info.height : info.width;
  const height = rotated ? info.width : info.height;
  if (width <= 0 || height <= 0 || width * height > 24_000_000 ||
      (kind === 'poster' ? width >= height : width <= height)) {
    throw new BadRequestException(kind === 'poster'
      ? 'Poster must be a portrait image of at most 24 megapixels'
      : 'Backdrop must be a landscape image of at most 24 megapixels');
  }
  return { kind, buffer, filename: randomUUID() + '.' + extension };
}

export async function saveWithArtwork<T>(files: ArtworkFiles, save: (paths: ArtworkPaths) => Promise<T>) {
  const uploads = (['poster', 'backdrop'] as const).flatMap(kind => {
    const file = files[kind]?.[0];
    return file ? [prepareArtwork(kind, file.buffer)] : [];
  });
  if (uploads.length === 0) return save({});

  const written: string[] = [];
  const paths: ArtworkPaths = {};
  await mkdir(artworkDirectory, { recursive: true });
  try {
    for (const upload of uploads) {
      const path = join(artworkDirectory, upload.filename);
      const handle = await open(path, 'wx');
      written.push(path);
      try {
        await handle.writeFile(upload.buffer);
      } finally {
        await handle.close();
      }
      paths[upload.kind] = artworkPrefix + upload.filename;
    }
    return await save(paths);
  } catch (error) {
    await Promise.allSettled(written.map(path => unlink(path)));
    throw error;
  }
}
