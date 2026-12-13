import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Plus, RefreshCw, Smartphone, XCircle } from 'lucide-react';
import { sessionApi, type Session, type WhatsappAccount, whatsappAccountApi } from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../hooks/useToast';
import { useRole } from '../hooks/useRole';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import './WhatsappAccounts.css';

const emptyForm = { provider: 'openwa', providerAccountId: '', providerPhoneId: '', credentialsReference: '', sessionId: '', displayName: '' };

export function WhatsappAccounts() {
  useDocumentTitle('WhatsApp Accounts');
  const toast = useToast();
  const { canWrite } = useRole();
  const [accounts, setAccounts] = useState<WhatsappAccount[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [accountRows, sessionRows] = await Promise.all([whatsappAccountApi.list(), sessionApi.list()]);
      setAccounts(accountRows);
      setSessions(sessionRows);
    } catch (error) {
      toast.error('Chargement impossible', error instanceof Error ? error.message : 'Erreur inconnue');
    } finally { setLoading(false); }
  }, [toast]);

  useEffect(() => { void load(); }, [load]);
  const setField = (name: keyof typeof form, value: string) => setForm(current => ({ ...current, [name]: value }));

  const create = async (event: FormEvent) => {
    event.preventDefault();
    try {
      setSaving(true);
      await whatsappAccountApi.create({ ...form, providerPhoneId: form.providerPhoneId || undefined, sessionId: form.sessionId || undefined });
      setForm(emptyForm); setShowForm(false); await load();
      toast.success('Compte créé', 'Testez la connexion avant le premier envoi.');
    } catch (error) { toast.error('Création impossible', error instanceof Error ? error.message : 'Erreur inconnue'); }
    finally { setSaving(false); }
  };

  const test = async (account: WhatsappAccount) => {
    try { setTesting(account.id); await whatsappAccountApi.test(account.id); await load(); toast.success('Connexion validée'); }
    catch (error) { toast.error('Test échoué', error instanceof Error ? error.message : 'Vérifiez la configuration.'); await load(); }
    finally { setTesting(null); }
  };

  const disable = async (account: WhatsappAccount) => {
    try { await whatsappAccountApi.update(account.id, { status: 'disabled' }); await load(); toast.success('Compte désactivé'); }
    catch (error) { toast.error('Modification impossible', error instanceof Error ? error.message : 'Erreur inconnue'); }
  };

  return <main className="whatsapp-accounts-page">
    <PageHeader title="Comptes WhatsApp" subtitle="Providers, sessions et état de connexion de votre entreprise." />
    <div className="wa-accounts-toolbar"><span>{accounts.length} compte{accounts.length === 1 ? '' : 's'}</span><div><button className="secondary-btn" onClick={() => void load()} disabled={loading}><RefreshCw size={16} /> Actualiser</button>{canWrite && <button className="primary-btn" onClick={() => setShowForm(value => !value)}><Plus size={16} /> Ajouter</button>}</div></div>
    {showForm && canWrite && <form className="wa-account-form" onSubmit={create}><h2>Nouveau compte</h2><div className="wa-form-grid">
      <label>Provider<select value={form.provider} onChange={event => setField('provider', event.target.value)}><option value="openwa">OpenWA</option><option value="meta_cloud">Meta Cloud API</option></select></label>
      <label>Nom affiché<input value={form.displayName} onChange={event => setField('displayName', event.target.value)} placeholder="WhatsApp principal" /></label>
      <label>Provider account ID<input required value={form.providerAccountId} onChange={event => setField('providerAccountId', event.target.value)} /></label>
      <label>Phone number ID Meta<input value={form.providerPhoneId} onChange={event => setField('providerPhoneId', event.target.value)} /></label>
      <label>Référence credential<input required value={form.credentialsReference} onChange={event => setField('credentialsReference', event.target.value)} placeholder="env:META_ACCESS_TOKEN" /></label>
      <label>Session liée<select value={form.sessionId} onChange={event => setField('sessionId', event.target.value)}><option value="">Aucune</option>{sessions.map(session => <option key={session.id} value={session.id}>{session.name}</option>)}</select></label>
    </div><div className="wa-form-actions"><button type="button" className="secondary-btn" onClick={() => setShowForm(false)}>Annuler</button><button className="primary-btn" disabled={saving}>{saving ? <Loader2 className="spin" size={16} /> : <Plus size={16} />} Enregistrer</button></div></form>}
    {loading ? <div className="wa-empty"><Loader2 className="spin" size={24} /> Chargement…</div> : accounts.length === 0 ? <div className="wa-empty"><Smartphone size={30} /><strong>Aucun compte WhatsApp</strong><span>Ajoutez un provider pour commencer.</span></div> : <div className="wa-account-grid">{accounts.map(account => <article className="wa-account-card" key={account.id}><div className="wa-card-heading"><div className="wa-provider-icon"><Smartphone size={21} /></div><div><h2>{account.displayName || account.phoneNumber || account.providerAccountId}</h2><p>{account.provider === 'meta_cloud' ? 'Meta Cloud API' : 'OpenWA'}{account.phoneNumber ? ` · ${account.phoneNumber}` : ''}</p></div><span className={`wa-status wa-status-${account.status}`}>{account.status === 'connected' ? <CheckCircle2 size={14} /> : <XCircle size={14} />}{account.status}</span></div><dl><div><dt>Session</dt><dd>{sessions.find(session => session.id === account.sessionId)?.name || 'Non liée'}</dd></div><div><dt>Credentials</dt><dd>{account.hasCredentials ? 'Configurés' : 'Manquants'}</dd></div></dl>{canWrite && <div className="wa-card-actions"><button className="secondary-btn" disabled={testing === account.id} onClick={() => void test(account)}>{testing === account.id ? <Loader2 className="spin" size={15} /> : <RefreshCw size={15} />} Tester</button>{account.status !== 'disabled' && <button className="danger-btn" onClick={() => void disable(account)}>Désactiver</button>}</div>}</article>)}</div>}
  </main>;
}
