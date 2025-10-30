import { GameResponse, PlayerStats } from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
export interface DetailedPlayerStats extends PlayerStats {
    participationRate: number;
    averageVotesReceived: number;
    averageVotesGiven: number;
    commentQualityTrend: number[];
    performanceByGameMode: {
        regular: {
            wins: number;
            games: number;
            winRate: number;
        };
        tripleThread: {
            wins: number;
            games: number;
            winRate: number;
        };
        chaosRounds: {
            wins: number;
            games: number;
            winRate: number;
        };
    };
    timeBasedStats: {
        gamesThisWeek: number;
        gamesThisMonth: number;
        longestSession: number;
        averageSessionTime: number;
    };
    socialStats: {
        uniqueOpponents: number;
        favoriteOpponents: string[];
        rivalries: Array<{
            userId: string;
            wins: number;
            losses: number;
        }>;
    };
}
export interface PerformanceMetrics {
    consistency: number;
    improvement: number;
    clutchFactor: number;
    adaptability: number;
    longevity: number;
}
export interface StatisticsSnapshot {
    timestamp: Date;
    stats: DetailedPlayerStats;
    metrics: PerformanceMetrics;
    rank: number;
    percentile: number;
}
export declare class PlayerStatisticsTracker {
    private dataStore;
    constructor(dataStore: DataStore);
    trackGameParticipation(userId: string, gameData: {
        sessionId: string;
        gameMode: 'regular' | 'tripleThread' | 'chaosRound';
        duration: number;
        won: boolean;
        eloquenceScore: number;
        votesReceived: number;
        votesGiven: number;
        opponents: string[];
    }): Promise<GameResponse<DetailedPlayerStats>>;
    getDetailedPlayerStats(userId: string): Promise<GameResponse<DetailedPlayerStats>>;
    calculatePerformanceMetrics(userId: string): Promise<GameResponse<PerformanceMetrics>>;
    getPerformanceHistory(userId: string, days?: number): Promise<GameResponse<StatisticsSnapshot[]>>;
    comparePlayerStats(userId1: string, userId2: string): Promise<GameResponse<{
        player1Stats: DetailedPlayerStats;
        player2Stats: DetailedPlayerStats;
        comparison: {
            winRateDifference: number;
            eloquenceDifference: number;
            experienceDifference: number;
            strengthsP1: string[];
            strengthsP2: string[];
            overallAdvantage: string;
        };
    }>>;
    private getDetailedStats;
    private storeDetailedStats;
    private initializeDetailedStats;
    private updateEloquenceTracking;
    private updateVotingStats;
    private updateGameModeStats;
    private updateTimeBasedStats;
    private updateSocialStats;
    private calculateConsistency;
    private calculateImprovement;
    private calculateClutchFactor;
    private calculateAdaptability;
    private calculateLongevity;
    private identifyPlayerStrengths;
    private determineOverallAdvantage;
    private createPerformanceSnapshot;
    getTopPerformers(metric: keyof PerformanceMetrics, limit?: number): Promise<GameResponse<Array<{
        userId: string;
        value: number;
        rank: number;
    }>>>;
    generatePlayerReport(userId: string): Promise<GameResponse<{
        summary: string;
        strengths: string[];
        areasForImprovement: string[];
        recommendations: string[];
        nextMilestones: string[];
    }>>;
    private identifyStrengths;
    private identifyWeaknesses;
    private generateRecommendations;
    private identifyNextMilestones;
}
