import type { Theme, Tier } from './config';

export interface UserRef {
  id: string;
  /** TikTok @uniqueId */
  name: string;
  avatar?: string;
}

/** Normalized TikTok LIVE events (the adapter / simulator produce these). */
export type LiveEvent =
  | { type: 'comment'; user: UserRef; text: string }
  | { type: 'like'; user: UserRef; count: number }
  /** One finished gift (streaks already collapsed): `coins` is per gift, `repeat` the streak count. */
  | { type: 'gift'; user: UserRef; giftId: string; giftName: string; coins: number; repeat: number }
  | { type: 'follow'; user: UserRef }
  | { type: 'share'; user: UserRef }
  | { type: 'join'; user: UserRef };

export interface GiftDef {
  id: string;
  name: string;
  coins: number;
  /** gift icon (proxied URL); placeholders have none */
  image?: string;
  tier: Tier;
  theme: Theme | null;
}

export interface HouseSnap {
  lotId: string;
  tier: Tier;
  theme: Theme | null;
}

export interface HouseView extends HouseSnap {
  id: string;
  owner: UserRef;
  paint: string | null;
  followed: boolean;
  remainingSec: number;
  grace: boolean;
  visitor: UserRef | null;
  /** server time (ms) when the visitor leaves */
  visitorUntil: number;
}

export interface SeatView {
  user: UserRef;
  coins: number;
}

export interface NpcView {
  id: string;
  user: UserRef;
  kind: 'join' | 'share';
  until: number;
}

export interface CityView {
  serverNow: number;
  live: boolean;
  dayStart: number;
  houses: HouseView[];
  /** lots booked by a house that has not been revealed there yet */
  reserved: { lotId: string; owner: UserRef }[];
  waiting: number;
  politics: { mayor: SeatView | null; vice: SeatView | null; dprd: SeatView | null; top: SeatView | null; speech: string | null };
  goal: { index: number; id: string; name: string; icon: string; cur: number; max: number } | null;
  built: string[];
  queue: { build: UserRef[]; like: UserRef[]; buildTotal: number; likeTotal: number };
  npcs: NpcView[];
  gifts: GiftDef[];
}

export type CutsceneKind = 'build' | 'montage' | 'upgrade' | 'renov' | 'like' | 'random' | 'inaug' | 'share' | 'paint' | 'visit' | 'open' | 'idle';

export interface CutsceneHouse {
  houseId: string;
  owner: UserRef;
  before: HouseSnap | null;
  after: HouseSnap;
}

export interface Cutscene {
  id: number;
  kind: CutsceneKind;
  startedAt: number;
  /** camera travel seconds before content starts */
  travel: number;
  /** content seconds */
  dur: number;
  houses: CutsceneHouse[];
  comment: string | null;
  gift: { name: string; tier: Tier; theme: Theme | null } | null;
  mayor: SeatView | null;
  prevMayor: SeatView | null;
  facility: { id: string; name: string; icon: string; top: SeatView[] } | null;
  sharer: UserRef | null;
  /** house timer (ms) when the cutscene started; the renderer counts it down live */
  timerMs: number | null;
  /** visit cutscene: who visits (the house in `houses[0]` is the one visited) */
  visitor: UserRef | null;
  /** paint cutscene: old colour (null = original) → new colour */
  paint: { from: string | null; to: string; name: string } | null;
}

export type ServerMsg =
  | { t: 'state'; city: CityView }
  | { t: 'cutscene'; cs: Cutscene }
  | { t: 'toast'; text: string; user?: UserRef }
  | { t: 'log'; line: string }
  | { t: 'tiktok'; status: TikTokStatus };

export interface TikTokStatus {
  state: 'off' | 'connecting' | 'live' | 'reconnecting' | 'offline' | 'error';
  username: string | null;
  roomId?: string;
  detail?: string;
  since: number;
  counts: Record<'chat' | 'gift' | 'like' | 'follow' | 'share' | 'member', number>;
  /** real gifts recorded so far, cheapest first */
  catalog: GiftDef[];
}

export type ClientMsg =
  | { t: 'hello'; role: 'renderer' | 'sim' }
  | { t: 'event'; ev: LiveEvent }
  | { t: 'live'; on: boolean }
  | { t: 'bot'; on: boolean; rate: number }
  | { t: 'skip' }
  | { t: 'reset' }
  /** connect to a TikTok LIVE room by @username, or disconnect with null */
  | { t: 'tiktok'; username: string | null };
