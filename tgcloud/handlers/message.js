import { api } from 'sdk';
import { extractSocialUrl, resolveMedia } from '../lib/resolver.js';

export default async function (message, ctx) {
  const chatId = message.chat.id;
  const text = (message.text || '').trim();

  // دستور /start یا /help
  if (text.startsWith('/start') || text === '/help') {
    const welcome = [
      '🚀 <b>به ربات Zapi Downloader خوش آمدید!</b>',
      '<i>میزبانی شده روی سرورلس رسمی تلگرام (Telegram Cloud)</i>',
      '',
      '📥 <b>پلتفرم‌های پشتیبانی‌شده:</b>',
      '• اینستاگرام (Reels، پست، استوری)',
      '• تیک‌تاک (HD بدون واترمارک)',
      '• یوتیوب (Shorts و کلیپ‌ها)',
      '• توییتر/X، پینترست، ساندکلود و فیسبوک',
      '',
      '💡 <b>کافیست لینک پست را ارسال کنید تا در چند ثانیه تحویل بگیرید!</b>',
      '⚡️ ۱۰۰٪ رایگان و پرسرعت'
    ].join('\n');

    await api.sendMessage({
      chat_id: chatId,
      text: welcome,
      parse_mode: 'HTML'
    });
    return;
  }

  // بررسی لینک
  const socialUrl = extractSocialUrl(text);
  if (!socialUrl) {
    if (text && !text.startsWith('/')) {
      await api.sendMessage({
        chat_id: chatId,
        text: '🔗 لطفاً یک لینک معتبر از <b>اینستاگرام، تیک‌تاک، یوتیوب، توییتر یا پینترست</b> ارسال کنید.',
        parse_mode: 'HTML',
        reply_to_message_id: message.message_id
      });
    }
    return;
  }

  // ارسال وضعیت در حال استخراج
  const waitMsg = await api.sendMessage({
    chat_id: chatId,
    text: '⚡️ <i>در حال استخراج لینک مستقیم و پردازش در سرورلس تلگرام...</i>',
    parse_mode: 'HTML',
    reply_to_message_id: message.message_id
  });

  try {
    const resolved = await resolveMedia(socialUrl);

    if (!resolved.ok) {
      await api.editMessageText({
        chat_id: chatId,
        message_id: waitMsg.message_id,
        text: `❌ <b>خطا:</b>\n${resolved.error || 'استخراج مدیا ناموفق بود.'}\n\nلطفاً مطمئن شوید پیج یا پست عمومی (Public) است.`,
        parse_mode: 'HTML'
      });
      return;
    }

    // حذف پیام انتظار
    try {
      await api.deleteMessage({
        chat_id: chatId,
        message_id: waitMsg.message_id
      });
    } catch (_) {}

    const caption = '✅ <b>دانلود شده توسط @ZapiSaveBot</b>\n⚡️ سرورلس تلگرام (رایگان و بدون محدودیت)';

    // ارسال ویدیو یا صدا یا عکس
    if (resolved.type === 'video' || !resolved.type) {
      try {
        await api.sendVideo({
          chat_id: chatId,
          video: resolved.directUrl,
          caption: caption,
          parse_mode: 'HTML',
          supports_streaming: true
        });
        return;
      } catch (err) {
        // فال‌بک ارسال به صورت داکیومنت
        await api.sendDocument({
          chat_id: chatId,
          document: resolved.directUrl,
          caption: caption,
          parse_mode: 'HTML'
        });
        return;
      }
    } else if (resolved.type === 'photo') {
      await api.sendPhoto({
        chat_id: chatId,
        photo: resolved.directUrl,
        caption: caption,
        parse_mode: 'HTML'
      });
      return;
    } else if (resolved.type === 'audio') {
      await api.sendAudio({
        chat_id: chatId,
        audio: resolved.directUrl,
        caption: caption,
        parse_mode: 'HTML'
      });
      return;
    } else if (resolved.type === 'picker' && resolved.items && resolved.items.length > 0) {
      // آلبوم
      for (let i = 0; i < Math.min(resolved.items.length, 10); i++) {
        const item = resolved.items[i];
        if (item.type === 'photo') {
          await api.sendPhoto({
            chat_id: chatId,
            photo: item.url,
            caption: i === 0 ? caption : undefined,
            parse_mode: 'HTML'
          });
        } else {
          await api.sendVideo({
            chat_id: chatId,
            video: item.url,
            caption: i === 0 ? caption : undefined,
            parse_mode: 'HTML'
          });
        }
      }
      return;
    }
  } catch (error) {
    await api.sendMessage({
      chat_id: chatId,
      text: `❌ خطای پیش‌بینی نشده: ${error.message}`,
      reply_to_message_id: message.message_id
    });
  }
}
