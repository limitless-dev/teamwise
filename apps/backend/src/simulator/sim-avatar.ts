import { crc32, deflateSync } from "node:zlib";

/** A colour that is always the same for the same person. */
function hueOf(seed: string): number {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hash;
}

function hslToRgb(hue: number, saturation: number, lightness: number) {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const section = hue / 60;
  const second = chroma * (1 - Math.abs((section % 2) - 1));
  const [r, g, b] =
    section < 1
      ? [chroma, second, 0]
      : section < 2
        ? [second, chroma, 0]
        : section < 3
          ? [0, chroma, second]
          : section < 4
            ? [0, second, chroma]
            : section < 5
              ? [second, 0, chroma]
              : [chroma, 0, second];
  const lift = lightness - chroma / 2;
  return [r, g, b].map((value) => Math.round((value + lift) * 255)) as [
    number,
    number,
    number,
  ];
}

/** Whether a point of the unit square is part of the head-and-shoulders figure. */
function inFigure(x: number, y: number): boolean {
  const head = (x - 0.5) ** 2 + (y - 0.38) ** 2 <= 0.17 ** 2;
  const shoulders = ((x - 0.5) / 0.34) ** 2 + ((y - 1.02) / 0.4) ** 2 <= 1;
  return head || shoulders;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

/**
 * A stand-in for an uploaded photo: a figure on a coloured ground, as a real
 * PNG, since a PNG is what GitLab serves for an uploaded avatar.
 */
export function simAvatarPng(seed: string, size = 96): Buffer {
  const hue = hueOf(seed);
  const ground = hslToRgb(hue, 0.45, 0.72);
  const figure = hslToRgb(hue, 0.5, 0.32);
  const row = 1 + size * 3;
  const pixels = Buffer.alloc(row * size);
  for (let y = 0; y < size; y++) {
    // Each row starts with its filter type; 0 means "as it is".
    pixels[y * row] = 0;
    for (let x = 0; x < size; x++) {
      const colour = inFigure((x + 0.5) / size, (y + 0.5) / size)
        ? figure
        : ground;
      pixels.set(colour, y * row + 1 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits a channel, RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(pixels)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * The same figure as an SVG, which is what Jira serves for its built-in
 * avatars. Without a seed it is Jira's grey default.
 */
export function simAvatarSvg(seed: string | null): string {
  const [ground, figure] =
    seed === null
      ? ["#c1c7d0", "#ffffff"]
      : [`hsl(${hueOf(seed)} 45% 72%)`, `hsl(${hueOf(seed)} 50% 32%)`];
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">',
    `<rect width="96" height="96" fill="${ground}"/>`,
    `<circle cx="48" cy="36.5" r="16.3" fill="${figure}"/>`,
    `<ellipse cx="48" cy="98" rx="32.6" ry="38.4" fill="${figure}"/>`,
    "</svg>",
  ].join("");
}
