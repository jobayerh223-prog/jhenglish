/* Brand + "cards never scroll" helpers */
(function () {
    'use strict';
    // Shrink the card view to fit the screen instead of scrolling
    const main = document.getElementById('mainContainer');
    let raf = 0, busy = false;
    function fitOne(sec) {
        if (!sec || sec.classList.contains('hidden')) return;
        sec.style.zoom = ''; sec.style.minHeight = '';
        if (document.body.classList.contains('phrase-video-mode') && sec.id === 'phraseSection') return;
        const s = sec.scrollHeight, c = main.clientHeight - (parseFloat(getComputedStyle(main).paddingBottom) || 0);
        if (c > 0 && s > c + 1) { sec.style.minHeight = '0'; sec.style.zoom = Math.max(0.5, c / s - 0.01).toFixed(3); }
    }
    function fit() {
        if (busy) return; busy = true;
        fitOne(document.getElementById('wordSection')); fitOne(document.getElementById('phraseSection'));
        busy = false;
    }
    function schedule() { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); }
    window.BrandFit = schedule;
    window.addEventListener('resize', schedule);
    ['wordSection', 'phraseSection'].forEach(id => {
        const sec = document.getElementById(id); if (!sec) return;
        new MutationObserver(schedule).observe(sec, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    });
    document.addEventListener('click', () => setTimeout(schedule, 60));
    schedule(); setTimeout(schedule, 400);

    // ---------- phones: category dropdown in the header + bottom navigation ----------
    const $ = id => document.getElementById(id);
    const mq = window.matchMedia('(max-width: 767px)');
    const catBtn = $('mobileCatBtn'), catLabel = $('mobileCatLabel'), srcLabel = $('categoryDropdownLabel'), nav = $('mobileNav');
    function measure() { const h = $('homeHeaderContainer'); if (h) document.documentElement.style.setProperty('--mh', Math.round(h.getBoundingClientRect().bottom) + 'px'); }
    function syncLabel() { if (catLabel && srcLabel) catLabel.textContent = (srcLabel.textContent || '').trim() || 'Categories'; }
    function syncNav() {
        if (!nav) return;
        const on = isRightSidebarOpen ? 'settings' : (currentSectionMode === 'phrase' ? 'phrase' : 'word');
        nav.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === on));
        if (catBtn) catBtn.setAttribute('aria-expanded', String(!!isLeftSidebarOpen && mq.matches));
    }
    if (catBtn && nav) {
        if (srcLabel) new MutationObserver(syncLabel).observe(srcLabel, { childList: true, characterData: true, subtree: true });
        syncLabel(); measure(); window.addEventListener('resize', measure); setTimeout(measure, 300);
        catBtn.addEventListener('click', e => {
            e.stopPropagation();
            if (isRightSidebarOpen) setRightSidebar(false);
            setLeftSidebar(!isLeftSidebarOpen); syncNav();
        });
        nav.addEventListener('click', e => {
            const b = e.target.closest('button'); if (!b) return;
            const t = b.dataset.tab;
            if (isLeftSidebarOpen) setLeftSidebar(false);
            if (t === 'settings') { setRightSidebar(!isRightSidebarOpen); }
            else {
                if (isRightSidebarOpen) setRightSidebar(false);
                const btn = $(t === 'phrase' ? 'phraseViewBtn' : 'wordViewBtn'); if (btn) btn.click();
            }
            syncNav(); schedule();
        });
        document.addEventListener('click', e => {                         // tap outside closes the dropdown
            if (!mq.matches || !isLeftSidebarOpen) return;
            const sb = $('leftSidebar');
            if (sb && !sb.contains(e.target) && !catBtn.contains(e.target)) { setLeftSidebar(false); syncNav(); }
        });
        ['sectionToggle', 'leftSidebar', 'rightSidebar'].forEach(id => { const n = $(id); if (n) new MutationObserver(syncNav).observe(n, { attributes: true, subtree: id === 'sectionToggle', attributeFilter: ['class'] }); });
        syncNav();
    }

    // ---------- header tools: Progress popup, Timer, Theme; dark mode switch in Settings ----------
    const hdrProgress = $('hdrProgressBtn'), progPop = $('progressPopup');
    function placePopup(pop) {
        const mh = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--mh')) || 62;
        pop.style.top = (mh + 8) + 'px'; pop.style.bottom = 'auto';
        if (mq.matches) { pop.style.left = '10px'; pop.style.right = '10px'; pop.style.width = 'auto'; }
        else { pop.style.left = 'auto'; pop.style.right = '16px'; }
        pop.style.zIndex = '90'; pop.style.maxHeight = 'calc(100dvh - ' + (mh + 24) + 'px)'; pop.style.overflowY = 'auto';
    }
    function closeProgress() { if (progPop) progPop.classList.add('hidden'); if (hdrProgress) hdrProgress.setAttribute('aria-expanded', 'false'); }
    function closeToolPopups() { ['leftThemePopup', 'timerFlyoutPopup'].forEach(id => { const n = $(id); if (n) n.classList.add('hidden'); }); }
    if (hdrProgress && progPop) {
        hdrProgress.addEventListener('click', e => {
            e.stopPropagation();
            const open = progPop.classList.contains('hidden');
            closeToolPopups();
            if (open) { placePopup(progPop); progPop.classList.remove('hidden'); } else progPop.classList.add('hidden');
            hdrProgress.setAttribute('aria-expanded', String(open));
        });
        $('progressPopupClose').addEventListener('click', closeProgress);
        document.addEventListener('click', e => { if (!progPop.classList.contains('hidden') && !progPop.contains(e.target) && !hdrProgress.contains(e.target)) closeProgress(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') closeProgress(); });
        window.addEventListener('resize', () => { if (!progPop.classList.contains('hidden')) placePopup(progPop); });
    }
    // phones: floating timer + theme icons (open the app's own popups above the icons; hide after 10 s)
    const fab = $('mobileFab');
    if (fab) {
        let fabTimer = 0;
        const toggle = $('fabToggle');
        function fabShow(show) {
            fab.classList.toggle('collapsed', !show);
            toggle.setAttribute('aria-expanded', String(show));
            toggle.setAttribute('aria-label', show ? 'Hide quick tools' : 'Show quick tools');
            clearTimeout(fabTimer);
            if (show) fabTimer = setTimeout(() => fabShow(false), 10000);
        }
        toggle.addEventListener('click', () => fabShow(fab.classList.contains('collapsed')));
        fab.addEventListener('pointerdown', () => { if (!fab.classList.contains('collapsed')) fabShow(true); });
        function openFabTool(btnId, popupId, e) {
            e.stopPropagation(); closeProgress();
            const b = $(btnId); if (!b) return;
            b.click();
            const pop = $(popupId);
            if (pop && !pop.classList.contains('hidden')) {
                pop.style.left = '10px'; pop.style.right = '10px'; pop.style.top = 'auto';
                pop.style.bottom = 'calc(58px + env(safe-area-inset-bottom, 0px) + 12px)';
                pop.style.maxHeight = 'calc(100dvh - var(--mh, 58px) - 90px)'; pop.style.overflowY = 'auto'; pop.style.zIndex = '90';
            }
            fabShow(true);
        }
        $('fabTheme').addEventListener('click', e => openFabTool('sidebarThemeBtn', 'leftThemePopup', e));
        $('fabTimer').addEventListener('click', e => openFabTool('rightEdgeTimerBtn', 'timerFlyoutPopup', e));
        const srcTimer = $('rightEdgeTimerBadge'), fabBadge = $('fabTimerBadge');
        if (srcTimer && fabBadge) {
            const syncT = () => { fabBadge.textContent = srcTimer.textContent; fabBadge.classList.toggle('hidden', srcTimer.classList.contains('hidden') || !srcTimer.textContent.trim()); };
            new MutationObserver(syncT).observe(srcTimer, { attributes: true, childList: true, characterData: true, subtree: true }); syncT();
        }
        fabShow(true);
    }
    // progress badge: shows today's count for the page you are on (Words page → words, Phrases page → phrases)
    const hProgBadge = $('hdrProgressBadge'), wCount = $('todayWordViewCount'), pCount = $('todayPhraseViewCount');
    if (hProgBadge && wCount && pCount && hdrProgress) {
        const syncP = () => {
            const phrase = currentSectionMode === 'phrase';
            const n = parseInt((phrase ? pCount : wCount).textContent, 10) || 0;
            hProgBadge.textContent = n; hProgBadge.classList.toggle('hidden', n === 0);
            const label = (phrase ? 'Phrases' : 'Words') + ' today: ' + n;
            hdrProgress.title = 'Progress · ' + label; hdrProgress.setAttribute('aria-label', 'Study progress. ' + label);
        };
        [wCount, pCount].forEach(n => new MutationObserver(syncP).observe(n, { childList: true, characterData: true, subtree: true }));
        const st = $('sectionToggle'); if (st) new MutationObserver(syncP).observe(st, { attributes: true, subtree: true, attributeFilter: ['class'] });
        syncP();
    }
    // Settings > Appearance > Dark mode switch (drives the app's existing day/night logic)
    const dm = $('darkModeToggle'), themeSel = $('themeSelect');
    if (dm && themeSel) {
        const syncDm = () => { dm.checked = document.body.classList.contains('dark-mode'); };
        dm.addEventListener('change', () => { themeSel.value = dm.checked ? 'dark' : 'light'; themeSel.dispatchEvent(new Event('change')); });
        new MutationObserver(syncDm).observe(document.body, { attributes: true, attributeFilter: ['class'] }); syncDm();
    }
})();
