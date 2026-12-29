import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;

    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);

    return c >>> 0;
});
const crc = bytes => (bytes.reduce((c, byte) => crcTable[(c ^ byte) & 0xff] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
const chunk = (type, data) => {
    const body = Buffer.concat([ Buffer.from(type), data ]);
    const out = Buffer.alloc(body.length + 8);

    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);

    return out;
};

/** A picture drawn pixel by pixel; colours are `#rrggbb` or `#rrggbbaa`. */
export class Picture {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.data = Buffer.alloc(width * height * 4);
    }

    set(x, y, color) {
        if ((x < 0) || (y < 0) || (x >= this.width) || (y >= this.height)) return;

        this.data.writeUInt32BE(parseInt(color.slice(1).padEnd(8, 'f'), 16), ((y * this.width) + x) * 4);
    }

    rect(x, y, width, height, color) {
        for (let j = y; j < y + height; j++) {
            for (let i = x; i < x + width; i++) this.set(i, j, color);
        }
    }

    /** `radius` a number, or one for the top corners and one for the bottom. `color` may be `(x, y) => color`. */
    round(x, y, width, height, radius, color) {
        const [ top, bottom ] = [ radius ].flat().length === 2 ? radius : [ radius, radius ];

        for (let j = 0; j < height; j++) {
            for (let i = 0; i < width; i++) {
                const r = (j < height / 2) ? top : bottom;
                const dx = Math.max(r - i - 0.5, i + 0.5 - (width - r), 0);
                const dy = Math.max(r - j - 0.5, j + 0.5 - (height - r), 0);

                if ((dx * dx) + (dy * dy) <= r * r) this.set(x + i, y + j, (typeof color === 'function') ? color(x + i, y + j) : color);
            }
        }
    }

    /** Rows of characters, each a colour of `palette`; any other is left as it is. */
    glyph(x, y, rows, palette) {
        rows.forEach((row, j) => [ ...row ].forEach((char, i) => palette[char] && this.set(x + i, y + j, palette[char])));
    }

    png() {
        const header = Buffer.alloc(13);
        const lines = Buffer.alloc((this.width * 4 + 1) * this.height);

        header.writeUInt32BE(this.width, 0);
        header.writeUInt32BE(this.height, 4);
        header.set([ 8, 6, 0, 0, 0 ], 8);

        for (let y = 0; y < this.height; y++) this.data.copy(lines, (y * (this.width * 4 + 1)) + 1, y * this.width * 4, (y + 1) * this.width * 4);

        return Buffer.concat([ Buffer.from([ 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a ]), chunk('IHDR', header), chunk('IDAT', deflateSync(lines, { level: 9 })), chunk('IEND', Buffer.alloc(0)) ]);
    }
}
