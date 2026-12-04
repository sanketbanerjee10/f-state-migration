export function logSiegeDiagnostic(
  event: string,
  details: Readonly<Record<string, unknown>>,
): void {
  if (new URLSearchParams(window.location.search).get('debug') !== '1') return;

  console.warn('[Siege diagnostic]', {
    event,
    timestamp: new Date().toISOString(),
    visibilityState: document.visibilityState,
    ...details,
  });
}
