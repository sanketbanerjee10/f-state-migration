import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = join(packageRoot, 'docs', 'tank', 'siege map', 'optimized');
const outputPath = join(outputDirectory, 'tree-impostor-atlas.png');
const colors = [
  ['#254d32', '#477641'],
  ['#31543a', '#648448'],
  ['#344f3c', '#78915c'],
  ['#315b3c', '#5c8749'],
  ['#3b5636', '#7b8b4e'],
  ['#28553d', '#4b7953'],
  ['#344e35', '#60764a'],
  ['#385a3b', '#8a995c'],
];

function createTree(index, crown, highlight) {
  const trunk = index % 2 === 0
    ? '<path d="M58 226 L64 226 L67 143 L57 143 Z" fill="#534533"/>'
    : '<path d="M60 226 L66 226 L64 135 L58 135 Z" fill="#60513a"/>';
  const foliage = index % 4;
  const shape = foliage === 0
    ? '<path d="M62 15 L26 88 L42 84 L13 135 L39 127 L20 173 L105 173 L87 127 L111 136 L82 84 L99 90 Z"/>'
    : foliage === 1
      ? '<path d="M62 18 C24 23 31 64 18 77 C3 95 25 113 19 131 C11 155 32 177 62 175 C92 177 113 155 105 131 C99 113 121 95 106 77 C93 64 100 23 62 18 Z"/>'
      : foliage === 2
        ? '<path d="M61 14 C41 42 21 55 27 81 C5 98 18 121 31 133 C15 157 39 178 61 174 C83 178 107 157 91 133 C104 121 117 98 95 81 C101 55 81 42 61 14 Z"/>'
        : '<path d="M62 14 L36 48 L46 47 L20 82 L39 79 L12 112 L34 108 L18 143 L44 138 L33 174 L91 174 L80 138 L106 143 L90 108 L112 112 L85 79 L104 82 L78 47 L88 48 Z"/>';
  const accent = index % 2 === 0
    ? `<path d="M62 23 L42 79 L57 75 L31 119 L52 111 L37 151 L63 145 Z" fill="${highlight}" opacity=".72"/>`
    : `<ellipse cx="46" cy="85" rx="20" ry="33" fill="${highlight}" opacity=".6"/>`;

  return `<g transform="translate(${(index % 4) * 128}, ${Math.floor(index / 4) * 256})">
    ${trunk}
    <g fill="${crown}">${shape}</g>
    ${accent}
  </g>`;
}

await mkdir(outputDirectory, { recursive: true });
const artwork = colors.map(([crown, highlight], index) =>
  createTree(index, crown, highlight),
).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  ${artwork}
</svg>`;
await sharp(Buffer.from(svg)).png().toFile(outputPath);
console.log(`Generated ${outputPath}`);
