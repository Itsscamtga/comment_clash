import { GameResponse, LeaderboardEntry } from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
import { TripleThreadModeSystem, TopicLeaderboard, CombinedResults } from './TripleThreadModeSystem.js';
export interface CrossTopicWeights {
    participationWeight: number;
    consistencyWeight: number;
    diversityWeight: number;
    winnerBonusWeight: number;
}
export interface ParticipantPerformance {
    userId: string;
    username: string;
    topicScores: Record<string, number>;
    topicRanks: Record<string, number>;
    participationCount: number;
    averageScore: number;
    consistencyScore: number;
    topicWins: number;
    bestTopicScore: number;
    worstTopicScore: number;
    combinedScore: number;
    overallRank: number;
}
export interface TopicAnalytics {
    topicId: string;
    topicTitle: string;
    averageScore: number;
    participationRate: number;
    competitiveness: number;
    difficulty: number;
}
export declare class TripleThreadScoringSystem {
    private dataStore;
    private tripleThreadSystem;
    private defaultWeights;
    constructor(dataStore: DataStore, tripleThreadSystem: TripleThreadModeSystem);
    calculateCombinedResults(sessionId: string, customWeights?: Partial<CrossTopicWeights>): Promise<GameResponse<CombinedResults>>;
    calculateParticipantPerformances(sessionId: string, topicLeaderboards: TopicLeaderboard[], weights: CrossTopicWeights): Promise<ParticipantPerformance[]>;
    private calculateWeightedCombinedScore;
    private calculateDiversityBonus;
    private calculateParticipationStats;
    getAllTopicLeaderboards(sessionId: string): Promise<GameResponse<TopicLeaderboard[]>>;
    getTopicAnalytics(sessionId: string): Promise<GameResponse<TopicAnalytics[]>>;
    getParticipantCrossTopicAnalysis(sessionId: string, userId: string): Promise<GameResponse<ParticipantPerformance>>;
    compareParticipants(sessionId: string, userId1: string, userId2: string): Promise<GameResponse<{
        participant1: ParticipantPerformance;
        participant2: ParticipantPerformance;
        comparison: {
            scoreDifference: number;
            rankDifference: number;
            strengthsP1: string[];
            strengthsP2: string[];
            topicComparisons: Record<string, {
                p1Score: number;
                p2Score: number;
                winner: string;
            }>;
        };
    }>>;
    setCustomWeights(sessionId: string, weights: Partial<CrossTopicWeights>): Promise<GameResponse<boolean>>;
    getCustomWeights(sessionId: string): Promise<CrossTopicWeights>;
    predictFinalRanking(sessionId: string): Promise<GameResponse<LeaderboardEntry[]>>;
    getRecommendationsForParticipant(sessionId: string, userId: string): Promise<GameResponse<string[]>>;
}
