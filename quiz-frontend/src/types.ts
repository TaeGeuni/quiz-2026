export type GamePhase = 'LOBBY' | 'QUESTION' | 'RESULT' | 'FINAL';

export interface Player {
    id: string;
    nickname: string;
    avatar: string; // 선택 사항: 간단한 이모지 프로필
    score: number;
}

export interface BalanceQuestion {
    id: number;
    title: string;
    optionA: string;
    optionB: string;
    timeLimit: number; // 초 단위
}

export interface VoteResult {
    optionAVoters: string[]; // 닉네임 목록
    optionBVoters: string[];
}

export const MOCK_QUESTIONS: BalanceQuestion[] = [
    {
        id: 1,
        title: '평생 한 계절만 살아야 한다면?',
        optionA: '🔥 35도 한여름',
        optionB: '❄️ 영하 15도 한겨울',
        timeLimit: 10,
    },
    {
        id: 2,
        title: '회사 복지, 하나만 고른다면?',
        optionA: '💰 연봉 10% 인상',
        optionB: '🏖️ 주 4일제 도입',
        timeLimit: 10,
    },
];