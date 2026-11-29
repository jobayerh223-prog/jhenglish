// App logic

        // --- GOOGLE NOTO ANIMATED EMOJI LOADER (https://googlefonts.github.io/noto-emoji-animation/) ---
        let notoEmojiMap = {};
        fetch('/noto_emoji_map.json')
            .then(res => res.json())
            .then(data => { notoEmojiMap = data || {}; })
            .catch(e => console.warn('Noto map load error', e));

        function getAnimatedEmojiUrl(emoji, word) {
            if (!emoji) return '';
            const cleanEmoji = emoji.replace(/\uFE0F/g, '');
            if (notoEmojiMap[emoji]) return `https://fonts.gstatic.com/s/e/notoemoji/latest/${notoEmojiMap[emoji]}/512.webp`;
            if (notoEmojiMap[cleanEmoji]) return `https://fonts.gstatic.com/s/e/notoemoji/latest/${notoEmojiMap[cleanEmoji]}/512.webp`;
            if (word && notoEmojiMap[word.toLowerCase().trim()]) {
                return `https://fonts.gstatic.com/s/e/notoemoji/latest/${notoEmojiMap[word.toLowerCase().trim()]}/512.webp`;
            }
            const codePoints = [];
            for (const char of cleanEmoji) {
                codePoints.push(char.codePointAt(0).toString(16));
            }
            const hex = codePoints.join('_');
            return `https://fonts.gstatic.com/s/e/notoemoji/latest/${hex}/512.webp`;
        }

        // --- STATE & VARS ---

        let currentWords = [], currentIndex = 0;
        let autoAdvanceTimer = null, countdownTimer = null;
        let isAutoAdvanceEnabled = true, autoAdvanceDuration = 2, countdownValue = 2, autoAdvancePaused = false;
        let favorites = JSON.parse(localStorage.getItem('flashcardFavorites')) || {};
        let categoryProgress = JSON.parse(localStorage.getItem('categoryProgress')) || {};
        let audioSettings = { word: true, meaning: true, example: false };
        let selectedVoiceId = 'auto';
        let themeMode = localStorage.getItem('themeMode') || 'light';
        let isDarkMode = false;
        let wakeLock = null;
        let usageData = JSON.parse(localStorage.getItem('usageData')) || {};
        for(let key in usageData) { if(typeof usageData[key] === 'number') usageData[key] = { w: usageData[key], pw: 0 }; }

        // Category filter: 'ALL' | 'FAV' | any category key, multi-selectable (ALL/others are mutually exclusive)
        let selectedCats = new Set(['ALL']);
        let currentSectionMode = 'word'; // 'word' | 'phrase'
        let currentRightTab = 'timer'; // 'timer' | 'settings' | 'progress'
        let isLeftSidebarOpen = window.innerWidth >= 1024;
        let isRightSidebarOpen = window.innerWidth >= 1200;
        let practiceSettings = { voice: false, writing: false };

        // --- PHRASE STATE & VARS ---
        let currentPhrases = [], currentPhraseIndex = 0;
        let selectedPhraseCats = new Set(['ALL']);
        let phraseSubMode = (localStorage.getItem('phraseSubMode') === 'video') ? 'video' : 'sentence'; // 'sentence' | 'video'
        let phraseFavorites = JSON.parse(localStorage.getItem('phraseFavorites')) || {};
        let phraseCategoryProgress = JSON.parse(localStorage.getItem('phraseCategoryProgress')) || {};
        let phraseSettings = {
            audio: true,
            banglaAudio: false,
            patternUnderline: true,
            showBangla: true,
            voicePractice: false,
            writingPractice: false,
            time: 0
        };

        // --- IMMEDIATE SYSTEM FEEDBACK (Toast Notifications) ---
        function showToast(message, iconHtml = '') {
            const container = document.getElementById('toastContainer');
            if (!container) return;
            const toast = document.createElement('div');
            toast.className = 'toast-item';
            toast.innerHTML = (iconHtml ? `${iconHtml} ` : '') + `<span>${message}</span>`;
            container.appendChild(toast);
            setTimeout(() => {
                toast.classList.add('toast-out');
                setTimeout(() => {
                    if (toast.parentNode) toast.parentNode.removeChild(toast);
                }, 220);
            }, 2000);
        }

        // --- ROBUST AUDIO ENGINE ---
        window.activeUtterances = []; // PREVENTS GC REMOVING AUDIO BEFORE IT PLAYS

        // --- FAMOUS AMERICAN & BRITISH FREE VOICES + AUTO VOICE ENGINE ---
        const FAMOUS_VOICE_PRESETS = [
            { id: 'auto', label: '✨ Auto (Best Available)', lang: 'en-US', keywords: [], pitch: 1.0, rate: 1.0 },
            // Famous American (US) Free Voices
            { id: 'us_aria', label: '🇺🇸 Aria — American Natural (Female)', lang: 'en-US', keywords: ['aria', 'google us english', 'samantha', 'zira', 'female'], pitch: 1.04, rate: 1.0 },
            { id: 'us_jenny', label: '🇺🇸 Jenny — American Friendly (Female)', lang: 'en-US', keywords: ['jenny', 'ava', 'michelle', 'google us english', 'samantha'], pitch: 1.08, rate: 1.0 },
            { id: 'us_guy', label: '🇺🇸 Guy — American Clear (Male)', lang: 'en-US', keywords: ['guy', 'andrew', 'david', 'alex', 'male', 'google us english'], pitch: 0.96, rate: 1.0 },
            { id: 'us_christopher', label: '🇺🇸 Christopher — American Deep (Male)', lang: 'en-US', keywords: ['christopher', 'eric', 'roger', 'steffan', 'david', 'alex'], pitch: 0.90, rate: 1.0 },
            { id: 'us_google', label: '🇺🇸 Google US English (Standard)', lang: 'en-US', keywords: ['google us english', 'en-us'], pitch: 1.0, rate: 1.0 },
            { id: 'us_samantha', label: '🇺🇸 Samantha — American Classic (Female)', lang: 'en-US', keywords: ['samantha', 'victoria', 'allison', 'ava', 'zira'], pitch: 1.02, rate: 1.0 },
            // Famous British (UK) Free Voices
            { id: 'uk_sonia', label: '🇬🇧 Sonia — British Natural (Female)', lang: 'en-GB', keywords: ['sonia', 'google uk english female', 'hazel', 'libby', 'serena', 'kate'], pitch: 1.04, rate: 1.0 },
            { id: 'uk_ryan', label: '🇬🇧 Ryan — British Natural (Male)', lang: 'en-GB', keywords: ['ryan', 'google uk english male', 'daniel', 'george', 'thomas', 'oliver'], pitch: 0.96, rate: 1.0 },
            { id: 'uk_google_f', label: '🇬🇧 Google UK English (Female)', lang: 'en-GB', keywords: ['google uk english female', 'hazel', 'sonia', 'libby', 'serena'], pitch: 1.05, rate: 1.0 },
            { id: 'uk_google_m', label: '🇬🇧 Google UK English (Male)', lang: 'en-GB', keywords: ['google uk english male', 'daniel', 'george', 'ryan', 'thomas'], pitch: 0.94, rate: 1.0 },
            { id: 'uk_libby', label: '🇬🇧 Libby — British Clear (Female)', lang: 'en-GB', keywords: ['libby', 'maisie', 'sonia', 'hazel', 'google uk english female'], pitch: 1.08, rate: 1.0 },
            { id: 'uk_daniel', label: '🇬🇧 Daniel — British RP Classic (Male)', lang: 'en-GB', keywords: ['daniel', 'thomas', 'george', 'arthur', 'google uk english male'], pitch: 0.92, rate: 1.0 }
        ];

        function scoreVoice(v) {
            const n = v.name.toLowerCase();
            let score = 0;
            if (n.includes('natural')) score += 50;
            if (n.includes('neural')) score += 45;
            if (n.includes('premium') || n.includes('enhanced') || n.includes('plus')) score += 35;
            if (n.includes('online')) score -= 40;
            ['aria','jenny','guy','sonia','ryan','samantha','daniel','karen','google us english','google uk english'].forEach(name => {
                if (n.includes(name)) score += 20;
            });
            if (v.localService) score += 25;
            return score;
        }

        function getBestVoice() {
            if (!('speechSynthesis' in window)) return null;
            const voices = window.speechSynthesis.getVoices() || [];
            if (!voices.length) return null;
            const en = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
            const pool = en.length ? en : voices;
            const us = pool.filter(v => v.lang.toLowerCase().startsWith('en-us')).sort((a,b) => scoreVoice(b)-scoreVoice(a));
            if (us.length) return us[0];
            const gb = pool.filter(v => v.lang.toLowerCase().startsWith('en-gb')).sort((a,b) => scoreVoice(b)-scoreVoice(a));
            if (gb.length) return gb[0];
            return pool.slice().sort((a,b) => scoreVoice(b)-scoreVoice(a))[0];
        }

        function resolveSelectedVoiceConfig() {
            if (!('speechSynthesis' in window)) {
                const preset = FAMOUS_VOICE_PRESETS.find(p => p.id === selectedVoiceId) || FAMOUS_VOICE_PRESETS[0];
                return { voice: null, lang: preset.lang, pitch: preset.pitch, rate: preset.rate };
            }
            const voices = window.speechSynthesis.getVoices() || [];
            // Check if user picked a raw system voice by name
            if (selectedVoiceId && selectedVoiceId.startsWith('sys:')) {
                const targetName = selectedVoiceId.slice(4);
                const found = voices.find(v => v.name === targetName);
                if (found) return { voice: found, lang: found.lang || 'en-US', pitch: 1.0, rate: 1.0 };
            }
            const preset = FAMOUS_VOICE_PRESETS.find(p => p.id === selectedVoiceId) || FAMOUS_VOICE_PRESETS[0];
            if (preset.id === 'auto') {
                const best = getBestVoice();
                return { voice: best, lang: best ? best.lang : 'en-US', pitch: 1.0, rate: 1.0 };
            }
            const langPrefix = preset.lang.toLowerCase();
            const langPool = voices.filter(v => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith(langPrefix));
            const enPool = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
            const searchPool = langPool.length ? langPool : (enPool.length ? enPool : voices);

            for (const kw of preset.keywords) {
                const match = searchPool.find(v => v.name.toLowerCase().includes(kw));
                if (match) return { voice: match, lang: preset.lang, pitch: preset.pitch, rate: preset.rate };
            }
            if (langPool.length) {
                const sorted = langPool.slice().sort((a, b) => scoreVoice(b) - scoreVoice(a));
                return { voice: sorted[0], lang: preset.lang, pitch: preset.pitch, rate: preset.rate };
            }
            const fallback = getBestVoice();
            return { voice: fallback, lang: preset.lang, pitch: preset.pitch, rate: preset.rate };
        }

        function populateVoiceDropdown() {
            if (!els.voiceSelect) return;
            const usPresets = FAMOUS_VOICE_PRESETS.filter(p => p.id.startsWith('us_'));
            const ukPresets = FAMOUS_VOICE_PRESETS.filter(p => p.id.startsWith('uk_'));
            let html = `<option value="auto">✨ Auto (Best Voice)</option>`;
            html += `<optgroup label="🇺🇸 Famous American Voices (US)">`;
            usPresets.forEach(p => { html += `<option value="${p.id}">${p.label}</option>`; });
            html += `</optgroup>`;
            html += `<optgroup label="🇬🇧 Famous British Voices (UK)">`;
            ukPresets.forEach(p => { html += `<option value="${p.id}">${p.label}</option>`; });
            html += `</optgroup>`;

            if ('speechSynthesis' in window) {
                const sysVoices = (window.speechSynthesis.getVoices() || []).filter(v => {
                    if (!v.lang) return false;
                    const l = v.lang.toLowerCase().replace('_', '-');
                    return l.startsWith('en-us') || l.startsWith('en-gb');
                });
                if (sysVoices.length) {
                    html += `<optgroup label="🎧 Device Installed Voices (US & UK)">`;
                    sysVoices.forEach(v => {
                        const isUk = v.lang.toLowerCase().replace('_', '-').startsWith('en-gb');
                        const flag = isUk ? '🇬🇧' : '🇺🇸';
                        html += `<option value="sys:${v.name}">${flag} ${v.name}</option>`;
                    });
                    html += `</optgroup>`;
                }
            }
            els.voiceSelect.innerHTML = html;
            if (Array.from(els.voiceSelect.options).some(o => o.value === selectedVoiceId)) {
                els.voiceSelect.value = selectedVoiceId;
            } else {
                els.voiceSelect.value = 'auto';
            }
        }

        // Helper to strip HTML
        function stripHtml(html) {
            if (!html) return "";
            const tmp = document.createElement("DIV");
            tmp.innerHTML = html;
            return tmp.textContent || tmp.innerText || "";
        }
        function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

        // Robust Remote Audio Fallback
        function playRemoteAudio(text, lang = 'en') {
            return new Promise(resolve => {
                try {
                    let audio = document.getElementById('ttsAudio');
                    if (!audio) {
                        audio = document.createElement('audio');
                        audio.id = 'ttsAudio';
                        audio.className = 'hidden';
                        document.body.appendChild(audio);
                    }
                    const encoded = encodeURIComponent(stripHtml(text).slice(0, 100));
                    audio.src = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encoded}`;
                    audio.onended = () => resolve();
                    audio.onerror = () => resolve();
                    const p = audio.play();
                    if (p && typeof p.catch === 'function') p.catch(() => resolve());
                    setTimeout(resolve, 4000);
                } catch(e) {
                    resolve();
                }
            });
        }

        let ttsResumeHeartbeat = null;
        let ttsSafetyTimeout = null;
        let isSpeakingActive = false;

        function warmTTS() {
            if ('speechSynthesis' in window) {
                try {
                    window.speechSynthesis.resume();
                } catch(e) {}
            }
        }

        function stopAudio() {
            if (ttsResumeHeartbeat) {
                clearInterval(ttsResumeHeartbeat);
                ttsResumeHeartbeat = null;
            }
            if (ttsSafetyTimeout) {
                clearTimeout(ttsSafetyTimeout);
                ttsSafetyTimeout = null;
            }
            isSpeakingActive = false;
            if ('speechSynthesis' in window) {
                try {
                    window.speechSynthesis.cancel();
                    window.speechSynthesis.resume();
                } catch(e) {}
            }
            const a = document.getElementById('ttsAudio');
            if (a) {
                try { a.pause(); a.currentTime = 0; } catch(e){}
            }
            window.activeUtterances = [];
            document.querySelectorAll('.audio-btn.playing, .tts-highlight, .phrase-word-speaking').forEach(el => {
                el.classList.remove('playing', 'tts-highlight', 'phrase-word-speaking');
            });
            if (typeof setStudyMusicDucking === 'function') setStudyMusicDucking(false);
        }

        function speak(text, btn = null, highlightEl = null) {
            const cleanText = stripHtml(text).trim();
            if (!cleanText) return Promise.resolve();

            // Toggle stop if user clicks the button currently playing
            if (btn && btn.classList.contains('playing') && isSpeakingActive) {
                stopAudio();
                return Promise.resolve();
            }

            stopAudio();

            return new Promise(resolve => {
                if (!('speechSynthesis' in window)) {
                    playRemoteAudio(cleanText, 'en').then(resolve);
                    return;
                }

                try { window.speechSynthesis.resume(); } catch(e) {}

                if (typeof setStudyMusicDucking === 'function') setStudyMusicDucking(true);
                if (btn) btn.classList.add('playing');
                if (highlightEl) {
                    highlightEl.classList.add('tts-highlight');
                    if (highlightEl.classList.contains('phrase-word-token')) {
                        highlightEl.classList.add('phrase-word-speaking');
                    }
                }
                isSpeakingActive = true;

                let done = false;
                const finish = () => {
                    if (done) return;
                    done = true;
                    isSpeakingActive = false;
                    if (ttsResumeHeartbeat) {
                        clearInterval(ttsResumeHeartbeat);
                        ttsResumeHeartbeat = null;
                    }
                    if (ttsSafetyTimeout) {
                        clearTimeout(ttsSafetyTimeout);
                        ttsSafetyTimeout = null;
                    }
                    if (typeof setStudyMusicDucking === 'function') setStudyMusicDucking(false);
                    if (btn) btn.classList.remove('playing');
                    if (highlightEl) {
                        highlightEl.classList.remove('tts-highlight', 'phrase-word-speaking');
                    }
                    window.activeUtterances = [];
                    resolve();
                };

                const u = new SpeechSynthesisUtterance(cleanText);
                window.activeUtterances = [u];

                const cfg = resolveSelectedVoiceConfig();
                if (cfg && cfg.voice) u.voice = cfg.voice;
                u.lang = (cfg && cfg.lang) ? cfg.lang : 'en-US';
                u.rate = (cfg && cfg.rate) ? cfg.rate : 1.0;
                u.pitch = (cfg && cfg.pitch) ? cfg.pitch : 1.0;
                u.volume = 1.0;

                u.onstart = () => {
                    isSpeakingActive = true;
                    try { window.speechSynthesis.resume(); } catch(e) {}
                };
                u.onend = () => {
                    finish();
                };
                u.onerror = (e) => {
                    if (e && (e.error === 'interrupted' || e.error === 'canceled')) {
                        finish();
                    } else if (navigator.onLine && cleanText) {
                        playRemoteAudio(cleanText, 'en').then(finish);
                    } else {
                        finish();
                    }
                };

                // Heartbeat to prevent Chrome SpeechSynthesis engine freeze
                ttsResumeHeartbeat = setInterval(() => {
                    if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
                        try { window.speechSynthesis.resume(); } catch(e) {}
                    } else if (done) {
                        clearInterval(ttsResumeHeartbeat);
                        ttsResumeHeartbeat = null;
                    }
                }, 180);

                // 16ms micro-delay prevents Chrome bug where cancel() instantly swallows subsequent speak()
                setTimeout(() => {
                    try {
                        window.speechSynthesis.resume();
                        window.speechSynthesis.speak(u);
                    } catch(e) {
                        playRemoteAudio(cleanText, 'en').then(finish);
                    }
                }, 16);

                // Generous safety timeout ensures promise always completes without hanging
                const safetyMs = Math.min(12000, Math.max(2000, cleanText.length * 85 + 1400));
                ttsSafetyTimeout = setTimeout(finish, safetyMs);
            });
        }

        function speakBangla(text, btn = null, highlightEl = null) {
            const cleanText = stripHtml(text).trim();
            if (!cleanText) return Promise.resolve();

            // Toggle stop if user clicks the button currently playing
            if (btn && btn.classList.contains('playing') && isSpeakingActive) {
                stopAudio();
                return Promise.resolve();
            }

            return new Promise(resolve => {
                stopAudio();
                if (typeof setStudyMusicDucking === 'function') setStudyMusicDucking(true);
                if (btn) btn.classList.add('playing');
                if (highlightEl) highlightEl.classList.add('tts-highlight');
                isSpeakingActive = true;

                let done = false;
                const finish = () => {
                    if (done) return;
                    done = true;
                    isSpeakingActive = false;
                    if (typeof setStudyMusicDucking === 'function') setStudyMusicDucking(false);
                    if (btn) btn.classList.remove('playing');
                    if (highlightEl) highlightEl.classList.remove('tts-highlight');
                    window.activeUtterances = [];
                    resolve();
                };

                const voices = ('speechSynthesis' in window) ? (window.speechSynthesis.getVoices() || []) : [];
                const bnVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('bn'));

                if ('speechSynthesis' in window && bnVoice) {
                    const u = new SpeechSynthesisUtterance(cleanText);
                    window.activeUtterances = [u];
                    u.voice = bnVoice;
                    u.lang = bnVoice.lang || 'bn-BD';
                    u.rate = 0.92;
                    u.onend = finish;
                    u.onerror = (e) => {
                        if (e && (e.error === 'interrupted' || e.error === 'canceled')) {
                            finish();
                        } else if (navigator.onLine) {
                            playRemoteAudio(cleanText, 'bn').then(finish);
                        } else {
                            finish();
                        }
                    };
                    setTimeout(() => {
                        try {
                            window.speechSynthesis.resume();
                            window.speechSynthesis.speak(u);
                        } catch(e) {
                            if (navigator.onLine) playRemoteAudio(cleanText, 'bn').then(finish);
                            else finish();
                        }
                    }, 16);
                } else if (navigator.onLine) {
                    playRemoteAudio(cleanText, 'bn').then(finish);
                } else {
                    finish();
                }

                setTimeout(finish, Math.min(15000, Math.max(1500, cleanText.length * 100 + 1500)));
            });
        }

        function formatPhraseHtmlWithWordTokens(enHtml) {
            if (!enHtml) return '';
            const temp = document.createElement('div');
            temp.innerHTML = enHtml;

            let wordCounter = 0;
            function walkNodes(node) {
                if (node.nodeType === Node.TEXT_NODE) {
                    const text = node.textContent;
                    if (!text) return node;
                    const frag = document.createDocumentFragment();
                    const parts = text.split(/(\s+)/);
                    parts.forEach(part => {
                        if (/\S/.test(part)) {
                            const cleanWord = part.replace(/^[^\w\u00C0-\u024F]+|[^\w\u00C0-\u024F]+$/g, '');
                            const span = document.createElement('span');
                            span.className = 'phrase-word-token';
                            span.dataset.word = cleanWord || part;
                            span.dataset.tokenIdx = wordCounter++;
                            span.title = `Click to listen: "${cleanWord || part}"`;
                            span.textContent = part;
                            frag.appendChild(span);
                        } else if (part) {
                            frag.appendChild(document.createTextNode(part));
                        }
                    });
                    return frag;
                } else if (node.nodeType === Node.ELEMENT_NODE) {
                    const clone = node.cloneNode(false);
                    Array.from(node.childNodes).forEach(ch => {
                        clone.appendChild(walkNodes(ch));
                    });
                    return clone;
                }
                return node.cloneNode(true);
            }

            const res = document.createDocumentFragment();
            Array.from(temp.childNodes).forEach(ch => {
                res.appendChild(walkNodes(ch));
            });
            const wrap = document.createElement('div');
            wrap.appendChild(res);
            return wrap.innerHTML;
        }

        function speakSinglePhraseWord(token) {
            if (!token) return;
            const wordText = (token.dataset.word || token.textContent || '').trim();
            if (!wordText) return;
            document.querySelectorAll('.phrase-word-token').forEach(t => t.classList.remove('phrase-word-speaking'));
            token.classList.add('phrase-word-speaking');
            speak(wordText, null, token);
        }

        function speakPhraseWordByWord(phraseText, btn = null, containerEl = null) {
            const cleanText = stripHtml(phraseText).trim();
            if (!cleanText) return Promise.resolve();

            if (btn && btn.classList.contains('playing') && isSpeakingActive) {
                stopAudio();
                return Promise.resolve();
            }
            stopAudio();

            return new Promise(resolve => {
                const tokens = containerEl ? Array.from(containerEl.querySelectorAll('.phrase-word-token')) : [];
                function clearAllTokens() {
                    tokens.forEach(t => t.classList.remove('phrase-word-speaking'));
                }
                clearAllTokens();

                if (!('speechSynthesis' in window)) {
                    if (btn) btn.classList.add('playing');
                    isSpeakingActive = true;
                    playRemoteAudio(cleanText, 'en').then(() => {
                        if (btn) btn.classList.remove('playing');
                        clearAllTokens();
                        isSpeakingActive = false;
                        resolve();
                    });
                    return;
                }

                try { window.speechSynthesis.resume(); } catch(e) {}
                if (typeof setStudyMusicDucking === 'function') setStudyMusicDucking(true);
                if (btn) btn.classList.add('playing');
                isSpeakingActive = true;

                let curPos = 0;
                const cleanLower = cleanText.toLowerCase();
                const rawRanges = tokens.map(t => {
                    const raw = (t.dataset.word || t.textContent).trim();
                    const rawLower = raw.toLowerCase();
                    const idx = cleanLower.indexOf(rawLower, curPos);
                    const start = (idx !== -1) ? idx : curPos;
                    curPos = start + Math.max(1, raw.length);
                    return { token: t, raw, start, rawLen: raw.length };
                });

                const tokenRanges = rawRanges.map((r, i) => {
                    const nextStart = (i < rawRanges.length - 1) ? rawRanges[i + 1].start : cleanText.length;
                    return {
                        token: r.token,
                        start: r.start,
                        end: Math.max(r.start + r.rawLen, nextStart)
                    };
                });

                let done = false;
                let activeStepper = null;
                const finish = () => {
                    if (done) return;
                    done = true;
                    isSpeakingActive = false;
                    if (activeStepper) { clearInterval(activeStepper); activeStepper = null; }
                    if (ttsResumeHeartbeat) { clearInterval(ttsResumeHeartbeat); ttsResumeHeartbeat = null; }
                    if (ttsSafetyTimeout) { clearTimeout(ttsSafetyTimeout); ttsSafetyTimeout = null; }
                    if (typeof setStudyMusicDucking === 'function') setStudyMusicDucking(false);
                    if (btn) btn.classList.remove('playing');
                    clearAllTokens();
                    window.activeUtterances = [];
                    resolve();
                };

                const u = new SpeechSynthesisUtterance(cleanText);
                window.activeUtterances = [u];

                const cfg = resolveSelectedVoiceConfig();
                if (cfg && cfg.voice) u.voice = cfg.voice;
                u.lang = (cfg && cfg.lang) ? cfg.lang : 'en-US';
                u.rate = (cfg && cfg.rate) ? cfg.rate : 1.0;
                u.pitch = (cfg && cfg.pitch) ? cfg.pitch : 1.0;
                u.volume = 1.0;

                let currentWordIndex = 0;
                let lastBoundaryAt = 0;

                function highlightToken(idx) {
                    if (idx < 0 || idx >= tokens.length) return;
                    if (currentWordIndex === idx && tokens[idx].classList.contains('phrase-word-speaking')) {
                        return;
                    }
                    clearAllTokens();
                    tokens[idx].classList.add('phrase-word-speaking');
                    currentWordIndex = idx;
                    lastBoundaryAt = Date.now();
                }

                u.onboundary = (e) => {
                    if (!tokens.length) return;
                    const charIdx = (typeof e.charIndex === 'number' && e.charIndex >= 0) ? e.charIndex : -1;
                    if (charIdx >= 0) {
                        for (let i = 0; i < tokenRanges.length; i++) {
                            if (charIdx >= tokenRanges[i].start && charIdx < tokenRanges[i].end) {
                                highlightToken(i);
                                return;
                            }
                        }
                    }
                    if (currentWordIndex < tokens.length - 1) {
                        highlightToken(currentWordIndex + 1);
                    }
                };

                u.onstart = () => {
                    isSpeakingActive = true;
                    try { window.speechSynthesis.resume(); } catch(e) {}
                    if (tokens.length > 0) {
                        highlightToken(0);
                    }
                    // Adaptive continuous stepper: guarantees word-by-word selection moves instantly
                    // with spoken audio across long sentences at natural speech rate.
                    const getExpectedWordMs = (idx) => {
                        if (!tokens[idx]) return 220;
                        const word = (tokens[idx].dataset.word || tokens[idx].textContent || '').trim();
                        return Math.max(140, Math.min(320, 110 + word.length * 20));
                    };

                    activeStepper = setInterval(() => {
                        if (done) {
                            clearInterval(activeStepper);
                            return;
                        }
                        const elapsed = Date.now() - lastBoundaryAt;
                        const neededMs = getExpectedWordMs(currentWordIndex);
                        if (elapsed >= neededMs && currentWordIndex < tokens.length - 1) {
                            highlightToken(currentWordIndex + 1);
                        }
                    }, 30);
                };

                u.onend = () => {
                    if (tokens.length > 0) {
                        highlightToken(tokens.length - 1);
                        setTimeout(finish, 140);
                    } else {
                        finish();
                    }
                };
                u.onerror = (e) => {
                    if (e && (e.error === 'interrupted' || e.error === 'canceled')) {
                        finish();
                    } else if (navigator.onLine && cleanText) {
                        playRemoteAudio(cleanText, 'en').then(finish);
                    } else {
                        finish();
                    }
                };

                ttsResumeHeartbeat = setInterval(() => {
                    if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
                        try { window.speechSynthesis.resume(); } catch(e) {}
                    } else if (done) {
                        clearInterval(ttsResumeHeartbeat);
                        ttsResumeHeartbeat = null;
                    }
                }, 180);

                setTimeout(() => {
                    try {
                        window.speechSynthesis.resume();
                        window.speechSynthesis.speak(u);
                    } catch(e) {
                        playRemoteAudio(cleanText, 'en').then(finish);
                    }
                }, 16);

                const safetyMs = Math.min(14000, Math.max(2000, cleanText.length * 90 + 1500));
                ttsSafetyTimeout = setTimeout(finish, safetyMs);
            });
        }

        async function playSequence() {
            const w = currentWords[currentIndex]; 
            if (!w) return;
            if(audioSettings.word) { await speak(w.word, els.audioWord, els.word); await wait(200); }
            if(audioSettings.meaning) { await speak(w.englishMeaning, els.audioMeaning, els.en); await wait(200); }
            if(audioSettings.example) { await speak(w.exampleEn, els.audioEx, els.exEn); }
        }

        let flowToken = 0;

        async function runCardFlow(myToken) {
            if (currentSectionMode !== 'word') return;
            const w = currentWords[currentIndex];
            if (!w) return;
            if(audioSettings.word || audioSettings.meaning || audioSettings.example) {
                await wait(250);
                if (myToken !== flowToken) return;
                await playSequence();
            }
            if (myToken !== flowToken) return;
            if (practiceSettings.voice) {
                await startVoiceTest(w);
                if (myToken !== flowToken) return;
            }
            if (practiceSettings.writing) {
                await startWritingTest(w);
                if (myToken !== flowToken) return;
            }
            resetTimer();
        }

        if ('speechSynthesis' in window) {
            const unlockAudio = () => {
                try {
                    warmTTS();
                    const u = new SpeechSynthesisUtterance(' ');
                    u.volume = 0;
                    window.speechSynthesis.speak(u);
                } catch(e) {}
                document.removeEventListener('touchend', unlockAudio);
                document.removeEventListener('click', unlockAudio);
            };
            document.addEventListener('touchend', unlockAudio, { once: true });
            document.addEventListener('click', unlockAudio, { once: true });
        }

        // --- WORD VOICE (pronunciation) TEST ---
        function startVoiceTest(word) {
            return new Promise(resolve => {
                els.voiceTestWord.textContent = word.word;
                els.voiceTestStatus.textContent = 'Listening… say the word';
                els.voiceTestMic.classList.remove('success', 'listening', 'unsupported');
                els.voiceTestModal.classList.add('active');
                els.voiceTestAudioBtn.onclick = () => speak(word.word, els.voiceTestAudioBtn);

                const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
                let closed = false, rec = null;
                const finish = (result) => {
                    if (closed) return; closed = true;
                    if (rec) { try { rec.onend = null; rec.onerror = null; rec.onresult = null; rec.stop(); } catch(e) {} }
                    els.voiceTestModal.classList.remove('active');
                    resolve(result);
                };
                els.closeVoiceTest.onclick = () => finish(false);

                if (!SpeechRec) {
                    els.voiceTestStatus.textContent = "Voice check isn't supported on this device";
                    els.voiceTestMic.classList.add('unsupported');
                    els.voiceTestMic.onclick = () => finish(false);
                    return;
                }

                const target = word.word.trim().toLowerCase();
                rec = new SpeechRec();
                rec.lang = 'en-US'; rec.continuous = false; rec.interimResults = false; rec.maxAlternatives = 3;
                const tryStart = () => { try { els.voiceTestMic.classList.add('listening'); rec.start(); } catch(e) {} };
                rec.onresult = (e) => {
                    let matched = false;
                    const alts = e.results && e.results[0] ? e.results[0] : [];
                    for (let i = 0; i < alts.length; i++) {
                        const said = (alts[i].transcript || '').trim().toLowerCase();
                        if (said === target || said.includes(target) || target.includes(said)) { matched = true; break; }
                    }
                    els.voiceTestMic.classList.remove('listening');
                    if (matched) {
                        els.voiceTestStatus.textContent = 'Perfect! ✓';
                        els.voiceTestMic.classList.add('success');
                        setTimeout(() => finish(true), 700);
                    } else {
                        els.voiceTestStatus.textContent = 'Not quite — tap the mic to try again';
                    }
                };
                rec.onerror = (err) => {
                    els.voiceTestMic.classList.remove('listening');
                    if (err && (err.error === 'not-allowed' || err.error === 'service-not-allowed')) {
                        els.voiceTestStatus.textContent = 'Microphone blocked — check permissions or tap ✕';
                    } else {
                        els.voiceTestStatus.textContent = 'Tap the mic to try again';
                    }
                };
                rec.onend = () => { els.voiceTestMic.classList.remove('listening'); };
                els.voiceTestMic.onclick = () => tryStart();
                setTimeout(tryStart, 300);
            });
        }

        // --- WORD WRITING (spelling) TEST ---
        function startWritingTest(word) {
            return new Promise(resolve => {
                let stage = 1;
                const target = word.word.trim().toLowerCase();
                function renderStage() {
                    els.writingTestStageLabel.textContent = `Step ${stage} of 2`;
                    els.writingTestPrompt.textContent = stage === 1 ? 'Type the word shown below:' : 'Now type it from memory:';
                    els.writingTestWordShown.textContent = word.word;
                    els.writingTestWordShown.classList.toggle('hidden', stage === 2);
                    els.writingTestInput.value = '';
                    els.writingTestFeedback.textContent = '';
                    els.writingTestModal.classList.add('active');
                    setTimeout(() => els.writingTestInput.focus(), 150);
                }
                function finish(result) {
                    els.writingTestModal.classList.remove('active');
                    els.writingTestSubmit.onclick = null; els.writingTestInput.onkeydown = null; els.closeWritingTest.onclick = null;
                    resolve(result);
                }
                function check() {
                    const rawVal = els.writingTestInput.value.trim();
                    if (!rawVal) {
                        els.writingTestFeedback.textContent = 'Please type your answer above';
                        els.writingTestFeedback.className = 'text-sm text-center h-5 mt-2 font-medium text-amber-500';
                        els.writingTestInput.classList.add('shake', 'input-error-state');
                        setTimeout(() => els.writingTestInput.classList.remove('shake', 'input-error-state'), 400);
                        return;
                    }
                    const val = rawVal.toLowerCase().replace(/[.,!?'"`]/g, '');
                    const cleanTarget = target.replace(/[.,!?'"`]/g, '');
                    if (val === cleanTarget) {
                        els.writingTestInput.classList.remove('input-error-state');
                        if (stage === 1) { stage = 2; renderStage(); }
                        else {
                            els.writingTestFeedback.textContent = 'Correct! ✓';
                            els.writingTestFeedback.className = 'text-sm text-center h-5 mt-2 font-medium text-green-500';
                            setTimeout(() => finish(true), 500);
                        }
                    } else {
                        const hint = `Hint: starts with "${target.charAt(0).toUpperCase()}"`;
                        els.writingTestFeedback.textContent = `Not quite — ${hint}`;
                        els.writingTestFeedback.className = 'text-sm text-center h-5 mt-2 font-medium text-red-500';
                        els.writingTestInput.classList.add('shake', 'input-error-state');
                        setTimeout(() => els.writingTestInput.classList.remove('shake'), 400);
                    }
                }
                els.writingTestSubmit.onclick = check;
                els.writingTestInput.onkeydown = (e) => { if (e.key === 'Enter') check(); };
                els.closeWritingTest.onclick = () => finish(false);
                renderStage();
            });
        }

        // DOM Elements
        const els = {
            main: document.getElementById('mainContainer'),
            wordSectionEl: document.getElementById('wordSection'),
            phraseSectionEl: document.getElementById('phraseSection'),
            prev: document.getElementById('prevBtn'), next: document.getElementById('nextBtn'), card: document.getElementById('flashcardCard'), cardBgImage: document.getElementById('cardBgImage'), cardPosLegend: document.getElementById('cardPosLegend'), wordCatBadge: document.getElementById('wordCatBadge'), cardPosBadge: document.getElementById('cardPosBadge'), inner: document.getElementById('flashcardInner') || document.getElementById('flashcardCard'), slider: document.getElementById('progressSlider'), progText: document.getElementById('progressText'), emoji: document.getElementById('cardEmoji'), cardEmojiImg: document.getElementById('cardEmojiImg'), word: document.getElementById('cardWord'), details: document.getElementById('cardDetails'), bn: document.getElementById('cardBanglaMeaning'), cardBanglaAudioBtn: document.getElementById('cardBanglaAudioBtn'), en: document.getElementById('cardEnglishMeaning'), syn: document.getElementById('cardSyn'), anto: document.getElementById('cardAnto'), exEn: document.getElementById('cardExampleEn'), exBn: document.getElementById('cardExampleBn'), fav: document.getElementById('favoriteBtn'), audioMeaning: document.getElementById('meaningAudioBtn'), audioWord: document.getElementById('wordAudioBtn'), audioEx: document.getElementById('exampleAudioBtn'), autoPauseBtn: document.getElementById('autoPauseBtn'), autoInd: document.getElementById('autoAdvanceIndicator'), count: document.getElementById('countdown'),
            // Phrase View DOM elements
            phraseTenseLegend: document.getElementById('phraseTenseLegend'),
            phraseCardViewContainer: document.getElementById('phraseCardViewContainer'),
            phraseCatBadge: document.getElementById('phraseCatBadge'),
            phraseTenseBadge: document.getElementById('phraseTenseBadge'),
            phraseProgressText: document.getElementById('phraseProgressText'),
            phraseProgressSlider: document.getElementById('phraseProgressSlider'),
            phraseAutoPauseBtn: document.getElementById('phraseAutoPauseBtn'),
            phrasePrevBtn: document.getElementById('phrasePrevBtn'),
            phraseNextBtn: document.getElementById('phraseNextBtn'),
            phraseFlashcardCard: document.getElementById('phraseFlashcardCard'),
            phraseFavoriteBtn: document.getElementById('phraseFavoriteBtn'),
            phraseFlashcardInner: document.getElementById('phraseFlashcardInner'),
            phraseCardEmojiImg: document.getElementById('phraseCardEmojiImg'),
            phraseCardEmoji: document.getElementById('phraseCardEmoji'),
            phraseCardEn: document.getElementById('phraseCardEn'),
            phraseAudioBtn: document.getElementById('phraseAudioBtn'),
            phraseCardBn: document.getElementById('phraseCardBn'),
            phraseBnAudioBtn: document.getElementById('phraseBnAudioBtn'),
            phraseAutoAdvanceIndicator: document.getElementById('phraseAutoAdvanceIndicator'),
            phraseCountdown: document.getElementById('phraseCountdown'),
            // Header
            homeHead: document.getElementById('homeHeaderContainer'),
            headerBrandIcon: document.getElementById('headerBrandIcon'),
            headerBrandTitle: document.getElementById('headerBrandTitle'),
            headerBrandSubtitle: document.getElementById('headerBrandSubtitle'),
            headerThemeBtn: document.getElementById('headerThemeBtn'),
            headerThemeIcon: document.getElementById('headerThemeIcon'),
            headerThemeLabel: document.getElementById('headerThemeLabel'),
            // Sidebars & Toggles
            leftSidebar: document.getElementById('leftSidebar'),
            sidebarCategoryHeading: document.getElementById('sidebarCategoryHeading'),
            hideLeftSidebarBtn: document.getElementById('hideLeftSidebarBtn'),
            leftSidebarEdgeBtn: document.getElementById('leftSidebarEdgeBtn'),
            rightSidebar: document.getElementById('rightSidebar'),
            hideRightSidebarBtn: document.getElementById('hideRightSidebarBtn'),
            rightSidebarEdgeBtn: document.getElementById('rightSidebarEdgeBtn'),
            rightTimerTabBtn: document.getElementById('rightTimerTabBtn'),
            rightTimerTabLiveBadge: document.getElementById('rightTimerTabLiveBadge'),
            rightTimerPanel: document.getElementById('rightTimerPanel'),
            rightSettingsTabBtn: document.getElementById('rightSettingsTabBtn'),
            rightProgressTabBtn: document.getElementById('rightProgressTabBtn'),
            rightSettingsPanel: document.getElementById('rightSettingsPanel'),
            rightProgressPanel: document.getElementById('rightProgressPanel'),
            rightEdgeTimerBtn: document.getElementById('rightEdgeTimerBtn'),
            rightEdgeTimerBadge: document.getElementById('rightEdgeTimerBadge'),
            // Progress stats inside right sidebar
            progressModeHeading: document.getElementById('progressModeHeading'),
            todayPrimaryLabel: document.getElementById('todayPrimaryLabel'),
            todaySecondaryLabel: document.getElementById('todaySecondaryLabel'),
            chartLegendPrimary: document.getElementById('chartLegendPrimary'),
            chartLegendSecondary: document.getElementById('chartLegendSecondary'),
            weekChart: document.getElementById('weekChart'), todayWordViewCount: document.getElementById('todayWordViewCount'), todayPhraseViewCount: document.getElementById('todayPhraseViewCount'), progressDayDetail: document.getElementById('progressDayDetail'),
            // Settings inside right sidebar
            wordSettingsGroup: document.getElementById('wordSettingsGroup'),
            phraseSettingsGroup: document.getElementById('phraseSettingsGroup'),
            phrasePatternToggle: document.getElementById('phrasePatternToggle'),
            phraseBanglaToggle: document.getElementById('phraseBanglaToggle'),
            phraseAudioToggle: document.getElementById('phraseAudioToggle'),
            phraseBanglaAudioToggle: document.getElementById('phraseBanglaAudioToggle'),
            phraseVoiceToggle: document.getElementById('phraseVoiceToggle'),
            phraseWritingToggle: document.getElementById('phraseWritingToggle'),
            tWord: document.getElementById('wordAudioToggle'), tMean: document.getElementById('meaningAudioToggle'), tEx: document.getElementById('exampleAudioToggle'), voiceSelect: document.getElementById('voiceSelect'), testVoiceBtn: document.getElementById('testVoiceBtn'), tTime: document.getElementById('autoAdvanceTime'), vTime: document.getElementById('timeValue'), themeSelect: document.getElementById('themeSelect'),
            toTop: document.getElementById('backToTopBtn'),
            catDropdownLabel: document.getElementById('categoryDropdownLabel'), categoryCheckList: document.getElementById('categoryCheckList'),
            wordViewBtn: document.getElementById('wordViewBtn'), phraseViewBtn: document.getElementById('phraseViewBtn'),
            voiceToggle: document.getElementById('wordVoiceToggle'), writingToggle: document.getElementById('wordWritingToggle'),
            voiceTestModal: document.getElementById('voiceTestModal'), voiceTestWord: document.getElementById('voiceTestWord'), voiceTestAudioBtn: document.getElementById('voiceTestAudioBtn'), voiceTestStatus: document.getElementById('voiceTestStatus'), voiceTestMic: document.getElementById('voiceTestMic'), closeVoiceTest: document.getElementById('closeVoiceTest'),
            writingTestModal: document.getElementById('writingTestModal'), writingTestStageLabel: document.getElementById('writingTestStageLabel'), writingTestPrompt: document.getElementById('writingTestPrompt'), writingTestWordShown: document.getElementById('writingTestWordShown'), writingTestInput: document.getElementById('writingTestInput'), writingTestFeedback: document.getElementById('writingTestFeedback'), writingTestSubmit: document.getElementById('writingTestSubmit'), closeWritingTest: document.getElementById('closeWritingTest')
        };

        function syncHeaderHeight() {
            if (els.homeHead) document.documentElement.style.setProperty('--header-h', els.homeHead.offsetHeight + 'px');
        }
        window.addEventListener('resize', syncHeaderHeight);

        // --- LEFT & RIGHT SIDEBAR HIDE / UNHIDE ---
        function setLeftSidebar(open) {
            isLeftSidebarOpen = !!open;
            document.body.classList.toggle('left-sb-open', isLeftSidebarOpen);
            els.leftSidebar.classList.toggle('collapsed', !isLeftSidebarOpen);
            els.leftSidebarEdgeBtn.classList.toggle('hidden', isLeftSidebarOpen);
            const leftEdgeThemeBtn = document.getElementById('leftEdgeThemeBtn');
            if (leftEdgeThemeBtn) leftEdgeThemeBtn.classList.toggle('hidden', isLeftSidebarOpen);
        }

        function setRightSidebar(open) {
            isRightSidebarOpen = !!open;
            document.body.classList.toggle('right-sb-open', isRightSidebarOpen);
            els.rightSidebar.classList.toggle('collapsed', !isRightSidebarOpen);
            els.rightSidebarEdgeBtn.classList.toggle('hidden', isRightSidebarOpen);
            if (els.rightEdgeTimerBtn) els.rightEdgeTimerBtn.classList.toggle('hidden', isRightSidebarOpen);
            if (isRightSidebarOpen && currentRightTab === 'progress') {
                renderProgress();
            }
        }

        function switchRightTab(tab) {
            currentRightTab = tab;
            if (els.rightTimerTabBtn) els.rightTimerTabBtn.classList.toggle('active', tab === 'timer');
            if (els.rightSettingsTabBtn) els.rightSettingsTabBtn.classList.toggle('active', tab === 'settings');
            if (els.rightProgressTabBtn) els.rightProgressTabBtn.classList.toggle('active', tab === 'progress');
            if (els.rightTimerPanel) els.rightTimerPanel.classList.toggle('hidden', tab !== 'timer');
            if (els.rightSettingsPanel) els.rightSettingsPanel.classList.toggle('hidden', tab !== 'settings');
            if (els.rightProgressPanel) els.rightProgressPanel.classList.toggle('hidden', tab !== 'progress');
            if (tab === 'progress') {
                renderProgress();
            }
        }

        // Scroll & Back
        if (els.main && els.toTop) {
            els.main.addEventListener('scroll', () => { els.toTop.classList.toggle('show', els.main.scrollTop > 300); });
            els.toTop.onclick = () => els.main.scrollTo({ top: 0, behavior: 'smooth' });
        }

        // --- PROGRESS TRACKING (Adapts dynamically to Word views vs Phrase views) ---
        function getTodayKey() { return new Date().toISOString().split('T')[0]; }
        function ensureDayRecord(k) {
            if (!usageData[k]) usageData[k] = { w: 0, pw: 0 };
        }
        function trackWordView() {
            const k = getTodayKey(); ensureDayRecord(k);
            usageData[k].w = (usageData[k].w || 0) + 1;
            localStorage.setItem('usageData', JSON.stringify(usageData));
            renderProgress();
        }
        function trackPhraseCardView() {
            const k = getTodayKey(); ensureDayRecord(k);
            usageData[k].pw = (usageData[k].pw || 0) + 1;
            localStorage.setItem('usageData', JSON.stringify(usageData));
            renderProgress();
        }

        function renderProgress() {
            const today = new Date();
            const dKey = getTodayKey();
            const todayData = usageData[dKey] || { w: 0, pw: 0 };
            const todayW = todayData.w || 0;
            const todayPW = todayData.pw || 0;
            const todayTotal = todayW + todayPW;

            if (els.progressModeHeading) {
                els.progressModeHeading.innerHTML = '<span>Today</span>';
            }
            const totalBadge = document.getElementById('progressTodayTotalBadge');
            if (totalBadge) totalBadge.textContent = `${todayTotal} ${todayTotal === 1 ? 'item' : 'items'}`;

            if (els.todayWordViewCount) els.todayWordViewCount.textContent = todayW;
            const todayPhraseViewCount = document.getElementById('todayPhraseViewCount');
            if (todayPhraseViewCount) todayPhraseViewCount.textContent = todayPW;

            // Ratio calculation and visual bar
            const wordPct = todayTotal > 0 ? Math.round((todayW / todayTotal) * 100) : 0;
            const phrasePct = todayTotal > 0 ? (100 - wordPct) : 0;
            const wordRatioLabel = document.getElementById('todayWordRatioPct');
            const phraseRatioLabel = document.getElementById('todayPhraseRatioPct');
            const wordRatioBar = document.getElementById('todayWordRatioBar');
            const phraseRatioBar = document.getElementById('todayPhraseRatioBar');
            if (wordRatioLabel) wordRatioLabel.textContent = `${wordPct}%`;
            if (phraseRatioLabel) phraseRatioLabel.textContent = `${phrasePct}%`;
            if (wordRatioBar) wordRatioBar.style.width = `${wordPct}%`;
            if (phraseRatioBar) phraseRatioBar.style.width = `${phrasePct}%`;

            const favWordCount = document.getElementById('favWordCount');
            const favPhraseCount = document.getElementById('favPhraseCount');
            if (favWordCount) favWordCount.textContent = Object.keys(favorites).length;
            if (favPhraseCount) favPhraseCount.textContent = Object.keys(phraseFavorites).length;

            // 7-DAY PROGRESS BAR CHART WITH EXACT WORD AND PHRASE COUNT
            let weekWordsTotal = 0;
            let weekPhrasesTotal = 0;
            let maxTotalInWeek = 1;
            const daysData = [];
            const daysNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

            for (let i = 6; i >= 0; i--) {
                const d = new Date(today);
                d.setDate(today.getDate() - i);
                const k = d.toISOString().split('T')[0];
                const dayData = usageData[k] || { w: 0, pw: 0 };
                const w = dayData.w || 0;
                const pw = dayData.pw || 0;
                const tot = w + pw;
                weekWordsTotal += w;
                weekPhrasesTotal += pw;
                if (tot > maxTotalInWeek) maxTotalInWeek = tot;
                daysData.push({
                    dateObj: d,
                    key: k,
                    dayName: i === 0 ? 'Today' : daysNames[d.getDay()],
                    isToday: i === 0,
                    w,
                    pw,
                    total: tot
                });
            }

            // Update 7-Day Total stat card
            const weekTotalCombinedCount = document.getElementById('weekTotalCombinedCount');
            if (weekTotalCombinedCount) {
                { const n = weekWordsTotal + weekPhrasesTotal; weekTotalCombinedCount.textContent = `${n} ${n === 1 ? 'item' : 'items'}`; }
            }

            // Calculate consecutive study streak
            let streak = 0;
            for (let i = 0; i < 30; i++) {
                const checkD = new Date(today);
                checkD.setDate(today.getDate() - i);
                const k = checkD.toISOString().split('T')[0];
                const rec = usageData[k];
                const recTotal = rec ? ((rec.w || 0) + (rec.pw || 0)) : 0;
                if (recTotal > 0) {
                    streak++;
                } else if (i > 0) {
                    break;
                }
            }
            const studyStreakCount = document.getElementById('studyStreakCount');
            if (studyStreakCount) {
                studyStreakCount.textContent = `${Math.max(1, streak)} ${Math.max(1, streak) === 1 ? 'day' : 'days'}`;
            }

            // Render the 7-day progress bar columns
            if (els.weekChart) {
                els.weekChart.innerHTML = '';
                const chartHeight = 84; // px height of chart bar area

                daysData.forEach((day) => {
                    const col = document.createElement('div');
                    col.className = 'flex flex-col items-center flex-1 min-w-0 cursor-pointer group';
                    col.title = `${day.dayName}: ${day.w} Words, ${day.pw} Phrases (Total: ${day.total})`;

                    // Calculate bar heights proportionally
                    const totalBarHeight = day.total > 0
                        ? Math.max(8, Math.round((day.total / Math.max(12, maxTotalInWeek)) * chartHeight))
                        : 4;
                    const wordSegHeight = day.total > 0
                        ? Math.round((day.w / day.total) * totalBarHeight)
                        : 0;
                    const phraseSegHeight = day.total > 0
                        ? (totalBarHeight - wordSegHeight)
                        : 0;

                    col.innerHTML = `
                        <!-- Count Pill Above Bar -->
                        <span class="text-[10px] font-extrabold ${day.total > 0 ? (day.isToday ? 'text-indigo-600 dark:text-indigo-400 font-black' : 'text-gray-700 dark:text-gray-300') : 'text-gray-300 dark:text-gray-600'} mb-1 tabular-nums">
                            ${day.total}
                        </span>
                        <!-- Dual-Stick Vertical Bar -->
                        <div class="w-full flex items-end justify-center h-[88px] px-0.5">
                            <div class="w-full max-w-[18px] bg-gray-100 dark:bg-slate-700 rounded-lg flex flex-col-reverse justify-start overflow-hidden transition-all duration-300 shadow-sm ${day.isToday ? 'ring-2 ring-indigo-500/50 ring-offset-1 dark:ring-offset-slate-800' : 'group-hover:ring-1 group-hover:ring-indigo-300'}" style="height: ${totalBarHeight}px;">
                                ${day.w > 0 ? `<div class="w-full bg-gradient-to-t from-indigo-600 to-indigo-500 transition-all duration-300" style="height: ${wordSegHeight}px;"></div>` : ''}
                                ${day.pw > 0 ? `<div class="w-full bg-gradient-to-t from-pink-600 to-rose-400 transition-all duration-300" style="height: ${phraseSegHeight}px;"></div>` : ''}
                            </div>
                        </div>
                        <!-- Day Name Badge -->
                        <span class="text-[9px] mt-1.5 px-1 py-0.2 rounded-md ${day.isToday ? 'bg-indigo-600 text-white font-extrabold shadow-xs' : 'text-gray-500 dark:text-gray-400 font-semibold group-hover:text-indigo-600'} transition-colors">
                            ${day.dayName}
                        </span>
                        <!-- Micro Word / Phrase count -->
                        <span class="text-[8px] text-gray-400 dark:text-gray-500 mt-0.5 font-medium tabular-nums">
                            ${day.w}w·${day.pw}p
                        </span>
                    `;

                    col.onclick = () => {
                        updateSelectedDayDetail(day);
                    };

                    els.weekChart.appendChild(col);
                });
            }

            // Update default detail card with today's summary
            const todayDay = daysData[daysData.length - 1];
            if (todayDay) {
                updateSelectedDayDetail(todayDay);
            }
        }

        function updateSelectedDayDetail(day) {
            const detailDate = document.getElementById('progressDayDetailDate');
            const detailWords = document.getElementById('progressDayDetailWords');
            const detailPhrases = document.getElementById('progressDayDetailPhrases');
            const detailTotal = document.getElementById('progressDayDetailTotal');
            if (detailDate) {
                detailDate.textContent = day.isToday
                    ? 'Today'
                    : day.dateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
            }
            if (detailWords) detailWords.textContent = `${day.w} ${day.w === 1 ? 'word' : 'words'}`;
            if (detailPhrases) detailPhrases.textContent = `${day.pw} ${day.pw === 1 ? 'phrase' : 'phrases'}`;
            if (detailTotal) detailTotal.textContent = `${day.total} total`;
        }

        // --- CATEGORY SELECTION (Dynamically switches between Word Categories & Phrase Categories) ---
        function shortCatName(full) { const idx = full.indexOf(' ('); return idx > -1 ? full.slice(0, idx) : full; }
        function shuffleArray(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
        function getSelectionKey() { if (selectedCats.has('ALL')) return 'ALL'; return Array.from(selectedCats).sort().join('|'); }
        function getPhraseSelectionKey() { if (selectedPhraseCats.has('ALL')) return 'ALL'; return Array.from(selectedPhraseCats).sort().join('|'); }

        function buildPool() {
            let pool = [];
            if (selectedCats.has('ALL')) {
                Object.keys(wordData).forEach(cat => { wordData[cat].forEach(w => pool.push(Object.assign({}, w, { __cat: cat }))); });
            } else {
                if (selectedCats.has('FAV')) Object.values(favorites).forEach(w => pool.push(Object.assign({}, w, { __cat: w.originalCategory || 'FAV' })));
                selectedCats.forEach(key => { if (key !== 'FAV' && key !== 'ALL' && wordData[key]) wordData[key].forEach(w => pool.push(Object.assign({}, w, { __cat: key }))); });
            }
            return pool;
        }

        function buildPhrasePool() {
            let pool = [];
            if (typeof phraseData === 'undefined') return pool;
            if (selectedPhraseCats.has('ALL')) {
                Object.keys(phraseData).forEach(cat => {
                    phraseData[cat].forEach(p => pool.push(Object.assign({}, p, { __cat: cat })));
                });
            } else {
                if (selectedPhraseCats.has('FAV')) {
                    Object.values(phraseFavorites).forEach(p => pool.push(Object.assign({}, p, { __cat: p.originalCategory || 'FAV' })));
                }
                selectedPhraseCats.forEach(key => {
                    if (key !== 'FAV' && key !== 'ALL' && phraseData[key]) {
                        phraseData[key].forEach(p => pool.push(Object.assign({}, p, { __cat: key })));
                    }
                });
            }
            return pool;
        }

        function updateDropdownLabel() {
            const isPhrase = currentSectionMode === 'phrase';
            const activeSet = isPhrase ? selectedPhraseCats : selectedCats;
            const allText = isPhrase ? 'All Phrases' : 'All Categories';
            let label;
            if (activeSet.has('ALL')) label = allText;
            else {
                const parts = [];
                if (activeSet.has('FAV')) parts.push('Favorites');
                Array.from(activeSet).filter(k => k !== 'FAV').forEach(k => parts.push(shortCatName(k)));
                label = parts.length === 0 ? allText : (parts.length <= 2 ? parts.join(', ') : `${parts.length} categories`);
            }
            if (els.catDropdownLabel) els.catDropdownLabel.textContent = label;
            if (els.sidebarCategoryHeading) els.sidebarCategoryHeading.textContent = isPhrase ? 'Phrase Categories' : 'Word Categories';
        }

        function renderCategoryCheckList() {
            if (!els.categoryCheckList) return;
            const isPhrase = currentSectionMode === 'phrase';
            if (isPhrase && typeof phraseData !== 'undefined') {
                const allCats = Object.keys(phraseData);
                const rowHtml = (key, label, count, emoji) => `<div class="category-check-item ${selectedPhraseCats.has(key) ? 'checked' : ''}" data-key="${key}"><span class="cat-check-box"><i class="fas fa-check"></i></span><span class="cat-emoji">${emoji}</span><span class="cat-label">${label}</span><span class="cat-count">${count}</span></div>`;
                let html = rowHtml('ALL', 'All Phrases', Object.values(phraseData).reduce((s, a) => s + a.length, 0), '💬');
                html += rowHtml('FAV', 'Favorite Phrases', Object.keys(phraseFavorites).length, '⭐');
                allCats.forEach(cat => {
                    const firstEmoji = (phraseData[cat] && phraseData[cat][0] && phraseData[cat][0].em) ? phraseData[cat][0].em : '📝';
                    html += rowHtml(cat, shortCatName(cat), phraseData[cat].length, firstEmoji);
                });
                els.categoryCheckList.innerHTML = html;
            } else {
                const allCats = Object.keys(wordData);
                const rowHtml = (key, label, count, emoji) => `<div class="category-check-item ${selectedCats.has(key) ? 'checked' : ''}" data-key="${key}"><span class="cat-check-box"><i class="fas fa-check"></i></span><span class="cat-emoji">${emoji}</span><span class="cat-label">${label}</span><span class="cat-count">${count}</span></div>`;
                let html = rowHtml('ALL', 'All Categories', Object.values(wordData).reduce((s, a) => s + a.length, 0), '🌐');
                html += rowHtml('FAV', 'Favorites', Object.keys(favorites).length, '⭐');
                allCats.forEach(cat => { html += rowHtml(cat, shortCatName(cat), wordData[cat].length, wordData[cat][0].emoji); });
                els.categoryCheckList.innerHTML = html;
            }
            els.categoryCheckList.querySelectorAll('.category-check-item').forEach(item => { item.onclick = () => toggleCategorySelection(item.dataset.key); });
        }

        function toggleCategorySelection(key) {
            if (currentSectionMode === 'phrase') {
                if (key === 'ALL') {
                    selectedPhraseCats = new Set(['ALL']);
                } else {
                    selectedPhraseCats.delete('ALL');
                    if (selectedPhraseCats.has(key)) { selectedPhraseCats.delete(key); if (selectedPhraseCats.size === 0) selectedPhraseCats.add('ALL'); }
                    else selectedPhraseCats.add(key);
                }
                localStorage.setItem('selectedPhraseCategories', JSON.stringify(Array.from(selectedPhraseCats)));
            } else {
                if (key === 'ALL') {
                    selectedCats = new Set(['ALL']);
                } else {
                    selectedCats.delete('ALL');
                    if (selectedCats.has(key)) { selectedCats.delete(key); if (selectedCats.size === 0) selectedCats.add('ALL'); }
                    else selectedCats.add(key);
                }
                localStorage.setItem('selectedCategories', JSON.stringify(Array.from(selectedCats)));
            }
            renderCategoryCheckList();
            applySelection();
        }

        function applySelection() {
            updateDropdownLabel();
            if (currentSectionMode === 'phrase') {
                currentPhrases = buildPhrasePool();
                syncPhraseSubModeUI();
                if (phraseSubMode === 'video') { renderPhraseVideoPage(); return; }
                const key = getPhraseSelectionKey();
                let idx = phraseCategoryProgress[key] || 0;
                if (idx >= currentPhrases.length) idx = 0;
                currentPhraseIndex = idx;
                if (currentPhrases.length === 0) showPhraseEmptyState(); else showPhrase(currentPhraseIndex);
                return;
            }
            currentWords = buildPool();
            const key = getSelectionKey();
            let idx = categoryProgress[key] || 0;
            if (idx >= currentWords.length) idx = 0;
            currentIndex = idx;
            if (currentWords.length === 0) showEmptyState(); else showWord(currentIndex);
        }

        function showEmptyState() {
            flowToken++; clearTimeout(autoAdvanceTimer); clearInterval(countdownTimer); stopAudio();
            if (els.cardEmojiImg) els.cardEmojiImg.classList.add('hidden');
            if (els.emoji) { els.emoji.classList.remove('hidden'); els.emoji.textContent = '📭'; }
            els.word.textContent = 'No words'; els.details.textContent = '';
            if (els.wordCatBadge) els.wordCatBadge.textContent = 'Words';
            if (els.cardPosBadge) els.cardPosBadge.className = 'card-corner-badge pos-default hidden';
            els.bn.textContent = 'এই বিভাগে কোনো শব্দ নেই'; els.en.textContent = "No favorites yet — tap the star on a word to add one.";
            els.syn.textContent = ''; els.anto.textContent = ''; els.exEn.textContent = ''; els.exBn.textContent = '';
            els.progText.textContent = '0 / 0';
            if (els.slider) { els.slider.max = 0; els.slider.value = 0; }
            els.prev.style.opacity = '0'; els.next.style.opacity = '0'; els.prev.style.pointerEvents = 'none'; els.next.style.pointerEvents = 'none';
            if (els.autoInd) els.autoInd.classList.add('hidden');
            updateWordCardBackgroundImage(null, 0);
        }

        function showPhraseEmptyState() {
            flowToken++; clearTimeout(autoAdvanceTimer); clearInterval(countdownTimer); stopAudio();
            els.phraseCardEmoji.textContent = '📭';
            els.phraseCardEn.textContent = 'No phrases in this category';
            els.phraseCardBn.textContent = 'এই বিভাগে কোনো বাক্য নেই — তারকা চিহ্নে ট্যাপ করে প্রিয় বাক্য যোগ করুন।';
            els.phraseCatBadge.textContent = 'Empty';
            els.phraseProgressText.textContent = '0 / 0';
            els.phrasePrevBtn.disabled = true;
            els.phraseNextBtn.disabled = true;
            els.phrasePrevBtn.style.opacity = '0.42';
            els.phraseNextBtn.style.opacity = '0.42';
            els.phrasePrevBtn.style.pointerEvents = 'none';
            els.phraseNextBtn.style.pointerEvents = 'none';
            if (els.phraseAutoAdvanceIndicator) els.phraseAutoAdvanceIndicator.classList.add('hidden');
            fitPhraseCardText();
        }

        // --- SECTION TOGGLE (Card View / Phrase Section) ---
        function syncModeSidebars() {
            const isPhrase = currentSectionMode === 'phrase';
            // Header brand update
            if (els.headerBrandIcon) els.headerBrandIcon.className = isPhrase ? 'fas fa-comment-dots' : 'fas fa-layer-group';
            if (els.headerBrandTitle) els.headerBrandTitle.textContent = 'Words Flash Cards';
            if (els.headerBrandSubtitle) els.headerBrandSubtitle.textContent = isPhrase ? 'বাক্য ফ্ল্যাশকার্ড' : 'শব্দ ফ্ল্যাশকার্ড';

            // Settings panel switch between Word settings and Phrase settings
            if (els.wordSettingsGroup) els.wordSettingsGroup.classList.toggle('hidden', isPhrase);
            if (els.phraseSettingsGroup) els.phraseSettingsGroup.classList.toggle('hidden', !isPhrase);

            // Sync auto-advance slider with active mode's duration
            const activeTime = isPhrase ? phraseSettings.time : autoAdvanceDuration;
            if (els.tTime) els.tTime.value = activeTime;
            if (els.vTime) els.vTime.textContent = activeTime + 's';

            // Update Left Category Sidebar & Right Progress Sidebar for the current mode
            renderCategoryCheckList();
            updateDropdownLabel();
            renderProgress();
        }

        // --- PHRASE SUB-SECTION: Sentence (card view) | Video (movie clips) ---
        function restorePvSidebars() {
            const sb = window.__pvSidebars; if (!sb) return;
            window.__pvSidebars = null;
            if (sb.l && !isLeftSidebarOpen) setLeftSidebar(true);
            if (sb.r && !isRightSidebarOpen) setRightSidebar(true);
        }
        function syncPhraseSubModeUI() {
            const isVideo = phraseSubMode === 'video';
            const sBtn = document.getElementById('phraseSentenceBtn'), vBtn = document.getElementById('phraseVideoBtn');
            if (sBtn) { sBtn.classList.toggle('active', !isVideo); sBtn.setAttribute('aria-selected', String(!isVideo)); }
            if (vBtn) { vBtn.classList.toggle('active', isVideo); vBtn.setAttribute('aria-selected', String(isVideo)); }
            const card = document.getElementById('phraseCardViewContainer'), vid = document.getElementById('phraseVideoContainer');
            if (card) card.classList.toggle('hidden', isVideo);
            if (vid) vid.classList.toggle('hidden', !isVideo);
            document.body.classList.toggle('phrase-video-mode', isVideo && currentSectionMode === 'phrase');
            if ((!isVideo || currentSectionMode !== 'phrase') && window.PhraseVideo) window.PhraseVideo.stop();
            if (!isVideo || currentSectionMode !== 'phrase') restorePvSidebars();
            if (window.BrandFit) window.BrandFit();
        }

        function renderPhraseVideoPage() {
            flowToken++; clearTimeout(autoAdvanceTimer); clearInterval(countdownTimer); stopAudio(); wake(false);
            if (els.phraseAutoAdvanceIndicator) els.phraseAutoAdvanceIndicator.classList.add('hidden');
            if (window.innerWidth >= 1024) {
                if (!window.__pvSidebars) window.__pvSidebars = { l: isLeftSidebarOpen, r: isRightSidebarOpen };
                if (isLeftSidebarOpen) setLeftSidebar(false);
                if (isRightSidebarOpen) setRightSidebar(false);
            }
            if (window.PhraseVideo) window.PhraseVideo.render();
        }

        function setPhraseSubMode(mode) {
            const next = (mode === 'video') ? 'video' : 'sentence';
            if (next === phraseSubMode) return;
            phraseSubMode = next;
            localStorage.setItem('phraseSubMode', next);
            if (currentSectionMode === 'phrase') applySelection();
            else syncPhraseSubModeUI();
        }

        // Called by video.js when a category chip is picked (keeps the left sidebar in sync)
        window.PhraseBridge = {
            selectCategory(key) {
                selectedPhraseCats = new Set([key || 'ALL']);
                localStorage.setItem('selectedPhraseCategories', JSON.stringify(Array.from(selectedPhraseCats)));
                renderCategoryCheckList(); updateDropdownLabel(); applySelection();
            },
            isDark: () => document.body.classList.contains('dark-mode')
        };

        function switchSection(mode) {
            if (mode === currentSectionMode) return;
            flowToken++;
            clearTimeout(autoAdvanceTimer);
            clearInterval(countdownTimer);
            stopAudio();

            currentSectionMode = (mode === 'phrase') ? 'phrase' : 'word';
            if (els.wordViewBtn) els.wordViewBtn.classList.toggle('active', currentSectionMode === 'word');
            if (els.phraseViewBtn) els.phraseViewBtn.classList.toggle('active', currentSectionMode === 'phrase');

            if (els.wordSectionEl) els.wordSectionEl.classList.toggle('hidden', currentSectionMode !== 'word');
            if (els.phraseSectionEl) els.phraseSectionEl.classList.toggle('hidden', currentSectionMode !== 'phrase');

            if (currentSectionMode !== 'phrase' && window.PhraseVideo) window.PhraseVideo.stop();
            if (currentSectionMode !== 'phrase') restorePvSidebars();
            syncModeSidebars();
            if (typeof syncFullscreenBackdropVisibility === 'function') syncFullscreenBackdropVisibility();

            if (els.autoInd) els.autoInd.classList.add('hidden');
            if (els.phraseAutoAdvanceIndicator) els.phraseAutoAdvanceIndicator.classList.add('hidden');
            wake(false);
            applySelection();
        }

        function toggleFav() {
            const w = currentWords[currentIndex]; if (!w) return;
            const cat = w.__cat || 'Unknown'; const id = w.originalWordId || `${cat}-${w.word}`;
            const wasFav = !!favorites[id];
            if (wasFav) {
                delete favorites[id];
                showToast('Removed from favorites', '<i class="far fa-star text-gray-400"></i>');
                if (selectedCats.has('FAV')) {
                    currentWords = currentWords.filter((x, i) => i !== currentIndex);
                    localStorage.setItem('flashcardFavorites', JSON.stringify(favorites));
                    renderCategoryCheckList();
                    if (currentWords.length === 0) return showEmptyState();
                    if (currentIndex >= currentWords.length) currentIndex = currentWords.length - 1;
                    showWord(currentIndex); return;
                }
            } else {
                favorites[id] = Object.assign({}, w, { originalWordId: id, originalCategory: cat });
                showToast('Added to favorites', '<i class="fas fa-star text-amber-400"></i>');
                if (els.fav) {
                    els.fav.classList.remove('star-burst');
                    void els.fav.offsetWidth;
                    els.fav.classList.add('star-burst');
                }
            }
            localStorage.setItem('flashcardFavorites', JSON.stringify(favorites));
            renderCategoryCheckList();
            updateFavIcon();
        }
        function updateFavIcon() {
            const w = currentWords[currentIndex]; if (!w) return;
            const id = w.originalWordId || `${w.__cat}-${w.word}`;
            const isFav = !!favorites[id];
            if (els.fav) {
                els.fav.className = `card-star-btn ${isFav ? 'favorited' : ''}`;
                els.fav.innerHTML = `<i class="${isFav ? 'fas text-amber-400' : 'far text-gray-300 dark:text-gray-500'} fa-star"></i>`;
            }
        }

        function togglePhraseFav() {
            const p = currentPhrases[currentPhraseIndex]; if (!p) return;
            const cat = p.__cat || 'Unknown';
            const cleanEn = stripHtml(p.en);
            const id = p.originalPhraseId || `${cat}-${cleanEn}`;
            const wasFav = !!phraseFavorites[id];
            if (wasFav) {
                delete phraseFavorites[id];
                showToast('Removed from favorites', '<i class="far fa-star text-gray-400"></i>');
                if (selectedPhraseCats.has('FAV')) {
                    currentPhrases = currentPhrases.filter((x, i) => i !== currentPhraseIndex);
                    localStorage.setItem('phraseFavorites', JSON.stringify(phraseFavorites));
                    renderCategoryCheckList();
                    if (currentPhrases.length === 0) return showPhraseEmptyState();
                    if (currentPhraseIndex >= currentPhrases.length) currentPhraseIndex = currentPhrases.length - 1;
                    showPhrase(currentPhraseIndex); return;
                }
            } else {
                phraseFavorites[id] = Object.assign({}, p, { originalPhraseId: id, originalCategory: cat });
                showToast('Added to favorites', '<i class="fas fa-star text-amber-400"></i>');
                if (els.phraseFavoriteBtn) {
                    els.phraseFavoriteBtn.classList.remove('star-burst');
                    void els.phraseFavoriteBtn.offsetWidth;
                    els.phraseFavoriteBtn.classList.add('star-burst');
                }
            }
            localStorage.setItem('phraseFavorites', JSON.stringify(phraseFavorites));
            renderCategoryCheckList();
            updatePhraseFavIcon();
        }
        function updatePhraseFavIcon() {
            const p = currentPhrases[currentPhraseIndex]; if (!p || !els.phraseFavoriteBtn) return;
            const cleanEn = stripHtml(p.en || '');
            const id = p.originalPhraseId || `${p.__cat || 'Unknown'}-${cleanEn}`;
            const isFav = !!phraseFavorites[id];
            els.phraseFavoriteBtn.className = `card-star-btn ${isFav ? 'favorited' : ''}`;
            els.phraseFavoriteBtn.innerHTML = `<i class="${isFav ? 'fas text-amber-400' : 'far text-gray-300 dark:text-gray-500'} fa-star"></i>`;
        }

        function applyTheme(mode) {
            const isDark = mode === 'dark';
            document.documentElement.classList.toggle('dark', isDark);
            document.body.classList.toggle('dark-mode', isDark);
            isDarkMode = isDark;
            themeMode = isDark ? 'dark' : 'light';
            if (els.themeSelect) els.themeSelect.value = themeMode;
            if (els.headerThemeIcon) {
                els.headerThemeIcon.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
            }
            if (els.headerThemeLabel) {
                els.headerThemeLabel.textContent = isDark ? 'Day' : 'Night';
            }
            if (typeof applyBackgroundThemeVisuals === 'function') applyBackgroundThemeVisuals();
            updateProgress();
            updatePhraseProgress();
        }
        function toggleDarkMode(val) { applyTheme(val); saveSettings(false); }

        function applyCardPosHighlight(pos) {
            const activeClass = getPosClass(pos);
            if (els.card) {
                els.card.classList.remove('active-n', 'active-v', 'active-adj', 'active-adv', 'active-default');
                els.card.classList.add(activeClass);
            }
            if (els.cardPosBadge) {
                const posKey = activeClass.replace('active-', '');
                els.cardPosBadge.className = `card-corner-badge pos-${posKey}`;
                let label = 'Noun';
                if (posKey === 'n') label = 'Noun';
                else if (posKey === 'v') label = 'Verb';
                else if (posKey === 'adj') label = 'Adjective';
                else if (posKey === 'adv') label = 'Adverb';
                else if (pos) label = pos.replace(/\.$/, '').toUpperCase();
                els.cardPosBadge.innerHTML = `<span class="badge-dot"></span><span>${label}</span>`;
            }
            if (els.cardPosLegend) {
                const posKey = activeClass.replace('active-', '');
                els.cardPosLegend.querySelectorAll('.pos-legend-item').forEach(item => {
                    item.classList.toggle('active-pos', item.dataset.pos === posKey);
                });
            }
        }

        function getTenseClass(t) {
            if (t === 'pa') return 'active-t-pa';
            if (t === 'fu') return 'active-t-fu';
            return 'active-t-pr';
        }

        function applyPhraseTenseHighlight(t) {
            const tenseKey = (t === 'pa' || t === 'fu') ? t : 'pr';
            const activeClass = getTenseClass(tenseKey);
            if (els.phraseFlashcardCard) {
                els.phraseFlashcardCard.classList.remove('active-t-pr', 'active-t-pa', 'active-t-fu');
                els.phraseFlashcardCard.classList.add(activeClass);
            }
            if (els.phraseTenseBadge) {
                els.phraseTenseBadge.className = `card-corner-badge tense-${tenseKey}`;
                let label = 'Present';
                if (tenseKey === 'pa') label = 'Past';
                else if (tenseKey === 'fu') label = 'Future';
                els.phraseTenseBadge.innerHTML = `<span class="badge-dot"></span><span>${label}</span>`;
            }
            if (els.phraseTenseLegend) {
                els.phraseTenseLegend.querySelectorAll('.pos-legend-item').forEach(item => {
                    item.classList.toggle('active-pos', item.dataset.tense === tenseKey);
                });
            }
        }

        function applyPhraseDisplayToggles() {
            if (!els.phraseSectionEl) return;
            els.phraseSectionEl.classList.toggle('hide-pattern-underline', !phraseSettings.patternUnderline);
            els.phraseSectionEl.classList.toggle('hide-phrase-bangla', !phraseSettings.showBangla);
            fitPhraseCardText();
        }

        function init() {
            const s = JSON.parse(localStorage.getItem('flashcardSettings')) || {};
            if(s.audio) audioSettings = s.audio;
            if(s.voice) selectedVoiceId = s.voice;
            if(s.time !== undefined) autoAdvanceDuration = s.time;
            isAutoAdvanceEnabled = autoAdvanceDuration > 0;
            themeMode = s.theme || 'light';
            els.tWord.checked = audioSettings.word; els.tMean.checked = audioSettings.meaning; els.tEx.checked = audioSettings.example; els.tTime.value = autoAdvanceDuration; els.vTime.textContent = autoAdvanceDuration + 's'; els.themeSelect.value = themeMode;

            // Load Phrase Settings (default Auto Advance pause is 1 second between phrases, Bangla audio off by default)
            const phs = JSON.parse(localStorage.getItem('phraseSettings')) || {};
            if (phs.audio !== undefined) phraseSettings.audio = !!phs.audio;
            phraseSettings.banglaAudio = (phs.banglaAudio !== undefined) ? !!phs.banglaAudio : false;
            if (phs.patternUnderline !== undefined) phraseSettings.patternUnderline = !!phs.patternUnderline;
            if (phs.showBangla !== undefined) phraseSettings.showBangla = !!phs.showBangla;
            if (phs.voicePractice !== undefined) phraseSettings.voicePractice = !!phs.voicePractice;
            if (phs.writingPractice !== undefined) phraseSettings.writingPractice = !!phs.writingPractice;
            phraseSettings.time = (phs.autoTime !== undefined && phs.autoTime !== null) ? phs.autoTime : 1;

            if (els.phraseAudioToggle) els.phraseAudioToggle.checked = phraseSettings.audio;
            if (els.phraseBanglaAudioToggle) els.phraseBanglaAudioToggle.checked = phraseSettings.banglaAudio;
            if (els.phrasePatternToggle) els.phrasePatternToggle.checked = phraseSettings.patternUnderline;
            if (els.phraseBanglaToggle) els.phraseBanglaToggle.checked = phraseSettings.showBangla;
            if (els.phraseVoiceToggle) els.phraseVoiceToggle.checked = phraseSettings.voicePractice;
            if (els.phraseWritingToggle) els.phraseWritingToggle.checked = phraseSettings.writingPractice;
            applyPhraseDisplayToggles();

            populateVoiceDropdown();
            if ('speechSynthesis' in window) {
                window.speechSynthesis.onvoiceschanged = () => populateVoiceDropdown();
            }
            applyTheme(themeMode);

            const ps = JSON.parse(localStorage.getItem('practiceSettings')) || {};
            practiceSettings.voice = !!ps.voice; practiceSettings.writing = !!ps.writing;
            els.voiceToggle.checked = practiceSettings.voice; els.writingToggle.checked = practiceSettings.writing;
            els.voiceToggle.onchange = () => { practiceSettings.voice = els.voiceToggle.checked; localStorage.setItem('practiceSettings', JSON.stringify(practiceSettings)); };
            els.writingToggle.onchange = () => { practiceSettings.writing = els.writingToggle.checked; localStorage.setItem('practiceSettings', JSON.stringify(practiceSettings)); };

            const savedCats = JSON.parse(localStorage.getItem('selectedCategories'));
            selectedCats = new Set(Array.isArray(savedCats) && savedCats.length ? savedCats : ['ALL']);

            const savedPhraseCats = JSON.parse(localStorage.getItem('selectedPhraseCategories'));
            selectedPhraseCats = new Set(Array.isArray(savedPhraseCats) && savedPhraseCats.length ? savedPhraseCats : ['ALL']);

            syncHeaderHeight();
            renderCategoryCheckList();
            renderProgress();
            setLeftSidebar(isLeftSidebarOpen);
            setRightSidebar(isRightSidebarOpen);
            initThemesAndPopups();
            applySelection();

            // Heading Bar View Switch (Card View / Phrase)
            if (els.wordViewBtn) els.wordViewBtn.onclick = () => switchSection('word');
            if (els.phraseViewBtn) els.phraseViewBtn.onclick = () => switchSection('phrase');
            const _sBtn = document.getElementById('phraseSentenceBtn'), _vBtn = document.getElementById('phraseVideoBtn');
            if (_sBtn) _sBtn.onclick = () => setPhraseSubMode('sentence');
            if (_vBtn) _vBtn.onclick = () => setPhraseSubMode('video');
            syncPhraseSubModeUI();

            // Heading Bar One-Click Day / Night Theme Toggle
            if (els.headerThemeBtn) {
                els.headerThemeBtn.onclick = () => {
                    const nextTheme = isDarkMode ? 'light' : 'dark';
                    toggleDarkMode(nextTheme);
                };
            }

            // Left Sidebar Hide / Unhide controls
            els.hideLeftSidebarBtn.onclick = () => setLeftSidebar(false);
            els.leftSidebarEdgeBtn.onclick = () => setLeftSidebar(true);

            // Right Sidebar Hide / Unhide & Settings/Progress Tab Switch controls
            els.hideRightSidebarBtn.onclick = () => setRightSidebar(false);
            els.rightSidebarEdgeBtn.onclick = () => setRightSidebar(true);
            els.rightSettingsTabBtn.onclick = () => switchRightTab('settings');
            els.rightProgressTabBtn.onclick = () => switchRightTab('progress');

            // On mobile view, tapping main content collapses open sidebar smoothly
            if (els.main) {
                els.main.addEventListener('click', (e) => {
                    if (window.innerWidth < 1024) {
                        if (isLeftSidebarOpen && !els.leftSidebar.contains(e.target)) setLeftSidebar(false);
                        if (isRightSidebarOpen && !els.rightSidebar.contains(e.target)) setRightSidebar(false);
                    }
                });
            }

            if ('speechSynthesis' in window) {
                try { const warm = new SpeechSynthesisUtterance(''); warm.volume = 0; window.speechSynthesis.speak(warm); } catch(e) {}
            }

            // Word Card controls
            els.prev.onclick = prevWord; els.next.onclick = nextWord; els.slider.oninput = (e) => { clearTimeout(autoAdvanceTimer); showWord(e.target.value); };
            els.autoPauseBtn.onclick = toggleAutoPause;
            els.audioWord.onclick = () => speak(currentWords[currentIndex].word, els.audioWord, els.word);
            els.audioMeaning.onclick = () => speak(currentWords[currentIndex].englishMeaning, els.audioMeaning, els.en);
            els.audioEx.onclick = () => speak(currentWords[currentIndex].exampleEn, els.audioEx, els.exEn);
            if (els.cardBanglaAudioBtn) {
                els.cardBanglaAudioBtn.onclick = () => {
                    const w = currentWords[currentIndex];
                    if (w) speakBangla(w.banglaMeaning, els.cardBanglaAudioBtn, els.bn);
                };
            }
            els.fav.onclick = toggleFav;

            // Phrase Card controls
            if (els.phrasePrevBtn) els.phrasePrevBtn.onclick = prevPhrase;
            if (els.phraseNextBtn) els.phraseNextBtn.onclick = nextPhrase;
            if (els.phraseProgressSlider) els.phraseProgressSlider.oninput = (e) => { clearTimeout(autoAdvanceTimer); showPhrase(e.target.value); };
            if (els.phraseAutoPauseBtn) els.phraseAutoPauseBtn.onclick = toggleAutoPause;
            if (els.phraseAudioBtn) els.phraseAudioBtn.onclick = () => {
                const p = currentPhrases[currentPhraseIndex];
                if (p) speakPhraseWordByWord(p.en, els.phraseAudioBtn, els.phraseCardEn);
            };
            if (els.phraseBnAudioBtn) els.phraseBnAudioBtn.onclick = () => {
                const p = currentPhrases[currentPhraseIndex];
                if (p) speakBangla(p.bn, els.phraseBnAudioBtn, els.phraseCardBn);
            };
            if (els.phraseFavoriteBtn) els.phraseFavoriteBtn.onclick = togglePhraseFav;

            window.saveSettings = (updateUI = true) => {
                selectedVoiceId = els.voiceSelect ? els.voiceSelect.value : selectedVoiceId;
                const timeSliderVal = parseInt(els.tTime.value);
                if (currentSectionMode === 'phrase') {
                    phraseSettings.time = timeSliderVal;
                    phraseSettings.autoTime = timeSliderVal;
                } else {
                    autoAdvanceDuration = timeSliderVal;
                    isAutoAdvanceEnabled = timeSliderVal > 0;
                }
                phraseSettings.audio = els.phraseAudioToggle ? els.phraseAudioToggle.checked : phraseSettings.audio;
                phraseSettings.banglaAudio = els.phraseBanglaAudioToggle ? els.phraseBanglaAudioToggle.checked : phraseSettings.banglaAudio;
                phraseSettings.patternUnderline = els.phrasePatternToggle ? els.phrasePatternToggle.checked : phraseSettings.patternUnderline;
                phraseSettings.showBangla = els.phraseBanglaToggle ? els.phraseBanglaToggle.checked : phraseSettings.showBangla;
                phraseSettings.voicePractice = els.phraseVoiceToggle ? els.phraseVoiceToggle.checked : phraseSettings.voicePractice;
                phraseSettings.writingPractice = els.phraseWritingToggle ? els.phraseWritingToggle.checked : phraseSettings.writingPractice;
                localStorage.setItem('phraseSettings', JSON.stringify(phraseSettings));
                applyPhraseDisplayToggles();

                const s = {
                    audio: { word: els.tWord.checked, meaning: els.tMean.checked, example: els.tEx.checked },
                    voice: selectedVoiceId,
                    time: autoAdvanceDuration,
                    theme: els.themeSelect.value
                };
                localStorage.setItem('flashcardSettings', JSON.stringify(s));
                audioSettings = s.audio;
                themeMode = s.theme;
                if(updateUI) els.vTime.textContent = timeSliderVal + 's';
                if(currentSectionMode === 'word' && !('speechSynthesis' in window && window.speechSynthesis.speaking)) resetTimer();
                if(currentSectionMode === 'phrase' && !('speechSynthesis' in window && window.speechSynthesis.speaking)) resetPhraseTimer();
            };
            [els.tWord, els.tMean, els.tEx, els.tTime, els.phraseAudioToggle, els.phraseBanglaAudioToggle, els.phrasePatternToggle, els.phraseBanglaToggle, els.phraseVoiceToggle, els.phraseWritingToggle].forEach(el => {
                if (el) el.onchange = () => saveSettings(true);
            });
            els.tTime.oninput = () => saveSettings(true);
            els.themeSelect.onchange = () => toggleDarkMode(els.themeSelect.value);
            if (els.voiceSelect) {
                els.voiceSelect.onchange = () => {
                    saveSettings(true);
                    let sampleText = 'Hello, welcome to Words Flash Cards';
                    if (currentSectionMode === 'phrase' && currentPhrases[currentPhraseIndex]) {
                        sampleText = currentPhrases[currentPhraseIndex].en;
                    } else if (currentWords[currentIndex] && currentWords[currentIndex].word) {
                        sampleText = currentWords[currentIndex].word;
                    }
                    speak(sampleText);
                };
            }
            if (els.testVoiceBtn) {
                els.testVoiceBtn.onclick = () => {
                    let sampleText = 'Hello, welcome to Words Flash Cards';
                    if (currentSectionMode === 'phrase' && currentPhrases[currentPhraseIndex]) {
                        sampleText = currentPhrases[currentPhraseIndex].en;
                    } else if (currentWords[currentIndex] && currentWords[currentIndex].word) {
                        sampleText = currentWords[currentIndex].word;
                    }
                    speak(sampleText, els.testVoiceBtn);
                };
            }
            document.addEventListener('visibilitychange', () => { if(document.hidden) { stopAudio(); wake(false); } });
        }

        // --- PHRASE CARD FLOW ---
        async function runPhraseCardFlow(myToken) {
            if (currentSectionMode !== 'phrase') return;
            const p = currentPhrases[currentPhraseIndex];
            if (!p) return;
            if (phraseSettings.audio) {
                await wait(200);
                if (myToken !== flowToken) return;
                await speakPhraseWordByWord(p.en, els.phraseAudioBtn, els.phraseCardEn);
            }
            if (myToken !== flowToken) return;
            // By default, a 1-second pause stays between 2 phrases
            await wait(1000);
            if (myToken !== flowToken) return;
            const cleanPhrase = stripHtml(p.en);
            if (phraseSettings.voicePractice) {
                await startVoiceTest({ word: cleanPhrase });
                if (myToken !== flowToken) return;
            }
            if (phraseSettings.writingPractice) {
                await startWritingTest({ word: cleanPhrase });
                if (myToken !== flowToken) return;
            }
            resetPhraseTimer();
        }

        function fitPhraseCardText() {
            if (!els.phraseFlashcardInner || !els.phraseCardEn || !els.phraseCardBn) return;
            const isSmallMobile = window.innerWidth <= 480;
            const enText = (els.phraseCardEn.textContent || '').trim();
            const enSize = isSmallMobile ? (enText.length > 40 ? 1.25 : 1.45) : (enText.length > 40 ? 1.45 : 1.7);
            const bnSize = isSmallMobile ? 0.98 : 1.15;
            els.phraseCardEn.style.fontSize = enSize + 'rem';
            els.phraseCardBn.style.fontSize = bnSize + 'rem';
        }
        window.addEventListener('resize', fitPhraseCardText);

        function showPhrase(i) {
            i = parseInt(i);
            flowToken++;
            const myToken = flowToken;
            stopAudio(); clearTimeout(autoAdvanceTimer); clearInterval(countdownTimer);
            if (els.phraseAutoAdvanceIndicator) els.phraseAutoAdvanceIndicator.classList.add('hidden');
            const p = currentPhrases[i]; if (!p) return;
            trackPhraseCardView();

            if (els.phraseFlashcardInner) els.phraseFlashcardInner.classList.add('flipping');
            setTimeout(() => {
                const emojiChar = p.em || '💬';
                if (els.phraseCardEmojiImg) {
                    const cleanEn = p.en ? stripHtml(p.en) : '';
                    const animUrl = (typeof window.getAnimatedNotoUrl === 'function')
                        ? window.getAnimatedNotoUrl(emojiChar, { word: cleanEn })
                        : null;
                    if (animUrl && navigator.onLine !== false) {
                        els.phraseCardEmojiImg.src = animUrl;
                        els.phraseCardEmojiImg.classList.remove('hidden');
                        if (els.phraseCardEmoji) els.phraseCardEmoji.classList.add('hidden');
                        els.phraseCardEmojiImg.onerror = () => {
                            els.phraseCardEmojiImg.classList.add('hidden');
                            if (els.phraseCardEmoji) {
                                els.phraseCardEmoji.classList.remove('hidden');
                                els.phraseCardEmoji.textContent = emojiChar;
                            }
                        };
                    } else {
                        els.phraseCardEmojiImg.classList.add('hidden');
                        if (els.phraseCardEmoji) {
                            els.phraseCardEmoji.classList.remove('hidden');
                            els.phraseCardEmoji.textContent = emojiChar;
                        }
                    }
                } else if (els.phraseCardEmoji) {
                    els.phraseCardEmoji.textContent = emojiChar;
                }
                // Tokenize words for word-by-word selection & TTS
                els.phraseCardEn.innerHTML = formatPhraseHtmlWithWordTokens(p.en || '');
                els.phraseCardEn.querySelectorAll('.phrase-word-token').forEach(token => {
                    token.addEventListener('click', (e) => {
                        e.stopPropagation();
                        speakSinglePhraseWord(token);
                    });
                });
                els.phraseCardBn.textContent = p.bn || '';
                if (els.phraseCatBadge) els.phraseCatBadge.textContent = shortCatName(p.__cat || 'Phrase');
                currentPhraseIndex = i;
                els.phrasePrevBtn.disabled = (i === 0);
                els.phraseNextBtn.disabled = (i === currentPhrases.length - 1);
                els.phrasePrevBtn.style.opacity = (i === 0) ? '0.42' : '1';
                els.phrasePrevBtn.style.pointerEvents = (i === 0) ? 'none' : 'auto';
                els.phraseNextBtn.style.opacity = (i === currentPhrases.length - 1) ? '0.42' : '1';
                els.phraseNextBtn.style.pointerEvents = (i === currentPhrases.length - 1) ? 'none' : 'auto';
                applyPhraseTenseHighlight(p.t);
                updatePhraseProgress();
                updatePhraseFavIcon();
                fitPhraseCardText();
                if (els.phraseFlashcardInner) {
                    els.phraseFlashcardInner.classList.remove('flipping');
                    els.phraseFlashcardInner.classList.add('card-entrance');
                    setTimeout(() => els.phraseFlashcardInner.classList.remove('card-entrance'), 230);
                }
                runPhraseCardFlow(myToken);
            }, 85);
        }

        function updatePhraseProgress() {
            if (!currentPhrases.length || !els.phraseProgressSlider) return;
            els.phraseProgressSlider.max = Math.max(0, currentPhrases.length - 1);
            els.phraseProgressSlider.value = currentPhraseIndex;
            els.phraseProgressText.textContent = `${currentPhraseIndex + 1} / ${currentPhrases.length}`;
            const denom = Math.max(1, currentPhrases.length - 1);
            const pct = (currentPhraseIndex / denom) * 100;
            const currentPhrase = currentPhrases[currentPhraseIndex];
            const t = currentPhrase ? currentPhrase.t : 'pr';
            const c = t === 'pa' ? '#ec4899' : (t === 'fu' ? '#3b82f6' : '#22c55e');
            const bg = isDarkMode ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0';
            els.phraseProgressSlider.style.background = `linear-gradient(to right, #9929EA 0%, #FF5FCF ${pct}%, ${bg} ${pct}%)`;
            phraseCategoryProgress[getPhraseSelectionKey()] = currentPhraseIndex;
            localStorage.setItem('phraseCategoryProgress', JSON.stringify(phraseCategoryProgress));
        }

        function nextPhrase() { if (currentPhraseIndex < currentPhrases.length - 1) showPhrase(currentPhraseIndex + 1); }
        function prevPhrase() { if (currentPhraseIndex > 0) showPhrase(currentPhraseIndex - 1); }

        function resetPhraseTimer() {
            clearTimeout(autoAdvanceTimer); clearInterval(countdownTimer);
            if (phraseSubMode === 'video') { wake(false); return; }
            if (els.phraseAutoAdvanceIndicator) els.phraseAutoAdvanceIndicator.classList.add('hidden');
            if (autoAdvancePaused) { wake(false); return; }
            if (currentPhraseIndex >= currentPhrases.length - 1) {
                wake(false);
                return;
            }
            // By default, a 1-second pause stays between 2 phrases
            const dur = (phraseSettings.time !== undefined && phraseSettings.time !== null) ? phraseSettings.time : 1;
            const effectiveDur = Math.max(1, dur);
            wake(true);
            if (els.phraseAutoAdvanceIndicator) {
                els.phraseAutoAdvanceIndicator.classList.remove('hidden');
                countdownValue = effectiveDur;
                if (els.phraseCountdown) els.phraseCountdown.textContent = countdownValue + 's';
                countdownTimer = setInterval(() => {
                    countdownValue--;
                    if (els.phraseCountdown) els.phraseCountdown.textContent = countdownValue + 's';
                    if (countdownValue <= 0) clearInterval(countdownTimer);
                }, 1000);
            }
            autoAdvanceTimer = setTimeout(nextPhrase, effectiveDur * 1000);
        }

        // =========================================================================
        // 1. FULL-SCREEN WORD IMAGE MOSAIC (OUTSIDE CARD) & THEME (COLORS + IMAGES)
        // =========================================================================
        const COLOR_THEMES = [
            { id: 'default', name: 'Obsidian Glow', light: '#f6f0ee', dark: 'radial-gradient(circle at 12% 16%, rgba(153, 41, 234, 0.15) 0%, transparent 45%), radial-gradient(circle at 88% 84%, rgba(255, 95, 207, 0.15) 0%, transparent 45%), #0D0A12', swatch: 'linear-gradient(135deg, #0D0A12, #9929EA)' },
            { id: 'slate', name: 'Soft Slate', light: '#f0f4f8', dark: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', swatch: 'linear-gradient(135deg, #cbd5e1, #6366f1)' },
            { id: 'ocean', name: 'Ocean', light: 'linear-gradient(135deg, #e0f2fe 0%, #dbeafe 50%, #e0e7ff 100%)', dark: 'linear-gradient(135deg, #082f49 0%, #0f172a 100%)', swatch: 'linear-gradient(135deg, #0ea5e9, #3b82f6)' },
            { id: 'emerald', name: 'Mint', light: 'linear-gradient(135deg, #d1fae5 0%, #ecfdf5 50%, #ccfbf1 100%)', dark: 'linear-gradient(135deg, #064e3b 0%, #0f172a 100%)', swatch: 'linear-gradient(135deg, #10b981, #14b8a6)' },
            { id: 'sunset', name: 'Sunset', light: 'linear-gradient(135deg, #ffe4e6 0%, #ffedd5 50%, #fef3c7 100%)', dark: 'linear-gradient(135deg, #4c0519 0%, #1e1b4b 100%)', swatch: 'linear-gradient(135deg, #f43f5e, #f59e0b)' },
            { id: 'lavender', name: 'Lavender', light: 'linear-gradient(135deg, #f3e8ff 0%, #ede9fe 50%, #fce7f3 100%)', dark: 'linear-gradient(135deg, #2e1065 0%, #0f172a 100%)', swatch: 'linear-gradient(135deg, #8b5cf6, #ec4899)' },
            { id: 'sand', name: 'Warm Sand', light: 'linear-gradient(135deg, #fef3c7 0%, #fffbeb 50%, #f5f5f4 100%)', dark: 'linear-gradient(135deg, #451a03 0%, #1c1917 100%)', swatch: 'linear-gradient(135deg, #d97706, #fbbf24)' },
            { id: 'aurora', name: 'Aurora', light: 'linear-gradient(135deg, #ccfbf1 0%, #e0e7ff 50%, #fae8ff 100%)', dark: 'linear-gradient(135deg, #042f2e 0%, #1e1b4b 55%, #3b0764 100%)', swatch: 'linear-gradient(135deg, #2dd4bf, #818cf8)' }
        ];

        const IMAGE_THEMES = [
            { id: 'none', name: 'Clean Color', thumb: 'https://tse2.mm.bing.net/th?q=minimal+pastel+gradient+abstract+background&w=400&h=240&c=7&rs=1&p=0', url: '' },
            { id: 'library', name: 'Cozy Library', thumb: 'https://tse1.mm.bing.net/th?q=cozy+study+library+bookshelf+warm+lights&w=400&h=240&c=7&rs=1&p=0', url: 'https://tse1.mm.bing.net/th?q=cozy+study+library+bookshelf+warm+lights+wallpaper&w=1280&h=800&c=7&rs=1&p=0' },
            { id: 'mountains', name: 'Misty Mountains', thumb: 'https://tse2.mm.bing.net/th?q=misty+mountains+sunrise+scenic+landscape&w=400&h=240&c=7&rs=1&p=0', url: 'https://tse2.mm.bing.net/th?q=misty+mountains+sunrise+scenic+landscape+wallpaper&w=1280&h=800&c=7&rs=1&p=0' },
            { id: 'forest', name: 'Zen Forest', thumb: 'https://tse3.mm.bing.net/th?q=sunlight+green+zen+forest+nature&w=400&h=240&c=7&rs=1&p=0', url: 'https://tse3.mm.bing.net/th?q=sunlight+green+zen+forest+nature+wallpaper&w=1280&h=800&c=7&rs=1&p=0' },
            { id: 'rain', name: 'Rainy Window', thumb: 'https://tse4.mm.bing.net/th?q=cozy+raindrops+on+window+blur+city+lights&w=400&h=240&c=7&rs=1&p=0', url: 'https://tse4.mm.bing.net/th?q=cozy+raindrops+on+window+blur+city+lights+wallpaper&w=1280&h=800&c=7&rs=1&p=0' },
            { id: 'ocean-waves', name: 'Ocean Horizon', thumb: 'https://tse1.mm.bing.net/th?q=calm+turquoise+ocean+waves+beach+aerial&w=400&h=240&c=7&rs=1&p=0', url: 'https://tse1.mm.bing.net/th?q=calm+turquoise+ocean+waves+beach+aerial+wallpaper&w=1280&h=800&c=7&rs=1&p=0' },
            { id: 'starry', name: 'Starry Night', thumb: 'https://tse2.mm.bing.net/th?q=milky+way+starry+night+sky+mountain&w=400&h=240&c=7&rs=1&p=0', url: 'https://tse2.mm.bing.net/th?q=milky+way+starry+night+sky+mountain+wallpaper&w=1280&h=800&c=7&rs=1&p=0' }
        ];

        let bgThemeState = {
            wordMosaic: true,
            opacity: 92,
            colorTheme: 'default',
            imageTheme: 'none'
        };

        function saveBgThemeState() {
            localStorage.setItem('bgThemeState', JSON.stringify(bgThemeState));
        }

        function getWordSideImageUrls(w) {
            if (!w || !w.word) return ['', ''];
            const cleanW = stripHtml(w.word).trim();
            const synHint = w.syn ? stripHtml(w.syn).split(',')[0].trim() : '';
            const enHint = w.englishMeaning ? stripHtml(w.englishMeaning).split(/[.;,]/)[0].trim().slice(0, 28) : '';
            const qLeft = `${cleanW} ${synHint} illustration`.trim();
            const qRight = `${cleanW} ${enHint} photo`.trim();
            return [
                `https://tse1.mm.bing.net/th?q=${encodeURIComponent(qLeft)}&w=520&h=520&rs=1&p=0`,
                `https://tse2.mm.bing.net/th?q=${encodeURIComponent(qRight)}&w=520&h=520&rs=1&p=0`
            ];
        }

        function syncFullscreenBackdropVisibility() {
            const leftSideImg = document.getElementById('wordSideImgLeft');
            const rightSideImg = document.getElementById('wordSideImgRight');
            const scenic = document.getElementById('scenicThemeBg');

            const isCardView = currentSectionMode === 'word';
            const showSideImages = isCardView;

            if (leftSideImg) {
                leftSideImg.style.opacity = showSideImages ? '1' : '0';
                leftSideImg.style.display = showSideImages ? 'flex' : 'none';
                leftSideImg.classList.toggle('hidden', !showSideImages);
            }
            if (rightSideImg) {
                rightSideImg.style.opacity = showSideImages ? '1' : '0';
                rightSideImg.style.display = showSideImages ? 'flex' : 'none';
                rightSideImg.classList.toggle('hidden', !showSideImages);
            }

            if (scenic) {
                const selectedImgObj = IMAGE_THEMES.find(t => t.id === bgThemeState.imageTheme);
                if (selectedImgObj && selectedImgObj.url) {
                    scenic.style.backgroundImage = `url("${selectedImgObj.url}")`;
                    scenic.style.opacity = '0.42';
                    scenic.classList.remove('hidden');
                } else {
                    scenic.style.backgroundImage = 'none';
                    scenic.classList.add('hidden');
                }
            }
        }

        function applyBackgroundThemeVisuals() {
            const cTheme = COLOR_THEMES.find(c => c.id === bgThemeState.colorTheme) || COLOR_THEMES[0];
            document.body.style.background = isDarkMode ? cTheme.dark : cTheme.light;
            syncFullscreenBackdropVisibility();
        }

        function updateWordCardBackgroundImage(w, index) {
            const leftSideImg = document.getElementById('wordSideImgLeft');
            const rightSideImg = document.getElementById('wordSideImgRight');
            const leftEl = document.getElementById('wordSideImgLeftEl');
            const rightEl = document.getElementById('wordSideImgRightEl');
            const leftBackdrop = leftSideImg ? leftSideImg.querySelector('.word-side-image-backdrop') : null;
            const rightBackdrop = rightSideImg ? rightSideImg.querySelector('.word-side-image-backdrop') : null;
            syncFullscreenBackdropVisibility();
            if (!w || !w.word) {
                if (leftEl) leftEl.removeAttribute('src');
                if (rightEl) rightEl.removeAttribute('src');
                if (leftBackdrop) leftBackdrop.style.backgroundImage = 'none';
                if (rightBackdrop) rightBackdrop.style.backgroundImage = 'none';
                return;
            }

            const [leftUrl, rightUrl] = getWordSideImageUrls(w);
            const online = navigator.onLine !== false;
            // one try with the word's image, one with a stock photo; if both fail (or offline) the tile hides itself, no retry loop
            const setImg = (imgEl, box, backdrop, url, fallback) => {
                if (!imgEl) return;
                if (!url || !online) {
                    imgEl.onload = imgEl.onerror = null; imgEl.removeAttribute('src');
                    if (backdrop) backdrop.style.backgroundImage = 'none';
                    if (box) box.classList.add('no-img');
                    return;
                }
                imgEl.onload = () => { if (box) box.classList.remove('no-img'); };
                imgEl.onerror = () => {
                    imgEl.onerror = () => { if (box) box.classList.add('no-img'); };
                    imgEl.src = fallback;
                    if (backdrop) backdrop.style.backgroundImage = `url("${fallback}")`;
                };
                imgEl.src = url;
                if (backdrop) backdrop.style.backgroundImage = `url("${url}")`;
            };
            setImg(leftEl, leftSideImg, leftBackdrop, leftUrl, 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=520&auto=format&fit=crop&q=80');
            setImg(rightEl, rightSideImg, rightBackdrop, rightUrl, 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=520&auto=format&fit=crop&q=80');

            // Preload next word's 2 side images (only when online)
            const nextW = currentWords[index + 1];
            if (online && nextW && nextW.word) {
                getWordSideImageUrls(nextW).forEach(u => {
                    if (u) {
                        const p = new Image();
                        p.src = u;
                    }
                });
            }
        }

        // =========================================================================
        // 2. STUDY TIMER & REMINDER ALARM + STUDY BACKGROUND MUSIC PLAYER
        // =========================================================================
        let sharedAudioCtx = null;
        function getAudioCtx() {
            if (!sharedAudioCtx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (AC) sharedAudioCtx = new AC();
            }
            if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
                sharedAudioCtx.resume().catch(() => {});
            }
            return sharedAudioCtx;
        }

        // --- ALARM TONE SYNTHESIZER (5 distinct tones, zero external file dependency) ---
        let alarmRepeatInterval = null;
        function playTimerAlarmPattern(toneType = 'chime') {
            const ctx = getAudioCtx();
            if (!ctx) return;
            const now = ctx.currentTime;
            const notesByTone = {
                chime:   [{ f: 587.33, d: 0.22, t: 0 }, { f: 880, d: 0.25, t: 0.22 }, { f: 1174.66, d: 0.45, t: 0.46 }, { f: 1318.5, d: 0.55, t: 0.85 }],
                digital: [{ f: 960, d: 0.12, t: 0 }, { f: 960, d: 0.12, t: 0.18 }, { f: 960, d: 0.12, t: 0.36 }, { f: 1280, d: 0.32, t: 0.56 }],
                harp:    [{ f: 523.25, d: 0.28, t: 0 }, { f: 659.25, d: 0.28, t: 0.18 }, { f: 783.99, d: 0.28, t: 0.36 }, { f: 1046.5, d: 0.55, t: 0.54 }],
                gong:    [{ f: 220, d: 1.2, t: 0 }, { f: 440, d: 0.9, t: 0.05 }, { f: 659.25, d: 0.7, t: 0.12 }],
                upbeat:  [{ f: 523.25, d: 0.15, t: 0 }, { f: 659.25, d: 0.15, t: 0.16 }, { f: 783.99, d: 0.15, t: 0.32 }, { f: 1046.5, d: 0.42, t: 0.48 }]
            };
            const seq = notesByTone[toneType] || notesByTone.chime;
            seq.forEach(n => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = toneType === 'digital' ? 'square' : (toneType === 'gong' ? 'sine' : 'triangle');
                osc.frequency.setValueAtTime(n.f, now + n.t);
                gain.gain.setValueAtTime(0.001, now + n.t);
                gain.gain.exponentialRampToValueAtTime(toneType === 'digital' ? 0.18 : 0.28, now + n.t + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + n.t);
                osc.stop(now + n.t + n.d + 0.04);
            });
        }

        function startAlarmLoop(toneType) {
            stopAlarmLoop();
            playTimerAlarmPattern(toneType);
            let count = 0;
            alarmRepeatInterval = setInterval(() => {
                count++;
                if (count > 8) {
                    stopAlarmLoop();
                    return;
                }
                playTimerAlarmPattern(toneType);
            }, 2200);
        }

        function stopAlarmLoop() {
            if (alarmRepeatInterval) {
                clearInterval(alarmRepeatInterval);
                alarmRepeatInterval = null;
            }
        }

        // --- STUDY BACKGROUND MUSIC ENGINE (12 Rich Tracks - Relaxing, Ear-Friendly Sound Design) ---
        const STUDY_MUSIC_TRACKS = [
            { id: 'lofi-piano', title: 'Midnight Lo-Fi Piano', cat: 'lofi', catLabel: 'Lo-Fi & Piano', icon: 'fa-keyboard', baseFreq: 261.63, scale: [261.63, 329.63, 392.00, 493.88, 523.25], noiseType: 'pink', noiseLevel: 0.008, tempo: 2200, wave: 'sine' },
            { id: 'rain-window', title: 'Cozy Rain on Window', cat: 'nature', catLabel: 'Nature & Rain', icon: 'fa-cloud-showers-heavy', baseFreq: 174.61, scale: [349.23, 440.00, 523.25], noiseType: 'rain', noiseLevel: 0.035, tempo: 3400, wave: 'sine' },
            { id: 'chill-beats', title: 'Chill Study Rhodes', cat: 'lofi', catLabel: 'Lo-Fi & Piano', icon: 'fa-headphones', baseFreq: 220.00, scale: [220.00, 261.63, 329.63, 392.00, 440.00], noiseType: 'pink', noiseLevel: 0.006, tempo: 1900, wave: 'sine' },
            { id: 'zen-forest', title: 'Zen Forest & Stream', cat: 'nature', catLabel: 'Nature & Rain', icon: 'fa-tree', baseFreq: 293.66, scale: [293.66, 369.99, 440.00, 587.33], noiseType: 'stream', noiseLevel: 0.025, tempo: 2800, wave: 'sine' },
            { id: 'alpha-waves', title: 'Alpha Focus Waves (10Hz)', cat: 'focus', catLabel: 'Focus Waves', icon: 'fa-brain', baseFreq: 196.00, binauralBeat: 10, scale: [196.00, 294.00, 392.00], noiseType: 'pink', noiseLevel: 0.005, tempo: 4200, wave: 'sine' },
            { id: 'ocean-surf', title: 'Calm Ocean Waves', cat: 'nature', catLabel: 'Nature & Rain', icon: 'fa-water', baseFreq: 196.00, scale: [196.00, 246.94, 293.66, 392.00], noiseType: 'ocean', noiseLevel: 0.035, tempo: 3800, wave: 'sine' },
            { id: 'ambient-harp', title: 'Peaceful Garden Harp', cat: 'lofi', catLabel: 'Lo-Fi & Piano', icon: 'fa-guitar', baseFreq: 329.63, scale: [329.63, 392.00, 440.00, 523.25, 659.25], noiseType: 'pink', noiseLevel: 0.005, tempo: 1800, wave: 'triangle' },
            { id: 'campfire-night', title: 'Warm Campfire Night', cat: 'nature', catLabel: 'Nature & Rain', icon: 'fa-fire', baseFreq: 146.83, scale: [293.66, 349.23, 440.00], noiseType: 'fire', noiseLevel: 0.028, tempo: 3000, wave: 'triangle' },
            { id: 'starlight-pad', title: 'Starlight Synth Pad', cat: 'focus', catLabel: 'Focus Waves', icon: 'fa-star', baseFreq: 246.94, scale: [246.94, 329.63, 369.99, 493.88], noiseType: 'pink', noiseLevel: 0.005, tempo: 3600, wave: 'sine' },
            { id: 'library-cafe', title: 'Quiet Library Lounge', cat: 'lofi', catLabel: 'Lo-Fi & Piano', icon: 'fa-mug-hot', baseFreq: 246.94, scale: [246.94, 293.66, 369.99, 440.00], noiseType: 'pink', noiseLevel: 0.012, tempo: 2400, wave: 'triangle' },
            { id: 'singing-bowls', title: 'Tibetan Singing Bowls', cat: 'focus', catLabel: 'Focus Waves', icon: 'fa-bell', baseFreq: 256.00, scale: [256.00, 384.00, 512.00], noiseType: 'pink', noiseLevel: 0.004, tempo: 4000, wave: 'sine' },
            { id: 'theta-memory', title: 'Theta Memory Boost (6Hz)', cat: 'focus', catLabel: 'Focus Waves', icon: 'fa-lightbulb', baseFreq: 180.00, binauralBeat: 6, scale: [180.00, 270.00, 360.00], noiseType: 'pink', noiseLevel: 0.005, tempo: 4400, wave: 'sine' }
        ];

        let musicState = {
            playing: false,
            trackIndex: 0,
            volume: 45,
            muted: false,
            shuffle: false,
            loop: true,
            autoDuck: true,
            isDucked: false,
            category: 'all',
            sleepMinutes: 0
        };
        let musicNodes = null;
        let musicMelodyInterval = null;
        let musicSleepTimeout = null;

        // =====================================================================
        // CURATED YOUTUBE STUDY MUSIC ENGINE (With Scrollable Results & Audio Bar)
        // =====================================================================
        const CURATED_YT_MUSIC = [
            // Lofi Beats
            { id: 'jfKfPfyJRdk', title: 'Lofi Hip Hop Radio - Beats to Relax/Study', channel: 'Lofi Girl', cat: 'lofi', duration: '24/7 Live' },
            { id: '5yx6BWlEVcY', title: 'Chillhop Radio - Jazzy & Lofi Beats', channel: 'Chillhop Music', cat: 'lofi', duration: 'Live' },
            { id: 'rUxyKA_-grg', title: 'Night Lofi Beats for Deep Focus & Work', channel: 'Lofi Lab', cat: 'lofi', duration: '3h 12m' },
            { id: 'S_MOd40zlsk', title: 'Coffee Shop Lofi Study Session', channel: 'Chill Music Lab', cat: 'lofi', duration: '2h 04m' },

            // Rain Sounds
            { id: 'mPZkdNFkNps', title: 'Cozy Rain & Thunder for Study & Sleep', channel: 'Calm Sounds', cat: 'rain', duration: '3h 00m' },
            { id: 'q76bMs-NwRk', title: 'Gentle Rain on Window for Focus', channel: 'Relaxing Ambient', cat: 'rain', duration: '2h 30m' },
            { id: 'jX6kn9_U8qk', title: 'Soft Rain in Tokyo Street Cafe', channel: 'Nomadic Ambience', cat: 'rain', duration: '1h 45m' },

            // Soft Piano
            { id: '4xDzrJKXOOY', title: 'Relaxing Piano Music for Memory & Focus', channel: 'Soothing Relaxation', cat: 'piano', duration: '3h 05m' },
            { id: 'vbaqQ_p5e2Y', title: 'Peaceful Piano - Gentle Study Melodies', channel: 'Yellow Brick Cinema', cat: 'piano', duration: '2h 10m' },
            { id: '1fueZCTYkpA', title: 'Studio Ghibli Piano Collection for Relaxing', channel: 'Ghibli Covers', cat: 'piano', duration: '1h 32m' },

            // Focus Waves (Alpha/Binaural)
            { id: 'WPni755-Krg', title: 'Alpha Waves 432Hz - Super Concentration', channel: 'Brainwave Power', cat: 'alpha', duration: '2h 00m' },
            { id: 'SJ9XUfg4W-o', title: 'Deep Alpha Focus Frequency 10Hz', channel: 'Mind Amend', cat: 'alpha', duration: '1h 50m' },
            { id: 't7n4n6yW59g', title: 'Gamma Focus Waves for Intense Learning', channel: 'Focus Music', cat: 'alpha', duration: '2h 15m' },

            // Cafe Jazz
            { id: 'Dx5qFachd3A', title: 'Warm Jazz Cafe Music - Relaxing Bossa', channel: 'Cafe Music BGM', cat: 'jazz', duration: '3h 40m' },
            { id: 'MYPVQccHhAQ', title: 'Cozy Autumn Coffee Shop Ambience & Jazz', channel: 'Calm Cafe', cat: 'jazz', duration: '2h 20m' },
            { id: 'fEvM-OUbaKs', title: 'Parisian Street Cafe Accordion & Jazz', channel: 'BGM channel', cat: 'jazz', duration: '1h 55m' },

            // Acoustic Guitar
            { id: '2OEL4P1Rz04', title: 'Peaceful Acoustic Guitar Study Ambience', channel: 'Acoustic Chill', cat: 'guitar', duration: '2h 10m' },
            { id: 'L_LUpnjgPso', title: 'Warm Fingerstyle Guitar Instrumental', channel: 'Relax Cafe', cat: 'guitar', duration: '1h 40m' },

            // Nature & Forest
            { id: 'xNN7iTA57jM', title: 'Forest Birds Singing & Gentle River Stream', channel: 'Nature Sounds', cat: 'forest', duration: '3h 10m' },
            { id: 'eKFTSSKCzWA', title: 'Calm Pine Forest Breeze & Ambient Nature', channel: 'Wild Ambience', cat: 'forest', duration: '2h 30m' },

            // Delta Sleep
            { id: '1ZYbU8JGBdU', title: 'Delta Sleep Waves for Mental Recovery', channel: 'Sleep Tube', cat: 'sleep', duration: '4h 00m' },
            { id: 'g7w_yJ5jF5s', title: 'Healing Sleep Music - Stress Relief 432Hz', channel: 'NuMeditationMusic', cat: 'sleep', duration: '3h 00m' },

            // Classical
            { id: 'Rb0UmrCXxVA', title: 'Mozart for Brain Power - Study Symphony', channel: 'HALIDONMUSIC', cat: 'classical', duration: '2h 45m' },
            { id: 'jgpJVI3tDbY', title: 'Chopin Nocturnes for Quiet Study', channel: 'Classic Lounge', cat: 'classical', duration: '2h 12m' }
        ];

        // YouTube Audio Integration Variables
        let ytPlayer = null;
        let ytPlayerReady = false;
        let isYouTubeActive = false;
        let currentYtQuery = 'Lofi Beats';
        let currentYtVideo = CURATED_YT_MUSIC[0];
        let currentYtResults = CURATED_YT_MUSIC.filter(m => m.cat === 'lofi');
        let currentYtIndex = 0;

        function getShortTitle(title, maxLen = 16) {
            if (!title) return 'Study Audio';
            const clean = title.replace(/^YouTube:\s*/i, '').trim();
            return clean.length > maxLen ? clean.slice(0, maxLen - 1) + '…' : clean;
        }

        function getShortCat(cat) {
            if (!cat) return 'Lo-Fi';
            const c = cat.toLowerCase();
            if (c.includes('lofi')) return 'Lo-Fi';
            if (c.includes('rain')) return 'Rain';
            if (c.includes('piano')) return 'Piano';
            if (c.includes('focus') || c.includes('alpha')) return 'Focus';
            if (c.includes('jazz')) return 'Jazz';
            if (c.includes('guitar')) return 'Guitar';
            if (c.includes('nature') || c.includes('forest')) return 'Nature';
            if (c.includes('sleep')) return 'Sleep';
            if (c.includes('classical')) return 'Classical';
            return 'YouTube';
        }

        function renderYtVideoList(videos = currentYtResults) {
            const listEl = document.getElementById('ytVideoList');
            const countEl = document.getElementById('ytResultsCount');
            if (!listEl) return;
            currentYtResults = videos;
            if (countEl) countEl.textContent = `${videos.length} videos · Click to play`;

            if (!videos || videos.length === 0) {
                listEl.innerHTML = `<div class="text-center text-gray-400 py-6 text-xs font-semibold">No videos found. Click any keyword above.</div>`;
                return;
            }

            listEl.innerHTML = videos.map((v, idx) => {
                const isActive = isYouTubeActive && currentYtVideo && currentYtVideo.id === v.id;
                const isPlaying = isActive && musicState.playing;
                return `
                    <div class="yt-video-card ${isActive ? 'active' : ''}" data-idx="${idx}" data-id="${v.id}" title="${v.title}">
                        <div class="yt-thumb-box">
                            <img src="https://img.youtube.com/vi/${v.id}/mqdefault.jpg" alt="${v.title}" loading="lazy" />
                            <div class="yt-thumb-play-overlay">
                                <i class="fas ${isPlaying ? 'fa-pause text-white' : 'fa-play text-white'}"></i>
                            </div>
                        </div>
                        <div class="yt-card-info">
                            <div class="yt-card-title">${v.title}</div>
                            <div class="yt-card-meta">
                                <span class="yt-card-sub">${v.channel || 'Study Music'}</span>
                                <span class="yt-card-badge">${v.duration || 'Live'}</span>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            listEl.querySelectorAll('.yt-video-card').forEach(card => {
                card.onclick = () => {
                    const idx = parseInt(card.dataset.idx) || 0;
                    const v = videos[idx];
                    if (v) playYouTubeVideoItem(v, idx);
                };
            });
        }

        function playYouTubeVideoItem(v, idx = 0) {
            if (!v || !v.id) return;
            currentYtVideo = v;
            currentYtIndex = idx;
            currentYtQuery = v.title;
            stopStudyMusicNodes();
            isYouTubeActive = true;
            musicState.playing = true;

            const ytPlayingStatus = document.getElementById('ytPlayingStatus');
            if (ytPlayingStatus) ytPlayingStatus.textContent = `Playing: ${getShortTitle(v.title, 18)}`;

            if (ytPlayer && ytPlayerReady && typeof ytPlayer.loadVideoById === 'function') {
                try {
                    ytPlayer.setVolume(musicState.volume);
                    ytPlayer.loadVideoById(v.id);
                    ytPlayer.playVideo();
                } catch(e) {
                    console.warn('YT load error', e);
                }
            } else {
                initYouTubePlayer();
                setTimeout(() => {
                    if (ytPlayer && typeof ytPlayer.loadVideoById === 'function') {
                        ytPlayer.setVolume(musicState.volume);
                        ytPlayer.loadVideoById(v.id);
                        ytPlayer.playVideo();
                    }
                }, 1000);
            }

            renderYtVideoList(currentYtResults);
            if (typeof updateMusicPlayerUI === 'function') updateMusicPlayerUI();
        }

        function initYouTubePlayer() {
            if (ytPlayer) return;
            if (window.YT && window.YT.Player) {
                try {
                    ytPlayer = new YT.Player('ytPlayer', {
                        height: '1',
                        width: '1',
                        playerVars: {
                            playsinline: 1,
                            controls: 0,
                            disablekb: 1,
                            fs: 0,
                            rel: 0
                        },
                        events: {
                            onReady: () => {
                                ytPlayerReady = true;
                                if (ytPlayer && typeof ytPlayer.setVolume === 'function') {
                                    ytPlayer.setVolume(musicState.volume);
                                }
                            },
                            onStateChange: (event) => {
                                if (event.data === (window.YT.PlayerState ? window.YT.PlayerState.PLAYING : 1)) {
                                    isYouTubeActive = true;
                                    musicState.playing = true;
                                    if (typeof updateMusicPlayerUI === 'function') updateMusicPlayerUI();
                                } else if (event.data === (window.YT.PlayerState ? window.YT.PlayerState.PAUSED : 2) || event.data === (window.YT.PlayerState ? window.YT.PlayerState.ENDED : 0)) {
                                    if (isYouTubeActive && event.data === 0 && musicState.loop) {
                                        try { ytPlayer.playVideo(); } catch(e){}
                                    }
                                }
                            }
                        }
                    });
                } catch(e) {
                    console.warn('YT player init error', e);
                }
            }
        }

        window.onYouTubeIframeAPIReady = function() {
            initYouTubePlayer();
        };
        if (window.YT && window.YT.Player) {
            initYouTubePlayer();
        }

        function playYouTubeQuery(query) {
            if (!query || !query.trim()) return;
            const q = query.trim().toLowerCase();
            let matched = [];

            // 1. Direct YouTube link or 11-char ID
            if (query.length === 11 && !query.includes(' ') && !query.includes('.')) {
                matched = [{ id: query, title: `Video: ${query}`, channel: 'Custom Video', cat: 'custom', duration: 'Online' }];
            } else if (query.includes('youtube.com/watch?v=')) {
                try {
                    const url = new URL(query);
                    const vId = url.searchParams.get('v');
                    if (vId) matched = [{ id: vId, title: 'YouTube Audio Stream', channel: 'Custom Stream', cat: 'custom', duration: 'Online' }];
                } catch(e){}
            } else if (query.includes('youtu.be/')) {
                const parts = query.split('youtu.be/');
                if (parts[1]) {
                    const vId = parts[1].split('?')[0];
                    matched = [{ id: vId, title: 'YouTube Audio Stream', channel: 'Custom Stream', cat: 'custom', duration: 'Online' }];
                }
            }

            // 2. Keyword matching from CURATED_YT_MUSIC
            if (!matched.length) {
                matched = CURATED_YT_MUSIC.filter(item => {
                    return item.cat.includes(q) ||
                           item.title.toLowerCase().includes(q) ||
                           item.channel.toLowerCase().includes(q) ||
                           q.includes(item.cat);
                });
            }

            // 3. Fallback: subset of curated
            if (!matched.length) {
                matched = CURATED_YT_MUSIC.slice(0, 5);
            }

            currentYtResults = matched;
            renderYtVideoList(matched);
            if (matched.length > 0) {
                playYouTubeVideoItem(matched[0], 0);
            }
        }

        function getEffectiveMusicGain() {
            if (musicState.muted || !musicState.playing) return 0.0001;
            const base = Math.max(0, Math.min(1, musicState.volume / 100)) * 0.38;
            return (musicState.autoDuck && musicState.isDucked) ? base * 0.22 : Math.max(0.001, base);
        }

        function setStudyMusicDucking(ducked) {
            musicState.isDucked = !!ducked;
            if (isYouTubeActive && ytPlayer && ytPlayerReady) {
                try {
                    if (ducked) ytPlayer.setVolume(Math.round(musicState.volume * 0.25));
                    else ytPlayer.setVolume(musicState.volume);
                } catch(e) {}
            }
            if (musicNodes && musicNodes.masterGain && sharedAudioCtx) {
                const target = getEffectiveMusicGain();
                musicNodes.masterGain.gain.setTargetAtTime(target, sharedAudioCtx.currentTime, 0.15);
            }
        }

        function stopStudyMusicNodes() {
            if (musicMelodyInterval) {
                clearInterval(musicMelodyInterval);
                musicMelodyInterval = null;
            }
            if (musicNodes) {
                try {
                    musicNodes.sources.forEach(s => { try { s.stop(); s.disconnect(); } catch(e){} });
                    musicNodes.masterGain.disconnect();
                } catch(e) {}
                musicNodes = null;
            }
        }

        function startStudyMusicTrack() {
            stopStudyMusicNodes();
            isYouTubeActive = false;
            if (ytPlayer && ytPlayerReady) {
                try { ytPlayer.pauseVideo(); } catch(e){}
            }
            if (!musicState.playing) return;
            const ctx = getAudioCtx();
            if (!ctx) return;

            const track = STUDY_MUSIC_TRACKS[musicState.trackIndex] || STUDY_MUSIC_TRACKS[0];
            const masterGain = ctx.createGain();
            masterGain.gain.setValueAtTime(getEffectiveMusicGain(), ctx.currentTime);
            masterGain.connect(ctx.destination);

            // Master low-pass warm filter - removes all harshness and high frequencies
            const masterFilter = ctx.createBiquadFilter();
            masterFilter.type = 'lowpass';
            masterFilter.frequency.setValueAtTime(550, ctx.currentTime);
            masterFilter.Q.setValueAtTime(0.7, ctx.currentTime);
            masterFilter.connect(masterGain);

            const sources = [];

            // 1. Ultra-gentle warm harmonic pad drone
            const padOsc1 = ctx.createOscillator();
            const padOsc2 = ctx.createOscillator();
            const padGain = ctx.createGain();
            padOsc1.type = 'sine';
            padOsc2.type = 'sine';
            padOsc1.frequency.setValueAtTime(track.baseFreq, ctx.currentTime);
            padOsc2.frequency.setValueAtTime(track.binauralBeat ? (track.baseFreq + track.binauralBeat) : (track.baseFreq * 1.5), ctx.currentTime);
            padGain.gain.setValueAtTime(0.0001, ctx.currentTime);
            padGain.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 2.5);
            padOsc1.connect(padGain);
            padOsc2.connect(padGain);
            padGain.connect(masterFilter);
            padOsc1.start();
            padOsc2.start();
            sources.push(padOsc1, padOsc2);

            // 2. Soft soothing filtered noise layer (rain / ocean / stream / cozy warmth)
            const bufferSize = ctx.sampleRate * 3;
            const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const output = noiseBuffer.getChannelData(0);
            let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
            for (let i = 0; i < bufferSize; i++) {
                const white = Math.random() * 2 - 1;
                b0 = 0.99886 * b0 + white * 0.0555179;
                b1 = 0.99332 * b1 + white * 0.0750759;
                b2 = 0.96900 * b2 + white * 0.1538520;
                b3 = 0.86650 * b3 + white * 0.3104856;
                b4 = 0.55000 * b4 + white * 0.5329522;
                b5 = -0.7616 * b5 - white * 0.0168980;
                output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.03;
                b6 = white * 0.115926;
            }
            const whiteNoise = ctx.createBufferSource();
            whiteNoise.buffer = noiseBuffer;
            whiteNoise.loop = true;

            const filter = ctx.createBiquadFilter();
            filter.type = track.noiseType === 'rain' ? 'bandpass' : 'lowpass';
            filter.frequency.setValueAtTime(track.noiseType === 'rain' ? 850 : (track.noiseType === 'ocean' ? 320 : 500), ctx.currentTime);

            const noiseGain = ctx.createGain();
            noiseGain.gain.setValueAtTime(track.noiseLevel || 0.015, ctx.currentTime);

            if (track.noiseType === 'ocean' || track.noiseType === 'stream') {
                const lfo = ctx.createOscillator();
                const lfoGain = ctx.createGain();
                lfo.frequency.setValueAtTime(0.12, ctx.currentTime);
                lfoGain.gain.setValueAtTime(0.02, ctx.currentTime);
                lfo.connect(lfoGain);
                lfoGain.connect(noiseGain.gain);
                lfo.start();
                sources.push(lfo);
            }

            whiteNoise.connect(filter);
            filter.connect(noiseGain);
            noiseGain.connect(masterFilter);
            whiteNoise.start();
            sources.push(whiteNoise);

            musicNodes = { masterGain, masterFilter, sources };

            // 3. Gentle relaxing notes (Soft felt piano / Rhodes / Garden Harp)
            const playNote = () => {
                if (!musicState.playing || !musicNodes || !sharedAudioCtx) return;
                const scale = track.scale || [261.63, 329.63, 392.00, 523.25];
                const freq = scale[Math.floor(Math.random() * scale.length)];
                const now = sharedAudioCtx.currentTime;
                const osc = sharedAudioCtx.createOscillator();
                const nGain = sharedAudioCtx.createGain();
                osc.type = track.wave || 'sine';
                osc.frequency.setValueAtTime(freq, now);
                const dur = Math.max(2.0, (track.tempo || 2200) / 1000 * 1.3);
                nGain.gain.setValueAtTime(0.00001, now);
                // Gentle 380ms linear attack: soft, warm, completely fatigue-free
                nGain.gain.linearRampToValueAtTime(0.048, now + 0.38);
                nGain.gain.exponentialRampToValueAtTime(0.00001, now + dur);
                osc.connect(nGain);
                nGain.connect(musicNodes.masterFilter);
                osc.start(now);
                osc.stop(now + dur + 0.1);
            };
            playNote();
            musicMelodyInterval = setInterval(playNote, track.tempo || 2200);
        }

        function initThemesAndPopups() {
            // Load saved background theme settings
            try {
                const savedBg = JSON.parse(localStorage.getItem('bgThemeState'));
                if (savedBg) Object.assign(bgThemeState, savedBg);
            } catch(e) {}

            const sidebarThemeBtn = document.getElementById('sidebarThemeBtn');
            const leftEdgeThemeBtn = document.getElementById('leftEdgeThemeBtn');
            const headerPaletteThemeBtn = document.getElementById('headerPaletteThemeBtn');
            const leftThemePopup = document.getElementById('leftThemePopup');
            const closeLeftThemePopup = document.getElementById('closeLeftThemePopup');
            const wordMosaicToggle = document.getElementById('wordMosaicToggle');
            const mosaicOpacitySlider = document.getElementById('mosaicOpacitySlider');
            const mosaicOpacityVal = document.getElementById('mosaicOpacityVal');
            const colorThemeGrid = document.getElementById('colorThemeGrid');
            const imageThemeGrid = document.getElementById('imageThemeGrid');

            // Timer Popup Elements (Separated from Settings)
            const timerFlyoutPopup = document.getElementById('timerFlyoutPopup');
            const headerTimerBtn = document.getElementById('headerTimerBtn');
            const rightEdgeTimerBtn = document.getElementById('rightEdgeTimerBtn');
            const sidebarTimerTriggerBtn = document.getElementById('sidebarTimerTriggerBtn');
            const closeTimerPopupBtn = document.getElementById('closeTimerPopupBtn');

            function positionPopupBeside(popupEl, btnEl, isLeft = true) {
                if (!popupEl || !btnEl) return;
                const rect = btnEl.getBoundingClientRect();
                const isMobile = window.innerWidth <= 640;
                if (isMobile) {
                    popupEl.style.left = '10px';
                    popupEl.style.right = '10px';
                    popupEl.style.top = `${Math.min(rect.bottom + 6, window.innerHeight - 380)}px`;
                } else if (isLeft) {
                    // Left side aligned with theme button
                    popupEl.style.left = `${Math.max(12, rect.left)}px`;
                    popupEl.style.right = 'auto';
                    popupEl.style.top = `${rect.bottom + 6}px`;
                } else {
                    // Right side aligned with timer button
                    popupEl.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;
                    popupEl.style.left = 'auto';
                    popupEl.style.top = `${rect.bottom + 6}px`;
                }
            }

            function toggleThemePopup(anchorBtn = null) {
                if (!leftThemePopup) return;
                const willOpen = leftThemePopup.classList.contains('hidden');
                if (willOpen && timerFlyoutPopup) timerFlyoutPopup.classList.add('hidden');
                leftThemePopup.classList.toggle('hidden', !willOpen);
                const trigger = anchorBtn || sidebarThemeBtn || leftEdgeThemeBtn;
                if (willOpen && trigger) {
                    positionPopupBeside(leftThemePopup, trigger, true);
                }
                if (sidebarThemeBtn) sidebarThemeBtn.classList.toggle('active', willOpen);
                if (leftEdgeThemeBtn) leftEdgeThemeBtn.classList.toggle('active', willOpen);
                if (headerPaletteThemeBtn) headerPaletteThemeBtn.classList.toggle('active', willOpen);
            }

            if (sidebarThemeBtn) {
                sidebarThemeBtn.onclick = (e) => {
                    e.stopPropagation();
                    toggleThemePopup(sidebarThemeBtn);
                };
            }
            if (leftEdgeThemeBtn) {
                leftEdgeThemeBtn.onclick = (e) => {
                    e.stopPropagation();
                    toggleThemePopup(leftEdgeThemeBtn);
                };
            }
            if (headerPaletteThemeBtn) {
                headerPaletteThemeBtn.onclick = (e) => {
                    e.stopPropagation();
                    toggleThemePopup(headerPaletteThemeBtn);
                };
            }
            if (closeLeftThemePopup) {
                closeLeftThemePopup.onclick = () => {
                    if (leftThemePopup) leftThemePopup.classList.add('hidden');
                    if (sidebarThemeBtn) sidebarThemeBtn.classList.remove('active');
                    if (leftEdgeThemeBtn) leftEdgeThemeBtn.classList.remove('active');
                    if (headerPaletteThemeBtn) headerPaletteThemeBtn.classList.remove('active');
                };
            }

            function toggleTimerFlyout(anchorBtn = null) {
                if (!timerFlyoutPopup) return;
                const willOpen = timerFlyoutPopup.classList.contains('hidden');
                if (willOpen && leftThemePopup) leftThemePopup.classList.add('hidden');
                timerFlyoutPopup.classList.toggle('hidden', !willOpen);
                const trigger = anchorBtn || sidebarTimerTriggerBtn || rightEdgeTimerBtn || headerTimerBtn;
                if (willOpen && trigger) {
                    positionPopupBeside(timerFlyoutPopup, trigger, false);
                }
                if (sidebarTimerTriggerBtn) sidebarTimerTriggerBtn.classList.toggle('active', willOpen);
                if (headerTimerBtn) headerTimerBtn.classList.toggle('active', willOpen);
            }

            if (headerTimerBtn) {
                headerTimerBtn.onclick = (e) => {
                    e.stopPropagation();
                    toggleTimerFlyout(headerTimerBtn);
                };
            }
            if (rightEdgeTimerBtn) {
                rightEdgeTimerBtn.onclick = (e) => {
                    e.stopPropagation();
                    toggleTimerFlyout(rightEdgeTimerBtn);
                };
            }
            if (sidebarTimerTriggerBtn) {
                sidebarTimerTriggerBtn.onclick = (e) => {
                    e.stopPropagation();
                    toggleTimerFlyout(sidebarTimerTriggerBtn);
                };
            }
            // Beside sound on/off button in music pill: '-' button means close timer popup
            if (closeTimerPopupBtn) {
                closeTimerPopupBtn.onclick = (e) => {
                    e.stopPropagation();
                    if (timerFlyoutPopup) timerFlyoutPopup.classList.add('hidden');
                    if (headerTimerBtn) headerTimerBtn.classList.remove('active');
                };
            }

            document.addEventListener('click', (e) => {
                // Close Theme Popup when clicking outside
                if (leftThemePopup && !leftThemePopup.classList.contains('hidden')) {
                    const insideTheme = leftThemePopup.contains(e.target);
                    const onThemeTrigger = [sidebarThemeBtn, leftEdgeThemeBtn, headerPaletteThemeBtn].some(b => b && b.contains(e.target));
                    if (!insideTheme && !onThemeTrigger) {
                        leftThemePopup.classList.add('hidden');
                        if (sidebarThemeBtn) sidebarThemeBtn.classList.remove('active');
                        if (leftEdgeThemeBtn) leftEdgeThemeBtn.classList.remove('active');
                        if (headerPaletteThemeBtn) headerPaletteThemeBtn.classList.remove('active');
                    }
                }
                // Close Timer Popup when clicking outside
                if (timerFlyoutPopup && !timerFlyoutPopup.classList.contains('hidden')) {
                    const insideTimer = timerFlyoutPopup.contains(e.target);
                    const onTimerTrigger = [headerTimerBtn, rightEdgeTimerBtn, sidebarTimerTriggerBtn].some(b => b && b.contains(e.target));
                    if (!insideTimer && !onTimerTrigger) {
                        timerFlyoutPopup.classList.add('hidden');
                        if (headerTimerBtn) headerTimerBtn.classList.remove('active');
                    }
                }
            });

            // --- Render Color Themes & Image Themes ---
            function renderThemeGrids() {
                if (wordMosaicToggle) wordMosaicToggle.checked = !!bgThemeState.wordMosaic;
                if (mosaicOpacitySlider) mosaicOpacitySlider.value = bgThemeState.opacity;
                if (mosaicOpacityVal) mosaicOpacityVal.textContent = bgThemeState.opacity + '%';

                if (colorThemeGrid) {
                    colorThemeGrid.innerHTML = COLOR_THEMES.map(c => `
                        <button class="color-theme-swatch ${bgThemeState.colorTheme === c.id ? 'active' : ''}" data-color="${c.id}">
                            <span class="color-swatch-circle" style="background: ${c.swatch};"></span>
                            <span class="color-swatch-name">${c.name}</span>
                        </button>
                    `).join('');
                    colorThemeGrid.querySelectorAll('.color-theme-swatch').forEach(btn => {
                        btn.onclick = () => {
                            bgThemeState.colorTheme = btn.dataset.color;
                            saveBgThemeState();
                            renderThemeGrids();
                            applyBackgroundThemeVisuals();
                        };
                    });
                }

                if (imageThemeGrid) {
                    imageThemeGrid.innerHTML = IMAGE_THEMES.map(img => `
                        <button class="image-theme-card ${bgThemeState.imageTheme === img.id ? 'active' : ''}" data-img="${img.id}" style="background-image: url('${img.thumb}');">
                            <span>${img.name}</span>
                        </button>
                    `).join('');
                    imageThemeGrid.querySelectorAll('.image-theme-card').forEach(btn => {
                        btn.onclick = () => {
                            bgThemeState.imageTheme = btn.dataset.img;
                            if (bgThemeState.imageTheme === 'word-mosaic') {
                                bgThemeState.wordMosaic = true;
                            }
                            saveBgThemeState();
                            renderThemeGrids();
                            applyBackgroundThemeVisuals();
                            if (currentSectionMode === 'word' && currentWords[currentIndex]) {
                                updateWordCardBackgroundImage(currentWords[currentIndex], currentIndex);
                            }
                        };
                    });
                }
            }

            if (wordMosaicToggle) {
                wordMosaicToggle.onchange = () => {
                    bgThemeState.wordMosaic = wordMosaicToggle.checked;
                    if (bgThemeState.wordMosaic && bgThemeState.imageTheme === 'none') {
                        bgThemeState.imageTheme = 'word-mosaic';
                    }
                    saveBgThemeState();
                    renderThemeGrids();
                    syncFullscreenBackdropVisibility();
                    if (bgThemeState.wordMosaic && currentWords[currentIndex]) {
                        updateWordCardBackgroundImage(currentWords[currentIndex], currentIndex);
                    }
                };
            }

            if (mosaicOpacitySlider) {
                mosaicOpacitySlider.oninput = (e) => {
                    bgThemeState.opacity = parseInt(e.target.value) || 30;
                    if (mosaicOpacityVal) mosaicOpacityVal.textContent = bgThemeState.opacity + '%';
                    saveBgThemeState();
                    syncFullscreenBackdropVisibility();
                };
            }

            renderThemeGrids();
            applyBackgroundThemeVisuals();

            // =====================================================================
            // STUDY TIMER LOGIC (Screenshot 2 Circular Timer)
            // =====================================================================
            let timerTotalSec = 25 * 60;
            let timerRemainingSec = 25 * 60;
            let timerRunning = false;
            let timerInterval = null;

            const timerDisplay = document.getElementById('studyTimerDisplay');
            const timerProgressArc = document.getElementById('timerProgressArc');
            const timerStartPauseBtn = document.getElementById('timerStartPauseBtn');
            const timerResetBtn = document.getElementById('timerResetBtn');
            const timerSubMinBtn = document.getElementById('timerSubMinBtn');
            const timerAddMinBtn = document.getElementById('timerAddMinBtn');
            const timerStepLabel = document.getElementById('timerStepLabel');
            const rightEdgeTimerBadge = document.getElementById('rightEdgeTimerBadge');
            const rightTimerTabLiveBadge = document.getElementById('rightTimerTabLiveBadge');
            const timerPresetActiveLabel = document.getElementById('timerPresetActiveLabel');

            const timerAlarmModal = document.getElementById('timerAlarmModal');
            const timerAlarmSubtitle = document.getElementById('timerAlarmSubtitle');
            const timerAlarmGoalText = document.getElementById('timerAlarmGoalText');
            const timerAlarmSnoozeBtn = document.getElementById('timerAlarmSnoozeBtn');
            const timerAlarmRestartBtn = document.getElementById('timerAlarmRestartBtn');
            const timerAlarmDismissBtn = document.getElementById('timerAlarmDismissBtn');

            function syncPresetActive(mins) {
                if (timerPresetActiveLabel) timerPresetActiveLabel.textContent = `${mins} min`;
                document.querySelectorAll('.timer-preset-btn').forEach(btn => {
                    const bMin = parseInt(btn.dataset.min, 10);
                    btn.classList.toggle('active', bMin === mins);
                });
            }

            function formatTimerSec(sec) {
                const s = Math.max(0, Math.floor(sec));
                const hrs = Math.floor(s / 3600);
                const mins = Math.floor((s % 3600) / 60);
                const rem = s % 60;
                if (hrs > 0) {
                    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
                }
                return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
            }

            function updateTimerUI() {
                const formatted = formatTimerSec(timerRemainingSec);
                if (timerDisplay) timerDisplay.textContent = formatted;

                // Circular Progress Arc (circumference 2 * PI * 102 ≈ 641)
                if (timerProgressArc) {
                    const pct = timerTotalSec > 0 ? (timerRemainingSec / timerTotalSec) : 0;
                    const offset = 641 * (1 - pct);
                    timerProgressArc.style.strokeDashoffset = offset;
                }

                if (timerStartPauseBtn) {
                    timerStartPauseBtn.innerHTML = timerRunning
                        ? '<i class="fas fa-pause"></i>'
                        : '<i class="fas fa-play"></i>';
                }

                if (rightEdgeTimerBtn) rightEdgeTimerBtn.classList.toggle('running', timerRunning);

                if (rightEdgeTimerBadge) {
                    rightEdgeTimerBadge.textContent = formatted;
                    rightEdgeTimerBadge.classList.toggle('hidden', !timerRunning);
                }

                if (rightTimerTabLiveBadge) {
                    rightTimerTabLiveBadge.textContent = formatted;
                    rightTimerTabLiveBadge.classList.toggle('hidden', !timerRunning);
                }
            }

            function triggerTimerFinished() {
                clearInterval(timerInterval);
                timerInterval = null;
                timerRunning = false;
                updateTimerUI();

                // One default chime sound stays active by default
                startAlarmLoop('chime');

                const minsDone = Math.max(1, Math.round(timerTotalSec / 60));
                if (timerAlarmSubtitle) {
                    timerAlarmSubtitle.textContent = `You completed a ${minsDone}-minute study session!`;
                }
                if (timerAlarmGoalText) {
                    timerAlarmGoalText.textContent = 'Great job staying consistent with your vocabulary & phrase practice!';
                }
                if (timerAlarmModal) {
                    timerAlarmModal.classList.add('active');
                }
            }

            function startTimerCountdown() {
                getAudioCtx();
                if (timerRemainingSec <= 0) timerRemainingSec = timerTotalSec > 0 ? timerTotalSec : 1500;
                timerRunning = true;
                clearInterval(timerInterval);
                updateTimerUI();
                timerInterval = setInterval(() => {
                    timerRemainingSec--;
                    if (timerRemainingSec <= 0) {
                        timerRemainingSec = 0;
                        triggerTimerFinished();
                    } else {
                        updateTimerUI();
                    }
                }, 1000);
            }

            function pauseTimerCountdown() {
                timerRunning = false;
                clearInterval(timerInterval);
                timerInterval = null;
                updateTimerUI();
            }

            function setTimerDuration(seconds, autoStart = false) {
                pauseTimerCountdown();
                timerTotalSec = Math.max(5, seconds);
                timerRemainingSec = timerTotalSec;
                updateTimerUI();
                syncPresetActive(Math.round(timerTotalSec / 60));
                if (autoStart) startTimerCountdown();
            }

            // Wire up PRESET buttons directly under the timer
            document.querySelectorAll('.timer-preset-btn').forEach(btn => {
                btn.onclick = () => {
                    const mins = parseInt(btn.dataset.min, 10) || 25;
                    setTimerDuration(mins * 60, timerRunning);
                    syncPresetActive(mins);
                };
            });

            if (timerStartPauseBtn) {
                timerStartPauseBtn.onclick = () => {
                    if (timerRunning) pauseTimerCountdown();
                    else startTimerCountdown();
                };
            }
            if (timerResetBtn) {
                timerResetBtn.onclick = () => {
                    pauseTimerCountdown();
                    timerRemainingSec = timerTotalSec;
                    updateTimerUI();
                };
            }
            if (timerSubMinBtn) {
                timerSubMinBtn.onclick = () => {
                    if (timerTotalSec > 60) {
                        setTimerDuration(timerTotalSec - 60, timerRunning);
                    }
                };
            }
            if (timerAddMinBtn) {
                timerAddMinBtn.onclick = () => {
                    setTimerDuration(timerTotalSec + 60, timerRunning);
                };
            }

            if (timerAlarmDismissBtn) {
                timerAlarmDismissBtn.onclick = () => {
                    stopAlarmLoop();
                    if (timerAlarmModal) timerAlarmModal.classList.remove('active');
                    timerRemainingSec = timerTotalSec;
                    updateTimerUI();
                };
            }
            if (timerAlarmSnoozeBtn) {
                timerAlarmSnoozeBtn.onclick = () => {
                    stopAlarmLoop();
                    if (timerAlarmModal) timerAlarmModal.classList.remove('active');
                    setTimerDuration(5 * 60, true);
                };
            }
            if (timerAlarmRestartBtn) {
                timerAlarmRestartBtn.onclick = () => {
                    stopAlarmLoop();
                    if (timerAlarmModal) timerAlarmModal.classList.remove('active');
                    timerRemainingSec = timerTotalSec;
                    startTimerCountdown();
                };
            }

            updateTimerUI();
            syncPresetActive(25);

            // =====================================================================
            // STUDY MUSIC PILL & DROPDOWN (Matching Screenshots 2 & 3)
            // =====================================================================
            const studyMusicPill = document.getElementById('studyMusicPill');
            const musicVinylDisc = document.getElementById('musicVinylDisc');
            const musicMuteToggleBtn = document.getElementById('musicMuteToggleBtn');
            const musicSpeakerIcon = document.getElementById('musicSpeakerIcon');
            const musicMenuToggleBtn = document.getElementById('musicMenuToggleBtn');
            const musicDropdownMenu = document.getElementById('musicDropdownMenu');

            let currentMusicTrack = 'energetic'; // Matches Screenshot 3 default
            let isMusicPlaying = false;
            let isMusicMuted = false;
            let activeMusicNodes = null;
            let activeMelodyInterval = null;

            function stopProceduralMusic() {
                if (activeMelodyInterval) {
                    clearInterval(activeMelodyInterval);
                    activeMelodyInterval = null;
                }
                if (activeMusicNodes) {
                    try {
                        activeMusicNodes.sources.forEach(s => { try { s.stop(); s.disconnect(); } catch(e){} });
                        activeMusicNodes.masterGain.disconnect();
                    } catch(e) {}
                    activeMusicNodes = null;
                }
            }

            function startProceduralMusic(trackId) {
                stopProceduralMusic();
                if (trackId === 'off') {
                    isMusicPlaying = false;
                    updateMusicUI();
                    return;
                }
                const ctx = getAudioCtx();
                if (!ctx) return;
                isMusicPlaying = true;

                const masterGain = ctx.createGain();
                const baseVol = isMusicMuted ? 0.0001 : 0.28;
                masterGain.gain.setValueAtTime(baseVol, ctx.currentTime);
                masterGain.connect(ctx.destination);

                const masterFilter = ctx.createBiquadFilter();
                masterFilter.type = 'lowpass';
                masterFilter.frequency.setValueAtTime(650, ctx.currentTime);
                masterFilter.Q.setValueAtTime(0.7, ctx.currentTime);
                masterFilter.connect(masterGain);

                const sources = [];

                const trackConfigs = {
                    energetic: {
                        baseFreq: 220,
                        drone2: 330,
                        filterFreq: 850,
                        notes: [220, 261.63, 293.66, 329.63, 392, 440, 523.25],
                        tempo: 1200,
                        wave: 'sawtooth'
                    },
                    focus: {
                        baseFreq: 196,
                        drone2: 236, // 40Hz binaural beat
                        filterFreq: 450,
                        notes: [196, 246.94, 293.66, 392],
                        tempo: 3200,
                        wave: 'sine'
                    },
                    dramatic: {
                        baseFreq: 146.83,
                        drone2: 220,
                        filterFreq: 480,
                        notes: [146.83, 174.61, 220, 261.63, 293.66],
                        tempo: 2800,
                        wave: 'triangle'
                    },
                    upbeat: {
                        baseFreq: 261.63,
                        drone2: 392,
                        filterFreq: 950,
                        notes: [261.63, 329.63, 392, 523.25, 659.25],
                        tempo: 1400,
                        wave: 'sine'
                    },
                    lofi: {
                        baseFreq: 220,
                        drone2: 277.18,
                        filterFreq: 520,
                        notes: [220, 261.63, 329.63, 392, 440],
                        tempo: 2200,
                        wave: 'sine'
                    }
                };

                const cfg = trackConfigs[trackId] || trackConfigs.energetic;

                // 1. Warm Ambient Drone
                const osc1 = ctx.createOscillator();
                const osc2 = ctx.createOscillator();
                const droneGain = ctx.createGain();
                osc1.type = 'sine';
                osc2.type = 'sine';
                osc1.frequency.setValueAtTime(cfg.baseFreq, ctx.currentTime);
                osc2.frequency.setValueAtTime(cfg.drone2, ctx.currentTime);
                droneGain.gain.setValueAtTime(0.0001, ctx.currentTime);
                droneGain.gain.linearRampToValueAtTime(0.065, ctx.currentTime + 1.8);

                osc1.connect(droneGain);
                osc2.connect(droneGain);
                droneGain.connect(masterFilter);
                osc1.start();
                osc2.start();
                sources.push(osc1, osc2);

                // 2. Vinyl / Texture Ambient Noise
                const bufSize = ctx.sampleRate * 2;
                const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
                const out = noiseBuf.getChannelData(0);
                for (let i = 0; i < bufSize; i++) {
                    out[i] = (Math.random() * 2 - 1) * 0.015;
                }
                const noiseSrc = ctx.createBufferSource();
                noiseSrc.buffer = noiseBuf;
                noiseSrc.loop = true;
                const noiseFilter = ctx.createBiquadFilter();
                noiseFilter.type = 'bandpass';
                noiseFilter.frequency.setValueAtTime(cfg.filterFreq, ctx.currentTime);
                const noiseGain = ctx.createGain();
                noiseGain.gain.setValueAtTime(0.03, ctx.currentTime);
                noiseSrc.connect(noiseFilter);
                noiseFilter.connect(noiseGain);
                noiseGain.connect(masterFilter);
                noiseSrc.start();
                sources.push(noiseSrc);

                activeMusicNodes = { masterGain, masterFilter, sources };

                // 3. Melodic Note Generator
                const playNote = () => {
                    if (!isMusicPlaying || !activeMusicNodes || isMusicMuted) return;
                    const freq = cfg.notes[Math.floor(Math.random() * cfg.notes.length)];
                    const now = ctx.currentTime;
                    const nOsc = ctx.createOscillator();
                    const nGain = ctx.createGain();
                    nOsc.type = cfg.wave;
                    nOsc.frequency.setValueAtTime(freq, now);
                    const dur = Math.max(1.4, cfg.tempo / 1000 * 1.2);
                    nGain.gain.setValueAtTime(0.0001, now);
                    nGain.gain.linearRampToValueAtTime(0.045, now + 0.25);
                    nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
                    nOsc.connect(nGain);
                    nGain.connect(masterFilter);
                    nOsc.start(now);
                    nOsc.stop(now + dur + 0.05);
                };
                playNote();
                activeMelodyInterval = setInterval(playNote, cfg.tempo);

                updateMusicUI();
            }

            function updateMusicUI() {
                // Vinyl disc spinning rotation
                if (musicVinylDisc) {
                    musicVinylDisc.classList.toggle('spinning', isMusicPlaying && !isMusicMuted);
                }
                // Speaker icon
                if (musicSpeakerIcon) {
                    musicSpeakerIcon.className = (isMusicPlaying && !isMusicMuted)
                        ? 'fas fa-volume-up'
                        : 'fas fa-volume-mute';
                }
                // Dropdown menu active indicator & checkmark
                if (musicDropdownMenu) {
                    musicDropdownMenu.querySelectorAll('.music-menu-item').forEach(item => {
                        const tr = item.dataset.track;
                        const isThisActive = (tr === currentMusicTrack);
                        item.classList.toggle('active', isThisActive);
                        const checkIcon = item.querySelector('.music-check-icon');
                        if (checkIcon) checkIcon.classList.toggle('hidden', !isThisActive);
                    });
                }
            }

            // Expose ducking function for TTS
            window.setStudyMusicDucking = function(ducked) {
                if (activeMusicNodes && activeMusicNodes.masterGain && sharedAudioCtx) {
                    const target = isMusicMuted ? 0.0001 : (ducked ? 0.05 : 0.28);
                    activeMusicNodes.masterGain.gain.setTargetAtTime(target, sharedAudioCtx.currentTime, 0.15);
                }
            };

            // Pill Bar Click & Dash Button Click
            if (studyMusicPill) {
                studyMusicPill.onclick = (e) => {
                    if (e.target.closest('#musicMuteToggleBtn')) return;
                    if (musicDropdownMenu) musicDropdownMenu.classList.toggle('hidden');
                };
            }
            if (musicMenuToggleBtn) {
                musicMenuToggleBtn.onclick = (e) => {
                    e.stopPropagation();
                    if (musicDropdownMenu) musicDropdownMenu.classList.toggle('hidden');
                };
            }
            if (musicMuteToggleBtn) {
                musicMuteToggleBtn.onclick = (e) => {
                    e.stopPropagation();
                    if (!isMusicPlaying && currentMusicTrack !== 'off') {
                        startProceduralMusic(currentMusicTrack);
                    } else {
                        isMusicMuted = !isMusicMuted;
                        if (activeMusicNodes && sharedAudioCtx) {
                            activeMusicNodes.masterGain.gain.setTargetAtTime(isMusicMuted ? 0.0001 : 0.28, sharedAudioCtx.currentTime, 0.08);
                        }
                        updateMusicUI();
                    }
                };
            }

            // Dropdown menu selection
            if (musicDropdownMenu) {
                musicDropdownMenu.querySelectorAll('.music-menu-item').forEach(item => {
                    item.onclick = (e) => {
                        e.stopPropagation();
                        const tr = item.dataset.track;
                        currentMusicTrack = tr;
                        if (tr === 'off') {
                            stopProceduralMusic();
                            isMusicPlaying = false;
                        } else {
                            isMusicMuted = false;
                            startProceduralMusic(tr);
                        }
                        updateMusicUI();
                        musicDropdownMenu.classList.add('hidden');
                    };
                });
            }

            // Close dropdown when clicking outside
            document.addEventListener('click', (e) => {
                if (musicDropdownMenu && !musicDropdownMenu.classList.contains('hidden')) {
                    if (!studyMusicPill.contains(e.target) && !musicDropdownMenu.contains(e.target)) {
                        musicDropdownMenu.classList.add('hidden');
                    }
                }
            });

            updateMusicUI();
        }

        function adjustCardTextSizes(w) {
            if (!w) return;
            const isMobile = window.innerWidth <= 640;
            // 1. Word Title
            if (els.word) {
                const len = (w.word || '').length;
                if (isMobile) {
                    if (len > 15) els.word.style.fontSize = '1.45rem';
                    else if (len > 11) els.word.style.fontSize = '1.75rem';
                    else if (len > 8) els.word.style.fontSize = '1.95rem';
                    else els.word.style.fontSize = '2.15rem';
                } else {
                    if (len > 15) els.word.style.fontSize = '1.65rem';
                    else if (len > 11) els.word.style.fontSize = '1.9rem';
                    else if (len > 8) els.word.style.fontSize = '2.1rem';
                    else els.word.style.fontSize = '2.3rem';
                }
            }
            // 2. Bangla Meaning
            if (els.bn) {
                const len = (w.banglaMeaning || '').length;
                if (len > 28) els.bn.style.fontSize = '0.98rem';
                else if (len > 16) els.bn.style.fontSize = '1.08rem';
                else els.bn.style.fontSize = '1.16rem';
            }
            // 3. English Meaning
            if (els.en) {
                const len = (w.englishMeaning || '').length;
                if (len > 50) els.en.style.fontSize = '0.80rem';
                else if (len > 32) els.en.style.fontSize = '0.84rem';
                else els.en.style.fontSize = '0.88rem';
            }
            // 4. Synonyms & Antonyms
            if (els.syn) {
                const len = (w.syn || '').length;
                if (len > 13) els.syn.style.fontSize = '0.78rem';
                else els.syn.style.fontSize = '0.86rem';
            }
            if (els.anto) {
                const len = (w.anto || '').length;
                if (len > 13) els.anto.style.fontSize = '0.78rem';
                else els.anto.style.fontSize = '0.86rem';
            }
            // 5. Example Sentences
            if (els.exEn) {
                const cleanLen = (w.exampleEn || '').replace(/<[^>]*>/g, '').length;
                if (cleanLen > 55) els.exEn.style.fontSize = '0.84rem';
                else if (cleanLen > 36) els.exEn.style.fontSize = '0.88rem';
                else els.exEn.style.fontSize = '0.94rem';
            }
            if (els.exBn) {
                const len = (w.exampleBn || '').length;
                if (len > 38) els.exBn.style.fontSize = '0.78rem';
                else if (len > 24) els.exBn.style.fontSize = '0.82rem';
                else els.exBn.style.fontSize = '0.86rem';
            }
        }

        function showWord(i) {
            i = parseInt(i);
            if (isNaN(i)) i = 0;
            flowToken++;
            const myToken = flowToken;
            stopAudio(); clearTimeout(autoAdvanceTimer); clearInterval(countdownTimer);
            if (els.autoInd) els.autoInd.classList.add('hidden');
            const w = currentWords[i]; if (!w) return;
            trackWordView();
            if (els.inner) els.inner.classList.add('flipping');
            setTimeout(() => {
                // Animated Noto Emoji from https://googlefonts.github.io/noto-emoji-animation/
                if (els.cardEmojiImg) {
                    const animUrl = (typeof window.getAnimatedNotoUrl === 'function')
                        ? window.getAnimatedNotoUrl(w.emoji, w)
                        : null;
                    if (animUrl && navigator.onLine !== false) {
                        els.cardEmojiImg.src = animUrl;
                        els.cardEmojiImg.classList.remove('hidden');
                        if (els.emoji) els.emoji.classList.add('hidden');
                        els.cardEmojiImg.onerror = () => {
                            els.cardEmojiImg.classList.add('hidden');
                            if (els.emoji) {
                                els.emoji.classList.remove('hidden');
                                els.emoji.textContent = w.emoji || '✨';
                            }
                        };
                    } else {
                        els.cardEmojiImg.classList.add('hidden');
                        if (els.emoji) {
                            els.emoji.classList.remove('hidden');
                            els.emoji.textContent = w.emoji || '✨';
                        }
                    }
                } else if (els.emoji) {
                    els.emoji.textContent = w.emoji;
                }
                els.word.textContent = w.word;
                els.details.textContent = w.banglaSpelling ? `${w.banglaSpelling}` : (w.pos ? `(${w.pos})` : '');
                if (els.wordCatBadge) els.wordCatBadge.textContent = shortCatName(w.__cat || 'Words');
                els.bn.textContent = w.banglaMeaning; els.en.textContent = w.englishMeaning; els.syn.textContent = w.syn; els.anto.textContent = w.anto;
                els.exEn.innerHTML = w.exampleEn; els.exBn.textContent = w.exampleBn;
                adjustCardTextSizes(w);
                currentIndex = i; els.prev.disabled = (i===0); els.next.disabled = (i===currentWords.length-1);
                els.prev.style.opacity = (i===0)?'0':'1'; els.prev.style.pointerEvents = (i===0)?'none':'auto';
                els.next.style.opacity = (i===currentWords.length-1)?'0':'1'; els.next.style.pointerEvents = (i===currentWords.length-1)?'none':'auto';
                applyCardPosHighlight(w.pos);
                updateWordCardBackgroundImage(w, i);
                updateProgress(); updateFavIcon();
                if (els.inner) {
                    els.inner.scrollTop = 0;
                    els.inner.classList.remove('flipping');
                    els.inner.classList.add('card-entrance');
                    setTimeout(() => els.inner.classList.remove('card-entrance'), 230);
                }
                runCardFlow(myToken);
            }, 85);
        }
        function updateProgress() {
            if (!currentWords.length) return;
            els.slider.max = Math.max(0, currentWords.length - 1); els.slider.value = currentIndex;
            els.progText.textContent = `${currentIndex + 1} / ${currentWords.length}`;
            const denom = Math.max(1, currentWords.length - 1);
            const pct = (currentIndex / denom) * 100;
            const currentWord = currentWords[currentIndex];
            const posClass = currentWord ? getPosClass(currentWord.pos) : 'active-default';
            const posColorMap = {
                'active-n': '#3b82f6',
                'active-v': '#22c55e',
                'active-adj': '#ec4899',
                'active-adv': '#eab308',
                'active-default': '#6366f1'
            };
            const c = posColorMap[posClass] || '#6366f1';
            const bg = isDarkMode ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0';
            els.slider.style.background = `linear-gradient(to right, #9929EA 0%, #FF5FCF ${pct}%, ${bg} ${pct}%)`;
            categoryProgress[getSelectionKey()] = currentIndex; localStorage.setItem('categoryProgress', JSON.stringify(categoryProgress));
        }
        function nextWord() { if(currentIndex < currentWords.length-1) showWord(currentIndex+1); }
        function prevWord() { if(currentIndex > 0) showWord(currentIndex-1); }

        async function wake(on) { try { if(on && !wakeLock && navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen'); else if(!on && wakeLock) { wakeLock.release(); wakeLock = null; } } catch(e){} }
        function resetTimer() {
            clearTimeout(autoAdvanceTimer); clearInterval(countdownTimer); els.autoInd.classList.add('hidden');
            if(autoAdvancePaused) { wake(false); return; }
            if(isAutoAdvanceEnabled && autoAdvanceDuration > 0 && currentIndex < currentWords.length-1) {
                wake(true); els.autoInd.classList.remove('hidden'); countdownValue = autoAdvanceDuration; els.count.textContent = countdownValue + "s";
                countdownTimer = setInterval(() => { countdownValue--; els.count.textContent = countdownValue + "s"; if(countdownValue<=0) clearInterval(countdownTimer); }, 1000);
                autoAdvanceTimer = setTimeout(nextWord, autoAdvanceDuration * 1000);
            } else wake(false);
        }
        function toggleAutoPause() {
            autoAdvancePaused = !autoAdvancePaused;
            const iconHtml = autoAdvancePaused ? '<i class="fas fa-play"></i>' : '<i class="fas fa-pause"></i>';
            els.autoPauseBtn.innerHTML = iconHtml;
            els.autoPauseBtn.classList.toggle('paused', autoAdvancePaused);
            if (els.phraseAutoPauseBtn) {
                els.phraseAutoPauseBtn.innerHTML = iconHtml;
                els.phraseAutoPauseBtn.classList.toggle('paused', autoAdvancePaused);
            }
            if (autoAdvancePaused) {
                clearTimeout(autoAdvanceTimer); clearInterval(countdownTimer);
                els.autoInd.classList.add('hidden');
                if (els.phraseAutoAdvanceIndicator) els.phraseAutoAdvanceIndicator.classList.add('hidden');
                wake(false);
                showToast('Auto-advance paused', '<i class="fas fa-pause text-indigo-400"></i>');
            } else {
                showToast('Auto-advance resumed', '<i class="fas fa-play text-indigo-400"></i>');
                if (!('speechSynthesis' in window && window.speechSynthesis.speaking)) {
                    if (currentSectionMode === 'word') resetTimer();
                    if (currentSectionMode === 'phrase') resetPhraseTimer();
                }
            }
        }

        // --- GLOBAL ACCESSIBILITY & KEYBOARD SHORTCUTS ---
        document.addEventListener('keydown', (e) => {
            const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
            const isTyping = activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select';

            // Escape key always closes modals/popups (User Control & Freedom)
            if (e.key === 'Escape') {
                if (els.voiceTestModal && els.voiceTestModal.classList.contains('active')) {
                    els.voiceTestModal.classList.remove('active');
                    return;
                }
                if (els.writingTestModal && els.writingTestModal.classList.contains('active')) {
                    els.writingTestModal.classList.remove('active');
                    return;
                }
                const timerPopup = document.getElementById('timerFlyoutPopup');
                if (timerPopup && !timerPopup.classList.contains('hidden')) {
                    timerPopup.classList.add('hidden');
                    return;
                }
                const themePopup = document.getElementById('leftThemePopup');
                if (themePopup && !themePopup.classList.contains('hidden')) {
                    themePopup.classList.add('hidden');
                    return;
                }
                const alarmModal = document.getElementById('timerAlarmModal');
                if (alarmModal && !alarmModal.classList.contains('hidden')) {
                    alarmModal.classList.add('hidden');
                    return;
                }
            }

            if (isTyping) return;
            // Video page has its own scrolling; don't drive the hidden sentence card
            if (currentSectionMode === 'phrase' && phraseSubMode === 'video') return;

            if (e.key === 'ArrowRight') {
                e.preventDefault();
                if (currentSectionMode === 'word') nextWord();
                else if (currentSectionMode === 'phrase') nextPhrase();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                if (currentSectionMode === 'word') prevWord();
                else if (currentSectionMode === 'phrase') prevPhrase();
            } else if (e.code === 'Space') {
                e.preventDefault();
                if (currentSectionMode === 'word') {
                    const w = currentWords[currentIndex];
                    if (w) speak(w.word, els.audioWord, els.word);
                } else if (currentSectionMode === 'phrase') {
                    const p = currentPhrases[currentPhraseIndex];
                    if (p) speakPhraseWordByWord(p.en, els.phraseAudioBtn, els.phraseCardEn);
                }
            } else if (e.key === 'f' || e.key === 'F') {
                if (currentSectionMode === 'word') toggleFav();
                else if (currentSectionMode === 'phrase') togglePhraseFav();
            } else if (e.key === 'p' || e.key === 'P') {
                toggleAutoPause();
            }
        });

        // --- HELPER FOR POS COLOR ---
        function getPosClass(pos) {
            if(!pos) return 'active-default';
            const p = pos.toLowerCase();
            if(p.includes('adv')) return 'active-adv';
            if(p.includes('n.')) return 'active-n';
            if(p.includes('v.')) return 'active-v';
            if(p.includes('adj')) return 'active-adj';
            return 'active-default';
        }

        document.addEventListener('DOMContentLoaded', init);
