import { useEffect, useRef, useState } from 'react';
import { BuckshotPixiGame } from './pixi/BuckshotPixiGame.js';
import BuckshotLogContainer from './BuckshotLogContainer.jsx';

// The game always renders at 1920x1080. This component only decides how big the canvas is SHOWN: it always scales to the
// largest 16:9 box that fits the window (and re-fits on resize / fullscreen), so there is nothing to configure.
const TOOLBAR_H = 44;

const BuckshotRouletteLitePlus = () => {
    const wrapRef = useRef(null);
    const hostRef = useRef(null);
    const [logMode, setLogMode] = useState(false);          // the old text-log UI, handy for debugging the logic
    const [avail, setAvail] = useState({ w: 1280, h: 720 });
    const [fullscreen, setFullscreen] = useState(false);

    // mount / unmount the Pixi game
    useEffect(() => {
        if (logMode || !hostRef.current) return undefined;
        const game = new BuckshotPixiGame(hostRef.current);
        game.init().catch((err) => console.error('[Buckshot] failed to start', err));
        return () => game.destroy();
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

    return (
        <div ref={wrapRef} style={{ width: '100%', background: fullscreen ? '#000' : undefined }}>
            <div style={{ height: TOOLBAR_H, display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', color: '#ccc' }}>
                <button onClick={toggleFullscreen}>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button>
                <button onClick={() => setLogMode(true)}>Log view</button>
                <span style={{ fontSize: 12, opacity: 0.7 }}>press D in-game for the debug overlay</span>
            </div>
            <div style={{ width, aspectRatio: '16 / 9', margin: '0 auto', background: '#000', overflow: 'hidden' }}>
                <div ref={hostRef} style={{ width: '100%', height: '100%' }} />
            </div>
        </div>
    );
};

export default BuckshotRouletteLitePlus;
