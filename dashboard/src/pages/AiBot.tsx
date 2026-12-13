import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bot,
  CalendarClock,
  Eraser,
  KeyRound,
  MessageSquarePlus,
  MessagesSquare,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { botApi, messageApi, webhookApi, type BotChatTurn, type BotSchedule } from '../services/api';
import { useSessionsQuery } from '../hooks/queries';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../hooks/useToast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import './AiBot.css';

const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
const BOT_WEBHOOK_URL = 'http://localhost:3000/webhook';
const BOT_SECRET = 'openwa-bot-secret';

const SCHEDULE_OPTIONS = [
  { value: '', labelKey: 'aiBot.scheduleOnce' },
  { value: '1', label: '1 min' },
  { value: '5', label: '5 min' },
  { value: '10', label: '10 min' },
  { value: '30', label: '30 min' },
  { value: '60', label: '1 h' },
  { value: '120', label: '2 h' },
  { value: '360', label: '6 h' },
  { value: '720', label: '12 h' },
  { value: '1440', label: '1 jour' },
  { value: '2880', label: '2 jours' },
  { value: '10080', label: '1 semaine' },
];

type Tab = 'config' | 'console' | 'schedules';

export function AiBot() {
  const { t } = useTranslation();
  useDocumentTitle(t('aiBot.title'));
  const { data: sessions = [] } = useSessionsQuery();

  const [tab, setTab] = useState<Tab>('config');

  return (
    <div className="ai-bot-page">
      <PageHeader title={t('aiBot.title')} subtitle={t('aiBot.subtitle')} />

      <div className="ai-tabs">
        <button className={`ai-tab ${tab === 'config' ? 'active' : ''}`} onClick={() => setTab('config')}>
          <Settings size={16} /> {t('aiBot.tabConfig')}
        </button>
        <button className={`ai-tab ${tab === 'console' ? 'active' : ''}`} onClick={() => setTab('console')}>
          <MessagesSquare size={16} /> {t('aiBot.tabConsole')}
        </button>
        <button className={`ai-tab ${tab === 'schedules' ? 'active' : ''}`} onClick={() => setTab('schedules')}>
          <CalendarClock size={16} /> {t('aiBot.tabSchedules')}
        </button>
      </div>

      {tab === 'config' && <ConfigTab sessions={sessions} />}
      {tab === 'console' && <ConsoleTab />}
      {tab === 'schedules' && <SchedulesTab />}
    </div>
  );
}

// ===========================================================================
// Onglet Configuration
// ===========================================================================

