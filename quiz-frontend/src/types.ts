export type GamePhase = 'LOBBY' | 'INTRO' | 'QUESTION' | 'RESULT' | 'FINAL';
export type QuestionType = 'BALANCE' | 'ZOOM';

export interface Player {
  id: string;
  nickname: string;
  avatar: string;
  score: number;
}

export interface Question {
  id: number;
  type: QuestionType;
  isPractice: boolean;
  title: string;
  timeLimit: number;
  options?: string[];
  imageUrl?: string;
  zoomScale?: number;
  zoomOrigin?: string;
  displayAnswer?: string;
}

export interface BalanceOptionResult {
  index: number;
  label: string;
  voters: string[];
  percent: number;
  points: number;
  rank: number;
}

export interface ZoomCorrectEntry {
  playerId: string;
  nickname: string;
  points: number;
  elapsedSec: number;
}

export interface RoundResult {
  balanceResults?: BalanceOptionResult[];
  correctEntries?: ZoomCorrectEntry[];
  displayAnswer?: string;
}

export interface Question {
  id: number;
  type: QuestionType;
  isPractice: boolean;
  difficulty?: 'Easy' | 'Normal' | 'Hard' | 'Special' | string;
  title: string;
  timeLimit: number;
  options?: string[];
  imageUrl?: string;
  zoomScale?: number;
  zoomOrigin?: string;
  displayAnswer?: string;
}

export const DIFFICULTY_STYLES: Record<string, { label: string; className: string }> = {
  Easy: {
    label: '⭐ EASY',
    className: 'bg-emerald-500/20 border-emerald-400 text-emerald-300',
  },
  Normal: {
    label: '⭐⭐ NORMAL',
    className: 'bg-sky-500/20 border-sky-400 text-sky-300',
  },
  Hard: {
    label: '🔥 HARD',
    className: 'bg-rose-500/20 border-rose-400 text-rose-300',
  },
  Special: {
    label: '👑 SPECIAL',
    className: 'bg-gradient-to-r from-amber-500/30 to-fuchsia-500/30 border-amber-400 text-amber-300',
  },
};

// 2~6지선다 자동 색상 팔레트
export const OPTION_COLORS = [
  { btn: 'bg-rose-600/90 border-rose-400', selected: 'bg-rose-600 border-white', bar: 'bg-rose-500', card: 'border-rose-500/50', text: 'text-rose-400', badge: 'bg-rose-500/20 text-rose-200' },
  { btn: 'bg-sky-600/90 border-sky-400', selected: 'bg-sky-600 border-white', bar: 'bg-sky-500', card: 'border-sky-500/50', text: 'text-sky-400', badge: 'bg-sky-500/20 text-sky-200' },
  { btn: 'bg-emerald-600/90 border-emerald-400', selected: 'bg-emerald-600 border-white', bar: 'bg-emerald-500', card: 'border-emerald-500/50', text: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-200' },
  { btn: 'bg-amber-600/90 border-amber-400', selected: 'bg-amber-600 border-white', bar: 'bg-amber-500', card: 'border-amber-500/50', text: 'text-amber-400', badge: 'bg-amber-500/20 text-amber-200' },
  { btn: 'bg-violet-600/90 border-violet-400', selected: 'bg-violet-600 border-white', bar: 'bg-violet-500', card: 'border-violet-500/50', text: 'text-violet-400', badge: 'bg-violet-500/20 text-violet-200' },
  { btn: 'bg-pink-600/90 border-pink-400', selected: 'bg-pink-600 border-white', bar: 'bg-pink-500', card: 'border-pink-500/50', text: 'text-pink-400', badge: 'bg-pink-500/20 text-pink-200' },
];