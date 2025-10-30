import { RedisClient } from '@devvit/public-api';
export declare class DataStore {
    private redis;
    constructor(redis: RedisClient);
    setSession(sessionId: string, data: any): Promise<void>;
    getSession(sessionId: string): Promise<any | null>;
    deleteSession(sessionId: string): Promise<void>;
    setSessionExpiry(sessionId: string, expirySeconds: number): Promise<void>;
    setPlayer(userId: string, data: any): Promise<void>;
    getPlayer(userId: string): Promise<any | null>;
    addComment(sessionId: string, commentId: string, data: any): Promise<void>;
    getComments(sessionId: string): Promise<Record<string, any>>;
    getComment(sessionId: string, commentId: string): Promise<any | null>;
    addVote(sessionId: string, voteId: string, data: any): Promise<void>;
    getVotes(sessionId: string): Promise<Record<string, any>>;
    addParticipant(sessionId: string, userId: string): Promise<void>;
    removeParticipant(sessionId: string, userId: string): Promise<void>;
    getParticipants(sessionId: string): Promise<string[]>;
    isParticipant(sessionId: string, userId: string): Promise<boolean>;
    getParticipantCount(sessionId: string): Promise<number>;
    addToLeaderboard(key: string, userId: string, score: number): Promise<void>;
    getLeaderboard(key: string, limit?: number): Promise<Array<{
        member: string;
        score: number;
    }>>;
    addToTimeCapsule(weekKey: string, data: any): Promise<void>;
    getTimeCapsule(weekKey: string): Promise<any | null>;
    exists(key: string): Promise<boolean>;
    increment(key: string): Promise<number>;
    setWithExpiry(key: string, value: string, expirySeconds: number): Promise<void>;
    getKeys(pattern: string): Promise<string[]>;
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    keys(pattern: string): Promise<string[]>;
    getAllPlayers(): Promise<any[]>;
}
