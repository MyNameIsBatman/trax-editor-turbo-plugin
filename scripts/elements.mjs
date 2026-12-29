// The elements of a window's template, and the file it goes to.
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const SIGNS = 'habbo-window-manager-com-traxeditor_module_icons';
const SIGN = 19;

export const element = (tag, name, x, y, width, height, vars = {}, more = {}) => ({ tag, name, x, y, width, height, vars, children: [], ...more });
export const picture = (name, art, x, y, width, height) => element('static_bitmap', name, x, y, width, height, { asset_uri: `art/${art}.png` });
export const sign = (name, x, y) => element('static_bitmap', name, x + 1, y + 1, SIGN, SIGN, { asset_uri: SIGNS });
export const area = (name, x, y, width, height) => element('region', name, x, y, width, height);
export const text = (name, x, y, width, height, style, color, { align = 'none', wrap = false, etching } = {}) =>
    element('text', name, x, y, width, height, { text_style: style, text_color: color, auto_size: align, word_wrap: wrap, ...(etching && { etching_color: etching, etching_position: 'bottom' }) });

export const times = (count, make) => Array.from({ length: count }, (_, index) => make(index)).flat();

export const write = (name, width, height, elements, more = {}) =>
    writeFileSync(path.resolve(import.meta.dirname, `../wwwroot/src/windows/${name}.json`), `${JSON.stringify({ title: 'Trax Editor', template: { name, width, height, elements, ...more } }, null, 1)}\n`);
