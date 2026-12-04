/**
 * پنل مدیریت ربات دانلودر ویدیو (@SnapiVidBot)
 * آمار اعضا، میزان استفاده، تفکیک پلتفرم، نمودار ۷ روزه، تنظیمات زنده و پیام همگانی
 */

export function renderDownloaderDashboard() {
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <title>پنل مدیریت | SnapiVidBot</title>
  <style>
    :root {
      --bg: #090d16; --card: rgba(17, 24, 39, 0.82); --border: rgba(255, 255, 255, 0.08);
      --text: #f1f5f9; --muted: #94a3b8; --cyan: #22d3ee; --violet: #8b5cf6;
      --green: #10b981; --red: #ef4444; --amber: #f59e0b; --pink: #ec4899;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Tahoma, "Segoe UI", system-ui, sans-serif;
      background: radial-gradient(circle at top left, #1e1b4b, var(--bg) 55%);
      color: var(--text); min-height: 100vh; padding: 24px 14px;
    }
    .container { max-width: 1060px; margin: 0 auto; }
    .card {
      background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 18px;
      backdrop-filter: blur(12px); margin-bottom: 16px;
    }
    .header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
    .header h1 { font-size: 20px; }
    .header p { color: var(--muted); font-size: 13px; margin-top: 4px; }
    .badge {
      padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: bold;
      background: rgba(16, 185, 129, 0.15); color: var(--green); border: 1px solid rgba(16, 185, 129, 0.3);
    }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .grid .card { margin-bottom: 0; }
    .two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; margin-bottom: 16px; }
    .two-col .card { margin-bottom: 0; }
    .label { color: var(--muted); font-size: 12px; margin-bottom: 8px; display: flex; justify-content: space-between; }
    .val { font-size: 24px; font-weight: bold; }
    .sub { font-size: 12px; color: var(--muted); margin-top: 6px; }
    .ok { color: var(--green); } .err { color: var(--red); } .warn { color: var(--amber); } .cyan { color: var(--cyan); }
    .sec-title { font-size: 15px; margin-bottom: 14px; color: var(--cyan); display: flex; justify-content: space-between; align-items: center; }
    .bar-row { margin-bottom: 10px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 4px; }
    .bar-bg { height: 8px; border-radius: 999px; background: rgba(255,255,255,0.06); overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--violet), var(--cyan)); }
    .chart { display: flex; align-items: flex-end; gap: 10px; height: 130px; padding-top: 10px; }
    .col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; justify-content: flex-end; }
    .col-bar { width: 100%; max-width: 36px; border-radius: 8px 8px 3px 3px; background: linear-gradient(180deg, var(--cyan), var(--violet)); min-height: 4px; transition: height .3s; }
    .col-num { font-size: 11px; color: var(--text); }
    .col-lbl { font-size: 11px; color: var(--muted); direction: ltr; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: right; padding: 9px 8px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: normal; font-size: 12px; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; background: rgba(255,255,255,0.08); }
    .pill.ok { background: rgba(16,185,129,.15); color: var(--green); }
    .pill.err { background: rgba(239,68,68,.15); color: #fca5a5; }
    input, textarea {
      width: 100%; background: #060911; color: var(--text); border: 1px solid var(--border);
      border-radius: 12px; padding: 11px 12px; font-family: inherit; font-size: 13px; margin-bottom: 10px;
    }
    textarea { min-height: 95px; resize: vertical; }
    input:focus, textarea:focus { outline: none; border-color: var(--cyan); }
    .switch-row { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; background: rgba(255,255,255,0.03); border-radius: 12px; margin-bottom: 10px; font-size: 13px; }
    .switch-row input[type=checkbox] { width: 18px; height: 18px; margin: 0; accent-color: var(--amber); cursor: pointer; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    button {
      cursor: pointer; border: 1px solid var(--border); border-radius: 12px; padding: 10px 16px;
      font-size: 13px; font-weight: bold; color: #fff; font-family: inherit;
      background: linear-gradient(135deg, var(--violet), #4f46e5); transition: opacity .15s;
    }
    button:hover { opacity: .92; }
    button.secondary { background: rgba(255,255,255,0.07); }
    button.green { background: linear-gradient(135deg, #059669, var(--green)); }
    button:disabled { opacity: .5; cursor: not-allowed; }
    #login { max-width: 380px; margin: 14vh auto; text-align: center; }
    #app { display: none; }
    #toast {
      position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
      padding: 12px 20px; border-radius: 12px; background: #1e293b; border: 1px solid var(--border);
      font-size: 13px; display: none; z-index: 20;
    }
  </style>
</head>
<body>
  <div class="container">
    <div id="login" class="card">
      <h2 style="margin-bottom:8px">🔐 پنل مدیریت SnapiVidBot</h2>
      <p class="sub" style="margin-bottom:14px">رمز عبور مدیریت را وارد کنید</p>
      <input id="pw" type="password" placeholder="رمز عبور" onkeydown="if(event.key==='Enter')login()" />
      <button onclick="login()" style="width:100%">ورود به پنل</button>
    </div>

    <div id="app">
      <div class="card header">
        <div>
          <h1>📥 پنل مدیریت ربات دانلودر (@SnapiVidBot)</h1>
          <p>آمار اعضا، میزان استفاده، تفکیک پلتفرم‌ها، تنظیمات زنده و پیام همگانی</p>
        </div>
        <div class="actions">
          <div class="badge" id="health-badge">در حال بررسی...</div>
          <button class="secondary" onclick="loadAll()">🔄 بروزرسانی</button>
          <button class="secondary" onclick="logout()">خروج</button>
        </div>
      </div>

      <!-- کارت‌های آمار اصلی -->
      <div class="grid">
        <div class="card">
          <div class="label"><span>کل اعضای ربات</span><span>👥</span></div>
          <div class="val cyan" id="k-users">0</div>
          <div class="sub" id="k-users-sub">عضو جدید امروز: 0</div>
        </div>
        <div class="card">
          <div class="label"><span>کاربران فعال امروز</span><span>🔥</span></div>
          <div class="val ok" id="k-active">0</div>
          <div class="sub" id="k-today-date">تاریخ امروز</div>
        </div>
        <div class="card">
          <div class="label"><span>کل دانلودها</span><span>🎬</span></div>
          <div class="val" id="k-dls">0</div>
          <div class="sub" id="k-dls-sub">امروز: 0 | MP3: 0</div>
        </div>
        <div class="card">
          <div class="label"><span>نرخ موفقیت</span><span>✅</span></div>
          <div class="val ok" id="k-rate">100%</div>
          <div class="sub" id="k-rate-sub">موفق: 0 | خطا: 0</div>
        </div>
        <div class="card">
          <div class="label"><span>سرور پشتیبان (GitHub)</span><span>⚙️</span></div>
          <div class="val" id="k-gh">0</div>
          <div class="sub">درخواست‌های ارسالی به Actions</div>
        </div>
      </div>

      <!-- نمودار ۷ روزه + تفکیک پلتفرم‌ها -->
      <div class="two-col">
        <div class="card">
          <div class="sec-title"><span>📊 آمار دانلود ۷ روز اخیر</span></div>
          <div class="chart" id="chart-7d"></div>
        </div>
        <div class="card">
          <div class="sec-title"><span>🌐 تفکیک پلتفرم‌ها</span></div>
          <div id="platforms-box"></div>
        </div>
      </div>

      <!-- تنظیمات زنده + پیام همگانی -->
      <div class="two-col">
        <div class="card">
          <div class="sec-title"><span>⚙️ تنظیمات زنده ربات (بدون دیپلوی)</span></div>
          <label class="sub" style="display:block;margin-bottom:4px">کانال قفل عضویت اجباری (خالی = خاموش):</label>
          <input id="set-channel" placeholder="@ainews113" />
          <div class="switch-row">
            <span>🛠 حالت تعمیر (توقف موقت ربات)</span>
            <input type="checkbox" id="set-maint" />
          </div>
          <input id="set-maint-msg" placeholder="پیام حالت تعمیر..." />
          <button class="green" onclick="saveSettings()">💾 ذخیره تنظیمات</button>
        </div>

        <div class="card">
          <div class="sec-title"><span>📢 ارسال پیام همگانی (Broadcast)</span></div>
          <p class="sub" style="margin-bottom:10px">پیام شما (با پشتیبانی از HTML تلگرام) برای همه اعضای ثبت‌شده ارسال می‌شود.</p>
          <textarea id="bc-text" placeholder="متن پیام همگانی... (مثلاً: 🔥 قابلیت جدید اضافه شد!)"></textarea>
          <button id="bc-btn" onclick="sendBroadcast()">🚀 ارسال به همه اعضا</button>
        </div>
      </div>

      <!-- آخرین دانلودها + آخرین کاربران -->
      <div class="two-col">
        <div class="card">
          <div class="sec-title"><span>🕒 آخرین فعالیت‌ها و دانلودها</span></div>
          <div style="overflow-x:auto">
            <table>
              <thead><tr><th>کاربر</th><th>پلتفرم</th><th>مسیر</th><th>وضعیت</th></tr></thead>
              <tbody id="recent-body"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="sec-title"><span>👤 آخرین کاربران فعال</span></div>
          <div style="overflow-x:auto">
            <table>
              <thead><tr><th>نام</th><th>یوزرنیم</th><th>تعامل</th></tr></thead>
              <tbody id="users-body"></tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div id="toast"></div>

  <script>
    let KEY = localStorage.getItem('vidbot_key') || '';

    function toast(msg, ms = 3500) {
      const t = document.getElementById('toast');
      t.textContent = msg; t.style.display = 'block';
      clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', ms);
    }

    function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

    async function api(path, opts = {}) {
      const res = await fetch(path, {
        ...opts,
        headers: { 'Content-Type': 'application/json', 'X-Admin-Key': KEY, ...(opts.headers || {}) }
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'پاسخ نامعتبر' }));
      if (res.status === 401) { logout(); throw new Error(data.error || 'رمز اشتباه است'); }
      if (data.ok === false) throw new Error(data.error || 'خطا');
      return data;
    }

    async function login() {
      KEY = document.getElementById('pw').value.trim();
      try {
        await api('/api/auth');
        localStorage.setItem('vidbot_key', KEY);
        showApp();
      } catch (e) { toast('❌ ' + e.message); }
    }

    function logout() {
      localStorage.removeItem('vidbot_key'); KEY = '';
      document.getElementById('app').style.display = 'none';
      document.getElementById('login').style.display = 'block';
    }

    function showApp() {
      document.getElementById('login').style.display = 'none';
      document.getElementById('app').style.display = 'block';
      loadAll();
    }

    async function loadAll() {
      try {
        const d = await api('/api/stats');
        document.getElementById('k-users').textContent = d.totalUsers;
        document.getElementById('k-users-sub').textContent = 'عضو جدید امروز: ' + d.newUsersToday;
        document.getElementById('k-active').textContent = d.activeUsersToday;
        document.getElementById('k-today-date').textContent = 'تاریخ: ' + d.today;
        document.getElementById('k-dls').textContent = d.totalDownloads;
        document.getElementById('k-dls-sub').textContent = 'امروز: ' + d.downloadsToday + ' | MP3: ' + d.totalMp3;
        const rate = d.totalDownloads ? Math.round((d.totalSuccess / d.totalDownloads) * 100) : 100;
        document.getElementById('k-rate').textContent = rate + '%';
        document.getElementById('k-rate-sub').textContent = 'موفق: ' + d.totalSuccess + ' | خطا: ' + d.totalErrors;
        document.getElementById('k-gh').textContent = d.githubDispatches;

        const badge = document.getElementById('health-badge');
        badge.textContent = d.kvConnected ? '🟢 ربات و دیتابیس آنلاین' : '🟡 KV متصل نیست';

        // نمودار ۷ روزه
        const maxD = Math.max(1, ...d.last7Days.map(x => x.downloads));
        document.getElementById('chart-7d').innerHTML = d.last7Days.map(x => {
          const h = Math.max(4, Math.round((x.downloads / maxD) * 90));
          return '<div class="col"><div class="col-num">' + x.downloads + '</div><div class="col-bar" style="height:' + h + 'px"></div><div class="col-lbl">' + esc(x.date) + '</div></div>';
        }).join('');

        // پلتفرم‌ها
        const names = { instagram: '📸 اینستاگرام', youtube: '▶️ یوتیوب', tiktok: '🎵 تیک‌تاک', twitter: '🐦 توییتر/X', pinterest: '📌 پینترست', other: '🌐 سایر' };
        const totalP = Math.max(1, d.totalDownloads);
        document.getElementById('platforms-box').innerHTML = Object.entries(d.platforms).map(([k, v]) => {
          const pct = Math.round((v / totalP) * 100);
          return '<div class="bar-row"><div class="bar-head"><span>' + (names[k] || k) + '</span><span>' + v + ' (' + pct + '%)</span></div><div class="bar-bg"><div class="bar-fill" style="width:' + pct + '%"></div></div></div>';
        }).join('');

        // تنظیمات
        document.getElementById('set-channel').value = d.settings.sponsorChannel || '';
        document.getElementById('set-maint').checked = !!d.settings.maintenance;
        document.getElementById('set-maint-msg').value = d.settings.maintenanceMsg || '';

        // آخرین فعالیت‌ها
        const rb = document.getElementById('recent-body');
        rb.innerHTML = d.recent.length ? d.recent.map(r =>
          '<tr><td>' + esc(r.user) + '</td><td>' + esc(r.platform) + (r.audioOnly ? ' (MP3)' : '') +
          '</td><td><span class="pill">' + esc(r.via) + '</span></td><td><span class="pill ' + (r.ok ? 'ok' : 'err') + '">' + (r.ok ? 'موفق' : 'خطا') + '</span></td></tr>'
        ).join('') : '<tr><td colspan="4" class="sub">هنوز دانلودی ثبت نشده</td></tr>';

        // آخرین کاربران
        const ub = document.getElementById('users-body');
        ub.innerHTML = d.recentUsers.length ? d.recentUsers.map(u =>
          '<tr><td>' + esc(u.name) + '</td><td style="direction:ltr;text-align:right">' + (u.username ? '@' + esc(u.username) : '-') + '</td><td>' + (u.count || 1) + '</td></tr>'
        ).join('') : '<tr><td colspan="3" class="sub">هنوز کاربری ثبت نشده</td></tr>';
      } catch (e) { toast('❌ ' + e.message); }
    }

    async function saveSettings() {
      try {
        await api('/api/settings', {
          method: 'POST',
          body: JSON.stringify({
            sponsorChannel: document.getElementById('set-channel').value.trim(),
            maintenance: document.getElementById('set-maint').checked,
            maintenanceMsg: document.getElementById('set-maint-msg').value.trim()
          })
        });
        toast('✅ تنظیمات ذخیره و فوراً اعمال شد!');
      } catch (e) { toast('❌ ' + e.message); }
    }

    async function sendBroadcast() {
      const text = document.getElementById('bc-text').value.trim();
      if (!text) return toast('متن پیام خالی است');
      if (!confirm('این پیام برای همه اعضای ربات ارسال شود؟')) return;
      const btn = document.getElementById('bc-btn');
      btn.disabled = true;
      try {
        const res = await api('/api/broadcast', { method: 'POST', body: JSON.stringify({ text }) });
        toast('✅ ارسال شد: ' + res.sent + ' موفق، ' + res.failed + ' ناموفق', 5000);
        document.getElementById('bc-text').value = '';
      } catch (e) { toast('❌ ' + e.message, 5000); }
      finally { btn.disabled = false; }
    }

    if (KEY) api('/api/auth').then(showApp).catch(() => logout());
  </script>
</body>
</html>`;
}
