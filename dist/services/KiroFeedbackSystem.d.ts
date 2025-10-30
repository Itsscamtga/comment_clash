import { KiroAIJudgeSystem, KiroFeedback } from './KiroAIJudgeSystem';
import { DataStore } from '../storage/DataStore';
export interface FeedbackDeliveryOptions {
    includeDetailedAnalysis: boolean;
    maxProcessingTime: number;
    wildCardEnabled: boolean;
}
export interface SessionFeedbackSummary {
    sessionId: string;
    participantCount: number;
    averageEloquence: number;
    topPerformer: {
        userId: string;
        score: number;
        verdict: string;
    };
    wildCardEvents: number;
    deliveryTime: number;
    feedback: KiroFeedback;
}
export declare class KiroFeedbackSystem {
    private kiroJudge;
    private dataStore;
    constructor(kiroJudge: KiroAIJudgeSystem, dataStore: DataStore);
    deliverSessionFeedback(sessionId: string, comments: Array<{
        id: string;
        text: string;
        userId: string;
        votes: number;
        submittedAt: Date;
    }>, sessionContext: {
        topic: string;
        gameMode: string;
        duration: number;
        startedAt: Date;
    }, options?: FeedbackDeliveryOptions): Promise<SessionFeedbackSummary>;
    getStoredFeedback(sessionId: string): Promise<KiroFeedback | null>;
    generatePersonalizedFeedback(userId: string, sessionId: string, userComment: {
        id: string;
        text: string;
        votes: number;
    }): Promise<{
        personalVerdict: string;
        improvementSuggestions: string[];
        strengthsIdentified: string[];
        kiroScore: number;
    }>;
    getPlayerFeedbackHistory(userId: string, limit?: number): Promise<Array<{
        sessionId: string;
        date: Date;
        kiroScore: number;
        verdict: string | null;
        improvements: string[];
    }>>;
    generateWittyResponse(commentText: string, context: {
        topic: string;
        gameMode: string;
        playerCount: number;
    }): Promise<string>;
    private calculateSessionStatistics;
    private processWildCardEvents;
    private storeFeedback;
    private updatePlayerKiroStats;
    private updatePlayerFeedbackHistory;
    private generatePersonalInsights;
}
