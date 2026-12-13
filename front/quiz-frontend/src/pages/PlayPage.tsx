import { useState } from 'react';
import { MOCK_QUESTIONS, type GamePhase } from '../types';

const AVATARS = ['🦊', '🐻', '🐰', '🦁', '🐼', '🐯', '🐶', '🐱'];

export default function PlayPage() {
    const [joined, setJoined] = useState(false);
    const [nickname, setNickname] = useState('');
    const [avatar, setAvatar] = useState(AVATARS[0]);
    const [phase, setPhase] = useState<GamePhase>('LOBBY');
    const [selected, setSelected] = useState<'A' | 'B' | null>(null);

    const currentQ = MOCK_QUESTIONS[0];

    const handleJoin = (e: React.FormEvent) => {
        e.preventDefault();
        if (!nickname.trim()) return;
        setJoined(true);
    };

    return (
        <div className="h-dvh w-full max-w-md mx-auto bg-slate-950 text-white flex flex-col overflow-hidden">
            {/* 개발용 상태 전환 바 (백엔드 연동 시 삭제) */}
            {joined && (
                <div className="flex justify-center gap-1 p-2 bg-slate-900 text-xs">
                    {(['LOBBY', 'QUESTION', 'RESULT', 'FINAL'] as GamePhase[]).map((p) => (
                        <button
                            key={p}
                            onClick={() => {
                                setPhase(p);
                                setSelected(null);
                            }}
                            className={`px-2 py-1 rounded ${phase === p ? 'bg-indigo-600' : 'bg-slate-800'}`}
                        >
                            {p}
                        </button>
                    ))}
                </div>
            )}

            {/* 1. 닉네임 입장 화면 */}
            {!joined ? (
                <form onSubmit={handleJoin} className="flex-1 flex flex-col justify-center p-6 space-y-6">
                    <div className="text-center space-y-2">
                        <h1 className="text-3xl font-black">🎉 송년회 퀴즈</h1>
                        <p className="text-slate-400 text-sm">사용할 닉네임을 입력해주세요</p>
                    </div>

                    {/* 간단한 이모지 선택 (선택 사항) */}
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
                    {/* 상단 내 정보 */}
                    <div className="flex justify-between items-center pb-4">
                        <span className="font-bold text-lg">{avatar} {nickname}</span>
                        <span className="px-3 py-1 rounded-full bg-slate-800 text-sm text-emerald-400 font-bold">
                            100 pts
                        </span>
                    </div>

                    {/* 2. 대기실 */}
                    {phase === 'LOBBY' && (
                        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                            <div className="text-6xl animate-bounce">{avatar}</div>
                            <h2 className="text-2xl font-black">입장 완료!</h2>
                            <p className="text-slate-400">사회자가 게임을 시작할 때까지<br />잠시만 기다려주세요.</p>
                        </div>
                    )}

                    {/* 3. 밸런스 게임 선택 화면 (모바일 엄지 터치 최적화) */}
                    {phase === 'QUESTION' && (
                        <div className="flex-1 flex flex-col gap-4">
                            <div className="py-4 text-center">
                                <span className="text-xs font-bold text-amber-400">BALANCE GAME</span>
                                <h2 className="text-xl font-black mt-1">{currentQ.title}</h2>
                            </div>

                            <button
                                onClick={() => setSelected('A')}
                                className={`flex-1 rounded-3xl p-6 text-2xl font-black transition active:scale-95 border-4 ${selected === 'A'
                                    ? 'bg-rose-600 border-white shadow-lg'
                                    : 'bg-rose-600/80 border-transparent opacity-90'
                                    }`}
                            >
                                A. {currentQ.optionA}
                            </button>

                            <button
                                onClick={() => setSelected('B')}
                                className={`flex-1 rounded-3xl p-6 text-2xl font-black transition active:scale-95 border-4 ${selected === 'B'
                                    ? 'bg-sky-600 border-white shadow-lg'
                                    : 'bg-sky-600/80 border-transparent opacity-90'
                                    }`}
                            >
                                B. {currentQ.optionB}
                            </button>
                        </div>
                    )}

                    {/* 4. 라운드 결과 */}
                    {phase === 'RESULT' && (
                        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                            <div className="text-6xl">🎉</div>
                            <h2 className="text-3xl font-black text-emerald-400">다수결 성공! +100점</h2>
                            <p className="text-slate-400">앞 화면에서 비율과 선택자를 확인하세요!</p>
                        </div>
                    )}

                    {/* 5. 최종 등수 확인 */}
                    {phase === 'FINAL' && (
                        <div className="flex-1 flex flex-col space-y-4 overflow-y-auto">
                            <div className="bg-indigo-600/30 border border-indigo-400 rounded-3xl p-5 text-center">
                                <p className="text-sm text-indigo-200">나의 최종 순위</p>
                                <p className="text-4xl font-black mt-1">🥇 1위 (200점)</p>
                            </div>

                            <div className="space-y-2">
                                <p className="text-sm font-bold text-slate-400">전체 순위</p>
                                {[
                                    { rank: 1, name: nickname, score: 200 },
                                    { rank: 2, name: '김대리', score: 100 },
                                    { rank: 3, name: '박사원', score: 0 },
                                ].map((row) => (
                                    <div
                                        key={row.rank}
                                        className="flex justify-between p-4 bg-slate-900 rounded-2xl font-bold"
                                    >
                                        <span>{row.rank}위 {row.name}</span>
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