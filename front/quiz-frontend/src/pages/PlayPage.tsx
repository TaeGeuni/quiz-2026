import { useState, useEffect } from 'react';
import type { Player } from '../types';
import { useQuizSocket } from '../hooks/useQuizSocket';

const AVATARS = ['🦊', '🐻', '🐰', '🦁', '🐼', '🐯', '🐶', '🐱'];

export default function PlayPage() {
    const { state, send } = useQuizSocket();
    const { phase, players, question } = state;

    const [me, setMe] = useState<Player | null>(() => {
        const saved = localStorage.getItem('quiz_player');
        return saved ? JSON.parse(saved) : null;
    });
    const [nickname, setNickname] = useState('');
    const [avatar, setAvatar] = useState(AVATARS[0]);
    const [selected, setSelected] = useState<'A' | 'B' | null>(null);

    // 새 문제가 시작되면 이전 선택 초기화
    useEffect(() => {
        if (phase === 'QUESTION') {
            setSelected(null);
        }
    }, [phase, question?.id]);

    // 서버에 등록된 내 최신 정보(점수, 순위) 찾기
    const myIndex = me ? players.findIndex((p) => p.id === me.id) : -1;
    const myServerData = myIndex >= 0 ? players[myIndex] : null;

    // 서버가 재시작되어 내 ID가 사라졌다면 다시 입장하도록 처리
    const isJoined = Boolean(me && myServerData);

    const handleJoin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!nickname.trim()) return;

        const res = await fetch('/api/join', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nickname: nickname.trim(), avatar }),
        });
        if (res.ok) {
            const player: Player = await res.json();
            setMe(player);
            localStorage.setItem('quiz_player', JSON.stringify(player));
        }
    };

    const handleVote = (choice: 'A' | 'B') => {
        if (!me) return;
        setSelected(choice);
        send({ type: 'VOTE', playerId: me.id, choice });
    };

    return (
        <div className="h-dvh w-full max-w-md mx-auto bg-slate-950 text-white flex flex-col overflow-hidden">
            {!isJoined ? (
                <form onSubmit={handleJoin} className="flex-1 flex flex-col justify-center p-6 space-y-6">
                    <div className="text-center space-y-2">
                        <h1 className="text-3xl font-black">🎉 송년회 퀴즈</h1>
                        <p className="text-slate-400 text-sm">사용할 닉네임을 입력해주세요</p>
                    </div>

                    <div className="flex justify-center gap-2 flex-wrap">
                        {AVATARS.map((emo) => (
                            <button
                                type="button"
                                key={emo}
                                onClick={() => setAvatar(emo)}
                                className={`text-2xl p-2 rounded-xl border-2 transition ${avatar === emo ? 'border-indigo-500 bg-indigo-500/20 scale-110' : 'border-slate-800'
                                    }`}
                            >
                                {emo}
                            </button>
                        ))}
                    </div>

                    <input
                        type="text"
                        maxLength={10}
                        placeholder="닉네임 (예: 홍길동)"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        className="w-full p-4 rounded-2xl bg-slate-900 border border-slate-700 text-lg text-center font-bold focus:outline-none focus:border-indigo-500"
                    />

                    <button
                        type="submit"
                        className="w-full py-4 rounded-2xl bg-indigo-600 active:scale-95 transition text-xl font-black"
                    >
                        입장하기
                    </button>
                </form>
            ) : (
                <div className="flex-1 flex flex-col p-5">
                    <div className="flex justify-between items-center pb-4">
                        <span className="font-bold text-lg">
                            {myServerData!.avatar} {myServerData!.nickname}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-slate-800 text-sm text-emerald-400 font-bold">
                            {myServerData!.score} pts
                        </span>
                    </div>

                    {phase === 'LOBBY' && (
                        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                            <div className="text-6xl animate-bounce">{myServerData!.avatar}</div>
                            <h2 className="text-2xl font-black">입장 완료!</h2>
                            <p className="text-slate-400">
                                사회자가 게임을 시작할 때까지<br />잠시만 기다려주세요.
                            </p>
                        </div>
                    )}

                    {phase === 'QUESTION' && question && (
                        <div className="flex-1 flex flex-col gap-4">
                            <div className="py-4 text-center">
                                <span className="text-xs font-bold text-amber-400">BALANCE GAME</span>
                                <h2 className="text-xl font-black mt-1">{question.title}</h2>
                            </div>

                            <button
                                onClick={() => handleVote('A')}
                                className={`flex-1 rounded-3xl p-6 text-2xl font-black transition active:scale-95 border-4 ${selected === 'A'
                                        ? 'bg-rose-600 border-white shadow-lg'
                                        : 'bg-rose-600/80 border-transparent opacity-90'
                                    }`}
                            >
                                A. {question.optionA}
                            </button>

                            <button
                                onClick={() => handleVote('B')}
                                className={`flex-1 rounded-3xl p-6 text-2xl font-black transition active:scale-95 border-4 ${selected === 'B'
                                        ? 'bg-sky-600 border-white shadow-lg'
                                        : 'bg-sky-600/80 border-transparent opacity-90'
                                    }`}
                            >
                                B. {question.optionB}
                            </button>
                        </div>
                    )}

                    {phase === 'RESULT' && (
                        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                            <div className="text-6xl">👀</div>
                            <h2 className="text-2xl font-black">투표 마감!</h2>
                            <p className="text-slate-400">앞 화면에서 비율과 선택자를 확인하세요!</p>
                        </div>
                    )}

                    {phase === 'FINAL' && (
                        <div className="flex-1 flex flex-col space-y-4 overflow-y-auto">
                            <div className="bg-indigo-600/30 border border-indigo-400 rounded-3xl p-5 text-center">
                                <p className="text-sm text-indigo-200">나의 최종 순위</p>
                                <p className="text-4xl font-black mt-1">
                                    🏆 {myIndex + 1}위 ({myServerData!.score}점)
                                </p>
                            </div>

                            <div className="space-y-2">
                                <p className="text-sm font-bold text-slate-400">전체 순위</p>
                                {players.map((row, idx) => (
                                    <div
                                        key={row.id}
                                        className={`flex justify-between p-4 rounded-2xl font-bold ${row.id === me!.id ? 'bg-indigo-900/50 border border-indigo-400' : 'bg-slate-900'
                                            }`}
                                    >
                                        <span>
                                            {idx + 1}위 {row.avatar} {row.nickname}
                                        </span>
                                        <span className="text-emerald-400">{row.score} pts</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}