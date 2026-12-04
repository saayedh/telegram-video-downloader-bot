/**
 * پردازش اصلی آپدیت‌های تلگرام — نسخه پیشرفته دوزبانه (فارسی / English)
 */

import { extractSocialUrl, resolveMedia, sendMediaToTelegram } from "./resolver.js";
import { trackUser, trackDownload, getSettings } from "./stats.js";

/** ارسال درخواست به Bot API */
async function tg(botToken, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return res.json();
}

const TEXTS = {
  fa: {
    welcome: [
      "👋 <b>خوش اومدی به SnapiVidBot!</b>",
      "",
      "🎉 <b>این ربات ۱۰۰٪ رایگانه!</b> بدون نیاز به خرید اشتراک، هر چقدر می‌خوای سریع و راحت دانلود کن.",
      "",
      "📥 <b>پلتفرم‌های پشتیبانی‌شده:</b>",
      "• <b>اینستاگرام</b> — Reels، پست، استوری",
      "• <b>یوتیوب</b> — ویدیو و Shorts",
      "• <b>تیک‌تاک</b> — بدون واترمارک",
      "• <b>توییتر/X</b>، پینترست، Reddit، فیسبوک، SoundCloud",
      "",
      "🎧 <b>دانلود فقط صدا (MP3):</b>",
      "<code>/mp3 لینک_ویدیو</code>",
      "",
      "💡 <b>کافیست لینک رو بفرستی تا دانلود بشه!</b>"
    ].join("\n"),
    invalidLink: "🔗 لطفاً یک لینک معتبر از اینستاگرام، یوتیوب، تیک‌تاک یا سایر پلتفرم‌ها ارسال کنید.\n\n🎧 برای دریافت فایل صوتی بنویسید:\n<code>/mp3 لینک</code>",
    processing: "⚡️ <i>در حال پردازش لینک...</i>",
    backupDownload: "⏳ <i>در حال دانلود از سرور پشتیبان (حدود ۱۵ تا ۲۵ ثانیه)...</i>",
    status: "✅ ربات آنلاین است و آماده دانلود!\n\nلینک ویدیو را بفرستید.",
    needJoin: (ch) => `🔒 <b>برای استفاده رایگان، ابتدا در کانال ما عضو شو:</b>\n\n👉 @${ch}\n\nبعد از عضویت روی «✅ عضو شدم» بزن:`,
    joinedOk: "✅ عضویت تایید شد! حالا لینک ویدیو رو بفرست.",
    joinedFail: "❌ هنوز عضو نشدی. لطفاً اول عضو کانال شو.",
    errorPrefix: "❌ <b>خطا:</b>",
    vipBtn: "⭐️ خرید VIP (بدون تبلیغ)",
    channelBtn: "📢 کانال ما",
    newDownloadBtn: "📥 دانلود جدید",
    langBtn: "🇺🇸 English"
  },
  en: {
    welcome: [
      "👋 <b>Welcome to SnapiVidBot!</b>",
      "",
      "🎉 <b>100% Free!</b> No subscription needed — download as much as you want fast & easily.",
      "",
      "📥 <b>Supported Platforms:</b>",
      "• <b>Instagram</b> — Reels, Posts, Stories",
      "• <b>YouTube</b> — Videos & Shorts",
      "• <b>TikTok</b> — No Watermark",
      "• <b>Twitter/X</b>, Pinterest, Reddit, Facebook, SoundCloud",
      "",
      "🎧 <b>Audio Only (MP3):</b>",
      "<code>/mp3 video_link</code>",
      "",
      "💡 <b>Just send any link to start downloading!</b>"
    ].join("\n"),
    invalidLink: "🔗 Please send a valid link from Instagram, YouTube, TikTok, or other supported platforms.\n\n🎧 For audio only, use:\n<code>/mp3 link</code>",
    processing: "⚡️ <i>Processing your link...</i>",
    backupDownload: "⏳ <i>Downloading from backup server (~15–25s)...</i>",
    status: "✅ Bot is online and ready!\n\nSend any video link.",
    needJoin: (ch) => `🔒 <b>Please join our channel first to use the bot for free:</b>\n\n👉 @${ch}\n\nThen tap «✅ Joined»:`,
    joinedOk: "✅ Verified! Now send your video link.",
    joinedFail: "❌ You haven't joined yet. Please join the channel first.",
    errorPrefix: "❌ <b>Error:</b>",
    vipBtn: "⭐️ Buy VIP (Ad-Free)",
    channelBtn: "📢 Our Channel",
    newDownloadBtn: "📥 New Download",
    langBtn: "🇮🇷 فارسی"
  }
};

