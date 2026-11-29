/*
 * Phrase → Video: a full video stage with movie-quote phrases overlaid, like PlayPhrase.
 * Every clip is taken at random from PlayPhrase, Clip.Cafe or Yarn (no public API, so we use
 * their search pages). Type any phrase in the bottom bar to look it up.
 */
(function () {
    'use strict';
    // [quote, movie (year)]
    const CATALOG = {
        'Action': [["I'll be back", 'The Terminator (1984)'], ['Hasta la vista, baby', 'Terminator 2 (1991)'], ['Welcome to the party, pal', 'Die Hard (1988)'],
            ['I am Iron Man', 'Iron Man (2008)'], ['Avengers, assemble', 'Avengers: Endgame (2019)'], ['I have a very particular set of skills', 'Taken (2008)'],
            ['Why so serious', 'The Dark Knight (2008)'], ["I'm Batman", 'Batman Begins (2005)'], ['Get to the chopper', 'Predator (1987)'], ['Are you not entertained', 'Gladiator (2000)']],
        'Comedy': [['Life moves pretty fast', "Ferris Bueller's Day Off (1986)"], ["I'm kind of a big deal", 'Anchorman (2004)'], ['Stay classy', 'Anchorman (2004)'],
            ['That rug really tied the room together', 'The Big Lebowski (1998)'], ["You're killing me, Smalls", 'The Sandlot (1993)'], ['On Wednesdays we wear pink', 'Mean Girls (2004)'],
            ['Keep the change, ya filthy animal', 'Home Alone (1990)'], ["So you're telling me there's a chance", 'Dumb and Dumber (1994)'], ["Don't call me Shirley", 'Airplane! (1980)'], ['Yeah, baby, yeah', 'Austin Powers (1997)']],
        'Drama': [["Here's looking at you, kid", 'Casablanca (1942)'], ["Frankly, my dear, I don't give a damn", 'Gone with the Wind (1939)'], ["You can't handle the truth", 'A Few Good Men (1992)'],
            ['Life is like a box of chocolates', 'Forrest Gump (1994)'], ['Get busy living or get busy dying', 'The Shawshank Redemption (1994)'], ['Houston, we have a problem', 'Apollo 13 (1995)'],
            ['Show me the money', 'Jerry Maguire (1996)'], ['I see dead people', 'The Sixth Sense (1999)'], ['Carpe diem', 'Dead Poets Society (1989)'], ['You had me at hello', 'Jerry Maguire (1996)']],
        'Sci-Fi': [['May the Force be with you', 'Star Wars (1977)'], ['No, I am your father', 'The Empire Strikes Back (1980)'], ['Do or do not, there is no try', 'The Empire Strikes Back (1980)'],
            ['There is no spoon', 'The Matrix (1999)'], ["Roads? Where we're going we don't need roads", 'Back to the Future (1985)'], ['E.T. phone home', 'E.T. (1982)'],
            ['Life finds a way', 'Jurassic Park (1993)'], ['Welcome to Jurassic Park', 'Jurassic Park (1993)'], ['I am Groot', 'Guardians of the Galaxy (2014)'], ['Wakanda forever', 'Black Panther (2018)']],
        'Fantasy': [['My precious', 'The Lord of the Rings (2001)'], ['You shall not pass', 'The Fellowship of the Ring (2001)'], ['Mischief managed', 'Harry Potter (2004)'],
            ['After all this time? Always', 'Harry Potter (2011)'], ['As you wish', 'The Princess Bride (1987)'], ['Fly, you fools', 'The Fellowship of the Ring (2001)'],
            ['I solemnly swear that I am up to no good', 'Harry Potter (2004)'], ["It's dangerous to go alone", 'The Legend of Zelda'], ['Dobby is a free elf', 'Harry Potter (2002)']],
        'Romance': [["Nobody puts Baby in a corner", 'Dirty Dancing (1987)'], ["I'm just a girl, standing in front of a boy", 'Notting Hill (1999)'], ['You complete me', 'Jerry Maguire (1996)'],
            ["I'm the king of the world", 'Titanic (1997)'], ["I'll never let go", 'Titanic (1997)'], ["Love means never having to say you're sorry", 'Love Story (1970)'],
            ['Of all the gin joints in all the towns', 'Casablanca (1942)'], ['I wish I knew how to quit you', 'Brokeback Mountain (2005)']],
        'Animation': [['To infinity and beyond', 'Toy Story (1995)'], ['Just keep swimming', 'Finding Nemo (2003)'], ['Hakuna Matata', 'The Lion King (1994)'],
            ['Ohana means family', 'Lilo & Stitch (2002)'], ['Fish are friends, not food', 'Finding Nemo (2003)'], ['Remember who you are', 'The Lion King (1994)'],
            ['Anyone can cook', 'Ratatouille (2007)'], ['Do you want to build a snowman', 'Frozen (2013)'], ['Let it go', 'Frozen (2013)'], ['Ka-chow', 'Cars (2006)']],
        'Crime': [["I'm gonna make him an offer he can't refuse", 'The Godfather (1972)'], ['Say hello to my little friend', 'Scarface (1983)'], ["Here's Johnny", 'The Shining (1980)'],
            ["What's in the box", 'Se7en (1995)'], ['You talking to me', 'Taxi Driver (1976)'], ['Keep your friends close', 'The Godfather Part II (1974)'],
            ['A census taker once tried to test me', 'The Silence of the Lambs (1991)'], ['Say what again', 'Pulp Fiction (1994)']],
        'Adventure': [["Why is the rum gone", 'Pirates of the Caribbean (2003)'], ["Snakes. Why'd it have to be snakes", 'Raiders of the Lost Ark (1981)'], ["We're gonna need a bigger boat", 'Jaws (1975)'],
            ['Take me to the top', 'Titanic (1997)'], ['Run, Forrest, run', 'Forrest Gump (1994)'], ['I volunteer as tribute', 'The Hunger Games (2012)']]
    };
    const SOURCES = [
        { name: 'PlayPhrase', url: q => 'https://bd.playphrase.me/#/search?q=' + encodeURIComponent(q) },
        { name: 'Clip.Cafe', url: q => 'https://clip.cafe/s/' + q.split(' ').map(encodeURIComponent).join('+') },
        { name: 'Yarn', url: q => 'https://yarn.co/yarn-find?text=' + encodeURIComponent(q) }
    ];
    const $ = id => document.getElementById(id);
    const el = {};
    let cat = 'All', items = [], active = -1, stopped = true, inited = false, loadTimer = 0, lastSrc = -1, curUrl = '';
    // The sites refuse to be shown inside another page (the browser shows a sad-face page), so the separate
    // player window — the site's own player — is the default. The embedded stage stays as an option.
    let mode = localStorage.getItem('pvMode') || 'window';

    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const clean = t => String(t).replace(/[\u2018\u2019]/g, "'").replace(/[^\p{L}\p{N}'\- ]+/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

    function build() {
        const keys = cat === 'All' ? Object.keys(CATALOG) : [cat];
        items = [];
        keys.forEach(k => CATALOG[k].forEach(([en, movie]) => items.push({ en, movie, cat: k, q: clean(en) })));
    }
    function chips() {
        el.chips.innerHTML = ['All'].concat(Object.keys(CATALOG)).map(k =>
            `<button class="pv-chip${k === cat ? ' on' : ''}" role="tab" aria-selected="${k === cat}" data-key="${esc(k)}">${esc(k)}</button>`).join('');
    }
    function lists() {
        el.list.innerHTML = items.map((it, i) =>
            `<li class="pv-row" data-i="${i}" tabindex="0" role="button"><span class="pv-en">${esc(it.en)}</span><span class="pv-bn">${esc(it.movie)}</span></li>`).join('');
        fillRight();
    }
    function fillRight() {
        const next = items.slice(Math.max(0, active + 1), Math.max(0, active + 1) + 8);
        el.listR.innerHTML = next.map(it => `<li class="pv-row"><span class="pv-en">${esc(it.en)}</span><span class="pv-bn">${esc(it.movie)}</span></li>`).join('');
    }
    // every clip comes from a random one of the three sites (never the same site twice in a row)
    function openWindow() {
        const w = window.open(curUrl, 'pvplayer', 'popup,width=1000,height=620');
        if (w) { try { w.focus(); } catch (e) { } return true; }
        return false;
    }
    function popNote(text, btn) {
        el.popText.textContent = text; el.reopen.style.display = btn ? '' : 'none';
        el.popnote.classList.remove('hidden'); el.loading.classList.add('hidden');
    }
    function play(q, gesture) {
        if (!q) return;
        let i; do { i = Math.floor(Math.random() * SOURCES.length); } while (i === lastSrc && SOURCES.length > 1);
        lastSrc = i;
        curUrl = SOURCES[i].url(q);
        el.src.textContent = SOURCES[i].name; el.open.href = curUrl;
        stopped = false;
        if (navigator.onLine === false) {                                   // clips are streamed, so they need internet
            el.frame.onload = null; el.frame.src = 'about:blank';
            popNote('You are offline. Movie clips need an internet connection. Words, phrases and progress still work offline.', false);
            return;
        }
        if (mode === 'window') {
            el.frame.onload = null; el.frame.src = 'about:blank';
            if (!gesture) { popNote('Pick a phrase to play its clip in the player window.', false); return; }
            if (openWindow()) popNote('Playing “' + q + '” from ' + SOURCES[i].name + ' in the player window. Pick another phrase to change the clip.', true);
            else popNote('Your browser blocked the player window. Allow pop-ups for this page, then press the button.', true);
            return;
        }
        el.popnote.classList.add('hidden');
        el.loading.classList.remove('hidden');
        el.frame.onload = () => el.loading.classList.add('hidden');
        el.frame.src = curUrl;
    }
    function select(i, now, gesture) {
        if (i < 0 || i >= items.length) return;
        const rows = el.list.children;
        if (rows[active]) rows[active].classList.remove('on');
        active = i;
        const row = rows[i]; if (row) { row.classList.add('on'); row.scrollIntoView({ block: 'nearest' }); }
        const it = items[i];
        el.sub.innerHTML = `<span class="pv-hl">${esc(it.en)}</span><small>${esc(it.movie)}</small>`;
        el.query.value = it.q;
        el.pos.textContent = (i + 1) + ' / ' + items.length;
        el.prev.disabled = i === 0; el.next.disabled = i >= items.length - 1;
        fillRight();
        clearTimeout(loadTimer); loadTimer = setTimeout(() => play(it.q, gesture), now ? 0 : 220);
    }
    function searchTyped() {
        const q = clean(el.query.value); if (!q) return;
        if (el.list.children[active]) el.list.children[active].classList.remove('on');
        active = -1; el.sub.innerHTML = `<span class="pv-hl">${esc(q)}</span><small>Your search</small>`;
        el.pos.textContent = 'search'; el.prev.disabled = el.next.disabled = true; fillRight();
        play(q, true);
    }
    function stop() {
        if (!inited || stopped) return;
        stopped = true; clearTimeout(loadTimer); el.frame.onload = null; el.frame.src = 'about:blank';
    }
    function render() {
        init(); chips();
        if (!items.length) { build(); lists(); }
        if (stopped) select(active >= 0 ? active : 0, true, false);                      // auto-play
    }
    function init() {
        if (inited) return; inited = true;
        Object.assign(el, { root: $('phraseVideoContainer'), chips: $('pvChips'), list: $('pvList'), listR: $('pvListR'), frame: $('pvFrame'),
            loading: $('pvFrameLoading'), sub: $('pvSub'), query: $('pvQuery'), pos: $('pvPos'), prev: $('pvPrevBtn'), next: $('pvNextBtn'),
            open: $('pvOpenLink'), src: $('pvSrc'), stage: $('pvScreen'), popnote: $('pvPopNote'), popText: $('pvPopText'), reopen: $('pvReopenBtn') });
        el.list.addEventListener('click', e => { const r = e.target.closest('.pv-row'); if (r) select(+r.dataset.i, true, true); });
        el.list.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const r = e.target.closest('.pv-row'); if (r) { e.preventDefault(); select(+r.dataset.i, true, true); } } });
        el.chips.addEventListener('click', e => {
            const b = e.target.closest('.pv-chip'); if (!b) return;
            cat = b.dataset.key; build(); active = -1; lists(); chips(); el.list.parentNode.scrollTop = 0; select(0, true, true);
        });
        el.query.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); searchTyped(); } });
        el.reopen.onclick = () => { if (curUrl) { if (openWindow()) popNote('Playing in the player window. Pick another phrase to change the clip.', true); else popNote('Your browser blocked the player window. Allow pop-ups for this page, then press the button.', true); } };
        const modeBtn = $('pvModeBtn');
        const syncMode = () => { modeBtn.classList.toggle('on', mode === 'window'); modeBtn.title = mode === 'window' ? 'Player window (click for embedded stage)' : 'Embedded stage (click for player window)'; };
        modeBtn.onclick = () => { mode = mode === 'window' ? 'embed' : 'window'; localStorage.setItem('pvMode', mode); syncMode(); const it = items[active]; if (it) play(it.q, true); };
        syncMode();
        $('pvClearBtn').onclick = () => { el.query.value = ''; el.query.focus(); };
        $('pvListBtn').onclick = () => el.root.classList.toggle('lists-off');
        el.prev.onclick = () => select(active - 1, true, true);
        el.next.onclick = () => select(active + 1, true, true);
        $('pvShuffleBtn').onclick = () => select(Math.floor(Math.random() * items.length), true, true);
        $('pvFullBtn').onclick = () => { const s = el.stage; (s.requestFullscreen || s.webkitRequestFullscreen || function () { }).call(s); };
        document.addEventListener('keydown', e => {
            if (stopped || el.root.classList.contains('hidden')) return;
            const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); select(active + 1, false, true); }
            else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); select(active - 1, false, true); }
        });
    }
    window.PhraseVideo = { render, stop, SOURCES, CATALOG };
})();
