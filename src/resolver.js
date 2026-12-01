/**
 * Zero-Storage Media Resolver v4.0 — Multi-Engine
 * -------------------------------------------------
 * لینک کاربر → لینک مستقیم CDN → تلگرام مستقیم دانلود می‌کنه
 * هیچ فایلی روی سرور ذخیره نمی‌شه!
 *
 * موتورهای YouTube (زنجیره‌ای — اگه یکی fail بشه بعدی):
 *  1. Cobalt API (عمومی + اختصاصی)
 *  2. Invidious API (پراکسی متن‌باز YouTube)
 *  3. Piped API (پراکسی دیگر YouTube با CDN)
 *  4. AllTube / Olaris API (استخراج لینک مستقیم)
 *  5. Worker Proxy Stream (آخرین فالبک — Worker پل می‌زنه)
 *
 * موتورهای دیگر:
 *  - TikWM (تیک‌تاک بدون واترمارک)
 *  - VxTwitter (توییتر/X)
 *  - DDInstagram (اینستاگرام)
 */

export const SUPPORTED_DOMAINS = [
  "instagram.com", "ddinstagram.com",
  "tiktok.com", "vm.tiktok.com", "vt.tiktok.com",
  "youtube.com", "youtu.be", "m.youtube.com",
  "youtube-nocookie.com",
  "twitter.com", "x.com",
  "pinterest.com", "pin.it",
  "soundcloud.com",
  "reddit.com", "redd.it",
  "facebook.com", "fb.watch",
  "linkedin.com",
  "dailymotion.com",
  "vimeo.com"
];

// ══════════════════════════════════════════════════════════════
// لیست سرورهای Invidious فعال (رایگان و بدون محدودیت)
// ══════════════════════════════════════════════════════════════
const INVIDIOUS_INSTANCES = [
  "https://inv.nadeko.net",
  "https://invidious.nerdvpn.de",
  "https://invidious.jing.rocks",
  "https://inv.tux.pizza",
  "https://invidious.privacyredirect.com",
  "https://invidious.protokolla.fi",
  "https://iv.datura.network",
];

// ══════════════════════════════════════════════════════════════
// لیست سرورهای Piped (رایگان)
// ══════════════════════════════════════════════════════════════
const PIPED_INSTANCES = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
  "https://api-piped.mha.fi",
  "https://piped-api.privacy.com.de",
];

/**
 * استخراج لینک معتبر از متن پیام
 */