/** تشخیص زبان پیش‌فرض کاربر از روی language_code تلگرام */
function detectLang(user) {
  const code = (user?.language_code || "").toLowerCase();
  return code.startsWith("fa") ? "fa" : "en";
}

/** ارسال منوی اصلی */
async function sendWelcome(botToken, chatId, env, lang = "fa", editMessageId = null) {
  const t = TEXTS[lang] || TEXTS.fa;
  const nextLang = lang === "fa" ? "en" : "fa";

  const buttons = [
    [{ text: t.langBtn, callback_data: `lang_${nextLang}` }]
  ];

  if (env.CHANNEL_USERNAME) {
    buttons.push([{
      text: t.channelBtn,
      url: `https://t.me/${env.CHANNEL_USERNAME.replace("@", "")}`
    }]);
  }

  const payload = {
    chat_id: chatId,
    text: t.welcome,
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: buttons }
  };

  if (editMessageId) {
    await tg(botToken, "editMessageText", { ...payload, message_id: editMessageId });
  } else {
    await tg(botToken, "sendMessage", payload);
  }
}

/** چک عضویت در کانال اسپانسر */
async function checkMembership(botToken, userId, channel) {
  if (!channel) return true;
  try {
    const res = await tg(botToken, "getChatMember", {
      chat_id: channel.startsWith("@") ? channel : `@${channel}`,
      user_id: userId
    });
    if (!res.ok) return true;
    return ["creator", "administrator", "member", "restricted"].includes(res.result?.status);
  } catch {
    return true;
  }
}

/**
 * اجرای دانلود پس از انتخاب کیفیت یا فرمت (best | 720 | 480 | mp3)
 */
async function executeDownload(token, chatId, user, socialUrl, quality, waitMsgId, env, lang) {
  const t = TEXTS[lang] || TEXTS.fa;
  const audioOnly = quality === "mp3";
  const isYt = /youtube\.com|youtu\.be/i.test(socialUrl);

  // برای MP3، یوتیوب، یا کیفیت‌های مشخص (720/480) مستقیم از GitHub Actions (yt-dlp + ffmpeg) استفاده می‌کنیم
  const useGithubDirect = env.GH_PAT && (audioOnly || isYt || quality === "720" || quality === "480");
  const resolved = useGithubDirect
    ? { ok: false, error: "via GitHub Actions" }
    : await resolveMedia(socialUrl, env);

  const dispatchToGithub = async () => {
    if (!env.GH_PAT) return false;
    const statusText = audioOnly
      ? (lang === "en" ? "🎧 <i>Converting video to MP3 (~15–25s)...</i>" : "🎧 <i>در حال تبدیل ویدیو به فایل صوتی MP3 (حدود ۱۵ تا ۲۵ ثانیه)...</i>")
      : t.backupDownload;

    if (waitMsgId) {
      await tg(token, "editMessageText", {
        chat_id: chatId,
        message_id: waitMsgId,
        text: statusText,
        parse_mode: "HTML"
      }).catch(() => {});
    }
    const ghRes = await fetch("https://api.github.com/repos/saayedh/telegram-video-downloader-bot/dispatches", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.GH_PAT}`,
        "Accept": "application/vnd.github+json",
        "User-Agent": "SnapiVidBot-Worker"
      },
      body: JSON.stringify({
        event_type: "download",
        client_payload: {
          url: socialUrl,
          chat_id: chatId,
          message_id: waitMsgId || "",
          audio_only: audioOnly ? "true" : "false",
          quality: quality || "best"
        }
      })
    });
    if (ghRes.ok || ghRes.status === 204) {
      await trackDownload(env, { user, url: socialUrl, ok: true, via: "github", audioOnly }).catch(() => {});
      return true;
    }
    return false;
  };

  if (!resolved.ok) {
    if (await dispatchToGithub()) return;

    await trackDownload(env, { user, url: socialUrl, ok: false, via: "cloudflare", audioOnly, error: resolved.error }).catch(() => {});
    if (waitMsgId) {
      await tg(token, "editMessageText", {
        chat_id: chatId,
        message_id: waitMsgId,
        text: `${t.errorPrefix}\n${resolved.error}`,
        parse_mode: "HTML"
      });
    }
    return;
  }

  const botUsername = env.BOT_USERNAME ? `@${env.BOT_USERNAME.replace(/^@/, "")}` : "SnapiVidBot";
  const caption = lang === "en"
    ? `✅ <b>Downloaded via ${botUsername}</b>`
    : `✅ <b>دانلود شده با ${botUsername}</b>`;
  const keyboard = {
    inline_keyboard: [[
      { text: t.newDownloadBtn, url: `https://t.me/${(env.BOT_USERNAME || "").replace(/^@/, "")}` }
    ]]
  };

  const sendResult = await sendMediaToTelegram(token, chatId, resolved, caption, keyboard);

  if (!sendResult?.ok) {
    if (await dispatchToGithub()) return;

    await trackDownload(env, {
      user,
      url: socialUrl,
      ok: false,
      via: "cloudflare",
      audioOnly,
      error: sendResult?.error || "Unknown"
    }).catch(() => {});

    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: `${t.errorPrefix} ${sendResult?.error || "Unknown"}`,
      parse_mode: "HTML"
    });
    return;
  }

  if (waitMsgId) {
    await tg(token, "deleteMessage", {
      chat_id: chatId,
      message_id: waitMsgId
    }).catch(() => {});
  }

  await trackDownload(env, {
    user,
    url: socialUrl,
    ok: true,
    via: "cloudflare",
    audioOnly
  }).catch(() => {});
}

