(function () {
    'use strict';

    if (window.top === window.self) return;

    const config = {
        keys: {
            fps: 'Numpad3',
            ping: 'Numpad2',
            menu: 'Numpad8',
            zoom: 'Backquote'   // Ё / ` — приближение камеры (удержание)
        },
        state: {
            showFps: true,
            showPing: true,
            menuOpen: false,
            currentTab: 'main',
            waitingForInput: null,
            message: '',
            zooming: false,
            zoomLevel: 1.0
        },
        zoom: {
            step: 0.05,        // шаг изменения при удержании
            min: 0.4,          // минимальный зум (отдаление)
            max: 2.5,          // максимальный зум (приближение)
            interval: 16       // мс между шагами (≈60 fps)
        }
    };

    const MENU_WIDTH = 280;
    const MENU_HEIGHT = 190;

    let fpsBox;
    let pingBox;
    let menu;
    let zoomTimer = null;

    function init() {
        fpsBox = createOverlay('FPS: --', 'left', 'hud-fps');
        pingBox = createOverlay('Ping: -- ms', 'right', 'hud-ping');
        menu = createMenu();

        document.body.append(fpsBox, pingBox, menu);

        startFpsLoop(fpsBox);
        startPingLoop(pingBox);

        window.addEventListener('keydown', e => handleKeyPress(e), true);
        window.addEventListener('keyup', e => handleKeyRelease(e), true);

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
            createKeyRow(content, 'Приближение (удерж.)', 'zoom');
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

    // ===== ЗУМ КАМЕРЫ =====
    function startZoom() {
        if (config.state.zooming) return;
        config.state.zooming = true;

        zoomTimer = setInterval(() => {
            if (!config.state.zooming) return;
            if (config.state.zoomLevel >= config.zoom.max) {
                config.state.zoomLevel = config.zoom.max;
                return;
            }
            config.state.zoomLevel = Math.min(
                config.zoom.max,
                config.state.zoomLevel + config.zoom.step
            );
            applyZoom();
        }, config.zoom.interval);
    }

    function stopZoom() {
        if (!config.state.zooming) return;
        config.state.zooming = false;

        if (zoomTimer) {
            clearInterval(zoomTimer);
            zoomTimer = null;
        }

        // Плавный возврат к 1.0
        const returnTimer = setInterval(() => {
            if (config.state.zoomLevel > 1.0) {
                config.state.zoomLevel = Math.max(
                    1.0,
                    config.state.zoomLevel - config.zoom.step
                );
                applyZoom();
            } else if (config.state.zoomLevel < 1.0) {
                config.state.zoomLevel = Math.min(
                    1.0,
                    config.state.zoomLevel + config.zoom.step
                );
                applyZoom();
            } else {
                clearInterval(returnTimer);
            }
        }, config.zoom.interval);
    }

    function applyZoom() {
        // Меняем FOV/масштаб камеры в игре через CSS-трансформацию canvas,
        // если игра не предоставляет API. Это безопасный fallback.
        const canvas = document.querySelector('canvas');
        if (!canvas) return;

        const z = config.state.zoomLevel;
        canvas.style.transformOrigin = 'center center';
        canvas.style.transform = `scale(${z})`;
        canvas.style.transition = 'transform 0.05s linear';
    }

    // ===== ОБРАБОТКА КЛАВИШ =====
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

            // Нельзя назначать Escape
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
        } else if (e.code === config.keys.zoom) {
            e.preventDefault();
            startZoom();
        } else if (e.code === 'Escape' && config.state.menuOpen) {
            e.preventDefault();
            toggleMenu();
        }
    }

    function handleKeyRelease(e) {
        if (e.code === config.keys.zoom) {
            stopZoom();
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
