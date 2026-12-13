'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ENV_FILE = path.join(__dirname, '.env');
const SCHEDULES_FILE = path.join(__dirname, 'schedules.json');

const PLACEHOLDER_KEY = 'COLLEZ_VOTRE_CLE_ICI';

// ---------------------------------------------------------------------------
// Chargement de l'environnement (.env)
// ---------------------------------------------------------------------------

const loadEnv = () => {
  if (fs.existsSync(ENV_FILE)) {
    for (const line of fs.readFileSync(ENV_FILE, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  }
};
loadEnv();

function realKey(key) {
  return key && key.trim() && key.trim() !== PLACEHOLDER_KEY ? key.trim() : '';
}

function parseNum(v, def) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : def;
}

function parseNumMin(v, def, min) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= min ? n : def;
}

function parseBool(v, def) {
  if (v === undefined || v === null || v === '') return !!def;
  if (typeof v === 'boolean') return v;
  const s = String(v).toLowerCase();
  return s === 'true' || v === 1;
}

function parseList(v) {
  return String(v || '')
    .split(',')
    .map((x) => x.trim().replace(/^\+/, ''))
    .filter(Boolean);
}

const DEFAULT_PERSONA =
  'Tu es un assistant WhatsApp amical. Réponds en français, de façon concise et utile. ' +
  'Utilise des émojis avec modération. Si on te demande des informations que tu ne connais pas, dis-le honnêtement.';

const DEFAULT_CONSOLE_PERSONA =
  "Tu es l'assistant de contrôle du bot WhatsApp de l'utilisateur, accessible depuis son tableau de bord. " +
  'Tu aides à gérer les envois : envoyer un message à un numéro, résumer une conversation WhatsApp et transférer ' +
  "ce résumé vers un autre numéro, envoyer un message de façon récurrente (toutes les X minutes/heures/jours), " +
  'ou envoyer un même message (ou des messages différents) à plusieurs numéros à la fois. ' +
  "Quand l'utilisateur te demande une action, utilise OBLIGATOIREMENT les outils mis à disposition " +
  "(send_message, send_multiple_messages, get_chat_messages, schedule_message, cancel_schedule, list_schedules) " +
  'au lieu de faire semblant d\'agir. Les numéros sans suffixe @ doivent être convertis en "numéro@c.us". ' +
  "Réponds de façon concise en français, et termine en résumant ce que tu as fait (destinataire, contenu, planification).";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const CFG = {
  port: parseNum(process.env.BOT_PORT, 3000),
  openwaUrl: (process.env.OPENWA_BASE_URL || 'http://localhost:2785/api').replace(/\/$/, ''),
  apiKey: process.env.OPENWA_API_KEY || '',
  sessionId: process.env.SESSION_ID || '',
  geminiKey: realKey(process.env.GEMINI_API_KEY || ''),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  webhookSecret: process.env.WEBHOOK_SECRET || '',
  cooldownMs: parseNum(process.env.BOT_COOLDOWN_MS, 15000),
  historyPerChat: parseNumMin(process.env.BOT_HISTORY, 10, 1),
  maxReplyLength: parseNumMin(process.env.BOT_MAX_REPLY, 1200, 20),
  autoReply: parseBool(process.env.BOT_AUTO_REPLY, true),
  replyToGroups: parseBool(process.env.BOT_REPLY_GROUPS, false),
  allowedNumbers: parseList(process.env.BOT_ALLOWED_NUMBERS),
  blockedNumbers: parseList(process.env.BOT_BLOCKED_NUMBERS),
  persona: process.env.BOT_PERSONA || DEFAULT_PERSONA,
  consolePersona: process.env.BOT_CONSOLE_PERSONA || DEFAULT_CONSOLE_PERSONA,
  maxToolRounds: 8,
  scheduleTickMs: 10000,
  maxBodyLength: 2 * 1024 * 1024,
};

const seenKeys = new Map();
const chatHistory = new Map();
const consoleHistory = [];
const webhookLog = [];
let scheduleRunning = false;