/**
 * پردازش اصلی هر آپدیت تلگرام
 */
export async function handleUpdate(update, env) {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token) return;

  // ── PreCheckoutQuery (تایید پرداخت Stars) ──
  if (update.pre_checkout_query) {
    await tg(token, "answerPreCheckoutQuery", {
      pre_checkout_query_id: update.pre_checkout_query.id,
      ok: true
    });
    return;
  }

  // ── Callback Query (دکمه‌های inline) ──
  if (update.callback_query) {
    const cb = update.callback_query;
    const chatId = cb.message?.chat?.id;
    const lang = detectLang(cb.from);
    const t = TEXTS[lang];
    await tg(token, "answerCallbackQuery", { callback_query_id: cb.id });

    if (cb.data === "lang_fa" || cb.data === "lang_en") {
      const nextLang = cb.data === "lang_en" ? "en" : "fa";
      await sendWelcome(token, chatId, env, nextLang, cb.message?.message_id);
      return;
    }

    if (cb.data === "check_joined") {
      const settings = await getSettings(env).catch(() => ({ sponsorChannel: env.SPONSOR_CHANNEL || "" }));
      const joined = await checkMembership(token, cb.from.id, settings.sponsorChannel);
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: joined ? t.joinedOk : t.joinedFail
      });
      return;
    }

    // ── انتخاب کیفیت یا تبدیل به MP3 ──
    if (cb.data?.startsWith("dl:")) {
      const quality = cb.data.slice(3); // best | 720 | 480 | mp3
      const origText = cb.message?.reply_to_message?.text || "";
      const socialUrl = extractSocialUrl(origText);
      if (!socialUrl) {
        await tg(token, "editMessageText", {
          chat_id: chatId,
          message_id: cb.message?.message_id,
          text: lang === "en" ? "❌ Link expired. Please send the link again." : "❌ لینک پیدا نشد. لطفاً لینک را دوباره بفرستید."
        });
        return;
      }

      // چک مجدد عضویت اسپانسر
      const settings = await getSettings(env).catch(() => ({ sponsorChannel: env.SPONSOR_CHANNEL || "" }));
      if (settings.sponsorChannel) {
        const joined = await checkMembership(token, cb.from.id, settings.sponsorChannel);
        if (!joined) {
          const ch = settings.sponsorChannel.replace(/^@/, "");
          await tg(token, "editMessageText", {
            chat_id: chatId,
            message_id: cb.message?.message_id,
            text: t.needJoin(ch),
            parse_mode: "HTML",
            reply_markup: {
              inline_keyboard: [
                [{ text: t.channelBtn, url: `https://t.me/${ch}` }],
                [{ text: "✅ Joined / عضو شدم", callback_data: "check_joined" }]
              ]
            }
          });
          return;
        }
      }

      await tg(token, "editMessageText", {
        chat_id: chatId,
        message_id: cb.message?.message_id,
        text: t.processing,
        parse_mode: "HTML"
      }).catch(() => {});

      await executeDownload(token, chatId, cb.from, socialUrl, quality, cb.message?.message_id, env, lang);
      return;
    }
    return;
  }

  const msg = update.message;
  if (!msg?.chat) return;

  const chatId = msg.chat.id;
  const userId = msg.from?.id;
  const text = (msg.text || "").trim();
  const lang = detectLang(msg.from);
  const t = TEXTS[lang];

  // ── ثبت آمار کاربر و دریافت تنظیمات زنده از KV ──
  await trackUser(env, msg.from).catch(() => {});
  const settings = await getSettings(env).catch(() => ({ sponsorChannel: env.SPONSOR_CHANNEL || "", maintenance: false }));

  if (settings.maintenance && !text.startsWith("/status")) {
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: settings.maintenanceMsg || "🛠 ربات موقتاً در حال بروزرسانی است."
    });
    return;
  }

  // ── پرداخت موفق Stars ──
  if (msg.successful_payment) {
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: lang === "en"
        ? "🎉 <b>Payment Successful!</b>\nYour VIP subscription is now active."
        : "🎉 <b>پرداخت موفق!</b>\nاشتراک VIP شما فعال شد. از این به بعد بدون محدودیت دانلود کن!",
      parse_mode: "HTML"
    });
    return;
  }

  // ── /start یا /help ──
  if (text.startsWith("/start") || text === "/help") {
    await sendWelcome(token, chatId, env, lang);
    return;
  }

  // ── /lang ──
  if (text === "/lang") {
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: "🌐 Choose your language / زبان خود را انتخاب کنید:",
      reply_markup: {
        inline_keyboard: [[
          { text: "🇮🇷 فارسی", callback_data: "lang_fa" },
          { text: "🇺🇸 English", callback_data: "lang_en" }
        ]]
      }
    });
    return;
  }

  // ── /status ──
  if (text === "/status") {
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: t.status
    });
    return;
  }

  // ── تشخیص حالت فقط صدا (/mp3) ──
  const audioOnly = text.toLowerCase().startsWith("/mp3");

  // ── استخراج لینک از متن ──
  const socialUrl = extractSocialUrl(text);
  if (!socialUrl) {
    if (text && !text.startsWith("/")) {
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: t.invalidLink,
        parse_mode: "HTML",
        reply_to_message_id: msg.message_id
      });
    }
    return;
  }

  // ── چک عضویت اسپانسر (تنظیم زنده از پنل) ──
  const activeSponsor = settings.sponsorChannel;
  if (activeSponsor) {
    const joined = await checkMembership(token, userId, activeSponsor);
    if (!joined) {
      const ch = activeSponsor.replace(/^@/, "");
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: t.needJoin(ch),
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [{ text: t.channelBtn, url: `https://t.me/${ch}` }],
            [{ text: "✅ Joined / عضو شدم", callback_data: "check_joined" }]
          ]
        }
      });
      return;
    }
  }

  // ── اگر دستور /mp3 بود مستقیم تبدیل به MP3 کن ──
  if (audioOnly) {
    const waitMsg = await tg(token, "sendMessage", {
      chat_id: chatId,
      text: t.processing,
      parse_mode: "HTML",
      reply_to_message_id: msg.message_id
    });
    await executeDownload(token, chatId, msg.from, socialUrl, "mp3", waitMsg.result?.message_id, env, lang);
    return;
  }

  // ── نمایش منوی انتخاب کیفیت و تبدیل به MP3 ──
  const chooseText = lang === "en"
    ? "🎬 <b>Choose format & quality:</b>\nSelect video quality or convert to MP3 audio:"
    : "🎬 <b>فرمت و کیفیت مورد نظرت رو انتخاب کن:</b>\nمی‌تونی ویدیو رو با کیفیت دلخواه دانلود کنی یا تبدیل به فایل صوتی <b>MP3</b> کنی 👇";

  const chooseKeyboard = {
    inline_keyboard: [
      [
        { text: lang === "en" ? "🎬 Best Quality (HD)" : "🎬 بهترین کیفیت (HD)", callback_data: "dl:best" }
      ],
      [
        { text: lang === "en" ? "📹 Medium (720p)" : "📹 کیفیت متوسط (720p)", callback_data: "dl:720" },
        { text: lang === "en" ? "📱 Compact (480p)" : "📱 کم‌حجم (480p)", callback_data: "dl:480" }
      ],
      [
        { text: lang === "en" ? "🎧 Convert to Audio (MP3)" : "🎧 تبدیل به فایل صوتی (MP3)", callback_data: "dl:mp3" }
      ]
    ]
  };

  await tg(token, "sendMessage", {
    chat_id: chatId,
    text: chooseText,
    parse_mode: "HTML",
    reply_to_message_id: msg.message_id,
    reply_markup: chooseKeyboard
  });
}
