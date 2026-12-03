import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assetDirectory = join(
  packageRoot,
  'docs',
  'tank',
  'siege map',
  process.argv.includes('--optimized') ? 'optimized' : 'assets',
);
const glbFiles = (await readdir(assetDirectory))
  .filter((name) => name.toLowerCase().endsWith('.glb'))
  .sort();

function getImageDimensions(bytes, mimeType) {
  if (mimeType === 'image/png' && bytes.length >= 24) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }

  if (mimeType === 'image/webp' && bytes.length >= 30 && bytes.toString('ascii', 12, 16) === 'VP8X') {
    return {
      width: 1 + bytes.readUIntLE(24, 3),
      height: 1 + bytes.readUIntLE(27, 3),
    };
  }

  if (mimeType !== 'image/jpeg' || bytes.length < 4) return null;

  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    const segmentLength = bytes.readUInt16BE(offset + 2);
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return {
        width: bytes.readUInt16BE(offset + 7),
        height: bytes.readUInt16BE(offset + 5),
      };
    }
    if (segmentLength < 2) break;
    offset += segmentLength + 2;
  }
  return null;
}

function parseGlb(buffer) {
  if (buffer.toString('ascii', 0, 4) !== 'glTF' || buffer.readUInt32LE(4) !== 2) {
    throw new Error('Expected a binary glTF 2.0 file.');
  }

  let jsonChunk;
  let binaryChunk = Buffer.alloc(0);
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    const chunk = buffer.subarray(offset + 8, offset + 8 + chunkLength);
    if (chunkType === 0x4e4f534a) jsonChunk = JSON.parse(chunk.toString('utf8'));
    if (chunkType === 0x004e4942) binaryChunk = chunk;
    offset += chunkLength + 8;
  }
  if (!jsonChunk) throw new Error('The GLB has no JSON chunk.');

  const accessors = jsonChunk.accessors ?? [];
  const meshes = jsonChunk.meshes ?? [];
  const triangles = meshes.reduce((total, mesh) => total + (mesh.primitives ?? []).reduce(
    (meshTotal, primitive) => {
      const positionAccessor = accessors[primitive.attributes?.POSITION];
      if (!positionAccessor) return meshTotal;
      const elementCount = primitive.indices === undefined
        ? positionAccessor.count
        : accessors[primitive.indices]?.count ?? 0;
      const primitiveTriangles = primitive.mode === 5 || primitive.mode === 6
        ? Math.max(0, elementCount - 2)
        : primitive.mode === undefined || primitive.mode === 4
          ? Math.floor(elementCount / 3)
          : 0;
      return meshTotal + primitiveTriangles;
    },
    0,
  ), 0);

  const textures = (jsonChunk.images ?? []).map((image) => {
    const bufferView = jsonChunk.bufferViews?.[image.bufferView];
    if (!bufferView) {
      return { mimeType: image.mimeType ?? 'unknown', width: null, height: null };
    }
    const imageBytes = binaryChunk.subarray(
      bufferView.byteOffset ?? 0,
      (bufferView.byteOffset ?? 0) + bufferView.byteLength,
    );
    const mimeType = image.mimeType ?? 'application/octet-stream';
    const dimensions = getImageDimensions(imageBytes, mimeType);
    return {
      mimeType,
      width: dimensions?.width ?? null,
      height: dimensions?.height ?? null,
    };
  });

  return {
    meshes: meshes.length,
    materials: (jsonChunk.materials ?? []).length,
    triangles,
    textures,
  };
}

const rows = [];
for (const filename of glbFiles) {
  const path = join(assetDirectory, filename);
  const [buffer, fileStats] = await Promise.all([readFile(path), stat(path)]);
  rows.push({ filename, bytes: fileStats.size, ...parseGlb(buffer) });
}

console.log('| Asset | File size (KiB) | Meshes | Materials | Triangles | Texture dimensions |');
console.log('|---|---:|---:|---:|---:|---|');
for (const row of rows) {
  const dimensions = row.textures.length
    ? row.textures.map(({ width, height }) => width && height ? `${width}x${height}` : 'unknown').join(', ')
    : 'none';
  console.log(
    `| ${row.filename} | ${(row.bytes / 1024).toFixed(1)} | ${row.meshes} | ${row.materials} | ${row.triangles} | ${dimensions} |`,
  );
}
