import { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import { Volume2, VolumeX, Play, ArrowRight, Trophy, Users } from 'lucide-react';
import { MOCK_QUESTIONS, type GamePhase, type Player, type VoteResult } from '../types';
import { sound } from '../utils/sound';

export default function HostPage() {
    const [phase, setPhase] = useState<GamePhase>('LOBBY');
    const [bgmOn, setBgmOn] = useState(false);
    const [qIndex, setQIndex] = useState(0);
    const [timeLeft, setTimeLeft] = useState(10);

    // 테스트용 목업 참가자 (추후 WebSocket으로 실시간 수신)
    const [players, setPlayers] = useState<Player[]>([
        { id: '1', nickname: '김대리', avatar: '🦊', score: 0 },
        { id: '2', nickname: '이과장', avatar: '🐻', score: 0 },
        { id: '3', nickname: '박사원', avatar: '🐰', score: 0 },
        { id: '4', nickname: '최팀장', avatar: '🦁', score: 0 },
    ]);

    // 테스트용 목업 투표 결과
    const [voteResult, setVoteResult] = useState<VoteResult>({
        optionAVoters: ['김대리', '이과장', '최팀장'],
        optionBVoters: ['박사원'],
    });

    const currentQ = MOCK_QUESTIONS[qIndex];
    // 현재 접속 주소 기반으로 모바일 참가 URL 생성
    const joinUrl = `${window.location.origin}/play`;

    const toggleBgm = () => {
        const next = !bgmOn;
        setBgmOn(next);
        sound.toggleBGM(next);
    };

    // 타이머 동작
    useEffect(() => {
        if (phase !== 'QUESTION') return;
        if (timeLeft <= 0) {
            handleShowResult();
            return;
        }
        const timer = setTimeout(() => {
            sound.playTick(timeLeft <= 3);
            setTimeLeft((prev) => prev - 1);
        }, 1000);
        return () => clearTimeout(timer);
    }, [phase, timeLeft]);

    const startQuestion = (idx: number) => {
        setQIndex(idx);
        setTimeLeft(MOCK_QUESTIONS[idx].timeLimit);
        setPhase('QUESTION');
    };

    const handleShowResult = () => {
        sound.playReveal();
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });

        // 다수결 승리자 점수 부여 (목업 로직)
        const aCount = voteResult.optionAVoters.length;
        const bCount = voteResult.optionBVoters.length;
        const winners = aCount >= bCount ? voteResult.optionAVoters : voteResult.optionBVoters;

        setPlayers((prev) =>
            prev.map((p) => (winners.includes(p.nickname) ? { ...p, score: p.score + 100 } : p))
        );
        setPhase('RESULT');
    };

    const handleNext = () => {
        if (qIndex + 1 < MOCK_QUESTIONS.length) {
            startQuestion(qIndex + 1);
        } else {
            sound.playReveal();
            confetti({ particleCount: 180, spread: 100, origin: { y: 0.5 } });
            setPhase('FINAL');
        }
    };

    // 비율 계산
    const totalVotes = voteResult.optionAVoters.length + voteResult.optionBVoters.length || 1;
    const percentA = Math.round((voteResult.optionAVoters.length / totalVotes) * 100);
    const percentB = 100 - percentA;

    return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col p-6">
            {/* 상단 관리자 바 */}
            <header className="flex justify-between items-center pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                    <span className="text-2xl font-black bg-gradient-to-r from-amber-400 to-pink-500 bg-clip-text text-transparent">
                        🎉 2026 송년회 밸런스 퀴즈
                    </span>
                    <span className="px-3 py-1 bg-slate-800 rounded-full text-sm flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-emerald-400" /> {players.length}명 접속 중
                    </span>
                </div>
                <button
                    onClick={toggleBgm}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center gap-2 text-sm font-medium cursor-pointer"
                >
                    {bgmOn ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                    BGM {bgmOn ? 'ON' : 'OFF'}
                </button>
            </header>

            {/* 메인 콘텐츠 */}
            <main className="flex-1 flex flex-col items-center justify-center max-w-5xl w-full mx-auto py-8">
                {/* 1. 로비 (QR코드 & 대기실) */}
                {phase === 'LOBBY' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-10 w-full items-center">
                        <div className="bg-white text-slate-900 p-8 rounded-3xl flex flex-col items-center shadow-2xl">
                            <p className="text-lg font-bold mb-4">📱 휴대폰으로 QR코드를 스캔하세요!</p>
                            <QRCodeSVG value={joinUrl} size={240} />
                            <p className="mt-4 text-sm text-slate-500 font-mono">{joinUrl}</p>
                        </div>

                        <div className="flex flex-col gap-6">
                            <div>
                                <h2 className="text-2xl font-bold mb-4">입장한 참가자 ({players.length}명)</h2>
                                <div className="flex flex-wrap gap-3">
                                    {players.map((p) => (
                                        <span
                                            key={p.id}
                                            className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-2xl text-lg font-semibold animate-bounce"
                                            style={{ animationDuration: '2.5s' }}
                                        >
                                            {p.avatar} {p.nickname}
                                        </span>
                                    ))}
                                </div>
                            </div>
                            <button
                                onClick={() => startQuestion(0)}
                                className="w-full py-5 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 rounded-2xl text-2xl font-black flex items-center justify-center gap-3 shadow-lg cursor-pointer"
                            >
                                <Play className="w-7 h-7 fill-current" /> 게임 시작하기
                            </button>
                        </div>
                    </div>
                )}

                {/* 2. 문제 출제 화면 */}
                {phase === 'QUESTION' && (
                    <div className="w-full text-center space-y-10">
                        <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-slate-800 border-4 border-amber-400 text-5xl font-black text-amber-400">
                            {timeLeft}
                        </div>
                        <h1 className="text-4xl md:text-5xl font-black leading-tight">
                            Q{qIndex + 1}. {currentQ.title}
                        </h1>
                        <div className="grid grid-cols-2 gap-6">
                            <div className="p-10 rounded-3xl bg-rose-600/90 border-4 border-rose-400 text-3xl font-extrabold shadow-xl">
                                A. {currentQ.optionA}
                            </div>
                            <div className="p-10 rounded-3xl bg-sky-600/90 border-4 border-sky-400 text-3xl font-extrabold shadow-xl">
                                B. {currentQ.optionB}
                            </div>
                        </div>
                    </div>
                )}

                {/* 3. 라운드 결과 (비율 & 선택자 공개) */}
                {phase === 'RESULT' && (
                    <div className="w-full space-y-8">
                        <h2 className="text-3xl font-black text-center">
                            결과 공개! 다수결 승리 쪽이 +100점 🎉
                        </h2>

                        {/* 비율 게이지 바 */}
                        <div className="w-full h-16 rounded-2xl overflow-hidden flex font-black text-2xl shadow-lg">
                            <div
                                style={{ width: `${percentA}%` }}
                                className="bg-rose-500 flex items-center justify-center transition-all duration-700"
                            >
                                {percentA}%
                            </div>
                            <div
                                style={{ width: `${percentB}%` }}
                                className="bg-sky-500 flex items-center justify-center transition-all duration-700"
                            >
                                {percentB}%
                            </div>
                        </div>

                        {/* 누가 무엇을 선택했는지 표시 */}
                        <div className="grid grid-cols-2 gap-6">
                            <div className="bg-slate-900 border border-rose-500/50 rounded-3xl p-6">
                                <h3 className="text-xl font-bold text-rose-400 mb-4">
                                    A. {currentQ.optionA} ({voteResult.optionAVoters.length}명)
                                </h3>
                                <div className="flex flex-wrap gap-2">
                                    {voteResult.optionAVoters.map((name) => (
                                        <span key={name} className="px-3 py-1.5 bg-rose-500/20 text-rose-200 rounded-xl font-semibold">
                                            {name}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <div className="bg-slate-900 border border-sky-500/50 rounded-3xl p-6">
                                <h3 className="text-xl font-bold text-sky-400 mb-4">
                                    B. {currentQ.optionB} ({voteResult.optionBVoters.length}명)
                                </h3>
                                <div className="flex flex-wrap gap-2">
                                    {voteResult.optionBVoters.map((name) => (
                                        <span key={name} className="px-3 py-1.5 bg-sky-500/20 text-sky-200 rounded-xl font-semibold">
                                            {name}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-center pt-4">
                            <button
                                onClick={handleNext}
                                className="px-10 py-4 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-2xl text-xl font-black flex items-center gap-2 cursor-pointer"
                            >
                                {qIndex + 1 < MOCK_QUESTIONS.length ? '다음 문제로' : '최종 순위 보기'}
                                <ArrowRight className="w-6 h-6" />
                            </button>
                        </div>
                    </div>
                )}

                {/* 4. 최종 순위표 */}
                {phase === 'FINAL' && (
                    <div className="w-full max-w-2xl space-y-6 text-center">
                        <Trophy className="w-20 h-20 text-amber-400 mx-auto" />
                        <h1 className="text-4xl font-black">🏆 최종 순위표</h1>
                        <div className="space-y-3">
                            {[...players]
                                .sort((a, b) => b.score - a.score)
                                .map((p, idx) => (
                                    <div
                                        key={p.id}
                                        className={`flex items-center justify-between p-5 rounded-2xl text-xl font-bold ${idx === 0
                                            ? 'bg-gradient-to-r from-amber-500/30 to-yellow-500/20 border-2 border-amber-400'
                                            : 'bg-slate-900 border border-slate-800'
                                            }`}
                                    >
                                        <div className="flex items-center gap-4">
                                            <span className="w-8 text-2xl font-black text-amber-400">{idx + 1}위</span>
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