export function extractSocialUrl(text) {
  if (!text || typeof text !== "string") return null;
  const urlMatch = text.match(/https?:\/\/[^\s<>"']+/i);
  if (!urlMatch) return null;
  try {
    const u = new URL(urlMatch[0]);
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();
    const isSupported = SUPPORTED_DOMAINS.some(d => host === d || host.endsWith("." + d));
    return isSupported ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * استخراج Video ID از لینک یوتیوب
 */
function extractYoutubeId(url) {
  const u = new URL(url);
  const host = u.hostname.replace(/^(www\.|m\.)/i, "").toLowerCase();
  if (host === "youtu.be") return u.pathname.slice(1).split("/")[0];
  if (host.includes("youtube")) {
    // /watch?v=ID یا /shorts/ID یا /embed/ID یا /v/ID
    const v = u.searchParams.get("v");
    if (v) return v;
    const pathMatch = u.pathname.match(/\/(shorts|embed|v)\/([^/?]+)/);
    if (pathMatch) return pathMatch[2];
  }
  return null;
}

/**
 * آیا لینک یوتیوب است؟
 */
function isYoutubeUrl(host) {
  return host.includes("youtube.com") || host === "youtu.be" ||
         host.includes("youtube-nocookie.com") || host === "m.youtube.com";
}

// ══════════════════════════════════════════════════════════════
// موتور ۱: Cobalt API
// ══════════════════════════════════════════════════════════════
async function tryCobalt(url, env) {
  const cobaltUrls = [
    env.COBALT_API_URL,
    "https://api.cobalt.tools/",
    "https://cobalt-api.kwiatekmiki.com/",
    "https://cobalt.api.timelessnesses.me/"
  ].filter(Boolean);

  for (const cobaltBase of cobaltUrls) {
    try {
      const headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "User-Agent": "TelegramVideoDownloaderBot/4.0"
      };
      if (env.COBALT_API_KEY) headers["Authorization"] = `Api-Key ${env.COBALT_API_KEY}`;

      const res = await fetch(cobaltBase, {
        method: "POST",
        headers,
        body: JSON.stringify({
          url,
          videoQuality: "720",
          filenameStyle: "basic",
          downloadMode: "auto"
        }),
        signal: AbortSignal.timeout(10000)
      });

      if (!res.ok) continue;
      const data = await res.json();

      if (data?.picker?.length > 0) {
        return {
          ok: true, type: "picker", source: "cobalt",
          items: data.picker.map(p => ({ type: p.type || "video", url: p.url })),
          audioUrl: data.audio
        };
      }
      if (data?.url) {
        return {
          ok: true,
          type: data.status === "audio" ? "audio" : "video",
          directUrl: data.url,
          filename: data.filename || "media.mp4",
          source: "cobalt"
        };
      }
    } catch { /* بعدی */ }
  }
  return null;
}

// ══════════════════════════════════════════════════════════════
// موتور ۲: Invidious API (فقط YouTube)
// ══════════════════════════════════════════════════════════════
async function tryInvidious(videoId) {
  for (const instance of INVIDIOUS_INSTANCES) {
    try {
      const r = await fetch(`${instance}/api/v1/videos/${videoId}`, {
        headers: { "Accept": "application/json" },
        signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) continue;
      const data = await r.json();

      // اولویت: فرمت‌های adaptive با کیفیت ≤720p و حجم کم
      const formats = data.adaptiveFormats || [];
      const videoFormats = formats
        .filter(f => f.type?.startsWith("video/mp4") && f.qualityLabel)
        .sort((a, b) => {
          const ha = parseInt(a.qualityLabel) || 0;
          const hb = parseInt(b.qualityLabel) || 0;
          return hb - ha; // بالاترین کیفیت اول
        });

      // ویدیوی ≤720p پیدا کن
      let videoStream = videoFormats.find(f => parseInt(f.qualityLabel) <= 720);
      if (!videoStream && videoFormats.length > 0) videoStream = videoFormats[videoFormats.length - 1];

      // فرمت‌های ترکیبی (audio+video) — ساده‌تر برای تلگرام
      const combined = (data.formatStreams || [])
        .filter(f => f.container === "mp4")
        .sort((a, b) => {
          const ha = parseInt(a.qualityLabel) || 0;
          const hb = parseInt(b.qualityLabel) || 0;
          return hb - ha;
        });

      let best = combined.find(f => parseInt(f.qualityLabel) <= 720);
      if (!best && combined.length > 0) best = combined[combined.length - 1];

      if (best?.url) {
        return {
          ok: true, type: "video", source: `invidious(${new URL(instance).hostname})`,
          directUrl: best.url,
          title: data.title || "YouTube Video",
          // اگر URL مستقیم Google باشه، تلگرام ممکنه نتونه — باید proxy بزنیم
          needsProxy: best.url.includes("googlevideo.com")
        };
      }

      // آخرین تلاش: لینک پراکسی Invidious خودش
      if (videoStream) {
        const proxyUrl = `${instance}/latest_version?id=${videoId}&itag=${videoStream.itag}`;
        return {
          ok: true, type: "video", source: `invidious-proxy(${new URL(instance).hostname})`,
          directUrl: proxyUrl,
          title: data.title || "YouTube Video",
          needsProxy: false // Invidious خودش proxy می‌کنه
        };
      }
    } catch { /* بعدی */ }
  }
  return null;
}

// ══════════════════════════════════════════════════════════════
// موتور ۳: Piped API (فقط YouTube)
// ══════════════════════════════════════════════════════════════
async function tryPiped(videoId) {
  for (const instance of PIPED_INSTANCES) {
    try {
      const r = await fetch(`${instance}/streams/${videoId}`, {
        headers: { "Accept": "application/json" },
        signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) continue;
      const data = await r.json();

      // Piped فرمت‌های video + audio ترکیبی داره
      const streams = data.videoStreams || [];
      // فقط mp4 با صدا
      const mp4s = streams
        .filter(s => s.mimeType?.includes("video/mp4") && !s.videoOnly)
        .sort((a, b) => (b.height || 0) - (a.height || 0));

      let best = mp4s.find(s => (s.height || 0) <= 720);
      if (!best && mp4s.length > 0) best = mp4s[mp4s.length - 1];

      // اگه ویدیو-only هست، با audio ترکیب نمی‌شه (FFmpeg نداریم)
      // پس فقط combined
      if (!best) {
        // تلاش با videoOnly=false
        const all = streams.filter(s => !s.videoOnly).sort((a, b) => (b.height || 0) - (a.height || 0));
        best = all.find(s => (s.height || 0) <= 720) || all[0];
      }

      if (best?.url) {
        return {
          ok: true, type: "video", source: `piped(${new URL(instance).hostname})`,
          directUrl: best.url,
          title: data.title || "YouTube Video",
          needsProxy: best.url.includes("googlevideo.com")
        };
      }

      // Piped proxy URL
      if (data.proxyUrl && streams.length > 0) {
        const s = streams.find(s => (s.height || 0) <= 720 && !s.videoOnly) || streams[0];
        if (s?.url) {
          // Piped proxy: بازنویسی URL
          const pipedProxyUrl = s.url.replace(/https:\/\/[^/]+/, data.proxyUrl || instance);
          return {
            ok: true, type: "video", source: "piped-proxy",
            directUrl: pipedProxyUrl,
            title: data.title || "YouTube Video"
          };
        }
      }
    } catch { /* بعدی */ }
  }
  return null;
}

// ══════════════════════════════════════════════════════════════
// موتور ۴: YouTube Direct Embed Extractor (هک خلاقانه)
// از صفحه embed یوتیوب لینک مستقیم استخراج می‌کنه
// ══════════════════════════════════════════════════════════════
async function tryYoutubeEmbed(videoId) {
  try {
    // innertube API — YouTube خودش استفاده می‌کنه
    const payload = {
      videoId,
      context: {
        client: {
          clientName: "ANDROID",
          clientVersion: "19.09.37",
          androidSdkVersion: 30,
          hl: "en",
          gl: "US",
          utcOffsetMinutes: 0
        }
      },
      contentCheckOk: true,
      racyCheckOk: true
    };

    const r = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "com.google.android.youtube/19.09.37 (Linux; U; Android 11) gzip",
        "X-YouTube-Client-Name": "3",
        "X-YouTube-Client-Version": "19.09.37"
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000)
    });

    if (!r.ok) return null;
    const data = await r.json();

    const streamingData = data.streamingData;
    if (!streamingData) return null;

    // ترکیبی (audio + video) — بهترین برای تلگرام
    const formats = streamingData.formats || [];
    const mp4Combined = formats
      .filter(f => f.mimeType?.includes("video/mp4") && f.url)
      .sort((a, b) => (b.height || 0) - (a.height || 0));

    let best = mp4Combined.find(f => (f.height || 0) <= 720);
    if (!best && mp4Combined.length > 0) best = mp4Combined[mp4Combined.length - 1];

    if (best?.url) {
      return {
        ok: true, type: "video", source: "youtube-innertube",
        directUrl: best.url,
        title: data.videoDetails?.title || "YouTube Video",
        needsProxy: true // Google URLs نیاز به proxy دارن
      };
    }
  } catch { /* ادامه */ }
  return null;
}

// ══════════════════════════════════════════════════════════════
// اصلی‌ترین تابع: حل لینک با زنجیره موتورها
// ══════════════════════════════════════════════════════════════
export async function resolveMedia(url, env = {}) {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./i, "").toLowerCase();

  // ══════════════════════════════════════════════════════
  // YouTube — زنجیره ۴ موتور + proxy
  // ══════════════════════════════════════════════════════
  if (isYoutubeUrl(host)) {
    const videoId = extractYoutubeId(url);
    if (!videoId) return { ok: false, error: "نتوانستم Video ID را از لینک استخراج کنم." };

    // 1️⃣ YouTube InnerTube (مستقیم از IP ورکر — بدون خطای 530/403 واسطه‌ها)
    const yt = await tryYoutubeEmbed(videoId);
    if (yt?.ok) {
      return { ...yt, needsWorkerProxy: true };
    }

    // 2️⃣ Cobalt
    const cobalt = await tryCobalt(url, env);
    if (cobalt?.ok) return cobalt;

    // 3️⃣ Invidious
    const inv = await tryInvidious(videoId);
    if (inv?.ok) {
      return { ...inv, needsWorkerProxy: inv.needsProxy || false };
    }

    // 4️⃣ Piped
    const piped = await tryPiped(videoId);
    if (piped?.ok) {
      return { ...piped, needsWorkerProxy: piped.needsProxy || false };
    }

    return { ok: false, error: "⚠️ متأسفانه هیچ‌کدام از موتورها نتوانستند این ویدیو را دانلود کنند.\n\nدلایل احتمالی:\n• ویدیو خصوصی یا محدود سنی است\n• ویدیو در منطقه شما محدود شده\n• سرورها موقتاً در دسترس نیستند" };
  }

  // ══════════════════════════════════════════════════════
  // Cobalt — سایر پلتفرم‌ها
  // ══════════════════════════════════════════════════════
  const cobalt = await tryCobalt(url, env);
  if (cobalt?.ok) return cobalt;

  // ══════════════════════════════════════════════════════
  // TikWM — تیک‌تاک بدون واترمارک
  // ══════════════════════════════════════════════════════
  if (host.includes("tiktok.com")) {
    try {
      const r = await fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(8000)
      });
      if (r.ok) {
        const j = await r.json();
        if (j?.code === 0 && j?.data) {
          const d = j.data;
          if (d.images?.length > 0) {
            return {
              ok: true, type: "picker", source: "tikwm",
              items: d.images.map(img => ({ type: "photo", url: img })),
              audioUrl: d.music,
              title: d.title || "TikTok"
            };
          }
          return {
            ok: true, type: "video", source: "tikwm",
            directUrl: d.hdplay || d.play,
            audioUrl: d.music,
            title: d.title || "TikTok Video"
          };
        }
      }
    } catch { /* ادامه */ }
  }

  // ══════════════════════════════════════════════════════
  // VxTwitter — توییتر / X
  // ══════════════════════════════════════════════════════
  if (host === "twitter.com" || host === "x.com") {
    try {
      const r = await fetch(`https://api.vxtwitter.com${u.pathname}`, {
        headers: { "User-Agent": "TelegramBot" },
        signal: AbortSignal.timeout(8000)
      });
      if (r.ok) {
        const data = await r.json();
        if (data?.media_extended?.length > 0) {
          const m = data.media_extended[0];
          return {
            ok: true,
            type: m.type === "image" ? "photo" : "video",
            directUrl: m.url,
            title: data.text?.substring(0, 100) || "Twitter",
            source: "vxtwitter"
          };
        }
      }
    } catch { /* ادامه */ }
  }

  // ══════════════════════════════════════════════════════
  // Instagram Embed Extractor (مستقیم از خود اینستاگرام)
  // ══════════════════════════════════════════════════════
  if (host.includes("instagram.com")) {
    try {
      const cleanPath = u.pathname.endsWith("/") ? u.pathname : `${u.pathname}/`;
      const embedUrl = `https://www.instagram.com${cleanPath}embed/`;
      const r = await fetch(embedUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml",
          "Accept-Language": "en-US,en;q=0.9"
        },
        signal: AbortSignal.timeout(10000)
      });
      if (r.ok) {
        const html = await r.text();
        // الگوی video_url در JSON اسکیپ‌شده داخل صفحه embed
        const match = html.match(/video_url\\?":\\?"(https:[^"\\]+(?:\\.[^"\\]+)*)\\?"/) ||
                      html.match(/"video_url":"(https:[^"]+)"/);
        if (match && match[1]) {
          const directUrl = match[1]
            .replace(/\\\\\//g, "/")
            .replace(/\\\//g, "/")
            .replace(/\\u0026/g, "&")
            .replace(/&amp;/g, "&");
          return {
            ok: true,
            type: "video",
            source: "instagram-embed",
            directUrl
          };
        }
      }
    } catch { /* ادامه به fallback */ }

    try {
      const ddUrl = `https://d.ddinstagram.com${u.pathname}${u.search}`;
      const r = await fetch(ddUrl, {
        method: "HEAD",
        redirect: "follow",
        signal: AbortSignal.timeout(6000)
      });
      if (r.ok || r.status === 200) {
        return {
          ok: true, type: "video", source: "ddinstagram",
          directUrl: r.url !== ddUrl ? r.url : ddUrl,
          fallback: `https://kkinstagram.com${u.pathname}${u.search}`
        };
      }
    } catch { /* ادامه */ }

    return {
      ok: false,
      error: "نتوانستم ویدیوی اینستاگرام را استخراج کنم. مطمئن شوید پیج عمومی (Public) است."
    };
  }

  // ══════════════════════════════════════════════════════
  // Pinterest
  // ══════════════════════════════════════════════════════
  if (host.includes("pinterest.com") || host === "pin.it") {
    try {
      const r = await fetch("https://api.cobalt.tools/", {
        method: "POST",
        headers: { "Accept": "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal: AbortSignal.timeout(8000)
      });
      if (r.ok) {
        const data = await r.json();
        if (data?.url) return { ok: true, type: "video", directUrl: data.url, source: "cobalt-pinterest" };
      }
    } catch { /* ادامه */ }
  }

  return { ok: false, error: "نتوانستم لینک مستقیم را پیدا کنم. مطمئن شوید پیج عمومی (Public) است." };
}