function logWebhook(entry) {
  webhookLog.push({ at: new Date().toISOString(), ...entry });
  if (webhookLog.length > 60) webhookLog.shift();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function sha256Hmac(key, body) {
  return 'sha256=' + crypto.createHmac('sha256', key).update(body).digest('hex');
}

function timingSafeEqualHex(a, b) {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function isDuplicate(key) {
  const now = Date.now();
  for (const [k, t] of seenKeys) if (now - t > 60 * 60 * 1000) seenKeys.delete(k);
  if (seenKeys.has(key)) return true;
  seenKeys.set(key, now);
  return false;
}

function onCooldown(senderKey) {
  if (!CFG.cooldownMs) return false;
  const last = chatHistory.get('cooldown_' + senderKey);
  if (last && Date.now() - last < CFG.cooldownMs) return true;
  chatHistory.set('cooldown_' + senderKey, Date.now());
  return false;
}

function normalizeChatId(chatId) {
  if (!chatId) return '';
  let c = String(chatId).trim();
  if (/@(c\.us|g\.us|s\.whatsapp\.net|lid)$/i.test(c)) return c;
  if (c.includes('@')) return c;
  const digits = c.replace(/[^0-9]/g, '');
  return digits ? digits + '@c.us' : c;
}

function phoneOf(chatId) {
  const m = String(chatId || '').match(/^(\d+)/);
  return m ? m[1] : '';
}

function displayChat(chatId) {
  const c = String(chatId || '');
  if (c.endsWith('@g.us')) return `Groupe ${c.slice(0, -5)}`;
  const digits = c.replace(/@.*/, '');
  return digits ? `+${digits}` : c || '?';
}

function truncate(text, max) {
  const s = String(text || '');
  return s.length > max ? s.slice(0, max) + '…' : s;
}

// ---------------------------------------------------------------------------
// Planificateur de messages (persistant)
// ---------------------------------------------------------------------------

function loadSchedules() {
  try {
    const raw = JSON.parse(fs.readFileSync(SCHEDULES_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveSchedules(items) {
  fs.writeFileSync(SCHEDULES_FILE, JSON.stringify(items, null, 2));
}

function toScheduleInfo(s) {
  return {
    id: s.id,
    chatId: s.chatId,
    text: s.text,
    everyMinutes: s.everyMinutes || null,
    nextRunAt: s.nextRunAt,
    createdAt: s.createdAt,
    runs: s.runs || 0,
    lastRunAt: s.lastRunAt || null,
    error: s.error || null,
  };
}

const schedules = (() => {
  let items = loadSchedules();
  const persist = () => saveSchedules(items);

  function create(opts) {
    const chatId = normalizeChatId(opts.chatId);
    if (!chatId || !String(opts.text || '').trim()) {
      return { error: 'chatId ou texte manquant' };
    }
    const isRecurring = opts.everyMinutes !== undefined && opts.everyMinutes !== null;
    const everyMinutes = isRecurring ? Math.max(1, Math.floor(Number(opts.everyMinutes) || 1)) : null;
    const start = opts.startAt && !Number.isNaN(Date.parse(opts.startAt)) ? new Date(opts.startAt).getTime() : 0;
    const nextRunAt =
      start > Date.now()
        ? new Date(start).toISOString()
        : new Date(Date.now() + (everyMinutes || 1) * 60000).toISOString();
    const s = {
      id: crypto.randomBytes(4).toString('hex'),
      chatId,
      text: String(opts.text).trim(),
      everyMinutes: everyMinutes || null,
      nextRunAt,
      createdAt: new Date().toISOString(),
      runs: 0,
      lastRunAt: null,
      error: null,
    };
    items.push(s);
    persist();
    return { ok: true, schedule: toScheduleInfo(s) };
  }

  function remove(id) {
    const i = items.findIndex((x) => x.id === id);
    if (i < 0) return { error: 'Tâche inconnue' };
    const [removed] = items.splice(i, 1);
    persist();
    return { ok: true, canceled: toScheduleInfo(removed) };
  }

  function list() {
    return items.map(toScheduleInfo);
  }

  function findDue() {
    const now = Date.now();
    return items.filter((s) => new Date(s.nextRunAt).getTime() <= now);
  }

  function markError(id, message) {
    const s = items.find((x) => x.id === id);
    if (s) {
      s.error = message;
      persist();
    }
  }

  function reschedule(s, firedAt) {
    s.runs = (s.runs || 0) + 1;
    s.lastRunAt = firedAt;
    if (s.everyMinutes) {
      s.nextRunAt = new Date(new Date(firedAt).getTime() + s.everyMinutes * 60000).toISOString();
    } else {
      const i = items.indexOf(s);
      if (i >= 0) items.splice(i, 1);
    }
    persist();
  }

  return { create, remove, list, findDue, markError, reschedule };
})();

async function tickSchedules() {
  if (scheduleRunning) return;
  scheduleRunning = true;
  try {
    const due = schedules.findDue();
    for (const s of due) {
      const firedAt = new Date().toISOString();
      try {
        const r = await sendWhatsApp(s.chatId, s.text);
        if (!r.ok) {
          schedules.markError(s.id, r.error);
          console.error(`[bot] Planifié échec ${s.id} → ${r.error}`);
        }
      } catch (err) {
        schedules.markError(s.id, err.message);
        console.error(`[bot] Planifié échec ${s.id} → ${err.message}`);
      }
      schedules.reschedule(s, firedAt);
    }
  } catch (err) {
    console.error('[bot] tickSchedules:', err.message);
  } finally {
    scheduleRunning = false;
  }
}

setInterval(() => {
  tickSchedules().catch(() => {});
}, CFG.scheduleTickMs);

// ---------------------------------------------------------------------------
// Appel API OpenWA
// ---------------------------------------------------------------------------

async function openwaFetch(pathName, method, body, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
  try {
    const res = await fetch(CFG.openwaUrl + pathName, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-API-Key': CFG.apiKey },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* non-JSON body */
    }
    return { status: res.status, ok: res.ok, json, text };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveLidSender(chatId) {
  try {
    const r = await openwaFetch(
      `/sessions/${CFG.sessionId}/contacts/${encodeURIComponent(String(chatId).replace(/@.*$/, ''))}`,
      'GET',
      undefined,
      8000,
    );
    if (!r.ok) return null;
    const id = r.json?.id;
    if (!id || String(id) === String(chatId)) return null;
    return String(id);
  } catch {
    return null;
  }
}

async function sendWhatsApp(chatId, text) {
  const cid = normalizeChatId(chatId);
  if (!cid) return { ok: false, error: 'Numéro invalide' };
  const r = await openwaFetch(`/sessions/${CFG.sessionId}/messages/send-text`, 'POST', {
    chatId: cid,
    text: truncate(text, CFG.maxReplyLength),
  });
  if (!r.ok) {
    const detail = r.json?.message || r.json?.error || r.text.slice(0, 200);
    return { ok: false, error: `OpenWA ${r.status}: ${detail}` };
  }
  return { ok: true, messageId: r.json?.id || r.json?.messageId || '' };
}

// ---------------------------------------------------------------------------
// Historique de chat (pour résumés / transferts)
// ---------------------------------------------------------------------------

function extractTextFromHistoryMessage(m) {
  if (!m) return '';
  const direct =
    m.body || m.text || m.conversation || m.caption || m.message || m.extendedTextMessage?.text;
  if (typeof direct === 'string') return direct;
  const msg = m.message || m.content || {};
  if (msg && typeof msg === 'object') {
    const conv = msg.conversation || msg.caption;
    if (typeof conv === 'string') return conv;
    const ext = msg.extendedTextMessage?.text;
    if (typeof ext === 'string') return ext;
  }
  return '';
}

function formatHistoryLine(m) {
  const body = extractTextFromHistoryMessage(m);
  const fromMe = !!(m && (m.fromMe === true || (m.key && m.key.fromMe === true)));
  const from = (m && (m.from || m.jid || m.chatId || (m.key && m.key.remoteJid))) || '';
  const ts = m && (m.timestamp || m.messageTimestamp);
  const when = ts ? new Date(Number(ts) * 1000).toISOString() : '';
  if (!body && !from) return null;
  const label = fromMe ? 'ENVOI' : 'RÉCEPTION';
  return `${when} [${label}] ${from}: ${truncate(body, 400)}`;
}

// ---------------------------------------------------------------------------
// Gemini (avec appels d'outils / function calling)
// ---------------------------------------------------------------------------

const FUNCTION_DECLARATIONS = [
  {
    name: 'send_message',
    description:
      "Envoie un message WhatsApp à un numéro (ou un groupe). Utilise-le quand l'utilisateur demande d'envoyer un message.",
    parameters: {
      type: 'object',
      properties: {
        chatId: {
          type: 'string',
          description: "Numéro du destinataire, ex. 2290194455720 (sans @ ; @c.us est ajouté automatiquement)",
        },
        text: { type: 'string', description: 'Contenu du message à envoyer' },
      },
      required: ['chatId', 'text'],
    },
  },
  {
    name: 'send_multiple_messages',
    description:
      "Envoie un même message (ou des messages différents) à plusieurs numéros WhatsApp en une seule opération.",
    parameters: {
      type: 'object',
      properties: {
        messages: {
          type: 'array',
          description:
            "Liste des destinataires : {chatId, text}. Pour un même message envoyé à tous, répète le texte pour chaque numéro.",
          items: {
            type: 'object',
            properties: {
              chatId: { type: 'string', description: 'Numéro du destinataire' },
              text: { type: 'string', description: 'Contenu du message (peut différer selon le destinataire)' },
            },
            required: ['chatId', 'text'],
          },
        },
      },
      required: ['messages'],
    },
  },
  {
    name: 'get_chat_messages',
    description:
      "Récupère les derniers messages d'une conversation WhatsApp. Utilise-le pour résumer une conversation ou préparer un transfert de résumé vers un autre numéro.",
    parameters: {
      type: 'object',
      properties: {
        chatId: { type: 'string', description: 'Numéro du chat, ex. 2290194455720' },
        limit: { type: 'integer', description: 'Nombre de messages à lire (défaut 20, max 100)' },
      },
      required: ['chatId'],
    },
  },
  {
    name: 'schedule_message',
    description:
      "Planifie l'envoi d'un message : une seule fois (startAt) ou de façon récurrente avec un intervalle en minutes " +
      "(60 = toutes les heures, 1440 = tous les jours, 10080 = toutes les semaines). " +
      "Utilise-le quand l'utilisateur demande d'envoyer un message toutes les X minutes/heures/jours.",
    parameters: {
      type: 'object',
      properties: {
        chatId: { type: 'string', description: 'Numéro du destinataire' },
        text: { type: 'string', description: 'Contenu du message' },
        everyMinutes: {
          type: 'integer',
          description: 'Intervalle en minutes pour un envoi récurrent. Omettez-le pour un envoi unique.',
        },
        startAt: {
          type: 'string',
          description: 'Première exécution au format ISO (optionnel). Omettez-le pour commencer dès maintenant.',
        },
      },
      required: ['chatId', 'text'],
    },
  },
  {
    name: 'cancel_schedule',
    description: 'Annule une tâche planifiée (message récurrent ou unique programmé).',
    parameters: {
      type: 'object',
      properties: {
        scheduleId: { type: 'string', description: "Identifiant de la tâche (voir list_schedules)" },
      },
      required: ['scheduleId'],
    },
  },
  {
    name: 'list_schedules',
    description: 'Liste toutes les tâches planifiées (envois récurrents et uniques programmés).',
    parameters: { type: 'object', properties: {} },
  },
];

async function generateContent(contents, systemText, useTools, maxTokens) {
  const body = {
    systemInstruction: { parts: [{ text: systemText }] },
    contents,
    generationConfig: { temperature: 0.7, maxOutputTokens: maxTokens || 2048 },
  };
  if (useTools) {
    body.tools = [{ functionDeclarations: FUNCTION_DECLARATIONS }];
  }
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${CFG.geminiModel}:generateContent?key=${CFG.geminiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  const json = await res.json();
  if (!res.ok) {
    throw new Error('Gemini ' + res.status + ': ' + JSON.stringify(json).slice(0, 500));
  }
  return json;
}

function textFromResponse(json) {
  return (json?.candidates?.[0]?.content?.parts || [])
    .filter((p) => p && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim();
}

// ---------------------------------------------------------------------------
// Outils exécutables par l'IA
// ---------------------------------------------------------------------------

function toolResult(ok, data) {
  return { ok, ...data };
}

function makeStep(name, args, res) {
  const ok = !!(res && res.ok);
  let summary = '';
  switch (name) {
    case 'send_message':
      summary = ok
        ? `Message envoyé → ${displayChat(args.chatId)}`
        : `Échec d'envoi → ${displayChat(args.chatId)}`;
      break;
    case 'send_multiple_messages': {
      const n = Array.isArray(res?.results) ? res.results.length : 0;
      summary = ok ? `Envoyé à ${n} destinataire(s)` : 'Échec de la diffusion multiple';
      break;
    }
    case 'get_chat_messages':
      summary = `${res?.count ?? 0} message(s) lu(s) de ${displayChat(args.chatId)}`;
      break;
    case 'schedule_message': {
      const s = res?.schedule;
      if (s) {
        summary = s.everyMinutes
          ? `Planifié → ${displayChat(s.chatId)} toutes les ${s.everyMinutes} min (prochaine: ${new Date(s.nextRunAt).toLocaleString()})`
          : `Planifié → ${displayChat(s.chatId)} en un seul envoi (à ${new Date(s.nextRunAt).toLocaleString()})`;
      } else {
        summary = `Échec de planification${res?.error ? `: ${res.error}` : ''}`;
      }
      break;
    }
    case 'cancel_schedule':
      summary = res?.canceled
        ? `Tâche ${res.canceled.id} annulée`
        : `Annulation impossible: ${res?.error || '?'}`;
      break;
    case 'list_schedules':
      summary = `${res?.schedules?.length ?? 0} tâche(s) planifiée(s)`;
      break;
    default:
      summary = name;
  }
  return { name, ok, summary, at: new Date().toISOString() };
}

async function executeTool(name, args) {
  args = args || {};
  switch (name) {
    case 'send_message': {
      const r = await sendWhatsApp(args.chatId, args.text);
      return toolResult(r.ok, r.ok ? { messageId: r.messageId } : { error: r.error });
    }
    case 'send_multiple_messages': {
      const entries = Array.isArray(args.messages)
        ? args.messages
        : Array.isArray(args.entries)
          ? args.entries
          : [];
      const results = [];
      for (const e of entries) {
        if (!e || !e.chatId || !e.text) continue;
        const r = await sendWhatsApp(e.chatId, e.text);
        results.push({ chatId: normalizeChatId(e.chatId), ok: !!r.ok, error: r.error || undefined });
        if (entries.length > 1) await sleep(250);
      }
      const sent = results.filter((r) => r.ok).length;
      return toolResult(results.length > 0, { sent, total: results.length, results });
    }
    case 'get_chat_messages': {
      const cid = normalizeChatId(args.chatId);
      if (!cid) return toolResult(false, { error: 'Numéro invalide' });
      const limit = Math.min(Math.max(parseNum(args.limit, 20) || 20, 1), 100);
      const r = await openwaFetch(
        `/sessions/${CFG.sessionId}/chats/${encodeURIComponent(cid)}/history?limit=${limit}`,
        'GET',
      );
      if (!r.ok) {
        return toolResult(false, { error: `Impossible de lire l'historique (HTTP ${r.status})` });
      }
      const list = Array.isArray(r.json) ? r.json : [];
      const lines = list.map(formatHistoryLine).filter(Boolean).reverse();
      return toolResult(true, { chatId: cid, count: lines.length, messages: lines });
    }
    case 'schedule_message': {
      const res = schedules.create(args);
      return res.ok ? toolResult(true, { schedule: res.schedule }) : toolResult(false, { error: res.error });
    }
    case 'cancel_schedule': {
      const res = schedules.remove(args.scheduleId);
      return res.ok ? toolResult(true, { canceled: res.canceled }) : toolResult(false, { error: res.error });
    }
    case 'list_schedules': {
      return toolResult(true, { schedules: schedules.list() });
    }
    default:
      return toolResult(false, { error: `Outil inconnu: ${name}` });
  }
}

// ---------------------------------------------------------------------------
// Console de contrôle (dashboard) : chat + appels d'outils
// ---------------------------------------------------------------------------

function consoleContents() {
  const contents = [];
  for (const turn of consoleHistory) {
    if (turn.role === 'user' || turn.role === 'assistant') {
      contents.push({ role: turn.role === 'user' ? 'user' : 'model', parts: [{ text: turn.text }] });
    }
  }
  return contents;
}

async function runConsoleChat(message) {
  if (!CFG.geminiKey) {
    return { reply: 'Clé Gemini manquante — ajoutez-la dans Configuration.', steps: [] };
  }
  const contents = consoleContents();
  contents.push({ role: 'user', parts: [{ text: message }] });

  const steps = [];
  let reply = '';
  for (let round = 0; round < CFG.maxToolRounds; round++) {
    const json = await generateContent(contents, CFG.consolePersona, true);
    const parts = (json?.candidates?.[0]?.content?.parts || []).filter(Boolean);
    const fns = parts.filter((p) => p.functionCall);
    const text = parts.filter((p) => p.text).map((p) => p.text).join('').trim();

    if (fns.length === 0) {
      reply = text;
      break;
    }
    contents.push({ role: 'model', parts: fns.map((p) => ({ functionCall: p.functionCall })) });
    const responses = [];
    for (const p of fns) {
      const call = p.functionCall;
      let res;
      try {
        res = await executeTool(call.name, call.args || {});
      } catch (err) {
        res = toolResult(false, { error: err.message });
      }
      steps.push(makeStep(call.name, call.args || {}, res));
      responses.push({ functionResponse: { name: call.name, response: res } });
    }
    contents.push({ role: 'user', parts: responses });
  }

  if (!reply) {
    try {
      const final = await generateContent(contents, CFG.consolePersona, false);
      reply = textFromResponse(final);
    } catch (err) {
      /* keep reply empty */
    }
  }
  if (!reply) {
    reply = 'Impossible de générer une réponse après plusieurs tentatives.';
  }

  consoleHistory.push({ role: 'user', text: message, at: new Date().toISOString() });
  consoleHistory.push({ role: 'assistant', text: reply, steps, at: new Date().toISOString() });
  while (consoleHistory.length > 80) consoleHistory.shift();

  return { reply, steps };
}

// ---------------------------------------------------------------------------
// Webhook WhatsApp : auto-réponse
// ---------------------------------------------------------------------------

function extractMessage(data) {
  if (!data) return { error: 'no data' };
  if (data.fromMe === true || data.fromMe === 'true') return { error: 'fromMe' };
  const body = String(data.body || '').trim();
  if (!body) return { error: 'empty body' };
  const sender = data.from || data.jid || data.chatId || '';
  if (!sender) return { error: 'no sender' };
  const isGroup = !!(data.isGroup === true || data.isGroup === 'true');
  if (data.kind && !['individual', 'group'].includes(data.kind)) return { error: 'kind=' + data.kind };
  return {
    sessionId: data.sessionId || CFG.sessionId,
    sender,
    chatId: data.chatId || sender,
    senderPhone: data.senderPhone || '',
    isLidSender: data.isLidSender === true || data.isLidSender === 'true',
    senderKey: phoneOf(sender) || sender,
    body,
    isGroup,
  };
}

function canReplyTo(msg) {
  if (!CFG.autoReply) return false;
  if (msg.isGroup && !CFG.replyToGroups) return false;
  const sender = String(msg.resolvedSender || msg.sender || '');
  const digits = phoneOf(sender);
  if (CFG.allowedNumbers.length > 0 && !CFG.allowedNumbers.includes(digits) && !CFG.allowedNumbers.includes(sender)) {
    return false;
  }
  if (CFG.blockedNumbers.includes(digits) || CFG.blockedNumbers.includes(sender)) return false;
  return true;
}

async function handleMessage(data, idemKey) {
  const msg = extractMessage(data);
  if (!msg) return;
  if (msg.error) {
    logWebhook({ event: 'ignored', sessionId: data?.sessionId || CFG.sessionId, reason: msg.error });
    return;
  }
  if (isDuplicate(idemKey)) {
    logWebhook({ event: 'ignored', sender: msg.sender, reason: 'duplicate' });
    return;
  }
  if (msg.isLidSender || String(msg.sender).toLowerCase().endsWith('@lid')) {
    const resolved = await resolveLidSender(msg.sender);
    if (resolved) {
      msg.resolvedSender = resolved;
      msg.senderKey = phoneOf(resolved) || msg.senderKey;
      logWebhook({ event: 'resolved', sender: msg.sender, to: resolved });
    }
  }
  if (!canReplyTo(msg)) {
    logWebhook({
      event: 'ignored',
      sender: msg.sender,
      reason:
        'filtered (autoReply=' +
        CFG.autoReply +
        ', group=' +
        msg.isGroup +
        ', replyToGroups=' +
        CFG.replyToGroups +
        ', allowed=' +
        CFG.allowedNumbers.join(',') +
        ', blocked=' +
        CFG.blockedNumbers.join(',') +
        (msg.senderPhone ? ', senderPhone=' + msg.senderPhone : '') +
        ')',
    });
    return;
  }
  if (onCooldown(msg.senderKey)) {
    logWebhook({ event: 'ignored', sender: msg.sender, reason: 'cooldown' });
    return;
  }
  logWebhook({
    event: 'received',
    sender: msg.sender,
    chatId: msg.chatId,
    isLid: msg.isLidSender,
    senderPhone: msg.senderPhone || null,
    body: String(msg.body).slice(0, 140),
  });

  const key = msg.senderKey + '|' + msg.sessionId;
  const history = chatHistory.get(key) || [];
  history.push({ role: 'user', text: msg.body });
  chatHistory.set(key, history.slice(-CFG.historyPerChat));

  try {
    console.log(`[bot] ${new Date().toISOString()} ${msg.sender}: "${msg.body}" → Gemini…`);
    const contents = history.map((h) => ({
      role: h.role === 'bot' ? 'model' : 'user',
      parts: [{ text: h.text }],
    }));
    const json = await generateContent(contents, CFG.persona, false, 1024);
    const reply = textFromResponse(json);
    if (!reply) {
      logWebhook({ event: 'error', sender: msg.sender, error: 'réponse Gemini vide' });
      return;
    }
    history.push({ role: 'bot', text: reply });
    chatHistory.set(key, history.slice(-CFG.historyPerChat));

    let target = msg.resolvedSender || msg.chatId || msg.sender;
    let sent = await sendWhatsApp(target, reply);
    if (!sent.ok && msg.isLidSender && msg.senderPhone) {
      const cus = String(msg.senderPhone).replace(/[^0-9]/g, '') + '@c.us';
      logWebhook({ event: 'retry', sender: msg.sender, error: sent.error, to: cus });
      sent = await sendWhatsApp(cus, reply);
    }
    if (!sent.ok) throw new Error(sent.error);

    logWebhook({ event: 'replied', sender: msg.sender, to: target, body: String(reply).slice(0, 140) });
    console.log(`[bot] Réponse envoyée: "${reply.slice(0, 80)}"`);
  } catch (err) {
    logWebhook({ event: 'error', sender: msg.sender, error: err.message });
    console.error(`[bot] Erreur: ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// API de configuration (utilisée par le dashboard)
// ---------------------------------------------------------------------------

function maskKey(key) {
  if (!key) return '';
  return key.length <= 8 ? '••••' : key.slice(0, 6) + '…' + key.slice(-4);
}

function writeEnvFile(updates) {
  const lines = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8').split('\n') : [];
  const out = [];
  const updated = new Set();
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (m && updates[m[1]] !== undefined) {
      out.push(`${m[1]}=${updates[m[1]]}`);
      updated.add(m[1]);
    } else {
      out.push(line);
    }
  }
  for (const [k, v] of Object.entries(updates)) {
    if (!updated.has(k) && v !== undefined) out.push(`${k}=${v}`);
  }
  fs.writeFileSync(ENV_FILE, out.join('\n').replace(/\n+$/, '\n') + '\n');
}

function applyConfigUpdate(body) {
  const updates = {};
  if (typeof body.geminiKey === 'string' && body.geminiKey.trim()) {
    const key = realKey(body.geminiKey);
    if (body.geminiKey.trim() === PLACEHOLDER_KEY && !key) {
      CFG.geminiKey = '';
      updates.GEMINI_API_KEY = '';
    } else if (key) {
      CFG.geminiKey = key;
      updates.GEMINI_API_KEY = key;
    }
  }
  if (typeof body.geminiModel === 'string' && body.geminiModel.trim()) {
    CFG.geminiModel = body.geminiModel.trim();
    updates.GEMINI_MODEL = CFG.geminiModel;
  }
  if (typeof body.persona === 'string' && body.persona.trim()) {
    CFG.persona = body.persona.trim();
    updates.BOT_PERSONA = CFG.persona;
  }
  if (typeof body.consolePersona === 'string' && body.consolePersona.trim()) {
    CFG.consolePersona = body.consolePersona.trim();
    updates.BOT_CONSOLE_PERSONA = CFG.consolePersona;
  }
  if (typeof body.sessionId === 'string' && body.sessionId.trim()) {
    CFG.sessionId = body.sessionId.trim();
    updates.SESSION_ID = CFG.sessionId;
  }
  if (typeof body.webhookSecret === 'string' && body.webhookSecret.trim()) {
    CFG.webhookSecret = body.webhookSecret.trim();
    updates.WEBHOOK_SECRET = CFG.webhookSecret;
  }
  if (typeof body.cooldownMs === 'number') {
    CFG.cooldownMs = Math.max(0, Math.floor(body.cooldownMs));
    updates.BOT_COOLDOWN_MS = String(CFG.cooldownMs);
  }
  if (typeof body.historyPerChat === 'number') {
    CFG.historyPerChat = Math.max(1, Math.min(50, Math.floor(body.historyPerChat)));
    updates.BOT_HISTORY = String(CFG.historyPerChat);
  }
  if (typeof body.maxReplyLength === 'number') {
    CFG.maxReplyLength = Math.max(20, Math.min(4000, Math.floor(body.maxReplyLength)));
    updates.BOT_MAX_REPLY = String(CFG.maxReplyLength);
  }
  if (typeof body.autoReply === 'boolean') {
    CFG.autoReply = body.autoReply;
    updates.BOT_AUTO_REPLY = body.autoReply ? 'true' : 'false';
  }
  if (typeof body.replyToGroups === 'boolean') {
    CFG.replyToGroups = body.replyToGroups;
    updates.BOT_REPLY_GROUPS = body.replyToGroups ? 'true' : 'false';
  }
  if (typeof body.allowedNumbers === 'string') {
    CFG.allowedNumbers = parseList(body.allowedNumbers);
    updates.BOT_ALLOWED_NUMBERS = body.allowedNumbers.trim();
  }
  if (typeof body.blockedNumbers === 'string') {
    CFG.blockedNumbers = parseList(body.blockedNumbers);
    updates.BOT_BLOCKED_NUMBERS = body.blockedNumbers.trim();
  }
  if (Object.keys(updates).length > 0) {
    writeEnvFile(updates);
    console.log('[bot] Configuration mise à jour:', Object.keys(updates).join(', '));
  }
  return updates;
}

function configPayload() {
  return {
    geminiModel: CFG.geminiModel,
    persona: CFG.persona,
    consolePersona: CFG.consolePersona,
    hasGeminiKey: !!CFG.geminiKey,
    geminiKeyMasked: maskKey(CFG.geminiKey),
    sessionId: CFG.sessionId,
    openwaBaseUrl: CFG.openwaUrl,
    cooldownMs: CFG.cooldownMs,
    historyPerChat: CFG.historyPerChat,
    maxReplyLength: CFG.maxReplyLength,
    autoReply: CFG.autoReply,
    replyToGroups: CFG.replyToGroups,
    allowedNumbers: CFG.allowedNumbers.join(','),
    blockedNumbers: CFG.blockedNumbers.join(','),
    uptimeSec: Math.round(process.uptime()),
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > CFG.maxBodyLength) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

// ---------------------------------------------------------------------------
// Serveur HTTP
// ---------------------------------------------------------------------------

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  // --- API de configuration (dashboard) ---
  if (req.method === 'GET' && req.url === '/api/config') {
    sendJson(res, 200, configPayload());
    return;
  }

  if (req.method === 'PUT' && req.url === '/api/config') {
    readJsonBody(req)
      .then((body) => {
        applyConfigUpdate(body);
        sendJson(res, 200, { ok: true, ...configPayload() });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
    return;
  }

  if (req.method === 'POST' && req.url === '/api/test') {
    readJsonBody(req)
      .then(async (body) => {
        if (!CFG.geminiKey) {
          sendJson(res, 400, { ok: false, error: 'GEMINI_API_KEY manquante' });
          return;
        }
        const prompt = typeof body.prompt === 'string' && body.prompt.trim() ? body.prompt.trim() : 'Réponds simplement "OK"';
        const json = await generateContent([{ role: 'user', parts: [{ text: prompt }] }], CFG.persona, false, 500);
        const reply = textFromResponse(json);
        sendJson(res, 200, { ok: true, reply, model: CFG.geminiModel });
      })
      .catch((err) => sendJson(res, 500, { ok: false, error: err.message }));
    return;
  }

  // --- Console de contrôle (dashboard) ---
  if (req.method === 'POST' && req.url === '/api/chat') {
    readJsonBody(req)
      .then(async (body) => {
        const message = typeof body.message === 'string' ? body.message.trim() : '';
        if (!message) {
          sendJson(res, 400, { ok: false, error: 'message vide' });
          return;
        }
        const result = await runConsoleChat(message);
        sendJson(res, 200, { ok: true, model: CFG.geminiModel, ...result });
      })
      .catch((err) => sendJson(res, 500, { ok: false, error: err.message }));
    return;
  }

  if (req.method === 'GET' && req.url === '/api/chat/history') {
    sendJson(res, 200, consoleHistory);
    return;
  }

  if (req.method === 'POST' && req.url === '/api/chat/clear') {
    consoleHistory.length = 0;
    sendJson(res, 200, { ok: true });
    return;
  }

  // --- Tâches planifiées (dashboard) ---
  if (req.method === 'GET' && req.url === '/api/schedules') {
    sendJson(res, 200, { ok: true, schedules: schedules.list() });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/schedules') {
    readJsonBody(req)
      .then((body) => {
        const chatId = typeof body.chatId === 'string' ? body.chatId : '';
        const text = typeof body.text === 'string' ? body.text : '';
        if (!chatId || !text.trim()) {
          sendJson(res, 400, { ok: false, error: 'chatId et text requis' });
          return;
        }
        const res2 = schedules.create({
          chatId,
          text,
          everyMinutes: typeof body.everyMinutes === 'number' ? body.everyMinutes : undefined,
          startAt: typeof body.startAt === 'string' ? body.startAt : undefined,
        });
        if (!res2.ok) {
          sendJson(res, 400, { ok: false, error: res2.error });
          return;
        }
        sendJson(res, 200, { ok: true, schedule: res2.schedule });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
    return;
  }

  if (req.method === 'DELETE' && req.url && req.url.startsWith('/api/schedules/')) {
    const id = decodeURIComponent(req.url.slice('/api/schedules/'.length));
    const res2 = schedules.remove(id);
    if (!res2.ok) {
      sendJson(res, 404, { ok: false, error: res2.error });
      return;
    }
    sendJson(res, 200, { ok: true, canceled: res2.canceled });
    return;
  }

  if (req.method === 'GET' && req.url === '/ping') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }

  if (req.method === 'GET' && req.url === '/api/debug') {
    sendJson(res, 200, {
      webhookLog,
      filters: {
        autoReply: CFG.autoReply,
        replyToGroups: CFG.replyToGroups,
        cooldownMs: CFG.cooldownMs,
        allowedNumbers: CFG.allowedNumbers,
        blockedNumbers: CFG.blockedNumbers,
      },
      sessionId: CFG.sessionId,
      uptimeSec: Math.round(process.uptime()),
    });
    return;
  }

  // --- Webhook WhatsApp (message entrant) ---
  if (req.method !== 'POST' || req.url !== '/webhook') {
    res.writeHead(404).end('Not found');
    return;
  }

  readJsonBody(req)
    .then((payload) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));

      if (payload.event !== 'message.received') return;
      const idemKey = payload.idempotencyKey || payload.deliveryId || String(Date.now());
      handleMessage(payload.data, idemKey).catch((e) => console.error('[bot]', e.message));
    })
    .catch((err) => {
      console.warn('[bot] Payload invalide:', err.message);
      res.writeHead(400).end('bad payload');
    });
});

server.listen(CFG.port, '127.0.0.1', () => {
  console.log('──────────────────────────────────────────────');
  console.log('🤖 Bot IA WhatsApp démarré');
  console.log(`   Webhook:      http://127.0.0.1:${CFG.port}/webhook`);
  console.log(`   Config API:   http://127.0.0.1:${CFG.port}/api/config`);
  console.log(`   Console IA:   http://127.0.0.1:${CFG.port}/api/chat`);
  console.log(`   Session:      ${CFG.sessionId || '(non définie)'}`);
  console.log(`   Modèle IA:    ${CFG.geminiModel}${CFG.geminiKey ? '' : '  ⚠️  GEMINI_API_KEY manquante (dashboard → Bot IA)'}`);
  console.log(`   Auto-réponse: ${CFG.autoReply ? 'ACTIVE' : 'désactivée'}${CFG.replyToGroups ? ' (+ groupes)' : ''}`);
  console.log(`   Planifié:     ${schedules.list().length} tâche(s)`);
  console.log('──────────────────────────────────────────────');
});