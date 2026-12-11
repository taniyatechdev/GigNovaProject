import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';

import { connectDB, pool } from './db.js';

import {
  getOrder,
  getPaymentsForClient,
  getPaymentsForUser,
  getAllPayments,
  saveOrder,
  savePayment
} from './store.js';

const app = express();
const PORT = Number(process.env.PORT || 5000);
const allowedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const scryptAsync = promisify(crypto.scrypt);

const ADMIN_COOKIE = 'gignova_admin_session';
const USER_COOKIE = 'gignova_user_session';
const ADMIN_SESSION_DURATION = 8 * 60 * 60 * 1000;
const USER_SESSION_DURATION = 8 * 60 * 60 * 1000;

const gemini = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const paymentLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 15,
  standardHeaders: 'draft-7', legacyHeaders: false
});
const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' }
});
const userLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' }
});
const supportMessageLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 12,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many support messages. Please wait a minute.' }
});

app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json({ limit: '32kb' }));

// COMMON HELPERS
const roundMoney = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const toPaise = (value) => Math.round(roundMoney(value) * 100);

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
function getCookie(req, name) {
  const cookies = req.headers.cookie || '';
  const cookie = cookies.split(';').map(item => item.trim())
    .find(item => item.startsWith(`${name}=`));
  if (!cookie) return null;
  try { return decodeURIComponent(cookie.slice(name.length + 1)); }
  catch { return null; }
}
function checkAdminOrigin(req, res, next) {
  if (req.get('origin') !== allowedOrigin) {
    return res.status(403).json({ error: 'Request origin not allowed.' });
  }
  next();
}
function setAdminCookie(res, token) {
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', path: '/', maxAge: ADMIN_SESSION_DURATION
  });
}
function clearAdminCookie(res) {
  res.clearCookie(ADMIN_COOKIE, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', path: '/'
  });
}
function setUserCookie(res, token) {
  res.cookie(USER_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', path: '/', maxAge: USER_SESSION_DURATION
  });
}
function clearUserCookie(res) {
  res.clearCookie(USER_COOKIE, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
   sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', path: '/'

  });
}

