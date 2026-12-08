// 看不懂回報：點一下某一行 → 底部出現回報列 → 複製（或分享）一段文字傳回來
(function () {
  var SEL = 'p, li, .katex-display, figure, tr, section.take';
  var NAMES = {
    problem: '題目', stuck: '你卡在哪', start: '怎麼下手', solve: '詳解',
    concept: '觀念補充', trap: '容易錯的地方', drill: '換個問法', take: '一句話帶走'
  };
  var cur = null, bar, qInput, msg;

  function qno() {
    var m = document.title.match(/Q\d{3}/);
    return m ? m[0] : document.title;
  }

  // 區塊所在的段落與編號（同一區內依出現順序）
  function locate(el) {
    var sec = el.closest('main > section');
    if (!sec) return null;
    var key = sec.className.split(' ')[0] || 'sec';
    var list = sec.matches(SEL) ? [sec] : Array.prototype.slice.call(sec.querySelectorAll(SEL));
    var n = list.indexOf(el) + 1;
    return { key: key, name: NAMES[key] || key, n: n, id: key + '-' + n };
  }

  // 取出文字：數學式換回原始 TeX，表格列用 | 分隔，圖只留說明
  function textOf(el) {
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
    return t.length > 220 ? t.slice(0, 220) + '…' : t;
  }

  function pageUrl(id) {
    return location.origin + location.pathname + '?openExternalBrowser=1#' + id;
  }

  function reportText() {
    var loc = locate(cur);
    var q = qInput.value.trim();
    return '【數A錯題本｜看不懂回報】\n' +
      qno() + '　' + loc.name + '（第 ' + loc.n + ' 段）\n' +
      '「' + textOf(cur) + '」\n' +
      '我的問題：' + (q || '（沒寫）') + '\n' +
      pageUrl(loc.id);
  }

  function select(el) {
    if (cur) cur.classList.remove('rp-on');
    cur = el;
    el.classList.add('rp-on');
    var loc = locate(el);
    bar.querySelector('.rp-where').textContent = qno() + '　' + loc.name + '　第 ' + loc.n + ' 段';
    msg.textContent = '';
    bar.hidden = false;
  }

  function close() {
    if (cur) cur.classList.remove('rp-on');
    cur = null;
    bar.hidden = true;
    qInput.value = '';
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
      '<div class="rp-head"><b>這段看不懂</b><span class="rp-where"></span>' +
      '<button type="button" class="rp-x" aria-label="關閉">✕</button></div>' +
      '<input class="rp-q" type="text" placeholder="哪裡不懂？例如：√2 怎麼來的（可不填）">' +
      '<div class="rp-btns"><button type="button" class="rp-copy">複製回報</button>' +
      (navigator.share ? '<button type="button" class="rp-share">分享到 LINE…</button>' : '') +
      '</div><p class="rp-msg"></p>';
    document.body.appendChild(bar);
    qInput = bar.querySelector('.rp-q');
    msg = bar.querySelector('.rp-msg');
    bar.querySelector('.rp-x').addEventListener('click', close);
    bar.querySelector('.rp-copy').addEventListener('click', copy);
    var s = bar.querySelector('.rp-share');
    if (s) s.addEventListener('click', share);

    // 頁首提示
    var first = document.querySelector('main > section');
    if (first) {
      var hint = document.createElement('p');
      hint.className = 'small rp-hint';
      hint.textContent = '看不懂的地方，點一下那一行，就可以複製回報。';
      first.parentNode.insertBefore(hint, first);
    }
  }

  function onClick(e) {
    if (e.target.closest('a, button, input, summary, .rp, details.orig')) return;
    var sel = window.getSelection && String(window.getSelection());
    if (sel) return; // 正在選取文字時不動作
    var el = e.target.closest(SEL);
    if (!el || !el.closest('main > section')) return;
    if (el === cur) return close();
    select(el);
  }

  // 網址帶 #solve-7 這種編號時，標出那一段
  function showHash() {
    var m = location.hash.match(/^#([a-z]+)-(\d+)$/);
    if (!m) return;
    var sec = document.querySelector('main > section.' + m[1]);
    if (!sec) return;
    var list = sec.matches(SEL) ? [sec] : sec.querySelectorAll(SEL);
    var el = list[+m[2] - 1];
    if (!el) return;
    el.classList.add('rp-on');
    el.scrollIntoView({ block: 'center' });
  }

  function ready() {
    build();
    document.addEventListener('click', onClick);
    showHash();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
