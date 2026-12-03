import { Circle, Container, Graphics, Rectangle, Sprite, Text } from 'pixi.js';
import { W, H, LAYOUT, TIMING, ITEM_BOX, FONT_MONO, formatMoney } from './config.js';
import { ease } from './tween.js';
import { Hud } from './Hud.js';
import { Toast, Tooltip, makeButton, makeText } from './ui.js';

const fit = (sprite, box) => { const s = Math.min(box / sprite.texture.width, box / sprite.texture.height); sprite.scale.set(s); return s; };
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const SC = LAYOUT.scene;

// ----------------------------------------------------------------------------------------------
//  Stage = everything you SEE. It never talks to the game rules; the Director calls its methods.
//
//    this.world  : the SCENE (right 2/3): dealer, table, shotgun, briefcase, effects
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
        this.logLines = [];
        this.gunHeld = null;
        this.gunBase = 1;             // fit scale of the current shotgun texture (poses multiply this)
        this.bills = [];              // money particles (win)
        this.latches = [];            // the two clickable briefcase latches
        this.countUp = null;          // the winnings counter
        this.onPlayfield = null;      // callback(bool): the game screen is shown / hidden (BuckshotContainer shows the notes box with it)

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
        this.dealerBody.body.scale.set(A.fitScale('dealer'));
        this.dealerHelmet = new Sprite(A.tex('dealer_helmet'));
        this.dealerHelmet.anchor.set(0.5);
        this.dealerHelmet.scale.set(A.fitScale('dealer_helmet'));
        this.dealerHelmet.visible = false;
        this.dealerNode.addChild(this.dealerBody, this.dealerHelmet);
        // the dealer is cut off at the table's far edge, so he looks like he is sitting behind the table
        this.dealerMask = new Graphics().rect(SC.x, -2000, SC.w, 2000 + SC.tableEdgeY).fill(0xffffff);
        this.dealerNode.mask = this.dealerMask;

        // faint squares on the table so empty slots are visible
        this.sceneHints = new Graphics();
        for (const who of ['player', 'dealer']) {
            for (const sl of this.slots[who]) {
                const half = (ITEM_BOX * sl.scene.scale) / 2;
                this.sceneHints.roundRect(sl.scene.x - half, sl.scene.y - half, half * 2, half * 2, 8).stroke({ width: 2, color: 0xffffff, alpha: 0.10 });
            }
        }

        this.hole = new Sprite(A.tex('table_hole'));
        this.hole.anchor.set(0.5); this.hole.position.set(SC.hole.x, SC.hole.y); this.hole.scale.set(0);
        this.holeBase = A.fitScale('table_hole');

        this.sceneItems = new Container();
        this.sceneItems.sortableChildren = true;

        this.gun = new Sprite(A.tex('shotgun'));
        this.gunBase = A.fitScale('shotgun');
        this.gun.on('pointerover', () => this.#hoverGun(true));
        this.gun.on('pointerout', () => this.#hoverGun(false));
        this.gun.on('pointertap', () => { if (this.shotgunEnabled) this.handlers.onShotgunTap?.(); });

        // the winning briefcase: a soft glow behind it, the case, and an "extras" layer (latches, prompt, winnings text)
        this.briefcase = new Container();
        this.caseGlow = new Graphics();                       // soft glow: stacked circles with a little alpha each
        for (let r = 400; r >= 100; r -= 30) this.caseGlow.circle(0, 0, r).fill({ color: 0xffd34d, alpha: 0.022 });
        this.caseGlow.alpha = 0;
        this.caseSprite = new Sprite(A.tex('briefcase_closed'));
        this.caseSprite.anchor.set(0.5);
        this.caseSprite.scale.set(A.fitScale('briefcase_closed'));
        this.caseExtras = new Container();
        this.briefcase.addChild(this.caseGlow, this.caseSprite, this.caseExtras);
        this.fx = new Container();

        this.world.addChild(this.sceneBg, this.sceneHints, this.dealerNode, this.dealerMask, this.hole, this.sceneItems, this.gun, this.briefcase, this.fx);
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
        this.topGun.position.set(T.gun.x, T.gun.y);
        this.topGun.on('pointerover', () => this.#hoverGun(true));
        this.topGun.on('pointerout', () => this.#hoverGun(false));
        this.topGun.on('pointertap', () => { if (this.shotgunEnabled) this.handlers.onShotgunTap?.(); });
        this.#useGunTexture('shotgun');          // sets image, anchor, hit areas and scales for BOTH shotguns
        this.setShotgunEnabled(false);

        this.turnText = makeText('', { size: 40, font: FONT_MONO });
        this.turnText.position.set(T.header.x, T.header.y);

        this.top.addChild(this.topBg, this.slotHints, this.topItems, this.topGun, this.turnText);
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

        // "what just happened" feed (top-left of the scene). Your own notes live in the <textarea> in BuckshotContainer.jsx.
        const LG = SC.log;
        this.logText = new Text({ text: '', style: { fontFamily: FONT_MONO, fontSize: LG.size, fill: 0xe8e4d4, lineHeight: LG.size + 8, stroke: { color: 0x000000, width: 4 }, wordWrap: true, wordWrapWidth: 520 } });
        this.logText.position.set(LG.x, LG.y);
        this.overlay.addChild(this.logText, this.shellRow, this.aim, this.pickPrompt);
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
        LAYOUT.briefcase.latches.forEach((l) => this.debugGfx.circle(LAYOUT.briefcase.x + l.x, LAYOUT.briefcase.y + l.y, 60).stroke({ width: 2, color: 0x00aaff }));
        this.debugGfx.rect(LAYOUT.top.notes.x, LAYOUT.top.notes.y, LAYOUT.top.notes.w, LAYOUT.top.notes.h).stroke({ width: 2, color: 0xffff00 });   // where the notes textarea sits
        this.debugGfx.moveTo(SC.x, SC.tableEdgeY).lineTo(SC.x + SC.w, SC.tableEdgeY).stroke({ width: 2, color: 0x00ffff });   // dealer cut-off line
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
        const dt = Math.min(0.05, ticker.deltaMS / 1000);
        for (let i = this.bills.length - 1; i >= 0; i--) {                       // money bills (win)
            const b = this.bills[i];
            b.vy += 1900 * dt; b.g.x += b.vx * dt; b.g.y += b.vy * dt; b.g.rotation += b.vr * dt; b.life += dt;
            b.g.alpha = b.life > b.max - 0.4 ? Math.max(0, (b.max - b.life) / 0.4) : 1;
            if (b.life >= b.max || b.g.y > H + 120) { b.g.destroy(); this.bills.splice(i, 1); }
        }
        for (const l of this.latches) if (!l.destroyed && l.eventMode === 'static') l.scale.set(1 + 0.08 * Math.sin(this.time * 0.007));   // latches pulse until clicked
        if (this.countUp) {                                                       // winnings counting up
            const c = this.countUp;
            c.t = Math.min(c.ms, c.t + ticker.deltaMS);
            c.text.text = formatMoney(Math.round(c.to * ease.outCubic(c.t / c.ms)));
            if (c.t >= c.ms) { this.countUp = null; c.resolve(); }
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

    // One line in the feed at the top-left of the scene ("You shot the dealer: LIVE").
    log(text) {
        this.logLines.push(text);
        while (this.logLines.length > SC.log.lines) this.logLines.shift();
        this.logText.text = this.logLines.join('\n');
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
        this.dealerMask.visible = true;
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
        this.setBriefcaseDown(false);
        this.bills.forEach((b) => b.g.destroy());
        this.bills = [];
        this.countUp?.resolve();
        this.countUp = null;
        this.fx.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.world.position.set(0, 0);
        this.flashRect.alpha = 0;
        this.hud.setHp('player', game.player.health, game.player.maxHealth);
        this.hud.setHp('dealer', game.dealer.health, game.dealer.maxHealth);
        this.logLines = [];
        this.logText.text = '';
        this.setTurn(null);
    }

    setHudVisible(v) { this.hud.show(v); this.top.visible = v; this.world.visible = v; this.logText.visible = v; this.onPlayfield?.(v); }
    setTurn(who) { this.turnText.text = who === 'player' ? 'YOUR TURN' : who === 'dealer' ? "DEALER'S TURN" : ''; }
    setSawed(on) { this.#useGunTexture(on ? 'shotgun_sawed' : 'shotgun'); }

    // Shows the shotgun image `key` in BOTH views. The sawed-off one is shorter, so its anchor is moved to keep the STOCK
    // where the full-length gun's stock was (the barrel is what gets cut, from the right).
    #useGunTexture(key) {
        const A = this.assets;
        const tex = A.tex(key), base = A.fitScale(key);
        const full = A.tex('shotgun'), fullBase = A.fitScale('shotgun');
        const ax = key === 'shotgun' ? 0.5 : Math.min(0.95, (0.5 * full.width * fullBase) / (tex.width * base));
        const k = base / this.gunBase;                       // keep the current pose; only the image size changes
        this.gun.scale.set(this.gun.scale.x * k, this.gun.scale.y * k);
        this.gunBase = base;
        for (const sp of [this.gun, this.topGun]) {
            sp.texture = tex;
            sp.anchor.set(ax, 0.5);
            sp.hitArea = new Rectangle(-ax * tex.width - 30, -tex.height / 2 - 50, tex.width + 60, tex.height + 100);   // generous click area
        }
        this.topGun.scale.set(LAYOUT.top.gun.scale * base);
    }

    // Slight highlight on BOTH shotguns while you are allowed to pick it up.
    #hoverGun(on) {
        const tint = on && this.shotgunEnabled ? 0xffe9a0 : 0xffffff;
        this.gun.tint = tint; this.topGun.tint = tint;
    }
    setShotgunEnabled(on) {
        this.shotgunEnabled = on;
        for (const sp of [this.gun, this.topGun]) {
            sp.eventMode = on ? 'static' : 'none';
            sp.cursor = on ? 'pointer' : 'default';
        }
        if (!on) { this.gun.tint = 0xffffff; this.topGun.tint = 0xffffff; }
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
        await this.tweens.to(this.hole, { scale: this.holeBase }, 280, ease.outBack);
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
        this.tweens.to(this.hole, { scale: 0 }, 240);                       // (closes while the next event already starts)
    }

    // The item lifts off the table and flies away: towards YOU when you use it (or steal it), into the dealer when he uses his.
    async takeItem(by, uid) {
        const e = this.items.get(uid);
        if (!e) return;
        const it = e.scene;
        it.zIndex = 10000;
        this.tooltip.hide();
        this.tweens.to(e.top, { scale: e.top.scale.x * 1.5, alpha: 0 }, 260);            // the top-down copy pops away at once
        await this.tweens.to(it, { y: it.y - 36, scale: it.scale.x * 1.2 }, TIMING.itemLift, ease.outCubic);
        const s = it.scale.x;
        if (by === 'player') {
            const cx = SC.x + SC.w / 2;
            await this.tweens.to(it, { x: cx + (it.x - cx) * 0.4, y: H + 160, scale: s * 2.2, alpha: 0 }, TIMING.itemCarry, ease.inCubic);
        } else {
            await this.tweens.to(it, { x: SC.dealer.x, y: SC.dealer.y, scale: s * 0.25, alpha: 0 }, TIMING.itemCarry, ease.inCubic);
        }
        this.#freeItem(uid);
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
        const sprites = kinds.map((kind) => {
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
    #placeGun(p) { this.gun.position.set(p.x, p.y); this.gun.rotation = p.rot; this.gun.scale.set(p.scale * this.gunBase); }
    #moveGun(p, ms, easing = ease.inOut) {
        return this.tweens.to(this.gun, { x: p.x, y: p.y, rotation: p.rot, scale: p.scale * this.gunBase }, ms, easing);
    }

    // `who` picks the shotgun up off the table and raises it, pointing at 'other' or 'self'.
    async takeGun(who, at) {
        this.gunHeld = who;
        this.topGun.alpha = 0.35;
        this.#hoverGun(false);
        await this.tweens.to(this.gun, { y: this.gun.y - 16 }, 80, ease.outCubic);        // a little hop as it is picked up
        await this.#moveGun(LAYOUT.gun[who][at], TIMING.gunRaise);
    }

    async aimGun(who, at) { await this.#moveGun(LAYOUT.gun[who][at], TIMING.gunAim); }

    // Put the shotgun back on the table.
    async returnGun() {
        await this.#moveGun(LAYOUT.gun.table, TIMING.gunReturn);
        this.topGun.alpha = 1;
        this.gunHeld = null;
    }

    // Where the barrel ends (the anchor of the sprite is NOT always its centre: the sawed-off gun keeps its stock in place).
    #gunTip() {
        const len = this.gun.texture.width * this.gun.scale.x * (1 - this.gun.anchor.x);
        return { x: this.gun.x + Math.cos(this.gun.rotation) * len, y: this.gun.y + Math.sin(this.gun.rotation) * len, dx: Math.cos(this.gun.rotation), dy: Math.sin(this.gun.rotation) };
    }

    async #popup(text, x, y, { size = 64, fill = 0xffd34d, ms = 700 } = {}) {
        const t = makeText(text, { size, fill });
        t.position.set(x, y);
        this.fx.addChild(t);
        await Promise.all([this.tweens.to(t, { y: y - 50 }, ms), this.tweens.to(t, { alpha: 0 }, ms, ease.inCubic)]);
        if (!t.destroyed) t.destroy();
    }

    // Pull the trigger. who = the shooter, victim = who gets hurt (ignored for blanks), lethal = that shot kills.
    async fire({ who, live, victim, lethal, bounced }) {
        const tip = this.#gunTip();
        if (bounced) await this.#popup('CLANG!', SC.x + SC.w / 2, 420, { size: 90, fill: 0xcfd8dc, ms: 520 });
        const gx = this.gun.x, gy = this.gun.y;

        if (!live) {                                                                   // blank: just a click
            this.#popup('CLICK', tip.x, tip.y - 30, { size: 70, fill: 0xcfd8dc, ms: 600 });
            await this.tweens.to(this.gun, { x: gx - tip.dx * 14, y: gy - tip.dy * 14 }, 60);
            await this.tweens.to(this.gun, { x: gx, y: gy }, 120);
            await this.tweens.wait(240);
            return;
        }

        // muzzle flash + recoil, then the shake and the victim's reaction happen TOGETHER
        const star = new Graphics();
        const pts = [];
        for (let i = 0; i < 16; i++) { const r = i % 2 ? 42 : 120; const a = (i / 16) * Math.PI * 2; pts.push(Math.cos(a) * r, Math.sin(a) * r); }
        star.poly(pts).fill(0xfff1a8);
        star.position.set(tip.x, tip.y);
        star.scale.set(0.4);
        this.fx.addChild(star);
        this.tweens.to(star, { scale: 1.5, alpha: 0 }, 220).then(() => { if (!star.destroyed) star.destroy(); });
        this.tweens.to(this.gun, { x: gx - tip.dx * 45, y: gy - tip.dy * 45 }, 60).then(() => this.tweens.to(this.gun, { x: gx, y: gy }, 240));
        this.flash(0xffffff, 0.75, 180);
        const reaction = victim === 'dealer' ? this.#dealerHit(lethal) : this.#playerHit();
        await Promise.all([this.shake(victim === 'player' ? 28 : 16, 380), reaction]);

        if (!lethal && victim === 'player' && who === 'player') {                    // shot yourself and lived: blackout, "resuscitated"
            await this.tweens.to(this.fadeRect, { alpha: 1 }, 300, ease.linear);
            await this.tweens.wait(380);
            await this.tweens.to(this.fadeRect, { alpha: 0 }, 420, ease.linear);
        }
    }

    async #playerHit() {
        this.flash(0xcc0000, 0.6, 520);
        await this.tweens.wait(200);
    }

    async #dealerHit(lethal) {
        const d = this.dealerNode;
        const body = this.dealerBody.body;
        body.tint = 0xff6a6a;
        if (lethal) {                                                                  // knocked back out of the frame, does not return
            await this.tweens.to(d, { y: d.y - 380, rotation: 0.5, alpha: 0 }, 480, ease.inCubic);
            d.visible = false;
            return;
        }
        await this.tweens.to(d, { y: d.y - 34 }, 80);
        body.tint = 0xffffff;
        await this.tweens.to(d, { y: SC.dealer.y }, 220);
    }

    // ================================================================= aiming UI
    showAim(on) { this.aim.visible = on; this.btnDealer.scale.set(1); }

    // ================================================================= briefcase (win)
    // Win sequence, step by step (the controller in BuckshotPixiGame.js calls these in order):
    //   briefcaseEnter()  the table clears, the case slides up onto it with a thump
    //   unlockLatches()   two pulsing latches: click both
    //   briefcaseOpen()   the case rattles, flashes open, bills burst out, the winnings count up
    //   briefcaseClose()  (double or nothing) the lid shuts again
    //   briefcaseExit()   the case slides back down off screen
    #clearCaseExtras() {
        this.caseExtras.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.latches = [];
    }

    #setCase(open) {
        const key = open ? 'briefcase_open' : 'briefcase_closed';
        this.caseSprite.texture = this.assets.tex(key);
        this.caseSprite.scale.set(this.assets.fitScale(key));
    }

    setBriefcaseDown(down, open = false) {
        this.sceneItems.alpha = down ? 0 : 1;
        this.gun.alpha = down ? 0 : 1;
        this.briefcase.position.set(LAYOUT.briefcase.x, down ? LAYOUT.briefcase.y : LAYOUT.briefcase.offscreenY);
        this.briefcase.scale.set(1);
        this.caseGlow.alpha = down ? 1 : 0;
        this.#setCase(open);
        this.#clearCaseExtras();
    }

    async briefcaseEnter() {
        this.tweens.to(this.sceneItems, { alpha: 0 }, 400);                // clear the table so the case sits on it cleanly
        this.tweens.to(this.gun, { alpha: 0 }, 400);
        this.briefcase.position.set(LAYOUT.briefcase.x, LAYOUT.briefcase.offscreenY);
        await this.tweens.to(this.briefcase, { y: LAYOUT.briefcase.y }, TIMING.caseEnter, ease.outBack);
        this.tweens.to(this.caseGlow, { alpha: 1 }, 500);
        await this.shake(10, 200);                                          // thump
    }

    // Two pulsing latches on the case. Resolves when both have been clicked.
    unlockLatches() {
        return new Promise((resolve) => {
            this.#clearCaseExtras();
            const B = LAYOUT.briefcase;
            let left = B.latches.length;
            const prompt = makeText('CLICK BOTH LATCHES', { size: 34, font: FONT_MONO });
            prompt.position.set(B.prompt.x, B.prompt.y);
            this.caseExtras.addChild(prompt);
            for (const pos of B.latches) {
                const latch = new Container();
                latch.position.set(pos.x, pos.y);
                const ring = new Graphics().circle(0, 0, 46).stroke({ width: 6, color: 0xffd34d });
                latch.addChild(ring);
                latch.hitArea = new Circle(0, 0, 62);
                latch.eventMode = 'static';
                latch.cursor = 'pointer';
                latch.on('pointertap', async () => {
                    if (latch.eventMode !== 'static') return;
                    latch.eventMode = 'none';
                    ring.clear().circle(0, 0, 46).fill({ color: 0xffd34d, alpha: 0.6 });
                    this.tweens.to(latch, { scale: 1.8, alpha: 0 }, 320);       // the latch pops open
                    if (--left === 0) {
                        this.tweens.to(prompt, { alpha: 0 }, 150);
                        await this.tweens.wait(300);
                        resolve();
                    }
                });
                this.caseExtras.addChild(latch);
                this.latches.push(latch);
            }
        });
    }

    #burstBills(x, y, n) {
        for (let i = 0; i < n; i++) {
            const g = new Graphics().roundRect(-28, -14, 56, 28, 4).fill(0x57b86a).stroke({ width: 2, color: 0x1f5a2e });
            g.circle(0, 0, 7).stroke({ width: 2, color: 0xd9f2d9 });
            g.position.set(x + (Math.random() - 0.5) * 180, y);
            g.rotation = Math.random() * Math.PI * 2;
            this.fx.addChild(g);
            this.bills.push({ g, vx: (Math.random() - 0.5) * 950, vy: -(550 + Math.random() * 750), vr: (Math.random() - 0.5) * 11, life: 0, max: 1.5 + Math.random() * 0.6 });
        }
    }

    async briefcaseOpen(prize) {
        const B = LAYOUT.briefcase;
        this.#clearCaseExtras();
        for (const dx of [9, -9, 7, -7, 4, 0]) await this.tweens.to(this.briefcase, { x: B.x + dx }, 40, ease.linear);   // it rattles...
        this.#setCase(true);                                                                                                // ...and bursts open
        this.flash(0xfff2b0, 0.75, 500);
        this.briefcase.scale.set(1.12);
        this.tweens.to(this.briefcase, { scale: 1 }, 320, ease.outBack);
        this.#burstBills(B.x, B.y - 100, 36);
        this.shake(12, 260);

        const text = makeText(formatMoney(0), { size: 130, fill: 0xffd34d });
        text.position.set(B.prize.x, B.prize.y);
        this.caseExtras.addChild(text);
        await new Promise((resolve) => { this.countUp = { text, to: prize, t: 0, ms: 1100, resolve }; });
        await this.tweens.wait(1300);
    }

    async briefcaseClose() {
        this.#clearCaseExtras();
        await this.tweens.to(this.briefcase, { scale: 0.94 }, 160, ease.outCubic);
        this.#setCase(false);
        await this.tweens.to(this.briefcase, { scale: 1 }, 220, ease.outBack);
        await this.tweens.wait(250);
    }

    async briefcaseExit() {
        this.tweens.to(this.caseGlow, { alpha: 0 }, 250);
        await this.tweens.to(this.briefcase, { y: LAYOUT.briefcase.offscreenY }, TIMING.caseExit, ease.inOut);
    }

    destroy() {
        this.app.ticker.remove(this.#update, this);
    }
}
