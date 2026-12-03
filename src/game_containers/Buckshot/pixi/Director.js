import { TIMING } from './config.js';

const who = (id) => (id === 'player' ? 'You' : 'The dealer');

// ----------------------------------------------------------------------------------------------
//  Director = the bridge between the game LOGIC and the visuals.
//
//  The logic runs instantly and writes facts into GameLog. The Director reads those events one at a time and
//  asks the Stage to PLAY each one (clip, sprite animation, HP change...), waiting for it to finish before the next.
//  It also decides when the player may click, and drives the dealer one action at a time.
//
//  It only ever talks to `stage` through plain method calls, so it can be tested without any graphics.
// ----------------------------------------------------------------------------------------------
export class Director {
    constructor({ game, stage, onGameOver }) {
        this.game = game;
        this.stage = stage;
        this.onGameOver = onGameOver;
        this.queue = [];
        this.cursor = 0;
        this.pumping = false;
        this.scheduled = false;
        this.destroyed = false;
        this.phase = 'busy';       // 'busy' | 'player' (free to click) | 'aiming' (shotgun raised) | 'over'
        this.pick = null;          // { sourceUid, mode, candidates } while Adrenaline/Duplicator waits for its 2nd click
        this.aiming = false;       // the shotgun is already raised in the player's hands (waiting for a target)
        this.sawed = false;
        this.bounce = false;
        this.pending = null;       // an animation that may keep running while the next event starts (the gun going back to the table)
    }

    start() {
        const s = this.stage;
        s.handlers = {
            onItemTap: (uid) => this.#itemTap(uid),
            onShotgunTap: () => this.#shotgunTap(),
            onAim: (target) => this.#aim(target),
            onPutDown: () => this.#putDown(),
            onPickCancel: () => this.#cancelPick(),
        };
        this.unsubscribe = this.game.log.subscribe(() => this.#collect());
        this.game.start();      // emits GAME_START, RELOAD, ITEMS_DEALT, TURN_START
    }

    destroy() {
        this.destroyed = true;
        this.unsubscribe?.();
        this.queue.length = 0;
    }

    // ================================================================= event intake
    #collect() {
        const events = this.game.log.getEvents();
        while (this.cursor < events.length) this.queue.push(events[this.cursor++]);
        this.#schedule();
    }

    // Deferred by a microtask: the logic emits a whole action's events synchronously, and handlers (e.g. SHOT_FIRED)
    // peek ahead at the queue, so they must not start until all of those events have arrived.
    #schedule() {
        if (this.scheduled) return;
        this.scheduled = true;
        queueMicrotask(() => { this.scheduled = false; this.#pump(); });
    }

    async #pump() {
        if (this.pumping || this.destroyed) return;
        this.pumping = true;
        this.#setPhase('busy');
        try {
            while (!this.destroyed) {
                while (this.queue.length && !this.destroyed) {
                    const e = this.queue.shift();
                    try { await this.#handle(e); } catch (err) { console.error('[Director] failed presenting', e, err); }
                }
                if (this.pending) { try { await this.pending; } catch (err) { console.error(err); } this.pending = null; }   // gun back on the table before anyone may act
                if (this.destroyed || this.phase === 'over') break;
                if (this.game.turn === 'dealer' && !this.game.winner) {
                    await this.stage.wait(TIMING.dealerThink);   // presentation has caught up with the logic, so the dealer may act now
                    if (this.destroyed) break;
                    let acted = false;
                    try { acted = this.game.dealerAct(); } catch (err) { console.error('[Director] dealer failed to act', err); }
                    if (!acted && this.queue.length === 0 && !this.game.winner) break;   // nothing happened: do not spin forever
                    this.#collect();
                    continue;
                }
                break;
            }
        } finally {
            this.pumping = false;
        }
        if (!this.destroyed && this.phase !== 'over') {
            if (this.game.turn === 'player' && !this.game.winner) this.#setPhase('player');
        }
    }

    #setPhase(p) {
        this.phase = p;
        this.stage.setShotgunEnabled(p === 'player');
    }

