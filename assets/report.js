// 看不懂回報：點一下某一行就選起來（可選多段，再點一次取消）→ 底部回報列 → 送出
// 有通行碼（status.js 收進 localStorage）的裝置直接送到 Google 試算表「看不懂回報」；沒有通行碼才用複製／分享貼 LINE
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbyckUcHUtMD35subMcR3JuaEp7YgIsNzV03RXfiw99V1r5Ubvd2t2ve5VLV8LxG3vMpEA/exec'; // 同 status.js
  var KK = 'gsat-a-key', KP = 'gsat-a-rp-pending';
  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 無痕模式略過 */ } }
  function key() { return load(KK, ''); }
  var SEL = 'p, li, .katex-display, figure, tr, section.take';
  var NAMES = {
    guide: '這題怎麼練', problem: '題目', stuck: '你卡在哪', start: '怎麼下手', solve: '詳解',
    concept: '觀念補充', trap: '容易錯的地方', drill: '換個問法', take: '一句話帶走'
  };
  var picked = [], bar, qInput, msg, count;

  function qno() {
    var m = document.title.match(/Q\d{3}/);
    return m ? m[0] : document.title;
  }

  function blocksOf(sec) {
    return sec.matches(SEL) ? [sec] : Array.prototype.slice.call(sec.querySelectorAll(SEL));
  }

  // 區塊所在的段落與編號（同一區內依出現順序）
  function locate(el) {
    var sec = el.closest('main > section');
    var key = sec.className.split(' ')[0] || 'sec';
    var n = blocksOf(sec).indexOf(el) + 1;
    return { name: NAMES[key] || key, n: n, id: key + '-' + n };
  }

  // 取出文字：數學式換回原始 TeX，表格列用 | 分隔，圖只留說明
  function textOf(el, max) {
    var c = el.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll('.katex'), function (k) {
      var a = k.querySelector('annotation');
      var tex = a ? a.textContent.trim() : k.textContent;
      var disp = k.parentNode && k.parentNode.classList && k.parentNode.classList.contains('katex-display');
      k.replaceWith(document.createTextNode(disp ? ' $$' + tex + '$$ ' : '$' + tex + '$'));
    });
    if (el.tagName === 'TR') {
      return Array.prototype.map.call(c.children, function (td) { return td.textContent.trim(); }).join(' | ');
    }
    if (el.tagName === 'FIGURE') {
      var cap = c.querySelector('figcaption');
      return '[圖] ' + (cap ? cap.textContent.trim() : '');
    }
    var t = c.textContent.replace(/\s+/g, ' ').trim();
    return t.length > max ? t.slice(0, max) + '…' : t;
  }

  // 依頁面上的先後排序，並在每段標上 1、2、3
  function renumber() {
    picked.sort(function (a, b) {
      return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    picked.forEach(function (el, i) { el.setAttribute('data-rp-n', i + 1); });
  }

  function reportText() {
    var max = picked.length > 2 ? 140 : 220;
    var ids = [];
    var lines = ['【數A錯題本｜看不懂回報】' + qno() + '，共 ' + picked.length + ' 段'];
    picked.forEach(function (el, i) {
      var loc = locate(el);
      ids.push(loc.id);
      lines.push((i + 1) + '. ' + loc.name + '（第 ' + loc.n + ' 段）');
      lines.push('「' + textOf(el, max) + '」');
    });
    lines.push('我的問題：' + (qInput.value.trim() || '（沒寫）'));
    lines.push(location.origin + location.pathname + '?openExternalBrowser=1#' + ids.join('+'));
    return lines.join('\n');
  }

  // 送到試算表的內容：各段文字一段一行，位置另存
  function payload() {
    var max = 600, ids = [], segs = [];
    picked.forEach(function (el, i) {
      var loc = locate(el);
      ids.push(loc.id);
      segs.push((i + 1) + '. ' + loc.name + '（第 ' + loc.n + ' 段）「' + textOf(el, max) + '」');
    });
    return {
      type: 'report', q: qno().toLowerCase(), n: picked.length, ids: ids.join('+'),
      text: segs.join('\n'), question: qInput.value.trim(),
      url: location.origin + location.pathname + '?openExternalBrowser=1#' + ids.join('+')
    };
  }

  function post(item) {
    var body = {}; for (var x in item) body[x] = item[x];
    body.k = key();
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.err || 'fail'); });
  }

  // 沒送成功的存在手機，依序補送
  var sending = null;
  function flush() {
    if (sending) return sending;
    var pending = load(KP, []);
    if (!key() || !pending.length) return Promise.resolve();
    sending = post(pending[0]).then(function () {
      var p = load(KP, []); p.shift(); save(KP, p); sending = null; return flush();
    }, function (e) {
      sending = null;
      if (String(e.message) === 'bad key') save(KP, []);
      throw e;
    });
    return sending;
  }

  function showMsg(text, err) {
    msg.className = 'rp-msg' + (err ? ' err' : '');
    msg.textContent = text;
  }

  function submit() {
    var p = load(KP, []); p.push(payload()); save(KP, p);
    var btn = bar.querySelector('.rp-send');
    btn.disabled = true;
    showMsg('送出中…');
    flush().then(function () {
      clearAll(); bar.hidden = false;
      showMsg('已送出，解析會在那一段補充說明。');
      setTimeout(function () { if (!picked.length) bar.hidden = true; }, 3500);
    }, function (e) {
      if (String(e.message) === 'bad key') { showMsg('通行碼不對，送不出去。請先按「複製」貼到 LINE。', true); return; }
      clearAll(); bar.hidden = false;
      showMsg('沒連上網路，已存在手機，下次開頁會自動補送。', true);
    }).then(function () { btn.disabled = false; });
  }

  function refresh() {
    renumber();
    showMsg('');
    if (!picked.length) { bar.hidden = true; return; }
    count.textContent = '已選 ' + picked.length + ' 段（再點一下可取消）';
    bar.hidden = false;
  }

  function toggle(el) {
    var i = picked.indexOf(el);
    if (i >= 0) {
      picked.splice(i, 1);
      el.classList.remove('rp-on');
      el.removeAttribute('data-rp-n');
    } else {
      picked.push(el);
      el.classList.add('rp-on');
    }
    refresh();
  }

  function clearAll() {
    picked.forEach(function (el) { el.classList.remove('rp-on'); el.removeAttribute('data-rp-n'); });
    picked = [];
    qInput.value = '';
    refresh();
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copy() {
    var text = reportText();
    var done = function () { msg.textContent = '已複製。打開 LINE，在對話框長按「貼上」傳出去就好。'; };
    var fail = function () {
      if (fallbackCopy(text)) return done();
      msg.textContent = '這個瀏覽器不能自動複製，請改按「分享」，或截圖傳過來。';
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fail);
    else fail();
  }

  function share() {
    navigator.share({ text: reportText() }).catch(function () { /* 使用者取消 */ });
  }

  function build() {
    bar = document.createElement('div');
    bar.className = 'rp';
    bar.hidden = true;
    bar.innerHTML =
      '<div class="rp-head"><b>看不懂</b><span class="rp-where"></span>' +
      '<button type="button" class="rp-x" aria-label="全部取消">✕</button></div>' +
      '<textarea class="rp-q" rows="2" placeholder="哪裡不懂？選了好幾段可以寫「1. …　2. …」（可不填）"></textarea>' +
      (key()
        ? '<div class="rp-btns"><button type="button" class="rp-send">送出回報</button>' +
          '<button type="button" class="rp-copy rp-share">複製</button></div>'
        : '<div class="rp-btns"><button type="button" class="rp-copy">複製回報</button>' +
          (navigator.share ? '<button type="button" class="rp-share rp-line">分享到 LINE…</button>' : '') + '</div>') +
      '<p class="rp-msg"></p>';
    document.body.appendChild(bar);
    count = bar.querySelector('.rp-where');
    qInput = bar.querySelector('.rp-q');
    msg = bar.querySelector('.rp-msg');
    bar.querySelector('.rp-x').addEventListener('click', clearAll);
    bar.querySelector('.rp-copy').addEventListener('click', copy);
    var s = bar.querySelector('.rp-line');
    if (s) s.addEventListener('click', share);
    var sd = bar.querySelector('.rp-send');
    if (sd) sd.addEventListener('click', submit);

    // 頁首提示
    var first = document.querySelector('main > section');
    if (first) {
      var hint = document.createElement('p');
      hint.className = 'small rp-hint';
      hint.textContent = key()
        ? '看不懂的地方，點一下那一行（可以點好幾段），寫下哪裡不懂再按「送出回報」。'
        : '看不懂的地方，點一下那一行（可以點好幾段），就能一起複製回報。';
      first.parentNode.insertBefore(hint, first);
    }
  }

  function onClick(e) {
    if (e.target.closest('a, button, input, textarea, summary, .rp, details.orig')) return;
    var sel = window.getSelection && String(window.getSelection());
    if (sel) return; // 正在選取文字時不動作
    var el = e.target.closest(SEL);
    if (!el || !el.closest('main > section')) return;
    toggle(el);
  }

  // 網址帶 #solve-4+trap-2 這種編號時，標出那幾段
  function showHash() {
    var first = null;
    decodeURIComponent(location.hash.slice(1)).split('+').forEach(function (part, i) {
      var m = part.match(/^([a-z]+)-(\d+)$/);
      if (!m) return;
      var sec = document.querySelector('main > section.' + m[1]);
      var el = sec && blocksOf(sec)[+m[2] - 1];
      if (!el) return;
      el.classList.add('rp-on');
      el.setAttribute('data-rp-n', i + 1);
      first = first || el;
    });
    if (first) first.scrollIntoView({ block: 'center' });
  }

  function ready() {
    build();
    document.addEventListener('click', onClick);
    showHash();
    flush().catch(function () { /* 下次再補 */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
