import { Container, Graphics, Rectangle, Sprite, Text } from 'pixi.js';
import { W, H, LAYOUT, TIMING, ITEM_BOX, FONT_MONO } from './config.js';
import { ease } from './tween.js';
import { Hud } from './Hud.js';
import { Toast, Tooltip, makeButton, makeText } from './ui.js';

const fit = (sprite, box) => { const s = Math.min(box / sprite.texture.width, box / sprite.texture.height); sprite.scale.set(s); return s; };
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const SC = LAYOUT.scene;

// ----------------------------------------------------------------------------------------------
//  Stage = everything you SEE. It never talks to the game rules; the Director calls its methods.
//
//    this.world  : the SCENE (right 2/3): dealer, table, shotgun, hands, briefcase, effects
//    this.top    : the TOP-DOWN PANEL (left 1/3): items, shotgun, aim buttons, notes
//    this.hud    : HP bars
//
//  Every item exists twice (one sprite in each view) and both are clickable. All motion is sprites + tweens (no video).
// ----------------------------------------------------------------------------------------------
export class Stage {
    constructor({ app, assets, tweens }) {
        this.app = app;
        this.assets = assets;
        this.tweens = tweens;
        this.handlers = {};          // set by the Director: onItemTap, onShotgunTap, onAim, onPutDown, onPickCancel
        this.time = 0;
        this.bobbers = [];
        this.items = new Map();      // uid -> { uid, owner, desc, slot, scene, top }
        this.slots = {};
        for (const who of ['player', 'dealer']) this.slots[who] = LAYOUT.slots[who].map((p, i) => ({ ...p, owner: who, index: i, uid: null }));
        this.status = { player: { helmet: false, handcuffed: false }, dealer: { helmet: false, handcuffed: false } };
        this.pick = null;
        this.noteLines = [];
        this.gunHeld = null;

        this.world = new Container();
        this.top = new Container();
        this.hud = new Hud(assets, tweens);
        this.overlay = new Container();
        this.tooltip = new Tooltip(tweens, { w: W, h: H });
        this.toastBox = new Toast(tweens, SC.x + SC.w / 2, 190);
        this.flashRect = new Graphics().rect(0, 0, W, H).fill(0xffffff);
        this.flashRect.alpha = 0; this.flashRect.eventMode = 'none';
        this.fadeRect = new Graphics().rect(0, 0, W, H).fill(0x000000);
        this.fadeRect.alpha = 0; this.fadeRect.eventMode = 'none';
        this.screenLayer = new Container();
        this.debugLayer = new Container();
        this.debugLayer.visible = false;

        app.stage.addChild(this.world, this.top, this.hud.container, this.overlay, this.tooltip.container, this.toastBox.container, this.flashRect, this.fadeRect, this.screenLayer, this.debugLayer);

        this.#buildWorld();
        this.#buildTop();
        this.#buildOverlay();
        this.#buildDebug();
        app.ticker.add(this.#update, this);
    }

    // ================================================================= building
    #buildWorld() {
        const A = this.assets;
        this.sceneBg = new Sprite(A.tex('bg_scene'));
        this.sceneBg.position.set(SC.x, 0); this.sceneBg.width = SC.w; this.sceneBg.height = H;

        this.dealerNode = new Container();
        this.dealerBody = this.#bobSprite(A.tex('dealer'), 6, 0.0016, 0);
        this.dealerHelmet = new Sprite(A.tex('dealer_helmet'));
        this.dealerHelmet.anchor.set(0.5);
        this.dealerHelmet.visible = false;
        this.dealerNode.addChild(this.dealerBody, this.dealerHelmet);

        this.hole = new Sprite(A.tex('table_hole'));
        this.hole.anchor.set(0.5); this.hole.position.set(SC.hole.x, SC.hole.y); this.hole.scale.set(0);

        this.sceneItems = new Container();
        this.sceneItems.sortableChildren = true;

        this.gun = new Sprite(A.tex('shotgun'));
        this.gun.anchor.set(0.5);

        this.hands = {};
        for (const who of ['player', 'dealer']) {
            const prefix = who === 'player' ? 'hand' : 'dealer_hand';
            const c = new Container();
            const sprite = new Sprite(A.tex(`${prefix}_open`));
            sprite.anchor.set(0.5);
            c.addChild(sprite);
            this.hands[who] = { container: c, sprite, open: A.tex(`${prefix}_open`), grab: A.tex(`${prefix}_grab`) };
        }

        this.briefcase = new Container();
        this.caseSprite = new Sprite(A.tex('briefcase_closed'));
        this.caseSprite.anchor.set(0.5);
        this.briefcase.addChild(this.caseSprite);
        this.shackleLayer = new Container();
        this.fx = new Container();

        this.world.addChild(this.sceneBg, this.dealerNode, this.hole, this.sceneItems, this.gun, this.hands.dealer.container, this.hands.player.container, this.briefcase, this.shackleLayer, this.fx);
    }

