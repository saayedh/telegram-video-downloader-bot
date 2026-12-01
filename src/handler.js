/**
 * پردازش اصلی آپدیت‌های تلگرام — نسخه پیشرفته دوزبانه (فارسی / English)
 */

import { extractSocialUrl, resolveMedia, sendMediaToTelegram } from "./resolver.js";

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
      "🚀 <b>ربات دانلودر هوشمند | SnapiVidBot</b>",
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
      "💡 <b>کافیست لینک را بفرستید تا دانلود شود!</b>"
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
      "🚀 <b>Smart Video Downloader | SnapiVidBot</b>",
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
    [{ text: t.langBtn, callback_data: `lang_${nextLang}` }],
    [{ text: t.vipBtn, callback_data: `buy_vip_${lang}` }]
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
    await tg(token, "answerCallbackQuery", { callback_query_id: cb.id });

    if (cb.data === "lang_fa" || cb.data === "lang_en") {
      const lang = cb.data === "lang_en" ? "en" : "fa";
      await sendWelcome(token, chatId, env, lang, cb.message?.message_id);
      return;
    }

    if (cb.data?.startsWith("buy_vip")) {
      const isEn = cb.data.endsWith("_en");
      await tg(token, "sendInvoice", {
        chat_id: chatId,
        title: isEn ? "💎 VIP Subscription" : "💎 اشتراک VIP ربات دانلودر",
        description: isEn
          ? "Unlimited downloads, no ads, no channel join required!"
          : "دانلود بدون محدودیت، بدون تبلیغ، بدون نیاز به عضویت در کانال!",
        payload: `vip_${chatId}_${Date.now()}`,
        currency: "XTR",
        prices: [{ label: "VIP", amount: Number(env.VIP_STARS_PRICE || 50) }]
      });
    } else if (cb.data === "check_joined") {
      const lang = detectLang(cb.from);
      const t = TEXTS[lang];
      const joined = await checkMembership(token, cb.from.id, env.SPONSOR_CHANNEL);
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: joined ? t.joinedOk : t.joinedFail
      });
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

  // ── چک عضویت اسپانسر ──
  if (env.SPONSOR_CHANNEL) {
    const joined = await checkMembership(token, userId, env.SPONSOR_CHANNEL);
    if (!joined) {
      const ch = env.SPONSOR_CHANNEL.replace(/^@/, "");
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: t.needJoin(ch),
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [{ text: t.channelBtn, url: `https://t.me/${ch}` }],
            [{ text: "✅ Joined / عضو شدم", callback_data: "check_joined" }],
            [{ text: t.vipBtn, callback_data: `buy_vip_${lang}` }]
          ]
        }
      });
      return;
    }
  }

  // ── پیام «در حال پردازش» ──
  const waitMsg = await tg(token, "sendMessage", {
    chat_id: chatId,
    text: t.processing,
    parse_mode: "HTML",
    reply_to_message_id: msg.message_id
  });

  // ── حل لینک و ارسال مدیا ──
  const resolved = audioOnly ? { ok: false, error: "MP3 mode" } : await resolveMedia(socialUrl, env);

  if (!resolved.ok) {
    if (env.GH_PAT) {
      await tg(token, "editMessageText", {
        chat_id: chatId,
        message_id: waitMsg.result?.message_id,
        text: t.backupDownload,
        parse_mode: "HTML"
      });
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
            message_id: waitMsg.result?.message_id || "",
            audio_only: audioOnly ? "true" : "false"
          }
        })
      });
      if (ghRes.ok || ghRes.status === 204) return;
    }

    await tg(token, "editMessageText", {
      chat_id: chatId,
      message_id: waitMsg.result?.message_id,
      text: `${t.errorPrefix}\n${resolved.error}`,
      parse_mode: "HTML"
    });
    return;
  }

  if (waitMsg.result?.message_id) {
    await tg(token, "deleteMessage", {
      chat_id: chatId,
      message_id: waitMsg.result.message_id
    }).catch(() => {});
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
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: `${t.errorPrefix} ${sendResult?.error || "Unknown"}`,
      parse_mode: "HTML"
    });
  }
}
