// ひみつの部屋（src/pages/secret-room.astro）のブラウザ側の処理。
// 扉を押すと、扉が開く → 戸口に寄る → 部屋が現れる、の順に演出してから部屋に入る。
// 今いる部屋は URL の末尾（#418 など）で表し、ブラウザの「戻る」で廊下に戻れる。
import {
  ENTER_EVENT,
  EXIT_EVENT,
  forbiddenMessage,
  parseOpened,
  roomFromHash,
  withOpened,
  type RoomCode,
} from '../lib/secretRoom';

const OPENED_KEY = 'secret-room:opened';
const TOAST_MS = 2600;
// 403 は怒るたびに揺れが大きくなる。この回数で頭打ち
const SHAKE_STRENGTH_MAX = 3;
const LEAF_CLOSED = 'rotateY(0deg)';
const LEAF_OPEN = 'rotateY(-105deg)';
const LEAF_MS = 450;
const ZOOM_MS = 700;
const FADE_MS = 350;
const SHAKE_MS = 320;
// 戸口が画面より少し大きくなるまで寄る
const ZOOM_OVERSHOOT = 1.15;

const stage = document.querySelector<HTMLElement>('[data-stage]');
const corridor = document.querySelector<HTMLElement>('[data-corridor]');
const announcer = document.querySelector<HTMLElement>('[data-announce]');
const toast = document.querySelector<HTMLElement>('[data-toast]');

let current: RoomCode | null = null;
let syncing = false;
let forbiddenAttempts = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function doorOf(code: string) {
  return document.querySelector<HTMLElement>(`.door[data-code="${code}"]`);
}

function roomOf(code: RoomCode) {
  return document.querySelector<HTMLElement>(`[data-room="${code}"]`);
}

function leafOf(door: HTMLElement) {
  return door.querySelector<HTMLElement>('.door-leaf');
}

function announce(message: string) {
  if (announcer) announcer.textContent = message;
}

/** 廊下の下のほうに、少しのあいだ一言を出す（読み上げもされる） */
function showToast(message: string) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-shown'), TOAST_MS);
}

// 開けた扉は、札を掛けるためだけに記録する。保存できない環境（プライベートモードなど）では札が残らないだけで、ほかの動きは変わらない
function readOpened(): RoomCode[] {
  try {
    return parseOpened(localStorage.getItem(OPENED_KEY));
  } catch {
    return [];
  }
}

function markOpened(code: RoomCode) {
  doorOf(code)?.classList.add('is-opened');
  try {
    localStorage.setItem(OPENED_KEY, JSON.stringify(withOpened(readOpened(), code)));
  } catch {
    // 上のコメントのとおり、保存できなくても続ける
  }
}

/** 戸口が画面の真ん中に来て、画面いっぱいに広がるまで廊下を寄せる変形 */
function zoomInto(door: HTMLElement) {
  const way = door.querySelector<HTMLElement>('.door-way');
  if (!stage || !corridor || !way) return null;
  const stageBox = stage.getBoundingClientRect();
  const corridorBox = corridor.getBoundingClientRect();
  const wayBox = way.getBoundingClientRect();
  const cx = wayBox.left + wayBox.width / 2;
  const cy = wayBox.top + wayBox.height / 2;
  const scale = Math.max(stageBox.width / wayBox.width, stageBox.height / wayBox.height) * ZOOM_OVERSHOOT;
  const dx = stageBox.left + stageBox.width / 2 - cx;
  const dy = stageBox.top + stageBox.height / 2 - cy;
  return {
    origin: `${cx - corridorBox.left}px ${cy - corridorBox.top}px`,
    transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
  };
}

function resetAnimations(...elements: (HTMLElement | null | undefined)[]) {
  for (const element of elements) element?.getAnimations().forEach((animation) => animation.cancel());
}

function fade(element: HTMLElement, from: number, to: number, delay = 0) {
  return element.animate([{ opacity: from }, { opacity: to }], { duration: FADE_MS, delay, fill: 'both' }).finished;
}

/** 扉を開けて戸口に寄る。終わった時点では、廊下は寄ったまま止まっている */
async function walkThrough(door: HTMLElement) {
  const leaf = leafOf(door);
  if (!corridor || !leaf) return;
  await leaf.animate([{ transform: LEAF_CLOSED }, { transform: LEAF_OPEN }], {
    duration: LEAF_MS,
    easing: 'ease-in-out',
    fill: 'forwards',
  }).finished;
  const zoom = zoomInto(door);
  if (!zoom) return;
  corridor.style.transformOrigin = zoom.origin;
  await corridor.animate([{ transform: 'none' }, { transform: zoom.transform }], {
    duration: ZOOM_MS,
    easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)',
    fill: 'forwards',
  }).finished;
}

async function enterRoom(code: RoomCode, animate: boolean) {
  const room = roomOf(code);
  const door = doorOf(code);
  if (!room || !corridor) return;

  // 部屋の仕掛けを最初の状態に戻してもらってから見せる
  document.dispatchEvent(new CustomEvent(ENTER_EVENT, { detail: code }));
  room.hidden = false;
  if (animate && door && !prefersReducedMotion()) {
    // 寄り切る少し前から部屋を浮かび上がらせて、戸口の光と部屋をつなげる
    await Promise.all([walkThrough(door), fade(room, 0, 1, LEAF_MS + ZOOM_MS - FADE_MS)]);
  } else if (animate) {
    await fade(room, 0, 1);
  }
  resetAnimations(room);
  corridor.style.visibility = 'hidden';
  corridor.inert = true;
  // 部屋ごとに背景を変えられるよう、入り終わってから今いる部屋を書いておく（204 は壁も消す）
  if (stage) stage.dataset.current = code;

  current = code;
  markOpened(code);
  announce(`${code} の部屋に入りました`);
  room.querySelector<HTMLElement>('[data-back]')?.focus();
}

