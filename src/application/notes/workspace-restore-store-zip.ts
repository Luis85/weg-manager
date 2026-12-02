import { ZipPassThrough } from "fflate";

const localSignature = 0x04034b50;
const centralSignature = 0x02014b50;
const footerSignature = 0x06054b50;
const localHeaderSize = 30;
const centralHeaderSize = 46;
const footerSize = 22;
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const invalid = (): never => {
  throw new Error("Invalid stored ZIP.");
};

const isClassicFooter = (view: DataView, footer: number): boolean =>
  view.getUint32(footer, true) === footerSignature &&
  view.getUint16(footer + 4, true) === 0 &&
  view.getUint16(footer + 6, true) === 0 &&
  view.getUint16(footer + 20, true) === 0;

const readDirectory = (view: DataView) => {
  const end = view.byteLength - footerSize;
  if (end < 0 || !isClassicFooter(view, end)) return invalid();
  const count = view.getUint16(end + 10, true);
  const size = view.getUint32(end + 12, true);
  const start = view.getUint32(end + 16, true);
  if (count < 2 || count === 0xffff || view.getUint16(end + 8, true) !== count) return invalid();
  if (start + size !== end || size < count * centralHeaderSize) return invalid();
  return { start, end, count };
};

const isStoredHeader = (view: DataView, offset: number): boolean =>
  view.getUint32(offset, true) === centralSignature &&
  view.getUint16(offset + 8, true) === 0 && // No encryption, streaming descriptors or other flags.
  view.getUint16(offset + 10, true) === 0 && // STORE
  view.getUint32(offset + 30, true) === 0 && // No extra fields or entry comments.
  view.getUint16(offset + 34, true) === 0;

const readCentralEntry = (view: DataView, offset: number, directoryEnd: number) => {
  const nameStart = offset + centralHeaderSize;
  if (nameStart > directoryEnd || !isStoredHeader(view, offset)) return invalid();
  const nameSize = view.getUint16(offset + 28, true);
  const end = nameStart + nameSize;
  const size = view.getUint32(offset + 24, true);
  if (end > directoryEnd || view.getUint32(offset + 20, true) !== size) return invalid();
  return {
    offset,
    nameStart,
    nameSize,
    end,
    size,
    crc: view.getUint32(offset + 16, true),
    localOffset: view.getUint32(offset + 42, true),
  };
};

const sameBytes = (bytes: Uint8Array, start: number, otherStart: number, size: number) =>
  bytes.subarray(start, start + size).every((byte, index) => byte === bytes[otherStart + index]);

const readLocalEntry = (
  bytes: Uint8Array,
  view: DataView,
  central: ReturnType<typeof readCentralEntry>,
  offset: number,
  directoryStart: number,
) => {
  const nameStart = offset + localHeaderSize;
  const start = nameStart + central.nameSize;
  const end = start + central.size;
  if (central.localOffset !== offset || end > directoryStart) return invalid();
  if (view.getUint32(offset, true) !== localSignature || view.getUint16(offset + 28, true) !== 0)
    return invalid();
  // Both headers store version, flags, method, timestamp, CRC, sizes and name length in this order.
  if (!sameBytes(bytes, offset + 4, central.offset + 6, 24)) return invalid();
  if (!sameBytes(bytes, nameStart, central.nameStart, central.nameSize)) return invalid();
  return { start, end };
};

const crc32 = (name: string, bytes: Uint8Array): number => {
  const entry = new ZipPassThrough(name);
  entry.ondata = () => undefined;
  entry.push(bytes, true);
  return entry.crc >>> 0;
};

/** Reads the writer's single-disk STORE layout, with contiguous local entries in directory order. */
export const readStoredZip = (bytes: Uint8Array, accepts: (name: string) => boolean) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const directory = readDirectory(view);
  const entries = new Map<string, Uint8Array>();
  let localOffset = 0;
  let centralOffset = directory.start;
  for (let index = 0; index < directory.count; index++) {
    const central = readCentralEntry(view, centralOffset, directory.end);
    const name = decoder.decode(bytes.subarray(central.nameStart, central.end));
    if (!accepts(name) || entries.has(name)) return invalid();
    const local = readLocalEntry(bytes, view, central, localOffset, directory.start);
    const payload = bytes.subarray(local.start, local.end);
    if (crc32(name, payload) !== central.crc) return invalid();
    entries.set(name, payload);
    localOffset = local.end;
    centralOffset = central.end;
  }
  if (localOffset !== directory.start || centralOffset !== directory.end) return invalid();
  return entries;
};
