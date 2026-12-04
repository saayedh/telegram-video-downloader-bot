/**
 * ماژول آمار، کاربران و تنظیمات زنده ربات دانلودر (Cloudflare KV)
 * بهینه‌شده برای پلن رایگان KV (تعداد کم نوشتن در هر درخواست)
 */

const STATS_KEY = "vidbot_stats_v1";
const USERS_KEY = "vidbot_users_v1";
const SETTINGS_KEY = "vidbot_settings_v1";

function todayKey() {
  // تاریخ روز به وقت تهران (UTC+3:30)
  const d = new Date(Date.now() + 3.5 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

export function detectPlatform(url = "") {
  const u = url.toLowerCase();
  if (u.includes("instagram.com") || u.includes("ddinstagram")) return "instagram";
  if (u.includes("youtube.com") || u.includes("youtu.be")) return "youtube";
  if (u.includes("tiktok.com")) return "tiktok";
  if (u.includes("twitter.com") || u.includes("x.com")) return "twitter";
  if (u.includes("pinterest") || u.includes("pin.it")) return "pinterest";
  return "other";
}

function defaultStats() {
  return {
    totalDownloads: 0,
    totalSuccess: 0,
    totalErrors: 0,
    totalMp3: 0,
    githubDispatches: 0,
    platforms: { instagram: 0, youtube: 0, tiktok: 0, twitter: 0, pinterest: 0, other: 0 },
    daily: {}, // { "2026-12-04": { downloads: 0, users: [] } }
    recent: [] // آخرین ۲۵ فعالیت
  };
}

export async function getSettings(env) {
  const defaults = {
    sponsorChannel: env.SPONSOR_CHANNEL || "",
    maintenance: false,
    maintenanceMsg: "🛠 ربات موقتاً در حال بروزرسانی است. لطفاً چند دقیقه دیگر دوباره امتحان کنید."
  };
  if (!env.KV) return defaults;
  const saved = await env.KV.get(SETTINGS_KEY, "json");
  return saved ? { ...defaults, ...saved } : defaults;
}

export async function saveSettings(env, partial) {
  if (!env.KV) throw new Error("فضای KV متصل نیست.");
  const current = await getSettings(env);
  const next = {
    sponsorChannel: typeof partial.sponsorChannel === "string" ? partial.sponsorChannel.trim() : current.sponsorChannel,
    maintenance: typeof partial.maintenance === "boolean" ? partial.maintenance : current.maintenance,
    maintenanceMsg: typeof partial.maintenanceMsg === "string" && partial.maintenanceMsg.trim()
      ? partial.maintenanceMsg.trim()
      : current.maintenanceMsg
  };
  await env.KV.put(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export async function getUsersMap(env) {
  if (!env.KV) return {};
  return (await env.KV.get(USERS_KEY, "json")) || {};
}

export async function getStats(env) {
  if (!env.KV) return defaultStats();
  const s = await env.KV.get(STATS_KEY, "json");
  return s ? { ...defaultStats(), ...s, platforms: { ...defaultStats().platforms, ...(s.platforms || {}) } } : defaultStats();
}

/**
 * ثبت/بروزرسانی کاربر هنگام تعامل با ربات
 */
export async function trackUser(env, from) {
  if (!env.KV || !from?.id) return;
  const id = String(from.id);
  const users = await getUsersMap(env);
  const now = new Date().toISOString();
  const existing = users[id];

  // برای صرفه‌جویی در نوشتن KV، اگه کاربر همین امروز ثبت شده و اسمش عوض نشده، دوباره ننویس
  const today = todayKey();
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 60) || "کاربر";
  const username = from.username || "";

  if (existing && existing.lastDay === today && existing.name === name && existing.username === username) {
    return;
  }

  users[id] = {
    id,
    name,
    username,
    lang: from.language_code || "fa",
    firstSeen: existing?.firstSeen || now,
    lastSeen: now,
    lastDay: today,
    count: (existing?.count || 0) + 1
  };
  await env.KV.put(USERS_KEY, JSON.stringify(users));
}

/**
 * ثبت آمار یک درخواست دانلود
 */
export async function trackDownload(env, { user, url, platform, ok, via = "cloudflare", audioOnly = false, error = "" }) {
  if (!env.KV) return;
  const stats = await getStats(env);
  const today = todayKey();
  const plat = platform || detectPlatform(url);

  stats.totalDownloads += 1;
  if (ok) stats.totalSuccess += 1;
  else stats.totalErrors += 1;
  if (audioOnly) stats.totalMp3 += 1;
  if (via === "github") stats.githubDispatches += 1;
  stats.platforms[plat] = (stats.platforms[plat] || 0) + 1;

  // آمار روزانه (فقط ۱۴ روز اخیر نگه‌داری میشه)
  if (!stats.daily[today]) stats.daily[today] = { downloads: 0, users: [] };
  stats.daily[today].downloads += 1;
  if (user?.id) {
    const uid = String(user.id);
    if (!stats.daily[today].users.includes(uid)) {
      stats.daily[today].users.push(uid);
    }
  }
  const days = Object.keys(stats.daily).sort();
  while (days.length > 14) {
    delete stats.daily[days.shift()];
  }

  // آخرین ۲۵ فعالیت
  stats.recent.unshift({
    time: new Date().toISOString(),
    user: user?.username ? `@${user.username}` : (user?.first_name || String(user?.id || "ناشناس")),
    platform: plat,
    via,
    audioOnly,
    ok,
    error: error ? String(error).slice(0, 80) : ""
  });
  if (stats.recent.length > 25) stats.recent = stats.recent.slice(0, 25);

  await env.KV.put(STATS_KEY, JSON.stringify(stats));
}

/**
 * ساخت خلاصه کامل آمار برای نمایش در پنل
 */
export async function getDashboardSummary(env) {
  const [stats, usersMap, settings] = await Promise.all([
    getStats(env),
    getUsersMap(env),
    getSettings(env)
  ]);

  const usersList = Object.values(usersMap);
  const today = todayKey();
  const todayData = stats.daily[today] || { downloads: 0, users: [] };
  const newUsersToday = usersList.filter(u => (u.firstSeen || "").slice(0, 10) === today).length;

  // مرتب‌سازی آخرین کاربران فعال
  const recentUsers = [...usersList]
    .sort((a, b) => (b.lastSeen || "").localeCompare(a.lastSeen || ""))
    .slice(0, 20);

  // آمار ۷ روز اخیر برای نمودار
  const last7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() + 3.5 * 3600 * 1000 - i * 86400 * 1000).toISOString().slice(0, 10);
    const entry = stats.daily[d] || { downloads: 0, users: [] };
    last7Days.push({ date: d.slice(5), downloads: entry.downloads, activeUsers: entry.users.length });
  }

  return {
    kvConnected: !!env.KV,
    today,
    totalUsers: usersList.length,
    newUsersToday,
    activeUsersToday: todayData.users.length,
    totalDownloads: stats.totalDownloads,
    downloadsToday: todayData.downloads,
    totalSuccess: stats.totalSuccess,
    totalErrors: stats.totalErrors,
    totalMp3: stats.totalMp3,
    githubDispatches: stats.githubDispatches,
    platforms: stats.platforms,
    last7Days,
    recent: stats.recent,
    recentUsers,
    settings
  };
}
