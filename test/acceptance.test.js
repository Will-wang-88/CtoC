// 規格的驗收表：做過的替換要讓台灣讀者覺得可接受。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert } from '../src/index.js';

test('驗收句', () => {
  const { text, ambiguous } = convert('台積電在台灣大學發表，以后再看面条和皇后。');
  assert.equal(text, '台積電在台灣大學發表，以後再看麵條和皇后。');
  assert.deepEqual(ambiguous, []);
});

test('驗收句（全簡體輸入）', () => {
  assert.equal(
    convert('台积电在台湾大学发表，以后再看面条和皇后。').text,
    '台積電在台灣大學發表，以後再看麵條和皇后。',
  );
});

// [輸入, 輸出, 原因]
const table = [
  ['台積電', '台積電', '不升格'],
  ['台积电', '台積電', '不升格'],
  ['台湾大学', '台灣大學', '只轉專用字'],
  ['台风来了', '颱風來了', '詞彙例外'],
  ['舞台', '舞台', '台 不動'],
  ['电台、月台、阳台、台北', '電台、月台、陽台、台北', '台 不動'],
  ['软件', '軟件', '不改用詞'],
  ['视频', '視頻', '不改用詞'],
  ['项目', '項目', '不改用詞'],
  ['以后见', '以後見', '詞命中'],
  ['皇后', '皇后', '合併字無證據不轉'],
  ['面条', '麵條', '詞命中'],
  ['面子', '面子', '不轉'],
  ['这里 / 公里', '這裡 / 公里', '只轉有詞的'],
  ['只有 / 一只猫', '只有 / 一隻貓', '詞與量詞分開'],
  ['干净 / 干部 / 干涉', '乾淨 / 幹部 / 干涉', '三個 干 各走各的'],
  ['关系 / 系统', '關係 / 系統', '系 只在詞裡變 係'],
  ['头发 / 发展', '頭髮 / 發展', '不一律轉成 發'],
  ['历史 / 日历', '歷史 / 日曆', '不一律轉成 歷'],
  ['中国人', '中國人', '必轉'],
  ['群峰、岳飞、吃饭、床', '群峰、岳飛、吃飯、床', '異體不升格'],
];

for (const [input, expected, why] of table) {
  test(`${input} → ${expected}（${why}）`, () => {
    const { text, ambiguous } = convert(input);
    assert.equal(text, expected);
    assert.deepEqual(ambiguous, [], '有詞證據或不是合併字，不應標待查');
  });
}

test('一碗面：單字不猜，標 面→麵?', () => {
  const { text, ambiguous } = convert('一碗面');
  assert.equal(text, '一碗面');
  assert.deepEqual(ambiguous, [{ start: 2, end: 3, char: '面', candidates: ['面', '麵'] }]);
});

test('发 在詞庫外不猜 發 或 髮', () => {
  const { text, ambiguous } = convert('发');
  assert.equal(text, '发');
  assert.deepEqual(ambiguous, [{ start: 0, end: 1, char: '发', candidates: ['發', '髮'] }]);
});

test('必轉字（規格列舉）', () => {
  const pairs = '国國东東门門书書语語学學时時这這个個车車长長马馬鱼魚龙龍风風湾灣电電积積着著为為线線启啟卫衛';
  for (let i = 0; i < pairs.length; i += 2) {
    assert.equal(convert(pairs[i]).text, pairs[i + 1], `${pairs[i]} 應轉成 ${pairs[i + 1]}`);
  }
});

test('永不升格：簡體輸入不會產生 臺 羣 峯 牀 爲 綫 啓 喫 纔 嶽 巖 竈 裏 衞', () => {
  const input = '台湾 群众 山峰 起床 因为 路线 启动 吃饭 刚才 岳父 岩石 灶台 这里 卫生';
  const { text } = convert(input);
  assert.equal(text, '台灣 群眾 山峰 起床 因為 路線 啟動 吃飯 剛才 岳父 岩石 灶台 這裡 衛生');
  assert.doesNotMatch(text, /[臺羣峯牀爲綫啓喫纔嶽巖竈裏衞]/);
});

test('再跑一次結果不變', () => {
  for (const [input] of table) {
    const once = convert(input).text;
    assert.equal(convert(once).text, once, input);
  }
});