    #buildTop() {
        const A = this.assets;
        const T = LAYOUT.top;
        this.topBg = new Sprite(A.tex('bg_topdown'));
        this.topBg.width = T.w; this.topBg.height = H;

        // faint squares so empty slots are visible
        this.slotHints = new Graphics();
        for (const who of ['player', 'dealer']) {
            for (const s of this.slots[who]) {
                const half = (ITEM_BOX * s.top.scale) / 2;
                this.slotHints.roundRect(s.top.x - half, s.top.y - half, half * 2, half * 2, 10).stroke({ width: 2, color: 0xffffff, alpha: 0.12 });
            }
        }
        this.topItems = new Container();
        this.topItems.sortableChildren = true;

        this.topGun = new Sprite(A.tex('shotgun'));
        this.topGun.anchor.set(0.5);
        this.topGun.position.set(T.gun.x, T.gun.y);
        this.topGun.scale.set(T.gun.scale);
        this.topGun.on('pointerover', () => { if (this.shotgunEnabled) this.topGun.tint = 0xfff2b0; });
        this.topGun.on('pointerout', () => { this.topGun.tint = 0xffffff; });
        this.topGun.on('pointertap', () => { if (this.shotgunEnabled) this.handlers.onShotgunTap?.(); });
        this.setShotgunEnabled(false);

        this.turnText = makeText('', { size: 40, font: FONT_MONO });
        this.turnText.position.set(T.header.x, T.header.y);

        // NOTES: a running log of what has happened (and what you have learned about the shells)
        const N = T.notes;
        this.notes = new Container();
        this.notes.position.set(N.x, N.y);
        this.notes.addChild(new Graphics().roundRect(0, 0, N.w, N.h, 12).fill({ color: 0x0c0f0d, alpha: 0.85 }).stroke({ width: 3, color: 0x6b5a3a }));
        const title = makeText('NOTES', { size: 22, font: FONT_MONO, anchor: [0, 0], fill: 0xd8b86a, stroke: false });
        title.position.set(14, 8);
        this.notesText = new Text({ text: '', style: { fontFamily: FONT_MONO, fontSize: N.size, fill: 0xe8e4d4, lineHeight: N.size + 6, wordWrap: true, wordWrapWidth: N.w - 28 } });
        this.notesText.position.set(14, 36);
        this.notes.addChild(title, this.notesText);

