type CountryAppUpdate = {
  google_play_url?: unknown;
  app_store_url?: unknown;
};

/** Use only the current platform's configured, usable web link. */
export function getCountryAppStoreUrl(update: CountryAppUpdate | null | undefined, platform: string): string | null {
  const value = platform === 'android' ? update?.google_play_url
    : platform === 'ios' ? update?.app_store_url : null;
  if (typeof value !== 'string' || /[\x00-\x20\x7f-\x9f\\]/.test(value) ||
    !/^https?:\/\/[^/?#\s]+(?:[/?#]|$)/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? value : null;
  } catch {
    return null;
  }
}
