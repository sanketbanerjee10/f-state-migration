import { mkdir, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Accessor, NodeIO, Primitive } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { dedup, join as joinMeshes, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assetDirectory = join(packageRoot, 'docs', 'tank', 'siege map', 'assets');
const outputDirectory = join(packageRoot, 'docs', 'tank', 'siege map', 'optimized');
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

await mkdir(outputDirectory, { recursive: true });
await MeshoptSimplifier.ready;

const decoder = await draco3d.createDecoderModule();
const encoder = await draco3d.createEncoderModule();
const io = new NodeIO()
  .registerExtensions([KHRDracoMeshCompression])
  .registerDependencies({
    'draco3d.decoder': decoder,
    'draco3d.encoder': encoder,
  });

function triangleCount(document) {
  let triangles = 0;
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMode() !== Primitive.Mode.TRIANGLES) continue;
      const count = primitive.getIndices()?.getCount() ??
        primitive.getAttribute('POSITION')?.getCount() ??
        0;
      triangles += Math.floor(count / 3);
    }
  }
  return triangles;
}

function simplifyDisconnectedPrimitive(document, primitive, targetTriangles) {
  const position = primitive.getAttribute('POSITION');
  if (!position || targetTriangles < 1) {
    throw new Error('Cannot simplify a primitive without positions or a positive triangle budget.');
  }
  const sourceIndices = primitive.getIndices()?.getArray() ??
    Uint32Array.from({ length: position.getCount() }, (_, index) => index);
  const indices = new Uint32Array(sourceIndices);
  const positions = new Float32Array(position.getArray());
  const [simplifiedIndices] = MeshoptSimplifier.simplifySloppy(
    indices,
    positions,
    3,
    null,
    targetTriangles * 3,
    10,
  );
  if (simplifiedIndices.length === 0) {
    throw new Error('Meshoptimizer removed all faces while simplifying a primitive.');
  }

  const [remap, uniqueVertexCount] = MeshoptSimplifier.compactMesh(simplifiedIndices);
  for (const semantic of primitive.listSemantics()) {
    const sourceAccessor = primitive.getAttribute(semantic);
    if (!sourceAccessor) continue;
    const sourceArray = sourceAccessor.getArray();
    const componentCount = sourceAccessor.getElementSize();
    const TargetArray = sourceArray.constructor;
    const compactedArray = new TargetArray(uniqueVertexCount * componentCount);
    for (let sourceIndex = 0; sourceIndex < remap.length; sourceIndex += 1) {
      const targetIndex = remap[sourceIndex];
      if (targetIndex >= uniqueVertexCount) continue;
      for (let component = 0; component < componentCount; component += 1) {
        compactedArray[targetIndex * componentCount + component] =
          sourceArray[sourceIndex * componentCount + component];
      }
    }
    const accessor = document.createAccessor()
      .setName(sourceAccessor.getName())
      .setType(sourceAccessor.getType())
      .setArray(compactedArray)
      .setNormalized(sourceAccessor.getNormalized());
    primitive.setAttribute(semantic, accessor);
  }

  const compactedIndices = uniqueVertexCount <= 65535
    ? new Uint16Array(simplifiedIndices)
    : simplifiedIndices;
  const indexAccessor = document.createAccessor()
    .setType(Accessor.Type.SCALAR)
    .setArray(compactedIndices);
  primitive.setIndices(indexAccessor);
}

async function resizeTextures(document) {
  for (const texture of document.getRoot().listTextures()) {
    const image = texture.getImage();
    if (!image) continue;

    const metadata = await sharp(image).metadata();
    if (!metadata.width || !metadata.height ||
        (metadata.width <= 512 && metadata.height <= 512)) continue;

    const resized = await sharp(image)
      .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
      .toBuffer();
    texture.setImage(resized);
  }
}

async function optimizeVariant(model, targetTriangles, suffix) {
  const document = await io.read(join(assetDirectory, `${model}.glb`));
  await resizeTextures(document);
  const inputTriangles = triangleCount(document);
  if (inputTriangles > targetTriangles) {
    await document.transform(
      dedup(),
      weld(),
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: targetTriangles / inputTriangles,
        error: 1,
      }),
      joinMeshes(),
      prune(),
    );
  }

  let remainingTriangles = triangleCount(document);
  if (remainingTriangles > targetTriangles) {
    const ratio = targetTriangles / remainingTriangles;
    for (const mesh of document.getRoot().listMeshes()) {
      for (const primitive of mesh.listPrimitives()) {
        if (primitive.getMode() !== Primitive.Mode.TRIANGLES) continue;
        const indexCount = primitive.getIndices()?.getCount() ??
          primitive.getAttribute('POSITION')?.getCount() ??
          0;
        const primitiveTriangles = Math.floor(indexCount / 3);
        if (primitiveTriangles <= 1) continue;
        const primitiveBudget = Math.max(1, Math.floor(primitiveTriangles * ratio));
        if (primitiveTriangles > primitiveBudget) {
          simplifyDisconnectedPrimitive(document, primitive, primitiveBudget);
        }
      }
    }
    remainingTriangles = triangleCount(document);
    if (remainingTriangles > targetTriangles) {
      throw new Error(
        `${model}.${suffix} remains over budget (${remainingTriangles}/${targetTriangles} triangles).`,
      );
    }
  }

  await document.transform(joinMeshes(), prune());
  const outputTriangles = triangleCount(document);
  const outputPath = join(outputDirectory, `${model}.${suffix}.glb`);
  await io.write(outputPath, document);
  console.log(
    `${model}.${suffix}: ${inputTriangles} -> ${outputTriangles} triangles`,
  );
}

const models = (await readdir(assetDirectory))
  .filter((name) => name.toLowerCase().endsWith('.glb'))
  .map((name) => name.slice(0, -4))
  .sort();

for (const model of models) {
  const lod0Budget = treeModels.has(model)
    ? 3000
    : smallFoliageModels.has(model)
      ? 600
      : 1000;
  await optimizeVariant(model, lod0Budget, 'lod0');
  if (treeModels.has(model)) await optimizeVariant(model, 300, 'lod1');
}