// PASSWORD HASHING
async function hashUserPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${Buffer.from(hash).toString('hex')}`;
}
async function verifyUserPassword(password, storedHash) {
  try {
    const [algorithm, saltHex, hashHex] = storedHash.split('$');
    if (algorithm !== 'scrypt' ||
        !/^[a-f0-9]{32}$/i.test(saltHex) ||
        !/^[a-f0-9]{128}$/i.test(hashHex)) return false;
    const salt = Buffer.from(saltHex, 'hex');
    const originalHash = Buffer.from(hashHex, 'hex');
    const newHash = await scryptAsync(password, salt, originalHash.length);
    return crypto.timingSafeEqual(Buffer.from(newHash), originalHash);
  } catch { return false; }
}
async function verifyAdminPassword(password, storedHash) {
  return verifyUserPassword(password, storedHash);
}

// AUTH MIDDLEWARE
async function requireAdmin(req, res, next) {
  try {
    const token = getCookie(req, ADMIN_COOKIE);
    if (!token || token.length !== 64) {
      return res.status(401).json({ error: 'Admin authentication required.' });
    }
    const tokenHash = hashSessionToken(token);
    const [rows] = await pool.execute(
      `SELECT a.id, a.name, a.email
       FROM admin_sessions s
       INNER JOIN admin_users a ON a.id = s.admin_id
       WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP
         AND a.is_active = TRUE LIMIT 1`, [tokenHash]
    );
    if (!rows.length) {
      clearAdminCookie(res);
      return res.status(401).json({ error: 'Admin session expired or invalid.' });
    }
    req.admin = rows[0];
    req.adminTokenHash = tokenHash;
    next();
  } catch (error) {
    console.error('Admin authentication failed:', error);
    res.status(500).json({ error: 'Unable to verify admin session.' });
  }
}
async function requireUser(req, res, next) {
  try {
    const token = getCookie(req, USER_COOKIE);
    if (!token || token.length !== 64) {
      return res.status(401).json({ error: 'User authentication required.' });
    }
    const tokenHash = hashSessionToken(token);
    const [rows] = await pool.execute(
      `SELECT u.id, u.name, u.email, u.username, u.role
       FROM user_sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP
         AND u.is_active = TRUE LIMIT 1`, [tokenHash]
    );
    if (!rows.length) {
      clearUserCookie(res);
      return res.status(401).json({ error: 'User session expired or invalid.' });
    }
    req.user = rows[0];
    req.userTokenHash = tokenHash;
    next();
  } catch (error) {
    console.error('User authentication failed:', error);
    res.status(500).json({ error: 'Unable to verify user session.' });
  }
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, provider: 'mock', mode: 'simulation', database: 'connected' });
  } catch (error) {
    console.error('Health check failed:', error.message);
    res.status(503).json({ ok: false, database: 'disconnected' });
  }
});

// ADMIN LOGIN / SESSION / LOGOUT
app.post('/api/admin/login', checkAdminOrigin, adminLoginLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;
    if (!email || typeof password !== 'string' || !password || password.length > 1024) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const [admins] = await pool.execute(
      `SELECT id, name, email, password_hash FROM admin_users
       WHERE email = ? AND is_active = TRUE LIMIT 1`, [email]
    );
    if (!admins.length) return res.status(401).json({ error: 'Invalid email or password.' });
    const admin = admins[0];
    if (!(await verifyAdminPassword(password, admin.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + ADMIN_SESSION_DURATION);
    await pool.execute(
      'INSERT INTO admin_sessions (token_hash, admin_id, expires_at) VALUES (?, ?, ?)',
      [tokenHash, admin.id, expiresAt]
    );
    await pool.execute('UPDATE admin_users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [admin.id]);
    setAdminCookie(res, token);
    res.json({ ok: true, message: 'Admin login successful.', admin: {
      id: admin.id, name: admin.name, email: admin.email
    }});
  } catch (error) {
    console.error('Admin login failed:', error);
    res.status(500).json({ error: 'Unable to login.' });
  }
});
app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ ok: true, admin: req.admin }));
app.post('/api/admin/logout', checkAdminOrigin, requireAdmin, async (req, res) => {
  try {
    await pool.execute('DELETE FROM admin_sessions WHERE token_hash = ?', [req.adminTokenHash]);
    clearAdminCookie(res);
    res.json({ ok: true, message: 'Admin logged out successfully.' });
  } catch (error) {
    console.error('Admin logout failed:', error);
    res.status(500).json({ error: 'Unable to logout.' });
  }
});

// USER REGISTRATION / LOGIN / SESSION / LOGOUT
app.post('/api/users/register', checkAdminOrigin, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;
    const role = String(req.body?.role || '').trim().toLowerCase();
    if (!name || name.length > 100) return res.status(400).json({ error: 'Please enter a valid name.' });
    if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 1024) {
      return res.status(400).json({ error: 'Password must contain at least 8 characters.' });
    }
    if (!['client', 'freelancer'].includes(role)) {
      return res.status(400).json({ error: 'Please select Client or Freelancer.' });
    }
    const passwordHash = await hashUserPassword(password);
    const [result] = await pool.execute(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [name, email, passwordHash, role]
    );
    res.status(201).json({ ok: true, message: 'Account registered successfully.',
      user: { id: result.insertId, name, email, role } });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'An account with this email already exists.' });
    console.error('User registration failed:', error);
    res.status(500).json({ error: 'Unable to create account.' });
  }
});
app.post('/api/users/login', checkAdminOrigin, userLoginLimiter, async (req, res) => {
  try {
    const identifier = String(req.body?.identifier || req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;
    if (!identifier || typeof password !== 'string' || !password || password.length > 1024) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const [users] = await pool.execute(
      `SELECT id, name, email, username, password_hash, role, is_active
       FROM users WHERE email = ? OR username = ? LIMIT 1`, [identifier, identifier]
    );
    if (!users.length) return res.status(401).json({ error: 'Invalid email or password.' });
    const user = users[0];
    if (!(await verifyUserPassword(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (Number(user.is_active) !== 1) {
      return res.status(403).json({ error: 'Your account has been deactivated. Please contact the administrator.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + USER_SESSION_DURATION);
    await pool.execute(
      'INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
      [tokenHash, user.id, expiresAt]
    );
    await pool.execute('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);
    setUserCookie(res, token);
    res.json({ ok: true, message: 'Login successful.', user: {
      id: user.id, name: user.name, email: user.email, username: user.username, role: user.role
    }});
  } catch (error) {
    console.error('User login failed:', error);
    res.status(500).json({ error: 'Unable to login.' });
  }
});
app.get('/api/users/me', requireUser, (req, res) => res.json({ ok: true, user: req.user }));
app.post('/api/users/logout', checkAdminOrigin, requireUser, async (req, res) => {
  try {
    await pool.execute('DELETE FROM user_sessions WHERE token_hash = ?', [req.userTokenHash]);
    clearUserCookie(res);
    res.json({ ok: true, message: 'User logged out successfully.' });
  } catch (error) {
    console.error('User logout failed:', error);
    res.status(500).json({ error: 'Unable to logout.' });
  }
});

// ADMIN USER MANAGEMENT
app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  try {
    const [users] = await pool.execute(
      `SELECT id, name, email, username, role, is_active, created_at, last_login
       FROM users ORDER BY created_at DESC`
    );
    res.json({ success: true, total: users.length, users });
  } catch (error) {
    console.error('Admin users fetch failed:', error);
    res.status(500).json({ error: 'Unable to fetch registered users.' });
  }
});
app.patch('/api/admin/users/:id/status', requireAdmin, async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const { is_active } = req.body || {};
    if (!Number.isInteger(userId) || userId <= 0) return res.status(400).json({ error: 'Invalid user ID.' });
    if (typeof is_active !== 'boolean') return res.status(400).json({ error: 'is_active must be true or false.' });
    const [result] = await pool.execute('UPDATE users SET is_active = ? WHERE id = ?', [is_active, userId]);
    if (result.affectedRows === 0) {
      const [existing] = await pool.execute('SELECT id FROM users WHERE id = ?', [userId]);
      if (!existing.length) return res.status(404).json({ error: 'User not found.' });
    }
    if (!is_active) await pool.execute('DELETE FROM user_sessions WHERE user_id = ?', [userId]);
    res.json({ ok: true, message: is_active ? 'User activated successfully.' : 'User deactivated successfully.', userId, is_active });
  } catch (error) {
    console.error('Update user status failed:', error);
    res.status(500).json({ error: 'Unable to update user status.' });
  }
});

// GEMINI SUPPORT CHAT: user endpoints

function getGigNovaFallback(message) {
  const text = String(message || '').toLowerCase();

  if (text.includes('post') && text.includes('gig')) {
    return 'To post a gig on GigNova:\n1. Log in as a Client.\n2. Open Post Gig.\n3. Enter the project title, description, budget and deadline.\n4. Submit your gig. You can manage your posted gigs from your dashboard.';
  }

  if (text.includes('manage') && text.includes('gig')) {
    return 'To manage gigs on GigNova:\n1. Log in to your account.\n2. Open your Dashboard or Browse Gigs section.\n3. Open the gig you want to manage.\n4. Use the available options to view details, edit or manage your project.\n\nIf you cannot find an option, choose Talk to Admin for assistance.';
  }

  if (text.includes('proposal') || text.includes('bid')) {
    return 'You can manage proposals from your Dashboard or Projects section. Open the relevant gig or project to review proposal details. Clients can review freelancer proposals, while freelancers can track their submitted proposals.';
  }

  if (text.includes('payment') || text.includes('paid') || text.includes('transaction')) {
    return 'You can check payment records in the Payment Center. GigNova currently uses a simulated mock payment gateway for project demonstrations. If a payment record looks incorrect, choose Talk to Admin.';
  }

  if (text.includes('login') || text.includes('password') || text.includes('account')) {
    return 'For account access, check that you are using the correct registered email and password. Also make sure your account is active. Never share your password or OTP in this chat. If login still fails, choose Talk to Admin.';
  }

  if (text.includes('project') || text.includes('work') || text.includes('submission')) {
    return 'You can track your project progress from the Projects or Dashboard section. Open the relevant project to view its status, communication and available submission options. For account-specific help, choose Talk to Admin.';
  }

  return 'Thanks for contacting GigNova Support! I can help with account access, posting and managing gigs, proposals, projects and payment records. Try asking a specific question, such as "How do I post a gig?" or "Where can I see my proposals?". If you need personal assistance, choose Talk to Admin.';
}

async function saveSupportMessage(conversationId, senderType, message) {
  await pool.execute(
    `INSERT INTO support_messages
     (conversation_id, sender_type, message)
     VALUES (?, ?, ?)`,
    [conversationId, senderType, message]
  );

  await pool.execute(
    `UPDATE support_conversations
     SET updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [conversationId]
  );
}

