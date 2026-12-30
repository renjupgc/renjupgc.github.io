/*
 * 连珠杂箱 - 全站共用布局模板
 * ------------------------------------------------------------
 * 页头（站名）、导航栏与右下角的音乐盒集中在这里维护，各页面只保留正文。
 *
 * 页面用法：
 *   <body data-nav="杂史" data-base="../">
 *     <div class="container">
 *       <div id="site-header"></div>
 *       <main> 正文 </main>
 *     </div>
 *     <script src="../assets/layout.js"></script>
 *   </body>
 *
 * data-nav  当前页面所属栏目（对应导航文字），用于高亮
 * data-base 相对站点根目录的前缀；根目录页面留空，子目录页面写 "../"
 */

(function () {
    'use strict';

    /* 资源缓存键：从本脚本的 ?v= 读出版本号，供动态加载的站内资源复用。
       VERSION 由 Actions 每次推送抬升，HTML 的 ?v= 跟着走，这里自动同步。
       动态 import / 动态 script 必须走这里，否则会拿到 CDN 上的旧文件。 */
    var selfScript = document.currentScript;
    var verMatch = selfScript && selfScript.src ? selfScript.src.match(/[?&]v=([^&#]+)/) : null;
    window.ZBX_VER = verMatch ? verMatch[1] : '';
    window.ZBX_ASSET = function (path) {
        if (!window.ZBX_VER || /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(path) || /[?#]/.test(path)) {
            return path;
        }
        return path + '?v=' + window.ZBX_VER;
    };
    /* 给动态 import 用：相对模块名 + 当前版本，返回绝对 URL */
    window.ZBX_MODULE = function (name, baseUrl) {
        var suffix = window.ZBX_VER ? '?v=' + window.ZBX_VER : '';
        if (!baseUrl) { return name + suffix; }
        return new URL(name + suffix, baseUrl).href;
    };

    var SITE = {
        title: '连珠杂箱',
        sub: '文化 · 知识 · 棋理'
    };

    /* 站标：棋枰上的一子，页头与 favicon 共用同一套线条 */
    var MARK = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">' +
        '<path d="M11 3v26M21 3v26M3 11h26M3 21h26" fill="none" ' +
        'stroke="#c9a86f" stroke-width="1.3" opacity="0.72"/>' +
        '<circle cx="16" cy="16" r="4.7" fill="#f2d9a8"/>' +
        '<circle cx="16" cy="16" r="4.7" fill="none" stroke="#17150f" ' +
        'stroke-width="0.9" opacity="0.28"/>' +
        '</svg>';

    /*
     * 页脚：共建署名 + 友情链接，三个链接都指向对应公众号的主页
     * （__biz 取自各号文章页，在微信里点开会直接进公众号）。
     */
    var FOOTER = {
        copy: '2026 由潘冠臣创作',
        links: [
            {
                text: '连珠杂论',
                href: 'https://mp.weixin.qq.com/mp/profile_ext?action=home&__biz=Mzk0MjY4NDIyNA==&scene=124#wechat_redirect'
            },
            {
                text: '中国五子棋',
                href: 'https://mp.weixin.qq.com/mp/profile_ext?action=home&__biz=Mzk0OTQxNTc5Mw==&scene=124#wechat_redirect'
            },
            {
                text: '洛阳五子棋',
                href: 'https://mp.weixin.qq.com/mp/profile_ext?action=home&__biz=Mzk0NTQ0NjMxNQ==&scene=124#wechat_redirect'
            }
        ]
    };

    var NAV = [
        { text: '首页', href: 'index.html' },
        { text: '杂论', href: 'zalun.html' },
        { text: '杂史', href: 'zashi.html' },
        { text: '杂想', href: 'zaxiang.html' },
        { text: '杂豫', href: 'zayu.html' },
        { text: '杂技', href: 'zaji.html' },
        { text: '学堂', href: 'xuetang.html' },
        { text: '关于', href: 'index.html#about' }
    ];

    var base = document.body.getAttribute('data-base') || '';
    var active = document.body.getAttribute('data-nav') || '';

    /*
     * 跳过导航：键盘与读屏用户第一个 Tab 就能直达正文。
     * 页面共用一个 <main>，无刷新换页只换内容，所以 id 与 tabindex 只补一次。
     */
    function renderSkipLink() {
        var main = document.querySelector('main');
        if (!main) {
            return;
        }
        if (!main.id) {
            main.id = 'main';
        }
        if (!main.hasAttribute('tabindex')) {
            main.setAttribute('tabindex', '-1');
        }
        var link = document.querySelector('.skip-link');
        if (link) {
            link.href = '#' + main.id;
            return;
        }
        link = document.createElement('a');
        link.className = 'skip-link';
        link.href = '#' + main.id;
        link.textContent = '跳到正文';
        link.addEventListener('click', function () {
            /* 锚点只移动滚动位置，手动把焦点交给正文，Tab 才不会又绕回导航 */
            window.setTimeout(function () {
                try {
                    main.focus({ preventScroll: true });
                } catch (err) {
                    main.focus();
                }
            }, 0);
        });
        document.body.insertBefore(link, document.body.firstChild);
    }

    function renderHeader() {
        var navHtml = NAV.map(function (item) {
            var isActive = item.text === active;
            var href = item.href === '#' ? '#' : base + item.href;
            return '<a href="' + href + '"' +
                (isActive ? ' class="active" aria-current="page"' : '') +
                '>' + item.text + '</a>';
        }).join('');

        var html =
            '<header class="site-head">\n' +
            '  <div class="site-head-inner">\n' +
            '    <a class="brand" href="' + base + 'index.html">\n' +
            '      <span class="brand-mark">' + MARK + '</span>\n' +
            '      <span class="brand-text">\n' +
            '        <span class="brand-name">' + SITE.title + '</span>\n' +
            '        <span class="brand-sub">' + SITE.sub + '</span>\n' +
            '      </span>\n' +
            '    </a>\n' +
            '    <nav class="site-nav" aria-label="主导航">' + navHtml + '</nav>\n' +
            '    <div class="site-user-slot" data-zbx-user="global" aria-label="用户名"></div>\n' +
            '  </div>\n' +
            '</header>';

        var mount = document.getElementById('site-header');
        if (mount) {
            mount.innerHTML = html;
        }
        watchSticky();
    }

    /* 页脚只挂在最外层容器末尾；无刷新换页不动 <main> 以外的部分，所以只渲染一次 */
    function renderFooter() {
        var host = document.querySelector('.container');
        if (!host) {
            return;
        }
        var el = document.getElementById('site-footer');
        if (!el) {
            el = document.createElement('footer');
            el.id = 'site-footer';
            el.className = 'site-footer';
            host.appendChild(el);
        }

        var links = FOOTER.links.map(function (item) {
            /* href 里带 & ，写进属性要转义，否则 HTML 校验不过 */
            return '<a href="' + item.href.replace(/&/g, '&amp;') +
                '" target="_blank" rel="noopener">' + item.text + '</a>';
        }).join('');

        el.innerHTML =
            '<p class="sf-copy">' + FOOTER.copy +
            '<span class="sf-ver" id="site-ver" hidden></span></p>' +
            '<p class="sf-links"><span class="sf-k">友情链接</span>' + links + '</p>';
        showVersion();
    }

    /*
     * 站点版本：根目录 VERSION 是唯一来源，Actions（bump-version.yml）每次推送抬一次，
     * 页脚读它显示。读不到（本地 file:// 打开、或文件缺失）就整段隐藏，不留空档。
     */
    function showVersion() {
        var el = document.getElementById('site-ver');
        if (!el || !window.fetch) {
            return;
        }
        /* 带时间戳绕过 Pages 的 CDN 缓存，推完刷新就能看到新号 */
        fetch(base + 'VERSION?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
            return r.ok ? r.text() : '';
        }).then(function (txt) {
            var v = String(txt || '').split('\n')[0].trim();
            if (!/^\d+\.\d+\.\d+$/.test(v)) {
                return;
            }
            el.textContent = ' · v' + v;
            el.hidden = false;
        })['catch'](function () { });
    }

    /*
     * 页头滚动后才显现分隔线与投影，静止时保持通透。
     * scroll 回调只写 class，不读尺寸；合并到一次 rAF，避免一帧内反复触发样式重算。
     */
    var sticky = { head: null, raf: 0, bound: false };

    function stickyPaint() {
        sticky.raf = 0;
        if (!sticky.head) {
            return;
        }
        sticky.head.classList.toggle('is-stuck', window.pageYOffset > 8);
    }

    function stickySchedule() {
        if (sticky.raf) {
            return;
        }
        sticky.raf = window.requestAnimationFrame ?
            window.requestAnimationFrame(stickyPaint) : window.setTimeout(stickyPaint, 16);
    }

    function watchSticky() {
        sticky.head = document.querySelector('.site-head');
        if (!sticky.head) {
            return;
        }
        if (!sticky.bound) {
            sticky.bound = true;
            window.addEventListener('scroll', stickySchedule, { passive: true });
        }
        stickyPaint();
    }

    /* 站点图标：避免每页手写 <link>，统一在脚本里挂上 */
    function renderIcon() {
        if (document.querySelector('link[rel="icon"]')) {
            return;
        }
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
            '<rect width="32" height="32" rx="7" fill="#1e1b16"/>' +
            '<path d="M11 4v24M21 4v24M4 11h24M4 21h24" fill="none" ' +
            'stroke="#c9a86f" stroke-width="1.2" opacity="0.55"/>' +
            '<circle cx="16" cy="16" r="4.4" fill="#f0d7a6"/>' +
            '</svg>';
        var link = document.createElement('link');
        link.rel = 'icon';
        link.type = 'image/svg+xml';
        link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
        document.head.appendChild(link);
    }

    /*
     * 长文阅读进度：顶部一条赭金细线
     * ------------------------------------------------------------
     * 原来 scroll 回调每次都读 article.offsetTop / offsetHeight。上一帧刚写过
     * transform，布局已经失效，这一读就是一次强制重排——长文章相当于每帧
     * 重排整页，低端机滚动明显掉帧。
     * 现在几何只在需要时量一次（首次、resize、load、站内换页、文章尺寸变化），
     * 滚动里只读 pageYOffset，并合并到一次 rAF。
     */
    var prog = { bar: null, ro: null, raf: 0, bound: false, top: 0, total: 0 };

    function progPaint() {
        prog.raf = 0;
        if (!prog.bar) {
            return;
        }
        if (prog.total <= 1) {
            prog.bar.style.transform = 'scaleX(0)';
            return;
        }
        var done = (window.pageYOffset - prog.top) / prog.total;
        prog.bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, done)) + ')';
    }

    function progSchedule() {
        if (prog.raf) {
            return;
        }
        prog.raf = window.requestAnimationFrame ?
            window.requestAnimationFrame(progPaint) : window.setTimeout(progPaint, 16);
    }

    /* 只更新缓存，不动观察器，免得回调里 disconnect/observe 自己触发自己 */
    function progRead() {
        var article = document.querySelector('main article');
        if (!article) {
            prog.top = 0;
            prog.total = 0;
            return;
        }
        prog.top = article.offsetTop;
        prog.total = article.offsetHeight - window.innerHeight * 0.6;
    }

    function progMeasure() {
        progRead();
        if (prog.bar && window.ResizeObserver) {
            var article = document.querySelector('main article');
            if (!prog.ro) {
                prog.ro = new window.ResizeObserver(function () {
                    progRead();
                    progSchedule();
                });
            }
            prog.ro.disconnect();
            if (article) {
                prog.ro.observe(article);
            }
        }
        progSchedule();
    }

    function renderProgress() {
        prog.bar = document.getElementById('read-progress');
        if (!prog.bar) {
            prog.bar = document.createElement('div');
            prog.bar.id = 'read-progress';
            prog.bar.className = 'read-progress';
            prog.bar.setAttribute('aria-hidden', 'true');
            document.body.appendChild(prog.bar);
        }

        if (!prog.bound) {
            prog.bound = true;
            window.addEventListener('scroll', progSchedule, { passive: true });
            window.addEventListener('resize', progMeasure);
            window.addEventListener('orientationchange', progMeasure);
            window.addEventListener('load', progMeasure);
            document.addEventListener('zbx:navigate', progMeasure);
        }
        progMeasure();
    }

    renderSkipLink();
    renderHeader();
    renderFooter();
    renderIcon();
    renderProgress();

    /* 供站内无刷新跳转（见文件末尾）在换页后重新高亮导航 */
    window.ZBX = {
        renderHeader: function () {
            base = document.body.getAttribute('data-base') || '';
            active = document.body.getAttribute('data-nav') || '';
            renderSkipLink();
            renderHeader();
            renderFooter();
            renderProgress();
        }
    };
})();

/*
 * 音乐盒
 * ------------------------------------------------------------
 * 全站常驻的悬浮音乐盒，进站尝试自动播放，可随时暂停或静音。
 *
 * - 浏览器禁止带声音的自动播放时，盒子转成提示态，首次点击页面即开始；
 * - 静音与"手动暂停"分别记在 localStorage 与 sessionStorage，
 *   因此在站内翻页不会反复响起，换标签页再进站则自动播放；
 * - 翻页时记住播放位置（sessionStorage），接着往下听。
 */
(function () {
    'use strict';

    if (document.querySelector('.music-box')) {
        return;
    }

    /* 播放列表：按顺序放，最后一首播完回到第一首 */
    var TRACKS = [
        {
            src: 'assets/audio/chengshi-zhiguang.mp3',
            cover: 'assets/img/music-cover-born-in-hesitation.jpg',
            title: '城市之光',
            artist: '汪峰',
            album: '生来彷徨',
            volume: 0.5
        },
        {
            src: 'assets/audio/qingbawo-zailushang-jiaoxing.mp3',
            cover: 'assets/img/music-cover-born-in-hesitation.jpg',
            title: '请把我在路上叫醒',
            artist: '汪峰',
            album: '生来彷徨',
            volume: 0.5
        },
        {
            src: 'assets/audio/bowu.mp3',
            cover: 'assets/img/music-cover-born-in-hesitation.jpg',
            title: '薄雾',
            artist: '汪峰',
            album: '生来彷徨',
            volume: 0.5
        }
    ];

    var K_MUTED = 'zbx_music_muted';
    var K_OFF = 'zbx_music_off';
    var K_TIME = 'zbx_music_time';
    var K_TRACK = 'zbx_music_track';

    var base = document.body.getAttribute('data-base') || '';

    function read(area, key) {
        try {
            return window[area].getItem(key);
        } catch (e) {
            return null;
        }
    }

    function write(area, key, val) {
        try {
            window[area].setItem(key, val);
        } catch (e) {
            /* 隐私模式下忽略 */
        }
    }

    var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.8 5.6v12.8L18.6 12z" fill="currentColor"/></svg>';
    var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7.2" y="5.2" width="3.4" height="13.6" rx="1" fill="currentColor"/><rect x="13.4" y="5.2" width="3.4" height="13.6" rx="1" fill="currentColor"/></svg>';
    var ICON_SOUND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 9.5h3.1L12 5.1v13.8L7.3 14.5H4.2z" fill="currentColor"/><path d="M15.4 8.7a5 5 0 0 1 0 6.6M17.8 6.4a8.3 8.3 0 0 1 0 11.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
    var ICON_MUTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 9.5h3.1L12 5.1v13.8L7.3 14.5H4.2z" fill="currentColor"/><path d="M15.6 9.7l5 4.6m0-4.6l-5 4.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

    /* 唱片用专辑封面：播放时缓缓转动，暂停时停在原角度 */
    var DISC = [
        '<span class="mb-rotor">',
        '<img class="mb-cover" alt="" draggable="false">',
        '</span>'
    ].join('');

    var box = document.createElement('div');
    box.className = 'music-box is-paused';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', '背景音乐 · 音乐盒');
    var MENU = '<div class="mb-menu" hidden aria-label="曲目列表">' +
        '<p class="mb-menu-head">曲目</p>' +
        TRACKS.map(function (t, i) {
            return '<button class="mb-item" type="button" data-i="' + i + '">' +
                '<span class="mb-item-t">' + t.title + '</span>' +
                '<span class="mb-item-s">' + t.artist + ' · ' + t.album + '</span>' +
                '</button>';
        }).join('') +
        '</div>';

    box.innerHTML =
        '<button class="mb-disc" type="button" aria-label="播放或暂停">' + DISC + '</button>' +
        '<button class="mb-meta" type="button" aria-haspopup="true" aria-expanded="false" aria-label="选择曲目">' +
        '<span class="mb-title"></span>' +
        '<span class="mb-sub"></span>' +
        '</button>' +
        '<span class="mb-actions">' +
        '<button class="mb-btn mb-play" type="button" aria-label="播放">' +
        '<span class="ico ico-play">' + ICON_PLAY + '</span>' +
        '<span class="ico ico-pause">' + ICON_PAUSE + '</span>' +
        '</button>' +
        '<button class="mb-btn mb-mute" type="button" aria-label="静音" aria-pressed="false">' +
        '<span class="ico ico-sound">' + ICON_SOUND + '</span>' +
        '<span class="ico ico-mute">' + ICON_MUTE + '</span>' +
        '</button>' +
        '</span>' +
        MENU;
    document.body.appendChild(box);

    /* 自由拖动：按住盒子拖到任意位置，位置记在 localStorage，换页保留。
       位移超过 5px 才算拖动，避免吞掉播放/静音按钮的点击。 */
    (function makeDraggable() {
        var K_POS = 'zbx_music_pos';
        var pressing = false, dragging = false, moved = false;
        var sx = 0, sy = 0, ox = 0, oy = 0, pid = null;

        function clamp(x, y) {
            var r = box.getBoundingClientRect();
            var maxX = Math.max(0, window.innerWidth - r.width);
            var maxY = Math.max(0, window.innerHeight - r.height);
            return [Math.min(maxX, Math.max(0, x)), Math.min(maxY, Math.max(0, y))];
        }
        function place(x, y) {
            var p = clamp(x, y);
            box.style.left = p[0] + 'px';
            box.style.top = p[1] + 'px';
            box.style.right = 'auto';
            box.style.bottom = 'auto';
        }
        function restore() {
            try {
                var pos = JSON.parse(window.localStorage.getItem(K_POS) || 'null');
                if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
                    place(pos.x, pos.y);
                }
            } catch (e) { /* 隐私模式忽略 */ }
        }

        /* 只在真的拖动起来后才 setPointerCapture。
           早先在 pointerdown 就抓指针，click 会被重定向到盒子本身，
           静音、选曲这些按钮的 click 就收不到了。 */
        box.addEventListener('pointerdown', function (e) {
            if (e.button !== 0 && e.pointerType === 'mouse') { return; }
            if (e.target && e.target.closest && e.target.closest('.mb-menu')) { return; }
            pressing = true;
            dragging = false;
            moved = false;
            sx = e.clientX;
            sy = e.clientY;
            pid = e.pointerId;
            var r = box.getBoundingClientRect();
            ox = r.left;
            oy = r.top;
        });

        document.addEventListener('pointermove', function (e) {
            if (!pressing) { return; }
            var dx = e.clientX - sx, dy = e.clientY - sy;
            if (!dragging && Math.abs(dx) + Math.abs(dy) < 5) { return; }
            if (!dragging) {
                dragging = true;
                try { box.setPointerCapture(pid); } catch (err) { /* 忽略 */ }
            }
            moved = true;
            place(ox + dx, oy + dy);
        }, true);

        function finish() {
            if (!pressing) { return; }
            pressing = false;
            if (!dragging) { pid = null; return; }
            dragging = false;
            try {
                if (pid != null && box.hasPointerCapture && box.hasPointerCapture(pid)) {
                    box.releasePointerCapture(pid);
                }
            } catch (err) { /* 忽略 */ }
            pid = null;
            try {
                var r = box.getBoundingClientRect();
                window.localStorage.setItem(K_POS, JSON.stringify({ x: r.left, y: r.top }));
            } catch (err) { /* 忽略 */ }
            var swallow = function (ev) {
                ev.stopPropagation();
                ev.preventDefault();
                box.removeEventListener('click', swallow, true);
            };
            box.addEventListener('click', swallow, true);
            window.setTimeout(function () { box.removeEventListener('click', swallow, true); }, 350);
        }
        document.addEventListener('pointerup', finish, true);
        document.addEventListener('pointercancel', finish, true);

        window.addEventListener('resize', function () {
            if (box.style.left) { place(parseFloat(box.style.left), parseFloat(box.style.top)); }
        });
        if (document.readyState === 'complete') { restore(); }
        else { window.addEventListener('load', restore); }
    })();

    var audio = document.createElement('audio');
    audio.className = 'mb-audio';
    /* 只预取元数据：带声音的自动播放大多会被拦下，preload="auto" 却照样
       把整首歌拉完（单曲近 10MB），白费流量。真播起来时浏览器自会缓冲。 */
    audio.preload = 'metadata';
    audio.setAttribute('playsinline', '');
    audio.muted = read('localStorage', K_MUTED) === '1';
    document.body.appendChild(audio);

    var discBtn = box.querySelector('.mb-disc');
    var playBtn = box.querySelector('.mb-play');
    var muteBtn = box.querySelector('.mb-mute');
    var subEl = box.querySelector('.mb-sub');
    var titleEl = box.querySelector('.mb-title');
    var coverEl = box.querySelector('.mb-cover');
    var metaBtn = box.querySelector('.mb-meta');
    var menu = box.querySelector('.mb-menu');
    var items = Array.prototype.slice.call(box.querySelectorAll('.mb-item'));
    var subText = '';
    var hinting = false;
    var armed = false;
    var intent = false;      /* 是否本来就该播着 */
    var dead = {};           /* 加载不出来的曲目 */

    /* 当前曲目下标，翻页记住听到哪首 */
    var savedIdx = parseInt(read('sessionStorage', K_TRACK) || '0', 10);
    var idx = (savedIdx >= 0 && savedIdx < TRACKS.length) ? savedIdx : 0;

    function timeKey() {
        return K_TIME + '_' + idx;
    }

    function updateMeta(t) {
        if (!('mediaSession' in navigator) || typeof window.MediaMetadata !== 'function') {
            return;
        }
        try {
            navigator.mediaSession.metadata = new window.MediaMetadata({
                title: t.title,
                artist: t.artist,
                album: t.album,
                artwork: [{ src: base + t.cover, sizes: '220x220', type: 'image/jpeg' }]
            });
        } catch (e) {
            /* 忽略 */
        }
    }

    function setTrack(i) {
        idx = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length;
        var t = TRACKS[idx];
        var next = base + t.src;
        if (audio.getAttribute('src') !== next) {
            audio.src = next;
        }
        audio.volume = t.volume;
        coverEl.setAttribute('src', base + t.cover);
        titleEl.textContent = t.title;
        subText = t.artist + ' · 音乐盒';
        write('sessionStorage', K_TRACK, String(idx));
        updateMeta(t);
        syncMenu();
        render();
    }

    /* 曲目面板：点标题展开，选一首就切过去 */
    function syncMenu() {
        items.forEach(function (b, i) {
            b.classList.toggle('is-current', i === idx);
            b.setAttribute('aria-current', i === idx ? 'true' : 'false');
        });
    }

    function menuOpen() {
        return !menu.hasAttribute('hidden');
    }

    function toggleMenu(open) {
        var want = typeof open === 'boolean' ? open : !menuOpen();
        if (want === menuOpen()) { return; }
        if (want) {
            menu.removeAttribute('hidden');
            syncMenu();
        } else {
            menu.setAttribute('hidden', '');
        }
        metaBtn.setAttribute('aria-expanded', want ? 'true' : 'false');
    }

    metaBtn.addEventListener('click', function () {
        toggleMenu();
    });

    items.forEach(function (b) {
        b.addEventListener('click', function () {
            var i = parseInt(b.getAttribute('data-i'), 10);
            toggleMenu(false);
            if (i === idx) {
                play();
                return;
            }
            switchTo(i, false);
            play();
        });
    });

    document.addEventListener('pointerdown', function (e) {
        if (!menuOpen()) { return; }
        if (e.target && box.contains(e.target)) { return; }
        toggleMenu(false);
    }, true);

    document.addEventListener('keydown', function (e) {
        if (!menuOpen()) { return; }
        if (e.key === 'Escape' || e.key === 'Esc') {
            toggleMenu(false);
            metaBtn.focus();
        }
    });

    function nextAlive(from) {
        for (var i = 1; i <= TRACKS.length; i++) {
            var c = (from + i) % TRACKS.length;
            if (!dead[c]) { return c; }
        }
        return -1;
    }

    function switchTo(j, keepPlaying) {
        if (j < 0 || j === idx) { return; }
        savedPos = 0;
        seekTries = 0;
        setTrack(j);
        write('sessionStorage', timeKey(), '0');
        if (keepPlaying && intent) { play(); }
    }

    /*
     * 只切 class 与 aria 属性，不动 innerHTML。
     * 早先这里是重写按钮的 innerHTML 来换图标，结果点击时事件目标
     * （按钮里的 <svg>）被换掉、脱离文档，冒泡到盒子时 e.target.closest('button')
     * 已经查不到祖先，盒子误判成「点了空白」又 toggle 一次——暂停刚生效就被重新 play。
     */
    function render() {
        var playing = !audio.paused;
        box.classList.toggle('is-playing', playing);
        box.classList.toggle('is-paused', !playing);
        box.classList.toggle('is-muted', audio.muted);
        playBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
        playBtn.setAttribute('title', playing ? '暂停' : '播放');
        muteBtn.setAttribute('aria-label', audio.muted ? '取消静音' : '静音');
        muteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
        muteBtn.setAttribute('title', audio.muted ? '取消静音' : '静音');
        subEl.textContent = audio.muted ? '已静音 · 点喇叭' : (hinting ? '轻触开始播放' : subText);
    }

    function disarm() {
        if (!armed) {
            return;
        }
        armed = false;
        GESTURES.forEach(function (type) {
            document.removeEventListener(type, unlock, true);
        });
    }

    function clearHint() {
        hinting = false;
        box.classList.remove('is-hint');
        disarm();
        render();
    }

    function showHint() {
        if (hinting) {
            return;
        }
        hinting = true;
        box.classList.add('is-hint');
        arm();
        render();
    }

    function play() {
        intent = true;
        var promise;
        try {
            promise = audio.play();
        } catch (e) {
            showHint();
            return;
        }
        if (promise && typeof promise.then === 'function') {
            promise.then(function () {
                write('sessionStorage', K_OFF, '0');
                clearHint();
                render();
            }).catch(function () {
                showHint();
                render();
            });
        }
    }

    function pause() {
        intent = false;
        audio.pause();
        write('sessionStorage', K_OFF, '1');
        render();
    }

    function togglePlay() {
        if (audio.paused) {
            play();
        } else {
            pause();
        }
    }

    function toggleMute() {
        audio.muted = !audio.muted;
        write('localStorage', K_MUTED, audio.muted ? '1' : '0');
        render();
    }

    var GESTURES = ['pointerdown', 'touchstart', 'keydown'];

    function unlock(e) {
        if (e && e.target && e.target.closest && e.target.closest('.music-box')) {
            return;
        }
        if (audio.muted) {
            return;
        }
        play();
    }

    function arm() {
        if (armed) {
            return;
        }
        armed = true;
        GESTURES.forEach(function (type) {
            document.addEventListener(type, unlock, true);
        });
    }

    discBtn.addEventListener('click', togglePlay);
    playBtn.addEventListener('click', togglePlay);
    muteBtn.addEventListener('click', toggleMute);

    /* 点盒子的空白或文字区域也算播放/暂停（按钮各管各的） */
    box.addEventListener('click', function (e) {
        /* 用 composedPath 判断：按钮自己的处理函数可能已经改过 DOM，
           e.target 有可能已脱离文档，closest 就不准了 */
        var path = e.composedPath ? e.composedPath() : [];
        for (var i = 0; i < path.length; i++) {
            if (path[i] === menu) {
                return;
            }
            if (path[i] && path[i].nodeName === 'BUTTON') {
                return;
            }
        }
        if (e.target && e.target.closest && e.target.closest('button')) {
            return;
        }
        togglePlay();
    });

    audio.addEventListener('play', render);
    audio.addEventListener('pause', render);
    audio.addEventListener('volumechange', render);

    /* 一首放完接下一首；某首加载不出来就跳过，不至于安静掉 */
    audio.addEventListener('ended', function () {
        var j = nextAlive(idx);
        switchTo(j < 0 ? (idx + 1) % TRACKS.length : j, true);
    });
    audio.addEventListener('error', function () {
        dead[idx] = 1;
        var j = nextAlive(idx);
        switchTo(j, true);
        if (j < 0) {
            subEl.textContent = '这首暂时放不出来';
        }
    });

    /*
     * 播放位置：边播边存，翻页接着放
     * ------------------------------------------------------------
     * 只在 pagehide 保存是不够的——页面卸载的瞬间，部分浏览器已经把
     * currentTime 复位成 0，反而会把刚存好的位置覆盖掉，导致翻页后重播。
     * 所以改为播放中即时记录，离开时只补最后一笔，并且拒绝用 0 覆盖进度。
     */

    var savedPos = parseFloat(read('sessionStorage', timeKey()) || '0') || 0;
    var lastWrite = -1;
    var seekTries = 0;

    function applySeek() {
        if (!(savedPos > 2) || !isFinite(savedPos)) {
            return;
        }
        var total = audio.duration;
        if (!total || !isFinite(total) || savedPos > total - 3) {
            return;
        }
        if (audio.currentTime > savedPos - 1) {
            return; /* 已在这个位置之后，不往回拉 */
        }
        if (seekTries >= 4) {
            return; /* 媒体不可定位时不要反复试 */
        }
        seekTries++;
        try {
            audio.currentTime = savedPos;
        } catch (e) {
            /* 忽略 */
        }
    }

    function saveTime(force) {
        var t = audio.currentTime;
        if (!t || !isFinite(t) || t <= 0.5) {
            return; /* 不用 0 覆盖已有进度 */
        }
        if (!force && Math.abs(t - lastWrite) < 1.5) {
            return;
        }
        lastWrite = t;
        write('sessionStorage', timeKey(), String(Math.floor(t)));
    }

    audio.addEventListener('loadedmetadata', applySeek);
    audio.addEventListener('canplay', applySeek);
    audio.addEventListener('playing', applySeek);
    audio.addEventListener('timeupdate', function () {
        saveTime(false);
    });
    window.setInterval(function () {
        saveTime(false);
    }, 1000);

    window.addEventListener('pagehide', function () {
        saveTime(true);
    });
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            saveTime(true);
        }
    });

    if ('mediaSession' in navigator) {
        try {
            navigator.mediaSession.setActionHandler('play', play);
            navigator.mediaSession.setActionHandler('pause', pause);
        } catch (e) {
            /* 忽略 */
        }
    }

    var muted = read('localStorage', K_MUTED) === '1';
    var stopped = read('sessionStorage', K_OFF) === '1';

    setTrack(idx);
    applySeek();

    /* 讲课模式下：不自动播放，音乐盒直接隐藏（离开讲课模式时由庆祝模块恢复显示） */
    function lectureOn() {
        try { return window.sessionStorage.getItem('zbx_lecture_mode') === '1'; } catch (e) { return false; }
    }
    /* 课业自习页保持安静，不自动播放、不显示音乐盒 */
    var STUDY_PAGE = /\/(?:tiku|shiyan|xuetang)\.html(?:[?#]|$)/.test(location.pathname + location.search);
    if (lectureOn() || STUDY_PAGE) {
        box.style.display = 'none';
        stopped = true;
    }

    if (!muted && !stopped) {
        play();
    }

    /* 给讲课模式的常驻检查用：随时暂停/隐藏/恢复音乐盒 */
    window.ZBX_MUSIC_BOX = {
        el: box,
        hide: function () {
            try { pause(); } catch (e) { /* 忽略 */ }
            box.style.display = 'none';
        },
        show: function () { if (!STUDY_PAGE) { box.style.display = ''; } }
    };
})();

