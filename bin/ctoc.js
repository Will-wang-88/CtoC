#!/usr/bin/env node
// 用法：ctoc [--json] [--no-mark] [文字…]
// 沒給文字時讀標準輸入。轉換結果寫到標準輸出；待查的合併字列在標準錯誤。
// 字典用 fs 讀，不走 JSON import：Node 20 對 JSON 模組會印實驗功能警告。
import { readFileSync } from 'node:fs';
import { createConverter } from '../src/core.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const convert = createConverter({ must: load('must'), phrases: load('phrases'), keep: load('keep') });

const args = process.argv.slice(2);
const json = args.includes('--json');
const markAmbiguous = !args.includes('--no-mark');
const words = args.filter((a) => !a.startsWith('--'));

if (args.includes('--help') || args.includes('-h')) {
  process.stdout.write('用法：ctoc [--json] [--no-mark] [文字…]\n沒給文字時讀標準輸入。\n');
  process.exit(0);
}

const input = words.length ? words.join(' ') : await readStdin();
const result = convert(input, { markAmbiguous });

if (json) {
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
} else {
  process.stdout.write(result.text.endsWith('\n') || !words.length ? result.text : `${result.text}\n`);
  // 行號逐段累加，長文件也只掃一遍。
  let line = 1;
  let scanned = 0;
  for (const { start, char, candidates } of result.ambiguous) {
    for (let i = result.text.indexOf('\n', scanned); i !== -1 && i < start; i = result.text.indexOf('\n', i + 1)) line++;
    scanned = start;
    process.stderr.write(`待查 第${line}行 ${char}→${candidates.join('/')}?\n`);
  }
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}
