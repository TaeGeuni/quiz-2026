import { useState } from 'react';

// public/images/ 에 넣어둔 이미지 목록
const PRESET_IMAGES = [
    '/images/cat.jpg',
    '/images/rocketchat.jpg',
    '/images/dolphin.jpg',
    '/images/panda.jpg',
    '/images/chestnut.jpg',
    '/images/umaibo.jpg',
    '/images/atom.jpg',
    '/images/takoyaki.jpg',
    '/images/bibimbap.avif',
    '/images/SCT_logo.jpg',
];

export default function ZoomTestPage() {
    const [imageUrl, setImageUrl] = useState(PRESET_IMAGES[0]);
    const [scale, setScale] = useState(4.5);
    const [originX, setOriginX] = useState(50);
    const [originY, setOriginY] = useState(50);
    const [copied, setCopied] = useState(false);

    const originStr = `${originX}% ${originY}%`;

    const goSnippet = `ImageURL:   "${imageUrl}",\nZoomScale:  ${scale.toFixed(1)},\nZoomOrigin: "${originStr}",`;

    // 원본 사진 클릭 시 해당 위치를 중심점(ZoomOrigin)으로 지정
    const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
        const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
        setOriginX(Math.max(0, Math.min(100, x)));
        setOriginY(Math.max(0, Math.min(100, y)));
    };

    const handleCopy = async () => {
        await navigator.clipboard.writeText(goSnippet);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    return (
        <div className="min-h-screen bg-slate-950 text-white p-6 space-y-6">
            <h1 className="text-2xl font-black text-amber-400">🔍 줌 퀴즈 배율 & 좌표 테스터</h1>

            {/* 이미지 선택 */}
            <div className="flex flex-wrap gap-2 items-center">
                {PRESET_IMAGES.map((img) => (
                    <button
                        key={img}
                        onClick={() => setImageUrl(img)}
                        className={`px-3 py-1.5 rounded-xl text-sm font-bold cursor-pointer border ${imageUrl === img
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                            }`}
                    >
                        {img.replace('/images/', '')}
                    </button>
                ))}
                <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="/images/파일명.jpg"
                    className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono w-56"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                {/* 왼쪽: 컨트롤 + 원본 클릭 영역 */}
                <div className="space-y-5 bg-slate-900 p-6 rounded-3xl border border-slate-800">
                    <div>
                        <p className="text-sm font-bold text-slate-300 mb-2">
                            🎯 원본 사진 (원하는 지점을 클릭하면 중심점이 바로 이동합니다)
                        </p>
                        <div
                            onClick={handleImageClick}
                            className="relative w-full max-w-xl h-80 rounded-2xl overflow-hidden border-2 border-slate-700 bg-black cursor-crosshair"
                        >
                            <img src={imageUrl} alt="origin picker" className="w-full h-full object-cover" />
                            {/* 현재 중심점 빨간 마커 */}
                            <div
                                style={{ left: `${originX}%`, top: `${originY}%` }}
                                className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white bg-rose-500/80 pointer-events-none shadow"
                            />
                        </div>
                    </div>

                    {/* 슬라이더 */}
                    <div className="space-y-3">
                        <div>
                            <div className="flex justify-between text-sm font-bold mb-1">
                                <span>ZoomScale (확대 배율)</span>
                                <span className="text-amber-400">{scale.toFixed(1)}x</span>
                            </div>
                            <input
                                type="range"
                                min="1"
                                max="10"
                                step="0.1"
                                value={scale}
                                onChange={(e) => setScale(parseFloat(e.target.value))}
                                className="w-full accent-amber-400"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <div className="flex justify-between text-sm font-bold mb-1">
                                    <span>Origin X (가로)</span>
                                    <span className="text-sky-400">{originX}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={originX}
                                    onChange={(e) => setOriginX(parseInt(e.target.value, 10))}
                                    className="w-full accent-sky-400"
                                />
                            </div>
                            <div>
                                <div className="flex justify-between text-sm font-bold mb-1">
                                    <span>Origin Y (세로)</span>
                                    <span className="text-emerald-400">{originY}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={originY}
                                    onChange={(e) => setOriginY(parseInt(e.target.value, 10))}
                                    className="w-full accent-emerald-400"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Go 코드 복사 박스 */}
                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                        <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-slate-400">main.go 붙여넣기용</span>
                            <button
                                onClick={handleCopy}
                                className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
                            >
                                {copied ? '✅ 복사됨!' : '📋 코드 복사'}
                            </button>
                        </div>
                        <pre className="text-sm font-mono text-emerald-300 whitespace-pre-wrap">{goSnippet}</pre>
                    </div>
                </div>

                {/* 오른쪽: 실제 게임 화면 미리보기 (호스트 + 모바일) */}
                <div className="space-y-6">
                    <div>
                        <p className="text-sm font-bold text-amber-400 mb-2">🖥️ 호스트 화면 미리보기 (max-w-xl / h-96)</p>
                        <div className="w-full max-w-xl h-96 rounded-3xl overflow-hidden border-4 border-amber-400 shadow-2xl bg-black">
                            <img
                                src={imageUrl}
                                alt="host preview"
                                className="w-full h-full object-cover"
                                style={{
                                    transform: `scale(${scale})`,
                                    transformOrigin: originStr,
                                }}
                            />
                        </div>
                    </div>

                    <div>
                        <p className="text-sm font-bold text-sky-400 mb-2">📱 모바일 화면 미리보기 (max-w-md / h-44)</p>
                        <div className="w-full max-w-md h-44 rounded-2xl overflow-hidden border-2 border-amber-400 bg-black">
                            <img
                                src={imageUrl}
                                alt="mobile preview"
                                className="w-full h-full object-cover"
                                style={{
                                    transform: `scale(${scale})`,
                                    transformOrigin: originStr,
                                }}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}