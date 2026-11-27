// ひみつの部屋（src/pages/secret-room.astro）の、ブラウザに依存しない処理。

/** 扉の先に部屋があるステータスコードと、その名前 */
export const ROOMS = {
  '204': 'No Content',
  '401': 'Unauthorized',
  '418': "I'm a teapot",
  '429': 'Too Many Requests',
  '451': 'Unavailable For Legal Reasons',
  '508': 'Loop Detected',
} as const;

export type RoomCode = keyof typeof ROOMS;

export function isRoomCode(value: unknown): value is RoomCode {
  return typeof value === 'string' && Object.hasOwn(ROOMS, value);
}

/** URL の末尾（#418 など）から部屋を読む。部屋でなければ null（廊下にいる） */
export function roomFromHash(hash: string): RoomCode | null {
  const code = hash.replace(/^#/, '');
  return isRoomCode(code) ? code : null;
}

/** 保存しておいた「開けた扉」を読む。壊れた値や知らない部屋は無視する */
export function parseOpened(raw: string | null): RoomCode[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? [...new Set(value.filter(isRoomCode))] : [];
  } catch {
    return [];
  }
}

/** 開けた扉に code を加えた一覧を返す（元の配列は変えない） */
export function withOpened(opened: readonly RoomCode[], code: RoomCode): RoomCode[] {
  return opened.includes(code) ? [...opened] : [...opened, code];
}
