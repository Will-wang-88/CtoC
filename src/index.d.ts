import type { Convert, Dictionaries } from './core.js';

export type { Ambiguity, ConvertOptions, ConvertResult, Convert, Dictionaries } from './core.js';
export { createConverter } from './core.js';

/** 隨套件附的三份字典。 */
export declare const data: Readonly<Dictionaries>;

/** 簡體轉台灣日常用字。 */
export declare const convert: Convert;
export default convert;
