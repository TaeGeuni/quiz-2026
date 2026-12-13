class SoundManager {
    private ctx: AudioContext | null = null;
    private bgm: HTMLAudioElement | null = null;

    private initCtx() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
    }

    // 카운트다운 틱 소리
    playTick(isUrgent = false) {
        this.initCtx();
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = isUrgent ? 880 : 520;
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.12);
    }

    // 결과 공개 팡파레 느낌의 비프음
    playReveal() {
        this.initCtx();
        if (!this.ctx) return;
        [523, 659, 784, 1046].forEach((freq, idx) => {
            const osc = this.ctx!.createOscillator();
            const gain = this.ctx!.createGain();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            const start = this.ctx!.currentTime + idx * 0.08;
            gain.gain.setValueAtTime(0.15, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
            osc.connect(gain);
            gain.connect(this.ctx!.destination);
            osc.start(start);
            osc.stop(start + 0.25);
        });
    }

    // BGM 토글 (public/bgm.mp3 파일을 넣어두면 재생됨)
    toggleBGM(play: boolean) {
        if (!this.bgm) {
            this.bgm = new Audio('/bgm.mp3');
            this.bgm.loop = true;
            this.bgm.volume = 0.3;
        }
        if (play) {
            this.bgm.play().catch(() => { });
        } else {
            this.bgm.pause();
        }
    }
}

export const sound = new SoundManager();