app.get('/api/support/conversations/current', requireUser, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, status, subject, created_at, updated_at
       FROM support_conversations
       WHERE user_id = ?
       ORDER BY updated_at DESC, id DESC LIMIT 1`,
      [req.user.id]
    );

    if (!rows.length) {
      return res.json({ conversation: null, messages: [] });
    }

    const conversation = rows[0];

    const [messages] = await pool.execute(
      `SELECT id, sender_type, message, created_at
       FROM support_messages
       WHERE conversation_id = ?
       ORDER BY id ASC`,
      [conversation.id]
    );

    res.json({ conversation, messages });
  } catch (error) {
    console.error('Load support conversation failed:', error);
    res.status(500).json({ error: 'Unable to load support conversation.' });
  }
});

app.post('/api/support/conversations', requireUser, async (req, res) => {
  try {
    const [existing] = await pool.execute(
      `SELECT id, status, subject, created_at, updated_at
       FROM support_conversations
       WHERE user_id = ?
       ORDER BY updated_at DESC, id DESC LIMIT 1`,
      [req.user.id]
    );

    if (existing.length) {
      return res.json({ conversation: existing[0] });
    }

    const subject = String(
      req.body?.subject || 'GigNova Support'
    ).trim().slice(0, 200) || 'GigNova Support';

    const [result] = await pool.execute(
      `INSERT INTO support_conversations (user_id, subject)
       VALUES (?, ?)`,
      [req.user.id, subject]
    );

    const [rows] = await pool.execute(
      `SELECT id, status, subject, created_at, updated_at
       FROM support_conversations WHERE id = ?`,
      [result.insertId]
    );

    res.status(201).json({ conversation: rows[0] });
  } catch (error) {
    console.error('Create support conversation failed:', error);
    res.status(500).json({ error: 'Unable to start support conversation.' });
  }
});

app.post(
  '/api/support/conversations/:id/messages',
  requireUser,
  supportMessageLimiter,
  async (req, res) => {
    try {
      const conversationId = Number(req.params.id);
      const message = String(req.body?.message || '').trim();

      if (!Number.isInteger(conversationId) || conversationId <= 0) {
        return res.status(400).json({ error: 'Invalid conversation.' });
      }

      if (!message || message.length > 2000) {
        return res.status(400).json({
          error: 'Message must be between 1 and 2000 characters.'
        });
      }

      const [conversations] = await pool.execute(
        `SELECT id, user_id, status
         FROM support_conversations
         WHERE id = ? AND user_id = ? LIMIT 1`,
        [conversationId, req.user.id]
      );

      if (!conversations.length) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }

      await saveSupportMessage(conversationId, 'user', message);

      const status = conversations[0].status;

      if (status === 'ai') {
        let reply = '';

        if (gemini) {
          try {
            const [history] = await pool.execute(
              `SELECT sender_type, message
               FROM support_messages
               WHERE conversation_id = ?
               ORDER BY id DESC LIMIT 12`,
              [conversationId]
            );

            const contents = history.reverse().map(item => ({
              role: item.sender_type === 'user' ? 'user' : 'model',
              parts: [{ text: item.message }]
            }));

            const response = await gemini.models.generateContent({
              model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
              contents,
              config: {
                systemInstruction: `You are GigNova Support, a helpful assistant for the GigNova freelancing platform.

Help users with account access, client and freelancer roles, posting and managing gigs, proposals, projects, chat and the platform's simulated payment workflow.

Give clear, practical, numbered steps where useful.

Do not claim you can access or change a user's account, payment or project. Never ask for passwords, OTPs, API keys or payment-card details.

If a problem requires staff access, tell the user to select Talk to Admin.

Keep replies concise and friendly.`
              }
            });

            reply = String(response.text || '').trim();

            if (!reply) {
              throw new Error('Gemini returned an empty response.');
            }
          } catch (aiError) {
            console.error('Gemini support response failed:', aiError);
            reply = getGigNovaFallback(message);
          }
        } else {
          reply = getGigNovaFallback(message);
        }

        await saveSupportMessage(conversationId, 'ai', reply);
      } else if (status === 'waiting_admin') {
        await saveSupportMessage(
          conversationId,
          'ai',
          'Your message has been saved. An admin will reply here as soon as possible.'
        );
      } else {
        await saveSupportMessage(
          conversationId,
          'ai',
          'Your message has been added to this admin conversation.'
        );
      }

      const [saved] = await pool.execute(
        `SELECT id, sender_type, message, created_at
         FROM support_messages
         WHERE conversation_id = ?
         ORDER BY id DESC LIMIT 2`,
        [conversationId]
      );

      res.json({
        ok: true,
        status,
        aiFallback: status === 'ai' && !gemini,
        messages: saved.reverse()
      });
    } catch (error) {
      console.error('Support message failed:', error);
      res.status(500).json({ error: 'Unable to send support message.' });
    }
  }
);

// USER: switch conversation to human admin
app.post('/api/support/conversations/:id/handoff', requireUser, async (req, res) => {
  try {
    const conversationId = Number(req.params.id);

    const [rows] = await pool.execute(
      `SELECT id, status FROM support_conversations
       WHERE id = ? AND user_id = ?`,
      [conversationId, req.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    await pool.execute(
      `UPDATE support_conversations
       SET status = 'waiting_admin', updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [conversationId]
    );

    const notice = 'Your conversation has been sent to the GigNova admin team. An admin will reply here.';

    await saveSupportMessage(conversationId, 'ai', notice);

    res.json({
      ok: true,
      status: 'waiting_admin',
      message: notice
    });
  } catch (error) {
    console.error('Support handoff failed:', error);
    res.status(500).json({ error: 'Unable to contact admin.' });
  }
});