/*
 * 站内无刷新跳转
 * ------------------------------------------------------------
 * 点站内链接时不再整页重载，只把目标页的 <main> 换进来。
 * 常驻的 <audio> 因此不会被销毁——音乐一路接着放，不会重播。
 *
 * - 地址栏由 History API 维护，前进/后退、刷新、直接访问、收藏都照常；
 * - 换页后同步 data-nav / data-base 并重绘导航高亮；
 * - fetch 失败（离线、404、被拦截）就退回整页跳转，功能不受影响；
 * - 外站链接、带修饰键、中键、target=_blank、锚点、非 .html 资源
 *   一律交给浏览器默认行为。
 */
(function () {
    'use strict';

    if (!window.fetch || !window.DOMParser || !window.history || !history.pushState) {
        return;
    }

    var busy = false;

    /*
     * 换页只换 <main>，目标页自己带的 <script>（比如打谱页的 board.js）
     * 不会跟着执行，页面就用不了。这里把它们补跑一次：
     * - src 按「目标页地址」解析成绝对地址，../assets/ 这类相对路径才对；
     * - 同一个脚本只注入一次，来回翻页不会重复加载；
     * - 内联脚本每次进入该页执行一次，与整页加载时一致。
     */
    if (window.__zbxRouterBound) {
        return;
    }
    window.__zbxRouterBound = 1;

    var injected = {};
    Array.prototype.forEach.call(document.querySelectorAll('script[src]'), function (s) {
        if (s.src) {
            injected[s.src] = 1;
        }
    });

    /*
     * 悬停/聚焦站内链接时预取目标页。GitHub Pages 不能设缓存头，
     * 但同一会话里预取过的 HTML 会命中 HTTP 缓存，点下去基本即时。
     * 只预取同源的 .html 或目录首页，不碰外站、锚点与下载链接。
     */
    var prefetched = {};
    function prefetchLink(a) {
        if (!a || a.target === '_blank' || a.hasAttribute('download')) {
            return;
        }
        var href = a.getAttribute('href');
        if (!href || href.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(href)) {
            return;
        }
        var url;
        try {
            url = new URL(href, location.href);
        } catch (err) {
            return;
        }
        if (url.origin !== location.origin || url.href === location.href) {
            return;
        }
        var path = url.pathname;
        if (!/\.html?$/i.test(path) && path.charAt(path.length - 1) !== '/') {
            return;
        }
        if (prefetched[url.href]) {
            return;
        }
        prefetched[url.href] = 1;
        var link = document.createElement('link');
        link.rel = 'prefetch';
        link.as = 'document';
        link.href = url.href;
        document.head.appendChild(link);
    }

    function prefetchNear(e) {
        var el = e.target;
        while (el && el.nodeType === 1 && el.nodeName.toLowerCase() !== 'a') {
            el = el.parentNode;
        }
        if (el && el.nodeName.toLowerCase() === 'a') {
            prefetchLink(el);
        }
    }

    if (!window.__zbxPrefetchBound) {
        window.__zbxPrefetchBound = 1;
        document.addEventListener('pointerover', prefetchNear, { passive: true });
        document.addEventListener('focusin', prefetchNear);
    }

    /* 无刷新换页时，把目标页 <head> 里的内联 <style> 也带过来。
     * 全站只有少数页面（如末轮计算器）有页面专属样式；只换 <main> 会丢掉这些样式，
     * 导致「第一次进入样式没加载」。切页时先清掉上一页注入的，再挂新页的。 */
    function runStyles(doc) {
        Array.prototype.forEach.call(document.querySelectorAll('style[data-zbx-page]'), function (s) {
            if (s.parentNode) { s.parentNode.removeChild(s); }
        });
        var head = document.head || document.getElementsByTagName('head')[0];
        Array.prototype.forEach.call(doc.querySelectorAll('head > style'), function (old) {
            if (!old.textContent || !old.textContent.trim()) { return; }
            var el = document.createElement('style');
            el.setAttribute('data-zbx-page', '1');
            el.textContent = old.textContent;
            head.appendChild(el);
        });
    }

    function runScripts(doc, pageUrl) {
        Array.prototype.forEach.call(doc.querySelectorAll('script'), function (old) {
            var src = old.getAttribute('src');
            var el = document.createElement('script');
            if (src) {
                var abs = src;
                try {
                    abs = new URL(src, pageUrl).href;
                } catch (err) { /* 老浏览器：原样用 */ }
                if (injected[abs] || /\/assets\/layout\.js(?:[?#]|$)/i.test(abs)) {
                    return;
                }
                injected[abs] = 1;
                el.src = abs;
                el.async = false;
            } else if (old.textContent && old.textContent.trim()) {
                el.textContent = old.textContent;
            } else {
                return;
            }
            document.body.appendChild(el);
        });
    }

    function load(url, opts) {
        opts = opts || {};
        if (busy) {
            return;
        }
        busy = true;

        fetch(url, { credentials: 'same-origin' })
            .then(function (res) {
                if (!res.ok) {
                    throw new Error('HTTP ' + res.status);
                }
                return res.text();
            })
            .then(function (text) {
                var doc = new DOMParser().parseFromString(text, 'text/html');
                var incoming = doc.querySelector('main');
                var current = document.querySelector('main');
                if (!incoming || !current) {
                    throw new Error('缺少 main 容器');
                }

                if (opts.push !== false) {
                    history.replaceState({ zbx: 1, scrollY: window.pageYOffset }, '', location.href);
                    history.pushState({ zbx: 1, scrollY: 0 }, '', url);
                }

                var prevPath = location.pathname + location.search;
                current.innerHTML = incoming.innerHTML;
                runStyles(doc);
                document.title = doc.title;
                document.body.setAttribute('data-nav', doc.body.getAttribute('data-nav') || '');
                document.body.setAttribute('data-base', doc.body.getAttribute('data-base') || '');
                var study = doc.body.getAttribute('data-study');
                if (study) { document.body.setAttribute('data-study', study); }
                else { document.body.removeAttribute('data-study'); }
                if (window.ZBX && window.ZBX.renderHeader) {
                    window.ZBX.renderHeader();
                }
                /* 重放一次淡入：先摘掉再强制回流，动画才会重新触发 */
                current.classList.remove('is-entering');
                void current.offsetWidth;
                current.classList.add('is-entering');

                runScripts(doc, url);
                currentPath = location.pathname + location.search;
                /* 通知统计脚本：站内换页了（assets/visit-log.js 监听） */
                try {
                    if (window.CustomEvent) {
                        document.dispatchEvent(new CustomEvent('zbx:navigate', {
                            detail: { from: prevPath, to: currentPath }
                        }));
                    }
                } catch (err) { /* 统计失败不影响正文 */ }
                var hashTarget = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
                if (hashTarget && typeof opts.scrollY !== 'number') {
                    hashTarget.scrollIntoView();
                } else {
                    window.scrollTo(0, typeof opts.scrollY === 'number' ? opts.scrollY : 0);
                }
                busy = false;
            })
            .catch(function () {
                busy = false;
                window.location.href = url; /* 退回整页跳转 */
            });
    }

    var currentPath = location.pathname + location.search;

    document.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
            return;
        }

        var el = e.target;
        while (el && el.nodeType === 1 && el.nodeName.toLowerCase() !== 'a') {
            el = el.parentNode;
        }
        if (!el || el.nodeName.toLowerCase() !== 'a') {
            return;
        }
        if ((el.target && el.target !== '_self') || el.hasAttribute('download') || el.hasAttribute('data-full')) {
            return;
        }

        var href = el.getAttribute('href');
        if (!href || href.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(href)) {
            return;
        }

        var url;
        try {
            url = new URL(el.href, location.href);
        } catch (err) {
            return;
        }

        if (url.protocol !== location.protocol || url.host !== location.host) {
            return;
        }
        if (!(/\.html?$/i.test(url.pathname) || /\/$/.test(url.pathname))) {
            return;
        }
        if (url.pathname === location.pathname && url.search === location.search && url.hash) {
            return;
        }
        if (url.href === location.href) {
            e.preventDefault();
            return;
        }

        e.preventDefault();
        load(url.href, url.hash ? {} : { scrollY: 0 });
    });

    window.addEventListener('popstate', function (e) {
        if (location.pathname + location.search === currentPath) {
            return;
        }
        load(location.href, { push: false, scrollY: (e.state && e.state.scrollY) || 0 });
    });
})();

