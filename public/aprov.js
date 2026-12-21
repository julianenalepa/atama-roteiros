// Página de aprovação do cliente: aprovar ou pedir ajustes (sem login).
(function () {
  var nameInput = document.getElementById('ap-name');
  try { if (nameInput) nameInput.value = localStorage.getItem('atama-aprov-nome') || ''; } catch (e) { /* noop */ }
  if (nameInput) nameInput.addEventListener('input', function () { try { localStorage.setItem('atama-aprov-nome', nameInput.value); } catch (e) { /* noop */ } });

  function send(form, decision, comment) {
    var err = form.querySelector('.ap-err');
    err.hidden = true;
    var name = nameInput ? nameInput.value.trim() : '';
    if (!name) {
      err.textContent = 'Informe seu nome no topo da página antes de responder.';
      err.hidden = false;
      nameInput.focus();
      nameInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    var buttons = form.querySelectorAll('button');
    buttons.forEach(function (b) { b.disabled = true; });
    fetch(form.getAttribute('data-action'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: decision, comment: comment || '', name: name }),
    }).then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, d: d }; });
    }).then(function (res) {
      if (!res.ok) throw new Error(res.d.error || 'Não foi possível enviar.');
      var card = form.closest('.ap-card');
      form.outerHTML = '<div class="ap-thanks">' + (decision === 'aprovar'
        ? '✓ Aprovado! Obrigado, a equipe da Diagrama Design já foi avisada.'
        : '✎ Pedido de ajustes enviado. A equipe vai ajustar e enviar de novo para você.') + '</div>';
      card.classList.add('answered');
      setTimeout(function () { location.reload(); }, 2200);
    }).catch(function (e) {
      err.textContent = e.message;
      err.hidden = false;
      buttons.forEach(function (b) { b.disabled = false; });
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-decision]');
    if (!b) return;
    var form = b.closest('.ap-form');
    var d = b.getAttribute('data-decision');
    if (d === 'aprovar') send(form, 'aprovar');
    else if (d === 'ajustes') {
      var box = form.querySelector('.ap-adjust');
      box.hidden = !box.hidden;
      if (!box.hidden) box.querySelector('textarea').focus();
    } else if (d === 'ajustes-enviar') {
      var t = form.querySelector('textarea');
      if (!t.value.trim()) { var err = form.querySelector('.ap-err'); err.textContent = 'Descreva os ajustes antes de enviar.'; err.hidden = false; t.focus(); return; }
      send(form, 'ajustes', t.value.trim());
    }
  });
})();
