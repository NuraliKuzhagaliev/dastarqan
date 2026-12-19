// The Pallas curve and the hashes that Orchard keys are built from, on top of @noble/curves.
// Constants: https://github.com/zcash/pasta_curves (src/curves.rs). Checked against the official Zcash test
// vectors in test/keys.test.mjs. Not constant-time: JavaScript big integers are not.
import { mapToCurveSimpleSWU } from "@noble/curves/abstract/hash-to-curve.js";
import { Field } from "@noble/curves/abstract/modular.js";
import { weierstrass } from "@noble/curves/abstract/weierstrass.js";
import { blake2b } from "@noble/hashes/blake2.js";
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";

const P = 0x40000000000000000000000000000000224698fc094cf91b992d30ed00000001n;
/** The order of the group: proofs are numbers below this. */
export const ORDER = 0x40000000000000000000000000000000224698fc0994a8dd8c46eb2100000001n;

const Fp = Field(P);
const Point = weierstrass(
  { p: P, n: ORDER, h: 1n, a: 0n, b: 5n, Gx: P - 1n, Gy: 2n },
  { Fp, Fn: Field(ORDER), allowInfinityPoint: true },
);

/** Four 64-bit limbs, least significant first, as pasta_curves writes its constants. */
const limbs = (...words) => words.reduceRight((sum, word) => (sum << 64n) | word, 0n);

const ISO_A = limbs(0x92bb4b0b657a014bn, 0xb74134581a27a59fn, 0x49be2d7258370742n, 0x18354a2eb0ea8c9cn);
const ISO_B = 1265n;
const ISOGENY = [
  [0x775f6034aaaaaaabn, 0x4081775473d8375bn, 0xe38e38e38e38e38en, 0x0e38e38e38e38e38n],
  [0x8cf863b02814fb76n, 0x0f93b82ee4b99495n, 0x267c7ffa51cf412an, 0x3509afd51872d88en],
  [0x0eb64faef37ea4f7n, 0x380af066cfeb6d69n, 0x98c7d7ac3d98fd13n, 0x17329b9ec5253753n],
  [0xeebec06955555580n, 0x8102eea8e7b06eb6n, 0xc71c71c71c71c71cn, 0x1c71c71c71c71c71n],
  [0xc47f2ab668bcd71fn, 0x9c434ac1c96b6980n, 0x5a607fcce0494a79n, 0x1d572e7ddc099cffn],
  [0x2aa3af1eae5b6604n, 0xb4abf9fb9a1fc81cn, 0x1d13bf2a7f22b105n, 0x325669becaecd5d1n],
  [0x5ad985b5e38e38e4n, 0x7642b01ad461bad2n, 0x4bda12f684bda12fn, 0x1a12f684bda12f68n],
  [0xc67c31d8140a7dbbn, 0x07c9dc17725cca4an, 0x133e3ffd28e7a095n, 0x1a84d7ea8c396c47n],
  [0x02e2be87d225b234n, 0x1765e924f7459378n, 0x303216cce1db9ff1n, 0x3fb98ff0d2ddcaddn],
  [0x93e53ab371c71c4fn, 0x0ac03e8e134eb3e4n, 0x7b425ed097b425edn, 0x025ed097b425ed09n],
  [0x5a28279b1d1b42aen, 0x5941a3a4a97aa1b3n, 0x0790bfb3506defb6n, 0x0c02c5bcca0e6b7fn],
  [0x4d90ab820b12320an, 0xd976bbfabbc5661dn, 0x573b3d7f7d681310n, 0x17033d3c60c68173n],
  [0x992d30ecfffffde5n, 0x224698fc094cf91bn, 0n, 0x4000000000000000n],
].map((words) => limbs(...words));

const toIsoCurve = mapToCurveSimpleSWU(Fp, { A: ISO_A, B: ISO_B, Z: P - 13n });
const evaluate = (x, coefficients) => coefficients.reduce((sum, c) => Fp.add(Fp.mul(sum, x), c));

/** The degree 3 isogeny from iso-Pallas to Pallas. */
function fromIsoCurve({ x, y }) {
  const xNum = evaluate(x, ISOGENY.slice(0, 4));
  const xDen = evaluate(x, [1n, ISOGENY[4], ISOGENY[5]]);
  const yNum = evaluate(x, ISOGENY.slice(6, 10));
  const yDen = evaluate(x, [1n, ISOGENY[10], ISOGENY[11], ISOGENY[12]]);
  return Point.fromAffine({ x: Fp.div(xNum, xDen), y: Fp.mul(y, Fp.div(yNum, yDen)) });
}