        this.top.addChild(this.topBg, this.slotHints, this.topItems, this.topGun, this.turnText, this.notes);
    }

    #buildOverlay() {
        const T = LAYOUT.top;
        this.shellRow = new Container();

        // aiming UI
        this.aim = new Container();
        this.aim.visible = false;
        const hit = new Graphics().rect(0, 0, SC.dealerHit.w, SC.dealerHit.h).fill({ color: 0xffffff, alpha: 0.001 });
        hit.position.set(SC.dealerHit.x, SC.dealerHit.y);
        hit.eventMode = 'static'; hit.cursor = 'crosshair';
        this.btnDealer = makeButton('SHOOT DEALER', { w: T.aim.w, h: 70, size: 24, onTap: () => this.handlers.onAim?.('dealer') });
        this.btnSelf = makeButton('SHOOT SELF', { w: T.aim.w, h: 70, size: 24, onTap: () => this.handlers.onAim?.('player') });
        const down = makeButton('PUT DOWN', { w: T.aim.w, h: 70, size: 24, onTap: () => this.handlers.onPutDown?.() });
        [this.btnDealer, this.btnSelf, down].forEach((b, i) => b.position.set(T.aim.xs[i], T.aim.y));
        hit.on('pointerover', () => this.btnDealer.scale.set(1.08));
        hit.on('pointerout', () => this.btnDealer.scale.set(1));
        hit.on('pointertap', () => this.handlers.onAim?.('dealer'));
        this.aim.addChild(hit, this.btnDealer, this.btnSelf, down);

        // item pick prompt (Adrenaline / Duplicator)
        this.pickPrompt = new Container();
        this.pickPrompt.visible = false;
        this.pickText = makeText('', { size: 30, font: FONT_MONO, wrap: 600 });
        this.pickText.position.set(T.header.x, T.header.y);
        const cancel = makeButton('CANCEL', { w: T.aim.w, h: 70, size: 24, onTap: () => this.handlers.onPickCancel?.() });
        cancel.position.set(T.aim.xs[1], T.aim.y);
        this.pickPrompt.addChild(this.pickText, cancel);

        this.overlay.addChild(this.shellRow, this.aim, this.pickPrompt);
    }

    #buildDebug() {
        this.debugGfx = new Graphics();
        for (const who of ['player', 'dealer']) {
            for (const s of this.slots[who]) {
                for (const view of ['scene', 'top']) {
                    const half = (ITEM_BOX * s[view].scale) / 2;
                    this.debugGfx.rect(s[view].x - half, s[view].y - half, half * 2, half * 2).stroke({ width: 2, color: who === 'player' ? 0x00ff88 : 0xff8800 });
                }
            }
        }
        const d = SC.dealerHit;
        this.debugGfx.rect(d.x, d.y, d.w, d.h).stroke({ width: 2, color: 0xff00ff });
        LAYOUT.shackles.forEach((s) => this.debugGfx.circle(s.x, s.y, 70).stroke({ width: 2, color: 0x00aaff }));
        this.debugGfx.rect(LAYOUT.top.notes.x, LAYOUT.top.notes.y, LAYOUT.top.notes.w, LAYOUT.top.notes.h).stroke({ width: 2, color: 0xffff00 });
        this.debugText = makeText('', { size: 18, font: FONT_MONO, anchor: [0, 0], align: 'left' });
        this.debugText.position.set(SC.x + 20, 90);
        this.debugLayer.addChild(this.debugGfx, this.debugText);
        this.debugLines = [];
        this.fpsAcc = 0;
        this.fps = 0;
    }

    #bobSprite(texture, amp, speed, phase) {
        const holder = new Container();
        const body = new Sprite(texture);
        body.anchor.set(0.5);
        holder.addChild(body);
        this.bobbers.push({ body, amp, speed, phase });
        holder.body = body;
        return holder;
    }

    #update(ticker) {
        this.time += ticker.deltaMS;
        for (let i = this.bobbers.length - 1; i >= 0; i--) {
            const b = this.bobbers[i];
            if (b.body.destroyed) { this.bobbers.splice(i, 1); continue; }
            b.body.y = Math.sin(this.time * b.speed + b.phase) * b.amp;
        }
        if (this.debugLayer.visible) {
            this.fpsAcc += ticker.deltaMS;
            if (this.fpsAcc > 500) { this.fps = Math.round(this.app.ticker.FPS); this.fpsAcc = 0; }
            this.debugText.text = `FPS ${this.fps}\n` + this.debugLines.join('\n');
        }
    }

    // ================================================================= debug / notes / misc
    setDebug(on) { this.debugLayer.visible = on; }
    debugLog(line) { this.debugLines.push(line); if (this.debugLines.length > 14) this.debugLines.shift(); }

    note(text) {
        const max = LAYOUT.top.notes.lines;
        this.noteLines.push(text.length > 50 ? text.slice(0, 49) + '…' : text);
        while (this.noteLines.length > max) this.noteLines.shift();
        this.notesText.text = this.noteLines.map((l) => '› ' + l).join('\n');
    }

    toast(msg, ms = TIMING.toast) { return this.toastBox.show(msg, ms); }
    wait(ms) { return this.tweens.wait(ms); }
    async blackout(on, ms = 500) { await this.tweens.to(this.fadeRect, { alpha: on ? 1 : 0 }, ms, ease.linear); }

    async flash(color = 0xffffff, alpha = 0.8, ms = 250) {
        this.flashRect.tint = color;
        this.flashRect.alpha = alpha;
        await this.tweens.to(this.flashRect, { alpha: 0 }, ms, ease.linear);
    }

    async shake(power = 14, ms = 350) {
        const steps = Math.max(2, Math.ceil(ms / 40));
        for (let i = 0; i < steps; i++) {
            const k = power * (1 - i / steps);
            await this.tweens.to(this.world, { x: (Math.random() * 2 - 1) * k, y: (Math.random() * 2 - 1) * k }, 40, ease.linear);
        }
        this.world.position.set(0, 0);
    }

    // ================================================================= scene state
    resetForGame({ game }) {
        for (const e of this.items.values()) { e.scene.destroy({ children: true }); e.top.destroy({ children: true }); }
        this.items.clear();
        for (const who of ['player', 'dealer']) this.slots[who].forEach((s) => { s.uid = null; });
        this.dealerNode.position.set(SC.dealer.x, SC.dealer.y);
        this.dealerNode.rotation = 0; this.dealerNode.alpha = 1; this.dealerNode.visible = true;
        this.dealerBody.body.tint = 0xffffff;
        this.dealerHelmet.position.set(SC.dealerHelmet.x - SC.dealer.x, SC.dealerHelmet.y - SC.dealer.y);
        this.hole.scale.set(0);
        this.shellRow.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.status = { player: { helmet: false, handcuffed: false }, dealer: { helmet: false, handcuffed: false } };
        this.#syncStatus();
        this.setSawed(false);
        this.setPick(null);
        this.showAim(false);
        this.setShotgunEnabled(false);
        this.#placeGun(LAYOUT.gun.table);
        this.topGun.alpha = 1;
        this.gunHeld = null;
        for (const who of ['player', 'dealer']) this.#restHand(who);
        this.setBriefcaseDown(false);
        this.shackleLayer.removeChildren().forEach((c) => c.destroy());
        this.fx.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.world.position.set(0, 0);
        this.flashRect.alpha = 0;
        this.hud.setHp('player', game.player.health, game.player.maxHealth);
        this.hud.setHp('dealer', game.dealer.health, game.dealer.maxHealth);
        this.noteLines = [];
        this.notesText.text = '';
        this.setTurn(null);
    }

    setHudVisible(v) { this.hud.show(v); this.top.visible = v; this.world.visible = v; }
    setTurn(who) { this.turnText.text = who === 'player' ? 'YOUR TURN' : who === 'dealer' ? "DEALER'S TURN" : ''; }
    setSawed(on) {
        const tex = this.assets.tex(on ? 'shotgun_sawed' : 'shotgun');
        this.gun.texture = tex; this.topGun.texture = tex;
    }
    setShotgunEnabled(on) {
        this.shotgunEnabled = on;
        this.topGun.eventMode = on ? 'static' : 'none';
        this.topGun.cursor = on ? 'pointer' : 'default';
        if (!on) this.topGun.tint = 0xffffff;
    }
    setStatus(who, patch) { Object.assign(this.status[who], patch); this.#syncStatus(); }
    #syncStatus() {
        this.hud.setStatus('player', this.status.player);
        this.hud.setStatus('dealer', this.status.dealer);
        this.dealerHelmet.visible = this.status.dealer.helmet;
    }
    setHp(who, hp, max) { this.hud.setHp(who, hp, max); }
    hpChange(who, hp, max, amount) { return this.hud.hit(who, hp, max, amount); }

    // ================================================================= items
    #freeSlot(owner) { return this.slots[owner].find((s) => s.uid === null); }

    #makeHolder(entry, view) {
        const slot = entry.slot;
        const p = slot[view];
        const holder = new Container();
        const body = new Sprite(this.assets.tex(`item_${entry.desc.id}`));
        body.anchor.set(0.5);
        const base = fit(body, ITEM_BOX);
        holder.addChild(body);
        holder.body = body;
        holder.baseBodyScale = base;
        this.bobbers.push({ body, amp: view === 'scene' ? 4 : 2, speed: 0.002, phase: Math.random() * 6.28 });
        holder.hitArea = new Rectangle(-ITEM_BOX / 2, -ITEM_BOX / 2, ITEM_BOX, ITEM_BOX);
        holder.eventMode = 'static';
        holder.cursor = 'pointer';
        holder.position.set(p.x, p.y);
        holder.scale.set(p.scale);
        holder.zIndex = p.y;
        holder.on('pointerover', () => this.#hover(entry, holder, view, true));
        holder.on('pointerout', () => this.#hover(entry, holder, view, false));
        holder.on('pointertap', () => this.handlers.onItemTap?.(entry.uid));
        (view === 'scene' ? this.sceneItems : this.topItems).addChild(holder);
        return holder;
    }

    #hover(entry, holder, view, on) {
        const bodies = [entry.scene?.body, entry.top?.body];
        bodies.forEach((b) => { if (b && !b.destroyed) this.tweens.to(b, { scale: entry.scene.baseBodyScale * (on ? 1.12 : 1) }, 90); });
        if (!on) { this.tooltip.hide(); return; }
        const half = (ITEM_BOX * entry.slot[view].scale) / 2;
        const above = entry.owner === 'player';
        this.tooltip.show(entry.desc.name, entry.desc.description, holder.x, above ? holder.y - half : holder.y + half, above);
    }

    #createItem(owner, desc, slot) {
        const entry = { uid: desc.uid, owner, desc, slot };
        slot.uid = desc.uid;
        entry.scene = this.#makeHolder(entry, 'scene');
        entry.top = this.#makeHolder(entry, 'top');
        this.items.set(desc.uid, entry);
        return entry;
    }

    #freeItem(uid) {
        const e = this.items.get(uid);
        if (!e) return;
        e.slot.uid = null;
        this.items.delete(uid);
        e.scene.destroy({ children: true });
        e.top.destroy({ children: true });
    }

    getItemOwner(uid) { return this.items.get(uid)?.owner ?? null; }

    // New items rise out of a hole in the table (scene view) and pop into place in the top-down view.
    async dealItems(owner, descs) {
        if (!descs.length) return;
        await this.tweens.to(this.hole, { scale: 1 }, 280, ease.outBack);
        await Promise.all(descs.map(async (desc, i) => {
            const slot = this.#freeSlot(owner);
            if (!slot) return;
            const e = this.#createItem(owner, desc, slot);
            e.scene.position.set(SC.hole.x, SC.hole.y);
            e.scene.scale.set(slot.scene.scale * 0.2);
            e.scene.alpha = 0;
            e.top.scale.set(0); e.top.alpha = 0;
            await this.tweens.wait(i * TIMING.dealStagger);
            this.tweens.to(e.top, { scale: slot.top.scale, alpha: 1 }, TIMING.dealMove, ease.outBack);
            await this.tweens.to(e.scene, { x: slot.scene.x, y: slot.scene.y, scale: slot.scene.scale, alpha: 1 }, TIMING.dealMove, ease.outBack);
        }));
        await this.tweens.to(this.hole, { scale: 0 }, 240);
    }

    // A hand (yours from the bottom, the dealer's from the top) reaches the item, grabs it and carries it away.
    // Used for using your own item, the dealer using his, and Adrenaline stealing (the item is "taken" from its owner).
    async takeItem(by, uid) {
        const e = this.items.get(uid);
        if (!e) return;
        const L = LAYOUT.hands[by];
        const hand = this.hands[by];
        const it = e.scene;
        const s0 = LAYOUT.handScale;
        it.zIndex = 10000;
        hand.sprite.texture = hand.open;
        this.tooltip.hide();

        await this.tweens.to(hand.container, { x: it.x - L.grip.x * s0, y: it.y - L.grip.y * s0 }, TIMING.handReach, ease.outCubic);
        hand.sprite.texture = hand.grab;
        this.tweens.to(e.top, { scale: e.top.scale.x * 1.5, alpha: 0 }, 260);           // the top-down copy pops away as it is grabbed
        await this.tweens.wait(TIMING.handGrab);

        const to = L.carryTo;
        await Promise.all([
            this.tweens.to(hand.container, { x: to.x, y: to.y, scale: to.scale }, TIMING.handCarry, ease.inOut),
            this.tweens.to(it, { x: to.x + L.grip.x * to.scale, y: to.y + L.grip.y * to.scale, scale: it.scale.x * (to.scale / s0) }, TIMING.handCarry, ease.inOut),
        ]);
        this.#freeItem(uid);
        this.#restHand(by);
    }

    #restHand(who) {
        const h = this.hands[who];
        const L = LAYOUT.hands[who];
        h.container.position.set(L.rest.x, L.rest.y);
        h.container.scale.set(LAYOUT.handScale);
        h.sprite.texture = h.open;
    }

    // Rejected item use (e.g. "already at full health"): shake it and say why.
    async rejectItem(uid, reason) {
        const e = this.items.get(uid);
        const t = this.toast(reason);
        if (e) {
            const sx = e.slot.scene.x, tx = e.slot.top.x;
            for (const dx of [10, -10, 7, -7, 0]) await Promise.all([
                this.tweens.to(e.scene, { x: sx + dx }, 50, ease.linear),
                this.tweens.to(e.top, { x: tx + dx }, 50, ease.linear),
            ]);
        }
        await t;
    }

    // ---- item pick mode (Adrenaline / Duplicator need a second click)
    setPick(pick) {   // { sourceUid, candidates:[uid], text } | null
        this.pick = pick;
        for (const e of this.items.values()) { e.scene.body.tint = 0xffffff; e.top.body.tint = 0xffffff; }
        this.pickPrompt.visible = !!pick;
        this.turnText.visible = !pick;
        if (!pick) return;
        const tint = (uid, c) => { const e = this.items.get(uid); if (e) { e.scene.body.tint = c; e.top.body.tint = c; } };
        tint(pick.sourceUid, 0x88ff88);
        pick.candidates.forEach((uid) => tint(uid, 0xffe066));
        this.pickText.text = pick.text;
    }

    // ================================================================= shells
    // Reload: the shells slide in (in random order, like the real game), hold so you can read them, then get loaded into the gun.
    async reloadAnimation(live, blank) {
        this.shellRow.removeChildren().forEach((c) => c.destroy({ children: true }));
        const kinds = shuffle([...Array(live).fill('live'), ...Array(blank).fill('blank')]);
        const { x, y, spacing } = SC.shells;
        const sprites = kinds.map((kind, i) => {
            const s = new Sprite(this.assets.tex(`shell_${kind}`));
            s.anchor.set(0.5);
            fit(s, 170);
            s.position.set(W + 100, y);
            this.shellRow.addChild(s);
            return s;
        });
        await Promise.all(sprites.map(async (s, i) => {
            await this.tweens.wait(i * 90);
            await this.tweens.to(s, { x: x + (i - (kinds.length - 1) / 2) * spacing }, 480, ease.outCubic);
        }));
        await this.tweens.wait(TIMING.shellsHold);
        await Promise.all(sprites.map(async (s, i) => {                                   // load them into the gun
            await this.tweens.wait(i * 60);
            await this.tweens.to(s, { x: this.gun.x, y: this.gun.y, scale: s.scale.x * 0.4, alpha: 0 }, 420, ease.inCubic);
        }));
        this.shellRow.removeChildren().forEach((c) => c.destroy({ children: true }));
    }

    // Magnifying glass / burner phone result. Only shown to the player.
    async revealShell(shell, position) {
        const c = new Container();
        const s = new Sprite(this.assets.tex(`shell_${shell}`));
        s.anchor.set(0.5);
        fit(s, 230);
        const label = makeText(`SHELL ${position}: ${shell.toUpperCase()}`, { size: 56, fill: shell === 'live' ? 0xff5555 : 0x66aaff });
        label.position.set(0, 190);
        c.addChild(s, label);
        c.position.set(SC.reveal.x, SC.reveal.y);
        c.alpha = 0;
        this.overlay.addChild(c);
        await this.tweens.to(c, { alpha: 1 }, 180);
        await this.tweens.wait(TIMING.revealHold);
        await this.tweens.to(c, { alpha: 0 }, 250);
        c.destroy({ children: true });
    }

    // Beer: the shell pops out of the gun and flies off.
    async ejectShell(shell) {
        const s = new Sprite(this.assets.tex(`shell_${shell}`));
        s.anchor.set(0.5);
        fit(s, 150);
        s.position.set(this.gun.x, this.gun.y);
        this.fx.addChild(s);
        await this.tweens.to(s, { x: s.x + 420, y: s.y - 260, rotation: 8, alpha: 0 }, 750, ease.outCubic);
        s.destroy();
    }

    async flashShotgun(tint = 0xaa66ff) {
        for (let i = 0; i < 2; i++) {
            this.gun.tint = tint; this.topGun.tint = tint;
            await this.tweens.wait(110);
            this.gun.tint = 0xffffff; this.topGun.tint = 0xffffff;
            await this.tweens.wait(110);
        }
    }

    // ================================================================= the shotgun
    #placeGun(p) { this.gun.position.set(p.x, p.y); this.gun.rotation = p.rot; this.gun.scale.set(p.scale); }
    #moveGun(p, ms, easing = ease.inOut) {
        return this.tweens.to(this.gun, { x: p.x, y: p.y, rotation: p.rot, scale: p.scale }, ms, easing);
    }
    #moveHand(who, p, ms, easing = ease.inOut) {
        const off = LAYOUT.gun[who].handOffset;
        return this.tweens.to(this.hands[who].container, { x: p.x + off.x, y: p.y + off.y }, ms, easing);
    }

    // `who` walks to the table, grabs the shotgun and raises it, pointing at 'other' or 'self'.
    async takeGun(who, at) {
        const hand = this.hands[who];
        const off = LAYOUT.gun[who].handOffset;
        const table = LAYOUT.gun.table;
        this.gunHeld = who;
        this.topGun.alpha = 0.35;
        hand.sprite.texture = hand.open;
        await this.tweens.to(hand.container, { x: table.x + off.x, y: table.y + off.y }, TIMING.handReach, ease.outCubic);
        hand.sprite.texture = hand.grab;
        await this.tweens.wait(TIMING.handGrab);
        const pose = LAYOUT.gun[who][at];
        await Promise.all([this.#moveGun(pose, TIMING.gunRaise), this.#moveHand(who, pose, TIMING.gunRaise)]);
    }

    async aimGun(who, at) {
        const pose = LAYOUT.gun[who][at];
        await Promise.all([this.#moveGun(pose, TIMING.gunAim), this.#moveHand(who, pose, TIMING.gunAim)]);
    }

    // Put the shotgun back on the table and let go.
    async returnGun(who) {
        const table = LAYOUT.gun.table;
        await Promise.all([this.#moveGun(table, TIMING.gunReturn), this.#moveHand(who, table, TIMING.gunReturn)]);
        const hand = this.hands[who];
        hand.sprite.texture = hand.open;
        await this.tweens.to(hand.container, { x: LAYOUT.hands[who].rest.x, y: LAYOUT.hands[who].rest.y }, TIMING.handCarry, ease.inOut);
        this.#restHand(who);
        this.topGun.alpha = 1;
        this.gunHeld = null;
    }

    #gunTip() {
        const len = (this.gun.texture.width * this.gun.scale.x) / 2;
        return { x: this.gun.x + Math.cos(this.gun.rotation) * len, y: this.gun.y + Math.sin(this.gun.rotation) * len, dx: Math.cos(this.gun.rotation), dy: Math.sin(this.gun.rotation) };
    }

    async #popup(text, x, y, { size = 64, fill = 0xffd34d, ms = 700 } = {}) {
        const t = makeText(text, { size, fill });
        t.position.set(x, y);
        this.fx.addChild(t);
        await Promise.all([this.tweens.to(t, { y: y - 50 }, ms), this.tweens.to(t, { alpha: 0 }, ms, ease.inCubic)]);
        t.destroy();
    }

    // Pull the trigger. who = the shooter, victim = who gets hurt (ignored for blanks), lethal = that shot kills.
    async fire({ who, live, victim, lethal, bounced }) {
        const tip = this.#gunTip();
        if (bounced) await this.#popup('CLANG!', SC.x + SC.w / 2, 420, { size: 90, fill: 0xcfd8dc, ms: 600 });

        if (!live) {                                                                   // blank: just a click
            this.#popup('CLICK', tip.x, tip.y - 30, { size: 70, fill: 0xcfd8dc, ms: 650 });
            await this.tweens.to(this.gun, { x: this.gun.x - tip.dx * 14, y: this.gun.y - tip.dy * 14 }, 60);
            await this.tweens.to(this.gun, { x: this.gun.x, y: this.gun.y }, 140);
            await this.tweens.wait(450);
            return;
        }

        // muzzle flash + recoil + shake
        const star = new Graphics();
        const pts = [];
        for (let i = 0; i < 16; i++) { const r = i % 2 ? 42 : 120; const a = (i / 16) * Math.PI * 2; pts.push(Math.cos(a) * r, Math.sin(a) * r); }
        star.poly(pts).fill(0xfff1a8);
        star.position.set(tip.x, tip.y);
        star.scale.set(0.4);
        this.fx.addChild(star);
        const gx = this.gun.x, gy = this.gun.y;
        this.tweens.to(star, { scale: 1.5, alpha: 0 }, 220);
        this.tweens.to(this.gun, { x: gx - tip.dx * 45, y: gy - tip.dy * 45 }, 60).then(() => this.tweens.to(this.gun, { x: gx, y: gy }, 260));
        this.flash(0xffffff, 0.75, 180);
        await this.shake(victim === 'player' ? 26 : 16, 380);
        star.destroy();

        if (victim === 'dealer') await this.#dealerHit(lethal);
        else {
            this.flash(0xcc0000, 0.6, 600);
            await this.shake(30, 450);
        }

        if (!lethal && victim === 'player' && who === 'player') {                    // shot yourself and lived: blackout, "resuscitated"
            await this.tweens.to(this.fadeRect, { alpha: 1 }, 350, ease.linear);
            await this.tweens.wait(500);
            await this.tweens.to(this.fadeRect, { alpha: 0 }, 500, ease.linear);
        }
    }

    async #dealerHit(lethal) {
        const d = this.dealerNode;
        const body = this.dealerBody.body;
        body.tint = 0xff6a6a;
        if (lethal) {                                                                  // head snaps back out of the frame and doesn't return
            await Promise.all([
                this.tweens.to(d, { y: d.y - 380, rotation: 0.5, alpha: 0 }, 520, ease.inCubic),
            ]);
            d.visible = false;
            return;
        }
        await this.tweens.to(d, { y: d.y - 34 }, 90);
        body.tint = 0xffffff;
        await this.tweens.to(d, { y: SC.dealer.y }, 260);
    }

    // ================================================================= aiming UI
    showAim(on) { this.aim.visible = on; this.btnDealer.scale.set(1); }

    // ================================================================= briefcase (win)
    setBriefcaseDown(down, open = false) {
        this.sceneItems.alpha = down ? 0 : 1;
        this.gun.alpha = down ? 0 : 1;
        this.briefcase.position.set(LAYOUT.briefcase.x, down ? LAYOUT.briefcase.y : LAYOUT.briefcase.raisedY);
        this.caseSprite.texture = this.assets.tex(open ? 'briefcase_open' : 'briefcase_closed');
        this.briefcase.children.slice(1).forEach((c) => c.destroy({ children: true }));
    }
    async briefcaseLower() {
        this.tweens.to(this.sceneItems, { alpha: 0 }, 500);            // clear the table so the case sits on it cleanly
        this.tweens.to(this.gun, { alpha: 0 }, 500);
        await this.tweens.to(this.briefcase, { y: LAYOUT.briefcase.y }, TIMING.briefcaseLower, ease.outCubic);
    }
    async briefcaseRaise() { await this.tweens.to(this.briefcase, { y: LAYOUT.briefcase.raisedY }, TIMING.briefcaseRaise, ease.inOut); }

    async briefcaseOpen(prizeText) {
        this.caseSprite.texture = this.assets.tex('briefcase_open');
        this.flash(0xffffff, 0.6, 400);
        const t = makeText(prizeText, { size: 110, fill: 0xffd34d });
        t.position.set(0, -330);
        t.alpha = 0;
        this.briefcase.addChild(t);
        await this.tweens.to(t, { alpha: 1, y: -300 }, 500);
        await this.tweens.wait(1100);
    }

    async briefcaseClose() {
        this.briefcase.children.slice(1).forEach((c) => c.destroy({ children: true }));
        this.caseSprite.texture = this.assets.tex('briefcase_closed');
        await this.tweens.wait(400);
    }

    // Shows the shackle buttons; resolves when the player has clicked every one.
    unlockShackles() {
        return new Promise((resolve) => {
            let left = LAYOUT.shackles.length;
            this.shackleLayer.removeChildren().forEach((c) => c.destroy());
            for (const pos of LAYOUT.shackles) {
                const s = new Sprite(this.assets.tex('shackle_closed'));
                s.anchor.set(0.5);
                s.position.set(pos.x, pos.y);
                s.eventMode = 'static';
                s.cursor = 'pointer';
                s.hitArea = new Rectangle(-80, -80, 160, 160);
                s.on('pointerover', () => { if (s.eventMode === 'static') s.scale.set(1.12); });
                s.on('pointerout', () => s.scale.set(1));
                s.on('pointertap', async () => {
                    if (s.eventMode !== 'static') return;
                    s.eventMode = 'none';
                    s.scale.set(1);
                    s.texture = this.assets.tex('shackle_open');
                    if (--left === 0) {
                        await this.tweens.wait(450);
                        this.shackleLayer.removeChildren().forEach((c) => c.destroy());
                        resolve();
                    }
                });
                this.shackleLayer.addChild(s);
            }
        });
    }

    destroy() {
        this.app.ticker.remove(this.#update, this);
    }
}
