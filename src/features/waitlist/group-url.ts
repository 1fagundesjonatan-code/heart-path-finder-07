export function isGroupUrlConfigured(url: string): boolean {
  return /^https:\/\//.test(url);
}
