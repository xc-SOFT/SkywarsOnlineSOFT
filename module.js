(function () {
    'use strict';

    if (window.top === window.self) return;

    const config = {
        keys: {
            fps: 'Numpad3',
            ping: 'Numpad2',
            menu: 'Numpad8',
            kills: 'Numpad1'
        },
        state: {
            showFps: true,
            showPing: true,
            showKills: true,
            menuOpen: false,
            currentTab: 'main',
            waitingForInput: null,
            message: '',
            
            // Состояние игры
            kills: 0,
            matchState: 'unknown' // 'unknown' | 'lobby' | 'game'
        }
    };

    const MENU_WIDTH = 280;
    const MENU_HEIGHT = 190;

    const PING_INTERVAL = 2000;
    const PING_TIMEOUT = 3000;

    let fpsBox;
    let pingBox;
    let killsBox;
    let menu;

    let pingTimer = null;
    let pingAbort = null;

    // Оригинальные методы консоли
    let origLog = null;
    let origWarn = null;
    let origInfo = null;

    function init() {
        // Создаем HUD
        fpsBox = createOverlay('FPS: --', 'left', 'hud-fps', '6px');
        killsBox = createOverlay('Kills: 0 [--]', 'left', 'hud-kills', '30px');
        pingBox = createOverlay('Ping: -- ms', 'right', 'hud-ping', '6px');
        menu = createMenu();

        (document.body || document.documentElement).append(fpsBox, killsBox, pingBox, menu);

        startFpsLoop(fpsBox);
        startPingLoop(pingBox);
        startConsoleSniffer();

        window.addEventListener('keydown', e => {
            handleKeyPress(e);
        }, true);

        window.addEventListener('pagehide', cleanup);

        updateVisibility();
    }

    function cleanup() {
        if (pingTimer) {
            clearTimeout(pingTimer);
            pingTimer = null;
        }

        if (pingAbort) {
            pingAbort.abort();
            pingAbort = null;
        }

        // Восстанавливаем оригинальные методы консоли
        if (origLog) { console.log = origLog; origLog = null; }
        if (origWarn) { console.warn = origWarn; origWarn = null; }
        if (origInfo) { console.info = origInfo; origInfo = null; }
    }

    function createOverlay(text, side, id, top) {
        const el = document.createElement('div');
        el.id = id;
        el.textContent = text;

        Object.assign(el.style, {
            position: 'fixed',
            top: top,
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

    // ==========================================
    // ПЕРЕХВАТ КОНСОЛИ
    // ==========================================
    function startConsoleSniffer() {
        origLog = console.log;
        origWarn = console.warn;
        origInfo = console.info;

        const wrapper = (origFn) => {
            return function (...args) {
                // Вызываем оригинальный метод, чтобы консоль браузера не ломалась
                if (origFn) origFn.apply(console, args);

                // Формируем строку для парсинга
                const msg = args
                    .map(a => (typeof a === 'string' ? a : JSON.stringify(a)))
                    .join(' ');

                processConsoleMessage(msg);
            };
        };

        console.log = wrapper(origLog);
        console.warn = wrapper(origWarn);
        console.info = wrapper(origInfo);
    }

    function processConsoleMessage(msg) {
        // 1. Начало игры (автоматический сброс счетчика)
        if (msg.includes('Starting game')) {
            config.state.matchState = 'game';
            config.state.kills = 0;
            updateKillsHUD();
            return;
        }

        // 2. Лобби
        if (msg.includes('LobbyScene')) {
            config.state.matchState = 'lobby';
            updateKillsHUD();
            return;
        }

        // 3. Выход из катки
        if (msg.includes('MainScene')) {
            config.state.matchState = 'unknown'; // или 'lobby'
            updateKillsHUD();
            return;
        }

        // 4. Жесткий парсинг киллов "Add 2"
        // Ищем строго начало строки или пробел, затем "Add", пробел(ы) и число.
        const killMatch = msg.match(/(?:^|\s)Add\s+(\d+)(?:$|\s)/);
        
        if (killMatch) {
            // Считаем киллы ТОЛЬКО если мы в катке (защита от ложных срабатываний)
            if (config.state.matchState === 'game') {
                const amount = parseInt(killMatch[1], 10);
                if (!isNaN(amount)) {
                    config.state.kills += amount;
                    updateKillsHUD();
                }
            }
        }
    }

    function updateKillsHUD() {
        if (!killsBox) return;
        
        let stateStr = '--';
        if (config.state.matchState === 'lobby') stateStr = 'Лобби';
        else if (config.state.matchState === 'game') stateStr = 'Катка';

        killsBox.textContent = `Kills: ${config.state.kills} [${stateStr}]`;
    }

    // ==========================================
    // МЕНЮ
    // ==========================================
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

        const tabMain = document.createElement('div');
        tabMain.id = 't-main';
        tabMain.textContent = 'Главная';

        const tabKeys = document.createElement('div');
        tabKeys.id = 't-keys';
        tabKeys.textContent = 'Клавиши';

        tabs.append(tabMain, tabKeys);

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

            overflowY: 'auto',
            overflowX: 'hidden'
        });

        menuElement.append(tabs, content);

        tabMain.onclick = () => { switchTab('main'); };
        tabKeys.onclick = () => { switchTab('keys'); };

        return menuElement;
    }

    function switchTab(tab) {
        config.state.currentTab = tab;
        config.state.message = '';
        config.state.waitingForInput = null;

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
            createButton(content, `FPS: ${config.state.showFps ? '[ВКЛ]' : '[ВЫКЛ]'}`, () => toggleFeature('fps'), 46);
            createButton(content, `Пинг: ${config.state.showPing ? '[ВКЛ]' : '[ВЫКЛ]'}`, () => toggleFeature('ping'), 46);
            createButton(content, `Убийства: ${config.state.showKills ? '[ВКЛ]' : '[ВЫКЛ]'}`, () => toggleFeature('kills'), 46);
        } else {
            createKeyRow(content, 'Отображение FPS', 'fps');
            createKeyRow(content, 'Отображение PING', 'ping');
            createKeyRow(content, 'Отображение УБИЙСТВ', 'kills');
            createKeyRow(content, 'Открыть Меню', 'menu');
        }
    }

    function toggleFeature(type) {
        if (type === 'fps') config.state.showFps = !config.state.showFps;
        else if (type === 'ping') config.state.showPing = !config.state.showPing;
        else if (type === 'kills') config.state.showKills = !config.state.showKills;

        updateVisibility();
        if (config.state.menuOpen) render();
    }

    function createButton(parent, text, action, height) {
        const btn = document.createElement('div');
        Object.assign(btn.style, {
            width: '100%', height: height + 'px', minHeight: height + 'px', maxHeight: height + 'px', flex: `0 0 ${height}px`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxSizing: 'border-box', background: '#222', border: '1px solid #444',
            cursor: 'pointer', fontSize: '14px', fontWeight: 'bold'
        });
        btn.textContent = text;
        btn.onmouseenter = () => btn.style.background = '#333';
        btn.onmouseleave = () => btn.style.background = '#222';
        btn.onclick = action;
        parent.appendChild(btn);
    }

    function createKeyRow(parent, label, type) {
        const active = config.state.waitingForInput === type;
        const row = document.createElement('div');

        Object.assign(row.style, {
            width: '100%', height: '36px', minHeight: '36px', maxHeight: '36px', flex: '0 0 36px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '0 9px', boxSizing: 'border-box',
            border: `1px solid ${active ? (config.state.message ? '#f44' : '#ff0') : '#444'}`,
            background: active ? '#333' : '#222', color: '#fff',
            cursor: 'pointer', fontSize: '12px'
        });

        const labelSpan = document.createElement('span');
        labelSpan.textContent = label;

        const keySpan = document.createElement('span');
        Object.assign(keySpan.style, { color: active ? '#ff0' : '#0f0', fontWeight: 'bold' });
        keySpan.textContent = active && config.state.message ? config.state.message : active ? '[НАЖМИТЕ КЛАВИШУ]' : `[${config.keys[type]}]`;

        row.append(labelSpan, keySpan);
        row.onclick = () => {
            config.state.waitingForInput = type;
            config.state.message = '';
            render();
        };

        parent.appendChild(row);
    }

    function updateVisibility() {
        if (fpsBox) fpsBox.style.display = config.state.showFps ? 'block' : 'none';
        if (pingBox) pingBox.style.display = config.state.showPing ? 'block' : 'none';
        if (killsBox) killsBox.style.display = config.state.showKills ? 'block' : 'none';
    }

    // ==========================================
    // ВВОД И ХОТКЕИ
    // ==========================================
    function handleKeyPress(e) {
        if (config.state.waitingForInput) {
            if (e.code === 'Escape') {
                e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
                config.state.waitingForInput = null;
                config.state.message = '';
                render();
                return;
            }

            if (e.code === config.keys.menu && config.state.waitingForInput !== 'menu') {
                e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
                config.state.waitingForInput = null;
                config.state.message = '';
                toggleMenu();
                return;
            }

            e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();

            if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;

            const target = config.state.waitingForInput;
            const newKey = e.code;

            const conflict = Object.entries(config.keys).some(([action, value]) => action !== target && value === newKey);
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

        if (e.code === config.keys.fps) { e.preventDefault(); toggleFeature('fps'); }
        else if (e.code === config.keys.ping) { e.preventDefault(); toggleFeature('ping'); }
        else if (e.code === config.keys.kills) { e.preventDefault(); toggleFeature('kills'); }
        else if (e.code === config.keys.menu) { e.preventDefault(); toggleMenu(); }
        else if (e.code === 'Escape' && config.state.menuOpen) { e.preventDefault(); toggleMenu(); }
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

    // ==========================================
    // FPS И PING
    // ==========================================
    function startFpsLoop(el) {
        let frames = 0;
        let lastTime = performance.now();

        function loop(now) {
            frames++;
            if (now - lastTime >= 1000) {
                if (config.state.showFps) {
                    el.textContent = `FPS: ${Math.round(frames * 1000 / (now - lastTime))}`;
                }
                frames = 0;
                lastTime = now;
            }
            requestAnimationFrame(loop);
        }
        requestAnimationFrame(loop);
    }

    function startPingLoop(el) {
        async function measure() {
            const controller = new AbortController();
            pingAbort = controller;
            const timeoutId = setTimeout(() => controller.abort(), PING_TIMEOUT);
            const start = performance.now();

            try {
                await fetch(location.href, {
                    method: 'HEAD',
                    cache: 'no-store',
                    credentials: 'omit',
                    signal: controller.signal
                });
                el.textContent = `Ping: ${Math.round(performance.now() - start)} ms`;
            } catch (err) {
                el.textContent = err && err.name === 'AbortError' ? 'Ping: timeout' : 'Ping: error';
            } finally {
                clearTimeout(timeoutId);
                pingAbort = null;
                if (config.state.showPing) pingTimer = setTimeout(measure, PING_INTERVAL);
            }
        }

        function loop() {
            if (!config.state.showPing) {
                pingTimer = setTimeout(loop, PING_INTERVAL);
                return;
            }
            measure();
        }
        loop();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
