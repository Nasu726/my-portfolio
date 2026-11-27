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

// 部屋と廊下のやり取りに使うイベント。入った部屋の番号は detail に入る
export const ENTER_EVENT = 'secret-room:enter';
// 部屋の側から廊下へ戻したいとき（508 で落とされるときなど）に投げる
export const EXIT_EVENT = 'secret-room:exit';

// ---- 403 Forbidden：開けようとすると怒られ、しつこいと記録される ----
export const FORBIDDEN_MESSAGE = 'この扉を開ける権限がありません。';
export const FORBIDDEN_LOGGED_MESSAGE = 'この操作はログに記録されました。';
// この回数目から、記録されたと言われる
const FORBIDDEN_LOGGED_ATTEMPT = 3;

/** attempt 回目（1始まり）に開けようとしたときの文言 */
export function forbiddenMessage(attempt: number): string {
  return attempt >= FORBIDDEN_LOGGED_ATTEMPT ? FORBIDDEN_LOGGED_MESSAGE : FORBIDDEN_MESSAGE;
}

// ---- 401 Unauthorized：パスワードは既に誰か（nasu）が使っている ----
// この回数目で、あきらめて通してくれる
export const LOGIN_GIVE_UP_ATTEMPT = 3;

export type LoginResult = 'taken' | 'previous' | 'accepted';

/** attempt 回目（1始まり）のログインの結果。前回通ったときと同じパスワードなら「前回のあなた」が使っている */
export function loginResult(attempt: number, hashHex: string, previousHash: string | null): LoginResult {
  if (attempt >= LOGIN_GIVE_UP_ATTEMPT) return 'accepted';
  if (previousHash !== null && hashHex === previousHash) return 'previous';
  return 'taken';
}

// ---- 418 I'm a teapot：今週の一杯 ----
/** kind は「本」「音楽」など。by は著者と出版社、アーティストなど */
export type Recommendation = { kind: string; name: string; by: string; comment?: string; url?: string };

const DAY_MS = 86_400_000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
// 1970-01-01 は木曜日なので、3日ずらして週の始まりを月曜日にする
const MONDAY_OFFSET_MS = 3 * DAY_MS;

/** 日本時間で月曜日に切り替わる、週の通し番号 */
export function weekIndex(date: Date): number {
  return Math.floor((date.getTime() + JST_OFFSET_MS + MONDAY_OFFSET_MS) / (7 * DAY_MS));
}

/** その週に出すものの番号。週が変わるたびに1つずつ進む */
export function pickIndexOfWeek(count: number, date: Date): number {
  return count > 0 ? weekIndex(date) % count : -1;
}

const isFilledString = (value: unknown) => typeof value === 'string' && value !== '';

function isRecommendation(value: unknown): value is Recommendation {
  if (typeof value !== 'object' || value === null) return false;
  const { kind, name, by, comment, url } = value as Record<string, unknown>;
  const validComment = comment === undefined || typeof comment === 'string';
  const validUrl = url === undefined || (typeof url === 'string' && /^https?:\/\//.test(url));
  return isFilledString(kind) && isFilledString(name) && isFilledString(by) && validComment && validUrl;
}

/** src/data/recommendations.json の中身を確かめる。形が違えばビルドを止める */
export function parseRecommendations(value: unknown): Recommendation[] {
  if (!Array.isArray(value) || value.length === 0 || !value.every(isRecommendation)) {
    throw new Error(
      'src/data/recommendations.json は { kind, name, by, comment?, url? } の1件以上の配列にしてください（url は http(s) のみ）',
    );
  }
  return value;
}

// ---- 508 Loop Detected：くぐり続けると、この回数を超えたところでループを検出される ----
export const MAX_DEPTH = 8;
