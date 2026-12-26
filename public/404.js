(function () {
  var pathEl = document.getElementById('badPath');
  if (pathEl) {
    pathEl.textContent = location.pathname + location.search + location.hash;
  }
  var backEl = document.getElementById('goBack');
  if (backEl) {
    backEl.addEventListener('click', function (event) {
      if (history.length > 1) {
        event.preventDefault();
        history.back();
      }
    });
  }
})();
