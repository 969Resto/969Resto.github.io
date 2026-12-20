const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const COLOR_COUNTS = [256, 128, 64, 32, 16];
const MAX_SOURCE_PIXELS = 8_000_000;
const MAX_OUTPUT_PIXELS = 8_000_000;
const LANCZOS_RADIUS = 3;
const COEFFICIENT_SCALE = 16_384;

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  throw new TypeError("Data PNG tidak valid.");
}

function toArrayBuffer(bytes) {
  if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer;
  }
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function readUint32(bytes, offset) {
  return (
    bytes[offset] * 0x1000000 +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

export function readPngHeader(input) {
  const bytes = toUint8Array(input);
  const isPng =
    bytes.length >= 24 &&
    PNG_SIGNATURE.every((byte, index) => bytes[index] === byte) &&
    bytes[12] === 73 &&
    bytes[13] === 72 &&
    bytes[14] === 68 &&
    bytes[15] === 82;

  if (!isPng) throw new Error("Pilih file PNG yang valid.");

  const width = readUint32(bytes, 16);
  const height = readUint32(bytes, 20);
  if (width < 1 || height < 1 || width * height > MAX_SOURCE_PIXELS) {
    throw new Error("Resolusi gambar terlalu besar untuk diproses (maksimal 8 MP).");
  }

  return { width, height };
}

function sinc(value) {
  if (Math.abs(value) < 1e-8) return 1;
  const nearest = Math.floor(value + 0.5);
  const reduced = value - nearest;
  const angle = Math.PI * reduced;
  const angleSquared = angle * angle;
  let term = angle;
  let result = angle;

  for (let order = 1; order <= 12; order += 1) {
    term *= -angleSquared / ((2 * order) * (2 * order + 1));
    result += term;
  }

  if (Math.abs(nearest % 2) === 1) result = -result;
  return result / (Math.PI * value);
}

function lanczos(value) {
  if (Math.abs(value) >= LANCZOS_RADIUS) return 0;
  return sinc(value) * sinc(value / LANCZOS_RADIUS);
}

function createContributions(sourceLength, outputLength) {
  const scale = sourceLength / outputLength;
  const filterScale = Math.max(1, scale);
  const radius = LANCZOS_RADIUS * filterScale;
  const contributions = new Array(outputLength);

  for (let outputIndex = 0; outputIndex < outputLength; outputIndex += 1) {
    const center = (outputIndex + 0.5) * scale - 0.5;
    const first = Math.max(0, Math.ceil(center - radius));
    const last = Math.min(sourceLength - 1, Math.floor(center + radius));
    const indexes = [];
    const weights = [];
    let total = 0;

    for (let sourceIndex = first; sourceIndex <= last; sourceIndex += 1) {
      const weight = lanczos((center - sourceIndex) / filterScale);
      if (weight === 0) continue;
      indexes.push(sourceIndex);
      weights.push(weight);
      total += weight;
    }

    let coefficientTotal = 0;
    const coefficients = weights.map(weight => {
      const coefficient = Math.round(weight / total * COEFFICIENT_SCALE);
      coefficientTotal += coefficient;
      return coefficient;
    });

    const nearest = Math.min(sourceLength - 1, Math.max(0, Math.round(center)));
    const centerIndex = indexes.indexOf(nearest);
    if (centerIndex >= 0) coefficients[centerIndex] += COEFFICIENT_SCALE - coefficientTotal;

    contributions[outputIndex] = { indexes, coefficients };
  }

  return contributions;
}

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function resampleAxis(source, sourceWidth, sourceHeight, outputLength, horizontal, premultiply) {
  const sourceLength = horizontal ? sourceWidth : sourceHeight;
  const outputWidth = horizontal ? outputLength : sourceWidth;
  const outputHeight = horizontal ? sourceHeight : outputLength;
  const contributions = createContributions(sourceLength, outputLength);
  const output = new Uint8Array(outputWidth * outputHeight * 4);

  for (let y = 0; y < outputHeight; y += 1) {
    for (let x = 0; x < outputWidth; x += 1) {
      const outputOffset = (y * outputWidth + x) * 4;
      const outputIndex = horizontal ? x : y;
      const contribution = contributions[outputIndex];

      for (let channel = 0; channel < 4; channel += 1) {
        let value = 0;
        for (let index = 0; index < contribution.indexes.length; index += 1) {
          const sourceX = horizontal ? contribution.indexes[index] : x;
          const sourceY = horizontal ? y : contribution.indexes[index];
          const sourceOffset = (sourceY * sourceWidth + sourceX) * 4;
          let sample = source[sourceOffset + channel];
          if (premultiply && channel < 3) {
            sample *= source[sourceOffset + 3] / 255;
          }
          value += sample * contribution.coefficients[index];
        }
        output[outputOffset + channel] = clampByte(value / COEFFICIENT_SCALE);
      }
    }
  }

  return { pixels: output, width: outputWidth, height: outputHeight };
}

export function resizeRgba(source, sourceWidth, sourceHeight, outputWidth, outputHeight) {
  if (
    !(source instanceof Uint8Array) ||
    sourceWidth < 1 ||
    sourceHeight < 1 ||
    source.length !== sourceWidth * sourceHeight * 4 ||
    !Number.isInteger(outputWidth) ||
    !Number.isInteger(outputHeight) ||
    outputWidth < 1 ||
    outputHeight < 1 ||
    outputWidth * outputHeight > MAX_OUTPUT_PIXELS
  ) {
    throw new Error("Dimensi gambar tujuan tidak valid.");
  }

  if (sourceWidth === outputWidth && sourceHeight === outputHeight) {
    return new Uint8Array(source);
  }

  let firstHorizontal;
  if (outputWidth === sourceWidth) firstHorizontal = false;
  else if (outputHeight === sourceHeight) firstHorizontal = true;
  else firstHorizontal = outputWidth * sourceHeight <= sourceWidth * outputHeight;

  const firstLength = firstHorizontal ? outputWidth : outputHeight;
  const first = resampleAxis(
    source,
    sourceWidth,
    sourceHeight,
    firstLength,
    firstHorizontal,
    true
  );
  const secondLength = firstHorizontal ? outputHeight : outputWidth;
  const second = resampleAxis(
    first.pixels,
    first.width,
    first.height,
    secondLength,
    !firstHorizontal,
    false
  );

  for (let offset = 0; offset < second.pixels.length; offset += 4) {
    const alphaRatio = second.pixels[offset + 3] / 255;
    if (alphaRatio > 0) {
      second.pixels[offset] = clampByte(second.pixels[offset] / alphaRatio);
      second.pixels[offset + 1] = clampByte(second.pixels[offset + 1] / alphaRatio);
      second.pixels[offset + 2] = clampByte(second.pixels[offset + 2] / alphaRatio);
    }
  }

  return second.pixels;
}

function encodeWithPalette(encoder, pixels, width, height, colorCount) {
  const originalRandom = Math.random;
  let state = 0x6d2b79f5;
  try {
    Math.random = () => {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
      return state / 0x1_0000_0000;
    };
    return new Uint8Array(encoder.encode([pixels.buffer], width, height, colorCount));
  } finally {
    Math.random = originalRandom;
  }
}

export function compressPng(input, options, encoder) {
  if (!encoder || typeof encoder.decode !== "function" || typeof encoder.encode !== "function") {
    throw new Error("Mesin kompresi PNG tidak tersedia.");
  }

  const inputBytes = toUint8Array(input);
  const sourceDimensions = readPngHeader(inputBytes);
  const outputWidth = options?.width;
  const outputHeight = options?.height;
  const targetBytes = options?.targetBytes ?? Number.POSITIVE_INFINITY;

  if (
    !Number.isInteger(outputWidth) ||
    !Number.isInteger(outputHeight) ||
    outputWidth < 1 ||
    outputHeight < 1 ||
    outputWidth * outputHeight > MAX_OUTPUT_PIXELS ||
    (targetBytes !== Number.POSITIVE_INFINITY &&
      (!Number.isFinite(targetBytes) || targetBytes < 1))
  ) {
    throw new Error("Pengaturan ukuran gambar tidak valid.");
  }

  if (
    Number.isFinite(targetBytes) &&
    outputWidth === sourceDimensions.width &&
    outputHeight === sourceDimensions.height &&
    inputBytes.byteLength <= targetBytes
  ) {
    return { bytes: new Uint8Array(inputBytes), width: outputWidth, height: outputHeight };
  }

  const decoded = encoder.decode(toArrayBuffer(inputBytes));
  if (decoded.tabs?.acTL) throw new Error("PNG animasi belum didukung.");

  const sourceWidth = decoded.width;
  const sourceHeight = decoded.height;
  if (
    sourceWidth !== sourceDimensions.width ||
    sourceHeight !== sourceDimensions.height
  ) {
    throw new Error("Dimensi PNG tidak konsisten.");
  }

  const rgbaFrames = encoder.toRGBA8(decoded);
  if (!rgbaFrames?.length) throw new Error("Isi gambar PNG tidak dapat dibaca.");
  const sourcePixels = new Uint8Array(rgbaFrames[0]);
  if (sourcePixels.length !== sourceWidth * sourceHeight * 4) {
    throw new Error("Isi gambar PNG tidak dapat dibaca.");
  }

  const encodeAtScale = scale => {
    const width = Math.max(1, Math.floor(outputWidth * scale));
    const height = Math.max(1, Math.floor(outputHeight * scale));
    const pixels = resizeRgba(sourcePixels, sourceWidth, sourceHeight, width, height);
    let smallest = null;

    for (const colorCount of COLOR_COUNTS) {
      const bytes = encodeWithPalette(encoder, pixels, width, height, colorCount);
      const candidate = { bytes, scale, width, height };
      if (!smallest || bytes.byteLength < smallest.bytes.byteLength) smallest = candidate;
      if (bytes.byteLength <= targetBytes) return candidate;
    }

    return smallest;
  };

  let best = encodeAtScale(1);
  let tooLargeScale = null;

  if (best.bytes.byteLength > targetBytes) {
    tooLargeScale = 1;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const nextScale = Math.max(1 / Math.max(outputWidth, outputHeight), best.scale * 0.88);
      if (nextScale === best.scale) break;
      const candidate = encodeAtScale(nextScale);
      if (candidate.bytes.byteLength <= targetBytes) {
        best = candidate;
        break;
      }
      best = candidate;
      tooLargeScale = nextScale;
    }

    if (best.bytes.byteLength <= targetBytes && tooLargeScale !== null) {
      let lowScale = best.scale;
      let highScale = tooLargeScale;
      if (lowScale > highScale) [lowScale, highScale] = [highScale, lowScale];
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidateScale = (lowScale + highScale) / 2;
        const candidate = encodeAtScale(candidateScale);
        if (candidate.bytes.byteLength <= targetBytes) {
          lowScale = candidate.scale;
          best = candidate;
        } else {
          highScale = candidate.scale;
        }
      }
    }
  }

  if (best.bytes.byteLength > targetBytes) {
    throw new Error("Target tidak tercapai. Coba ukuran KB yang lebih besar.");
  }

  if (
    targetBytes === Number.POSITIVE_INFINITY &&
    outputWidth === sourceWidth &&
    outputHeight === sourceHeight &&
    inputBytes.byteLength <= best.bytes.byteLength
  ) {
    return { bytes: new Uint8Array(inputBytes), width: outputWidth, height: outputHeight };
  }

  return { bytes: best.bytes, width: best.width, height: best.height };
}
