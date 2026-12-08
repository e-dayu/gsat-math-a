// 數學式渲染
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
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
