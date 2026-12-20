// 簡體轉台灣日常用字的核心。純函式：字典由呼叫端傳入，不讀檔、不依賴 OpenCC。
//
// 轉換順序（對應規格）：
//   1. 詞庫：以「最少切分」選詞，平手時少改合併字者優先，再平手取靠右的較長詞。
//   2. 不在詞裡的字：必轉表有就換。
//   3. 前後文規則（keep.json 的 rules）：例如 數詞＋只＋常見名詞 → 隻、句首或標點後的 并 → 並。
//   4. 同形合併字沒有詞證據：留原字；ambiguous 名單上的回報待查。
//   5. 不升格防護：任何替換若產生 noUpgrade 的異體，換回台灣日常寫法。

const PUNCT = new Set([...'，。！？、；：,.!?;:「」『』（）()《》〈〉【】…—～~“”‘’"\' \t\r\n']);

/**
 * @param {{
 *   must: Record<string, string>,
 *   phrases: Record<string, Record<string, string>>,
 *   keep: {
 *     noUpgrade: Record<string, string>,
 *     keep: Record<string, string[]>,
 *     ambiguous: Record<string, string[]>,
 *     alternates: Record<string, string[]>,
 *     rules?: { char: string, to: string, before: string, start?: boolean, after?: string }[],
 *   },
 * }} data
 */
export function createConverter(data) {
  const must = new Map(Object.entries(data.must).filter(([k]) => !k.startsWith('$')));
  const policy = data.keep;
  const noUpgrade = new Map(Object.entries(policy.noUpgrade ?? {}));
  const ambiguous = new Map(
    Object.entries(policy.ambiguous ?? {}).filter(([k]) => !k.startsWith('$')),
  );
  // 台灣也寫這個字形、詞庫可以選擇保留原字的字：改了要算「改動」。
  const identityOk = new Set([
    ...Object.keys(policy.keep ?? {}),
    ...[...ambiguous].filter(([k, v]) => v.includes(k)).map(([k]) => k),
  ]);

  const trie = buildTrie(data.phrases, identityOk);

  /** @type {Map<string, { to: string, before: Set<string>, start: boolean, after: Set<string> | null }[]>} */
  const rules = new Map();
  for (const rule of policy.rules ?? []) {
    if ([...rule.char].length !== 1 || [...rule.to].length !== 1) {
      throw new Error(`規則的 char 與 to 都必須是單一字：${rule.char} → ${rule.to}`);
    }
    const list = rules.get(rule.char) ?? [];
    list.push({
      to: rule.to,
      before: new Set([...(rule.before ?? '')]),
      start: rule.start === true,
      after: rule.after == null ? null : new Set([...rule.after]),
    });
    rules.set(rule.char, list);
  }

  /**
   * @param {string} text
   * @param {{ markAmbiguous?: boolean }} [options]
   */
  function convert(text, options = {}) {
    if (typeof text !== 'string') throw new TypeError('text 必須是字串');
    const markAmbiguous = options.markAmbiguous !== false;
    const chars = [...text];
    const n = chars.length;

    // 1. 詞庫切分（動態規劃）。cost = [段數, 合併字改動數]。
    const segs = new Int32Array(n + 1).fill(0x7fffffff);
    const changes = new Int32Array(n + 1);
    const prevLen = new Int32Array(n + 1);
    /** @type {(string[] | null)[]} */
    const prevValue = new Array(n + 1).fill(null);
    segs[0] = 0;
    for (let i = 0; i < n; i++) {
      if (segs[i] === 0x7fffffff) continue;
      relax(i, 1, null, 0);
      let node = trie;
      for (let j = i; j < n; j++) {
        node = node.next.get(chars[j]);
        if (!node) break;
        if (node.value) relax(i, j - i + 1, node.value, node.changes);
      }
    }

    function relax(i, len, value, delta) {
      const k = i + len;
      const s = segs[i] + 1;
      const c = changes[i] + delta;
      // 平手時取較長的詞：回溯由右往左，等於靠右的長詞優先。
      if (s < segs[k] || (s === segs[k] && (c < changes[k] || (c === changes[k] && len > prevLen[k])))) {
        segs[k] = s;
        changes[k] = c;
        prevLen[k] = len;
        prevValue[k] = value;
      }
    }

    /** @type {string[]} */
    const out = new Array(n);
    /** @type {boolean[]} */
    const fromPhrase = new Array(n).fill(false);
    for (let k = n; k > 0; ) {
      const len = prevLen[k];
      const value = prevValue[k];
      const start = k - len;
      if (value) {
        for (let t = 0; t < len; t++) {
          out[start + t] = value[t];
          fromPhrase[start + t] = true;
        }
      }
      k = start;
    }

    // 2–4. 不在詞裡的字。
    /** @type {{ index: number, char: string, candidates: string[] }[]} */
    const pending = [];
    for (let i = 0; i < n; i++) {
      if (fromPhrase[i]) continue;
      const ch = chars[i];
      const rule = rules.get(ch)?.find((r) => matches(chars, i, r));
      if (rule) {
        out[i] = rule.to;
        continue;
      }
      const m = must.get(ch);
      if (m !== undefined) {
        out[i] = m;
        continue;
      }
      out[i] = ch;
      if (markAmbiguous && ambiguous.has(ch)) {
        pending.push({ index: i, char: ch, candidates: [...ambiguous.get(ch)] });
      }
    }

    // 5. 不升格防護：只檢查有改動的位置，原文本來就寫的異體不動。
    for (let i = 0; i < n; i++) {
      if (out[i] !== chars[i]) {
        const daily = noUpgrade.get(out[i]);
        if (daily !== undefined) out[i] = daily;
      }
    }

    // 位置以輸出字串的 UTF-16 索引表示。
    const result = out.join('');
    const ambiguousOut = [];
    if (pending.length) {
      let offset = 0;
      let p = 0;
      for (let i = 0; i < n && p < pending.length; i++) {
        if (pending[p].index === i) {
          const { char, candidates } = pending[p++];
          ambiguousOut.push({ start: offset, end: offset + out[i].length, char, candidates });
        }
        offset += out[i].length;
      }
    }
    return { text: result, ambiguous: ambiguousOut };
  }

  return convert;
}

