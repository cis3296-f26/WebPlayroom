import { Container, Graphics, Sprite } from 'pixi.js';
import { LAYOUT, TIMING, FONT_MONO } from './config.js';
import { makeText } from './ui.js';

const fit = (sprite, box) => { sprite.scale.set(Math.min(box / sprite.texture.width, box / sprite.texture.height)); return sprite; };

// HP bars in the LEFT panel only: the dealer's at the top, yours at the bottom. Each segment is one HP.
// The label sits on the outer side of each bar; helmet / handcuff icons sit at the right end of the label row.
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
        const dealer = who === 'dealer';
        const container = new Container();
        container.position.set(0, dealer ? H.dealerY : H.playerY);
        const gfx = new Graphics();
        const labelY = dealer ? -(H.height / 2 + 20) : H.height / 2 + 20;   // dealer: label above the bar, you: below it
        const label = makeText(dealer ? 'DEALER' : 'YOU', { size: 24, font: FONT_MONO, anchor: [0, 0.5] });
        label.position.set(H.cx - H.width / 2, labelY);
        const status = new Container();
        status.position.set(H.cx + H.width / 2, labelY);
        container.addChild(gfx, label, status);
        this.container.addChild(container);
        return { container, gfx, status, max: 0, hp: 0, color: dealer ? H.dealerColor : H.playerColor };
    }

    setHp(who, hp, max) {
        const H = LAYOUT.hud;
        const bar = this.bars[who];
        bar.hp = hp; bar.max = max;
        const segW = (H.width - H.gap * (max - 1)) / max;
        bar.gfx.clear();
        for (let i = 0; i < max; i++) {
            const x = H.cx - H.width / 2 + i * (segW + H.gap);
            bar.gfx.roundRect(x, -H.height / 2, segW, H.height, 7)
                .fill({ color: i < hp ? bar.color : H.emptyColor })
                .stroke({ width: 3, color: 0x000000, alpha: 0.8 });
            if (i < hp) bar.gfx.roundRect(x + 6, -H.height / 2 + 4, segW - 12, 6, 3).fill({ color: 0xffffff, alpha: 0.25 });
        }
    }

    async hit(who, hp, max, amount) {
        const bar = this.bars[who];
        this.setHp(who, hp, max);
        const dealer = who === 'dealer';
        const pop = makeText(amount < 0 ? `${amount}` : `+${amount}`, { size: 48, fill: amount < 0 ? 0xff4d4d : 0x4dff88 });
        pop.position.set(LAYOUT.hud.cx, dealer ? 56 : -56);
        bar.container.addChild(pop);
        const floatUp = this.tweens.to(pop, { y: pop.y + (dealer ? 14 : -14), alpha: 0 }, TIMING.hpShake + 400);
        if (amount < 0) {
            for (const dx of [12, -12, 8, -8, 4, 0]) await this.tweens.to(bar.container, { x: dx }, TIMING.hpShake / 6, (t) => t);
        }
        floatUp.then(() => { if (!pop.destroyed) pop.destroy(); });   // the number keeps floating while the game moves on
    }

    setStatus(who, { helmet, handcuffed }) {
        const bar = this.bars[who];
        bar.status.removeChildren().forEach((c) => c.destroy());
        let n = 0;
        for (const [on, key] of [[helmet, 'icon_helmet'], [handcuffed, 'icon_handcuffs']]) {
            if (!on) continue;
            const s = fit(new Sprite(this.assets.tex(key)), 40);
            s.anchor.set(1, 0.5);
            s.position.set(-n++ * 46, 0);      // icons grow leftwards from the right end of the bar
            bar.status.addChild(s);
        }
    }

    show(v) { this.container.visible = v; }
}
