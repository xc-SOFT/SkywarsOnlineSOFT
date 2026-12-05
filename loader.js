// ==UserScript==
// @name         Yandex Games FPS and Ping
// @namespace    YandexGamesFPSandPING
// @version      2.0
// @description  Yandex Games FPS and Ping
// @match        *://*/*
// @allFrames    true
// @grant        GM_xmlhttpRequest
// @connect      raw.githubusercontent.com
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // Не запускаем HUD в главном окне браузерной страницы
    if (window.top === window.self) return;

    // Проверяем, что iframe открыт со страницы Яндекс Игр
    let referrer;

    try {
        referrer = new URL(document.referrer);
    } catch (error) {
        return;
    }

    const allowedHost =
        referrer.hostname === 'yandex.ru' ||
        referrer.hostname.endsWith('.yandex.ru') ||
        referrer.hostname === 'yandex.com' ||
        referrer.hostname.endsWith('.yandex.com');

    if (!allowedHost || !referrer.pathname.startsWith('/games/')) {
        return;
    }

    if (window.__FPS_PING_LOADED__) return;
    window.__FPS_PING_LOADED__ = true;

    const SCRIPT_URL =
        'https://raw.githubusercontent.com/xc-SOFT/SkywarsOnlineSOFT/refs/heads/main/module.js';

    console.log('[FPSandPING] Загрузка скрипта...');

    // Создаём уникальный URL с несколькими параметрами
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    const cacheBuster = `?t=${timestamp}&r=${random}&_=${timestamp}`;
    const urlWithCacheBuster = SCRIPT_URL + cacheBuster;

    console.log('[FPSandPING] URL загрузки:', urlWithCacheBuster);

    GM_xmlhttpRequest({
        method: 'GET',
        url: urlWithCacheBuster,
        timeout: 20000,
        headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0',
            'Pragma': 'no-cache',
            'Expires': 'Thu, 01 Jan 1970 00:00:00 GMT',
            'If-Modified-Since': 'Sat, 29 Oct 1994 19:43:31 GMT'
        },
        overrideMimeType: 'text/javascript; charset=utf-8',

        onload(response) {
            if (response.status !== 200) {
                console.error('[FPSandPING] HTTP:', response.status);
                console.error('[FPSandPING] Response:', response.responseText);
                return;
            }

            // Проверяем, что получили не пустой ответ
            if (!response.responseText || response.responseText.trim().length === 0) {
                console.error('[FPSandPING] Пустой ответ от сервера');
                return;
            }

            try {
                const execute = new Function(response.responseText);
                execute();

                console.log('[FPSandPING] Скрипт запущен успешно');
                console.log('[FPSandPING] Размер скрипта:', response.responseText.length, 'символов');
            } catch (error) {
                console.error('[FPSandPING] Ошибка запуска:', error);
                console.error('[FPSandPING] Текст ошибки:', error.message);
            }
        },

        onerror(error) {
            console.error('[FPSandPING] Ошибка загрузки:', error);
            console.error('[FPSandPING] Детали ошибки:', JSON.stringify(error));
        },

        ontimeout() {
            console.error('[FPSandPING] Тайм-аут загрузки');
        }
    });
})();