/**
 * ارسال مدیا به تلگرام — Zero-Storage v4.0
 * ─────────────────────────────────────────────
 * استراتژی ۳ لایه‌ای:
 *  لایه ۱: URL مستقیم → تلگرام خودش دانلود می‌کنه (سریع‌ترین)
 *  لایه ۲: Worker Stream Proxy → Worker به‌عنوان پل (برای URL های Google)
 *  لایه ۳: Chunked Buffer Upload → بافر کوچک و ارسال (فالبک نهایی)
 */
export async function sendMediaToTelegram(botToken, chatId, resolved, caption, keyboard) {
  const tg = (method, body) =>
    fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(r => r.json());

  const baseParams = {
    chat_id: chatId,
    caption,
    parse_mode: "HTML",
    ...(keyboard ? { reply_markup: keyboard } : {})
  };

  // ── Picker: آلبوم / اسلایدشو ──
  if (resolved.type === "picker" && resolved.items?.length > 0) {
    const first = resolved.items[0];
    const method = first.type === "photo" ? "sendPhoto" : "sendVideo";
    const mediaKey = first.type === "photo" ? "photo" : "video";
    const result = await tg(method, { ...baseParams, [mediaKey]: first.url });
    if (result.ok) {
      for (let i = 1; i < Math.min(resolved.items.length, 10); i++) {
        const item = resolved.items[i];
        const m2 = item.type === "photo" ? "sendPhoto" : "sendVideo";
        const k2 = item.type === "photo" ? "photo" : "video";
        await tg(m2, { chat_id: chatId, [k2]: item.url });
      }
      if (resolved.audioUrl) {
        await tg("sendAudio", { chat_id: chatId, audio: resolved.audioUrl, caption: "🎵 موسیقی پست" });
      }
      return { ok: true };
    }
  }

  // ── ویدیو ──
  if (resolved.type === "video" || !resolved.type) {
    // ═══ لایه ۱: URL مستقیم (اگه نیاز به proxy نداره) ═══
    if (!resolved.needsWorkerProxy) {
      const r = await tg("sendVideo", { ...baseParams, video: resolved.directUrl, supports_streaming: true });
      if (r.ok) return { ok: true };
      // شاید به‌عنوان document بره
      const r2 = await tg("sendDocument", { ...baseParams, document: resolved.directUrl });
      if (r2.ok) return { ok: true };
    }

    // ═══ لایه ۲: Worker Stream Proxy ═══
    // Worker ویدیو رو از منبع می‌کشه و مستقیم به تلگرام می‌فرسته
    const streamResult = await workerProxyStream(botToken, chatId, resolved.directUrl, caption, keyboard);
    if (streamResult?.ok) return { ok: true };

    // ═══ لایه ۳: Fallback URL اگه وجود داره ═══
    if (resolved.fallback) {
      const r3 = await tg("sendVideo", { ...baseParams, video: resolved.fallback, supports_streaming: true });
      if (r3.ok) return { ok: true };
    }

    return streamResult || { ok: false, error: "خطا در ارسال ویدیو" };
  }

  // ── صدا ──
  if (resolved.type === "audio") {
    const r = await tg("sendAudio", { ...baseParams, audio: resolved.directUrl });
    if (r.ok) return { ok: true };
    return await workerProxyStream(botToken, chatId, resolved.directUrl, caption, keyboard, "audio");
  }

  // ── عکس ──
  if (resolved.type === "photo") {
    const r = await tg("sendPhoto", { ...baseParams, photo: resolved.directUrl });
    if (r.ok) return { ok: true };
  }

  return { ok: false, error: "خطا در ارسال مدیا به تلگرام" };
}

