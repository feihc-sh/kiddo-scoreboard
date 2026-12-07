import { Hono } from 'hono';
import admin from './routes/admin/index.ts';
import publicUser from './routes/public/user.ts';
import publicEvents from './routes/public/events.ts';
import publicBalance from './routes/public/balance.ts';
import publicTasks from './routes/public/tasks.ts';
import publicHealth from './routes/public/health.ts';
import publicCalendar from './routes/public/calendar.ts';
import publicCalendarDetails from './routes/public/calendar-details.ts';
import publicCalendarTasks from './routes/public/calendar-tasks.ts';
// Achievement system (spec §7a): read-only achievement wall data.
import publicAchievements from './routes/public/achievements.ts';
import me from './routes/me/index.ts';
import meHealth from './routes/me/health.ts';
// Module 7 (Coin System, M3 — RFC §4): child-facing coin balance + redemptions
// + shop catalog + exchange endpoints.
import meCoins from './routes/me/coins.ts';
import shopItems from './routes/shop/items.ts';
import shopExchange from './routes/shop/exchange.ts';
// Item #011 §2 (Running check-in modal) — child submits km, server writes
// the record, rolls any newly-reached point prizes, and returns the
// updated balance for the home page to refresh.
import running from './routes/running/index.ts';
// Phase 1 (Day 2): Miniprogram auth — wx.login bridge + child user lookup
import mpAuth from './routes/mp/auth.ts';
// Phase 1 Day 3: Miniprogram question API
import mpQuestions from './routes/mp/questions.ts';

export interface Env {
  DB: D1Database;
  JWT_SECRET: string;
  ASSETS: Fetcher;
  // Miniprogram auth: wx.login 桥 — set via `wrangler secret put`
  WECHAT_APPID: string;
  WECHAT_SECRET: string;
}

const app = new Hono<{ Bindings: Env }>();

// Phase: GitHub Pages mirror (feature/github-pages-mirror)
// CORS allow-list middleware. The static frontend is also served from
// https://feihc-sh.github.io/kiddo-scoreboard/ (GitHub Pages mirror); the API
// on pages.dev must answer cross-origin requests from that origin only.
// Everything else (including other github.io sites) gets no CORS headers.
// NOTE: same-origin requests (pages.dev itself) never hit this middleware path
// because browsers don't send Origin on same-origin GET/HEAD.
const ALLOWED_ORIGINS = new Set(['https://feihc-sh.github.io']);

app.use('*', async (c, next) => {
  const origin = c.req.header('Origin');
  const isPreflight = c.req.method === 'OPTIONS';
  const allowed = origin !== undefined && ALLOWED_ORIGINS.has(origin);

  if (isPreflight) {
    if (!allowed) return new Response(null, { status: 404 });
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    });
  }
  await next();
  if (allowed) {
    c.res.headers.set('Access-Control-Allow-Origin', origin);
    c.res.headers.append('Vary', 'Origin');
  }
});

app.get('/', (c) =>
  c.json({
    message: 'Kiddo Scoreboard v0',
    status: 'ok',
    timestamp: new Date().toISOString(),
  })
);

app.get('/health', (c) => c.json({ status: 'healthy' }));

app.route('/api/admin', admin);
app.route('/api/public/user', publicUser);
app.route('/api/public/balance', publicBalance);
app.route('/api/public/events', publicEvents);
app.route('/api/public/tasks', publicTasks);
app.route('/api/public/health', publicHealth);
app.route('/api/public/calendar', publicCalendar);
app.route('/api/public/calendar', publicCalendarDetails);
app.route('/api/public/calendar', publicCalendarTasks);
// Achievement system (spec §7a): GET /api/public/achievements?user_id=N
app.route('/api/public/achievements', publicAchievements);
app.route('/api/me', me);
app.route('/api/me/health', meHealth);
// Coin System M3 mounts (RFC §4):
//   GET  /api/coins/balance        — child coin balance
//   GET  /api/coins/redemptions    — child redemption history
//   POST /api/coins/exchange       — child initiates a redemption
//   GET  /api/shop/items           — public shop catalog
app.route('/api/coins', meCoins);
app.route('/api/coins', shopExchange);
app.route('/api/shop/items', shopItems);
// Item #011 §2 (Running check-in modal):
//   POST /api/running/records   — child submits km, server writes record +
//     score_event + audit_log atomically.
app.route('/api/running', running);
// Phase 1 (Day 2): Miniprogram auth — wx.login bridge
//   POST /api/mp/auth           — code → openid → userId/role/familyId
app.route('/api/mp/auth', mpAuth);
// Phase 1 Day 3: Miniprogram question API
//   GET  /api/mp/questions/random  — random 4-choice question (no answer_index)
//   POST /api/mp/questions/attempt — record answer + return correctness
app.route('/api/mp/questions', mpQuestions);

export default app;
