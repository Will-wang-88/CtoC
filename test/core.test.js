import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, createConverter, data } from '../src/index.js';

test('markAmbiguous: false 時原樣留下、不回報', () => {
  const marked = convert('一碗面');
  const plain = convert('一碗面', { markAmbiguous: false });
  assert.equal(plain.text, marked.text);
  assert.deepEqual(plain.ambiguous, []);
});

test('待查位置以輸出字串的 UTF-16 索引計算（含擴充區字）', () => {
  const input = '𠀀一碗面𠀀发';
  const { text, ambiguous } = convert(input);
  assert.equal(text, input);
  assert.deepEqual(
    ambiguous.map(({ start, end, char }) => [start, end, char, text.slice(start, end)]),
    [
      [4, 5, '面', '面'],
      [7, 8, '发', '发'],
    ],
  );
});

test('不改標點、全形半形、英文、網址、程式碼', () => {
  const input = 'Hello, world! https://example.com/a?b=1 `const x = 1;` ＡＢＣ１２３ ,.;:!? （）';
  assert.equal(convert(input).text, input);
});

test('空字串與非字串', () => {
  assert.deepEqual(convert(''), { text: '', ambiguous: [] });
  assert.throws(() => convert(null), TypeError);
});

test('量詞：數詞／指示詞＋只＋名詞 → 隻；只有、只是、只好 不動', () => {
  const cases = [
    ['一只猫', '一隻貓'],
    ['两只老虎', '兩隻老虎'],
    ['那只猫在睡觉', '那隻貓在睡覺'],
    ['买了三只。', '買了三隻。'],
    ['好几只小狗', '好幾隻小狗'],
    ['这只是开始', '這只是開始'],
    ['我只有一个', '我只有一個'],
    ['只好放弃', '只好放棄'],
    ['唯一只有他', '唯一只有他'],
    ['统一只能这样', '統一只能這樣'],
  ];
  for (const [input, expected] of cases) assert.equal(convert(input).text, expected, input);
});

test('切分：同分時少改合併字、再取靠右的長詞', () => {
  const cases = [
    ['皇后来了', '皇后來了'],
    ['他带头发展经济', '他帶頭發展經濟'],
    ['最后面条都凉了', '最後麵條都涼了'],
    ['面积一万平方公里', '面積一萬平方公里'],
    ['大家举手表决', '大家舉手表決'],
    ['这里面有问题', '這裡面有問題'],
    ['放松下来', '放鬆下來'],
  ];
  for (const [input, expected] of cases) {
    const r = convert(input);
    assert.equal(r.text, expected, input);
    assert.deepEqual(r.ambiguous, [], input);
  }
});

test('不升格防護：詞庫或必轉表產生的異體換回台灣日常寫法', () => {
  const custom = createConverter({
    must: { 为: '爲' },
    phrases: { 台: { 台北: '臺北' } },
    keep: {
      noUpgrade: { 臺: '台', 爲: '為' },
      keep: { 台: ['臺'] },
      ambiguous: {},
      alternates: {},
    },
  });
  assert.equal(custom('台北为什么').text, '台北為什么');
  assert.equal(custom('臺北').text, '臺北', '原文本來就寫的異體不動');
});

test('createConverter 可用自訂字典，不依賴內建資料', () => {
  const custom = createConverter({
    must: { 门: '門' },
    phrases: { 后: { 后门: '後門' } },
    keep: { noUpgrade: {}, keep: {}, ambiguous: { 后: ['後', '后'] }, alternates: {} },
  });
  assert.deepEqual(custom('后门'), { text: '後門', ambiguous: [] });
  assert.deepEqual(custom('后'), {
    text: '后',
    ambiguous: [{ start: 0, end: 1, char: '后', candidates: ['後', '后'] }],
  });
});

test('內建字典可讀取', () => {
  assert.equal(data.must['国'], '國');
  assert.ok(data.phrases['后']['以后']);
  assert.ok(Object.isFrozen(data));
});
