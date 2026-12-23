import { useState, useEffect } from 'react';
import { useQuizSocket } from '../hooks/useQuizSocket';
import { DIFFICULTY_STYLES, OPTION_COLORS, type Player } from '../types';

const AVATARS = ['🦊', '🐻', '🐰', '🦁', '🐼', '🐯', '🐶', '🐱'];

function MobileTimer({
    duration,
    remainingMs,
    syncedAt,
}: {
    duration: number;
    remainingMs: number;
    syncedAt: number;
}) {
    const [leftMs, setLeftMs] = useState(remainingMs);

    useEffect(() => {
        const endAt = syncedAt + remainingMs;
        setLeftMs(Math.max(0, endAt - Date.now()));

        const interval = window.setInterval(() => {
            const next = Math.max(0, endAt - Date.now());
            setLeftMs(next);
            if (next <= 0) {
                clearInterval(interval);
            }
        }, 100);

        return () => clearInterval(interval);
    }, [remainingMs, syncedAt]);

    const timeLeft = Math.ceil(leftMs / 1000);
    const percent = Math.max(0, Math.min(100, (leftMs / (duration * 1000)) * 100));

    return (
        <div className="mb-3 shrink-0 space-y-1.5">
            <div className="flex justify-between items-center text-sm font-black">
                <span className="text-slate-400">残り時間</span>
                <span className={timeLeft <= 3 ? 'text-rose-400 animate-pulse text-base' : 'text-amber-400 text-base'}>
                    ⏱️ {timeLeft}秒
                </span>
            </div>
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                    style={{ width: `${percent}%` }}
                    className={`h-full transition-[width] duration-100 ease-linear ${timeLeft <= 3 ? 'bg-rose-500' : 'bg-amber-400'
                        }`}
                />
            </div>
        </div>
    );
}

