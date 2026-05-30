export type DicomPreviewDecodeOptions = {
  frameIndex?: number;
  brightness?: number;
  contrast?: number;
};

export type DicomPreviewDecodeResult = {
  dataUri: string;
  width: number;
  height: number;
  frameCount: number;
  transferSyntaxUid: string;
  photometricInterpretation: string;
};

const PIXEL_DATA_TAG = 0x7fe00010;
const FILE_META_TRANSFER_SYNTAX_TAG = 0x00020010;
const EXPLICIT_VR_LONG_LENGTH = new Set(['OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'UC', 'UR', 'UT', 'UN']);

const IMPLICIT_VR_LITTLE_ENDIAN = '1.2.840.10008.1.2';
const EXPLICIT_VR_LITTLE_ENDIAN = '1.2.840.10008.1.2.1';
const EXPLICIT_VR_BIG_ENDIAN = '1.2.840.10008.1.2.2';

const textDecoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;

const clamp = (value: number, min = 0, max = 255): number => Math.max(min, Math.min(max, value));

const toUint8Array = (input: ArrayBuffer | Uint8Array): Uint8Array => (input instanceof Uint8Array ? input : new Uint8Array(input));

const readUint16 = (bytes: Uint8Array, offset: number, littleEndian: boolean): number => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint16(offset, littleEndian);
};

const readInt16 = (bytes: Uint8Array, offset: number, littleEndian: boolean): number => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getInt16(offset, littleEndian);
};

const readUint32 = (bytes: Uint8Array, offset: number, littleEndian: boolean): number => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(offset, littleEndian);
};

const bytesToString = (bytes: Uint8Array, offset: number, length: number): string => {
  const slice = bytes.subarray(offset, offset + length);
  if (textDecoder) {
    return textDecoder.decode(slice);
  }
  let output = '';
  for (let i = 0; i < slice.length; i += 1) {
    output += String.fromCharCode(slice[i]);
  }
  return output;
};

const trimDicomString = (value: string): string => value.replace(/[\0\s]+$/g, '').trim();

const firstValue = (value: string): string => trimDicomString(value).split('\\')[0] || '';

