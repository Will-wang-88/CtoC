// 預設入口：載入隨套件附的三份字典。
import must from '../data/must.json' with { type: 'json' };
import phrases from '../data/phrases.json' with { type: 'json' };
import keep from '../data/keep.json' with { type: 'json' };
import { createConverter } from './core.js';

export { createConverter };
export const data = Object.freeze({ must, phrases, keep });

/**
 * 簡體轉台灣日常用字。
 * @param {string} text
 * @param {{ markAmbiguous?: boolean }} [options]
 */
export const convert = createConverter(data);

export default convert;
