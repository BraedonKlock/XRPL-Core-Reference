import { inflateSync } from 'node:zlib';

const SIGNATURE_LENGTH = 8;
const CHANNELS_BY_COLOR_TYPE = Object.freeze({ 2: 3, 6: 4 });

function paeth(left, up, upperLeft) {
  const estimate = left + up - upperLeft;
  const toLeft = Math.abs(estimate - left);
  const toUp = Math.abs(estimate - up);
  const toUpperLeft = Math.abs(estimate - upperLeft);
  if (toLeft <= toUp && toLeft <= toUpperLeft) {
    return left;
  }
  return toUp <= toUpperLeft ? up : upperLeft;
}

export function decodePng(buffer) {
  let offset = SIGNATURE_LENGTH;
  let width = 0;
  let height = 0;
  let channels = 0;
  const compressed = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0 || !(data[9] in CHANNELS_BY_COLOR_TYPE)) {
        throw new Error('Only 8-bit, non-interlaced RGB and RGBA PNG images are supported');
      }
      channels = CHANNELS_BY_COLOR_TYPE[data[9]];
    } else if (type === 'IDAT') {
      compressed.push(data);
    }
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(compressed));
  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)];
    const line = raw.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1));
    for (let column = 0; column < stride; column += 1) {
      const position = row * stride + column;
      const left = column >= channels ? pixels[position - channels] : 0;
      const up = row > 0 ? pixels[position - stride] : 0;
      const upperLeft = column >= channels && row > 0 ? pixels[position - stride - channels] : 0;
      const predictors = [0, left, up, (left + up) >> 1, paeth(left, up, upperLeft)];
      pixels[position] = (line[column] + predictors[filter]) & 0xff;
    }
  }
  return {
    width,
    height,
    pixelAt(x, y) {
      const start = (y * width + x) * channels;
      return {
        red: pixels[start],
        green: pixels[start + 1],
        blue: pixels[start + 2],
        alpha: channels === 4 ? pixels[start + 3] : 255,
      };
    },
  };
}
