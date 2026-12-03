import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Lock, X } from 'lucide-react';
import type { AuthDrawerMode, AuthUser } from '../types/auth';

interface StoredLocalAccount {
  id: string;
  name: string;
  email: string;
  password: string;
}

interface StoredGoogleAccount {
  id: string;
  name: string;
  email: string;
  lastUsedAt: string;
}

interface GoogleAuthBridgeMessage {
  type: 'MINISEARCH_GOOGLE_AUTH_SUCCESS' | 'MINISEARCH_GOOGLE_AUTH_CANCEL';
  payload?: {
    externalId?: string;
    name?: string;
    email?: string;
  };
}

interface GooglePopupWindow extends Window {
  __initMiniSearchGooglePopup?: (
    accounts: StoredGoogleAccount[],
    isDark: boolean,
    openerOrigin: string,
  ) => void;
}

const ACCOUNTS_STORAGE_KEY = 'minisearch-local-accounts';
const GOOGLE_ACCOUNTS_STORAGE_KEY = 'minisearch-google-accounts';
const GOOGLE_AUTH_BRIDGE_KEY = 'minisearch-google-auth-bridge';

function loadLocalAccounts(): StoredLocalAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalAccounts(accounts: StoredLocalAccount[]): void {
  try {
    window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function deriveNameFromEmail(email: string): string {
  const localPart = email.split('@')[0] ?? 'User';
  const cleaned = localPart
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
  return cleaned || 'Google User';
}

function loadGoogleAccounts(): StoredGoogleAccount[] {
  try {
    const raw = window.localStorage.getItem(GOOGLE_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const deduped: StoredGoogleAccount[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.email === 'string'
      ) {
        const key = item.email.trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        deduped.push({
          id: item.id,
          name: item.name.trim() || deriveNameFromEmail(key),
          email: key,
          lastUsedAt:
            typeof item.lastUsedAt === 'string'
              ? item.lastUsedAt
              : new Date().toISOString(),
        });
      }
    }
    return deduped;
  } catch {
    return [];
  }
}

function saveGoogleAccounts(accounts: StoredGoogleAccount[]): void {
  try {
    window.localStorage.setItem(
      GOOGLE_ACCOUNTS_STORAGE_KEY,
      JSON.stringify(accounts),
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function upsertGoogleAccount(params: {
  externalId?: string;
  name?: string;
  email: string;
}): AuthUser {
  const normalizedEmail = params.email.trim().toLowerCase();
  const resolvedName =
    params.name && params.name.trim().length > 0
      ? params.name.trim()
      : deriveNameFromEmail(normalizedEmail);
  const nowIso = new Date().toISOString();

  const existingAccounts = loadGoogleAccounts();
  const existingIndex = existingAccounts.findIndex(
    (acc) => acc.email.toLowerCase() === normalizedEmail,
  );

  let resolvedId =
    existingIndex >= 0
      ? existingAccounts[existingIndex].id
      : params.externalId
        ? `google-${params.externalId}`
        : `google-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (
    existingIndex >= 0 &&
    params.externalId &&
    !resolvedId.startsWith('google-')
  ) {
    resolvedId = `google-${params.externalId}`;
  }

  const nextAccount: StoredGoogleAccount = {
    id: resolvedId,
    name: resolvedName,
    email: normalizedEmail,
    lastUsedAt: nowIso,
  };

  const remaining = existingAccounts.filter(
    (acc) => acc.email.toLowerCase() !== normalizedEmail,
  );
  saveGoogleAccounts([nextAccount, ...remaining]);

  return {
    id: nextAccount.id,
    name: nextAccount.name,
    email: nextAccount.email,
    provider: 'google',
    signedIn: true,
    signedInAt: nowIso,
  };
}

const STATIC_GOOGLE_POPUP_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sign in with Google — MiniSearch</title>
  <style>
    :root {
      --bg: #FBF9F5;
      --surface: #F4F1EA;
      --surface-elevated: #ECE7DC;
      --border: #C8C1B4;
      --text: #14151A;
      --muted: #525560;
      --subtle: #737784;
      --cobalt: #2563EB;
      --cobalt-hover: #1D4ED8;
      --danger: #DC2626;
    }
    html[data-theme="dark"] {
      --bg: #08080A;
      --surface: #0D0E12;
      --surface-elevated: #14161D;
      --border: rgba(255, 255, 255, 0.14);
      --text: #F4F5F7;
      --muted: #A1A7B3;
      --subtle: #7A808E;
      --danger: #EF4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      height: 52px;
      padding: 0 20px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13px;
      font-weight: 600;
    }
    .cancel-top {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--muted);
      border-radius: 6px;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }
    .cancel-top:hover {
      color: var(--text);
    }
    .main {
      flex: 1;
      padding: 24px 20px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 600;
      letter-spacing: -0.02em;
    }
    .subtitle {
      margin: 4px 0 0;
      font-size: 12.5px;
      line-height: 1.5;
      color: var(--muted);
    }
    .section-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--subtle);
      margin-bottom: 6px;
      display: block;
    }
    .account-list {
      list-style: none;
      margin: 0;
      padding: 0;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface);
      overflow: hidden;
    }
    .account-list li + li {
      border-top: 1px solid var(--border);
    }
    .account-btn {
      width: 100%;
      border: 0;
      background: transparent;
      color: var(--text);
      padding: 10px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      text-align: left;
      cursor: pointer;
    }
    .account-btn:hover {
      background: rgba(37, 99, 235, 0.08);
    }
    .account-left {
      display: flex;
      align-items: center;
      gap: 11px;
      min-width: 0;
    }
    .avatar {
      width: 32px;
      height: 32px;
      border-radius: 9999px;
      background: var(--cobalt);
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 600;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .acc-meta { min-width: 0; }
    .acc-name {
      font-size: 13px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .acc-email {
      font-size: 11.5px;
      color: var(--muted);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .card {
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface);
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .card-title {
      font-size: 12.5px;
      font-weight: 600;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    label {
      font-size: 12px;
      font-weight: 500;
      color: var(--text);
    }
    input {
      width: 100%;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--surface-elevated);
      color: var(--text);
      padding: 9px 11px;
      font-size: 13px;
      outline: none;
    }
    input:focus {
      border-color: var(--cobalt);
    }
    .error {
      display: none;
      border: 1px solid rgba(239, 68, 68, 0.45);
      background: rgba(239, 68, 68, 0.08);
      color: var(--danger);
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 12px;
    }
    .actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 4px;
    }
    .btn-primary {
      width: 100%;
      border: 0;
      border-radius: 6px;
      background: var(--cobalt);
      color: #FFFFFF;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-primary:hover {
      background: var(--cobalt-hover);
    }
    .footer {
      border-top: 1px solid var(--border);
      padding: 12px 20px;
      font-size: 11px;
      color: var(--subtle);
      background: var(--surface);
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
      </svg>
      <span>Sign in with Google</span>
    </div>
    <button type="button" id="cancel-btn" class="cancel-top">Cancel</button>
  </header>

  <main class="main">
    <div>
      <h1 id="popup-heading">Continue to MiniSearch</h1>
      <p class="subtitle">Choose an existing Google account or enter your Google email to sign in.</p>
    </div>

    <div id="saved-section" style="display: none;">
      <span class="section-label">Google Accounts</span>
      <ul id="saved-list" class="account-list"></ul>
    </div>

    <form id="google-form" class="card" novalidate>
      <span id="form-title" class="card-title">Use a Google account</span>
      <div id="form-error" class="error" role="alert"></div>

      <div class="field">
        <label for="g-email">Google Email</label>
        <input id="g-email" type="email" autocomplete="email" placeholder="name@gmail.com" />
      </div>

      <div class="field">
        <label for="g-name">Display Name (optional)</label>
        <input id="g-name" type="text" autocomplete="name" placeholder="Derived automatically from email" />
      </div>

      <div class="actions">
        <button type="submit" class="btn-primary">Continue with Google</button>
      </div>
    </form>
  </main>

  <footer class="footer">
    Authentication returns securely to your MiniSearch workspace window.
  </footer>

  <script>
    (function () {
      var targetOrigin = '*';
      var BRIDGE_KEY = 'minisearch-google-auth-bridge';

      function notifyOpener(msg) {
        try {
          window.localStorage.setItem(
            BRIDGE_KEY,
            JSON.stringify({ ts: Date.now(), message: msg })
          );
        } catch (e) {}

        if (window.opener && !window.opener.closed) {
          try {
            window.opener.postMessage(msg, targetOrigin || '*');
          } catch (e) {
            try {
              window.opener.postMessage(msg, '*');
            } catch (e2) {}
          }
        }
      }

      function completeAuth(payload) {
        notifyOpener({
          type: 'MINISEARCH_GOOGLE_AUTH_SUCCESS',
          payload: payload
        });
        window.close();
      }

      function cancelAuth() {
        notifyOpener({ type: 'MINISEARCH_GOOGLE_AUTH_CANCEL' });
        window.close();
      }

      document.getElementById('cancel-btn').addEventListener('click', cancelAuth);

      window.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') {
          cancelAuth();
        }
      });

      document.getElementById('google-form').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var emailInput = document.getElementById('g-email');
        var nameInput = document.getElementById('g-name');
        var errBox = document.getElementById('form-error');
        var rawEmail = (emailInput.value || '').trim().toLowerCase();
        var rawName = (nameInput.value || '').trim();

        if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(rawEmail)) {
          errBox.textContent = 'Enter a valid Google email address.';
          errBox.style.display = 'block';
          emailInput.focus();
          return;
        }

        errBox.style.display = 'none';
        completeAuth({
          email: rawEmail,
          name: rawName
        });
      });

      window.__initMiniSearchGooglePopup = function (accounts, isDark, openerOrigin) {
        if (openerOrigin) {
          targetOrigin = openerOrigin;
        }
        document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');

        var savedSection = document.getElementById('saved-section');
        var savedList = document.getElementById('saved-list');
        var heading = document.getElementById('popup-heading');
        var formTitle = document.getElementById('form-title');
        var emailInput = document.getElementById('g-email');

        savedList.textContent = '';

        if (Array.isArray(accounts) && accounts.length > 0) {
          savedSection.style.display = 'block';
          heading.textContent = 'Choose a Google account';
          formTitle.textContent = 'Use another Google account';

          accounts.forEach(function (acc) {
            var li = document.createElement('li');
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'account-btn';

            var left = document.createElement('div');
            left.className = 'account-left';

            var avatar = document.createElement('span');
            avatar.className = 'avatar';
            avatar.textContent = ((acc.name || 'G').charAt(0) || 'G').toUpperCase();

            var meta = document.createElement('div');
            meta.className = 'acc-meta';

            var nameEl = document.createElement('div');
            nameEl.className = 'acc-name';
            nameEl.textContent = acc.name || acc.email;

            var emailEl = document.createElement('div');
            emailEl.className = 'acc-email';
            emailEl.textContent = acc.email;

            meta.appendChild(nameEl);
            meta.appendChild(emailEl);
            left.appendChild(avatar);
            left.appendChild(meta);
            btn.appendChild(left);

            btn.addEventListener('click', function () {
              completeAuth({
                externalId: String(acc.id || '').replace(/^google-/, ''),
                name: acc.name,
                email: acc.email
              });
            });

            li.appendChild(btn);
            savedList.appendChild(li);
          });
        } else {
          savedSection.style.display = 'none';
          heading.textContent = 'Continue to MiniSearch';
          formTitle.textContent = 'Sign in with Google';
          setTimeout(function () {
            emailInput.focus();
          }, 40);
        }
      };
    })();
  </script>
</body>
</html>`;

function GoogleLogo({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

interface AuthDrawerProps {
  isOpen: boolean;
  initialMode: AuthDrawerMode;
  quotaBlocked: boolean;
  hasPendingAction: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

export function AuthDrawer({
  isOpen,
  initialMode,
  quotaBlocked,
  hasPendingAction,
  onClose,
  onSuccess,
}: AuthDrawerProps) {
  const [mode, setMode] = useState<AuthDrawerMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isGooglePending, setIsGooglePending] = useState(false);
  const [popupBlockedFallback, setPopupBlockedFallback] = useState(false);
  const [fallbackGoogleEmail, setFallbackGoogleEmail] = useState('');

  const emailInputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<Window | null>(null);
  const popupPollTimerRef = useRef<number | null>(null);
  const isSubmittingRef = useRef(false);
  const hasCompletedPopupAuthRef = useRef(false);

  const clearPopupResources = useCallback(() => {
    if (popupPollTimerRef.current !== null) {
      window.clearInterval(popupPollTimerRef.current);
      popupPollTimerRef.current = null;
    }
    popupRef.current = null;
  }, []);

  const completeGoogleSignIn = useCallback(
    (params: { externalId?: string; name?: string; email: string }) => {
      if (isSubmittingRef.current || hasCompletedPopupAuthRef.current) return;
      isSubmittingRef.current = true;
      hasCompletedPopupAuthRef.current = true;
      clearPopupResources();

      try {
        window.localStorage.removeItem(GOOGLE_AUTH_BRIDGE_KEY);
      } catch {
        // Ignore storage errors
      }

      try {
        const signedInUser = upsertGoogleAccount(params);
        setErrorMessage(null);
        setPopupBlockedFallback(false);
        setFallbackGoogleEmail('');
        setIsGooglePending(false);
        onSuccess(signedInUser);
      } finally {
        isSubmittingRef.current = false;
      }
    },
    [clearPopupResources, onSuccess],
  );

  // Reset form state whenever drawer opens/closes or initialMode changes
  useEffect(() => {
    setMode(initialMode);
    setErrorMessage(null);
    setPopupBlockedFallback(false);
    setFallbackGoogleEmail('');
    setIsGooglePending(false);
    isSubmittingRef.current = false;
    hasCompletedPopupAuthRef.current = false;
    if (!isOpen) {
      if (popupRef.current && !popupRef.current.closed) {
        try {
          popupRef.current.close();
        } catch {
          // Ignore cross-origin close errors
        }
      }
      clearPopupResources();
    }
  }, [clearPopupResources, initialMode, isOpen]);

  // Listen for postMessage and localStorage bridge sync from the Google pop-up window
  useEffect(() => {
    if (!isOpen) return;

    const handleBridgePayload = (msg: GoogleAuthBridgeMessage | null) => {
      if (!msg || typeof msg.type !== 'string') return;
      if (msg.type === 'MINISEARCH_GOOGLE_AUTH_CANCEL') {
        clearPopupResources();
        setIsGooglePending(false);
        return;
      }
      if (
        msg.type === 'MINISEARCH_GOOGLE_AUTH_SUCCESS' &&
        msg.payload?.email &&
        isValidEmail(msg.payload.email)
      ) {
        completeGoogleSignIn({
          externalId: msg.payload.externalId,
          name: msg.payload.name,
          email: msg.payload.email,
        });
      }
    };

    const handleWindowMessage = (event: MessageEvent) => {
      const fromExpectedOrigin = event.origin === window.location.origin;
      const fromPopupSource =
        popupRef.current !== null && event.source === popupRef.current;
      if (!fromExpectedOrigin && !fromPopupSource) {
        return;
      }
      const data = event.data as GoogleAuthBridgeMessage | null;
      handleBridgePayload(data);
    };

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key !== GOOGLE_AUTH_BRIDGE_KEY || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as {
          message?: GoogleAuthBridgeMessage;
        };
        handleBridgePayload(parsed.message ?? null);
      } catch {
        // Ignore malformed bridge events
      }
    };

    window.addEventListener('message', handleWindowMessage);
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('message', handleWindowMessage);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [clearPopupResources, completeGoogleSignIn, isOpen]);

  // Keyboard Escape and focus management
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const timer = window.setTimeout(() => {
      emailInputRef.current?.focus();
    }, 80);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(timer);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      clearPopupResources();
    };
  }, [clearPopupResources]);

  const handleOpenGooglePopup = () => {
    if (isGooglePending || isSubmittingRef.current) return;
    hasCompletedPopupAuthRef.current = false;
    setErrorMessage(null);
    setPopupBlockedFallback(false);

    const width = 500;
    const height = 620;
    const dualScreenLeft = window.screenLeft ?? window.screenX ?? 0;
    const dualScreenTop = window.screenTop ?? window.screenY ?? 0;
    const viewportWidth =
      window.innerWidth ||
      document.documentElement.clientWidth ||
      window.screen.width;
    const viewportHeight =
      window.innerHeight ||
      document.documentElement.clientHeight ||
      window.screen.height;
    const left = Math.max(
      0,
      Math.round(dualScreenLeft + (viewportWidth - width) / 2),
    );
    const top = Math.max(
      0,
      Math.round(dualScreenTop + (viewportHeight - height) / 2),
    );

    const features = `width=${width},height=${height},left=${left},top=${top},popup=yes,resizable=yes,scrollbars=yes`;

    let popup: Window | null = null;
    try {
      popup = window.open('', 'minisearch_google_auth', features);
    } catch {
      popup = null;
    }

    if (!popup || popup.closed || typeof popup.closed === 'undefined') {
      clearPopupResources();
      setIsGooglePending(false);
      setPopupBlockedFallback(true);
      setErrorMessage(
        'Pop-up window was blocked by your browser or preview sandbox. Allow pop-ups to retry, or enter your Google email below.',
      );
      return;
    }

    try {
      const isDark = document.documentElement.classList.contains('dark');
      const savedAccounts = loadGoogleAccounts();

      popup.document.open();
      popup.document.write(STATIC_GOOGLE_POPUP_HTML);
      popup.document.close();

      (popup as GooglePopupWindow).__initMiniSearchGooglePopup?.(
        savedAccounts,
        isDark,
        window.location.origin,
      );
      popup.focus();
    } catch {
      try {
        popup.close();
      } catch {
        // Ignore close errors
      }
      clearPopupResources();
      setIsGooglePending(false);
      setPopupBlockedFallback(true);
      setErrorMessage(
        'Pop-up access is restricted in this preview environment. Allow pop-ups or continue with your Google email below.',
      );
      return;
    }

    popupRef.current = popup;
    setIsGooglePending(true);

    popupPollTimerRef.current = window.setInterval(() => {
      const activePopup = popupRef.current;
      if (!activePopup || activePopup.closed) {
        clearPopupResources();
        setIsGooglePending(false);
      }
    }, 350);
  };

  const handleFallbackGoogleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    const normalizedEmail = fallbackGoogleEmail.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      setErrorMessage('Enter a valid Google email address.');
      return;
    }
    completeGoogleSignIn({
      email: normalizedEmail,
      name: deriveNameFromEmail(normalizedEmail),
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmittingRef.current) return;
    setErrorMessage(null);

    const normalizedEmail = email.trim().toLowerCase();

    if (mode === 'signup' && name.trim().length < 2) {
      setErrorMessage('Enter your name (at least 2 characters).');
      return;
    }

    if (!isValidEmail(normalizedEmail)) {
      setErrorMessage('Enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    const accounts = loadLocalAccounts();

    if (mode === 'signup') {
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.');
        return;
      }

      const existing = accounts.find(
        (acc) => acc.email.toLowerCase() === normalizedEmail,
      );
      if (existing) {
        setErrorMessage(
          'An account with this email already exists. Switch to Log In.',
        );
        return;
      }

      isSubmittingRef.current = true;
      try {
        const newAccount: StoredLocalAccount = {
          id: `local-${Date.now()}`,
          name: name.trim(),
          email: normalizedEmail,
          password,
        };
        saveLocalAccounts([...accounts, newAccount]);

        onSuccess({
          id: newAccount.id,
          name: newAccount.name,
          email: newAccount.email,
          provider: 'local',
          signedIn: true,
          signedInAt: new Date().toISOString(),
        });
      } finally {
        isSubmittingRef.current = false;
      }
      return;
    }

    const matched = accounts.find(
      (acc) => acc.email.toLowerCase() === normalizedEmail,
    );
    if (!matched) {
      setErrorMessage(
        'No account found for that email. Create an account or Continue with Google.',
      );
      return;
    }

    if (matched.password !== password) {
      setErrorMessage('Incorrect password for this account.');
      return;
    }

    isSubmittingRef.current = true;
    try {
      onSuccess({
        id: matched.id,
        name: matched.name,
        email: matched.email,
        provider: 'local',
        signedIn: true,
        signedInAt: new Date().toISOString(),
      });
    } finally {
      isSubmittingRef.current = false;
    }
  };

  return (
    <div
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        isOpen
          ? 'pointer-events-auto opacity-100'
          : 'pointer-events-none opacity-0'
      }`}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
      />

      {/* Left-Sliding Drawer Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={
          mode === 'signin'
            ? 'Sign in to MiniSearch'
            : 'Create MiniSearch account'
        }
        className="kestrel-spring fixed inset-y-0 left-0 flex w-full max-w-[420px] flex-col border-r shadow-2xl"
        style={{
          backgroundColor: 'var(--kestrel-bg)',
          borderColor: 'var(--kestrel-border-strong)',
          transform: isOpen ? 'translateX(0)' : 'translateX(-100%)',
        }}
      >
        {/* Drawer Header */}
        <div
          className="flex h-14 items-center justify-between border-b px-6"
          style={{ borderColor: 'var(--kestrel-border)' }}
        >
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            <span
              className="text-sm font-semibold tracking-tight"
              style={{ color: 'var(--kestrel-text)' }}
            >
              MiniSearch Account
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account drawer"
            className="kestrel-btn-glass rounded-[6px] p-1.5 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6">
          {/* Search Limit Prompt */}
          {quotaBlocked && (
            <div
              role="status"
              className="rounded-[7px] border p-3.5"
              style={{
                borderColor: 'rgba(239, 68, 68, 0.45)',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
              }}
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#EF4444]"
                  aria-hidden="true"
                />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold text-[#DC2626] dark:text-[#EF4444]">
                    Sign in required to continue searching
                  </p>
                  <p
                    className="mt-1"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    {hasPendingAction
                      ? 'You have reached the guest search limit. Sign in or create an account and your search will run automatically.'
                      : 'You have reached the guest search limit. Sign in or create an account to continue searching without limits.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div>
            <h2
              className="text-xl font-semibold tracking-tight"
              style={{ color: 'var(--kestrel-text)' }}
            >
              {mode === 'signin' ? 'Sign in to continue' : 'Create your account'}
            </h2>
            <p
              className="mt-1 text-xs leading-relaxed"
              style={{ color: 'var(--kestrel-text-muted)' }}
            >
              Sign in to unlock unlimited searches and local corpus analysis in
              your browser.
            </p>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="relative grid grid-cols-2 rounded-[7px] p-0.5"
            style={{
              backgroundColor: 'var(--kestrel-surface-elevated)',
              border: '1px solid var(--kestrel-border)',
            }}
          >
            <span
              aria-hidden="true"
              className="kestrel-spring pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-[5px] bg-[#2563EB]/90"
              style={{
                transform:
                  mode === 'signup' ? 'translateX(100%)' : 'translateX(0%)',
                boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.25)',
              }}
            />
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setErrorMessage(null);
              }}
              className={`kestrel-tactile relative z-10 rounded-[5px] py-1.5 text-xs font-medium transition-colors ${
                mode === 'signin'
                  ? 'text-white'
                  : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setErrorMessage(null);
              }}
              className={`kestrel-tactile relative z-10 rounded-[5px] py-1.5 text-xs font-medium transition-colors ${
                mode === 'signup'
                  ? 'text-white'
                  : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Inline Validation / Pop-Up Error */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[6px] border px-3 py-2.5 text-xs text-[#DC2626] dark:text-[#EF4444]"
              style={{
                borderColor: 'rgba(239, 68, 68, 0.45)',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
              }}
            >
              <AlertCircle
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Email / Password Auth Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-name"
                  className="text-xs font-medium"
                  style={{ color: 'var(--kestrel-text)' }}
                >
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="rounded-[6px] border px-3 py-2 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                  style={{
                    backgroundColor: 'var(--kestrel-surface)',
                    borderColor: 'var(--kestrel-border)',
                    color: 'var(--kestrel-text)',
                  }}
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="auth-email"
                className="text-xs font-medium"
                style={{ color: 'var(--kestrel-text)' }}
              >
                Email Address
              </label>
              <input
                ref={emailInputRef}
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="rounded-[6px] border px-3 py-2 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                style={{
                  backgroundColor: 'var(--kestrel-surface)',
                  borderColor: 'var(--kestrel-border)',
                  color: 'var(--kestrel-text)',
                }}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="auth-password"
                className="text-xs font-medium"
                style={{ color: 'var(--kestrel-text)' }}
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={
                  mode === 'signin' ? 'current-password' : 'new-password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="rounded-[6px] border px-3 py-2 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                style={{
                  backgroundColor: 'var(--kestrel-surface)',
                  borderColor: 'var(--kestrel-border)',
                  color: 'var(--kestrel-text)',
                }}
              />
            </div>

            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="text-xs font-medium"
                  style={{ color: 'var(--kestrel-text)' }}
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="rounded-[6px] border px-3 py-2 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                  style={{
                    backgroundColor: 'var(--kestrel-surface)',
                    borderColor: 'var(--kestrel-border)',
                    color: 'var(--kestrel-text)',
                  }}
                />
              </div>
            )}

            <button
              type="submit"
              className="kestrel-btn-primary mt-1 flex w-full items-center justify-center gap-2 rounded-[6px] px-4 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              <span>
                {mode === 'signin' ? 'Sign In' : 'Create Account'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          {/* Divider */}
          <div className="relative flex items-center py-1">
            <div
              className="w-full border-t"
              style={{ borderColor: 'var(--kestrel-border-subtle)' }}
            />
            <span
              className="shrink-0 px-3 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--kestrel-bg)',
                color: 'var(--kestrel-text-subtle)',
              }}
            >
              or
            </span>
            <div
              className="w-full border-t"
              style={{ borderColor: 'var(--kestrel-border-subtle)' }}
            />
          </div>

          {/* Continue with Google Pop-Up Trigger */}
          <button
            type="button"
            disabled={isGooglePending}
            onClick={handleOpenGooglePopup}
            className="kestrel-btn-glass flex w-full items-center justify-center gap-2.5 rounded-[6px] border border-[var(--kestrel-border-strong)] bg-[var(--kestrel-surface-elevated)] px-4 py-2.5 text-xs font-medium text-[var(--kestrel-text)] transition-all duration-150 hover:border-[#2563EB] hover:bg-[var(--kestrel-btn-glass-hover)] hover:text-[#2563EB] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <GoogleLogo className="h-[18px] w-[18px] shrink-0" />
            <span>
              {isGooglePending
                ? 'Waiting for Google pop-up...'
                : 'Continue with Google'}
            </span>
          </button>

          {/* Pop-Up Blocked / Sandboxed Fallback (shown ONLY if pop-up fails to open) */}
          {popupBlockedFallback && (
            <form
              onSubmit={handleFallbackGoogleSubmit}
              className="flex flex-col gap-2.5 rounded-[7px] border p-3.5"
              style={{
                backgroundColor: 'var(--kestrel-surface)',
                borderColor: 'var(--kestrel-border)',
              }}
              noValidate
            >
              <label
                htmlFor="google-fallback-email"
                className="text-xs font-medium"
                style={{ color: 'var(--kestrel-text)' }}
              >
                Google Email Fallback
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="google-fallback-email"
                  type="email"
                  value={fallbackGoogleEmail}
                  onChange={(e) => setFallbackGoogleEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="min-w-0 flex-1 rounded-[6px] border px-2.5 py-1.5 text-xs transition-colors focus:border-[#2563EB] focus:outline-none"
                  style={{
                    backgroundColor: 'var(--kestrel-surface-elevated)',
                    borderColor: 'var(--kestrel-border-strong)',
                    color: 'var(--kestrel-text)',
                  }}
                />
                <button
                  type="submit"
                  className="kestrel-btn-primary shrink-0 rounded-[6px] px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                >
                  Sign In
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Drawer Footer */}
        <div
          className="border-t px-6 py-3.5 text-xs"
          style={{
            borderColor: 'var(--kestrel-border)',
            color: 'var(--kestrel-text-subtle)',
          }}
        >
          Session and indexed files remain strictly local in your browser.
        </div>
      </aside>
    </div>
  );
}
