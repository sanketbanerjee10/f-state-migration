export function logSiegeDiagnostic(
  event: string,
  details: Readonly<Record<string, unknown>>,
): void {
  const isLocalhost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '[::1]';
  if (
    (!import.meta.env.DEV && !isLocalhost) ||
    new URLSearchParams(window.location.search).get('debug') !== '1'
  ) return;

  console.warn('[Siege diagnostic]', {
    event,
    timestamp: new Date().toISOString(),
    visibilityState: document.visibilityState,
    ...details,
  });
}
