export function formatRelativeTime(then: number, now: number): string {
  const diff = Math.max(0, now - then);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const KENNEL_CLUBS: Record<string, string> = {
  AKC: 'American Kennel Club',
  UKC: 'United Kennel Club',
  FCI: 'Fédération Cynologique Internationale',
  KC: 'The Kennel Club (UK)',
  CKC: 'Canadian Kennel Club',
  ANKC: 'Australian National Kennel Council',
  NZKC: 'Dogs New Zealand',
};
