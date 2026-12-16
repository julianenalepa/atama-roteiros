// Filtros da página pública (pesquisa, status e cliente). Somente leitura.
(function () {
  var q = document.getElementById('f-q');
  var chips = document.querySelectorAll('.chip');
  var sel = document.getElementById('f-client');
  var noRes = document.getElementById('no-results');
  if (!q) return;
  var status = '';
  function apply() {
    var term = q.value.trim().toLowerCase();
    var client = sel ? sel.value : '';
    var total = 0;
    document.querySelectorAll('.client-group').forEach(function (g) {
      g.hidden = !!client && g.getAttribute('data-client') !== client;
    });
    document.querySelectorAll('details.plan').forEach(function (d) {
      var group = d.closest('.client-group');
      var visible = 0;
      d.querySelectorAll('.row').forEach(function (r) {
        var ok = (!status || r.getAttribute('data-st') === status) && (!term || r.getAttribute('data-name').indexOf(term) !== -1);
        r.hidden = !ok;
        if (ok) visible++;
      });
      if (group && group.hidden) visible = 0;
      d.hidden = visible === 0;
      if ((term || status) && visible) d.open = true;
      total += visible;
    });
    document.querySelectorAll('.client-group').forEach(function (g) {
      if (!g.hidden) g.hidden = !g.querySelector('details.plan:not([hidden])');
    });
    noRes.hidden = total !== 0;
  }
  q.addEventListener('input', apply);
  if (sel) sel.addEventListener('change', apply);
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      chips.forEach(function (x) { x.classList.remove('on'); });
      c.classList.add('on');
      status = c.getAttribute('data-st');
      apply();
    });
  });
})();
