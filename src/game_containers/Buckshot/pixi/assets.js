import { Container, Graphics, ImageSource, Text, Texture } from 'pixi.js';
import { TEXTURES, FONT_MONO } from './config.js';

// ----------------------------------------------------------------------------------------------
//  Loads every image listed in config.TEXTURES.
//
//  WHERE TO PUT YOUR IMAGES:  src/game_containers/Buckshot/images/   (same names/sub-folders as in config.js)
//  Vite turns every file in that folder into a URL for us (import.meta.glob), so this keeps working with any
//  `base` path (e.g. /WebPlayroom/), in dev and in the production build. The extension can be .png .webp .jpg or .jpeg.
//
//  (Fallback: if a file is not in that folder we also look in  public/buckshot/<same path>.)
//  A file that is found nowhere becomes a labelled placeholder, so the game never breaks.
// ----------------------------------------------------------------------------------------------

const stem = (p) => p.replace(/\.[^/.]+$/, '');

// '../images/items/beer.png' -> 'images/items/beer'
const BUNDLED = new Map(
    Object.entries(import.meta.glob('../images/**/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }))
        .map(([path, url]) => [stem(path.replace(/^\.\.\//, '')), url]),
);

const PUBLIC_BASE = `${import.meta.env?.BASE_URL ?? '/'}buckshot/`;

export class Assets {
    constructor(app) {
        this.app = app;
        this.textures = new Map();
        this.missing = [];
    }

    tex(key) {
        const t = this.textures.get(key);
        if (!t) throw new Error(`[Assets] unknown texture key "${key}" (add it to TEXTURES in config.js)`);
        return t;
    }

    // Scale that fits texture `key` inside its `fit` box from config.js (1 when no box is configured).
    fitScale(key) {
        const box = TEXTURES[key]?.fit;
        const t = this.textures.get(key);
        if (!box || !t) return 1;
        return Math.min(box[0] / t.width, box[1] / t.height);
    }

    async load(onProgress = () => {}) {
        const entries = Object.entries(TEXTURES);
        let done = 0;
        await Promise.all(entries.map(async ([key, def]) => {
            let texture = await this.#tryLoad(def.src);
            if (!texture) { this.missing.push(key); texture = this.#placeholder(def); }
            this.textures.set(key, texture);
            onProgress(++done / entries.length);
        }));
        if (this.missing.length) {
            console.warn(
                `[Buckshot] ${this.missing.length} of ${entries.length} images were not found and are shown as placeholders:\n  ${this.missing.join(', ')}\n` +
                `Put them in  src/game_containers/Buckshot/images/  (e.g. images/dealer.png) or in  public/buckshot/images/ .`,
            );
        }
    }

    async #tryLoad(src) {
        const candidates = [BUNDLED.get(stem(src)), `${PUBLIC_BASE}${src}`].filter(Boolean);
        for (const url of candidates) {
            try {
                const res = await fetch(url);
                // dev servers answer unknown URLs with index.html (HTTP 200!), so check the content type, not just res.ok
                if (!res.ok || !(res.headers.get('content-type') || '').startsWith('image/')) continue;
                const bitmap = await createImageBitmap(await res.blob());
                // mipmaps keep big images crisp when they are drawn smaller than their pixel size
                const source = new ImageSource({ resource: bitmap, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' });
                return new Texture({ source });
            } catch { /* try the next location */ }
        }
        return null;
    }

    #placeholder({ size: [w, h], color, label }) {
        const c = new Container();
        c.addChild(new Graphics().roundRect(0, 0, w, h, 10).fill({ color }).stroke({ width: 3, color: 0xffffff, alpha: 0.55 }));
        const t = new Text({
            text: label,
            style: { fontFamily: FONT_MONO, fontSize: Math.max(11, Math.min(22, Math.floor(w / 9))), fill: 0xffffff, align: 'center', wordWrap: true, wordWrapWidth: w - 10, stroke: { color: 0x000000, width: 3 } },
        });
        t.anchor.set(0.5);
        t.position.set(w / 2, h / 2);
        c.addChild(t);
        const texture = this.app.renderer.generateTexture({ target: c, resolution: 1 });
        c.destroy({ children: true });
        return texture;
    }

    destroy() { this.textures.forEach((t) => t.destroy(true)); this.textures.clear(); }
}