const parseInteger = (value: string | undefined, fallback: number): number => {
  if (!value) return fallback;
  const parsed = Number.parseInt(firstValue(value), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parseFloatValue = (value: string | undefined, fallback: number): number => {
  if (!value) return fallback;
  const parsed = Number.parseFloat(firstValue(value));
  return Number.isFinite(parsed) ? parsed : fallback;
};

const getTagKey = (group: number, element: number): string => `${group.toString(16).padStart(4, '0')}:${element.toString(16).padStart(4, '0')}`;

const isCompressedTransferSyntax = (uid: string): boolean =>
  ![IMPLICIT_VR_LITTLE_ENDIAN, EXPLICIT_VR_LITTLE_ENDIAN, EXPLICIT_VR_BIG_ENDIAN].includes(uid);

const makeTagPattern = (group: number, element: number, littleEndian: boolean): Uint8Array => {
  const bytes = new Uint8Array(4);
  if (littleEndian) {
    bytes[0] = element & 0xff;
    bytes[1] = (element >>> 8) & 0xff;
    bytes[2] = group & 0xff;
    bytes[3] = (group >>> 8) & 0xff;
  } else {
    bytes[0] = (group >>> 8) & 0xff;
    bytes[1] = group & 0xff;
    bytes[2] = (element >>> 8) & 0xff;
    bytes[3] = element & 0xff;
  }
  return bytes;
};

const findPatternIndex = (bytes: Uint8Array, pattern: Uint8Array): number => {
  if (pattern.length === 0 || bytes.length < pattern.length) return -1;

  for (let i = 0; i <= bytes.length - pattern.length; i += 1) {
    let match = true;
    for (let j = 0; j < pattern.length; j += 1) {
      if (bytes[i + j] !== pattern[j]) {
        match = false;
        break;
      }
    }
    if (match) return i;
  }

  return -1;
};

type TagValueRange = {
  valueOffset: number;
  valueLength: number;
};

const findTagValueRange = (
  bytes: Uint8Array,
  group: number,
  element: number,
  littleEndian: boolean,
  explicitVr: boolean,
): TagValueRange | null => {
  const variants = [makeTagPattern(group, element, littleEndian), makeTagPattern(group, element, !littleEndian)];

  for (const pattern of variants) {
    const index = findPatternIndex(bytes, pattern);
    if (index < 0) continue;

    if (explicitVr) {
      if (index + 8 > bytes.length) continue;
      const vr = bytesToString(bytes, index + 4, 2);
      const longVr = EXPLICIT_VR_LONG_LENGTH.has(vr);
      const valueOffset = longVr ? index + 12 : index + 8;
      const valueLength = longVr ? readUint32(bytes, index + 8, littleEndian) : readUint16(bytes, index + 6, littleEndian);
      if (valueOffset + valueLength > bytes.length || valueLength === 0xffffffff) continue;
      return { valueOffset, valueLength };
    }

    if (index + 8 > bytes.length) continue;
    const valueLength = readUint32(bytes, index + 4, littleEndian);
    if (valueLength === 0xffffffff) continue;
    const valueOffset = index + 8;
    if (valueOffset + valueLength > bytes.length) continue;
    return { valueOffset, valueLength };
  }

  return null;
};

const findTagStringValue = (
  bytes: Uint8Array,
  group: number,
  element: number,
  littleEndian: boolean,
  explicitVr: boolean,
): string | null => {
  const range = findTagValueRange(bytes, group, element, littleEndian, explicitVr);
  if (!range) return null;
  return bytesToString(bytes, range.valueOffset, range.valueLength);
};

const applyWindowing = (
  rawValue: number,
  windowCenter: number | null,
  windowWidth: number | null,
): number => {
  if (windowCenter !== null && windowWidth !== null && windowWidth > 1) {
    const min = windowCenter - 0.5 - (windowWidth - 1) / 2;
    const max = windowCenter - 0.5 + (windowWidth - 1) / 2;

    if (rawValue <= min) return 0;
    if (rawValue > max) return 255;
    return clamp((((rawValue - (windowCenter - 0.5)) / (windowWidth - 1)) + 0.5) * 255);
  }

  return clamp(rawValue);
};

const normalizeByBitDepth = (rawValue: number, bitsAllocated: number, bitsStored: number, signedPixels: boolean): number => {
  const effectiveBits = Math.max(1, Math.min(bitsStored || bitsAllocated, bitsAllocated));

  if (effectiveBits <= 8 && !signedPixels) {
    return clamp(rawValue);
  }

  const minValue = signedPixels ? -(2 ** (effectiveBits - 1)) : 0;
  const maxValue = signedPixels ? ((2 ** (effectiveBits - 1)) - 1) : ((2 ** effectiveBits) - 1);

  if (maxValue <= minValue) {
    return clamp(rawValue);
  }

  return clamp(((rawValue - minValue) / (maxValue - minValue)) * 255);
};

const applyDisplayAdjustments = (intensity: number, brightness = 100, contrast = 100): number => {
  const contrastFactor = contrast / 100;
  const brightnessFactor = brightness / 100;
  const contrasted = ((intensity - 128) * contrastFactor) + 128;
  return clamp(contrasted * brightnessFactor);
};

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);

  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }

  return table;
})();

const stringToBytes = (value: string): Uint8Array => {
  const bytes = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i += 1) {
    bytes[i] = value.charCodeAt(i) & 0xff;
  }
  return bytes;
};

const concatBytes = (chunks: Uint8Array[]): Uint8Array => {
  let totalLength = 0;
  for (const chunk of chunks) totalLength += chunk.length;

  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
};

const writeUint32BE = (target: Uint8Array, offset: number, value: number): void => {
  target[offset] = (value >>> 24) & 0xff;
  target[offset + 1] = (value >>> 16) & 0xff;
  target[offset + 2] = (value >>> 8) & 0xff;
  target[offset + 3] = value & 0xff;
};

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const adler32 = (bytes: Uint8Array): number => {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
};

