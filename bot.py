import os
import re
import asyncio
import logging
import glob
from telegram import Update
from telegram.constants import ParseMode
from telegram.ext import ApplicationBuilder, ContextTypes, CommandHandler, MessageHandler, filters
import yt_dlp
import imageio_ffmpeg

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s", level=logging.INFO
)

BOT_TOKEN = "9012179462:AAEHMxdVCsbBFd83h0odVRoKZ6Cpd8DdM28"
URL_REGEX = re.compile(r"https?://[^\s<>\"']+")
FFMPEG_PATH = imageio_ffmpeg.get_ffmpeg_exe()

async def start_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    msg = (
        "🚀 <b>به ربات Snapi Video Downloader خوش آمدید!</b>\n\n"
        "⚡️ مجهز به موتور اختصاصی <code>yt-dlp + FFmpeg</code> بدون قطعی\n\n"
        "📥 <b>پلتفرم‌های پشتیبانی‌شده:</b>\n"
        "• <b>اینستاگرام</b> (Reels، پست، استوری)\n"
        "• <b>یوتیوب</b> (Shorts و کلیپ‌های ویدیویی تا 720p)\n"
        "• <b>تیک‌تاک</b> (HD بدون واترمارک)\n"
        "• <b>توییتر / X</b>، پینترست، ساندکلود و بیش از ۱۰۰۰ سایت دیگر!\n\n"
        "💡 <b>فقط کافیست لینک پست یا ویدیو را اینجا بفرستید!</b>"
    )
    await update.message.reply_text(msg, parse_mode=ParseMode.HTML)

def do_download(url: str, output_template: str):
    ydl_opts = {
        "outtmpl": output_template,
        "ffmpeg_location": FFMPEG_PATH,
        "format": "bestvideo[height<=720]+bestaudio/best[height<=720]/best",
        "quiet": True,
        "no_warnings": True,
        "socket_timeout": 60,
        "max_filesize": 49 * 1024 * 1024,
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=True)
        return info

async def handle_message(update: Update, context: ContextTypes.DEFAULT_TYPE):
    text = update.message.text or ""
    match = URL_REGEX.search(text)
    if not match:
        await update.message.reply_text("🔗 لطفاً یک لینک معتبر از اینستاگرام، یوتیوب، تیک‌تاک یا توییتر بفرستید.")
        return

    url = match.group(0)
    wait_msg = await update.message.reply_text("⚡️ <i>در حال پردازش و استخراج ویدیو... لطفاً صبور باشید.</i>", parse_mode=ParseMode.HTML)

    loop = asyncio.get_running_loop()
    user_id = update.effective_user.id
    tmp_dir = os.path.join(os.getcwd(), "downloads")
    os.makedirs(tmp_dir, exist_ok=True)
    out_prefix = f"user_{user_id}_{update.message.message_id}"
    out_template = os.path.join(tmp_dir, f"{out_prefix}.%(ext)s")

    try:
        # دانلود غیرهمزمان برای جلوگیری از قفل شدن رویدادها
        info = await loop.run_in_executor(None, do_download, url, out_template)

        # پیدا کردن فایل خروجی
        pattern = os.path.join(tmp_dir, f"{out_prefix}.*")
        found = glob.glob(pattern)
        if not found:
            raise Exception("فایل ویدیو روی سرور یافت نشد.")

        file_path = found[0]
        title = info.get("title", "ویدیو")
        caption = f"✅ <b>{title[:100]}</b>\n\n🤖 دانلود شده توسط @SnapiVidBot"

        await wait_msg.delete()

        with open(file_path, "rb") as f:
            await update.message.reply_video(
                video=f,
                caption=caption,
                parse_mode=ParseMode.HTML,
                supports_streaming=True,
                read_timeout=120,
                write_timeout=120
            )

        # پاک کردن فایل بعد از ارسال
        try:
            os.remove(file_path)
        except Exception:
            pass

    except Exception as e:
        err_str = str(e)
        if "max_filesize" in err_str.lower() or "too large" in err_str.lower():
            err_msg = "❌ حجم این ویدیو بیشتر از سقف مجاز تلگرام (۵۰ مگابایت) است."
        else:
            err_msg = f"❌ خطا در دانلود: {err_str[:250]}"
        try:
            await wait_msg.edit_text(err_msg)
        except Exception:
            await update.message.reply_text(err_msg)

def main():
    # تنظیم تایم‌اوت‌های شبکه برای تلگرام
    app = (
        ApplicationBuilder()
        .token(BOT_TOKEN)
        .connect_timeout(30.0)
        .read_timeout(60.0)
        .write_timeout(60.0)
        .pool_timeout(30.0)
        .build()
    )
    app.add_handler(CommandHandler("start", start_command))
    app.add_handler(CommandHandler("help", start_command))
    app.add_handler(MessageHandler(filters.TEXT & (~filters.COMMAND), handle_message))

    print("SnapiVidBot is running successfully with FFmpeg...")
    app.run_polling()

if __name__ == "__main__":
    main()
