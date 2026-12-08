// Hilfsfunktionen der serverseitigen Börsenkonto-Löschung (testbar, ohne Firebase).

export const FRESH_LOGIN_MAX_SECONDS = 5 * 60;

/**
 * Frische Anmeldung für die Kontolöschung: auth_time des verifizierten
 * ID-Tokens darf höchstens fünf Minuten zurückliegen.
 */
export function isFreshLogin(authTimeSeconds: unknown, nowSeconds: number): boolean {
  return (
    typeof authTimeSeconds === 'number' &&
    Number.isFinite(authTimeSeconds) &&
    nowSeconds - authTimeSeconds <= FRESH_LOGIN_MAX_SECONDS &&
    nowSeconds - authTimeSeconds >= 0
  );
}