const createPngChunk = (type: string, data: Uint8Array): Uint8Array => {
  const typeBytes = stringToBytes(type);
  const lengthBytes = new Uint8Array(4);
  writeUint32BE(lengthBytes, 0, data.length);

  const crcInput = new Uint8Array(typeBytes.length + data.length);
  crcInput.set(typeBytes, 0);
  crcInput.set(data, typeBytes.length);
  const crcBytes = new Uint8Array(4);
  writeUint32BE(crcBytes, 0, crc32(crcInput));

  return concatBytes([lengthBytes, typeBytes, data, crcBytes]);
};

const bytesToBase64 = (bytes: Uint8Array): string => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';

  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;

    output += alphabet[(triple >> 18) & 63];
    output += alphabet[(triple >> 12) & 63];
    output += i + 1 < bytes.length ? alphabet[(triple >> 6) & 63] : '=';
    output += i + 2 < bytes.length ? alphabet[triple & 63] : '=';
  }

  return output;
};

const decodeMonochromeFrame = (
  bytes: Uint8Array,
  frameOffset: number,
  width: number,
  height: number,
  bitsAllocated: number,
  bitsStored: number,
  littleEndian: boolean,
  signedPixels: boolean,
  windowCenter: number | null,
  windowWidth: number | null,
  rescaleSlope: number,
  rescaleIntercept: number,
  brightness: number,
  contrast: number,
  photometricInterpretation: string,
): Uint8Array => {
  const pixelCount = width * height;
  const rgba = new Uint8Array(pixelCount * 4);
  const bytesPerSample = bitsAllocated / 8;
  const signed = signedPixels;

  for (let i = 0; i < pixelCount; i += 1) {
    const sampleOffset = frameOffset + (i * bytesPerSample);
    let rawValue = 0;

    if (bitsAllocated === 8) {
      rawValue = bytes[sampleOffset];
    } else if (bitsAllocated === 16) {
      rawValue = signed ? readInt16(bytes, sampleOffset, littleEndian) : readUint16(bytes, sampleOffset, littleEndian);
    } else {
      throw new Error(`Unsupported monochrome bit depth: ${bitsAllocated}`);
    }

    const modalityValue = (rawValue * rescaleSlope) + rescaleIntercept;
    let intensity = windowCenter !== null && windowWidth !== null
      ? applyWindowing(modalityValue, windowCenter, windowWidth)
      : normalizeByBitDepth(modalityValue, bitsAllocated, bitsStored, signed);
    intensity = applyDisplayAdjustments(intensity, brightness, contrast);

    if (photometricInterpretation === 'MONOCHROME1') {
      intensity = 255 - intensity;
    }

    const rgbaOffset = i * 4;
    rgba[rgbaOffset] = intensity;
    rgba[rgbaOffset + 1] = intensity;
    rgba[rgbaOffset + 2] = intensity;
    rgba[rgbaOffset + 3] = 255;
  }

  return rgba;
};

