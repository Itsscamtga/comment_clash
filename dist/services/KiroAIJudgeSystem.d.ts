export interface CommentAnalysis {
    eloquenceScore: number;
    creativity: number;
    humor: number;
    relevance: number;
    overallQuality: number;
    linguisticMetrics: {
        vocabularyRichness: number;
        sentenceComplexity: number;
        rhetoricalDevices: string[];
    };
}
export interface KiroVerdict {
    commentId: string;
    verdict: string;
    highlights: string[];
    score: number;
    wildCardTriggered: boolean;
}
export interface KiroFeedback {
    sessionId: string;
    topComments: KiroVerdict[];
    generalObservations: string[];
    deliveredAt: Date;
    processingTime: number;
}
export declare class KiroAIJudgeSystem {
    private readonly API_ENDPOINT;
    private readonly API_KEY;
    private readonly FEEDBACK_TIMEOUT;
    constructor(apiKey?: string);
    analyzeComment(commentText: string, context: {
        topic: string;
        sessionId: string;
        participantCount: number;
    }): Promise<CommentAnalysis>;
    generateVerdict(comments: Array<{
        id: string;
        text: string;
        analysis: CommentAnalysis;
        votes: number;
    }>, sessionContext: {
        topic: string;
        sessionId: string;
        gameMode: string;
    }): Promise<KiroVerdict[]>;
    deliverFeedback(sessionId: string, comments: Array<{
        id: string;
        text: string;
        userId: string;
        votes: number;
    }>, sessionContext: {
        topic: string;
        gameMode: string;
        duration: number;
    }): Promise<KiroFeedback>;
    triggerWildCard(sessionId: string, trigger: {
        type: 'exceptional_creativity' | 'unanimous_favorite' | 'controversial_split';
        commentId: string;
        metrics: Record<string, number>;
    }): Promise<{
        triggered: boolean;
        effect: string;
        description: string;
    }>;
    private makeAPICall;
    private parseAnalysisResponse;
    private generateSingleVerdict;
    private generateHighlights;
    private shouldTriggerWildCard;
    private generateObservations;
    private logWildCardEvent;
    private generateMockResponse;
}
