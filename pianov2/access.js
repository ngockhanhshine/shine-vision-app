(() => {
    const shineOrigin = 'https://shinevisionapp.com';
    const loginPage = shineOrigin + '/index.html#login-section';
    const sessionKey = 'user_login';
    const sessionDuration = 24 * 60 * 60 * 1000;

    if (location.origin !== shineOrigin) {
        const isWww = location.hostname === 'www.shinevisionapp.com';
        location.replace(isWww ? shineOrigin + location.pathname + location.search + location.hash : loginPage);
        return;
    }

    function readSession() {
        try {
            const session = JSON.parse(localStorage.getItem(sessionKey));
            const loginTime = Number(session?.loginTime);
            const age = Date.now() - loginTime;
            if (loginTime > 0 && age >= 0 && age < sessionDuration) return session;
            localStorage.removeItem(sessionKey);
        } catch {
            // An unreadable session must not unlock the game.
            try { localStorage.removeItem(sessionKey); } catch {}
        }
        return null;
    }

    function blockShortcuts(event) {
        const key = event.key.toLowerCase();
        const save = (event.ctrlKey || event.metaKey) && (key === 's' || key === 'u');
        const downloads = (event.ctrlKey && key === 'j')
            || (event.metaKey && event.shiftKey && key === 'j')
            || (event.metaKey && event.altKey && key === 'l');
        const inspect = ['i', 'j', 'c', 'k', 'u'].includes(key)
            && ((event.ctrlKey && event.shiftKey) || (event.metaKey && event.altKey));
        if (key === 'f12' || save || downloads || inspect) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }

    window.PianoAccess = {
        start(onSignOut) {
            const session = readSession();
            if (!session || typeof checkAuth !== 'function' || !checkAuth()) {
                location.replace(loginPage);
                return null;
            }

            let leaving = false;
            let timer;
            let dockedChecks = 0;
            const mobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
                || matchMedia('(hover: none) and (pointer: coarse)').matches;

            function signOut(invalidate = false) {
                if (leaving) return;
                leaving = true;
                clearInterval(timer);
                if (invalidate) {
                    try { localStorage.removeItem(sessionKey); } catch {}
                }
                try { onSignOut(); } finally { location.replace(loginPage); }
            }

            function verifySession() {
                const active = readSession();
                if (!active || active.loginTime !== session.loginTime || active.username !== session.username) {
                    signOut();
                }
            }

            function checkDesktopTools() {
                if (mobile || leaving || document.hidden
                    || window.outerWidth <= 0 || window.outerHeight <= 0) return;

                const docked = window.outerWidth - window.innerWidth > 160
                    || window.outerHeight - window.innerHeight > 200;
                dockedChecks = docked ? dockedChecks + 1 : 0;
                if (dockedChecks >= 2) {
                    signOut(true);
                    return;
                }

                if (!document.hasFocus()) return;
                const before = performance.now();
                debugger;
                if (performance.now() - before > 350) signOut(true);
            }

            addEventListener('keydown', blockShortcuts, true);
            addEventListener('storage', (event) => {
                if (event.key === sessionKey || event.key === null) verifySession();
            });
            addEventListener('focus', verifySession);
            addEventListener('pageshow', verifySession);
            document.addEventListener('visibilitychange', verifySession);
            timer = setInterval(() => {
                verifySession();
                checkDesktopTools();
            }, 1000);
            return session;
        }
    };
})();