function matches(chars, i, rule) {
  const prev = chars[i - 1];
  if (prev === undefined ? !rule.start : !rule.before.has(prev)) return false;
  if (rule.after === null) return true;
  const next = chars[i + 1];
  return next === undefined || PUNCT.has(next) || rule.after.has(next);
}

// 詞庫以簡體詞為鍵。另外把詞的台灣寫法本身也收進去（輸出等於原文），
// 讓已是繁體的文字一樣能靠詞判斷合併字，例如「面對」不會把 面 標成待查。
// 繁體寫法只用來確認「不用改」，永遠不會造成改動；與簡體鍵相同時以簡體鍵為準。
function buildTrie(phrases, identityOk) {
  const root = { next: new Map(), value: null, changes: 0, own: false };
  const pairs = [];
  for (const [group, entries] of Object.entries(phrases)) {
    if (group.startsWith('$')) continue;
    for (const [key, value] of Object.entries(entries)) {
      const k = [...key];
      const v = [...value];
      if (k.length !== v.length) {
        throw new Error(`詞庫長度不符：${key} → ${value}`);
      }
      if (k.length < 2) throw new Error(`詞庫的詞至少要兩個字：${key}`);
      pairs.push([k, v]);
    }
  }
  for (const [k, v] of pairs) {
    const node = insert(root, k);
    node.value = v;
    node.own = true;
    node.changes = k.reduce((sum, ch, idx) => sum + (identityOk.has(ch) && v[idx] !== ch ? 1 : 0), 0);
  }
  for (const [, v] of pairs) {
    const node = insert(root, v);
    if (!node.own && node.value === null) node.value = v;
  }
  return root;
}

function insert(root, chars) {
  let node = root;
  for (const ch of chars) {
    let child = node.next.get(ch);
    if (!child) {
      child = { next: new Map(), value: null, changes: 0, own: false };
      node.next.set(ch, child);
    }
    node = child;
  }
  return node;
}
