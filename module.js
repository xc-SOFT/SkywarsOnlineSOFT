(function () {
    'use strict';

    // ==========================================
    // УНИВЕРСАЛЬНАЯ ИНИЦИАЛИЗАЦИЯ ДЛЯ ЛОАДЕРА
    // ==========================================
    
    const isTop = window.top === window.self;
    
    // Функция запуска модуля в целевом контексте (iframe игры)
    function initModule(targetWin, targetDoc) {
        if (targetWin.__FPS_PING_MODULE_LOADED__) return;
        targetWin.__FPS_PING_MODULE_LOADED__ = true;

        const config = {
            keys: {
                fps: 'Numpad3',
                ping: 'Numpad2',
                menu: 'Numpad8',
                zoom: 'Backquote' // Клавиша Ё / ~ по умолчанию
            },
            state: {
                showFps: true,
                showPing: true,
                menuOpen: false,
                currentTab: 'main',
                waitingForInput: null,
                message: '',
                isZoomed: false
            }
        };

        const MENU_WIDTH = 280;
        const MENU_HEIGHT = 225;

        let fpsBox, pingBox, menu, zoomWrapper;

        function init() {
            // 1. Создаем обертку для зума
            zoomWrapper = targetDoc.createElement('div');
            Object.assign(zoomWrapper.style, {
                position: 'fixed',
                top: '0', left: '0',
                width: '100%', height: '100%',
                zIndex: '0', // Ниже HUD
                transformOrigin: 'center center',
                transition: 'transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
                overflow: 'hidden',
                pointerEvents: 'none'
            });

            // 2. Перемещаем контент игры внутрь обертки
            const bodyChildren = Array.from(targetDoc.body.children);
            bodyChildren.forEach(child => {
                if (['hud-fps', 'hud-ping', 'cheat-menu'].includes(child.id)) return;
                zoomWrapper.appendChild(child);
            });
            targetDoc.body.appendChild(zoomWrapper);

            // 3. Создаем HUD элементы
            fpsBox = createOverlay('FPS: --', 'left', 'hud-fps');
            pingBox = createOverlay('Ping: -- ms', 'right', 'hud-ping');
            menu = createMenu();

            targetDoc.body.append(fpsBox, pingBox, menu);

            startFpsLoop(fpsBox);
            startPingLoop(pingBox);

            // 4. Вешаем слушатель клавиш на целевое окно
            targetWin.addEventListener('keydown', e => handleKeyPress(e), true);

            updateVisibility();
        }

        function applyZoom() {
            if (!zoomWrapper) return;
            zoomWrapper.style.transform = config.state.isZoomed ? 'scale(1.8)' : 'scale(1)';
        }

        function createOverlay(text, side, id) {
            const el = targetDoc.createElement('div');
            el.id = id;
            el.textContent = text;
            Object.assign(el.style, {
                position: 'fixed', top: '6px', [side]: '8px', zIndex: '999999',
                color: '#ffffff',
                textShadow: '1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000',
                fontFamily: 'Consolas, monospace', fontSize: '16px', fontWeight: 'bold',
                letterSpacing: '0.5px', lineHeight: '1', userSelect: 'none', pointerEvents: 'none'
            });
            return el;
        }

        function createMenu() {
            const m = targetDoc.createElement('div');
            m.id = 'cheat-menu';
            Object.assign(m.style, {
                position: 'fixed', top: '50%', left: '50%',
                transform: 'translate(-50%, -50%)', zIndex: '1000000',
                width: MENU_WIDTH + 'px', height: MENU_HEIGHT + 'px',
                background: 'rgba(0,0,0,0.92)', border: '2px solid #fff', borderRadius: '8px',
                display: 'none', flexDirection: 'column', overflow: 'hidden',
                boxSizing: 'border-box', color: '#fff', fontFamily: 'Consolas, monospace',
                boxShadow: '0 0 15px rgba(0,0,0,0.8)'
            });

            const tabs = targetDoc.createElement('div');
            Object.assign(tabs.style, {
                display: 'flex', width: '100%', height: '36px', flex: '0 0 36px',
                borderBottom: '1px solid #444', boxSizing: 'border-box'
            });
            tabs.innerHTML = `<div id="t-main">Главная</div><div id="t-keys">Клавиши</div>`;
            tabs.querySelectorAll('div').forEach(tab => {
                Object.assign(tab.style, {
                    flex: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer', fontSize: '13px', fontWeight: 'bold', boxSizing: 'border-box'
                });
            });

            const content = targetDoc.createElement('div');
            content.id = 'm-content';
            Object.assign(content.style, {
                width: '100%', height: '185px', flex: '0 0 185px', padding: '8px 14px',
                boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
                justifyContent: 'space-between', alignItems: 'stretch',
                overflowY: 'auto', overflowX: 'hidden'
            });

            m.append(tabs, content);
            tabs.querySelector('#t-main').onclick = () => switchTab('main');
            tabs.querySelector('#t-keys').onclick = () => switchTab('keys');
            return m;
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
                createButton(content, `FPS: ${config.state.showFps ? '[ВКЛ]' : '[ВЫКЛ]'}`, () => toggleFeature('fps'), 45);
                createButton(content, `Пинг: ${config.state.showPing ? '[ВКЛ]' : '[ВЫКЛ]'}`, () => toggleFeature('ping'), 45);
                createButton(content, `Зум (1.8x): ${config.state.isZoomed ? '[ВКЛ]' : '[ВЫКЛ]'}`, () => toggleFeature('zoom'), 45);
            } else {
                createKeyRow(content, 'Отображение FPS', 'fps');
                createKeyRow(content, 'Отображение PING', 'ping');
                createKeyRow(content, 'Открыть Меню', 'menu');
                createKeyRow(content, 'Приближение (Зум)', 'zoom');
            }
        }

        function toggleFeature(type) {
            if (type === 'fps') config.state.showFps = !config.state.showFps;
            else if (type === 'ping') config.state.showPing = !config.state.showPing;
            else if (type === 'zoom') {
                config.state.isZoomed = !config.state.isZoomed;
                applyZoom();
            }
            updateVisibility();
            if (config.state.menuOpen) render();
        }

        function createButton(parent, text, action, height) {
            const btn = targetDoc.createElement('div');
            Object.assign(btn.style, {
                width: '100%', height: height + 'px', flex: `0 0 ${height}px`,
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
            const row = targetDoc.createElement('div');
            Object.assign(row.style, {
                width: '100%', height: '36px', flex: '0 0 36px',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '0 9px', boxSizing: 'border-box',
                border: `1px solid ${active ? (config.state.message ? '#f44' : '#ff0') : '#444'}`,
                background: active ? '#333' : '#222', color: '#fff',
                cursor: 'pointer', fontSize: '12px', marginBottom: '4px'
            });
            const lbl = targetDoc.createElement('span');
            lbl.textContent = label;
            const key = targetDoc.createElement('span');
            Object.assign(key.style, { color: active ? '#ff0' : '#0f0', fontWeight: 'bold' });
            key.textContent = active && config.state.message ? config.state.message 
                : active ? '[НАЖМИТЕ КЛАВИШУ]' : `[${config.keys[type]}]`;
            row.append(lbl, key);
            row.onclick = () => { config.state.waitingForInput = type; config.state.message = ''; render(); };
            parent.appendChild(row);
        }

        function updateVisibility() {
            if (fpsBox) fpsBox.style.display = config.state.showFps ? 'block' : 'none';
            if (pingBox) pingBox.style.display = config.state.showPing ? 'block' : 'none';
        }

        function handleKeyPress(e) {
            if (config.state.waitingForInput) {
                if (e.code === 'Escape') {
                    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
                    config.state.waitingForInput = null; config.state.message = ''; render(); return;
                }
                if (e.code === config.keys.menu && config.state.waitingForInput !== 'menu') {
                    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
                    config.state.waitingForInput = null; config.state.message = ''; toggleMenu(); return;
                }
                e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
                if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
                
                const target = config.state.waitingForInput;
                const newKey = e.code;
                const conflict = Object.entries(config.keys).some(([a, v]) => a !== target && v === newKey);
                
                if (conflict) { config.state.message = 'ЗАНЯТА!'; render(); return; }
                
                config.keys[target] = newKey;
                config.state.waitingForInput = null; config.state.message = ''; render();
                return;
            }

            if (e.code === config.keys.fps) { e.preventDefault(); toggleFeature('fps'); }
            else if (e.code === config.keys.ping) { e.preventDefault(); toggleFeature('ping'); }
            else if (e.code === config.keys.zoom) { e.preventDefault(); toggleFeature('zoom'); }
            else if (e.code === config.keys.menu) { e.preventDefault(); toggleMenu(); }
            else if (e.code === 'Escape' && config.state.menuOpen) { e.preventDefault(); toggleMenu(); }
        }

        function toggleMenu() {
            config.state.menuOpen = !config.state.menuOpen;
            menu.style.display = config.state.menuOpen ? 'flex' : 'none';
            if (!config.state.menuOpen) { config.state.waitingForInput = null; config.state.message = ''; }
            else { switchTab(config.state.currentTab); }
        }

        function startFpsLoop(el) {
            let frames = 0, lastTime = performance.now();
            function loop(now) {
                frames++;
                if (now - lastTime >= 1000) {
                    if (config.state.showFps) el.textContent = `FPS: ${Math.round(frames * 1000 / (now - lastTime))}`;
                    frames = 0; lastTime = now;
                }
                requestAnimationFrame(loop);
            }
            requestAnimationFrame(loop);
        }

        function startPingLoop(el) {
            function loop() {
                if (!config.state.showPing) { setTimeout(loop, 2000); return; }
                const start = performance.now();
                const img = new Image();
                let finished = false;
                const finish = () => {
                    if (finished) return; finished = true;
                    el.textContent = `Ping: ${Math.round(performance.now() - start)} ms`;
                    setTimeout(loop, 2000);
                };
                img.onload = finish; img.onerror = finish;
                img.src = targetWin.location.origin + '/favicon.ico?' + Math.random();
            }
            loop();
        }

        if (targetDoc.readyState === 'loading') {
            targetDoc.addEventListener('DOMContentLoaded', init, { once: true });
        } else {
            init();
        }
    }

    // ==========================================
    // ТОЧКА ВХОДА (РАБОТАЕТ И В TOP, И В IFRAME)
    // ==========================================
    
    if (isTop) {
        // Лоадер запустил нас в главном окне. Ищем iframe игры.
        function findAndInject() {
            const frame = document.querySelector('iframe[src*="yandex.net"], iframe[src*="yandex.ru/games"]');
            if (frame && frame.contentWindow && frame.contentDocument) {
                try {
                    initModule(frame.contentWindow, frame.contentDocument);
                } catch (e) {
                    console.warn('[FPS/PING] Не удалось внедриться в iframe (CORS/загрузка):', e);
                    setTimeout(findAndInject, 1000);
                }
            } else {
                setTimeout(findAndInject, 500);
            }
        }
        
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', findAndInject, { once: true });
        } else {
            findAndInject();
        }
    } else {
        // Если скрипт попал в iframe напрямую (fallback)
        initModule(window, document);
    }

})();