export default function PlayPage() {
    const { state, send } = useQuizSocket();
    const { phase, players, question, questionLabel, remainingMs, syncedAt, roundResult } = state;
    const [me, setMe] = useState<Player | null>(() => {
        const saved = localStorage.getItem('quiz_player');
        return saved ? JSON.parse(saved) : null;
    });
    const [nickname, setNickname] = useState('');
    const [avatar, setAvatar] = useState(AVATARS[0]);
    const [selected, setSelected] = useState<number | null>(null);
    const [answerInput, setAnswerInput] = useState('');
    const [submittedAnswer, setSubmittedAnswer] = useState('');

    useEffect(() => {
        if (phase === 'QUESTION') {
            setSelected(null);
            setAnswerInput('');
            setSubmittedAnswer('');
        }
    }, [phase, question?.id]);

    const myIndex = me ? players.findIndex((p) => p.id === me.id) : -1;
    const myServerData = myIndex >= 0 ? players[myIndex] : null;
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

    const handleVote = (index: number) => {
        if (!me) return;
        setSelected(index);
        send({ type: 'VOTE', playerId: me.id, choice: String(index) });
    };

    const handleSubmitText = (e: React.FormEvent) => {
        e.preventDefault();
        if (!me || !answerInput.trim()) return;
        const text = answerInput.trim();
        setSubmittedAnswer(text);
        send({ type: 'VOTE', playerId: me.id, choice: text });
    };

    return (
        <div className="h-dvh w-full max-w-md mx-auto bg-slate-950 text-white flex flex-col overflow-hidden">
            {!isJoined ? (
                <form onSubmit={handleJoin} className="flex-1 flex flex-col justify-center p-6 space-y-6">
                    <div className="text-center space-y-2">
                        <h1 className="text-3xl font-black">🎉 忘年会クイズ</h1>
                        <p className="text-slate-400 text-sm">ニックネームを入力してください</p>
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
                        placeholder="ニックネーム（例：たろう）"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        className="w-full p-4 rounded-2xl bg-slate-900 border border-slate-700 text-lg text-center font-bold focus:outline-none focus:border-indigo-500"
                    />

                    <button
                        type="submit"
                        className="w-full py-4 rounded-2xl bg-indigo-600 active:scale-95 transition text-xl font-black"
                    >
                        参加する
                    </button>
                </form>
            ) : (
                <div className="flex-1 flex flex-col p-5 overflow-hidden">
                    <div className="flex justify-between items-center pb-4 shrink-0">
                        {/* 문제 진행 중 제한시간 바 */}
                        {phase === 'QUESTION' && question && (
                            <MobileTimer
                                key={question.id}
                                duration={question.timeLimit}
                                remainingMs={remainingMs}
                                syncedAt={syncedAt}
                            />
                        )}
                        <span className="font-bold text-lg">
                            {myServerData!.avatar} {myServerData!.nickname}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-slate-800 text-sm text-emerald-400 font-bold">
                            {myServerData!.score} pts
                        </span>
                    </div>

                    {/* 대기실 */}
                    {phase === 'LOBBY' && (
                        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                            <div className="text-6xl animate-bounce">{myServerData!.avatar}</div>
                            <h2 className="text-2xl font-black">参加完了！</h2>
                            <p className="text-slate-400">
                                司会がスタートするまで<br />そのままお待ちください。
                            </p>
                        </div>
                    )}

                    {/* 게임 설명 (INTRO) */}
                    {phase === 'INTRO' && question && (
                        <div className="flex-1 flex flex-col justify-center space-y-5">
                            <div className="bg-slate-900 border border-indigo-500/50 rounded-3xl p-6 space-y-4">
                                <p className="text-center text-xs font-bold text-indigo-300">
                                    {question.type === 'BALANCE' ? 'GAME 1 / 2' : 'GAME 2 / 2'}
                                </p>
                                <h2 className="text-2xl font-black text-center">
                                    {question.type === 'BALANCE' ? '⚖️ バランスゲーム' : '🔍 ズーム画像クイズ'}
                                </h2>
                                <div className="text-sm text-slate-200 space-y-2.5 leading-relaxed">
                                    {question.type === 'BALANCE' ? (
                                        <>
                                            <p>• 選択肢の中から1つを選択！</p>
                                            <p>• <span className="text-amber-400 font-bold">1番多い選択肢が +100pt</span>、少ないほど減点（最下位は 0pt）！</p>
                                            <p>• 最初は<span className="text-emerald-400 font-bold">スコアなしの練習問題</span>です。</p>
                                        </>
                                    ) : (
                                        <>
                                            <p>• 拡大された写真を見てテキストで回答！</p>
                                            <p>• 日本語・韓国語・英語どれでもOK！</p>
                                            <p>• <span className="text-amber-400 font-bold">難易度＆スピードで高得点</span>（最大250pt）！</p>
                                            <p className="text-xs text-slate-300">Easy: 100〜150 ／ Normal: 150〜200 ／ Hard・Special: 200〜250</p>
                                            <p className="text-xs text-slate-400">※回答を修正すると修正時の時間が適用されます。</p>
                                            <p>• 最初は<span className="text-emerald-400 font-bold">スコアなしの練習問題</span>です。</p>
                                        </>
                                    )}
                                </div>
                            </div>
                            <p className="text-center text-sm text-slate-400 animate-pulse">
                                まもなく始まります...
                            </p>
                        </div>
                    )}

                    {/* 문제 화면 */}
                    {phase === 'QUESTION' && question && (
                        question.type === 'BALANCE' ? (
                            <div className="flex-1 flex flex-col gap-3">
                                <div className="py-2 text-center space-y-1 shrink-0">
                                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${question.isPractice ? 'bg-emerald-500/20 text-emerald-300' : 'text-amber-400'
                                        }`}>
                                        {question.isPractice ? '🔰 練習問題（スコアなし）' : `BALANCE GAME ・ ${questionLabel}`}
                                    </span>
                                    <h2 className="text-xl font-black">{question.title}</h2>
                                </div>
                                {(question.options || []).map((opt, idx) => {
                                    const color = OPTION_COLORS[idx % OPTION_COLORS.length];
                                    const letter = String.fromCharCode(65 + idx);
                                    const isSelected = selected === idx;
                                    return (
                                        <button
                                            key={idx}
                                            onClick={() => handleVote(idx)}
                                            className={`flex-1 rounded-2xl px-5 py-3 text-xl font-black transition active:scale-95 border-4 ${isSelected ? `${color.selected} shadow-lg` : `${color.btn} border-transparent opacity-90`
                                                }`}
                                        >
                                            {letter}. {opt}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <form onSubmit={handleSubmitText} className="flex-1 flex flex-col gap-3">
                                <div className="text-center space-y-1.5">
                                    <div className="flex items-center justify-center gap-2 flex-wrap">
                                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${question.isPractice ? 'bg-emerald-500/20 text-emerald-300' : 'text-amber-400'
                                            }`}>
                                            {question.isPractice ? '🔰 練習問題（スコアなし）' : `ZOOM QUIZ ・ ${questionLabel}`}
                                        </span>
                                        {question.difficulty && DIFFICULTY_STYLES[question.difficulty] && (
                                            <span
                                                className={`text-xs font-black px-2.5 py-0.5 rounded-full border ${DIFFICULTY_STYLES[question.difficulty].className
                                                    }`}
                                            >
                                                {DIFFICULTY_STYLES[question.difficulty].label}
                                            </span>
                                        )}
                                    </div>
                                    <h2 className="text-lg font-black">{question.title}</h2>
                                </div>

                                <div className="w-full h-44 rounded-2xl overflow-hidden border-2 border-amber-400 bg-black shrink-0">
                                    <img
                                        src={question.imageUrl}
                                        alt="zoom"
                                        className="w-full h-full object-cover"
                                        style={{
                                            transform: `scale(${question.zoomScale || 4.5})`,
                                            transformOrigin: question.zoomOrigin || '50% 50%',
                                        }}
                                    />
                                </div>

                                <input
                                    type="text"
                                    placeholder="答えを入力してください"
                                    value={answerInput}
                                    onChange={(e) => setAnswerInput(e.target.value)}
                                    className="w-full p-4 rounded-2xl bg-slate-900 border border-slate-700 text-lg text-center font-bold focus:outline-none focus:border-amber-400"
                                />

                                <button
                                    type="submit"
                                    className="w-full py-4 rounded-2xl bg-amber-500 text-slate-950 active:scale-95 transition text-xl font-black"
                                >
                                    {submittedAnswer ? '回答を変更する（時間更新）' : '回答を送信'}
                                </button>

                                {submittedAnswer && (
                                    <p className="text-center text-sm text-emerald-400 font-bold">
                                        ✅ 送信済み: 「{submittedAnswer}」
                                    </p>
                                )}
                            </form>
                        )
                    )}

                    {/* 결과 화면 */}
                    {phase === 'RESULT' && question && (
                        question.type === 'BALANCE' ? (() => {
                            const balanceResults = roundResult?.balanceResults || [];
                            const myResult = selected !== null ? balanceResults.find((r) => r.index === selected) : undefined;

                            return (
                                <div className="flex-1 flex flex-col space-y-4 overflow-y-auto pb-4">
                                    <div
                                        className={`p-4 rounded-2xl text-center border ${!myResult
                                            ? 'bg-slate-800/80 border-slate-700'
                                            : myResult.points > 0 || (question.isPractice && myResult.rank === 1)
                                                ? 'bg-emerald-500/20 border-emerald-400'
                                                : 'bg-rose-500/20 border-rose-400'
                                            }`}
                                    >
                                        <p className="text-2xl font-black">
                                            {!myResult
                                                ? '⏱️ 時間切れ！'
                                                : question.isPractice
                                                    ? `📊 ${myResult.rank}位！（練習・0pt）`
                                                    : myResult.points > 0
                                                        ? `🎉 ${myResult.rank}位！ +${myResult.points}pt`
                                                        : `😢 最下位... 0pt`}
                                        </p>
                                        <p className="text-xs text-slate-300 mt-1">{question.title}</p>
                                    </div>

                                    {/* 다중 비율 게이지 바 */}
                                    <div className="w-full h-11 rounded-xl overflow-hidden flex font-black text-sm shadow shrink-0 bg-slate-800">
                                        {balanceResults.map((item) => {
                                            if (item.percent <= 0) return null;
                                            const color = OPTION_COLORS[item.index % OPTION_COLORS.length];
                                            const letter = String.fromCharCode(65 + item.index);
                                            return (
                                                <div
                                                    key={item.index}
                                                    style={{ width: `${item.percent}%` }}
                                                    className={`${color.bar} flex items-center justify-center px-1 truncate`}
                                                >
                                                    {letter} {item.percent}%
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* 선택지별 결과 목록 */}
                                    <div className="space-y-2.5">
                                        {balanceResults.map((item) => {
                                            const color = OPTION_COLORS[item.index % OPTION_COLORS.length];
                                            const letter = String.fromCharCode(65 + item.index);
                                            return (
                                                <div key={item.index} className={`bg-slate-900 border ${color.card} rounded-2xl p-3.5`}>
                                                    <div className="flex justify-between items-center mb-2">
                                                        <p className={`text-sm font-bold ${color.text}`}>
                                                            {letter}. {item.label} ({item.voters.length}名)
                                                        </p>
                                                        <span className="text-xs font-black text-amber-400">
                                                            {item.rank}位 ・ {question.isPractice ? '0pt' : `+${item.points}pt`}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {item.voters.length === 0 ? (
                                                            <span className="text-xs text-slate-500">なし</span>
                                                        ) : (
                                                            item.voters.map((name, i) => (
                                                                <span key={i} className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${color.badge}`}>
                                                                    {name}
                                                                </span>
                                                            ))
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })() : (() => {
                            const myEntry = me ? roundResult?.correctEntries?.find((e) => e.playerId === me.id) : undefined;
                            const isCorrect = Boolean(myEntry);
                            return (
                                <div className="flex-1 flex flex-col space-y-4 overflow-y-auto pb-4">
                                    <div
                                        className={`p-4 rounded-2xl text-center border ${isCorrect
                                            ? 'bg-emerald-500/20 border-emerald-400'
                                            : 'bg-rose-500/20 border-rose-400'
                                            }`}
                                    >
                                        <p className="text-2xl font-black">
                                            {isCorrect
                                                ? question.isPractice
                                                    ? `🎉 正解！（練習・0pt）`
                                                    : `🎉 正解！ +${myEntry!.points}pt`
                                                : '😢 不正解...'}
                                        </p>
                                        {isCorrect && (
                                            <p className="text-xs text-emerald-300 mt-0.5">回答スピード: {myEntry!.elapsedSec}秒</p>
                                        )}
                                        <p className="text-sm font-bold text-white mt-1">
                                            正解: {roundResult?.displayAnswer}
                                        </p>
                                        {submittedAnswer && (
                                            <p className="text-xs text-slate-300 mt-1">あなたの回答: {submittedAnswer}</p>
                                        )}
                                    </div>

                                    <div className="w-full h-56 rounded-2xl overflow-hidden border-2 border-slate-700 bg-black shrink-0">
                                        <img src={question.imageUrl} alt="original" className="w-full h-full object-contain" />
                                    </div>
                                </div>
                            );
                        })()
                    )}

                    {/* 최종 순위 */}
                    {phase === 'FINAL' && (
                        <div className="flex-1 flex flex-col space-y-4 overflow-y-auto">
                            <div className="bg-indigo-600/30 border border-indigo-400 rounded-3xl p-5 text-center">
                                <p className="text-sm text-indigo-200">あなたの最終順位</p>
                                <p className="text-4xl font-black mt-1">
                                    🏆 {myIndex + 1}位 ({myServerData!.score}pt)
                                </p>
                            </div>

                            <div className="space-y-2">
                                <p className="text-sm font-bold text-slate-400">全体ランキング</p>
                                {players.map((row, idx) => (
                                    <div
                                        key={row.id}
                                        className={`flex justify-between p-4 rounded-2xl font-bold ${row.id === me!.id ? 'bg-indigo-900/50 border border-indigo-400' : 'bg-slate-900'
                                            }`}
                                    >
                                        <span>
                                            {idx + 1}位 {row.avatar} {row.nickname}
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