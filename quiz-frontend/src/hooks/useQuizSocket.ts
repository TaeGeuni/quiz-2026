import { useEffect, useRef, useState, useCallback } from 'react';
import type { BalanceQuestion, GamePhase, Player, VoteResult } from '../types';

export interface ServerState {
    phase: GamePhase;
    players: Player[];
    question: BalanceQuestion | null;
    questionIndex: number;
    totalQuestions: number;
    voteResult: VoteResult | null;
}

export function useQuizSocket() {
    const wsRef = useRef<WebSocket | null>(null);
    const [state, setState] = useState<ServerState>({
        phase: 'LOBBY',
        players: [],
        question: null,
        questionIndex: 0,
        totalQuestions: 0,
        voteResult: null,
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
                        questionIndex: data.questionIndex,
                        totalQuestions: data.totalQuestions,
                        voteResult: data.voteResult,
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