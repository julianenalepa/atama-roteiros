document.getElementById('login-form').addEventListener('submit', async function (e) {
  e.preventDefault();
  var err = document.getElementById('err');
  err.hidden = true;
  var r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: document.getElementById('password').value }) });
  if (r.ok) { location.href = '/'; return; }
  var d = await r.json().catch(function () { return {}; });
  err.textContent = d.error || 'Não foi possível entrar.';
  err.hidden = false;
});