const decodeColorFrame = (
  bytes: Uint8Array,
  frameOffset: number,
  width: number,
  height: number,
  bitsAllocated: number,
  littleEndian: boolean,
  samplesPerPixel: number,
  planarConfiguration: number,
  photometricInterpretation: string,
  brightness: number,
  contrast: number,
): Uint8Array => {
  const pixelCount = width * height;
  const rgba = new Uint8Array(pixelCount * 4);
  const bytesPerSample = bitsAllocated / 8;

  const convertChannel = (value: number): number => {
    if (bitsAllocated === 8) return clamp(value);
    if (bitsAllocated === 16) return clamp(Math.round(value / 257));
    throw new Error(`Unsupported color bit depth: ${bitsAllocated}`);
  };

  const applyRgbAdjustments = (r: number, g: number, b: number): [number, number, number] => {
    const adjusted = [r, g, b].map((channel) => applyDisplayAdjustments(channel, brightness, contrast));
    return [adjusted[0], adjusted[1], adjusted[2]];
  };

  for (let i = 0; i < pixelCount; i += 1) {
    let r = 0;
    let g = 0;
    let b = 0;

    if (planarConfiguration === 1) {
      const planeSize = pixelCount * bytesPerSample;
      const rOffset = frameOffset + i * bytesPerSample;
      const gOffset = frameOffset + planeSize + (i * bytesPerSample);
      const bOffset = frameOffset + (planeSize * 2) + (i * bytesPerSample);

      if (bitsAllocated === 8) {
        r = bytes[rOffset];
        g = bytes[gOffset];
        b = bytes[bOffset];
      } else {
        r = readUint16(bytes, rOffset, littleEndian);
        g = readUint16(bytes, gOffset, littleEndian);
        b = readUint16(bytes, bOffset, littleEndian);
      }
    } else {
      const sampleOffset = frameOffset + (i * samplesPerPixel * bytesPerSample);
      if (bitsAllocated === 8) {
        r = bytes[sampleOffset];
        g = bytes[sampleOffset + 1];
        b = bytes[sampleOffset + 2];
      } else {
        r = readUint16(bytes, sampleOffset, littleEndian);
        g = readUint16(bytes, sampleOffset + 2, littleEndian);
        b = readUint16(bytes, sampleOffset + 4, littleEndian);
      }
    }

    if (photometricInterpretation.startsWith('YBR')) {
      const y = r;
      const cb = g - 128;
      const cr = b - 128;
      const convertedR = clamp(Math.round(y + (1.402 * cr)));
      const convertedG = clamp(Math.round(y - (0.344136 * cb) - (0.714136 * cr)));
      const convertedB = clamp(Math.round(y + (1.772 * cb)));
      [r, g, b] = [convertedR, convertedG, convertedB];
    }

    [r, g, b] = [convertChannel(r), convertChannel(g), convertChannel(b)];
    [r, g, b] = applyRgbAdjustments(r, g, b);

    const rgbaOffset = i * 4;
    rgba[rgbaOffset] = r;
    rgba[rgbaOffset + 1] = g;
    rgba[rgbaOffset + 2] = b;
    rgba[rgbaOffset + 3] = 255;
  }

  return rgba;
};

