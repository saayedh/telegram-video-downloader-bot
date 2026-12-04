/**
 * Cloudflare Worker Entrypoint — SnapiVidBot + Admin Dashboard
 */

import { handleUpdate } from "./src/handler.js";
import { getDashboardSummary, saveSettings, getUsersMap } from "./src/stats.js";
import { renderDownloaderDashboard } from "./src/dashboard.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
}

function isAuthorized(request, url, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const key = request.headers.get("X-Admin-Key") || url.searchParams.get("key");
  return key === env.ADMIN_PASSWORD;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // ── پنل مدیریت وب ──
    if (path === "/" || path === "/dashboard") {
      return new Response(renderDownloaderDashboard(), {
        headers: { "Content-Type": "text/html; charset=utf-8" }
      });
    }

    // ── وضعیت سلامت ساده ──
    if (path === "/health") {
      return json({
        status: "✅ ربات دانلودر فعال است",
        bot: env.BOT_USERNAME || "SnapiVidBot",
        kv: !!env.KV
      });
    }

    // ── تنظیم خودکار Webhook ──
    if (path === "/setup-webhook") {
      if (!env.TELEGRAM_BOT_TOKEN) {
        return new Response("❌ TELEGRAM_BOT_TOKEN تنظیم نشده", { status: 500 });
      }
      const webhookUrl = `${url.origin}/webhook`;
      const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/setWebhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: webhookUrl,
          allowed_updates: ["message", "callback_query", "pre_checkout_query"],
          drop_pending_updates: true,
          secret_token: env.WEBHOOK_SECRET || undefined
        })
      });
      const data = await res.json();
      return json({ webhookUrl, telegram: data });
    }

    // ── دریافت آپدیت‌های تلگرام ──
    if (path === "/webhook" && request.method === "POST") {
      if (env.WEBHOOK_SECRET) {
        const incoming = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
        if (incoming !== env.WEBHOOK_SECRET) {
          return new Response("Unauthorized", { status: 403 });
        }
      }
      try {
        const update = await request.json();
        ctx.waitUntil(handleUpdate(update, env));
        return new Response("OK", { status: 200 });
      } catch (e) {
        return new Response(`Error: ${e.message}`, { status: 400 });
      }
    }

    // ── مسیرهای API پنل (محافظت‌شده با رمز عبور) ──
    if (path.startsWith("/api/")) {
      if (!isAuthorized(request, url, env)) {
        return json({ ok: false, error: env.ADMIN_PASSWORD ? "رمز عبور اشتباه است." : "ADMIN_PASSWORD تنظیم نشده است." }, 401);
      }

      try {
        if (path === "/api/auth") return json({ ok: true });

        if (path === "/api/stats") {
          const summary = await getDashboardSummary(env);
          return json({ ok: true, ...summary });
        }

        if (path === "/api/settings" && request.method === "POST") {
          const body = await request.json().catch(() => ({}));
          const updated = await saveSettings(env, body);
          return json({ ok: true, settings: updated });
        }

        if (path === "/api/broadcast" && request.method === "POST") {
          const body = await request.json().catch(() => ({}));
          const text = (body.text || "").trim();
          if (!text) return json({ ok: false, error: "متن پیام خالی است." }, 400);
          if (!env.TELEGRAM_BOT_TOKEN) return json({ ok: false, error: "توکن ربات تنظیم نشده." }, 500);

          const usersMap = await getUsersMap(env);
          const ids = Object.keys(usersMap);
          let sent = 0, failed = 0;

          // ارسال به صورت دسته‌ای (حداکثر ۱۰ تا همزمان برای سرعت و رعایت محدودیت تلگرام)
          for (let i = 0; i < ids.length; i += 10) {
            const chunk = ids.slice(i, i + 10);
            const results = await Promise.allSettled(
              chunk.map(chatId =>
                fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" })
                }).then(r => r.json())
              )
            );
            for (const r of results) {
              if (r.status === "fulfilled" && r.value?.ok) sent++;
              else failed++;
            }
          }
          return json({ ok: true, total: ids.length, sent, failed });
        }

        return json({ ok: false, error: "Not Found" }, 404);
      } catch (e) {
        return json({ ok: false, error: e.message }, 500);
      }
    }

    return new Response("Not Found", { status: 404 });
  }
};
