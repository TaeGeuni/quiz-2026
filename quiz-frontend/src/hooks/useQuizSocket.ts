import { useEffect, useRef, useState, useCallback } from 'react';
import type { GamePhase, Player, Question, RoundResult } from '../types';

export interface ServerState {
    phase: GamePhase;
    players: Player[];
    question: Question | null;
    questionLabel: string;
    nextPhaseHint: 'QUESTION' | 'INTRO' | 'FINAL';
    remainingMs: number;
    syncedAt: number;
    roundResult: RoundResult | null;
}

export function useQuizSocket() {
    const wsRef = useRef<WebSocket | null>(null);
    const [state, setState] = useState<ServerState>({
        phase: 'LOBBY',
        players: [],
        question: null,
        questionLabel: '',
        nextPhaseHint: 'QUESTION',
        remainingMs: 0,
        syncedAt: Date.now(),
        roundResult: null,
    });

    useEffect(() => {
        let reconnectTimer: number;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;

        const connect = () => {
            const ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            ws.onmessage = (e) => {
                const data = JSON.parse(e.data);
                if (data.type === 'STATE_SYNC') {
                    setState({
                        phase: data.phase,
                        players: data.players || [],
                        question: data.question,
                        questionLabel: data.questionLabel || '',
                        nextPhaseHint: data.nextPhaseHint || 'QUESTION',
                        remainingMs: data.remainingMs ?? 0,
                        syncedAt: Date.now(),
                        roundResult: data.roundResult,
                    });
                }
            };

            ws.onclose = () => {
                reconnectTimer = window.setTimeout(connect, 2000);
            };
        };

        connect();
        return () => {
            clearTimeout(reconnectTimer);
            wsRef.current?.close();
        };
    }, []);

    const send = useCallback((payload: Record<string, unknown>) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify(payload));
        }
    }, []);

    return { state, send };
}