    // ================================================================= presenting events
    async #handle(e) {
        if (this.destroyed) return;
        const s = this.stage;
        if (this.pending && e.type !== 'DAMAGE') { await this.pending; this.pending = null; }   // the HP update may overlap it, nothing else may
        s.debugLog?.(`${e.id} ${e.type}${e.by ? ' by ' + e.by : ''}${e.target ? ' -> ' + e.target : ''}${e.shell ? ' ' + e.shell : ''}`);
        const maxHp = (id) => this.game.getCharacter(id).maxHealth;

        switch (e.type) {
            case 'GAME_START':
                break;

            case 'RELOAD':
                await this.#reload(e);
                break;

            case 'ITEMS_DEALT':
                await s.dealItems(e.target, e.items);
                break;

            case 'TURN_START':
                s.setTurn(e.turn);
                break;

            case 'TURN_SKIPPED':
                s.log(`${who(e.target)} ${e.target === 'player' ? 'are' : 'is'} handcuffed: turn skipped`);
                s.setStatus(e.target, { handcuffed: false });
                await s.toast(`${who(e.target)} ${e.target === 'player' ? 'are' : 'is'} handcuffed. Turn skipped.`, 900);
                break;

            case 'ITEM_USED':
                s.log(`${who(e.by)} used ${e.itemName}`);
                if (e.by === 'dealer') s.toast(`Dealer uses ${e.itemName}`, 1100);
                await s.takeItem(e.by, e.uid);
                break;

            case 'ACTION_REJECTED':
                if (e.by === 'player') await s.rejectItem(e.uid, e.reason);
                break;

            case 'ITEM_STOLEN':
                await s.takeItem(e.by, e.uid);   // the stolen item flies off from the victim's slot
                break;

            case 'ITEM_DUPLICATED':
                await s.dealItems(e.by, [e.copy]);
                break;

            case 'SHELL_REVEALED':
                // The log records the truth, so the "may the human see it?" decision is made HERE.
                if (e.by === 'player') { s.log(`Shell ${e.position} is ${e.shell.toUpperCase()}`); await s.revealShell(e.shell, e.position); }
                else { s.log('The dealer peeked at a shell'); s.toast('The dealer peeks at the chamber', 900); await s.wait(500); }
                break;

            case 'POLARITY_REVERSED':
                s.log('Polarity reversed: the current shell flipped');
                await s.flashShotgun();
                break;

            case 'SHELL_EJECTED':
                s.log(`Ejected a ${e.shell.toUpperCase()} shell`);
                await s.ejectShell(e.shell);
                break;

            case 'BARREL_SAWED':
                this.sawed = true;
                s.log('Barrel sawed off: double damage');
                s.setSawed(true);
                await s.flashShotgun(0xffaa33);
                break;

            case 'HELMET_EQUIPPED':
                s.setStatus(e.by, { helmet: true });
                await s.wait(TIMING.beat);
                break;

            case 'HELMET_BOUNCE':
                this.bounce = true;               // the SHOT_FIRED that follows is the bounced shell
                s.setStatus(e.by, { helmet: false });
                break;

            case 'HEALED':
                s.log(`${who(e.target)} healed ${e.amount}`);
                await s.hpChange(e.target, e.health, maxHp(e.target), +e.amount);
                break;

            case 'HANDCUFFED':
                s.log(`${who(e.target)} ${e.target === 'player' ? 'were' : 'was'} handcuffed`);
                s.setStatus(e.target, { handcuffed: true });
                await s.wait(TIMING.beat);
                break;

            case 'SHOT_FIRED':
                await this.#shot(e);
                break;

            case 'DAMAGE':
                await s.hpChange(e.target, e.health, maxHp(e.target), -e.amount);
                break;

            case 'GAME_OVER':
                this.#setPhase('over');
                Promise.resolve(this.onGameOver?.(e.winner)).catch((err) => console.error(err));
                break;

            default:
                break;
        }
    }

    async #reload(e) {
        await this.stage.reloadAnimation(e.live, e.blank);
    }

    async #shot(e) {
        const s = this.stage;
        const next = this.queue[0];
        const lethal = next?.type === 'DAMAGE' && next.health <= 0;      // DAMAGE follows SHOT_FIRED in the log
        const bounced = this.bounce;
        this.bounce = false;
        const aimedAtSelf = bounced || e.by === e.target;
        const at = aimedAtSelf ? 'self' : 'other';
        const victim = e.target;                                         // who actually takes the hit

        const who2 = victim === 'player' ? 'you' : 'the dealer';
        const aimed = aimedAtSelf && !bounced ? (e.by === 'player' ? 'yourself' : 'himself') : who2;
        s.log(`${who(e.by)} shot ${aimed}: ${e.shell.toUpperCase()}${bounced ? ' (bounced)' : ''}`);

        s.setPick(null);
        s.showAim(false);
        if (this.aiming) await s.aimGun(e.by, at);                       // the player is already holding it
        else await s.takeGun(e.by, at);                                  // the dealer walks to the table and picks it up
        this.aiming = false;

        await s.fire({ who: e.by, live: e.shell === 'live', victim, lethal, bounced });
        s.setSawed(false);
        if (lethal && victim === 'player') return;                       // you are dead: the game-over flow takes over
        this.pending = s.returnGun(e.by);                                // put it back WHILE the HP bar updates
    }

    // ================================================================= player input
    #uidIndex(character, uid) { return character.inventory.findIndex((i) => i.uid === uid); }

    #itemTap(uid) {
        if (this.phase !== 'player') return;
        const g = this.game;

        if (this.pick) {
            if (uid === this.pick.sourceUid) return this.#cancelPick();
            if (!this.pick.candidates.includes(uid)) return;
            const sourceIndex = this.#uidIndex(g.player, this.pick.sourceUid);
            const owner = this.pick.mode === 'opponent_item' ? g.dealer : g.player;
            return this.#act({ type: 'USE_ITEM', index: sourceIndex, targetIndex: this.#uidIndex(owner, uid) });
        }

        const index = this.#uidIndex(g.player, uid);
        if (index === -1) return;                  // clicked one of the dealer's items
        const item = g.player.inventory[index];
        if (!item.targets) return this.#act({ type: 'USE_ITEM', index });

        const candidates = (item.targets === 'opponent_item' ? g.dealer.inventory : g.player.inventory)
            .filter((it) => it.uid !== uid).map((it) => it.uid);
        if (candidates.length === 0) {
            this.stage.toast(item.targets === 'opponent_item' ? 'The dealer has nothing to steal' : 'You have nothing to copy');
            return;
        }
        this.pick = { sourceUid: uid, mode: item.targets, candidates };
        this.stage.setPick({
            sourceUid: uid, candidates,
            text: item.targets === 'opponent_item' ? "Pick one of the dealer's items to steal" : 'Pick one of your items to copy',
        });
    }

    #cancelPick() {
        this.pick = null;
        this.stage.setPick(null);
    }

    async #shotgunTap() {
        if (this.phase !== 'player') return;
        this.#cancelPick();
        this.#setPhase('busy');
        const s = this.stage;
        try {
            await s.takeGun('player', 'other');      // the shotgun rises and points at the dealer
        } catch (err) { console.error('[Director] pickup failed', err); }
        if (this.destroyed) return;
        this.aiming = true;
        this.#setPhase('aiming');
        s.showAim(true);
    }

    #aim(target) {
        if (this.phase !== 'aiming') return;
        this.stage.showAim(false);
        this.#act({ type: 'SHOOT', target });
    }

    async #putDown() {
        if (this.phase !== 'aiming') return;
        const s = this.stage;
        this.#setPhase('busy');
        s.showAim(false);
        try { await s.returnGun('player'); } catch (err) { console.error('[Director] put-down failed', err); }
        this.aiming = false;
        if (!this.destroyed) this.#setPhase('player');
    }

    #act(action) {
        this.#setPhase('busy');
        this.pick = null;
        this.stage.setPick(null);
        this.game.determineAction('player', action);   // events (even rejections) flow back through the log
        this.#collect();
    }
}