function ConfigTab({ sessions }: { sessions: Array<{ id: string; name: string; status: string; phone?: string | null }> }) {
  const { t } = useTranslation();
  const toast = useToast();

  const [botOnline, setBotOnline] = useState<boolean | null>(null);
  const [sessionId, setSessionId] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');
  const [persona, setPersona] = useState('');
  const [consolePersona, setConsolePersona] = useState('');
  const [autoReply, setAutoReply] = useState(true);
  const [replyToGroups, setReplyToGroups] = useState(false);
  const [cooldownMs, setCooldownMs] = useState('15000');
  const [historyPerChat, setHistoryPerChat] = useState('10');
  const [maxReplyLength, setMaxReplyLength] = useState('1200');
  const [allowedNumbers, setAllowedNumbers] = useState('');
  const [blockedNumbers, setBlockedNumbers] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState('');
  const [webhooks, setWebhooks] = useState<Array<{ id: string; url: string; active: boolean }>>([]);
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [quickChat, setQuickChat] = useState('');
  const [quickText, setQuickText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (sessions.length > 0 && !sessionId) setSessionId(sessions[0].id);
  }, [sessions, sessionId]);

  const refreshBotConfig = async () => {
    try {
      const cfg = await botApi.getConfig();
      setBotOnline(true);
      setSessionId(cfg.sessionId || sessions[0]?.id || '');
      setGeminiModel(cfg.geminiModel || 'gemini-2.5-flash');
      setPersona(cfg.persona || '');
      setConsolePersona(cfg.consolePersona || '');
      setAutoReply(cfg.autoReply);
      setReplyToGroups(cfg.replyToGroups);
      setCooldownMs(String(cfg.cooldownMs ?? 15000));
      setHistoryPerChat(String(cfg.historyPerChat ?? 10));
      setMaxReplyLength(String(cfg.maxReplyLength ?? 1200));
      setAllowedNumbers(cfg.allowedNumbers || '');
      setBlockedNumbers(cfg.blockedNumbers || '');
    } catch {
      setBotOnline(false);
    }
  };

  useEffect(() => {
    void refreshBotConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    webhookApi
      .listBySession(sessionId)
      .then((hooks) => setWebhooks(hooks.map((h) => ({ id: h.id, url: h.url, active: h.active }))))
      .catch(() => setWebhooks([]));
  }, [sessionId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const cfg = await botApi.updateConfig({
        geminiKey: geminiKey || undefined,
        geminiModel,
        persona: persona || undefined,
        consolePersona: consolePersona || undefined,
        sessionId: sessionId || undefined,
        autoReply,
        replyToGroups,
        cooldownMs: Number(cooldownMs) || 0,
        historyPerChat: Number(historyPerChat) || 10,
        maxReplyLength: Number(maxReplyLength) || 1200,
        allowedNumbers: allowedNumbers || undefined,
        blockedNumbers: blockedNumbers || undefined,
      });
      setBotOnline(true);
      setGeminiKey('');
      setPersona(cfg.persona || '');
      setConsolePersona(cfg.consolePersona || '');
      toast.success(t('aiBot.saved'));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult('');
    try {
      const res = await botApi.testConnection(t('aiBot.testPrompt'));
      setTestResult(res.reply);
      toast.success(t('aiBot.testOk'));
    } catch (err) {
      const msg = (err as Error).message;
      setTestResult('');
      toast.error(msg.includes('HTTP 400') ? t('aiBot.keyMissing') : msg);
    } finally {
      setTesting(false);
    }
  };

  const handleEnableBot = async () => {
    if (!sessionId) {
      toast.error(t('aiBot.noSession'));
      return;
    }
    setWebhookBusy(true);
    try {
      const existing = webhooks.find((h) => h.url === BOT_WEBHOOK_URL);
      if (existing) {
        toast.success(t('aiBot.alreadyEnabled'));
        return;
      }
      await webhookApi.create(sessionId, {
        url: BOT_WEBHOOK_URL,
        events: ['message.received'],
        secret: BOT_SECRET,
      });
      toast.success(t('aiBot.enabled'));
      const hooks = await webhookApi.listBySession(sessionId);
      setWebhooks(hooks.map((h) => ({ id: h.id, url: h.url, active: h.active })));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setWebhookBusy(false);
    }
  };

  const handleSendQuick = async () => {
    if (!sessionId) {
      toast.error(t('aiBot.noSession'));
      return;
    }
    if (!quickChat.trim() || !quickText.trim()) {
      toast.error(t('aiBot.quickFill'));
      return;
    }
    setSending(true);
    try {
      const chatId = quickChat.includes('@') ? quickChat : `${quickChat.replace(/[^0-9]/g, '')}@c.us`;
      await messageApi.sendText(sessionId, chatId, quickText);
      toast.success(t('aiBot.quickSent'));
      setQuickText('');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const removeWebhook = async (session: string, id: string) => {
    try {
      await webhookApi.delete(session, id);
      setWebhooks((prev) => prev.filter((w) => w.id !== id));
      toast.success(t('aiBot.disabled'));
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const botHooks = webhooks.filter((h) => h.url === BOT_WEBHOOK_URL);
  const hasKey = botOnline !== false;

  return (
    <div className="ai-bot-grid">
      <section className="ai-card">
        <h2 className="ai-card-title">
          <Bot size={18} /> {t('aiBot.statusTitle')}
        </h2>
        <div className="ai-status-row">
          <span className={`ai-dot ${botOnline === null ? 'unknown' : botOnline ? 'online' : 'offline'}`} />
          {botOnline === null ? t('aiBot.checking') : botOnline ? t('aiBot.online') : t('aiBot.offline')}
        </div>
        {botOnline === false && (
          <p className="ai-hint">
            {t('aiBot.offlineHint')} <code>start-bot.bat</code>
          </p>
        )}
        <div className="ai-card-body">
          <div className="form-group">
            <label>{t('aiBot.session')}</label>
            <select value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
              {sessions.length === 0 && <option value="">{t('aiBot.noSessions')}</option>}
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.status}
                  {s.phone ? ` · ${s.phone}` : ''})
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>
              <KeyRound size={14} /> {t('aiBot.geminiKey')}
            </label>
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder={hasKey ? t('aiBot.keySet') : `${t('aiBot.keyPlaceholder')} AIza...`}
              autoComplete="off"
            />
            <p className="ai-hint">{t('aiBot.keyHint')}</p>
          </div>
          <div className="form-group">
            <label>{t('aiBot.model')}</label>
            <select value={geminiModel} onChange={(e) => setGeminiModel(e.target.value)}>
              {MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>{t('aiBot.persona')}</label>
            <textarea rows={3} value={persona} onChange={(e) => setPersona(e.target.value)} placeholder={t('aiBot.personaPlaceholder')} />
            <p className="ai-hint">{t('aiBot.personaHint')}</p>
          </div>
          <div className="form-group">
            <label>{t('aiBot.consolePersona')}</label>
            <textarea rows={3} value={consolePersona} onChange={(e) => setConsolePersona(e.target.value)} placeholder={t('aiBot.consolePersonaPlaceholder')} />
            <p className="ai-hint">{t('aiBot.consolePersonaHint')}</p>
          </div>
          <div className="ai-btn-row">
            <button className="btn-primary" onClick={handleSave} disabled={saving || botOnline === false}>
              <SaveIcon /> {saving ? t('aiBot.saving') : t('aiBot.save')}
            </button>
            <button className="btn-secondary" onClick={handleTest} disabled={testing || botOnline === false}>
              <Zap size={16} /> {testing ? t('aiBot.testing') : t('aiBot.test')}
            </button>
          </div>
          {testResult && (
            <div className="ai-test-result">
              <Sparkles size={16} /> {testResult}
            </div>
          )}
        </div>
      </section>

      <section className="ai-card">
        <h2 className="ai-card-title">
          <Zap size={18} /> {t('aiBot.behaviorTitle')}
        </h2>
        <p className="ai-hint">{t('aiBot.behaviorHint')}</p>
        <div className="ai-card-body">
          <label className="ai-check">
            <input type="checkbox" checked={autoReply} onChange={(e) => setAutoReply(e.target.checked)} />
            <span>
              <strong>{t('aiBot.autoReply')}</strong>
              <span className="ai-hint">{t('aiBot.autoReplyHint')}</span>
            </span>
          </label>
          <label className="ai-check">
            <input type="checkbox" checked={replyToGroups} onChange={(e) => setReplyToGroups(e.target.checked)} />
            <span>
              <strong>{t('aiBot.replyGroups')}</strong>
              <span className="ai-hint">{t('aiBot.replyGroupsHint')}</span>
            </span>
          </label>
          <div className="ai-form-row">
            <div className="form-group">
              <label>{t('aiBot.cooldown')}</label>
              <input type="number" min={0} value={cooldownMs} onChange={(e) => setCooldownMs(e.target.value)} />
              <p className="ai-hint">{t('aiBot.cooldownHint')}</p>
            </div>
            <div className="form-group">
              <label>{t('aiBot.history')}</label>
              <input type="number" min={1} max={50} value={historyPerChat} onChange={(e) => setHistoryPerChat(e.target.value)} />
              <p className="ai-hint">{t('aiBot.historyHint')}</p>
            </div>
            <div className="form-group">
              <label>{t('aiBot.maxReply')}</label>
              <input type="number" min={20} max={4000} value={maxReplyLength} onChange={(e) => setMaxReplyLength(e.target.value)} />
              <p className="ai-hint">{t('aiBot.maxReplyHint')}</p>
            </div>
          </div>
          <div className="form-group">
            <label>{t('aiBot.allowedNumbers')}</label>
            <input value={allowedNumbers} onChange={(e) => setAllowedNumbers(e.target.value)} placeholder="2290194455720, 33612345678" />
            <p className="ai-hint">{t('aiBot.allowedNumbersHint')}</p>
          </div>
          <div className="form-group">
            <label>{t('aiBot.blockedNumbers')}</label>
            <input value={blockedNumbers} onChange={(e) => setBlockedNumbers(e.target.value)} placeholder="2290111222333" />
            <p className="ai-hint">{t('aiBot.blockedNumbersHint')}</p>
          </div>
          <button className="btn-primary" onClick={handleSave} disabled={saving || botOnline === false}>
            <SaveIcon /> {saving ? t('aiBot.saving') : t('aiBot.save')}
          </button>
        </div>

        <div className="ai-card-divider" />
        <h2 className="ai-card-title">
          <Zap size={18} /> {t('aiBot.webhookTitle')}
        </h2>
        <p className="ai-hint">{t('aiBot.webhookHint')}</p>
        {botHooks.length > 0 ? (
          <ul className="ai-hook-list">
            {botHooks.map((h) => (
              <li key={h.id}>
                <span className="ai-hook-item">
                  <span className={`ai-dot ${h.active ? 'online' : 'offline'}`} />
                  {h.url} · {h.active ? t('aiBot.hookActive') : t('aiBot.hookInactive')}
                </span>
                <button
                  className="btn-danger ai-btn-sm"
                  onClick={() => removeWebhook(sessionId, h.id)}
                  title={t('aiBot.disable')}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <button className="btn-primary" onClick={handleEnableBot} disabled={webhookBusy || botOnline === false}>
            {webhookBusy ? t('aiBot.enabling') : t('aiBot.enable')}
          </button>
        )}

        <div className="ai-card-divider" />
        <h2 className="ai-card-title">
          <MessageSquarePlus size={18} /> {t('aiBot.quickTitle')}
        </h2>
        <p className="ai-hint">{t('aiBot.quickHint')}</p>
        <div className="form-group">
          <label>{t('aiBot.quickNumber')}</label>
          <input value={quickChat} onChange={(e) => setQuickChat(e.target.value)} placeholder="2290194455720" />
        </div>
        <div className="form-group">
          <label>{t('aiBot.quickText')}</label>
          <textarea rows={3} value={quickText} onChange={(e) => setQuickText(e.target.value)} />
        </div>
        <button className="btn-secondary" onClick={handleSendQuick} disabled={sending}>
          <Send size={16} /> {sending ? t('aiBot.sending') : t('aiBot.send')}
        </button>
      </section>
    </div>
  );
}

// ===========================================================================
// Onglet Console IA
// ===========================================================================

const PROMPT_TEMPLATES: Array<{ labelKey: string; prompt: string }> = [
  { labelKey: 'aiBot.prompts.send', prompt: 'Envoie "Bonjour ! Comment vas-tu ?" au 2290194455720' },
  {
    labelKey: 'aiBot.prompts.schedule',
    prompt: 'Envoie "Rappel : réunion demain à 9h" au 2290194455720 toutes les 24 heures',
  },
  {
    labelKey: 'aiBot.prompts.broadcast',
    prompt: 'Envoie "Bonne journée à tous !" aux numéros 2290194455720 et 2290111222333',
  },
  { labelKey: 'aiBot.prompts.summary', prompt: 'Résume les 20 derniers messages du 2290194455720' },
  {
    labelKey: 'aiBot.prompts.transfer',
    prompt: 'Résume les derniers messages du 2290194455720 puis envoie le résumé au 2290111222333',
  },
];

function ConsoleTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const [turns, setTurns] = useState<BotChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (loaded) return;
    setLoaded(true);
    botApi
      .getChatHistory()
      .then((h) => setTurns(h))
      .catch(() => toast.error(t('aiBot.chatLoadFailed')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns, busy]);

  const sendMessage = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || busy) return;
    setInput('');
    setBusy(true);
    setTurns((prev) => [...prev, { role: 'user', text, at: new Date().toISOString() }]);
    try {
      const res = await botApi.chat(text);
      setTurns((prev) => [...prev, { role: 'assistant', text: res.reply, steps: res.steps, at: new Date().toISOString() }]);
    } catch (err) {
      setTurns((prev) => [
        ...prev,
        { role: 'assistant', text: (err as Error).message, at: new Date().toISOString(), ok: false },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const clearChat = async () => {
    try {
      await botApi.clearChat();
      setTurns([]);
      toast.success(t('aiBot.chatCleared'));
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="ai-console-card">
      <div className="ai-console-head">
        <h2 className="ai-card-title">
          <MessagesSquare size={18} /> {t('aiBot.chatTitle')}
        </h2>
        <button className="btn-secondary ai-btn-sm" onClick={clearChat}>
          <Eraser size={14} /> {t('aiBot.chatClear')}
        </button>
      </div>
      <p className="ai-hint">{t('aiBot.chatSubtitle')}</p>

      <div className="ai-chat-prompt-row">
        {PROMPT_TEMPLATES.map((p) => (
          <button key={p.labelKey} className="ai-prompt-chip" onClick={() => setInput(p.prompt)}>
            {t(p.labelKey)}
          </button>
        ))}
      </div>

      <div className="ai-chat-window">
        {turns.length === 0 && <div className="ai-chat-empty">{t('aiBot.chatEmpty')}</div>}
        {turns.map((turn, i) => (
          <div key={i} className={`ai-msg-row ${turn.role}`}>
            <div className={`ai-bubble ${turn.role}`}>
              <div className="ai-bubble-text">{turn.text}</div>
              {turn.steps && turn.steps.length > 0 && (
                <div className="ai-step-list">
                  {turn.steps.map((s, j) => (
                    <div key={j} className={`ai-step ${s.ok ? 'ai-step-ok' : 'ai-step-err'}`}>
                      <span className="ai-step-icon">{s.ok ? '✓' : '✕'}</span>
                      <span>{s.summary}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="ai-msg-row assistant">
            <div className="ai-bubble assistant ai-bubble-thinking">
              <Sparkles size={14} /> {t('aiBot.chatThinking')}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="ai-chat-input-row">
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendMessage();
            }
          }}
          placeholder={t('aiBot.chatPlaceholder')}
        />
        <button className="btn-primary" onClick={() => void sendMessage()} disabled={busy || !input.trim()}>
          <Send size={16} /> {t('aiBot.chatSend')}
        </button>
      </div>
    </div>
  );
}

// ===========================================================================
// Onglet Tâches planifiées
// ===========================================================================

function SchedulesTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const [schedules, setSchedules] = useState<BotSchedule[]>([]);
  const [chatId, setChatId] = useState('');
  const [text, setText] = useState('');
  const [everyMinutes, setEveryMinutes] = useState('');
  const [startAt, setStartAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);

  const loadSchedules = async () => {
    setBusy(true);
    try {
      const res = await botApi.listSchedules();
      setSchedules(res.schedules);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void loadSchedules();
    const timer = setInterval(() => {
      botApi.listSchedules().then((res) => setSchedules(res.schedules)).catch(() => {});
    }, 15000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addSchedule = async () => {
    if (!chatId.trim() || !text.trim()) {
      toast.error(t('aiBot.scheduleInvalid'));
      return;
    }
    setAdding(true);
    try {
      await botApi.createSchedule({
        chatId: chatId.trim(),
        text: text.trim(),
        everyMinutes: everyMinutes ? Number(everyMinutes) : undefined,
        startAt: startAt || undefined,
      });
      toast.success(t('aiBot.scheduleAdded'));
      setChatId('');
      setText('');
      setStartAt('');
      setEveryMinutes('');
      await loadSchedules();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const removeSchedule = async (id: string) => {
    try {
      await botApi.deleteSchedule(id);
      toast.success(t('aiBot.scheduleDeleted'));
      await loadSchedules();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="ai-console-card">
      <div className="ai-console-head">
        <h2 className="ai-card-title">
          <CalendarClock size={18} /> {t('aiBot.scheduleTitle')}
        </h2>
        <button className="btn-secondary ai-btn-sm" onClick={loadSchedules} disabled={busy}>
          {t('aiBot.scheduleRefresh')}
        </button>
      </div>
      <p className="ai-hint">{t('aiBot.scheduleSubtitle')}</p>

      <div className="ai-card-body ai-schedule-form">
        <div className="ai-form-row">
          <div className="form-group ai-schedule-number">
            <label>{t('aiBot.scheduleNumber')}</label>
            <input value={chatId} onChange={(e) => setChatId(e.target.value)} placeholder="2290194455720" />
          </div>
          <div className="form-group ai-schedule-every">
            <label>{t('aiBot.scheduleEvery')}</label>
            <select value={everyMinutes} onChange={(e) => setEveryMinutes(e.target.value)}>
              {SCHEDULE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label ? o.label : t(o.labelKey ?? 'aiBot.scheduleOnce')}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group ai-schedule-start">
            <label>{t('aiBot.scheduleStartAt')}</label>
            <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <label>{t('aiBot.scheduleText')}</label>
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('aiBot.scheduleTextPlaceholder')} />
        </div>
        <div>
          <button className="btn-primary" onClick={addSchedule} disabled={adding}>
            <CalendarClock size={16} /> {adding ? t('aiBot.scheduleAdding') : t('aiBot.scheduleAdd')}
          </button>
        </div>
      </div>

      <div className="ai-card-divider" />
      {schedules.length === 0 ? (
        <div className="ai-chat-empty">{t('aiBot.scheduleEmpty')}</div>
      ) : (
        <ul className="ai-schedule-list">
          {schedules.map((s) => (
            <li key={s.id}>
              <div className="ai-schedule-item">
                <div className="ai-schedule-top">
                  <span className="ai-schedule-chat">{s.chatId}</span>
                  <span className={`ai-dot ${s.error ? 'offline' : 'online'}`} />
                </div>
                <div className="ai-schedule-text">{s.text}</div>
                <div className="ai-schedule-meta">
                  {s.everyMinutes
                    ? t('aiBot.scheduleRecurring', { min: s.everyMinutes })
                    : t('aiBot.scheduleOneTime')}
                  {' · '}
                  {t('aiBot.scheduleNext')}: {new Date(s.nextRunAt).toLocaleString()}
                  {' · '}
                  {t('aiBot.scheduleRuns')}: {s.runs}
                  {s.lastRunAt ? ` · ${new Date(s.lastRunAt).toLocaleString()}` : ''}
                </div>
                {s.error && <div className="ai-schedule-error">{s.error}</div>}
              </div>
              <button className="btn-danger ai-btn-sm" onClick={() => void removeSchedule(s.id)} title={t('aiBot.scheduleDelete')}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SaveIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  );
}