/*
 * 按需注入的附属脚本
 * ------------------------------------------------------------
 * 下面几个脚本都不参与首屏渲染，早先一进页面就同时排队下载，在低端机和
 * 弱网下会跟正文、样式抢带宽与主线程：
 *
 * - account.js  只负责右上角登录态，尽早注入（访客不会因此下载 Supabase SDK，
 *               见 assets/supabase-client.js 的说明）；
 * - zayu-cloud.js 默认不加载：云端快照可能落后于仓库，静态页面才是最新数据；
 *               只有地址带 ?cloud=1 时才注入，供后台预览；
 * - visit-log.js 纯统计，等 load 之后、浏览器空闲时再加载，不占首屏。
 */
(function () {
    'use strict';
    var base = (document.body && document.body.getAttribute('data-base')) || '';

    function add(src) {
        var s = document.createElement('script');
        s.src = base + src;
        s.async = true;
        document.head.appendChild(s);
    }

    /* 全站右上角账号：登录 / 注册 / 会话，进度随账号同步到云端 */
    if (!window.__zbxAccountLoaded) {
        window.__zbxAccountLoaded = true;
        add('assets/account.js');
    }

    /* 杂豫数据：静态页面为准；只有 ?cloud=1 才加载云端覆盖（后台预览用）。
       云端快照长期可能落后于仓库，默认加载会让页面几秒后跳回旧数据。 */
    if (!window.__zbxZayuCloudLoaded &&
        /(?:^|[?&])cloud=1(?:&|$)/.test(location.search)) {
        window.__zbxZayuCloudLoaded = true;
        add('assets/zayu-cloud.js');
    }

    /* 成绩卡：只在点按时取；首屏省掉 16KB，二维码仍由它自己按需加载 */
    function cardBase() {
        return (document.body && document.body.getAttribute('data-base')) || base;
    }
    function loadCard(done) {
        if (window.ZBX_CARD) { if (done) { done(); } return; }
        var s = document.createElement('script');
        s.src = cardBase() + 'assets/playercard.js';
        s.onload = function () { if (done) { done(); } };
        document.head.appendChild(s);
    }
    document.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-card]') : null;
        if (!btn || window.ZBX_CARD) { return; }
        e.preventDefault();
        loadCard(function () {
            if (window.ZBX_CARD && window.ZBX_CARD.open) { window.ZBX_CARD.open(); }
        });
    }, true);
    document.addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest &&
            e.target.closest('[data-card]') && !window.ZBX_CARD) {
            loadCard();
        }
    }, true);

    /* 站内链接悬停/聚焦预取：点下去基本就绪，弱网也不预取 */
    (function prefetch() {
        var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        if (conn && (conn.saveData || /2g/.test(conn.effectiveType || ''))) { return; }
        var seen = {}, last = 0;
        document.addEventListener('pointerover', function (e) {
            var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
            warm(a);
        }, { passive: true });
        document.addEventListener('focusin', function (e) {
            warm(e.target && e.target.closest ? e.target.closest('a[href]') : null);
        });
        function warm(a) {
            if (!a || a.target === '_blank' || a.hasAttribute('download')) { return; }
            var url;
            try { url = new URL(a.href, location.href); } catch (err) { return; }
            if (url.origin !== location.origin || !/\.html?$/.test(url.pathname)) { return; }
            var now = Date.now();
            if (now - last < 250 || seen[url.href]) { return; }
            last = now;
            seen[url.href] = 1;
            var l = document.createElement('link');
            l.rel = 'prefetch';
            l.as = 'document';
            l.href = url.href;
            document.head.appendChild(l);
        }
    })();

    /*
     * 脚本出错兜底。
     * ------------------------------------------------------------
     * 站内页面各带一大段内联脚本（VCF 出题、棋形判断、OCR、三维对局），
     * 任何一处抛错，页面本身还在、按钮却不再回应，用户只能猜。
     * 这里接住未捕获的异常与未处理的 Promise 拒绝，在页底挂一条窄提示，
     * 给「重载」和「关掉」两个动作；只挂一次，不拦事件、不抢焦点。
     * 资源加载失败（图片、被墙的第三方脚本）不提示——那不是故障，是常态。
     */
    var GUARD_QUIET = /zbx-visit|ntfy|ResizeObserver|Script error|Failed to fetch|Load failed|NetworkError/i;

    function installGuard() {
        if (window.__zbxGuard) {
            return;
        }
        window.__zbxGuard = true;

        var shown = false;

        function show(msg) {
            if (shown || (msg && GUARD_QUIET.test(String(msg)))) {
                return;
            }
            shown = true;
            if (!document.body) {
                document.addEventListener('DOMContentLoaded', function () { show(msg); });
                shown = false;
                return;
            }
            var bar = document.createElement('div');
            bar.className = 'zbx-guard';
            bar.setAttribute('role', 'status');
            bar.innerHTML =
                '<span>页面脚本出了点问题，部分功能可能不回应。</span>' +
                '<button type="button" class="zbx-guard-reload">重载</button>' +
                '<button type="button" class="zbx-guard-x" aria-label="关掉这条提示">×</button>';
            document.body.appendChild(bar);
            bar.querySelector('.zbx-guard-reload').addEventListener('click', function () {
                window.location.reload();
            });
            bar.querySelector('.zbx-guard-x').addEventListener('click', function () {
                bar.parentNode && bar.parentNode.removeChild(bar);
            });
            if (msg && window.console && console.warn) {
                console.warn('[zbx] ' + msg);
            }
        }

        window.addEventListener('error', function (e) {
            /* 元素上的资源错误 e.target 是那个元素；只有脚本自身的错误才提示 */
            if (e && e.target && e.target !== window && e.target.tagName) {
                return;
            }
            show(e && e.message);
        }, true);

        window.addEventListener('unhandledrejection', function (e) {
            var r = e && e.reason;
            show(r && (r.message || r));
        });
    }

    installGuard();

    /* 访问统计：首屏之后再做 */
    function idle(fn) {
        if (window.requestIdleCallback) {
            window.requestIdleCallback(fn, { timeout: 3000 });
        } else {
            window.setTimeout(fn, 300);
        }
    }

    function trackLater() {
        if (window.__zbxVisitLoaded) {
            return;
        }
        window.__zbxVisitLoaded = true;
        add('assets/visit-log.js');
    }

    if (document.readyState === 'complete') {
        idle(trackLater);
    } else {
        window.addEventListener('load', function () { idle(trackLater); });
    }
})();