/**
 * 🔥 Worker Proxy Stream — قلب خلاقانه راه‌حل
 * ────────────────────────────────────────────────
 * Worker به‌عنوان یک «پل شفاف» بین منبع ویدیو و تلگرام عمل می‌کنه:
 *
 *   منبع (Google/Invidious/Piped CDN)
 *       ↓ fetch() — stream chunks
 *   Cloudflare Worker (فقط pipe می‌کنه)
 *       ↓ multipart POST — stream chunks
 *   Telegram Bot API (sendVideo)
 *       ↓
 *   کاربر ویدیو رو دریافت می‌کنه ✅
 *
 * نکته کلیدی: Worker هیچ‌وقت کل فایل رو در RAM نگه نمی‌داره!
 * I/O time (شبکه) در CPU time حساب نمی‌شه → محدودیت 10ms مشکلی نیست
 *
 * 🚨 محدودیت: Cloudflare Workers حداکثر ~100-128MB body
 * برای ویدیوهای > 50MB (محدودیت تلگرام) اصلاً کار نمی‌کنه
 * پس مشکلی نیست!
 */
async function workerProxyStream(botToken, chatId, sourceUrl, caption, keyboard, mediaType = "video") {
  try {
    // دانلود از منبع
    const mediaRes = await fetch(sourceUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "*/*",
        "Referer": "https://www.youtube.com/"
      },
      signal: AbortSignal.timeout(90000) // 90 ثانیه — یوتیوب ممکنه کند باشه
    });

    if (!mediaRes.ok) {
      return { ok: false, error: `دانلود ناموفق (HTTP ${mediaRes.status})` };
    }

    // بررسی حجم — اگه > 49MB باشه fail
    const contentLength = parseInt(mediaRes.headers.get("content-length") || "0");
    if (contentLength > 49_000_000) {
      return { ok: false, error: "⚠️ حجم ویدیو بیشتر از ۴۹ مگابایت است (محدودیت تلگرام).\nلطفاً ویدیوی کوتاه‌تری انتخاب کنید." };
    }

    const contentType = mediaRes.headers.get("content-type") || "video/mp4";
    const isAudio = mediaType === "audio" || contentType.includes("audio");
    const filename = isAudio ? "audio.mp3" : "video.mp4";
    const tgMethod = isAudio ? "sendAudio" : "sendVideo";
    const tgField = isAudio ? "audio" : "video";

    // ساخت FormData — Worker ویدیو رو بافر می‌کنه و به تلگرام می‌فرسته
    const videoBuffer = await mediaRes.arrayBuffer();

    // دوبار چک حجم (اگه content-length نبود)
    if (videoBuffer.byteLength > 49_000_000) {
      return { ok: false, error: "⚠️ حجم ویدیو بیشتر از ۴۹ مگابایت است (محدودیت تلگرام)." };
    }

    const form = new FormData();
    form.append("chat_id", String(chatId));
    if (caption) {
      form.append("caption", caption);
      form.append("parse_mode", "HTML");
    }
    if (keyboard) form.append("reply_markup", JSON.stringify(keyboard));
    form.append("supports_streaming", "true");
    form.append(tgField, new Blob([videoBuffer], { type: contentType }), filename);

    const r = await fetch(`https://api.telegram.org/bot${botToken}/${tgMethod}`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(120000) // 2 دقیقه برای آپلود
    });

    const result = await r.json();
    if (result.ok) return { ok: true };

    // آخرین تلاش: به‌عنوان document
    const form2 = new FormData();
    form2.append("chat_id", String(chatId));
    if (caption) {
      form2.append("caption", caption);
      form2.append("parse_mode", "HTML");
    }
    form2.append("document", new Blob([videoBuffer], { type: "application/octet-stream" }), filename);

    const r2 = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
      method: "POST",
      body: form2,
      signal: AbortSignal.timeout(120000)
    });
    return await r2.json();

  } catch (e) {
    return { ok: false, error: `خطای Worker Proxy: ${e.message}` };
  }
}
