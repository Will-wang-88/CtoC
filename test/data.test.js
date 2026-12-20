// 三份字典彼此一致。改字典時跑這份測試，就不必再回頭看產生腳本。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data } from '../src/index.js';

const { must, phrases, keep } = data;
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('$')));
const noUpgrade = strip(keep.noUpgrade);
const keepList = strip(keep.keep);
const ambiguous = strip(keep.ambiguous);
const alternates = strip(keep.alternates);
const one = (s) => [...s].length === 1;

test('must.json：一字對一字、不鏈結、不產生不升格的異體', () => {
  for (const [s, t] of Object.entries(must)) {
    assert.ok(one(s) && one(t), `${s}→${t}`);
    assert.notEqual(s, t);
    assert.ok(!(t in must), `鏈結：${s}→${t}→${must[t]}`);
    assert.ok(!(t in noUpgrade), `升格：${s}→${t}`);
  }
});

test('must.json 不收同形合併字與靜默保留字', () => {
  for (const ch of [...Object.keys(keepList), ...Object.keys(ambiguous)]) {
    assert.ok(!(ch in must), `${ch} 同時在 must 與 keep/ambiguous`);
  }
});

test('keep.json：三份名單互不重疊，alternates 都是必轉字', () => {
  for (const ch of Object.keys(keepList)) assert.ok(!(ch in ambiguous), ch);
  for (const ch of Object.keys(alternates)) {
    assert.ok(ch in must, `alternates 的 ${ch} 不在 must.json`);
    assert.ok(!(ch in keepList) && !(ch in ambiguous), ch);
  }
});

test('keep.json：候選字與例外寫法不含不升格的異體', () => {
  const lists = [...Object.values(keepList), ...Object.values(ambiguous), ...Object.values(alternates)];
  for (const list of lists) for (const ch of list) assert.ok(!(ch in noUpgrade), ch);
  for (const [variant, daily] of Object.entries(noUpgrade)) {
    assert.ok(one(variant) && one(daily) && variant !== daily, variant);
  }
});

function allowed(ch) {
  if (ch in ambiguous) return new Set(ambiguous[ch]);
  if (ch in keepList) return new Set([ch, ...keepList[ch]]);
  if (ch in alternates) return new Set([must[ch], ...alternates[ch]]);
  if (ch in must) return new Set([must[ch]]);
  return new Set([ch]);
}
const sensitive = (ch) => ch in ambiguous || ch in keepList || ch in alternates;

test('phrases.json：每個位置都是允許的寫法', () => {
  const errors = [];
  for (const [group, entries] of Object.entries(strip(phrases))) {
    for (const [key, value] of Object.entries(entries)) {
      const k = [...key];
      const v = [...value];
      if (k.length !== v.length) { errors.push(`${key}→${value} 長度不符`); continue; }
      if (k.length < 2) errors.push(`${key} 太短`);
      if (!k.some(sensitive)) errors.push(`${key} 不含合併字`);
      if (!k.includes(group)) errors.push(`${key} 不含分組字 ${group}`);
      k.forEach((ch, i) => {
        if (!allowed(ch).has(v[i])) errors.push(`${key}→${value}：${ch}→${v[i]} 不允許`);
        if (v[i] in noUpgrade && v[i] !== ch) errors.push(`${key}→${value}：產生 ${v[i]}`);
      });
    }
  }
  assert.deepEqual(errors, []);
});

test('phrases.json：同一個詞不重複出現在兩組', () => {
  const seen = new Map();
  const dup = [];
  for (const [group, entries] of Object.entries(strip(phrases))) {
    for (const key of Object.keys(entries)) {
      if (seen.has(key)) dup.push(`${key}（${seen.get(key)}、${group}）`);
      seen.set(key, group);
    }
  }
  assert.deepEqual(dup, []);
});

test('keep.json 的 rules：只換合併字，換成的字是它允許的寫法', () => {
  assert.ok(Array.isArray(keep.rules) && keep.rules.length > 0);
  for (const rule of keep.rules) {
    assert.ok(one(rule.char) && one(rule.to), `${rule.char}→${rule.to}`);
    assert.ok(rule.char in ambiguous || rule.char in keepList, `${rule.char} 不是合併字`);
    assert.ok(allowed(rule.char).has(rule.to), `${rule.char}→${rule.to} 不允許`);
    assert.ok(!(rule.to in noUpgrade), `${rule.char}→${rule.to} 是不升格的異體`);
    assert.equal(typeof rule.before, 'string');
    assert.ok(rule.before.length > 0 || rule.start === true, `${rule.char} 規則沒有前文條件`);
    assert.ok(rule.after === undefined || typeof rule.after === 'string');
    assert.ok(rule.start === undefined || typeof rule.start === 'boolean');
  }
});
