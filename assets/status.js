// 練習狀態：學生在首頁每一列、或題目頁尾標「卡住／看懂了／已知如何下手」，資料寫到家長的 Google 試算表（Apps Script）
// 通行碼只帶一次（網址 &k=…），之後記在這台裝置；沒有通行碼的裝置只能看。
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbyckUcHUtMD35subMcR3JuaEp7YgIsNzV03RXfiw99V1r5Ubvd2t2ve5VLV8LxG3vMpEA/exec';
  var KK = 'gsat-a-key', KS = 'gsat-a-status', KQ = 'gsat-a-pending';
  var LABEL = { new: '未讀', stuck: '卡住', read: '看懂了', can: '已知如何下手' };
  var BTNS = '<button type="button" data-s="stuck">卡住</button>' +
             '<button type="button" data-s="read">看懂了</button>' +
             '<button type="button" data-s="can">已知如何下手</button>';

  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 無痕模式略過 */ } }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  // 通行碼：從網址收進來後就從網址拿掉，避免截圖或轉貼時外流
  try {
    var u = new URL(location.href), k = u.searchParams.get('k');
    if (k) { save(KK, k); u.searchParams.delete('k'); history.replaceState(null, '', u.href); }
  } catch (e) { /* 舊瀏覽器略過 */ }
  var key = load(KK, '');
  var st = load(KS, {});          // { q001: { s: 'read', t: ISO } }
  var pending = load(KQ, []);     // 還沒送成功的 [{ q, s, t }]

  function fmt(t) { var d = new Date(t); return isNaN(d) ? '' : (d.getMonth() + 1) + '/' + d.getDate(); }
  function cur(q) { return st[q] ? st[q].s : 'new'; }

  // 試算表回來的時間可能是 "Mon Dec 14 2026 16:51:24 GMT+0800 (台北標準時間)"，iPhone Safari 不一定認得，自己轉成 ISO
  var MON = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
  function iso(t) {
    var m = String(t).match(/(\w{3}) (\d{1,2}) (\d{4}) (\d\d:\d\d:\d\d) GMT([+-]\d\d)(\d\d)/);
    if (!m || !MON[m[1]]) return t;
    return m[3] + '-' + MON[m[1]] + '-' + ('0' + m[2]).slice(-2) + 'T' + m[4] + m[5] + ':' + m[6];
  }

  function merge(remote) {
    Object.keys(remote || {}).forEach(function (q) {
      var r = { s: remote[q].s, t: iso(remote[q].t) }, l = st[q];
      if (!l || new Date(r.t) >= new Date(l.t)) st[q] = r;
    });
    save(KS, st);
  }

  function send(item) {
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ k: key, q: item.q, s: item.s }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.err || 'fail'); });
  }

  // 一次只送一筆，照順序送；正在送的時候再呼叫就排在後面
  var running = null;
  function flush() {
    if (running) return running.catch(function () {}).then(flush);
    if (!key || !pending.length) return Promise.resolve();
    running = send(pending[0]).then(function () {
      pending.shift(); save(KQ, pending); running = null; return flush();
    }, function (e) {
      running = null;
      if (String(e.message) === 'bad key') { pending = []; save(KQ, pending); }
      throw e;
    });
    return running;
  }

  function pull() {
    return fetch(API).then(function (r) { return r.json(); })
      .then(function (j) { if (j.ok) merge(j.data); });
  }

  // 標狀態；toggle 為真時再點一次目前的狀態＝改回未讀（題目頁用）。msg 是顯示儲存結果的元素
  function setQ(q, s, redraw, msg, toggle) {
    if (toggle && s === cur(q)) s = 'new';
    if (!toggle && s === cur(q)) { redraw(); return; }
    var item = { q: q, s: s, t: new Date().toISOString() };
    st[q] = { s: s, t: item.t }; save(KS, st);
    pending.push(item); save(KQ, pending);
    redraw();
    msg.className = 'st-msg';
    msg.textContent = '儲存中…';
    flush().then(function () { msg.textContent = '已存好'; },
      function (e) {
        msg.className = 'st-msg err';
        msg.textContent = String(e.message) === 'bad key'
          ? '通行碼不對，請用 LINE 傳給你的網址重新開一次'
          : '沒連上網路，下次開頁自動補傳';
      });
  }

  function paintBtns(root, s) {
    each(root.querySelectorAll('button[data-s]'), function (b) {
      var on = b.getAttribute('data-s') === s;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  // ---- 首頁：每列下方一個狀態標籤；有通行碼時點標籤才展開選項（兩步，避免捲動時誤觸），上方加統計 ----
  var rows = [];   // [{ q, line }]
  function closeAll(except) {
    rows.forEach(function (r) { if (r.line !== except) r.line.classList.remove('open'); });
  }
  function buildIndex() {
    var list = document.querySelector('.qlist');
    if (!list) return;
    each(list.querySelectorAll('li'), function (li) {
      var a = li.querySelector('a'), m = a && a.getAttribute('href').match(/^(q\d{3})\.html/);
      if (!m) return;
      var q = m[1], line = document.createElement('div');
      li.classList.add('st-card');
      line.className = 'st-line';
      line.innerHTML = key
        ? '<div class="st-row"><button type="button" class="st st-pick" aria-expanded="false"></button><span class="st-date"></span><span class="st-msg"></span></div>' +
          '<div class="st-menu"><p class="st-ask">' + q.toUpperCase() + ' 練到哪？</p>' +
          '<div class="st-grid">' + BTNS + '<button type="button" data-s="new">未讀</button></div>' +
          '<button type="button" class="st-cancel">取消</button></div>'
        : '<div class="st-row"><span class="st"></span><span class="st-date"></span></div>';
      li.appendChild(line);
      if (key) line.addEventListener('click', function (e) {
        if (e.target.closest('.st-pick')) {
          var open = !line.classList.contains('open');
          closeAll(line); line.classList.toggle('open', open);
          line.querySelector('.st-pick').setAttribute('aria-expanded', open ? 'true' : 'false');
          return;
        }
        if (e.target.closest('.st-cancel')) { closeAll(); renderIndex(); return; }
        var b = e.target.closest('button[data-s]');
        if (b) { closeAll(); setQ(q, b.getAttribute('data-s'), renderIndex, line.querySelector('.st-msg')); }
      });
      rows.push({ q: q, line: line });
    });
    renderIndex();
  }

  function renderIndex() {
    var list = document.querySelector('.qlist');
    if (!list) return;
    var count = { stuck: 0, read: 0, can: 0, new: 0 };
    rows.forEach(function (r) {
      var s = cur(r.q);
      count[s]++;
      if (key) {
        paintBtns(r.line, s);
        var p = r.line.querySelector('.st-pick');
        p.className = 'st st-pick st-' + s;
        p.textContent = LABEL[s] + ' ▾';
        p.setAttribute('aria-expanded', r.line.classList.contains('open') ? 'true' : 'false');
      } else { var b = r.line.querySelector('.st'); b.className = 'st st-' + s; b.textContent = LABEL[s]; }
      r.line.querySelector('.st-date').textContent = s !== 'new' ? fmt(st[r.q].t) : '';
    });
    var sum = document.querySelector('.st-sum');
    if (!sum) { sum = document.createElement('p'); sum.className = 'st-sum'; list.parentNode.insertBefore(sum, list); }
    sum.innerHTML = ['can', 'read', 'stuck', 'new'].map(function (s) {
      return '<span class="st st-' + s + '">' + LABEL[s] + ' ' + count[s] + '</span>';
    }).join(' ');
  }

  // ---- 題目頁：頁尾加三個按鈕 ----
  var box;
  function renderQ(q) {
    var s = cur(q);
    paintBtns(box, s);
    box.querySelector('.st-now').textContent = '目前：' + LABEL[s] + (s !== 'new' ? '（' + fmt(st[q].t) + '）' : '');
  }

  function buildQ(q) {
    var pager = document.querySelector('nav.pager');
    if (!pager) return;
    box = document.createElement('div');
    box.className = 'st-box';
    box.innerHTML =
      '<p class="st-title">這題你練到哪？</p>' +
      '<div class="st-btns">' + BTNS + '</div>' +
      '<p class="st-note">「已知如何下手」＝遮住解析，3 分鐘內寫得出條件和所求的式子，而且兩題換個問法都做對。卡住的話，點看不懂的那一行回報。</p>' +
      '<p class="st-now"></p><p class="st-msg"></p>';
    pager.parentNode.insertBefore(box, pager);
    var msg = box.querySelector('.st-msg');
    if (!key) {
      each(box.querySelectorAll('button'), function (b) { b.disabled = true; });
      msg.textContent = '這台裝置還沒有通行碼，只能看、不能標。';
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-s]');
      if (b && !b.disabled) setQ(q, b.getAttribute('data-s'), function () { renderQ(q); }, msg, true);
    });
    renderQ(q);
  }

  function ready() {
    var m = location.pathname.match(/(q\d{3})\.html$/);
    var q = m && m[1];
    if (q) buildQ(q); else buildIndex();
    var redraw = function () { if (q) { if (box) renderQ(q); } else renderIndex(); };
    flush().catch(function () {}).then(pull).then(redraw, function () { /* 讀不到就用這台裝置記的 */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
