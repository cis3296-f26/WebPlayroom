import { Container, Graphics, Sprite } from 'pixi.js';
import { LAYOUT, TIMING, FONT_MONO } from './config.js';
import { makeText } from './ui.js';

const fit = (sprite, box) => { sprite.scale.set(Math.min(box / sprite.texture.width, box / sprite.texture.height)); return sprite; };

// Always-on-screen HP bars: dealer's across the TOP, yours across the BOTTOM. Each segment is one HP.
// Helmet / handcuff icons sit at the right end of each bar.
export class Hud {
    constructor(assets, tweens) {
        this.assets = assets;
        this.tweens = tweens;
        this.container = new Container();
        this.bars = {};
        for (const who of ['dealer', 'player']) this.bars[who] = this.#buildBar(who);
    }

    #buildBar(who) {
        const H = LAYOUT.hud;
        const container = new Container();
        const y = who === 'dealer' ? H.dealerY : H.playerY;
        container.position.set(0, y);
        const gfx = new Graphics();
        const label = makeText(who === 'dealer' ? 'DEALER' : 'YOU', { size: 30, font: FONT_MONO, anchor: [1, 0.5] });
        label.position.set(H.cx - H.width / 2 - 20, 0);
        const status = new Container();
        status.position.set(H.cx + H.width / 2 + 24, 0);
        container.addChild(gfx, label, status);
        this.container.addChild(container);
        return { container, gfx, status, max: 0, hp: 0, color: who === 'dealer' ? H.dealerColor : H.playerColor };
    }

    setHp(who, hp, max) {
        const H = LAYOUT.hud;
        const bar = this.bars[who];
        bar.hp = hp; bar.max = max;
        const segW = (H.width - H.gap * (max - 1)) / max;
        bar.gfx.clear();
        for (let i = 0; i < max; i++) {
            const x = H.cx - H.width / 2 + i * (segW + H.gap);
            bar.gfx.roundRect(x, -H.height / 2, segW, H.height, 8)
                .fill({ color: i < hp ? bar.color : H.emptyColor })
                .stroke({ width: 3, color: 0x000000, alpha: 0.8 });
            if (i < hp) bar.gfx.roundRect(x + 6, -H.height / 2 + 4, segW - 12, 7, 3).fill({ color: 0xffffff, alpha: 0.25 });
        }
    }

    async hit(who, hp, max, amount) {
        const bar = this.bars[who];
        this.setHp(who, hp, max);
        const pop = makeText(amount < 0 ? `${amount}` : `+${amount}`, { size: 56, fill: amount < 0 ? 0xff4d4d : 0x4dff88 });
        pop.position.set(LAYOUT.hud.cx, who === 'dealer' ? 70 : -70);
        bar.container.addChild(pop);
        const floatUp = this.tweens.to(pop, { y: pop.y + (who === 'dealer' ? 20 : -20), alpha: 0 }, TIMING.hpShake + 400);
        if (amount < 0) {
            for (const dx of [14, -14, 10, -10, 5, 0]) await this.tweens.to(bar.container, { x: dx }, TIMING.hpShake / 6, (t) => t);
        }
        await floatUp;
        pop.destroy();
    }

    setStatus(who, { helmet, handcuffed }) {
        const bar = this.bars[who];
        bar.status.removeChildren().forEach((c) => c.destroy());
        let n = 0;
        for (const [on, key] of [[helmet, 'icon_helmet'], [handcuffed, 'icon_handcuffs']]) {
            if (!on) continue;
            const s = fit(new Sprite(this.assets.tex(key)), 50);
            s.anchor.set(0, 0.5);
            s.position.set(n++ * 60, 0);
            bar.status.addChild(s);
        }
    }

    show(v) { this.container.visible = v; }
}