/* ============================================================
 * 讲课模式庆祝（lecture party）
 * 进入讲课模式后，杂技里的开局综合判断 / 棋形与禁手找茬 / VCF /
 * 拍钟挑战答对时，叠加全屏彩带 + 大字横幅 + 号角音效，比平时浮夸。
 * 模式标记存 sessionStorage：讲课页打开即生效，去其它页面自动解除。
 * ============================================================ */
(function () {
    'use strict';
    if (window.ZBX_LECTURE_PARTY) { return; }
    window.ZBX_LECTURE_PARTY = true;

    var KEY = 'zbx_lecture_mode';
    var TOOLS = { 'shida.html': 1, 'jinzhao.html': 1, 'vcf.html': 1, 'paizhong.html': 1 };
    var lastSig = '';

    function page() {
        var parts = location.pathname.split('/');
        return parts[parts.length - 1] || 'index.html';
    }
    function flagOn() {
        try { return window.sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; }
    }
    function setFlag(on) {
        try {
            if (on) { window.sessionStorage.setItem(KEY, '1'); }
            else { window.sessionStorage.removeItem(KEY); }
        } catch (e) { /* 隐私模式 */ }
    }
    window.ZBX_LECTURE_FLAG_OFF = function () { setFlag(false); };
    function visible(el) {
        return !!(el && !el.hidden && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
    }

    /* 各页面的成功信号：返回非空签名表示"此刻正处在答对状态" */
    function successSig() {
        var f = page();
        var el, t;
        if (f === 'paizhong.html') {
            el = document.getElementById('pz-result');
            t = el && document.getElementById('pz-result-title');
            if (el && !el.hidden && t && /^挑战成功/.test(t.textContent || '')) {
                return 'pz:' + (t.textContent || '');
            }
        } else if (f === 'jinzhao.html') {
            el = document.querySelector('#jz-flash.is-on .jz-flash-chip');
            if (el && visible(el) && !/is-bad/.test(el.className)) {
                return 'jz:' + (el.textContent || '');
            }
        } else if (f === 'vcf.html') {
            el = document.querySelector('#vcf-flash.is-on .vcf-flash-chip b');
            if (el && visible(el) && /赢了/.test(el.textContent || '')) {
                return 'vcf:' + (el.textContent || '');
            }
        } else if (f === 'shida.html') {
            var list = document.querySelectorAll('.sd-verdict.ok');
            el = list.length ? list[list.length - 1] : null;
            if (el && visible(el)) { return 'sd:' + list.length + ':' + (el.textContent || ''); }
        }
        return '';
    }

    /* 号角音效：Web Audio 现场合成，不加载任何音频文件 */
    var AC = null;
    function fanfare() {
        try {
            var Ctor = window.AudioContext || window.webkitAudioContext;
            if (!Ctor) { return; }
            AC = AC || new Ctor();
            if (AC.state === 'suspended') { AC.resume(); }
            var t0 = AC.currentTime + 0.02;
            var notes = [[523.25, 0], [659.25, 0.12], [783.99, 0.24], [1046.5, 0.38], [783.99, 0.58], [1046.5, 0.7], [1318.5, 0.86]];
            notes.forEach(function (n) {
                var o = AC.createOscillator();
                var g = AC.createGain();
                o.type = 'triangle';
                o.frequency.value = n[0];
                g.gain.setValueAtTime(0.0001, t0 + n[1]);
                g.gain.linearRampToValueAtTime(0.32, t0 + n[1] + 0.02);
                g.gain.exponentialRampToValueAtTime(0.001, t0 + n[1] + 0.5);
                o.connect(g);
                g.connect(AC.destination);
                o.start(t0 + n[1]);
                o.stop(t0 + n[1] + 0.55);
            });
        } catch (e) { /* 无声环境不影响动画 */ }
    }

    function ensureStyle() {
        if (document.getElementById('zbx-party-style')) { return; }
        var st = document.createElement('style');
        st.id = 'zbx-party-style';
        st.textContent =
            '#zbx-party-layer{position:fixed;inset:0;z-index:99999;pointer-events:none;overflow:hidden}' +
            '.zbx-party-bit{position:absolute;top:-26px;display:block;animation:zbxPartyFall linear both}' +
            '@keyframes zbxPartyFall{to{transform:translateY(112vh) rotate(720deg)}}' +
            '.zbx-party-banner{position:absolute;left:50%;top:36%;transform:translate(-50%,-50%);' +
            'font-size:min(9vw,84px);font-weight:900;letter-spacing:.04em;color:#fffdf7;' +
            'text-shadow:0 3px 0 #8a5a00,0 8px 26px rgba(0,0,0,.4),0 0 34px rgba(255,204,64,.75);' +
            'background:linear-gradient(135deg,#a3690b,#d9a514,#f3d27a);padding:.18em .6em;border-radius:.35em;' +
            'animation:zbxPartyPop .5s cubic-bezier(.2,1.7,.4,1) both}' +
            '@keyframes zbxPartyPop{from{transform:translate(-50%,-50%) scale(.15) rotate(-10deg);opacity:0}' +
            'to{transform:translate(-50%,-50%) scale(1) rotate(-2deg);opacity:1}}';
        document.head.appendChild(st);
    }

    function celebrate() {
        ensureStyle();
        fanfare();
        var layer = document.createElement('div');
        layer.id = 'zbx-party-layer';
        var banner = document.createElement('div');
        banner.className = 'zbx-party-banner';
        banner.textContent = '🎉 太棒了 🎉';
        layer.appendChild(banner);
        var reduce = false;
        try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* 忽略 */ }
        if (!reduce) {
            var colors = ['#e74c3c', '#f39c12', '#f1c40f', '#2ecc71', '#1abc9c', '#3498db', '#9b59b6', '#fd79a8'];
            for (var i = 0; i < 180; i += 1) {
                var bit = document.createElement('i');
                bit.className = 'zbx-party-bit';
                var size = 6 + Math.random() * 9;
                bit.style.cssText = 'left:' + (Math.random() * 100) + '%;width:' + size.toFixed(1) + 'px;height:' +
                    (size * (Math.random() < 0.5 ? 1 : 1.8)).toFixed(1) + 'px;background:' + colors[i % colors.length] +
                    ';animation-duration:' + (0.9 + Math.random() * 0.8).toFixed(2) + 's;animation-delay:' +
                    (Math.random() * 0.35).toFixed(2) + 's;transform:rotate(' + Math.round(Math.random() * 360) + 'deg)';
                if (Math.random() < 0.4) { bit.style.borderRadius = '50%'; }
                layer.appendChild(bit);
            }
        }
        document.body.appendChild(layer);
        window.setTimeout(function () {
            if (layer.parentNode) { layer.parentNode.removeChild(layer); }
        }, 2000);
    }

    /* 青少年皮肤：讲课模式下给杂技各模块叠加的明快视觉（只改观感，不动逻辑） */
    function applyYouth(on) {
        if (on) {
            if (!document.getElementById('zbx-youth-style')) {
                var st = document.createElement('style');
                st.id = 'zbx-youth-style';
                st.textContent =
                    'body.zbx-youth{background:radial-gradient(1100px 480px at 12% -8%,rgba(66,133,244,.13),transparent 60%),' +
                    'radial-gradient(900px 460px at 92% -4%,rgba(255,122,69,.15),transparent 55%),' +
                    'radial-gradient(1000px 520px at 50% 112%,rgba(32,191,107,.13),transparent 55%)}' +
                    'body.zbx-youth .page-title::after{content:"";display:block;width:88px;height:6px;border-radius:999px;' +
                    'margin-top:10px;background:linear-gradient(90deg,#ff9f43,#ff6b6b,#5c7cfa,#20bf6b)}' +
                    'body.zbx-youth .eyebrow{color:#e8590c;font-weight:700}' +
                    'body.zbx-youth main button{border-radius:999px;font-weight:700;' +
                    'transition:transform .15s ease,box-shadow .15s ease,background .15s ease,border-color .15s ease}' +
                    'body.zbx-youth main button:hover{transform:translateY(-2px)}' +
                    'body.zbx-youth main button:active{transform:translateY(0)}' +
                    'body.zbx-youth .dj-btn-gold{background:linear-gradient(135deg,#ffa94d,#ff922b);border-color:#ff922b;color:#fff}' +
                    'body.zbx-youth .ml-btn.is-primary{background:linear-gradient(135deg,#51cf66,#20bf6b);border-color:#20bf6b;color:#fff}' +
                    'body.zbx-youth .board{border-radius:18px;box-shadow:0 10px 26px -14px rgba(31,74,128,.25)}';
                document.head.appendChild(st);
            }
            document.body.classList.add('zbx-youth');
        } else {
            document.body.classList.remove('zbx-youth');
        }
    }

    function tick() {
        var onLecture = !!document.getElementById('lec-ws-board');
        var f = page();
        var inZaji = location.pathname.indexOf('/zaji/') !== -1;
        /* 期末复习属于自习场景：不叠加青少年皮肤、彩带庆祝或号角音效 */
        var studyPage = document.body.getAttribute('data-study') === 'exam' ||
            /\/(?:tiku|shiyan|xuetang)\.html(?:[?#]|$)/.test(location.pathname);
        if (studyPage) {
            applyYouth(false);
            lastSig = '';
            /* 期末复习自习页不保留棋盘落子氛围层 */
            var amb = document.getElementById('zbx-ambient');
            if (amb) { amb.remove(); }
        } else if (window.ZBX_BOARD_AMBIENT) {
            window.ZBX_BOARD_AMBIENT.mount();
        }
        /* 讲课模式标记在整个杂技目录内都保留，方便从课堂直接逛各练习模块 */
        if (onLecture) { setFlag(true); }
        else if (!TOOLS[f] && !inZaji) { setFlag(false); }

        /* 讲课模式下音乐静默、隐藏音乐盒；离开讲课模式恢复显示（不自动续播） */
        (function applyMusic() {
            var mb = window.ZBX_MUSIC_BOX;
            if (!mb || !mb.el) { return; }
            if (flagOn()) {
                if (mb.el.style.display !== 'none') { mb.hide(); }
            } else if (mb.el.style.display === 'none') {
                mb.show();
            }
        })();

        /* 讲课模式下给杂技各模块上青少年皮肤；讲课页自身另有皮肤，离开讲课模式还原 */
        applyYouth(!studyPage && flagOn() && !onLecture);

        if (studyPage || !flagOn() || !TOOLS[f]) { lastSig = ''; return; }
        var sig = successSig();
        if (sig && sig !== lastSig) {
            lastSig = sig;
            celebrate();
        } else if (!sig) {
            lastSig = '';
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { window.setInterval(tick, 350); });
    } else {
        window.setInterval(tick, 350);
    }
})();

/*
 * 站点外壳增强
 * ------------------------------------------------------------
 * 放在 layout.js 末尾，四个页面共用的小功能：
 *
 *   1. 主题切换   页头的「外观」按钮在 跟随系统 / 浅色 / 深色 之间循环，
 *                 选择记在 localStorage；样式本身已支持 prefers-color-scheme，
 *                 这里只是补上「手动指定」这一档。
 *   2. 全站搜索   Ctrl/⌘+K 或按 / 唤起面板，任何页面都能查棋手、文章与赛事，
 *                 索引第一次打开时才加载。
 *   3. 回到顶部   滚过两屏后右下角出现，长文与长列表用得上。
 *   4. 离线可用   注册 Service Worker，并补上 manifest 链接。
 *
 * 都不参与首屏渲染：按钮等页头画完再挂，脚本在 load 之后、空闲时才注册。
 */
(function () {
    'use strict';

    var doc = document;
    var root = doc.documentElement;
    var base = (doc.body && doc.body.getAttribute('data-base')) || '';

    function asset(p) {
        var url = base + p;
        return window.ZBX_ASSET ? window.ZBX_ASSET(url) : url;
    }

    function store(key, val) {
        try {
            if (val === undefined) { return window.localStorage.getItem(key); }
            window.localStorage.setItem(key, val);
        } catch (e) { /* 隐私模式：这次会话内不记 */ }
        return null;
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /* ====================================================== 1. 主题 */

    var THEME_KEY = 'zbx_theme';
    var THEMES = ['auto', 'light', 'dark'];
    var THEME_TEXT = { auto: '跟随系统', light: '浅色', dark: '深色' };
    var ICON = {
        auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 3.8v16.4" stroke="currentColor" stroke-width="1.6"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4z" fill="currentColor"/></svg>',
        light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><g stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.4 5.4l1.8 1.8M16.8 16.8l1.8 1.8M18.6 5.4l-1.8 1.8M7.2 16.8l-1.8 1.8"/></g></svg>',
        dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.2A8.4 8.4 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2z" fill="currentColor"/></svg>'
    };

    function currentTheme() {
        var v = store(THEME_KEY);
        return THEMES.indexOf(v) >= 0 ? v : 'auto';
    }

    function applyTheme(v) {
        if (v === 'auto') {
            root.removeAttribute('data-theme');
        } else {
            root.setAttribute('data-theme', v);
        }
        /* 让浏览器控件、地址栏跟着变色 */
        var meta = doc.querySelector('meta[name="theme-color"]');
        if (meta) {
            var dark = v === 'dark' ||
                (v === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
            meta.setAttribute('content', dark ? '#14120e' : '#f6f2e9');
        }
    }

    applyTheme(currentTheme());

    /* ====================================================== 2. 页头工具 */

    var themeBtn = null;
    var searchBtn = null;

    function paintTheme() {
        if (!themeBtn) { return; }
        var v = currentTheme();
        themeBtn.innerHTML = '<span class="zbx-tool-ico">' + ICON[v] + '</span>';
        var label = '外观：' + THEME_TEXT[v] + '（点一下切换）';
        themeBtn.setAttribute('aria-label', label);
        themeBtn.setAttribute('title', label);
        themeBtn.setAttribute('data-theme', v);
    }

    function mountTools() {
        var inner = doc.querySelector('.site-head-inner');
        if (!inner || inner.querySelector('.zbx-tools')) { return; }

        var box = doc.createElement('div');
        box.className = 'zbx-tools';

        searchBtn = doc.createElement('button');
        searchBtn.type = 'button';
        searchBtn.className = 'zbx-tool';
        searchBtn.innerHTML =
            '<span class="zbx-tool-ico"><svg viewBox="0 0 24 24" aria-hidden="true">' +
            '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
            '<path d="M16.4 16.4 21 21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
            '</svg></span><span class="zbx-tool-txt">搜索</span>';
        searchBtn.setAttribute('aria-label', '全站搜索（Ctrl 或 ⌘ 加 K）');
        searchBtn.setAttribute('title', '全站搜索　Ctrl / ⌘ + K');
        searchBtn.addEventListener('click', function () { openPalette(); });

        themeBtn = doc.createElement('button');
        themeBtn.type = 'button';
        themeBtn.className = 'zbx-tool';
        themeBtn.addEventListener('click', function () {
            var next = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
            store(THEME_KEY, next);
            applyTheme(next);
            paintTheme();
        });

        box.appendChild(searchBtn);
        box.appendChild(themeBtn);

        var slot = inner.querySelector('.site-user-slot');
        if (slot) { inner.insertBefore(box, slot); }
        else { inner.appendChild(box); }

        paintTheme();
    }

    /* 换页会重画页头，工具按钮跟着补回来 */
    if (window.ZBX && window.ZBX.renderHeader && !window.__zbxToolsWrapped) {
        window.__zbxToolsWrapped = true;
        var prevRender = window.ZBX.renderHeader;
        window.ZBX.renderHeader = function () {
            prevRender();
            mountTools();
        };
    }

    if (doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', mountTools);
    } else {
        mountTools();
    }

    /* 系统主题变了，「跟随系统」这一档要跟着刷新地址栏颜色 */
    if (window.matchMedia) {
        var mq = window.matchMedia('(prefers-color-scheme: dark)');
        var onScheme = function () { if (currentTheme() === 'auto') { applyTheme('auto'); } };
        if (mq.addEventListener) { mq.addEventListener('change', onScheme); }
        else if (mq.addListener) { mq.addListener(onScheme); }
    }

    /* ====================================================== 3. 回到顶部 */

    var topBtn = null;
    var topRaf = 0;

    function topPaint() {
        topRaf = 0;
        if (!topBtn) { return; }
        var show = window.pageYOffset > Math.max(700, window.innerHeight * 1.6);
        topBtn.classList.toggle('is-on', show);
        topBtn.setAttribute('aria-hidden', show ? 'false' : 'true');
        topBtn.tabIndex = show ? 0 : -1;
    }

    function topSchedule() {
        if (topRaf) { return; }
        topRaf = window.requestAnimationFrame ?
            window.requestAnimationFrame(topPaint) : window.setTimeout(topPaint, 16);
    }

    function mountTop() {
        if (doc.getElementById('zbx-top')) { return; }
        topBtn = doc.createElement('button');
        topBtn.id = 'zbx-top';
        topBtn.type = 'button';
        topBtn.className = 'zbx-top';
        topBtn.setAttribute('aria-label', '回到顶部');
        topBtn.setAttribute('title', '回到顶部');
        topBtn.setAttribute('aria-hidden', 'true');
        topBtn.tabIndex = -1;
        topBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
            '<path d="M12 19V5.5M5.8 11.4 12 5.2l6.2 6.2" fill="none" stroke="currentColor" ' +
            'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        topBtn.addEventListener('click', function () {
            var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
            var main = doc.querySelector('main');
            if (main) {
                window.setTimeout(function () {
                    try { main.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
                }, 300);
            }
        });
        doc.body.appendChild(topBtn);
        window.addEventListener('scroll', topSchedule, { passive: true });
        window.addEventListener('resize', topSchedule);
        topPaint();
    }

    if (doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', mountTop);
    } else {
        mountTop();
    }

    /* ====================================================== 4. 全站搜索面板 */

    var pal = null;
    var palInput = null;
    var palList = null;
    var palItems = [];
    var palActive = -1;
    var palLoading = false;

    function loadIndex(done) {
        if (window.ZBX_PLAYERS && window.ZBX_SEARCH_DOCS) { done(); return; }
        if (palLoading) { return; }
        palLoading = true;
        var left = 2;
        function step() { if (--left === 0) { palLoading = false; done(); } }
        ['assets/players.js', 'assets/search-index.js'].forEach(function (src) {
            var s = doc.createElement('script');
            s.src = asset(src);
            s.onload = step;
            s.onerror = step;
            doc.head.appendChild(s);
        });
    }

    /* 全等 > 开头 > 包含；文章标题命中排在姓名命中之前（与首页搜索同一套口径） */
    function find(q) {
        var out = [];
        var players = window.ZBX_PLAYERS || [];
        var docs = window.ZBX_SEARCH_DOCS || [];
        var i, p, d, n, t, score;
        var ql = q.toLowerCase().replace(/\s+/g, '');
        var latin = /^[a-z0-9]+$/.test(ql);
        for (i = 0; i < players.length; i++) {
            p = players[i];
            n = p.n || '';
            if (n === q) { score = 4; }
            else if (n.indexOf(q) === 0) { score = 3; }
            else if (n.indexOf(q) > 0 || (p.s || '').indexOf(q) >= 0) { score = 1; }
            else if (latin && p.y && (p.y === ql || p.j === ql)) { score = 3; }
            else if (latin && p.y && (p.y.indexOf(ql) === 0 || p.j.indexOf(ql) === 0)) { score = 2; }
            else if (latin && p.y && p.y.indexOf(ql) > 0) { score = 1; }
            else { continue; }
            out.push({ g: '棋手', n: n, s: p.s || '', u: p.p, score: score });
        }
        for (i = 0; i < docs.length; i++) {
            d = docs[i];
            t = d.t || '';
            if (t === q) { score = 6; }
            else if (t.indexOf(q) === 0) { score = 5; }
            else if (t.indexOf(q) > 0) { score = 3; }
            else if ((d.d || '').indexOf(q) >= 0) { score = 2; }
            else { continue; }
            out.push({
                g: d.k || '文章', n: t,
                s: (d.y ? d.y + ' · ' : '') + (d.d || ''),
                u: d.u, score: score
            });
        }
        out.sort(function (a, b) { return b.score - a.score; });
        return out.slice(0, 12);
    }

    function palRender(list) {
        palItems = list;
        palActive = list.length ? 0 : -1;
        if (!list.length) {
            palList.innerHTML = '<p class="zbx-pal-empty">没有找到相关内容</p>';
            return;
        }
        var html = '';
        for (var i = 0; i < list.length; i++) {
            var it = list[i];
            html += '<a class="zbx-pal-item' + (i === 0 ? ' is-active' : '') + '" href="' +
                esc(base + it.u) + '">' +
                '<span class="zbx-pal-g">' + esc(it.g) + '</span>' +
                '<span class="zbx-pal-n">' + esc(it.n) + '</span>' +
                '<span class="zbx-pal-s">' + esc(it.s) + '</span></a>';
        }
        palList.innerHTML = html;
    }

    function palMove(step) {
        if (!palItems.length) { return; }
        palActive = (palActive + step + palItems.length) % palItems.length;
        var kids = palList.querySelectorAll('.zbx-pal-item');
        for (var i = 0; i < kids.length; i++) {
            kids[i].classList.toggle('is-active', i === palActive);
        }
        if (kids[palActive]) { kids[palActive].scrollIntoView({ block: 'nearest' }); }
    }

    function palGo() {
        var kids = palList.querySelectorAll('.zbx-pal-item');
        var el = kids[palActive >= 0 ? palActive : 0];
        if (el) { el.click(); }
    }

    function buildPalette() {
        if (pal) { return; }
        pal = doc.createElement('div');
        pal.className = 'zbx-pal';
        pal.hidden = true;
        pal.innerHTML =
            '<div class="zbx-pal-back" data-close="1"></div>' +
            '<div class="zbx-pal-box" role="dialog" aria-modal="true" aria-label="全站搜索">' +
            '<div class="zbx-pal-head">' +
            '<span class="zbx-pal-ico"><svg viewBox="0 0 24 24" aria-hidden="true">' +
            '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
            '<path d="M16.4 16.4 21 21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
            '</svg></span>' +
            '<input class="zbx-pal-input" type="search" inputmode="search" autocomplete="off" ' +
            'placeholder="搜棋手、文章或赛事" aria-label="全站搜索">' +
            '<button class="zbx-pal-x" type="button" data-close="1" aria-label="关闭搜索">Esc</button>' +
            '</div>' +
            '<div class="zbx-pal-list" role="listbox" aria-label="搜索结果"></div>' +
            '<p class="zbx-pal-foot"><kbd>↑</kbd><kbd>↓</kbd> 选择　<kbd>Enter</kbd> 打开　<kbd>Esc</kbd> 关闭</p>' +
            '</div>';
        doc.body.appendChild(pal);

        palInput = pal.querySelector('.zbx-pal-input');
        palList = pal.querySelector('.zbx-pal-list');

        pal.addEventListener('click', function (e) {
            if (e.target && e.target.getAttribute && e.target.getAttribute('data-close') === '1') {
                closePalette();
            }
        });

        palInput.addEventListener('input', function () {
            var q = palInput.value.trim();
            palRender(q ? find(q) : []);
        });

        palInput.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown') { e.preventDefault(); palMove(1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); palMove(-1); }
            else if (e.key === 'Enter') { e.preventDefault(); palGo(); }
            else if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); closePalette(); }
        });

        palList.addEventListener('click', function (e) {
            var a = e.target && e.target.closest ? e.target.closest('.zbx-pal-item') : null;
            if (a) { closePalette(); }
        });
    }

    var lastFocus = null;

    function openPalette() {
        buildPalette();
        if (!pal.hidden) { palInput.focus(); return; }
        lastFocus = doc.activeElement;
        pal.hidden = false;
        pal.classList.add('is-open');
        doc.documentElement.classList.add('zbx-pal-lock');
        palInput.value = '';
        palList.innerHTML = '<p class="zbx-pal-empty">正在载入索引…</p>';
        palInput.focus();
        loadIndex(function () {
            if (pal.hidden) { return; }
            var q = palInput.value.trim();
            palRender(q ? find(q) : []);
            if (!q) {
                palList.innerHTML = '<p class="zbx-pal-empty">输入姓名、术语、文章标题或赛事名称。</p>';
            }
        });
    }

    function closePalette() {
        if (!pal || pal.hidden) { return; }
        pal.hidden = true;
        pal.classList.remove('is-open');
        doc.documentElement.classList.remove('zbx-pal-lock');
        if (lastFocus && lastFocus.focus) {
            try { lastFocus.focus(); } catch (e) { /* 忽略 */ }
        }
    }

    function inField(el) {
        if (!el) { return false; }
        var tag = el.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    }

    doc.addEventListener('keydown', function (e) {
        var k = e.key;
        if ((e.ctrlKey || e.metaKey) && (k === 'k' || k === 'K')) {
            e.preventDefault();
            if (pal && !pal.hidden) { closePalette(); } else { openPalette(); }
            return;
        }
        if (k === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !inField(e.target)) {
            /* 页面上本来就有搜索框就先用它，没有再开面板 */
            var home = doc.querySelector('#player-search .hs-input');
            if (home) {
                e.preventDefault();
                home.focus();
                if (window.ZBX_PLAYERS_LOAD) { window.ZBX_PLAYERS_LOAD(); }
            } else {
                e.preventDefault();
                openPalette();
            }
        }
    });

    /* ====================================================== 5. 离线可用 */

    function mountManifest() {
        if (doc.querySelector('link[rel="manifest"]')) { return; }
        var l = doc.createElement('link');
        l.rel = 'manifest';
        l.href = base + 'manifest.webmanifest';
        doc.head.appendChild(l);
    }

    function registerSW() {
        if (!('serviceWorker' in navigator)) { return; }
        if (!/^https?:$/.test(location.protocol)) { return; }
        var off = /(?:^|[?&])nosw=1(?:&|$)/.test(location.search);
        if (off) {
            navigator.serviceWorker.getRegistrations().then(function (list) {
                list.forEach(function (r) { r.unregister(); });
            })['catch'](function () { /* 忽略 */ });
            return;
        }
        navigator.serviceWorker.register(base + 'sw.js', { updateViaCache: 'none' })
            ['catch'](function () { /* 注册失败不影响浏览 */ });
    }

    function idle(fn) {
        if (window.requestIdleCallback) { window.requestIdleCallback(fn, { timeout: 4000 }); }
        else { window.setTimeout(fn, 1200); }
    }

    function later() {
        mountManifest();
        idle(registerSW);
    }

    /* ====================================================== 6. 棋枰经纬 */
    /* 一个很轻的氛围层：指针经过时在最近的棋盘交点留下淡墨子，慢慢化开。
       只在有指针的设备上启用；后台、第三方构建与减少动态效果的设备跳过。 */
    function mountBoardAmbient() {
        /* 期末复习自习页不渲染棋盘网格与指针落子轨迹 */
        if (doc.body.getAttribute('data-study') === 'exam' ||
            /\/(?:tiku|shiyan|xuetang)\.html(?:[?#]|$)/.test(location.pathname)) { return; }
        if (!window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) { return; }
        if (/^\/(?:admin|renju|labs)(?:\/|$)/.test(location.pathname)) { return; }
        if (doc.getElementById('zbx-ambient')) { return; }
        var cv = doc.createElement('canvas');
        cv.id = 'zbx-ambient';
        cv.setAttribute('aria-hidden', 'true');
        doc.body.appendChild(cv);
        var ctx = cv.getContext('2d');
        if (!ctx) { cv.remove(); return; }

        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var W = 0, H = 0, step = 92, ox = 0, oy = 0;
        var marks = [], lastX = -999, lastY = -999, raf = 0, frame = 0;

        function resize() {
            W = window.innerWidth; H = window.innerHeight;
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
            cv.style.width = W + 'px'; cv.style.height = H + 'px';
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            step = Math.max(74, Math.min(108, Math.round(Math.min(W, H) / 11)));
            var cols = Math.ceil(W / step) + 2, rows = Math.ceil(H / step) + 2;
            ox = (W - (cols - 1) * step) / 2;
            oy = (H - (rows - 1) * step) / 2;
        }
        function nearest(x, y) {
            var c = Math.round((x - ox) / step), r = Math.round((y - oy) / step);
            return [ox + c * step, oy + r * step];
        }
        function add(x, y) {
            var p = nearest(x, y);
            if (Math.abs(p[0] - lastX) < step * 0.8 && Math.abs(p[1] - lastY) < step * 0.8) { return; }
            lastX = p[0]; lastY = p[1];
            marks.push({ x: p[0], y: p[1], born: Date.now(), dark: false });
            if (marks.length > 26) { marks.shift(); }
        }
        function paint() {
            raf = 0;
            frame++;
            if (frame % 2) { raf = window.requestAnimationFrame(paint); return; }
            ctx.clearRect(0, 0, W, H);
            var now = Date.now();
            var breathe = 0.035 + 0.018 * Math.sin(now / 1400);
            ctx.strokeStyle = 'rgba(176,141,87,' + breathe.toFixed(3) + ')';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (var c = 0; c <= Math.ceil(W / step) + 1; c++) {
                var x = ox + c * step;
                ctx.moveTo(x, 0); ctx.lineTo(x, H);
            }
            for (var r = 0; r <= Math.ceil(H / step) + 1; r++) {
                var y = oy + r * step;
                ctx.moveTo(0, y); ctx.lineTo(W, y);
            }
            ctx.stroke();

            var alive = false;
            marks = marks.filter(function (m) {
                var age = (now - m.born) / (m.dark ? 11000 : 4200);
                if (age >= 1) { return false; }
                alive = true;
                return true;
            });
            marks.forEach(function (m) {
                var age = (now - m.born) / (m.dark ? 11000 : 4200);
                var a = Math.pow(1 - age, 1.7) * (m.dark ? 0.5 : 0.26);
                var rr = (m.dark ? 8.2 : 6.4) * (0.7 + 0.3 * (1 - age));
                ctx.beginPath();
                ctx.arc(m.x, m.y, rr, 0, Math.PI * 2);
                ctx.fillStyle = m.dark
                    ? 'rgba(38,30,18,' + a.toFixed(3) + ')'
                    : 'rgba(150,112,58,' + a.toFixed(3) + ')';
                ctx.fill();
                ctx.beginPath();
                ctx.arc(m.x, m.y, rr, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(240,220,170,' + (a * 0.5).toFixed(3) + ')';
                ctx.lineWidth = 0.8;
                ctx.stroke();
            });
            if (alive || hovering) {
                if (!raf) { raf = window.requestAnimationFrame(loop); }
            } else {
                raf = 0;
            }
        };
        function loop() { raf = 0; paint(); }
        var hovering = false;
        resize();
        window.addEventListener('resize', function () { resize(); if (!raf) { raf = window.requestAnimationFrame(loop); } }, { passive: true });
        doc.addEventListener('pointermove', function (e) {
            if (e.pointerType === 'touch') { return; }
            hovering = true;
            add(e.clientX, e.clientY);
            if (!raf) { raf = window.requestAnimationFrame(loop); }
        }, { passive: true });
        doc.addEventListener('pointerleave', function () { hovering = false; });
        doc.addEventListener('pointerdown', function (e) {
            if (e.pointerType === 'touch') { return; }
            var p = nearest(e.clientX, e.clientY);
            marks.push({ x: p[0], y: p[1], born: Date.now(), dark: true });
            if (marks.length > 26) { marks.shift(); }
            if (!raf) { raf = window.requestAnimationFrame(loop); }
        }, { passive: true });
        if (!raf) { raf = window.requestAnimationFrame(loop); }
    }
    window.ZBX_BOARD_AMBIENT = { mount: mountBoardAmbient };

    if (doc.readyState === 'complete') { later(); }
    else { window.addEventListener('load', later); }
    if (doc.readyState === 'complete') { idle(mountBoardAmbient); }
    else { window.addEventListener('load', function () { idle(mountBoardAmbient); }); }
})();
