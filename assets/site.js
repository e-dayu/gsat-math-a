// 數學式渲染；網站版不顯示原題照片（照片只留在本機）
(function () {
  var BS = String.fromCharCode(92); // 反斜線，避免跳脫字元在搬運時被吃掉
  function ready() {
    if (window.renderMathInElement) {
      renderMathInElement(document.body, {
        delimiters: [
          { left: BS + '[', right: BS + ']', display: true },
          { left: BS + '(', right: BS + ')', display: false }
        ],
        throwOnError: false
      });
    }
    if (location.protocol !== 'file:') {
      document.querySelectorAll('details.orig').forEach(function (d) { d.remove(); });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
