/**
 * پردازش اصلی آپدیت‌های تلگرام
 * این فایل هم روی Cloudflare Workers و هم روی Telegram Serverless کار می‌کنه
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

/** پاسخ /start */
async function sendWelcome(botToken, chatId, env) {
  const lines = [
    "🚀 <b>ربات دانلودر پرسرعت | Zero-Storage</b>",
    "",
    "📥 <b>پلتفرم‌های پشتیبانی‌شده:</b>",
    "• <b>اینستاگرام</b> — Reels، پست، استوری، آلبوم",
    "• <b>تیک‌تاک</b> — ویدیو HD بدون واترمارک + اسلایدشو",
    "• <b>یوتیوب</b> — Shorts و ویدیوهای کوتاه",
    "• <b>توییتر/X</b>، پینترست، SoundCloud، Reddit",
    "• <b>فیسبوک</b>، Vimeo، Dailymotion",
    "",
    "💡 <b>فقط لینک پست رو بفرست تا در کمتر از ۵ ثانیه دریافت کنی!</b>",
    "",
    "⚡️ هیچ فایلی روی سرور ذخیره نمی‌شه — ۱۰۰٪ حریم‌خصوصی"
  ];

  const buttons = [[
    { text: "⭐️ خرید VIP (بدون تبلیغ) با Stars", callback_data: "buy_vip" }
  ]];

  if (env.CHANNEL_USERNAME) {
    buttons.push([{
      text: "📢 کانال ما رو دنبال کن",
      url: `https://t.me/${env.CHANNEL_USERNAME.replace("@", "")}`
    }]);
  }

  await tg(botToken, "sendMessage", {
    chat_id: chatId,
    text: lines.join("\n"),
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: buttons }
  });
}

