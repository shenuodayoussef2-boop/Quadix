// Quadix panel: shared by admin.html (admin password) and team.html (employee email + password).
(function () {
  var API = 'https://yovia-ai-one-cyan.vercel.app/api/health?company=';
  var MODE = window.PANEL_MODE || 'admin';
  var $ = function (id) { return document.getElementById(id); };
  var token = sessionStorage.getItem('quadixToken') || '';
  var state = { role: '', email: '', perms: {} };
  var editingProject = null;
  var PERMS = [['inquiries', 'Inquiries'], ['projects', 'Projects'], ['employees', 'Employees']];
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (d) { try { return new Date(d).toLocaleString('en-GB'); } catch (e) { return ''; } };

  function show(view) {
    ['loginView', 'resetView', 'appView'].forEach(function (v) { if ($(v)) $(v).classList.toggle('hidden', v !== view); });
  }
  async function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (token) headers.Authorization = 'Bearer ' + token;
    var r = await fetch(API + path, Object.assign({}, opts, { headers: headers }));
    var j = await r.json().catch(function () { return {}; });
    if (r.status === 401 && token) { signOut(); throw new Error('Your session ended, sign in again'); }
    if (!r.ok || !j.ok) throw new Error(j.error || 'Request failed');
    return j;
  }
  function signOut() { token = ''; state = { role: '', email: '', perms: {} }; sessionStorage.removeItem('quadixToken'); show('loginView'); }

  // ---------- login ----------
  if (MODE === 'admin') {
    $('loginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = $('loginBtn'); btn.disabled = true; var label = btn.textContent; btn.textContent = 'Signing in...';
      $('loginError').textContent = '';
      try {
        var j = await api('quadix-login', { method: 'POST', body: JSON.stringify({ password: $('password').value }) });
        token = j.token; state = { role: j.role, email: '', perms: j.perms || {} };
        sessionStorage.setItem('quadixToken', token);
        $('loginForm').reset();
        enterApp();
      } catch (err) { $('loginError').textContent = err.message; }
      finally { btn.disabled = false; btn.textContent = label; }
    });
  } else {
    $('loginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = $('loginBtn'); btn.disabled = true; var label = btn.textContent; btn.textContent = 'Signing in...';
      $('loginError').textContent = '';
      try {
        var j = await api('quadix-employee-login', { method: 'POST', body: JSON.stringify({ email: $('email').value, password: $('password').value }) });
        token = j.token; state = { role: j.role, email: j.email || '', perms: j.perms || {} };
        sessionStorage.setItem('quadixToken', token);
        $('loginForm').reset();
        enterApp();
      } catch (err) { $('loginError').textContent = err.message; }
      finally { btn.disabled = false; btn.textContent = label; }
    });
    $('forgotBtn').addEventListener('click', async function () {
      var email = $('email').value.trim();
      var box = $('loginError');
      if (!email) { box.style.color = '#ff8b8b'; box.textContent = 'Type your email first, then tap Forgot password'; return; }
      try {
        await api('quadix-reset-request', { method: 'POST', body: JSON.stringify({ email: email }) });
        box.style.color = '#8be9b1';
        box.textContent = 'If that email is on the team, a reset link is on its way.';
      } catch (err) { box.style.color = '#ff8b8b'; box.textContent = err.message; }
    });
    var resetToken = new URLSearchParams(location.search).get('reset');
    if (resetToken) {
      $('resetForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        $('resetError').textContent = ''; $('resetOk').textContent = '';
        if ($('newPassword').value !== $('newPassword2').value) { $('resetError').textContent = 'The two passwords do not match'; return; }
        try {
          await api('quadix-reset', { method: 'POST', body: JSON.stringify({ token: resetToken, password: $('newPassword').value }) });
          $('resetOk').textContent = 'Password saved. You can sign in now.';
          history.replaceState({}, '', '/team.html');
          setTimeout(function () { show('loginView'); }, 1200);
        } catch (err) { $('resetError').textContent = err.message; }
      });
    }
  }

  // ---------- app shell ----------
  function enterApp() {
    show('appView');
    $('appWho').textContent = state.role === 'admin' ? 'Studio admin' : state.email;
    $('roleChip').textContent = state.role === 'admin' ? 'admin' : 'team';
    var allowed = PERMS.filter(function (p) { return state.role === 'admin' || (state.perms && state.perms[p[0]]); });
    $('nav').innerHTML = allowed.map(function (p, i) {
      return '<button class="tab' + (i === 0 ? ' on' : '') + '" data-sec="' + p[0] + '" type="button">' + p[1] + '</button>';
    }).join('');
    $('nav').querySelectorAll('.tab').forEach(function (b) { b.addEventListener('click', function () { openSection(b.dataset.sec); }); });
    if (!allowed.length) { $('appTitle').textContent = 'No sections yet'; return; }
    openSection(allowed[0][0]);
  }
  function openSection(sec) {
    $('nav').querySelectorAll('.tab').forEach(function (b) { b.classList.toggle('on', b.dataset.sec === sec); });
    ['inquiries', 'projects', 'employees'].forEach(function (s) {
      var el = $('sec' + s.charAt(0).toUpperCase() + s.slice(1));
      if (el) el.classList.toggle('hidden', s !== sec);
    });
    $('appTitle').textContent = sec.charAt(0).toUpperCase() + sec.slice(1);
    if (sec === 'inquiries') loadInquiries();
    if (sec === 'projects') loadProjects();
    if (sec === 'employees') loadEmployees();
  }
  $('signout').addEventListener('click', signOut);

  // ---------- inquiries ----------
  async function loadInquiries() {
    $('inqList').innerHTML = '<div class="empty">Loading...</div>';
    try {
      var j = await api('quadix-inquiries');
      var m = j.messages || [];
      $('inqCount').textContent = m.length + (m.length === 1 ? ' inquiry' : ' inquiries');
      $('inqList').innerHTML = m.length ? m.map(function (x) {
        return '<article class="item"><h3>' + esc(x.name) + '</h3><div class="sub">' + esc(x.email) +
          (x.company ? ' · ' + esc(x.company) : '') + (x.subject ? ' · ' + esc(x.subject) : '') +
          '</div><div class="body">' + esc(x.message) + '</div><div class="when">' + esc(fmt(x.at)) + '</div></article>';
      }).join('') : '<div class="empty">No inquiries yet.</div>';
    } catch (e) { $('inqList').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }
  $('refreshInq').addEventListener('click', loadInquiries);

  // ---------- projects ----------
  function readImage(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return resolve('');
      if (!/^image\//.test(file.type)) return reject(new Error('That file is not an image'));
      var fr = new FileReader();
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var max = 700, scale = Math.min(1, max / Math.max(img.width, img.height));
          var c = document.createElement('canvas');
          c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = function () { reject(new Error('That image could not be read')); };
        img.src = fr.result;
      };
      fr.onerror = function () { reject(new Error('That file could not be read')); };
      fr.readAsDataURL(file);
    });
  }
  async function loadProjects() {
    $('projList').innerHTML = '<div class="empty">Loading...</div>';
    try {
      var j = await api('quadix-projects');
      var list = j.projects || [];
      $('projList').innerHTML = list.length ? list.map(function (p) {
        return '<article class="item" style="display:flex;gap:16px;align-items:flex-start">' +
          (p.image ? '<img class="thumb" src="' + esc(p.image) + '" alt="">' : '<div class="thumb"></div>') +
          '<div style="flex:1"><h3>' + esc(p.name) + '</h3><div class="sub">' + (p.domain ? esc(p.domain) : 'no domain') + '</div>' +
          '<div class="body">' + esc(p.description) + '</div><div class="row" style="margin-top:10px">' +
          '<button class="btn ghost small" data-edit="' + esc(p.id) + '" type="button">Edit</button>' +
          '<button class="btn danger small" data-del="' + esc(p.id) + '" type="button">Delete</button></div></div></article>';
      }).join('') : '<div class="empty">No projects yet.</div>';
      $('projList').querySelectorAll('[data-edit]').forEach(function (b) {
        b.addEventListener('click', function () { startEdit(list.filter(function (p) { return p.id === b.dataset.edit; })[0]); });
      });
      $('projList').querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () { deleteProject(b.dataset.del); });
      });
    } catch (e) { $('projList').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }
  function startEdit(p) {
    if (!p) return;
    editingProject = p.id;
    $('pName').value = p.name || ''; $('pDesc').value = p.description || '';
    $('pDomain').value = p.domain || ''; $('pImage').value = /^https?:/.test(p.image || '') ? p.image : '';
    $('projectBtn').textContent = 'Save changes'; $('projectCancel').classList.remove('hidden');
    $('pName').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('projectCancel').addEventListener('click', function () {
    editingProject = null; $('projectForm').reset();
    $('projectBtn').textContent = 'Add project'; $('projectCancel').classList.add('hidden');
  });
  $('projectForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    $('projectError').textContent = ''; $('projectOk').textContent = '';
    var btn = $('projectBtn'); btn.disabled = true;
    try {
      var file = $('pFile').files[0];
      var uploaded = file ? await readImage(file) : '';
      var project = { id: editingProject || undefined, name: $('pName').value, description: $('pDesc').value, domain: $('pDomain').value, image: uploaded || $('pImage').value };
      await api('quadix-projects', { method: 'POST', body: JSON.stringify({ action: editingProject ? 'update' : 'add', project: project }) });
      $('projectOk').textContent = editingProject ? 'Project updated.' : 'Project added. It is live on the site now.';
      editingProject = null; $('projectForm').reset();
      $('projectBtn').textContent = 'Add project'; $('projectCancel').classList.add('hidden');
      loadProjects();
    } catch (err) { $('projectError').textContent = err.message; }
    finally { btn.disabled = false; }
  });
  async function deleteProject(id) {
    if (!confirm('Delete this project from the site?')) return;
    try { await api('quadix-projects', { method: 'POST', body: JSON.stringify({ action: 'delete', project: { id: id } }) }); loadProjects(); }
    catch (e) { alert(e.message); }
  }

  // ---------- employees ----------
  async function loadEmployees() {
    $('empList').innerHTML = '<div class="empty">Loading...</div>';
    try {
      var j = await api('quadix-employees');
      var list = j.employees || [];
      $('empList').innerHTML = list.length ? list.map(function (e) {
        var perms = PERMS.filter(function (p) { return e.perms && e.perms[p[0]]; }).map(function (p) { return p[1]; }).join(' · ') || 'no permissions yet';
        var boxes = PERMS.map(function (p) {
          return '<label class="perm" style="margin:0"><input type="checkbox" data-perm="' + p[0] + '" data-id="' + esc(e.id) + '"' +
            (e.perms && e.perms[p[0]] ? ' checked' : '') + '><span>' + p[1] + '</span></label>';
        }).join('');
        return '<article class="item"><h3>' + esc(e.email) + (e.name ? ' · ' + esc(e.name) : '') + '</h3><div class="sub">' + perms + '</div>' +
          '<div class="row" style="margin-top:10px">' + boxes + '</div><div class="row" style="margin-top:10px">' +
          '<button class="btn ghost small" data-reset="' + esc(e.id) + '" type="button">Send reset link</button>' +
          '<button class="btn danger small" data-rm="' + esc(e.id) + '" type="button">Remove</button></div></article>';
      }).join('') : '<div class="empty">No employees yet.</div>';
      $('empList').querySelectorAll('[data-perm]').forEach(function (cb) {
        cb.addEventListener('change', async function () {
          var id = cb.dataset.id, perms = {};
          $('empList').querySelectorAll('[data-id="' + id + '"]').forEach(function (x) { perms[x.dataset.perm] = x.checked; });
          try {
            await api('quadix-employees', { method: 'POST', body: JSON.stringify({ action: 'perms', employee: { id: id, perms: perms } }) });
            $('empOk').textContent = 'Permissions saved.';
          } catch (e) { $('empError').textContent = e.message; }
        });
      });
      $('empList').querySelectorAll('[data-reset]').forEach(function (b) {
        b.addEventListener('click', async function () {
          $('empError').textContent = ''; $('empOk').textContent = '';
          try {
            var r = await api('quadix-employees', { method: 'POST', body: JSON.stringify({ action: 'reset', employee: { id: b.dataset.reset } }) });
            $('empOk').textContent = r.mailed ? 'Reset link sent.' : 'Employee saved but the email did not go out.';
          } catch (e) { $('empError').textContent = e.message; }
        });
      });
      $('empList').querySelectorAll('[data-rm]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Remove this employee from the panel?')) return;
          try { await api('quadix-employees', { method: 'POST', body: JSON.stringify({ action: 'delete', employee: { id: b.dataset.rm } }) }); loadEmployees(); }
          catch (e) { $('empError').textContent = e.message; }
        });
      });
    } catch (e) { $('empList').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }
  $('empForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    $('empError').textContent = ''; $('empOk').textContent = '';
    var employee = {
      email: $('eEmail').value, password: $('ePass').value, name: $('eName').value,
      perms: { inquiries: $('permInquiries').checked, projects: $('permProjects').checked, employees: $('permEmployees').checked }
    };
    try {
      var j = await api('quadix-employees', { method: 'POST', body: JSON.stringify({ action: 'add', employee: employee }) });
      $('empOk').textContent = j.mailed ? 'Employee added and the sign-in email is sent.' : 'Employee added, but the email did not go out.';
      $('empForm').reset(); $('permInquiries').checked = true; setPassVisible(false);
      showShare(employee.email, employee.password);
      loadEmployees();
    } catch (err) { $('empError').textContent = err.message; }
  });

  // ---------- password helpers ----------
  function setPassVisible(on) {
    var f = $('ePass'), b = $('ePassEye');
    if (!f || !b) return;
    f.type = on ? 'text' : 'password';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
    b.style.color = on ? '#c7b9ff' : '';
  }
  function copyText(text, note) {
    function done(ok) {
      if (!note) return;
      note.textContent = ok ? 'Copied.' : 'Press Ctrl+C to copy.';
      note.style.color = ok ? '#8be9b1' : '#ff8b8b';
      setTimeout(function () { if (note.textContent === 'Copied.') note.textContent = ''; }, 4000);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      return;
    }
    var t = document.createElement('textarea');
    t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(t);
    done(ok);
  }
  var shareTimer = null;
  function showShare(email, password) {
    $('empShareEmail').value = email;
    $('empSharePass').value = password;
    $('empShareOk').textContent = '';
    $('empShare').classList.remove('hidden');
    $('empShare').scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (shareTimer) clearTimeout(shareTimer);
    shareTimer = setTimeout(hideShare, 120000);
  }
  function hideShare() {
    $('empShare').classList.add('hidden');
    $('empShareEmail').value = '';
    $('empSharePass').value = '';
    $('empShareOk').textContent = '';
    if (shareTimer) { clearTimeout(shareTimer); shareTimer = null; }
  }
  if ($('ePassEye')) $('ePassEye').addEventListener('click', function () { setPassVisible($('ePass').type === 'password'); });
  if ($('ePassCopy')) $('ePassCopy').addEventListener('click', function () {
    if (!$('ePass').value) { $('empError').textContent = 'Type a password first'; return; }
    copyText($('ePass').value, $('empError'));
  });
  if ($('empShareClose')) $('empShareClose').addEventListener('click', hideShare);
  if ($('copyEmail')) $('copyEmail').addEventListener('click', function () { copyText($('empShareEmail').value, $('empShareOk')); });
  if ($('copyPass')) $('copyPass').addEventListener('click', function () { copyText($('empSharePass').value, $('empShareOk')); });

  // ---------- boot ----------
  if (MODE === 'team' && new URLSearchParams(location.search).get('reset')) {
    show('resetView');
  } else if (token) {
    api('quadix-me').then(function (j) {
      if (MODE === 'admin' && j.role !== 'admin') { signOut(); return; }
      if (MODE === 'team' && j.role !== 'employee') { signOut(); return; }
      state = { role: j.role, email: j.email || '', perms: j.perms || {} };
      enterApp();
    }).catch(function () { signOut(); });
  } else {
    show('loginView');
  }
})();
