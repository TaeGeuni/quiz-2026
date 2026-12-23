import { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import { Volume2, VolumeX, Play, ArrowRight, Trophy, Users, RotateCcw } from 'lucide-react';
import { sound } from '../utils/sound';
import { useQuizSocket } from '../hooks/useQuizSocket';
import { DIFFICULTY_STYLES, OPTION_COLORS } from '../types';

export default function HostPage() {
    const { state, send } = useQuizSocket();
    const { phase, players, question, questionLabel, nextPhaseHint, remainingMs, syncedAt, roundResult } = state;
    const [bgmOn, setBgmOn] = useState(false);
    const [timeLeft, setTimeLeft] = useState(10);

    const joinUrl = `${window.location.origin}/play`;

    const toggleBgm = () => {
        const next = !bgmOn;
        setBgmOn(next);
        sound.toggleBGM(next);
    };

    useEffect(() => {
        if (phase === 'RESULT') {
            sound.playReveal();
            confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        }
        if (phase === 'FINAL') {
            sound.playReveal();
            confetti({ particleCount: 180, spread: 100, origin: { y: 0.5 } });
        }
    }, [phase]);

    useEffect(() => {
        if (phase !== 'QUESTION' || !question) return;

        let remaining = question.timeLimit;
        setTimeLeft(remaining);

        const interval = setInterval(() => {
            remaining -= 1;
            setTimeLeft(remaining);

            if (remaining <= 0) {
                clearInterval(interval);
                send({ type: 'FINISH_QUESTION' });
            } else {
                sound.playTick(remaining <= 3);
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [phase, question?.id, send]);

    // 2. 문제 타이머 (0초 도달 후 0.3초 유예시간 적용)
    useEffect(() => {
        if (phase !== 'QUESTION' || !question) return;

        const endAt = syncedAt + remainingMs;
        let lastSec = Math.ceil(remainingMs / 1000);
        setTimeLeft(lastSec);

        const interval = window.setInterval(() => {
            const leftMs = Math.max(0, endAt - Date.now());
            const sec = Math.ceil(leftMs / 1000);

            if (sec !== lastSec) {
                lastSec = sec;
                setTimeLeft(sec);
                if (sec > 0) {
                    sound.playTick(sec <= 3);
                }
            }
            if (leftMs <= 0) {
                clearInterval(interval);
            }
        }, 100);

        return () => clearInterval(interval);
    }, [phase, question?.id, remainingMs, syncedAt]);

    const balanceResults = roundResult?.balanceResults || [];
    const correctEntries = roundResult?.correctEntries || [];

    const getNextButtonLabel = () => {
        if (nextPhaseHint === 'FINAL') return '最終ランキングを見る';
        if (nextPhaseHint === 'INTRO') return '第2ゲームへ進む';
        if (question?.isPractice) return '本番スタート！';
        return '次の問題へ';
    };

    return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col p-6">
            <header className="flex justify-between items-center pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                    <span className="text-2xl font-black bg-gradient-to-r from-amber-400 to-pink-500 bg-clip-text text-transparent">
                        🎉 2026 忘年会クイズ大会
                    </span>
                    <span className="px-3 py-1 bg-slate-800 rounded-full text-sm flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-emerald-400" /> {players.length}名 参加中
                    </span>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => send({ type: 'RESET_GAME' })}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center gap-1.5 text-sm cursor-pointer"
                    >
                        <RotateCcw className="w-4 h-4" /> リセット
                    </button>
                    <button
                        onClick={toggleBgm}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center gap-2 text-sm font-medium cursor-pointer"
                    >
                        {bgmOn ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                        BGM {bgmOn ? 'ON' : 'OFF'}
                    </button>
                </div>
            </header>

            <main className="flex-1 flex flex-col items-center justify-center max-w-5xl w-full mx-auto py-8">
                {/* 1. 로비 */}
                {phase === 'LOBBY' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-10 w-full items-center">
                        <div className="bg-white text-slate-900 p-8 rounded-3xl flex flex-col items-center shadow-2xl">
                            <p className="text-lg font-bold mb-4">📱 スマホでQRコードをスキャン！</p>
                            <QRCodeSVG value={joinUrl} size={240} />
                            <p className="mt-4 text-sm text-slate-500 font-mono">{joinUrl}</p>
                        </div>

                        <div className="flex flex-col gap-6">
                            <div>
                                <h2 className="text-2xl font-bold mb-4">参加メンバー ({players.length}名)</h2>
                                {players.length === 0 ? (
                                    <p className="text-slate-400">QRコードから参加すると、ここに表示されます...</p>
                                ) : (
                                    <div className="flex flex-wrap gap-3">
                                        {players.map((p) => (
                                            <span
                                                key={p.id}
                                                className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-2xl text-lg font-semibold"
                                            >
                                                {p.avatar} {p.nickname}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <button
                                onClick={() => send({ type: 'NEXT_STEP' })}
                                className="w-full py-5 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 rounded-2xl text-2xl font-black flex items-center justify-center gap-3 shadow-lg cursor-pointer"
                            >
                                <Play className="w-7 h-7 fill-current" /> ゲームスタート！
                            </button>
                        </div>
                    </div>
                )}

                {/* 2. 게임 설명 화면 (INTRO) */}
                {phase === 'INTRO' && question && (
                    <div className="w-full max-w-3xl bg-slate-900 border-2 border-indigo-500/60 rounded-3xl p-10 text-center space-y-8 shadow-2xl">
                        <span className="inline-block px-4 py-1.5 rounded-full bg-indigo-500/20 text-indigo-300 font-bold text-sm">
                            {question.type === 'BALANCE' ? 'GAME 1 / 2' : 'GAME 2 / 2'}
                        </span>
                        <h1 className="text-4xl md:text-5xl font-black">
                            {question.type === 'BALANCE' ? '⚖️ 第1ゲーム：バランスゲーム' : '🔍 第2ゲーム：ズーム画像クイズ'}
                        </h1>

                        <div className="text-left bg-slate-950/80 rounded-2xl p-6 space-y-4 text-xl text-slate-200 leading-relaxed">
                            {question.type === 'BALANCE' ? (
                                <>
                                    <p>1️⃣ 提示された選択肢の中から、制限時間内に1つを選びます。</p>
                                    <p>2️⃣ <span className="text-amber-400 font-bold">1番多い選択肢が +100pt</span>！順位が下がるごとに点数が減り、<span className="text-rose-400 font-bold">1番少ない選択肢は 0pt</span> です。</p>
                                    <p>3️⃣ まずはルール確認のため、<span className="text-emerald-400 font-bold">スコアなしの練習問題（1問）</span>からスタートします！</p>
                                </>
                            ) : (
                                <>
                                    <p>1️⃣ 超拡大された写真を見て、それが何かをテキストで入力します。</p>
                                    <p>2️⃣ <span className="text-sky-400 font-bold">日本語・韓国語・英語</span> どれで答えてもOK！</p>
                                    <p>3️⃣ <span className="text-amber-400 font-bold">難易度＆回答スピードで高得点！</span><br />
                                        <span className="text-base text-slate-300">
                                            Easy: 100〜150pt ／ Normal: 150〜200pt ／ Hard・Special: 200〜250pt
                                        </span><br />
                                        <span className="text-base text-slate-400">
                                            ※途中で回答を修正した場合は、修正した時間が適用されます。
                                        </span>
                                    </p>
                                    <p>4️⃣ まずは<span className="text-emerald-400 font-bold">スコアなしの練習問題（1問）</span>からスタートします！</p>
                                </>
                            )}
                        </div>

                        <button
                            onClick={() => send({ type: 'NEXT_STEP' })}
                            className="px-12 py-5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 rounded-2xl text-2xl font-black inline-flex items-center gap-3 cursor-pointer shadow-lg"
                        >
                            {question.isPractice ? '練習問題を始める' : 'ゲームを始める'}
                            <ArrowRight className="w-7 h-7" />
                        </button>
                    </div>
                )}

                {/* 3. 문제 화면 (QUESTION) */}
                {phase === 'QUESTION' && question && (
                    <div className="w-full text-center space-y-6">
                        <div className="flex items-center justify-center gap-4">
                            {question.isPractice && (
                                <span className="px-4 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-300 font-black text-lg">
                                    🔰 練習問題（スコア加算なし）
                                </span>
                            )}
                            <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-slate-800 border-4 border-amber-400 text-5xl font-black text-amber-400">
                                {timeLeft}
                            </div>
                        </div>

                        {/* 난이도 배지 (ZOOM 문제에 difficulty가 있을 때만 표시) */}
                        {question.difficulty && DIFFICULTY_STYLES[question.difficulty] && (
                            <div>
                                <span
                                    className={`inline-block px-5 py-1.5 rounded-full border-2 text-lg font-black tracking-wider shadow ${DIFFICULTY_STYLES[question.difficulty].className
                                        }`}
                                >
                                    {DIFFICULTY_STYLES[question.difficulty].label}
                                </span>
                            </div>
                        )}

                        <h1 className="text-4xl md:text-5xl font-black leading-tight">
                            <span className="text-amber-400 mr-3">[{questionLabel}]</span>
                            {question.title}
                        </h1>

                        {question.type === 'BALANCE' ? (
                            <div className="grid grid-cols-2 gap-6 pt-4">
                                {(question.options || []).map((opt, idx) => {
                                    const color = OPTION_COLORS[idx % OPTION_COLORS.length];
                                    const letter = String.fromCharCode(65 + idx);
                                    return (
                                        <div
                                            key={idx}
                                            className={`p-8 rounded-3xl border-4 text-3xl font-extrabold shadow-xl ${color.btn}`}
                                        >
                                            {letter}. {opt}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="mx-auto w-full max-w-xl h-96 rounded-3xl overflow-hidden border-4 border-amber-400 shadow-2xl bg-black">
                                <img
                                    src={question.imageUrl}
                                    alt="zoom quiz"
                                    className="w-full h-full object-cover"
                                    style={{
                                        transform: `scale(${question.zoomScale || 4.5})`,
                                        transformOrigin: question.zoomOrigin || '50% 50%',
                                    }}
                                />
                            </div>
                        )}
                    </div>
                )}

                {/* 4. 결과 화면 (RESULT) */}
                {phase === 'RESULT' && question && (
                    <div className="w-full space-y-8">
                        {question.isPractice && (
                            <div className="text-center">
                                <span className="px-5 py-2 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-300 font-black text-lg">
                                    🔰 練習問題の結果（スコアは加算されません）
                                </span>
                            </div>
                        )}

                        {question.type === 'BALANCE' ? (
                            <>
                                <h2 className="text-3xl font-black text-center">
                                    {question.isPractice ? '結果発表！（練習）' : '結果発表！多数派ほど高得点 🎉'}
                                </h2>

                                {/* 다중 비율 게이지 바 */}
                                <div className="w-full h-16 rounded-2xl overflow-hidden flex font-black text-xl shadow-lg bg-slate-800">
                                    {balanceResults.map((item) => {
                                        if (item.percent <= 0) return null;
                                        const color = OPTION_COLORS[item.index % OPTION_COLORS.length];
                                        const letter = String.fromCharCode(65 + item.index);
                                        return (
                                            <div
                                                key={item.index}
                                                style={{ width: `${item.percent}%` }}
                                                className={`${color.bar} flex items-center justify-center transition-all duration-700 px-1 truncate`}
                                            >
                                                {letter} {item.percent}%
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* 선택지별 순위·점수·투표자 카드 */}
                                <div className="grid grid-cols-2 gap-5">
                                    {balanceResults.map((item) => {
                                        const color = OPTION_COLORS[item.index % OPTION_COLORS.length];
                                        const letter = String.fromCharCode(65 + item.index);
                                        return (
                                            <div key={item.index} className={`bg-slate-900 border ${color.card} rounded-3xl p-5`}>
                                                <div className="flex justify-between items-center mb-3">
                                                    <h3 className={`text-xl font-bold ${color.text}`}>
                                                        {letter}. {item.label} ({item.voters.length}名)
                                                    </h3>
                                                    <span className="px-3 py-1 rounded-full bg-slate-800 text-sm font-black text-amber-400">
                                                        {item.rank}位 ・ {question.isPractice ? '0pt' : `+${item.points}pt`}
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    {item.voters.length === 0 ? (
                                                        <span className="text-sm text-slate-500">なし</span>
                                                    ) : (
                                                        item.voters.map((name, i) => (
                                                            <span key={i} className={`px-3 py-1.5 rounded-xl font-semibold ${color.badge}`}>
                                                                {name}
                                                            </span>
                                                        ))
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                                <div className="w-full h-80 rounded-3xl overflow-hidden border-4 border-emerald-400 shadow-2xl bg-black">
                                    <img src={question.imageUrl} alt="original" className="w-full h-full object-contain" />
                                </div>
                                <div className="space-y-6">
                                    <div className="bg-slate-900 border border-emerald-500/50 rounded-3xl p-6 text-center">
                                        <p className="text-sm font-bold text-emerald-400">正解は...</p>
                                        <p className="text-3xl font-black mt-2">{roundResult?.displayAnswer}</p>
                                    </div>
                                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-h-64 overflow-y-auto">
                                        <h3 className="text-xl font-bold text-amber-400 mb-3">
                                            ⚡ スピード正解ランキング（{correctEntries.length}名）
                                        </h3>
                                        <div className="space-y-2">
                                            {correctEntries.length === 0 ? (
                                                <span className="text-slate-500">正解者なし...</span>
                                            ) : (
                                                correctEntries.map((entry, i) => (
                                                    <div key={entry.playerId} className="flex justify-between items-center px-4 py-2 bg-emerald-500/15 rounded-xl font-bold">
                                                        <span>
                                                            {i + 1}位 {entry.nickname}
                                                            <span className="text-xs text-slate-400 ml-2">({entry.elapsedSec}秒)</span>
                                                        </span>
                                                        <span className="text-emerald-400">
                                                            {question.isPractice ? '0pt (練習)' : `+${entry.points}pt`}
                                                        </span>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="flex justify-center pt-4">
                            <button
                                onClick={() => send({ type: 'NEXT_STEP' })}
                                className="px-10 py-4 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-2xl text-xl font-black flex items-center gap-2 cursor-pointer"
                            >
                                {getNextButtonLabel()}
                                <ArrowRight className="w-6 h-6" />
                            </button>
                        </div>
                    </div>
                )}

                {/* 5. 최종 순위표 */}
                {phase === 'FINAL' && (
                    <div className="w-full max-w-2xl space-y-6 text-center">
                        <Trophy className="w-20 h-20 text-amber-400 mx-auto" />
                        <h1 className="text-4xl font-black">🏆 最終ランキング</h1>
                        <div className="space-y-3">
                            {players.map((p, idx) => (
                                <div
                                    key={p.id}
                                    className={`flex items-center justify-between p-5 rounded-2xl text-xl font-bold ${idx === 0
                                        ? 'bg-gradient-to-r from-amber-500/30 to-yellow-500/20 border-2 border-amber-400'
                                        : 'bg-slate-900 border border-slate-800'
                                        }`}
                                >
                                    <div className="flex items-center gap-4">
                                        <span className="w-8 text-2xl font-black text-amber-400">{idx + 1}位</span>
                                        <span>{p.avatar} {p.nickname}</span>
                                    </div>
                                    <span className="text-emerald-400">{p.score} pts</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}