const encodeRgbaToDataUri = (rgba: Uint8Array, width: number, height: number): string => {
  const rowStride = width * 4;
  const raw = new Uint8Array(height * (rowStride + 1));

  for (let y = 0; y < height; y += 1) {
    const srcOffset = y * rowStride;
    const dstOffset = y * (rowStride + 1);
    raw[dstOffset] = 0;
    raw.set(rgba.subarray(srcOffset, srcOffset + rowStride), dstOffset + 1);
  }

  const compressedParts: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  let rawOffset = 0;

  while (rawOffset < raw.length) {
    const blockLength = Math.min(0xffff, raw.length - rawOffset);
    const isFinalBlock = rawOffset + blockLength >= raw.length;
    const block = new Uint8Array(5 + blockLength);
    block[0] = isFinalBlock ? 0x01 : 0x00;
    block[1] = blockLength & 0xff;
    block[2] = (blockLength >>> 8) & 0xff;
    const nlen = 0xffff - blockLength;
    block[3] = nlen & 0xff;
    block[4] = (nlen >>> 8) & 0xff;
    block.set(raw.subarray(rawOffset, rawOffset + blockLength), 5);
    compressedParts.push(block);
    rawOffset += blockLength;
  }

  const adler = new Uint8Array(4);
  writeUint32BE(adler, 0, adler32(raw));
  compressedParts.push(adler);

  const ihdr = new Uint8Array(13);
  writeUint32BE(ihdr, 0, width);
  writeUint32BE(ihdr, 4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = createPngChunk('IDAT', concatBytes(compressedParts));
  const pngBytes = concatBytes([
    PNG_SIGNATURE,
    createPngChunk('IHDR', ihdr),
    idat,
    createPngChunk('IEND', new Uint8Array(0)),
  ]);

  return `data:image/png;base64,${bytesToBase64(pngBytes)}`;
};

type ParsedDicomImage = {
  transferSyntaxUid: string;
  littleEndian: boolean;
  rows: number;
  columns: number;
  samplesPerPixel: number;
  bitsAllocated: number;
  bitsStored: number;
  pixelRepresentation: number;
  planarConfiguration: number;
  numberOfFrames: number;
  photometricInterpretation: string;
  windowCenter: number | null;
  windowWidth: number | null;
  rescaleSlope: number;
  rescaleIntercept: number;
  pixelData: Uint8Array;
};

const parseDicomImage = (bytes: Uint8Array): ParsedDicomImage => {
  const hasPreamble = bytes.length > 132 && bytesToString(bytes, 128, 4) === 'DICM';
  let offset = hasPreamble ? 132 : 0;
  let transferSyntaxUid = IMPLICIT_VR_LITTLE_ENDIAN;

  if (hasPreamble) {
    while (offset + 8 <= bytes.length) {
      const group = readUint16(bytes, offset, true);
      if (group !== 0x0002) break;

      const element = readUint16(bytes, offset + 2, true);
      const vr = bytesToString(bytes, offset + 4, 2);
      const longVr = EXPLICIT_VR_LONG_LENGTH.has(vr);
      const valueLength = longVr ? readUint32(bytes, offset + 8, true) : readUint16(bytes, offset + 6, true);
      const valueOffset = longVr ? offset + 12 : offset + 8;

      if (element === FILE_META_TRANSFER_SYNTAX_TAG) {
        transferSyntaxUid = trimDicomString(bytesToString(bytes, valueOffset, valueLength)) || transferSyntaxUid;
      }

      offset = valueOffset + valueLength;
    }
  }

  const littleEndian = transferSyntaxUid !== EXPLICIT_VR_BIG_ENDIAN;
  const explicitVr = transferSyntaxUid !== IMPLICIT_VR_LITTLE_ENDIAN;

  let rows = 0;
  let columns = 0;
  let samplesPerPixel = 1;
  let bitsAllocated = 8;
  let bitsStored = 8;
  let pixelRepresentation = 0;
  let planarConfiguration = 0;
  let numberOfFrames = 1;
  let photometricInterpretation = 'MONOCHROME2';
  let windowCenter: number | null = null;
  let windowWidth: number | null = null;
  let rescaleSlope = 1;
  let rescaleIntercept = 0;
  let pixelData: Uint8Array | null = null;

  while (offset + 8 <= bytes.length) {
    const group = readUint16(bytes, offset, littleEndian);
    const element = readUint16(bytes, offset + 2, littleEndian);
    const tag = (group << 16) | element;
    const tagKey = getTagKey(group, element);

    if (tag === PIXEL_DATA_TAG) {
      let valueOffset = offset + 8;
      let valueLength = readUint32(bytes, offset + 4, littleEndian);

      if (explicitVr) {
        const vr = bytesToString(bytes, offset + 4, 2);
        const longVr = EXPLICIT_VR_LONG_LENGTH.has(vr);
        valueOffset = longVr ? offset + 12 : offset + 8;
        valueLength = longVr ? readUint32(bytes, offset + 8, littleEndian) : readUint16(bytes, offset + 6, littleEndian);
      }

      if (valueLength === 0xffffffff) {
        throw new Error('Compressed DICOM images are not supported yet in the frontend decoder');
      }

      pixelData = bytes.subarray(valueOffset, valueOffset + valueLength);
      break;
    }

    const valueLength = explicitVr
      ? (() => {
          const vr = bytesToString(bytes, offset + 4, 2);
          const longVr = EXPLICIT_VR_LONG_LENGTH.has(vr);
          return longVr ? readUint32(bytes, offset + 8, littleEndian) : readUint16(bytes, offset + 6, littleEndian);
        })()
      : readUint32(bytes, offset + 4, littleEndian);
    const valueOffset = explicitVr
      ? (() => {
          const vr = bytesToString(bytes, offset + 4, 2);
          return EXPLICIT_VR_LONG_LENGTH.has(vr) ? offset + 12 : offset + 8;
        })()
      : offset + 8;

    const value = bytesToString(bytes, valueOffset, valueLength);

    switch (tagKey) {
      case '0028:0010': rows = parseInteger(value, rows); break;
      case '0028:0011': columns = parseInteger(value, columns); break;
      case '0028:0002': samplesPerPixel = parseInteger(value, samplesPerPixel); break;
      case '0028:0004': photometricInterpretation = trimDicomString(value).toUpperCase() || photometricInterpretation; break;
      case '0028:0100': bitsAllocated = parseInteger(value, bitsAllocated); break;
      case '0028:0101': bitsStored = parseInteger(value, bitsStored); break;
      case '0028:0103': pixelRepresentation = parseInteger(value, pixelRepresentation); break;
      case '0028:0006': planarConfiguration = parseInteger(value, planarConfiguration); break;
      case '0028:0008': numberOfFrames = parseInteger(value, numberOfFrames); break;
      case '0028:1050': windowCenter = parseFloatValue(value, Number.NaN); break;
      case '0028:1051': windowWidth = parseFloatValue(value, Number.NaN); break;
      case '0028:1053': rescaleSlope = parseFloatValue(value, rescaleSlope); break;
      case '0028:1052': rescaleIntercept = parseFloatValue(value, rescaleIntercept); break;
      default:
        break;
    }

    offset = valueOffset + valueLength;
  }

  if (!pixelData) {
    throw new Error('Pixel data not found in DICOM file');
  }

  if (!rows || !columns) {
    const fallbackRows = findTagStringValue(bytes, 0x0028, 0x0010, littleEndian, explicitVr);
    const fallbackColumns = findTagStringValue(bytes, 0x0028, 0x0011, littleEndian, explicitVr);
    if (fallbackRows) rows = parseInteger(fallbackRows, rows);
    if (fallbackColumns) columns = parseInteger(fallbackColumns, columns);
  }

  if (!samplesPerPixel) {
    const fallbackSamples = findTagStringValue(bytes, 0x0028, 0x0002, littleEndian, explicitVr);
    if (fallbackSamples) samplesPerPixel = parseInteger(fallbackSamples, samplesPerPixel);
  }

  if (!bitsAllocated) {
    const fallbackBitsAllocated = findTagStringValue(bytes, 0x0028, 0x0100, littleEndian, explicitVr);
    if (fallbackBitsAllocated) bitsAllocated = parseInteger(fallbackBitsAllocated, bitsAllocated);
  }

  if (!bitsStored) {
    const fallbackBitsStored = findTagStringValue(bytes, 0x0028, 0x0101, littleEndian, explicitVr);
    if (fallbackBitsStored) bitsStored = parseInteger(fallbackBitsStored, bitsStored);
  }

  if (!pixelRepresentation) {
    const fallbackPixelRepresentation = findTagStringValue(bytes, 0x0028, 0x0103, littleEndian, explicitVr);
    if (fallbackPixelRepresentation) pixelRepresentation = parseInteger(fallbackPixelRepresentation, pixelRepresentation);
  }

  if (!planarConfiguration) {
    const fallbackPlanarConfiguration = findTagStringValue(bytes, 0x0028, 0x0006, littleEndian, explicitVr);
    if (fallbackPlanarConfiguration) planarConfiguration = parseInteger(fallbackPlanarConfiguration, planarConfiguration);
  }

  if (!numberOfFrames) {
    const fallbackFrames = findTagStringValue(bytes, 0x0028, 0x0008, littleEndian, explicitVr);
    if (fallbackFrames) numberOfFrames = parseInteger(fallbackFrames, numberOfFrames);
  }

  if (!photometricInterpretation || photometricInterpretation === 'MONOCHROME2') {
    const fallbackPhotometric = findTagStringValue(bytes, 0x0028, 0x0004, littleEndian, explicitVr);
    if (fallbackPhotometric) photometricInterpretation = trimDicomString(fallbackPhotometric).toUpperCase() || photometricInterpretation;
  }

  if (windowCenter === null) {
    const fallbackWindowCenter = findTagStringValue(bytes, 0x0028, 0x1050, littleEndian, explicitVr);
    if (fallbackWindowCenter) windowCenter = parseFloatValue(fallbackWindowCenter, Number.NaN);
  }

  if (windowWidth === null) {
    const fallbackWindowWidth = findTagStringValue(bytes, 0x0028, 0x1051, littleEndian, explicitVr);
    if (fallbackWindowWidth) windowWidth = parseFloatValue(fallbackWindowWidth, Number.NaN);
  }

  if (rescaleSlope === 1) {
    const fallbackRescaleSlope = findTagStringValue(bytes, 0x0028, 0x1053, littleEndian, explicitVr);
    if (fallbackRescaleSlope) rescaleSlope = parseFloatValue(fallbackRescaleSlope, rescaleSlope);
  }

  if (rescaleIntercept === 0) {
    const fallbackRescaleIntercept = findTagStringValue(bytes, 0x0028, 0x1052, littleEndian, explicitVr);
    if (fallbackRescaleIntercept) rescaleIntercept = parseFloatValue(fallbackRescaleIntercept, rescaleIntercept);
  }

  if (!rows || !columns) {
    throw new Error('Missing DICOM image dimensions');
  }

  if (isCompressedTransferSyntax(transferSyntaxUid)) {
    throw new Error(`Transfer syntax ${transferSyntaxUid} is compressed and is not supported by the current frontend decoder`);
  }

  if (!pixelData) {
    const pixelRange = findTagValueRange(bytes, 0x7fe0, 0x0010, littleEndian, explicitVr);
    if (pixelRange) {
      pixelData = bytes.subarray(pixelRange.valueOffset, pixelRange.valueOffset + pixelRange.valueLength);
    }
  }

  if (!pixelData) {
    throw new Error('Pixel data not found in DICOM file');
  }

  return {
    transferSyntaxUid,
    littleEndian,
    rows,
    columns,
    samplesPerPixel,
    bitsAllocated,
    bitsStored,
    pixelRepresentation,
    planarConfiguration,
    numberOfFrames,
    photometricInterpretation,
    windowCenter,
    windowWidth,
    rescaleSlope,
    rescaleIntercept,
    pixelData,
  };
};

export const decodeDicomToPngDataUri = async (
  input: ArrayBuffer | Uint8Array,
  options: DicomPreviewDecodeOptions = {},
): Promise<DicomPreviewDecodeResult> => {
  const bytes = toUint8Array(input);
  const parsed = parseDicomImage(bytes);
  const brightness = Number.isFinite(options.brightness) ? (options.brightness as number) : 100;
  const contrast = Number.isFinite(options.contrast) ? (options.contrast as number) : 100;
  const frameIndex = Number.isFinite(options.frameIndex) ? Math.max(1, Math.floor(options.frameIndex as number)) : 1;

  const bytesPerSample = Math.max(1, parsed.bitsAllocated / 8);
  const samples = Math.max(1, parsed.samplesPerPixel);
  const frameSize = parsed.rows * parsed.columns * samples * bytesPerSample;
  const computedFrameCount = frameSize > 0 ? Math.max(1, Math.floor(parsed.pixelData.length / frameSize)) : 1;
  const frameCount = Math.max(1, parsed.numberOfFrames || computedFrameCount);
  const selectedFrameIndex = Math.min(Math.max(1, frameIndex), frameCount);
  const selectedOffset = Math.min(parsed.pixelData.length - 1, (selectedFrameIndex - 1) * frameSize);
  const adjustedWindowCenter = Number.isFinite(parsed.windowCenter as number) ? (parsed.windowCenter as number) : null;
  const adjustedWindowWidth = Number.isFinite(parsed.windowWidth as number) ? (parsed.windowWidth as number) : null;

  const rgba = parsed.samplesPerPixel > 1
    ? decodeColorFrame(
        parsed.pixelData,
        selectedOffset,
        parsed.columns,
        parsed.rows,
        parsed.bitsAllocated,
        parsed.littleEndian,
        parsed.samplesPerPixel,
        parsed.planarConfiguration,
        parsed.photometricInterpretation,
        brightness,
        contrast,
      )
    : decodeMonochromeFrame(
        parsed.pixelData,
        selectedOffset,
        parsed.columns,
        parsed.rows,
        parsed.bitsAllocated,
        parsed.bitsStored,
        parsed.littleEndian,
        parsed.pixelRepresentation === 1,
        adjustedWindowCenter,
        adjustedWindowWidth,
        parsed.rescaleSlope,
        parsed.rescaleIntercept,
        brightness,
        contrast,
        parsed.photometricInterpretation,
      );

  return {
    dataUri: encodeRgbaToDataUri(rgba, parsed.columns, parsed.rows),
    frameCount,
    width: parsed.columns,
    height: parsed.rows,
    transferSyntaxUid: parsed.transferSyntaxUid,
    photometricInterpretation: parsed.photometricInterpretation,
  };
};