// USER: switch back to AI support
app.post('/api/support/conversations/:id/ai', requireUser, async (req, res) => {
  try {
    const conversationId = Number(req.params.id);

    const [rows] = await pool.execute(
      `SELECT id FROM support_conversations
       WHERE id = ? AND user_id = ?`,
      [conversationId, req.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    await pool.execute(
      `UPDATE support_conversations
       SET status = 'ai', updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [conversationId]
    );

    const notice = 'You are now chatting with GigNova AI Support again. How can I help?';

    await saveSupportMessage(conversationId, 'ai', notice);

    res.json({
      ok: true,
      status: 'ai',
      message: notice
    });
  } catch (error) {
    console.error('Switch to AI failed:', error);
    res.status(500).json({ error: 'Unable to switch to AI support.' });
  }
});

// ADMIN SUPPORT CHAT ENDPOINTS
app.get('/api/admin/support/conversations', requireAdmin, async (_req, res) => {
  try {
    const [conversations] = await pool.execute(
      `SELECT c.id, c.user_id, c.status, c.subject,
              c.created_at, c.updated_at,
              u.name AS user_name,
              u.email AS user_email,
              (SELECT m.message FROM support_messages m
               WHERE m.conversation_id = c.id
               ORDER BY m.id DESC LIMIT 1) AS last_message
       FROM support_conversations c
       INNER JOIN users u ON u.id = c.user_id
       ORDER BY
         CASE WHEN c.status = 'waiting_admin' THEN 0 ELSE 1 END,
         c.updated_at DESC`
    );

    res.json({ conversations });
  } catch (error) {
    console.error('Admin support list failed:', error);
    res.status(500).json({ error: 'Unable to load support conversations.' });
  }
});

app.get('/api/admin/support/conversations/:id/messages', requireAdmin, async (req, res) => {
  try {
    const conversationId = Number(req.params.id);

    const [messages] = await pool.execute(
      `SELECT id, sender_type, message, created_at
       FROM support_messages
       WHERE conversation_id = ?
       ORDER BY id ASC`,
      [conversationId]
    );

    res.json({ messages });
  } catch (error) {
    console.error('Admin support messages failed:', error);
    res.status(500).json({ error: 'Unable to load conversation messages.' });
  }
});

app.post('/api/admin/support/conversations/:id/reply', requireAdmin, async (req, res) => {
  try {
    const conversationId = Number(req.params.id);
    const message = String(req.body?.message || '').trim();

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({ error: 'Invalid conversation.' });
    }

    if (!message || message.length > 2000) {
      return res.status(400).json({
        error: 'Reply must be between 1 and 2000 characters.'
      });
    }

    const [rows] = await pool.execute(
      'SELECT id FROM support_conversations WHERE id = ?',
      [conversationId]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    await saveSupportMessage(conversationId, 'admin', message);

    await pool.execute(
      `UPDATE support_conversations
       SET status = 'admin', updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [conversationId]
    );

    res.json({ ok: true, message: 'Reply sent.' });
  } catch (error) {
    console.error('Admin support reply failed:', error);
    res.status(500).json({ error: 'Unable to send admin reply.' });
  }
});

app.patch('/api/admin/support/conversations/:id/status', requireAdmin, async (req, res) => {
  try {
    const conversationId = Number(req.params.id);
    const status = req.body?.status;

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({ error: 'Invalid conversation.' });
    }

    if (!['ai', 'waiting_admin', 'admin'].includes(status)) {
      return res.status(400).json({ error: 'Invalid support status.' });
    }

    const [result] = await pool.execute(
      `UPDATE support_conversations
       SET status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, conversationId]
    );

    if (!result.affectedRows) {
      const [rows] = await pool.execute(
        'SELECT id FROM support_conversations WHERE id = ?',
        [conversationId]
      );

      if (!rows.length) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }
    }

    res.json({ ok: true, status });
  } catch (error) {
    console.error('Support status update failed:', error);
    res.status(500).json({ error: 'Unable to update support status.' });
  }
});




// MOCK PAYMENTS

// MOCK PAYMENTS - MULTIPLE DEMO METHODS

const DEMO_PAYMENT_METHODS = [
  'upi_demo',
  'card_demo',
  'netbanking_demo',
  'wallet_demo'
];

// CREATE MOCK PAYMENT ORDER
app.post('/api/payments/create-order', paymentLimiter, async (req, res) => {
  try {
    const {
      projectId,
      projectTitle,
      amount,
      currency,
      clientKey,
      freelancerKey,
      freelancerName,
      quote,
      method
    } = req.body || {};

    const numericAmount = Number(amount);

    if (
      !projectId ||
      !clientKey ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      numericAmount > 1000000
    ) {
      return res.status(400).json({
        error: 'A valid project, client and payment amount are required.'
      });
    }

    if (String(currency || 'INR').toUpperCase() !== 'INR') {
      return res.status(400).json({
        error: 'Only INR payments are supported.'
      });
    }

    const selectedMethod = String(method || '').trim().toLowerCase();

    if (!DEMO_PAYMENT_METHODS.includes(selectedMethod)) {
      return res.status(400).json({
        error: 'Please select a valid demo payment method.'
      });
    }

    const amountPaise = toPaise(numericAmount);
    const orderId = `mock_order_${crypto.randomUUID()}`;

    const orderRecord = {
      razorpayOrderId: orderId,

      projectId: String(projectId),
      projectTitle: String(projectTitle || 'GigNova project'),

      clientKey: String(clientKey).trim().toLowerCase(),
      freelancerKey: String(freelancerKey || '').trim().toLowerCase(),
      freelancerName: String(freelancerName || 'Freelancer'),

      amount: numericAmount,
      amountPaise,
      currency: 'INR',

      method: selectedMethod,

      quote: {
        base: roundMoney(quote?.base ?? numericAmount),
        lateFee: roundMoney(quote?.lateFee ?? 0),
        submissionPenalty: roundMoney(quote?.submissionPenalty ?? 0),
        freelancerPayout: roundMoney(
          quote?.freelancerPayout ?? quote?.base ?? numericAmount
        ),
        paymentDaysLate: Number(quote?.paymentDaysLate ?? 0),
        submissionDaysLate: Number(quote?.submissionDaysLate ?? 0),
        projectDeadline: quote?.projectDeadline || null,
        submittedAt: quote?.submittedAt || null
      },

      status: 'created',
      paymentProvider: 'mock',
      paymentMode: 'simulation',
      createdAt: new Date().toISOString()
    };

    await saveOrder(orderRecord);

    res.status(201).json({
      ok: true,
      provider: 'mock',
      orderId,
      amount: amountPaise,
      currency: 'INR',
      method: selectedMethod,
      mode: 'simulation'
    });

  } catch (error) {
    console.error('Create mock order failed:', error);

    res.status(500).json({
      error: 'Unable to create payment order.'
    });
  }
});


// VERIFY MOCK PAYMENT
app.post('/api/payments/verify', paymentLimiter, async (req, res) => {
  try {
    const { orderId, outcome } = req.body || {};

    const validOutcomes = ['success', 'failure', 'pending'];

    if (!orderId || !validOutcomes.includes(outcome)) {
      return res.status(400).json({
        error: 'A valid orderId and success, failure or pending outcome are required.'
      });
    }

    const orderRecord = await getOrder(orderId);

    if (!orderRecord) {
      return res.status(404).json({
        error: 'Payment order not found.'
      });
    }

    if (orderRecord.status !== 'created') {
      return res.status(409).json({
        error: 'This order has already been processed.'
      });
    }

    const paymentId = `mock_payment_${crypto.randomUUID()}`;

    let paymentStatus;

    if (outcome === 'success') {
      paymentStatus = 'paid';
    } else if (outcome === 'failure') {
      paymentStatus = 'failed';
    } else {
      paymentStatus = 'pending';
    }

    const payment = {
      transactionId: `GN-${paymentId}`,
      razorpayPaymentId: paymentId,
      razorpayOrderId: orderId,

      projectId: orderRecord.projectId,
      projectTitle: orderRecord.projectTitle,

      clientKey: orderRecord.clientKey,
      freelancerKey: orderRecord.freelancerKey,
      freelancerName: orderRecord.freelancerName,

      amount: orderRecord.amount,
      currency: orderRecord.currency,

      ...orderRecord.quote,

      method: orderRecord.method || 'mock',
      status: paymentStatus,

      paymentProvider: 'mock',
      paymentMode: 'simulation',

      createdAt: new Date().toISOString()
    };

    await savePayment(payment);

    await saveOrder({
      ...orderRecord,
      status: paymentStatus,
      processedAt: new Date().toISOString()
    });

    res.json({
      ok: true,
      message:
        paymentStatus === 'paid'
          ? 'Payment successful.'
          : paymentStatus === 'failed'
            ? 'Payment failed.'
            : 'Payment is pending confirmation.',
      payment
    });

  } catch (error) {
    console.error('Mock payment processing failed:', error);

    res.status(500).json({
      error: 'Unable to process mock payment.'
    });
  }
});

// ADMIN PAYMENT HISTORY
app.get('/api/admin/payments', requireAdmin, async (_req, res) => {
  try {
    const payments = await getAllPayments();

    res.json({
      success: true,
      total: payments.length,
      payments
    });

  } catch (error) {
    console.error('Admin payments fetch failed:', error);

    res.status(500).json({
      error: 'Unable to fetch admin payment records.'
    });
  }
});


// USER PAYMENT HISTORY
app.get('/api/payments', async (req, res) => {
  try {
    const clientKey = String(
      req.query.clientKey || ''
    ).trim().toLowerCase();

    const userKey = String(
      req.query.userKey || ''
    ).trim().toLowerCase();

    if (!clientKey && !userKey) {
      return res.status(400).json({
        error: 'clientKey or userKey is required.'
      });
    }

    const payments = clientKey
      ? await getPaymentsForClient(clientKey)
      : await getPaymentsForUser(userKey);

    res.json({ payments });

  } catch (error) {
    console.error('Fetch payments failed:', error);

    res.status(500).json({
      error: 'Unable to fetch payment history.'
    });
  }
});


async function startServer() {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`GigNova MOCK payment server running at http://localhost:${PORT}`);
      console.log('Payment provider: Mock Gateway');
      console.log('MySQL database: connected');
      console.log('Admin authentication APIs: ready');
      console.log('User authentication APIs: ready');
      console.log('Admin user management API: ready');
      console.log(`Gemini AI support: ${gemini ? 'configured' : 'missing GEMINI_API_KEY'}`);
      console.log('Admin support chat APIs: ready');
    });
  } catch (error) {
    console.error('Could not start GigNova server:', error.message);
    process.exit(1);
  }
}
startServer();