const bigEndian = (bytes) => bytes.reduce((sum, byte) => (sum << 8n) | BigInt(byte), 0n);
export const fromLittleEndian = (bytes) => bigEndian(Uint8Array.from(bytes).reverse());
export const toLittleEndian = (number) =>
  Uint8Array.from({ length: 32 }, (_, i) => Number((number >> BigInt(8 * i)) & 255n));

/** GroupHash^P of the protocol specification, section 5.4.9.8. */
export function groupHash(domain, message) {
  const suffix = utf8ToBytes(`${domain}-pallas_XMD:BLAKE2b_SSWU_RO_`);
  const tail = concatBytes(suffix, Uint8Array.of(suffix.length));
  const hash = (...parts) => blake2b(concatBytes(...parts), { dkLen: 64 });
  const b0 = hash(new Uint8Array(128), message, Uint8Array.of(0, 128, 0), tail);
  const b1 = hash(b0, Uint8Array.of(1), tail);
  const b2 = hash(
    b0.map((byte, i) => byte ^ b1[i]),
    Uint8Array.of(2),
    tail,
  );
  const [first, second] = [b1, b2].map((b) => fromIsoCurve(toIsoCurve(Fp.create(bigEndian(b)))));
  return first.add(second);
}

export function encodePoint(point) {
  if (point.is0()) return new Uint8Array(32);
  const { x, y } = point.toAffine();
  const bytes = toLittleEndian(x);
  bytes[31] |= Number(y & 1n) << 7;
  return bytes;
}

/** Throws unless the bytes are the one encoding of a point other than the identity. */
export function decodePoint(bytes) {
  if (bytes.length !== 32) throw new Error("broken point");
  const sign = BigInt(bytes[31] >> 7);
  const cleared = Uint8Array.from(bytes);
  cleared[31] &= 127;
  const x = fromLittleEndian(cleared);
  if (x === 0n || x >= P) throw new Error("broken point");
  const y = Fp.sqrt(Fp.add(Fp.pow(x, 3n), 5n)); // throws when x is not on the curve
  return Point.fromAffine({ x, y: (y & 1n) === sign ? y : P - y });
}

const generators = new Map();
function sinsemillaGenerator(index) {
  let point = generators.get(index);
  if (!point) {
    point = groupHash("z.cash:SinsemillaS", Uint8Array.of(index & 255, index >> 8, 0, 0));
    generators.set(index, point);
  }
  return point;
}

/** SinsemillaHashToPoint over an array of bits, section 5.4.1.9. */
function sinsemilla(domain, bits) {
  let sum = groupHash("z.cash:SinsemillaQ", utf8ToBytes(domain));
  for (let start = 0; start < bits.length; start += 10) {
    let index = 0;
    for (let i = 0; i < 10; i++) index |= (bits[start + i] ?? 0) << i;
    sum = sum.add(sinsemillaGenerator(index)).add(sum);
  }
  return sum;
}

const bits255 = (number) => Array.from({ length: 255 }, (_, i) => Number((number >> BigInt(i)) & 1n));

/** Commit^ivk: the external incoming viewing key of a 96-byte Orchard full viewing key (ak, nk, rivk). */
export function incomingViewingKey(fullViewingKey) {
  if (fullViewingKey.length !== 96) throw new Error("broken viewing key");
  const [ak, nk, rivk] = [0, 32, 64].map((at) => fromLittleEndian(fullViewingKey.subarray(at, at + 32)));
  const domain = "z.cash:Orchard-CommitIvk";
  const blind = groupHash(`${domain}-r`, new Uint8Array()).multiply(rivk);
  return sinsemilla(`${domain}-M`, [...bits255(ak), ...bits255(nk)])
    .add(blind)
    .toAffine().x;
}

/** DiversifyHash^Orchard: the base point that belongs to an 11-byte diversifier. */
export function diversifiedBase(diversifier) {
  if (diversifier.length !== 11) throw new Error("broken diversifier");
  const base = groupHash("z.cash:Orchard-gd", diversifier);
  return base.is0() ? groupHash("z.cash:Orchard-gd", new Uint8Array()) : base;
}
