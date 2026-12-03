import { Application, Text } from 'pixi.js';
import { BuckshotGame } from '../../../GameLogic/BRLP_Logic/buckshotLogic.js';
import { GameLog } from '../../../GameLogic/BRLP_Logic/GameLog.js';
import { W, H, MIN_RESOLUTION, MAX_RESOLUTION, prizeFor, roundForStage, formatMoney } from './config.js';
import { Tweens } from './tween.js';
import { Assets } from './assets.js';
import { Stage } from './Stage.js';
import { Screens } from './Screens.js';
import { Director } from './Director.js';
import { StatsTracker } from './Stats.js';
import { makeText } from './ui.js';

// ----------------------------------------------------------------------------------------------
//  BuckshotPixiGame = the whole visual game, mounted into any DOM element:
//      const game = new BuckshotPixiGame(divElement, { onPlayfield });  await game.init();  ...  game.destroy();
//      onPlayfield(true|false) is called when the game screen is shown / hidden (so the page can show its notes box).
//
//  It owns the Pixi Application and the "run" (stage 1, 2, 3... double-or-nothing, money).
//  One BuckshotGame (logic) + one Director exist per round-of-play; this class creates/replaces them.
// ----------------------------------------------------------------------------------------------
export class BuckshotPixiGame {
    constructor(host, { onPlayfield = null } = {}) {
        this.host = host;
        this.onPlayfield = onPlayfield;
        this.destroyed = false;
        this.onResize = () => this.#fitResolution();
        this.run = { stage: 1 };
        this.onKey = (e) => { if (e.code === 'KeyD' && !e.repeat && this.stage && !/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName)) this.stage.setDebug(!this.stage.debugLayer.visible); };
    }

    async init() {
        const app = new Application();
        await app.init({ width: W, height: H, background: 0x000000, antialias: true, resolution: this.#wantedResolution(), autoDensity: false, powerPreference: 'high-performance' });
        this.app = app;
        if (this.destroyed) return this.#teardown();

        app.canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;';
        this.host.appendChild(app.canvas);

        // Render at the resolution the canvas is really DISPLAYED at (CSS size x devicePixelRatio / 1920), re-checked on resize and zoom.
        window.addEventListener('resize', this.onResize);
        this.resizeObserver = new ResizeObserver(this.onResize);
        this.resizeObserver.observe(this.host);

        this.tweens = new Tweens(app.ticker);
        this.assets = new Assets(app);

        const loading = makeText('LOADING 0%', { size: 60 });
        loading.position.set(W / 2, H / 2);
        app.stage.addChild(loading);
        await this.assets.load((p) => { loading.text = `LOADING ${Math.round(p * 100)}%`; });
        if (this.destroyed) return this.#teardown();
        loading.destroy();

        this.stage = new Stage({ app, assets: this.assets, tweens: this.tweens });
        this.screens = new Screens({ layer: this.stage.screenLayer, assets: this.assets, tweens: this.tweens });
        this.stage.onPlayfield = this.onPlayfield;
        this.stage.setHudVisible(false);
        window.addEventListener('keydown', this.onKey);

        this.#title().catch((err) => console.error('[Buckshot] run flow failed', err));   // not awaited: it lives as long as the game
    }

    destroy() {
        this.destroyed = true;
        window.removeEventListener('keydown', this.onKey);
        window.removeEventListener('resize', this.onResize);
        this.resizeObserver?.disconnect();
        this.#teardown();
    }

    // Backing-buffer resolution that matches the on-screen size (so there is no blurry up/down-scaling by the browser).
    #wantedResolution() {
        const cssWidth = this.host.clientWidth || W;
        const wanted = (cssWidth * (window.devicePixelRatio || 1)) / W;
        return Math.min(MAX_RESOLUTION, Math.max(MIN_RESOLUTION, Math.round(wanted * 20) / 20));
    }

    #fitResolution() {
        const app = this.app;
        if (!app || this.destroyed) return;
        const res = this.#wantedResolution();
        if (Math.abs(res - app.renderer.resolution) <= 0.01) return;
        app.renderer.resize(W, H, res);
        // Pixi does not re-draw existing text when the resolution changes, so give every Text the new resolution explicitly.
        const refresh = (node) => { if (node instanceof Text) node.resolution = res; node.children?.forEach(refresh); };
        refresh(app.stage);
    }

    #teardown() {
        this.director?.destroy();
        this.tweens?.destroy();
        this.stage?.destroy();
        try { this.app?.destroy({ removeView: true }, { children: true }); } catch { /* already gone */ }
        this.assets?.destroy();
        this.app = this.tweens = this.stage = this.assets = this.director = null;
    }

    // ================================================================= run flow
    async #title() {
        await this.screens.title();
        if (this.destroyed) return;
        this.run.stage = 1;
        await this.#newGame();
    }

    // Fade to black, build a fresh game + Director, fade in and let the Director present the opening events.
    async #newGame() {
        const s = this.stage;
        this.director?.destroy();
        await s.blackout(true, 350);
        if (this.destroyed) return;
        this.screens.clear();

        const stageNo = this.run.stage;
        const game = new BuckshotGame(new GameLog(), { round: roundForStage(stageNo) });
        this.stats = new StatsTracker(game.log);
        s.resetForGame({ game });
        s.setHudVisible(true);
        await s.blackout(false, 450);
        if (this.destroyed) return;

        this.director = new Director({ game, stage: s, onGameOver: (winner) => this.#gameOver(winner, game, stageNo) });
        this.director.start();
    }

    async #gameOver(winner, game, stageNo) {
        if (this.destroyed) return;
        if (winner === 'player') await this.#win(stageNo);
        else await this.#lose(game, stageNo);
    }

    async #lose(game, stageNo) {
        const s = this.stage;
        await this.tweens.wait(700);                       // let the last frame of the death clip linger
        await s.blackout(true, 900);
        if (this.destroyed) return;
        s.setHudVisible(false);
        await this.screens.stats({
            heading: 'GAME OVER',
            sub: stageNo > 1 ? `You lost ${formatMoney(prizeFor(stageNo - 1))}` : 'The dealer wins',
            rows: this.stats.rows(),
            chamber: game.shotgun.chamber.slice(),
            buttons: [{ id: 'again', label: 'TRY AGAIN' }],
        });
        if (this.destroyed) return;
        this.run.stage = 1;
        await this.#newGame();
    }

    async #win(stageNo) {
        const s = this.stage;
        s.setTurn(null);
        const prize = prizeFor(stageNo);
        const next = prize * 2;

        if (stageNo === 1) {
            // First win: the case comes down and opens, then (on black) the choice is offered.
            const choice = await this.#briefcaseSequence({
                sub: `You won ${formatMoney(prize)}`,
                buttons: [
                    { id: 'double', label: 'DOUBLE OR NOTHING' },
                    { id: 'take', label: `KEEP ${formatMoney(prize)}` },
                ],
                extra: `Double or nothing: ${formatMoney(next)}`,
                prize,
            });
            if (this.destroyed) return;
            if (choice === 'double') {
                await this.#closeBriefcase();
                if (this.destroyed) return;
                this.run.stage = 2;
            } else {
                this.run.stage = 1;
            }
            await this.#newGame();
            return;
        }

        // Later wins: no case yet. Ask first.
        const choice = await this.screens.prompt({ prize: formatMoney(prize), nextPrize: formatMoney(next) });
        if (this.destroyed) return;
        this.screens.clear();
        if (choice === 'double') {
            this.run.stage = stageNo + 1;
            await this.#newGame();                          // no briefcase at all, straight into the next game
            return;
        }
        await this.#briefcaseSequence({
            sub: `You take home ${formatMoney(prize)}`,
            buttons: [{ id: 'again', label: 'PLAY AGAIN' }],
            prize,
        });
        if (this.destroyed) return;
        this.run.stage = 1;
        await this.#newGame();
    }

    // a beat -> the case slides up -> click both latches -> it bursts open (bills, winnings count up) -> fade to black -> stats.
    // Resolves with the id of the button the player clicked.
    async #briefcaseSequence({ sub, buttons, extra = null, prize }) {
        const s = this.stage;
        await this.tweens.wait(500);                        // let the dealer's exit sink in before anything else happens
        await s.briefcaseEnter();
        await s.unlockLatches();
        if (this.destroyed) return null;
        await s.briefcaseOpen(prize);
        await s.blackout(true, 700);
        if (this.destroyed) return null;
        s.setHudVisible(false);
        return this.screens.stats({
            heading: 'CONGRATULATIONS',
            sub: extra ? `${sub}\n${extra}` : sub,
            rows: this.stats.rows(),
            buttons,
        });
    }

    // From the black stats screen: fade back in on the open case, shut it, and slide it away.
    async #closeBriefcase() {
        const s = this.stage;
        this.screens.clear();                               // the fade rectangle is still fully black
        s.setHudVisible(true);
        s.setBriefcaseDown(true, true);                     // open case on the table
        await s.blackout(false, 500);
        await s.wait(250);
        await s.briefcaseClose();
        await s.briefcaseExit();
    }
}
