export type GamePhase = 'LOBBY' | 'QUESTION' | 'RESULT' | 'FINAL';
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
    title: string;
    timeLimit: number;
    // BALANCE 전용
    optionA?: string;
    optionB?: string;
    // ZOOM 전용
    imageUrl?: string;
    zoomScale?: number;
    zoomOrigin?: string;
    displayAnswer?: string;
}

export interface RoundResult {
    // BALANCE 결과
    optionAVoters?: string[];
    optionBVoters?: string[];
    // ZOOM 결과
    correctPlayers?: string[];
    correctPlayerIds?: string[];
    displayAnswer?: string;
}