import { useEffect, useRef, useState } from 'react';
import { BuckshotPixiGame } from './pixi/BuckshotPixiGame.js';
import BuckshotLogContainer from './BuckshotLogContainer.jsx';
import { LAYOUT, W, H } from './pixi/config.js';

// The game always renders on a 1920x1080 grid. This component decides how big the canvas is SHOWN: the largest 16:9 box that
// fits the window (re-fitted on resize, zoom and fullscreen). The game itself re-renders at the matching pixel density.
const TOOLBAR_H = 44;
const NOTES_KEY = 'buckshot.notes';

const loadNotes = () => { try { return localStorage.getItem(NOTES_KEY) || ''; } catch { return ''; } };

const BuckshotRouletteLitePlus = () => {
    const wrapRef = useRef(null);
    const hostRef = useRef(null);
    const [logMode, setLogMode] = useState(false);          // the old text-log UI, handy for debugging the logic
    const [avail, setAvail] = useState({ w: 1280, h: 720 });
    const [fullscreen, setFullscreen] = useState(false);
    const [playfield, setPlayfield] = useState(false);      // true while the game screen (not a menu) is showing
    const [notes, setNotes] = useState(loadNotes);          // the player's own notes, kept between games and visits

    // mount / unmount the Pixi game
    useEffect(() => {
        if (logMode || !hostRef.current) return undefined;
        const game = new BuckshotPixiGame(hostRef.current, { onPlayfield: setPlayfield });
        game.init().catch((err) => console.error('[Buckshot] failed to start', err));
        return () => { game.destroy(); setPlayfield(false); };
    }, [logMode]);

    // how much room is there?
    useEffect(() => {
        const measure = () => {
            const el = wrapRef.current;
            if (!el) return;
            const top = document.fullscreenElement ? 0 : el.getBoundingClientRect().top;
            setAvail({ w: el.clientWidth, h: Math.max(240, window.innerHeight - Math.max(0, top) - TOOLBAR_H - 12) });
        };
        measure();
        const onFs = () => { setFullscreen(!!document.fullscreenElement); measure(); };
        window.addEventListener('resize', measure);
        document.addEventListener('fullscreenchange', onFs);
        const ro = new ResizeObserver(measure);
        if (wrapRef.current) ro.observe(wrapRef.current);
        return () => { window.removeEventListener('resize', measure); document.removeEventListener('fullscreenchange', onFs); ro.disconnect(); };
    }, [logMode]);

    const changeNotes = (value) => {
        setNotes(value);
        try { localStorage.setItem(NOTES_KEY, value); } catch { /* storage unavailable: notes just won't persist */ }
    };

    const toggleFullscreen = () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else wrapRef.current?.requestFullscreen?.();
    };

    if (logMode) {
        return (
            <div>
                <button onClick={() => setLogMode(false)} style={{ marginBottom: 8 }}>Back to visual game</button>
                <BuckshotLogContainer />
            </div>
        );
    }

    const width = Math.floor(Math.min(avail.w, avail.h * (16 / 9)));
    const scale = width / W;                                // CSS pixels per game pixel
    const N = LAYOUT.top.notes;

    return (
        <div ref={wrapRef} style={{ width: '100%', background: fullscreen ? '#000' : undefined }}>
            <div style={{ height: TOOLBAR_H, display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', color: '#ccc' }}>
                <button onClick={toggleFullscreen}>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button>
                <button onClick={() => changeNotes('')} disabled={!notes}>Clear notes</button>
                <button onClick={() => setLogMode(true)}>Log view</button>
                <span style={{ fontSize: 12, opacity: 0.7 }}>press D in-game for the debug overlay</span>
            </div>
            <div style={{ position: 'relative', width, aspectRatio: '16 / 9', margin: '0 auto', background: '#000', overflow: 'hidden' }}>
                <div ref={hostRef} style={{ width: '100%', height: '100%' }} />
                {playfield && (
                    <textarea
                        value={notes}
                        onChange={(e) => changeNotes(e.target.value)}
                        placeholder="NOTES - write anything here: shell order, plans, who has what..."
                        spellCheck={false}
                        aria-label="Your notes"
                        style={{
                            position: 'absolute',
                            left: `${(N.x / W) * 100}%`, top: `${(N.y / H) * 100}%`,
                            width: `${(N.w / W) * 100}%`, height: `${(N.h / H) * 100}%`,
                            boxSizing: 'border-box', resize: 'none', padding: `${8 * scale}px ${12 * scale}px`,
                            fontFamily: '"Courier New", monospace', fontSize: `${Math.max(9, N.size * scale)}px`, lineHeight: 1.25,
                            color: '#e8e4d4', caretColor: '#ffd34d', background: 'rgba(12,15,13,0.88)',
                            border: `${Math.max(2, 3 * scale)}px solid #6b5a3a`, borderRadius: 12 * scale, outline: 'none',
                        }}
                        onFocus={(e) => { e.target.style.borderColor = '#ffd34d'; }}
                        onBlur={(e) => { e.target.style.borderColor = '#6b5a3a'; }}
                    />
                )}
            </div>
        </div>
    );
};

export default BuckshotRouletteLitePlus;
