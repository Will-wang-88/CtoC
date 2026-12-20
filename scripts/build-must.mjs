// 產生 data/must.json：簡體專用字 → 唯一的台灣日常寫法。
//
// 來源：Unihan（kTraditionalVariant，經 unicode-simplified-traditional 取用，
// 只在建表時使用，執行期不依賴）。「台灣已經在用」以 Big5 常用字（第一字面，
// 即教育部常用國字）與次常用字（第二字面）判斷。
//
// 規則：
//   1. keep.json 的 keep、ambiguous 與 must-overrides.json 的 exclude 一律跳過。
//   2. must-overrides.json 的 force 直接採用。
//   3. 簡體字形本身在 Big5 裡，表示台灣也寫這個字：跳過（要轉就得寫進 force）。
//   4. 候選繁體先經 noUpgrade 換回台灣日常寫法；剩一個就採用；
//      多個時取唯一的 Big5 常用字，否則取唯一的次常用字；
//      仍無法決定時，候選裡有常用字就中止並要求人工判斷，全是罕用字就不收（不猜）。
//
// 用法：node scripts/build-must.mjs [--report]

import { readFileSync, writeFileSync } from 'node:fs';
import { getTraditionalVariants, VERSION } from 'unicode-simplified-traditional';

const root = new URL('../', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));

const keep = readJson('data/keep.json');
const overrides = readJson('scripts/must-overrides.json');
const report = process.argv.includes('--report');

// Big5 字面：1 = 常用字（A440–C67E），2 = 次常用字（C940–F9D5）。
const big5Level = new Map();
{
  const decoder = new TextDecoder('big5', { fatal: false });
  const ranges = [
    [0xa4, 0xc6, 1, 0xc67e],
    [0xc9, 0xf9, 2, 0xf9d5],
  ];
  for (const [leadFrom, leadTo, level, last] of ranges) {
    for (let lead = leadFrom; lead <= leadTo; lead++) {
      for (let trail = 0x40; trail <= 0xfe; trail++) {
        if (trail > 0x7e && trail < 0xa1) continue;
        if (lead * 256 + trail > last) continue;
        const ch = decoder.decode(new Uint8Array([lead, trail]));
        if ([...ch].length === 1 && ch !== '\ufffd' && !big5Level.has(ch)) {
          big5Level.set(ch, level);
        }
      }
    }
  }
}

const skip = new Set([
  ...Object.keys(keep.keep),
  ...Object.keys(keep.ambiguous),
  ...overrides.exclude,
]);
const noUpgrade = keep.noUpgrade;
const force = Object.fromEntries(
  Object.entries(overrides.force).filter(([k]) => !k.startsWith('$')),
);

// force 與 skip 不能重疊：同一個字不能既是必轉、又是同形合併字或排除字。
const conflicts = Object.keys(force).filter((s) => skip.has(s));
if (conflicts.length) {
  throw new Error(`must-overrides.json 的 force 與 keep／ambiguous／exclude 重疊：${conflicts.join(' ')}`);
}

const must = {};
const unresolved = [];
const skippedRare = [];
const skippedBig5 = [];

for (let cp = 0x3400; cp <= 0x323af; cp++) {
  const s = String.fromCodePoint(cp);
  if (skip.has(s) || s in force) continue;
  const variants = getTraditionalVariants(cp);
  if (variants.length === 0) continue;
  if (big5Level.has(s)) {
    if (variants.some((t) => t !== s)) skippedBig5.push(`${s}→${variants.filter((t) => t !== s).join('')}`);
    continue;
  }
  const targets = [...new Set(variants.filter((t) => t !== s).map((t) => noUpgrade[t] ?? t))];
  if (targets.length === 0) continue;
  let pick;
  if (targets.length === 1) {
    pick = targets[0];
  } else {
    for (const level of [1, 2]) {
      const at = targets.filter((t) => big5Level.get(t) === level);
      if (at.length === 1) { pick = at[0]; break; }
      if (at.length > 1) break;
    }
  }
  if (pick === undefined) {
    const entry = `${s}→${targets.join('')}`;
    if (targets.some((t) => big5Level.get(t) === 1)) unresolved.push(entry);
    else skippedRare.push(entry);
    continue;
  }
  must[s] = pick;
}

for (const [s, t] of Object.entries(force)) must[s] = t;

if (unresolved.length) {
  console.error('以下字有多個台灣寫法，請在 must-overrides.json 的 force 指定，或列入 keep.json：');
  console.error(unresolved.join(' '));
  process.exit(1);
}

// 必轉表不能鏈結：轉出來的字不能又是必轉字。
for (const [s, t] of Object.entries(must)) {
  if (t in must) throw new Error(`必轉表鏈結：${s}→${t}→${must[t]}`);
  if (t in noUpgrade) throw new Error(`必轉表產生了不升格的異體：${s}→${t}`);
}

const sorted = Object.fromEntries(
  Object.entries(must).sort(([a], [b]) => a.codePointAt(0) - b.codePointAt(0)),
);
const body = Object.entries(sorted).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n');
writeFileSync(new URL('data/must.json', root), `{\n${body}\n}\n`);

console.log(`Unihan ${VERSION}：必轉 ${Object.keys(sorted).length} 字（其中人工指定 ${Object.keys(force).length} 字）`);
if (skippedRare.length) console.log(`候選全是罕用字、無法決定而不收：${skippedRare.join(' ')}`);
if (report) {
  console.log(`Big5 裡也有、因此未列入必轉的字（${skippedBig5.length}）：`);
  console.log(skippedBig5.join(' '));
}
