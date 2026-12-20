#!/usr/bin/env node
// 用法：ctoc [--json] [--no-mark] [文字…]
// 沒給文字時讀標準輸入。轉換結果寫到標準輸出；待查的合併字列在標準錯誤。
import { convert } from '../src/index.js';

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
  for (const { start, char, candidates } of result.ambiguous) {
    const line = result.text.slice(0, start).split('\n').length;
    process.stderr.write(`待查 第${line}行 ${char}→${candidates.join('/')}?\n`);
  }
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}
