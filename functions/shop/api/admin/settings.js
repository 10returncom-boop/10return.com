// GET  /shop/api/admin/settings  → 讀取販售開關與環境狀態（需 x-admin-token）
// POST /shop/api/admin/settings  → { isSaleOpen: true|false } 切換全域販售開關
//
// 這是「後端開關」：關閉後 checkout 一律回 503，即使前端按鈕還在也建不了綠界單。

import { json } from '../_lib/store.js';
import { requireAdmin, getSetting, setSetting, isSaleOpen, clientIp, rateLimit } from '../_lib/guard.js';

export async function onRequestGet({ request, env }) {
  const auth = requireAdmin(env, request);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.status);
  return json({
    ok: true,
    isSaleOpen: await isSaleOpen(env),
    ecpayEnv: String(env.ECPAY_ENV || 'test'),
    logisticsEnabled: String(env.ECPAY_LOGISTICS_ENABLED || '') === '1',
    turnstile: !!env.TURNSTILE_SECRET,
    mail: !!env.RESEND_API_KEY,
    baseUrl: env.SHOP_BASE_URL || '',
  });
}

export async function onRequestPost({ request, env }) {
  const auth = requireAdmin(env, request);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.status);
  const rl = await rateLimit(env, 'admin', clientIp(request), 200, 3600);
  if (!rl.ok) return json({ ok: false, error: 'too many requests' }, 429);

  let body;
  try { body = await request.json(); } catch (e) { return json({ ok: false, error: 'invalid json' }, 400); }

  if (typeof body.isSaleOpen === 'boolean') {
    await setSetting(env, 'is_sale_open', body.isSaleOpen ? '1' : '0');
  }
  if (typeof body.shopName === 'string' && body.shopName.trim()) {
    await setSetting(env, 'shop_name', body.shopName.trim().slice(0, 60));
  }
  if (typeof body.supportEmail === 'string' && body.supportEmail.trim()) {
    await setSetting(env, 'support_email', body.supportEmail.trim().slice(0, 120));
  }

  return json({
    ok: true,
    isSaleOpen: await isSaleOpen(env),
    shopName: await getSetting(env, 'shop_name', ''),
    supportEmail: await getSetting(env, 'support_email', ''),
  });
}

export async function onRequest() {
  return json({ ok: false, error: 'method not allowed' }, 405);
}
