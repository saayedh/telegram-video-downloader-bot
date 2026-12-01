/**
 * Cloudflare Worker Entrypoint
 * ----------------------------
 * اجرا روی Cloudflare Workers Edge Network (100K req/day رایگان)
 * آدرس Webhook: https://<worker-name>.<account>.workers.dev/webhook
 */

import { handleUpdate } from "./src/handler.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // ── صفحه اصلی: نمایش وضعیت ──
    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response(JSON.stringify({
        status: "✅ ربات دانلودر فعال است",
        bot: env.BOT_USERNAME || "نامشخص",
        platform: "Cloudflare Workers",
        storage: "Zero-Storage (CDN Direct)",
        endpoints: { webhook: "/webhook", setup: "/setup-webhook" }
      }, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8" }
      });
    }

    // ── تنظیم خودکار Webhook ──
    if (url.pathname === "/setup-webhook") {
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
      return new Response(JSON.stringify({ webhookUrl, telegram: data }, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8" }
      });
    }

    // ── دریافت آپدیت‌های تلگرام ──
    if (url.pathname === "/webhook" && request.method === "POST") {
      // بررسی secret_token
      if (env.WEBHOOK_SECRET) {
        const incoming = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
        if (incoming !== env.WEBHOOK_SECRET) {
          return new Response("Unauthorized", { status: 403 });
        }
      }
      try {
        const update = await request.json();
        // ctx.waitUntil: تلگرام بلافاصله 200 OK دریافت می‌کنه
        ctx.waitUntil(handleUpdate(update, env));
        return new Response("OK", { status: 200 });
      } catch (e) {
        return new Response(`Error: ${e.message}`, { status: 400 });
      }
    }

    return new Response("Not Found", { status: 404 });
  }
};
