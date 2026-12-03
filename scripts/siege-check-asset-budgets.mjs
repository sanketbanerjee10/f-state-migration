import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDirectory = join(packageRoot, 'docs', 'tank', 'siege map', 'assets');
const optimizedDirectory = join(packageRoot, 'docs', 'tank', 'siege map', 'optimized');
const treeModels = new Set([
  'apple-tree',
  'arborvitae-conifer',
  'birch-tree',
  'bamboo-clump',
  'bamboo-grove-clump-01',
  'black-pine-01',
  'cedar-sugi-01',
  'lineside-oak',
  'lineside-pine',
  'windbreak-poplar',
]);
const smallFoliageModels = new Set([
  'acanthus-scatter',
  'lily-pad-cluster',
  'wildflower',
]);

function triangleCount(buffer) {
  if (buffer.toString('ascii', 0, 4) !== 'glTF' || buffer.readUInt32LE(4) !== 2) {
    throw new Error('Expected a binary glTF 2.0 file.');
  }
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    if (chunkType === 0x4e4f534a) {
      const document = JSON.parse(buffer.subarray(offset + 8, offset + 8 + chunkLength).toString('utf8'));
      return (document.meshes ?? []).reduce((total, mesh) => total + (mesh.primitives ?? []).reduce(
        (meshTotal, primitive) => {
          if (primitive.mode !== undefined && primitive.mode !== 4) return meshTotal;
          const accessors = document.accessors ?? [];
          const positionCount = accessors[primitive.attributes?.POSITION]?.count ?? 0;
          const elementCount = primitive.indices === undefined
            ? positionCount
            : accessors[primitive.indices]?.count ?? 0;
          return meshTotal + Math.floor(elementCount / 3);
        },
        0,
      ), 0);
    }
    offset += chunkLength + 8;
  }
  throw new Error('The GLB has no JSON chunk.');
}

const sourceModels = (await readdir(sourceDirectory))
  .filter((name) => name.toLowerCase().endsWith('.glb'))
  .map((name) => name.slice(0, -4));
const optimizedFiles = new Set(await readdir(optimizedDirectory));
const failures = [];

for (const model of sourceModels.sort()) {
  const variants = [
    { suffix: 'lod0', limit: treeModels.has(model) ? 3000 : smallFoliageModels.has(model) ? 600 : 1000 },
  ];
  if (treeModels.has(model)) variants.push({ suffix: 'lod1', limit: 300 });

  for (const { suffix, limit } of variants) {
    const filename = `${model}.${suffix}.glb`;
    if (!optimizedFiles.has(filename)) {
      failures.push(`${filename}: missing`);
      continue;
    }
    const triangles = triangleCount(await readFile(join(optimizedDirectory, filename)));
    console.log(`${filename}: ${triangles} / ${limit} triangles`);
    if (triangles > limit) failures.push(`${filename}: ${triangles} triangles exceeds ${limit}`);
  }
}

if (failures.length > 0) {
  console.error('Asset budget failures:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log('All optimized Siege assets are within their triangle budgets.');
}
