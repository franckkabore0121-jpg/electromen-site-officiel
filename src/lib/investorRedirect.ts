export const DEFAULT_INVESTOR_DEEP_LINK = 'electromen://investor';
export const DEFAULT_ANDROID_INVESTOR_INTENT =
  'intent://investor#Intent;scheme=electromen;package=com.electromen.app;end';

const ALLOWED_DEEP_LINK_SCHEMES = new Set([
  'electromen:',
  'com.electromen.app:',
  'intent:',
]);

const ALLOWED_HTTP_SCHEMES = new Set(['https:', 'http:']);

const BLOCKED_SCHEME_PATTERN = /^(javascript|data|vbscript|file|blob):/i;

const EXPECTED_ANDROID_PACKAGE = 'com.electromen.app';

/**
 * Validates a fallback HTTP/HTTPS URL (e.g., GitHub Release APK or canonical PWA).
 * Rejects dangerous schemes and malformed URLs.
 */
export function validateHttpFallbackUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || BLOCKED_SCHEME_PATTERN.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_HTTP_SCHEMES.has(parsed.protocol.toLowerCase())) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates a mobile deep link or Android Intent URI for the ELECTRO-MEN Investor space.
 * Only permits `electromen:`, `com.electromen.app:`, and constrained `intent:` URIs.
 */
export function validateInvestorDeepLink(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || BLOCKED_SCHEME_PATTERN.test(trimmed)) return null;

  const lower = trimmed.toLowerCase();

  // Android Intent URI validation
  if (lower.startsWith('intent://')) {
    const intentPartIndex = trimmed.indexOf('#Intent;');
    if (intentPartIndex === -1 || !trimmed.endsWith(';end')) {
      return null;
    }
    const intentParams = trimmed.slice(intentPartIndex + 8, -4);
    const hasExpectedPackage = intentParams
      .split(';')
      .some((part) => part.trim() === `package=${EXPECTED_ANDROID_PACKAGE}`);
    if (!hasExpectedPackage) {
      return null;
    }
    const schemeParam = intentParams
      .split(';')
      .find((part) => part.trim().startsWith('scheme='));
    if (schemeParam) {
      const schemeValue = `${schemeParam.trim().slice(7).toLowerCase()}:`;
      if (!ALLOWED_DEEP_LINK_SCHEMES.has(schemeValue)) {
        return null;
      }
    }
    const fallbackParam = intentParams
      .split(';')
      .find((part) => part.trim().startsWith('S.browser_fallback_url='));
    if (fallbackParam) {
      const encodedUrl = fallbackParam.trim().slice('S.browser_fallback_url='.length);
      try {
        const decodedUrl = decodeURIComponent(encodedUrl);
        if (!validateHttpFallbackUrl(decodedUrl)) {
          return null;
        }
      } catch {
        return null;
      }
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (!ALLOWED_DEEP_LINK_SCHEMES.has(protocol)) {
      return null;
    }
    return trimmed;
  } catch {
    // Some browsers reject custom schemes with non-standard authority shapes.
    const schemeMatch = lower.match(/^([a-z0-9.+-]+):\/\//);
    if (!schemeMatch) return null;
    const scheme = `${schemeMatch[1]}:`;
    if (!ALLOWED_DEEP_LINK_SCHEMES.has(scheme)) {
      return null;
    }
    if (/[\s"'<>]/.test(trimmed)) {
      return null;
    }
    return trimmed;
  }
}

export function isAndroidUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

export function resolveInvestorTargetUrl(customDeepLink?: string | null): string {
  const safeCustom = validateInvestorDeepLink(customDeepLink);
  if (isAndroidUserAgent()) {
    if (safeCustom && safeCustom.toLowerCase().startsWith('intent://')) {
      return safeCustom;
    }
    if (safeCustom) {
      try {
        const schemeMatch = safeCustom.match(/^([a-z0-9.+-]+):\/\/(.*)$/i);
        if (schemeMatch) {
          const scheme = schemeMatch[1].toLowerCase();
          const pathPart = schemeMatch[2] || 'investor';
          if (scheme === 'electromen' || scheme === 'com.electromen.app') {
            return `intent://${pathPart}#Intent;scheme=${scheme};package=${EXPECTED_ANDROID_PACKAGE};end`;
          }
        }
      } catch {
        // Fallback to default Android intent URI below.
      }
    }
    return DEFAULT_ANDROID_INVESTOR_INTENT;
  }

  return safeCustom ?? DEFAULT_INVESTOR_DEEP_LINK;
}

export interface TriggerInvestorRedirectOptions {
  deepLink?: string | null;
  fallbackDelayMs?: number;
  onFallback: () => void;
}

/**
 * Triggers a direct redirect to the ELECTRO-MEN mobile app Investor space.
 * Never opens an investment page on the website and never uses `window.open`.
 * If the browser stays visible after `fallbackDelayMs`, invokes `onFallback`.
 */
export function triggerInvestorAppRedirect({
  deepLink,
  fallbackDelayMs = 1200,
  onFallback,
}: TriggerInvestorRedirectOptions): () => void {
  const targetUrl = resolveInvestorTargetUrl(deepLink);
  let settled = false;

  const cleanup = () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('pagehide', handleLeave);
    window.removeEventListener('blur', handleLeave);
  };

  const handleLeave = () => {
    settled = true;
    cleanup();
  };

  const handleVisibility = () => {
    if (document.hidden) {
      handleLeave();
    }
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('pagehide', handleLeave);
  window.addEventListener('blur', handleLeave);

  const timer = window.setTimeout(() => {
    cleanup();
    if (!settled && !document.hidden) {
      onFallback();
    }
  }, fallbackDelayMs);

  try {
    const anchor = document.createElement('a');
    anchor.href = targetUrl;
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => {
      anchor.remove();
    }, 50);
  } catch {
    try {
      window.location.assign(targetUrl);
    } catch {
      cleanup();
      if (!settled) {
        onFallback();
      }
    }
  }

  return cleanup;
}
