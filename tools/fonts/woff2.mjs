// Wrap a TrueType font from standard input as the WOFF2 file named. The tables go in as they
// are, without the format's optional rearrangement of outlines, and are compressed together.
import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';

// The format numbers the tables it knows, in this order; any other is written by its name.
const KNOWN = (
  'cmap head hhea hmtx maxp name OS/2 post cvt- fpgm glyf loca prep CFF- VORG EBDT EBLC gasp ' +
  'hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL ' +
  'SVG- sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar'
).split(' ');
const NAMED = 63;
const AS_IS = 3 << 6; // outlines and their index are rearranged unless they say otherwise

const font = readFileSync(0);
const count = font.readUInt16BE(4);
const directory = [];
const tables = [];

/** A length in as few bytes as it needs, seven bits to each. */
function length(value) {
  const bytes = [value & 127];
  while ((value >>>= 7)) bytes.unshift((value & 127) | 128);
  return Buffer.from(bytes);
}

for (let i = 0; i < count; i++) {
  const entry = 12 + 16 * i;
  const tag = font.toString('latin1', entry, entry + 4);
  const start = font.readUInt32BE(entry + 8);
  const table = font.subarray(start, start + font.readUInt32BE(entry + 12));
  const known = KNOWN.indexOf(tag);
  const flags = (known < 0 ? NAMED : known) | (tag === 'glyf' || tag === 'loca' ? AS_IS : 0);
  directory.push(Buffer.from([flags]));
  if (known < 0) directory.push(Buffer.from(tag, 'latin1'));
  directory.push(length(table.length));
  tables.push(table);
}

const plain = Buffer.concat(tables);
const packed = brotliCompressSync(plain, {
  params: {
    [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT,
    [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
    [constants.BROTLI_PARAM_SIZE_HINT]: plain.length,
  },
});
const header = Buffer.alloc(48);
const listed = Buffer.concat(directory);
const size = header.length + listed.length + packed.length;
const padding = Buffer.alloc((4 - (size % 4)) % 4);
header.write('wOF2', 0, 'latin1');
header.writeUInt32BE(font.readUInt32BE(0), 4);
header.writeUInt32BE(size + padding.length, 8);
header.writeUInt16BE(count, 12);
header.writeUInt32BE(font.length, 16);
header.writeUInt32BE(packed.length, 20);
header.writeUInt16BE(2, 24);
writeFileSync(process.argv[2], Buffer.concat([header, listed, packed, padding]));
