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
  optionA?: string;
  optionB?: string;
  imageUrl?: string;
  zoomScale?: number;
  zoomOrigin?: string;
  displayAnswer?: string;
}

export interface ZoomCorrectEntry {
  playerId: string;
  nickname: string;
  points: number;
  elapsedSec: number;
}

export interface RoundResult {
  optionAVoters?: string[];
  optionBVoters?: string[];
  correctEntries?: ZoomCorrectEntry[];
  displayAnswer?: string;
}