/** چک عضویت در کانال اسپانسر */
async function checkMembership(botToken, userId, channel) {
  if (!channel) return true;
  try {
    const res = await tg(botToken, "getChatMember", {
      chat_id: channel.startsWith("@") ? channel : `@${channel}`,
      user_id: userId
    });
    if (!res.ok) return true; // اگر خطا داد، اجازه عبور بده
    return ["creator", "administrator", "member", "restricted"].includes(res.result?.status);
  } catch {
    return true; // در صورت خطا اجازه عبور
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

    if (cb.data === "buy_vip") {
      await tg(token, "sendInvoice", {
        chat_id: chatId,
        title: "💎 اشتراک VIP ربات دانلودر",
        description: "دانلود بدون محدودیت، بدون تبلیغ، بدون نیاز به عضویت در کانال — برای همیشه!",
        payload: `vip_${chatId}_${Date.now()}`,
        currency: "XTR",
        prices: [{ label: "اشتراک VIP", amount: Number(env.VIP_STARS_PRICE || 50) }]
      });
    } else if (cb.data === "check_joined") {
      const joined = await checkMembership(token, cb.from.id, env.SPONSOR_CHANNEL);
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: joined
          ? "✅ عضویت تایید شد! حالا لینک ویدیو رو بفرست."
          : "❌ هنوز عضو نشدی. لطفاً اول عضو کانال شو."
      });
    }
    return;
  }

  const msg = update.message;
  if (!msg?.chat) return;

  const chatId = msg.chat.id;
  const userId = msg.from?.id;
  const text = (msg.text || "").trim();

  // ── پرداخت موفق Stars ──
  if (msg.successful_payment) {
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: "🎉 <b>پرداخت موفق!</b>\nاشتراک VIP شما فعال شد. از این به بعد بدون محدودیت دانلود کن!",
      parse_mode: "HTML"
    });
    return;
  }

  // ── /start یا /help ──
  if (text.startsWith("/start") || text === "/help") {
    await sendWelcome(token, chatId, env);
    return;
  }

  // ── /status ──
  if (text === "/status") {
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: "✅ ربات فعال است و آماده دانلود!\n\nلینک ویدیو را بفرستید.",
    });
    return;
  }

  // ── استخراج لینک از متن ──
  const socialUrl = extractSocialUrl(text);
  if (!socialUrl) {
    // اگر پیام عادی (بدون لینک) بود، راهنما بده
    if (text && !text.startsWith("/")) {
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: "🔗 لطفاً یک لینک معتبر از اینستاگرام، تیک‌تاک، یوتیوب یا دیگر پلتفرم‌ها ارسال کنید.",
        reply_to_message_id: msg.message_id
      });
    }
    return;
  }

  // ── چک عضویت اسپانسر (اگر تنظیم شده) ──
  if (env.SPONSOR_CHANNEL) {
    const joined = await checkMembership(token, userId, env.SPONSOR_CHANNEL);
    if (!joined) {
      const ch = env.SPONSOR_CHANNEL.replace(/^@/, "");
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: `🔒 <b>برای استفاده رایگان، ابتدا در کانال ما عضو شو:</b>\n\n👉 @${ch}\n\nبعد از عضویت روی «✅ عضو شدم» بزن:`,
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [{ text: "📢 عضویت در کانال", url: `https://t.me/${ch}` }],
            [{ text: "✅ عضو شدم", callback_data: "check_joined" }],
            [{ text: "⭐️ خرید VIP (بدون تبلیغ)", callback_data: "buy_vip" }]
          ]
        }
      });
      return;
    }
  }

  // ── پیام «در حال پردازش» ──
  const waitMsg = await tg(token, "sendMessage", {
    chat_id: chatId,
    text: "⚡️ <i>در حال استخراج لینک مستقیم...</i>",
    parse_mode: "HTML",
    reply_to_message_id: msg.message_id
  });

  // ── حل لینک و ارسال مدیا ──
  const resolved = await resolveMedia(socialUrl, env);

  if (!resolved.ok) {
    // اگر روی Cloudflare نشد و GH_PAT تنظیم شده بود، بفرست به GitHub Actions
    if (env.GH_PAT) {
      await tg(token, "editMessageText", {
        chat_id: chatId,
        message_id: waitMsg.result?.message_id,
        text: "⏳ <i>در حال دانلود از سرور پشتیبان (حدود ۲۰ تا ۳۰ ثانیه زمان می‌برد)...</i>",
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
            message_id: waitMsg.result?.message_id || ""
          }
        })
      });
      if (ghRes.ok || ghRes.status === 204) return;
    }

    await tg(token, "editMessageText", {
      chat_id: chatId,
      message_id: waitMsg.result?.message_id,
      text: `❌ <b>خطا:</b>\n${resolved.error}\n\n⚠️ مطمئن شو پیج <b>عمومی (Public)</b> است.`,
      parse_mode: "HTML"
    });
    return;
  }

  // ── حذف پیام «در حال پردازش» ──
  if (waitMsg.result?.message_id) {
    await tg(token, "deleteMessage", {
      chat_id: chatId,
      message_id: waitMsg.result.message_id
    }).catch(() => {});
  }

  // ── ساخت caption و keyboard ──
  const botUsername = env.BOT_USERNAME ? `@${env.BOT_USERNAME.replace(/^@/, "")}` : "ربات دانلودر";
  const caption = `✅ <b>دانلود شده با ${botUsername}</b>`;
  const keyboard = {
    inline_keyboard: [[
      { text: "📥 دانلود ویدیو جدید", url: `https://t.me/${(env.BOT_USERNAME || "").replace(/^@/, "")}` }
    ]]
  };

  // ── ارسال مدیا ──
  const sendResult = await sendMediaToTelegram(token, chatId, resolved, caption, keyboard);

  if (!sendResult?.ok) {
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: `❌ خطا در ارسال فایل. لطفاً مجدداً امتحان کنید.\n\nخطا: ${sendResult?.error || "نامشخص"}`,
    });
  }
}
