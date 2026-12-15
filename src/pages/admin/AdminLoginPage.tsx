import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import { SeoHead } from '../../components/SeoHead';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useSiteData } from '../../context/SiteContext';
import type { AdminUserPublic } from '../../types/osef';

interface AuthStatusResponse {
  initialized: boolean;
  hasRegisteredUsers: boolean;
  envPasscodeActive: boolean;
}

type AuthMode = 'login' | 'bootstrap' | 'invite' | 'request' | 'reset';

const OFFICIAL_LOGO_FALLBACK = '/assets/aistudio/LOGO_2a70fda1.jpeg';
const REMEMBER_EMAIL_KEY = 'osef_admin_remember_email';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, sessionChecking, setSession } = useAdminAuth();
  const { data } = useSiteData();

  const [darkMode, setDarkMode] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rememberEmail, setRememberEmail] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return false;
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [inviteToken, setInviteToken] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [requestedRole, setRequestedRole] = useState<'editor' | 'comm_manager'>('editor');
  const [requestNote, setRequestNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const logoSrc = data?.settings?.logoUrl?.trim() || OFFICIAL_LOGO_FALLBACK;

  useEffect(() => {
    if (!sessionChecking && isAuthenticated) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [sessionChecking, isAuthenticated, navigate]);

  useEffect(() => {
    const inviteParam = searchParams.get('invite');
    const emailParam = searchParams.get('email');
    if (emailParam) {
      setEmail(emailParam);
    }
    if (inviteParam) {
      setInviteToken(inviteParam);
      setMode('invite');
      setInfoMessage(
        "Lien d'invitation détecté. Choisissez votre mot de passe personnel pour activer votre accès.",
      );
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth-status')
      .then((res) => res.json() as Promise<AuthStatusResponse>)
      .then((status) => {
        if (!active) return;
        setAuthStatus(status);
        if (!status.initialized && !searchParams.get('invite')) {
          setMode('bootstrap');
        }
      })
      .catch(() => {
        // fallback to login view
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, [searchParams]);

  const persistRememberEmail = (cleanEmail: string) => {
    try {
      if (rememberEmail && cleanEmail.trim()) {
        localStorage.setItem(REMEMBER_EMAIL_KEY, cleanEmail.trim());
      } else {
        localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
    } catch {
      // ignore storage availability errors
    }
  };

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password }),
      });
      const json = (await res.json()) as {
        token?: string;
        user?: AdminUserPublic;
        error?: string;
      };
      if (!res.ok || !json.token || !json.user) {
        setError(json.error || "Impossible d'initialiser le compte.");
        return;
      }
      persistRememberEmail(email);
      setSession(json.token, json.user);
      navigate('/admin/dashboard', { replace: true });
    } catch {
      setError('Erreur de communication avec le serveur.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as {
        token?: string;
        user?: AdminUserPublic;
        error?: string;
      };
      if (!res.ok || !json.token || !json.user) {
        setError(json.error || 'Connexion refusée.');
        return;
      }
      persistRememberEmail(email);
      setSession(json.token, json.user);
      navigate('/admin/dashboard', { replace: true });
    } catch {
      setError('Erreur de communication avec le serveur.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, inviteToken, password: newPassword }),
      });
      const json = (await res.json()) as {
        token?: string;
        user?: AdminUserPublic;
        error?: string;
      };
      if (!res.ok || !json.token || !json.user) {
        setError(json.error || "Lien d'invitation invalide ou expiré.");
        return;
      }
      persistRememberEmail(email);
      setSession(json.token, json.user);
      navigate('/admin/dashboard', { replace: true });
    } catch {
      setError('Erreur de communication avec le serveur.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestAccess = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/request-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, requestedRole, requestNote }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(json.error || "Impossible d'envoyer la demande.");
        return;
      }
      setInfoMessage(
        json.message ||
          "Demande envoyée. Le Super Administrateur examinera votre profil et vous transmettra un lien d'activation.",
      );
      setFullName('');
      setRequestNote('');
      setMode('login');
    } catch {
      setError('Erreur de communication avec le serveur.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/reset-with-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, resetToken, newPassword }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setError(json.error || 'Jeton invalide ou expiré.');
        return;
      }
      setInfoMessage(json.message || 'Mot de passe réinitialisé.');
      setMode('login');
      setPassword('');
    } catch {
      setError('Erreur serveur.');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setError(null);
    setInfoMessage(null);
    setMode(next);
  };

  const inputBoxClass = darkMode
    ? 'bg-[#122646]/90 border border-white/15 text-white placeholder:text-slate-400 shadow-[inset_0_2px_6px_rgba(0,0,0,0.28)] focus-within:border-[#60A5FA]'
    : 'bg-white/80 border border-white text-[#0F172A] placeholder:text-slate-400 shadow-[0_8px_22px_rgba(15,52,96,0.07),inset_0_1px_2px_rgba(255,255,255,0.9)] focus-within:border-[#2563EB]/50';

  const headingByMode: Record<AuthMode, { title: string; subtitle: string }> = {
    login: {
      title: 'Bienvenue',
      subtitle: 'CONNECTEZ-VOUS POUR CONTINUER',
    },
    bootstrap: {
      title: 'Initialiser l’accès',
      subtitle: 'PREMIER COMPTE SUPER ADMINISTRATEUR',
    },
    invite: {
      title: 'Activer votre lien',
      subtitle: 'INVITATION VALIDÉE PAR LE SUPER ADMIN',
    },
    request: {
      title: 'Demander un accès',
      subtitle: 'SOUMIS À L’APPROBATION DU SUPER ADMIN',
    },
    reset: {
      title: 'Réinitialiser',
      subtitle: 'UTILISER UN JETON DU SUPER ADMIN',
    },
  };

  return (
    <div
      className={`relative min-h-screen overflow-hidden flex flex-col justify-between px-4 py-6 sm:px-6 transition-colors duration-300 ${
        darkMode
          ? 'bg-gradient-to-br from-[#071326] via-[#0B1E3B] to-[#081529] text-white'
          : 'bg-gradient-to-br from-[#EAF1FE] via-[#F5F8FF] to-[#E2ECFD] text-[#0B172A]'
      }`}
    >
      <SeoHead
        title="Connexion Administration — OSEF-RDC"
        description="Espace sécurisé d'administration OSEF-RDC réservé au personnel approuvé par le Super Administrateur."
      />

      {/* Soft Organic Sculpted Corner Shapes (Decorative Backdrop) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className={`absolute -top-24 -left-24 w-72 h-72 sm:w-96 sm:h-96 rounded-full border-[14px] ${
            darkMode
              ? 'bg-[#122D58]/45 border-[#2563EB]/25 shadow-[0_24px_60px_rgba(0,0,0,0.45)]'
              : 'bg-gradient-to-br from-white/90 to-[#DBE8FF]/80 border-[#60A5FA]/30 shadow-[0_24px_60px_rgba(59,130,246,0.16)]'
          }`}
        />
        <div
          className={`absolute top-1/3 -right-14 w-36 h-36 sm:w-48 sm:h-48 rounded-full ${
            darkMode
              ? 'bg-gradient-to-bl from-[#2563EB]/30 to-[#0F2442]/70'
              : 'bg-gradient-to-bl from-[#93C5FD]/55 to-[#DBEAFE]/90 shadow-[0_18px_40px_rgba(59,130,246,0.18)]'
          }`}
        />
        <div
          className={`absolute -bottom-24 -left-20 w-64 h-64 sm:w-80 sm:h-80 rounded-full border-[10px] ${
            darkMode
              ? 'bg-[#10284D]/40 border-[#3B82F6]/20'
              : 'bg-gradient-to-tr from-[#BFDBFE]/60 to-white/90 border-white/80 shadow-[0_20px_50px_rgba(59,130,246,0.15)]'
          }`}
        />
        <div
          className={`hidden sm:block absolute -bottom-28 -right-24 w-80 h-80 rounded-full border-[12px] ${
            darkMode
              ? 'bg-[#122D58]/40 border-[#2563EB]/20'
              : 'bg-gradient-to-tl from-[#DBEAFE]/80 to-white/95 border-white/90 shadow-[0_24px_60px_rgba(15,52,96,0.12)]'
          }`}
        />
      </div>

      {/* Top Strip: Back to Site & Theme Toggle */}
      <div className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between">
        <Link
          to="/"
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
            darkMode
              ? 'bg-white/10 text-slate-200 hover:bg-white/15 border border-white/15'
              : 'bg-white/80 text-[#0F3460] hover:bg-white border border-white shadow-sm'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Retour au site
        </Link>

        <button
          type="button"
          onClick={() => setDarkMode((d) => !d)}
          aria-label={darkMode ? 'Passer au thème clair' : 'Passer au thème sombre'}
          className={`h-10 w-10 rounded-2xl inline-flex items-center justify-center transition-colors cursor-pointer ${
            darkMode
              ? 'bg-[#13294B] text-[#F5B82E] border border-white/15 shadow-lg'
              : 'bg-white/90 text-[#0F3460] border border-white shadow-[0_8px_20px_rgba(15,52,96,0.1)] hover:bg-white'
          }`}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Centered Authentication Card */}
      <main className="relative z-10 max-w-[400px] w-full mx-auto my-6 space-y-6">
        {/* Elevated Official Logo Box */}
        <div className="flex flex-col items-center text-center space-y-4">
          <div
            className={`h-24 w-24 rounded-[26px] p-2.5 flex items-center justify-center transition-all ${
              darkMode
                ? 'bg-[#122646] border border-white/15 shadow-[0_18px_40px_rgba(0,0,0,0.45)]'
                : 'bg-white/90 border border-white shadow-[0_16px_38px_rgba(15,52,96,0.12)]'
            }`}
          >
            <img
              src={logoSrc}
              alt="Logo officiel OSEF-RDC"
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-2xl object-contain bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <h1
              className={`font-serif text-3xl font-bold tracking-tight ${
                darkMode ? 'text-white' : 'text-[#0B172A]'
              }`}
            >
              {headingByMode[mode].title}
            </h1>
            <p
              className={`text-[11px] font-medium uppercase tracking-[0.22em] ${
                darkMode ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              {headingByMode[mode].subtitle}
            </p>
          </div>
        </div>

        {/* Status / Feedback Messages */}
        {infoMessage && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-xs leading-relaxed border ${
              darkMode
                ? 'bg-[#1B6B4A]/25 border-[#1B6B4A]/50 text-emerald-200'
                : 'bg-[#E8F3EE] border-[#1B6B4A]/25 text-[#1B6B4A]'
            }`}
          >
            {infoMessage}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className={`rounded-2xl px-4 py-3 text-xs leading-relaxed border ${
              darkMode
                ? 'bg-red-950/50 border-red-500/40 text-red-200'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {error}
          </div>
        )}

        {loadingStatus ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Vérification de l’accès...
          </div>
        ) : mode === 'bootstrap' ? (
          <form onSubmit={handleBootstrap} className="space-y-3.5">
            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <User className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                required
                aria-label="Nom complet"
                placeholder="Nom complet (ex. Mme KAJURU KASISI Alice)"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="email"
                required
                aria-label="Email institutionnel"
                placeholder="osefbukavu.rdc18@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                aria-label="Mot de passe"
                placeholder="Mot de passe (8+ caractères)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Masquer' : 'Afficher'}
                className="text-slate-400 hover:text-[#1D6CE0] cursor-pointer"
              >
                {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-between rounded-full bg-gradient-to-r from-[#0F4C9C] via-[#1B64D8] to-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(27,100,216,0.34)] hover:brightness-105 transition-all cursor-pointer"
            >
              <span className="w-6" aria-hidden="true" />
              <span>{submitting ? 'Création en cours...' : 'Créer le Super Admin'}</span>
              <span className="h-7 w-7 rounded-full bg-white/20 inline-flex items-center justify-center">
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          </form>
        ) : mode === 'invite' ? (
          <form onSubmit={handleAcceptInvite} className="space-y-3.5">
            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="email"
                required
                aria-label="Email invité"
                placeholder="Votre adresse email autorisée"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                required
                aria-label="Code d'invitation"
                placeholder="Jeton du lien d'invitation"
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                className="w-full bg-transparent text-xs font-mono focus:outline-none"
              />
            </div>

            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                aria-label="Nouveau mot de passe"
                placeholder="Choisir votre mot de passe (8+ car.)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Masquer' : 'Afficher'}
                className="text-slate-400 hover:text-[#1D6CE0] cursor-pointer"
              >
                {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-between rounded-full bg-gradient-to-r from-[#0F4C9C] via-[#1B64D8] to-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(27,100,216,0.34)] hover:brightness-105 transition-all cursor-pointer"
            >
              <span className="w-6" aria-hidden="true" />
              <span>{submitting ? 'Activation...' : 'Activer et se connecter'}</span>
              <span className="h-7 w-7 rounded-full bg-white/20 inline-flex items-center justify-center">
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full text-center text-xs font-medium text-[#1D6CE0] hover:underline cursor-pointer pt-1"
            >
              Retour à la connexion
            </button>
          </form>
        ) : mode === 'request' ? (
          <form onSubmit={handleRequestAccess} className="space-y-3.5">
            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <User className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                required
                aria-label="Nom complet"
                placeholder="Nom et prénom complets *"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="email"
                required
                aria-label="Adresse email"
                placeholder="Adresse email professionnelle *"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <div className={`rounded-2xl px-4 py-2.5 transition-colors ${inputBoxClass}`}>
              <select
                value={requestedRole}
                onChange={(e) => setRequestedRole(e.target.value as 'editor' | 'comm_manager')}
                aria-label="Fonction demandée"
                className={`w-full bg-transparent text-sm focus:outline-none ${
                  darkMode ? 'text-white [&>option]:text-slate-900' : 'text-[#0F172A]'
                }`}
              >
                <option value="editor">Éditeur de contenu / Terrain</option>
                <option value="comm_manager">Responsable communication</option>
              </select>
            </div>

            <div className={`rounded-2xl px-4 py-2.5 transition-colors ${inputBoxClass}`}>
              <input
                type="text"
                aria-label="Fonction ou antenne"
                placeholder="Poste / Antenne (ex. Bureau Bukavu ou Uvira)"
                value={requestNote}
                onChange={(e) => setRequestNote(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-between rounded-full bg-gradient-to-r from-[#0F4C9C] via-[#1B64D8] to-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(27,100,216,0.34)] hover:brightness-105 transition-all cursor-pointer"
            >
              <span className="w-6" aria-hidden="true" />
              <span>{submitting ? 'Envoi...' : 'Demander l’approbation'}</span>
              <span className="h-7 w-7 rounded-full bg-white/20 inline-flex items-center justify-center">
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full text-center text-xs font-medium text-[#1D6CE0] hover:underline cursor-pointer pt-1"
            >
              Déjà approuvé ? Se connecter
            </button>
          </form>
        ) : mode === 'reset' ? (
          <form onSubmit={handleResetPassword} className="space-y-3.5">
            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="email"
                required
                aria-label="Email du compte"
                placeholder="Email du compte"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                required
                aria-label="Jeton de réinitialisation"
                placeholder="Jeton remis par le Super Admin"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full bg-transparent text-xs font-mono focus:outline-none"
              />
            </div>

            <div className={`flex items-center gap-3 rounded-full px-4 py-3 transition-colors ${inputBoxClass}`}>
              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                aria-label="Nouveau mot de passe"
                placeholder="Nouveau mot de passe (8+ car.)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Masquer' : 'Afficher'}
                className="text-slate-400 hover:text-[#1D6CE0] cursor-pointer"
              >
                {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-between rounded-full bg-gradient-to-r from-[#0F4C9C] via-[#1B64D8] to-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(27,100,216,0.34)] hover:brightness-105 transition-all cursor-pointer"
            >
              <span className="w-6" aria-hidden="true" />
              <span>{submitting ? 'Mise à jour...' : 'Valider le mot de passe'}</span>
              <span className="h-7 w-7 rounded-full bg-white/20 inline-flex items-center justify-center">
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full text-center text-xs font-medium text-[#1D6CE0] hover:underline cursor-pointer pt-1"
            >
              Retour à la connexion
            </button>
          </form>
        ) : (
          /* Standard Login Mode matching user mockup */
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-3">
              <div className={`flex items-center gap-3 rounded-full px-4 py-3.5 transition-colors ${inputBoxClass}`}>
                <User className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  id="login-email"
                  type="email"
                  required={!authStatus?.envPasscodeActive}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Adresse email professionnelle"
                  className="w-full bg-transparent text-sm focus:outline-none"
                />
              </div>

              <div className={`flex items-center gap-3 rounded-full px-4 py-3.5 transition-colors ${inputBoxClass}`}>
                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  id="login-pwd"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mot de passe"
                  className="w-full bg-transparent text-sm focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="text-slate-400 hover:text-[#1D6CE0] cursor-pointer"
                >
                  {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-1 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={rememberEmail}
                  onClick={() => setRememberEmail((v) => !v)}
                  className={`h-4 w-4 rounded flex items-center justify-center border transition-colors cursor-pointer ${
                    rememberEmail
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : darkMode
                        ? 'bg-white/10 border-white/25'
                        : 'bg-white border-slate-300'
                  }`}
                >
                  {rememberEmail && <Check className="w-3 h-3" />}
                </button>
                <span className={darkMode ? 'text-slate-300' : 'text-slate-600'}>
                  Se souvenir de moi
                </span>
              </label>

              <button
                type="button"
                onClick={() => switchMode('reset')}
                className="font-semibold text-[#1D6CE0] hover:underline cursor-pointer"
              >
                Mot de passe oublié ?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-between rounded-full bg-gradient-to-r from-[#0F4C9C] via-[#1B64D8] to-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(27,100,216,0.34)] hover:brightness-105 transition-all cursor-pointer"
            >
              <span className="w-7" aria-hidden="true" />
              <span>{submitting ? 'Connexion...' : 'Se connecter'}</span>
              <span className="h-7 w-7 rounded-full bg-white/20 inline-flex items-center justify-center">
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          </form>
        )}

        {/* Super Admin Invitation & Approval Actions */}
        {!loadingStatus && mode !== 'bootstrap' && (
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-3">
              <div className={`h-px flex-1 ${darkMode ? 'bg-white/15' : 'bg-slate-300/70'}`} />
              <span
                className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${
                  darkMode ? 'text-slate-400' : 'text-slate-400'
                }`}
              >
                Accès sur approbation Super Admin
              </span>
              <div className={`h-px flex-1 ${darkMode ? 'bg-white/15' : 'bg-slate-300/70'}`} />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => switchMode('invite')}
                className={`rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                  mode === 'invite'
                    ? 'bg-[#1D6CE0] text-white shadow-md'
                    : darkMode
                      ? 'bg-[#122646] border border-white/15 text-slate-200 hover:bg-[#19335E]'
                      : 'bg-white/85 border border-white text-[#0F3460] shadow-[0_8px_20px_rgba(15,52,96,0.08)] hover:bg-white'
                }`}
              >
                <Link2 className="w-4 h-4 text-current" />
                <span>Lien reçu</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('request')}
                className={`rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                  mode === 'request'
                    ? 'bg-[#1D6CE0] text-white shadow-md'
                    : darkMode
                      ? 'bg-[#122646] border border-white/15 text-slate-200 hover:bg-[#19335E]'
                      : 'bg-white/85 border border-white text-[#0F3460] shadow-[0_8px_20px_rgba(15,52,96,0.08)] hover:bg-white'
                }`}
              >
                <UserPlus className="w-4 h-4 text-current" />
                <span>Demander accès</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('reset')}
                className={`rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                  mode === 'reset'
                    ? 'bg-[#1D6CE0] text-white shadow-md'
                    : darkMode
                      ? 'bg-[#122646] border border-white/15 text-slate-200 hover:bg-[#19335E]'
                      : 'bg-white/85 border border-white text-[#0F3460] shadow-[0_8px_20px_rgba(15,52,96,0.08)] hover:bg-white'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-current" />
                <span>Jeton admin</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Subtle Institutional Footer Tagline */}
      <footer className="relative z-10 max-w-5xl w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 text-[10px] font-medium uppercase tracking-[0.2em]">
        <span className={darkMode ? 'text-slate-400' : 'text-slate-500'}>
          Protéger • Défendre • Accompagner
        </span>
        <span className={darkMode ? 'text-slate-400' : 'text-slate-400'}>
          OSEF-RDC • Accès contrôlé par le Super Administrateur
        </span>
      </footer>
    </div>
  );
}
