// ==UserScript==
// @name         Yandex Games FPS and Ping
// @namespace    YandexGamesFPSandPING
// @version      3.2
// @description  Yandex Games FPS, Ping, Zoom iframe, Menu
// @match        *://*/*
// @allFrames    true
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    const IS_TOP = window.top === window.self;

    // ===== РЕЖИМ 1: ГЛАВНОЕ ОКНО — зум iframe игры =====
    if (IS_TOP) {
        let url;
        try {
            url = new URL(location.href);
        } catch (e) {
            return;
        }

        const isYandexGames =
            (url.hostname === 'yandex.ru' ||
             url.hostname.endsWith('.yandex.ru') ||
             url.hostname === 'yandex.com' ||
             url.hostname.endsWith('.yandex.com')) &&
            url.pathname.startsWith('/games/');

        if (!isYandexGames) return;

        if (window.__PAGE_ZOOM_LOADED__) return;
        window.__PAGE_ZOOM_LOADED__ = true;

        const ZOOM_KEY = 'Backquote';
        const ZOOM = { max: 2.0, min: 1.0, speed: 10.0, returnSpeed: 12.0 };
        let target = 1.0;
        let current = 1.0;
        let raf = null;
        let gameFrame = null;

        function getGameIframe() {
            const frames = [...document.querySelectorAll('iframe')];
            if (!frames.length) return null;

            let best = frames[0];
            let bestArea = 0;

            for (const f of frames) {
                const r = f.getBoundingClientRect();
                const area = r.width * r.height;
                if (area > bestArea) {
                    bestArea = area;
                    best = f;
                }
            }

            return best;
        }

        function apply(z) {
            if (!gameFrame || !gameFrame.isConnected) {
                gameFrame = getGameIframe();
            }
            if (!gameFrame) return;

            if (!gameFrame.dataset.zoomPrepared) {
                gameFrame.dataset.zoomPrepared = '1';
                gameFrame.style.transformOrigin = 'center center';
                gameFrame.style.willChange = 'transform';
                gameFrame.style.transition = 'none';
            }

            gameFrame.style.transform = `scale(${z})`;
        }

        function loop() {
            const diff = target - current;
            if (Math.abs(diff) > 0.001) {
                const speed = diff > 0 ? ZOOM.speed : ZOOM.returnSpeed;
                current += diff * Math.min(1, speed * 0.016);
                apply(current);
                raf = requestAnimationFrame(loop);
            } else {
                current = target;
                apply(current);
                raf = null;
            }
        }

        window.addEventListener('keydown', e => {
            if (e.code === ZOOM_KEY) {
                e.preventDefault();
                target = ZOOM.max;
                if (!raf) {
                    gameFrame = getGameIframe();
                    loop();
                }
            }
        }, true);

        window.addEventListener('keyup', e => {
            if (e.code === ZOOM_KEY) {
                target = ZOOM.min;
            }
        }, true);

        return;
    }

    // ===== РЕЖИМ 2: IFRAME — FPS/Ping/Menu =====
    let referrer;
    try {
        referrer = new URL(document.referrer);
    } catch (e) {
        return;
    }

    const allowedHost =
        referrer.hostname === 'yandex.ru' ||
        referrer.hostname.endsWith('.yandex.ru') ||
        referrer.hostname === 'yandex.com' ||
        referrer.hostname.endsWith('.yandex.com');

    if (!allowedHost || !referrer.pathname.startsWith('/games/')) return;

    if (window.__FPS_PING_LOADED__) return;
    window.__FPS_PING_LOADED__ = true;

    const config = {
        keys: {
            fps: 'Numpad3',
            ping: 'Numpad2',
            menu: 'Numpad8'
        },
        state: {
            showFps: true,
            showPing: true,
            menuOpen: false,
            currentTab: 'main',
            waitingForInput: null,
            message: ''
        }
    };

    const MENU_WIDTH = 280;
    const MENU_HEIGHT = 190;

    let fpsBox;
    let pingBox;
    let menu;

    function init() {
        fpsBox = createOverlay('FPS: --', 'left', 'hud-fps');
        pingBox = createOverlay('Ping: -- ms', 'right', 'hud-ping');
        menu = createMenu();

        document.body.append(fpsBox, pingBox, menu);

        startFpsLoop(fpsBox);
        startPingLoop(pingBox);

        window.addEventListener('keydown', e => handleKeyPress(e), true);

        updateVisibility();
    }

    function createOverlay(text, side, id) {
        const el = document.createElement('div');
        el.id = id;
        el.textContent = text;

        Object.assign(el.style, {
            position: 'fixed',
            top: '6px',
            [side]: '8px',
            zIndex: '999999',
            color: '#ffffff',
            textShadow: '1px 1px 0px #000000, -1px -1px 0px #000000, 1px -1px 0px #000000, -1px 1px 0px #000000',
            fontFamily: 'Consolas, "Lucida Console", "Courier New", monospace',
            fontSize: '16px',
            fontWeight: 'bold',
            letterSpacing: '0.5px',
            lineHeight: '1',
            userSelect: 'none',
            pointerEvents: 'none'
        });

        return el;
    }

    function createMenu() {
        const menuElement = document.createElement('div');

        Object.assign(menuElement.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: '1000000',

            width: MENU_WIDTH + 'px',
            height: MENU_HEIGHT + 'px',
            minWidth: MENU_WIDTH + 'px',
            maxWidth: MENU_WIDTH + 'px',
            minHeight: MENU_HEIGHT + 'px',
            maxHeight: MENU_HEIGHT + 'px',

            background: 'rgba(0,0,0,0.92)',
            border: '2px solid #fff',
            borderRadius: '8px',

            display: 'none',
            flexDirection: 'column',
            overflow: 'hidden',
            boxSizing: 'border-box',

            color: '#fff',
            fontFamily: 'Consolas, monospace',
            boxShadow: '0 0 15px rgba(0,0,0,0.8)'
        });

        const tabs = document.createElement('div');

        Object.assign(tabs.style, {
            display: 'flex',
            width: '100%',
            height: '36px',
            minHeight: '36px',
            flex: '0 0 36px',
            borderBottom: '1px solid #444',
            boxSizing: 'border-box'
        });

        tabs.innerHTML = `
            <div id="t-main">Главная</div>
            <div id="t-keys">Клавиши</div>
        `;

        tabs.querySelectorAll('div').forEach(tab => {
            Object.assign(tab.style, {
                flex: '1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 'bold',
                boxSizing: 'border-box'
            });
        });

        const content = document.createElement('div');
        content.id = 'm-content';

        Object.assign(content.style, {
            width: '100%',
            height: '150px',
            minHeight: '150px',
            maxHeight: '150px',
            flex: '0 0 150px',

            padding: '8px 14px',
            boxSizing: 'border-box',

            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            alignItems: 'stretch',

            overflow: 'hidden'
        });

        menuElement.append(tabs, content);

        tabs.querySelector('#t-main').onclick = () => switchTab('main');
        tabs.querySelector('#t-keys').onclick = () => switchTab('keys');

        return menuElement;
    }

    function switchTab(tab) {
        config.state.currentTab = tab;
        config.state.message = '';

        const main = menu.querySelector('#t-main');
        const keys = menu.querySelector('#t-keys');

        main.style.background = tab === 'main' ? '#444' : '#222';
        main.style.color = tab === 'main' ? '#fff' : '#777';

        keys.style.background = tab === 'keys' ? '#444' : '#222';
        keys.style.color = tab === 'keys' ? '#fff' : '#777';

        render();
    }

    function render() {
        const content = menu.querySelector('#m-content');
        content.replaceChildren();

        if (config.state.currentTab === 'main') {
            createButton(
                content,
                `FPS: ${config.state.showFps ? '[ВКЛ]' : '[ВЫКЛ]'}`,
                () => toggleFeature('fps'),
                63
            );

            createButton(
                content,
                `Пинг: ${config.state.showPing ? '[ВКЛ]' : '[ВЫКЛ]'}`,
                () => toggleFeature('ping'),
                63
            );

        } else {
            createKeyRow(content, 'Отображение FPS', 'fps');
            createKeyRow(content, 'Отображение PING', 'ping');
            createKeyRow(content, 'Открыть Меню', 'menu');
        }
    }

    function toggleFeature(type) {
        if (type === 'fps') {
            config.state.showFps = !config.state.showFps;
        } else if (type === 'ping') {
            config.state.showPing = !config.state.showPing;
        }

        updateVisibility();

        if (config.state.menuOpen) {
            render();
        }
    }

    function createButton(parent, text, action, height) {
        const btn = document.createElement('div');

        Object.assign(btn.style, {
            width: '100%',
            height: height + 'px',
            minHeight: height + 'px',
            maxHeight: height + 'px',
            flex: `0 0 ${height}px`,

            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',

            boxSizing: 'border-box',
            background: '#222',
            border: '1px solid #444',

            cursor: 'pointer',
            fontSize: '15px',
            fontWeight: 'bold'
        });

        btn.textContent = text;

        btn.onmouseenter = () => { btn.style.background = '#333'; };
        btn.onmouseleave = () => { btn.style.background = '#222'; };

        btn.onclick = action;
        parent.appendChild(btn);
    }

    function createKeyRow(parent, label, type) {
        const active = config.state.waitingForInput === type;
        const row = document.createElement('div');

        Object.assign(row.style, {
            width: '100%',
            height: '36px',
            minHeight: '36px',
            maxHeight: '36px',
            flex: '0 0 36px',

            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',

            padding: '0 9px',
            boxSizing: 'border-box',

            border: `1px solid ${
                active ? (config.state.message ? '#f44' : '#ff0') : '#444'
            }`,

            background: active ? '#333' : '#222',
            color: '#fff',

            cursor: 'pointer',
            fontSize: '12px'
        });

        const labelSpan = document.createElement('span');
        labelSpan.textContent = label;

        const keySpan = document.createElement('span');

        Object.assign(keySpan.style, {
            color: active ? '#ff0' : '#0f0',
            fontWeight: 'bold'
        });

        keySpan.textContent = active && config.state.message
            ? config.state.message
            : active
                ? '[НАЖМИТЕ КЛАВИШУ]'
                : `[${config.keys[type]}]`;

        row.append(labelSpan, keySpan);

        row.onclick = () => {
            config.state.waitingForInput = type;
            config.state.message = '';
            render();
        };

        parent.appendChild(row);
    }

    function updateVisibility() {
        if (fpsBox) {
            fpsBox.style.display = config.state.showFps ? 'block' : 'none';
        }
        if (pingBox) {
            pingBox.style.display = config.state.showPing ? 'block' : 'none';
        }
    }

    function handleKeyPress(e) {
        if (config.state.waitingForInput) {
            if (e.code === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();

                config.state.waitingForInput = null;
                config.state.message = '';
                render();
                return;
            }

            if (
                e.code === config.keys.menu &&
                config.state.waitingForInput !== 'menu'
            ) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();

                config.state.waitingForInput = null;
                config.state.message = '';

                toggleMenu();
                return;
            }

            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();

            if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
                return;
            }

            const target = config.state.waitingForInput;
            const newKey = e.code;

            if (newKey === 'Escape') {
                config.state.message = 'ЗАПРЕЩЕНО';
                render();
                return;
            }

            const conflict = Object.entries(config.keys).some(
                ([action, value]) => action !== target && value === newKey
            );

            if (conflict) {
                config.state.message = 'ЗАНЯТА!';
                render();
                return;
            }

            config.keys[target] = newKey;

            config.state.waitingForInput = null;
            config.state.message = '';

            render();
            return;
        }

        if (e.code === config.keys.fps) {
            e.preventDefault();
            toggleFeature('fps');
        } else if (e.code === config.keys.ping) {
            e.preventDefault();
            toggleFeature('ping');
        } else if (e.code === config.keys.menu) {
            e.preventDefault();
            toggleMenu();
        } else if (e.code === 'Escape' && config.state.menuOpen) {
            e.preventDefault();
            toggleMenu();
        }
    }

    function toggleMenu() {
        config.state.menuOpen = !config.state.menuOpen;

        menu.style.display = config.state.menuOpen ? 'flex' : 'none';

        if (!config.state.menuOpen) {
            config.state.waitingForInput = null;
            config.state.message = '';
        } else {
            switchTab(config.state.currentTab);
        }
    }

    function startFpsLoop(el) {
        let frames = 0;
        let lastTime = performance.now();

        function loop(now) {
            frames++;

            if (now - lastTime >= 1000) {
                if (config.state.showFps) {
                    el.textContent = `FPS: ${Math.round(
                        frames * 1000 / (now - lastTime)
                    )}`;
                }

                frames = 0;
                lastTime = now;
            }

            requestAnimationFrame(loop);
        }

        requestAnimationFrame(loop);
    }

    function startPingLoop(el) {
        function loop() {
            if (!config.state.showPing) {
                setTimeout(loop, 2000);
                return;
            }

            const start = performance.now();
            const img = new Image();
            let finished = false;

            const finish = () => {
                if (finished) return;
                finished = true;

                el.textContent =
                    `Ping: ${Math.round(performance.now() - start)} ms`;

                setTimeout(loop, 2000);
            };

            img.onload = finish;
            img.onerror = finish;
            img.src = '/favicon.ico?' + Math.random();
        }

        loop();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
