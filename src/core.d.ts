export interface Ambiguity {
  /** 在輸出 text 中的起點（UTF-16 索引）。 */
  start: number;
  /** 在輸出 text 中的終點（不含）。 */
  end: number;
  /** 原文的字，輸出中原樣保留。 */
  char: string;
  /** 可能的台灣寫法，依常見度排列，僅供參考。 */
  candidates: string[];
}

export interface ConvertOptions {
  /** 預設 true：沒把握的合併字回報在 ambiguous。關掉時原樣留下、不回報。 */
  markAmbiguous?: boolean;
}

export interface ConvertResult {
  text: string;
  ambiguous: Ambiguity[];
}

export interface Dictionaries {
  /** 簡體專用字 → 唯一繁體。 */
  must: Record<string, string>;
  /** 依合併字分組的高把握詞：{ 合併字: { 簡體詞: 台灣寫法 } }。 */
  phrases: Record<string, Record<string, string>>;
  keep: {
    /** 不升格：異體 → 台灣日常寫法。 */
    noUpgrade: Record<string, string>;
    /** 同形合併字，單字不動；陣列是只在詞庫中允許的其他寫法。 */
    keep: Record<string, string[]>;
    /** 同形合併字，單字不動且回報待查；陣列是候選字。 */
    ambiguous: Record<string, string[]>;
    /** 必轉字在詞庫中允許的例外寫法。 */
    alternates: Record<string, string[]>;
    /**
     * 前後文規則，只用在沒有詞證據的單字：前一字在 before 裡（start 為 true 時文字開頭也算），
     * 且 after 省略、或後一字在 after 裡、或後一字是標點／句尾，就把 char 換成 to。
     */
    rules?: { char: string; to: string; before: string; start?: boolean; after?: string }[];
  };
}

export type Convert = (text: string, options?: ConvertOptions) => ConvertResult;

export function createConverter(data: Dictionaries): Convert;