async function leaveRoom(animate: boolean) {
  if (!current || !corridor) return;
  const room = roomOf(current);
  const door = doorOf(current);
  const leaf = door ? leafOf(door) : null;

  if (stage) delete stage.dataset.current;
  // 入ったときの演出は寄ったまま止めてあるので、いったん外して、今の扉の位置から測り直す
  resetAnimations(corridor, leaf);
  corridor.style.visibility = '';
  corridor.inert = false;

  if (room && animate && door && leaf && !prefersReducedMotion()) {
    const zoom = zoomInto(door);
    if (zoom) corridor.style.transformOrigin = zoom.origin;
    const backing = corridor.animate([{ transform: zoom?.transform ?? 'none' }, { transform: 'none' }], {
      duration: ZOOM_MS,
      easing: 'cubic-bezier(0.2, 0.6, 0.5, 1)',
    }).finished;
    // 寄りが戻りきるまで扉は開けたまま、そのあと閉める
    const closing = leaf.animate(
      [
        { transform: LEAF_OPEN },
        { transform: LEAF_OPEN, offset: ZOOM_MS / (ZOOM_MS + LEAF_MS) },
        { transform: LEAF_CLOSED },
      ],
      { duration: ZOOM_MS + LEAF_MS, easing: 'ease-in-out' },
    ).finished;
    await fade(room, 1, 0);
    room.hidden = true;
    resetAnimations(room);
    await Promise.all([backing, closing]);
  } else if (room) {
    if (animate) await fade(room, 1, 0);
    room.hidden = true;
    resetAnimations(room);
  }

  current = null;
  announce('廊下に戻りました');
  door?.focus({ preventScroll: true });
}

/** URL の末尾が示す場所（廊下か部屋）まで移動する。演出中に「戻る」などが押されたら、終わってから追いかける */
async function sync(animate: boolean) {
  if (syncing) return;
  syncing = true;
  try {
    for (let target = roomFromHash(location.hash); target !== current; target = roomFromHash(location.hash)) {
      if (current) await leaveRoom(animate);
      if (target) await enterRoom(target, animate);
    }
  } finally {
    syncing = false;
  }
}

function shake(door: HTMLElement, strength = 1) {
  const px = 4 * strength;
  door.querySelector<HTMLElement>('.door-way')?.animate(
    [
      { transform: 'translateX(0)' },
      { transform: `translateX(${-px}px)` },
      { transform: `translateX(${px}px)` },
      { transform: `translateX(${-px * 0.75}px)` },
      { transform: `translateX(${px * 0.75}px)` },
      { transform: 'translateX(0)' },
    ],
    { duration: SHAKE_MS, easing: 'ease-in-out' },
  );
}

function scold(door: HTMLElement) {
  forbiddenAttempts += 1;
  shake(door, Math.min(forbiddenAttempts, SHAKE_STRENGTH_MAX));
  showToast(`403 Forbidden：${forbiddenMessage(forbiddenAttempts)}`);
}

async function openExit(door: HTMLElement) {
  if (!prefersReducedMotion()) await walkThrough(door);
  location.href = '/404';
}

function onDoorClick(door: HTMLElement) {
  if (syncing) return;
  const { kind, code } = door.dataset;
  if (kind === 'locked') {
    shake(door);
    announce('鍵が掛かっています');
    return;
  }
  if (kind === 'forbidden') {
    scold(door);
    return;
  }
  if (kind === 'exit') {
    syncing = true;
    void openExit(door);
    return;
  }
  if (kind === 'room' && code) {
    history.pushState({ secretRoom: true }, '', `#${code}`);
    void sync(true);
  }
}

// 自分で入った部屋なら履歴を1つ戻る。URL を直接開いて来たなら、履歴はそのままで廊下に戻る
function backToCorridor() {
  if (syncing || !current) return;
  if ((history.state as { secretRoom?: boolean } | null)?.secretRoom) {
    history.back();
    return;
  }
  history.replaceState(null, '', location.pathname + location.search);
  void sync(true);
}

for (const code of readOpened()) doorOf(code)?.classList.add('is-opened');

document.querySelectorAll<HTMLElement>('.door').forEach((door) => {
  door.addEventListener('click', () => onDoorClick(door));
});
document.querySelectorAll<HTMLElement>('[data-back]').forEach((button) => {
  button.addEventListener('click', backToCorridor);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') backToCorridor();
});
document.addEventListener(EXIT_EVENT, backToCorridor);
window.addEventListener('popstate', () => void sync(true));
// 404 の扉から出たあと「戻る」で帰ってくると、寄ったままの画面が復元されるので、廊下を元に戻す
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  resetAnimations(corridor, ...document.querySelectorAll<HTMLElement>('.door-leaf'));
  syncing = false;
});

void sync(false);
