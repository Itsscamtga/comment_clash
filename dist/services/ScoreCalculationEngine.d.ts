import { CommentSubmission, VoteRecord, LeaderboardEntry, GameResponse } from '../types/index.js';
export interface ScoreCalculationOptions {
    includeEloquenceBonus?: boolean;
    includeTimingBonus?: boolean;
    includePowerEffects?: boolean;
    customWeights?: ScoreWeights;
}
export interface ScoreWeights {
    voteWeight: number;
    eloquenceWeight: number;
    timingWeight: number;
    powerWeight: number;
}
export interface DetailedScore {
    baseScore: number;
    eloquenceBonus: number;
    timingBonus: number;
    powerBonus: number;
    finalScore: number;
    breakdown: ScoreBreakdown;
}
export interface ScoreBreakdown {
    totalVotes: number;
    doubleVotes: number;
    eloquenceScore: number;
    timingScore: number;
    powerEffects: string[];
    penalties: string[];
}
export interface TieBreakingResult {
    winner: CommentSubmission;
    tieBreakingCriteria: string[];
    eliminatedComments: CommentSubmission[];
}
export declare class ScoreCalculationEngine {
    private customWeights?;
    private defaultWeights;
    constructor(customWeights?: ScoreWeights | undefined);
    calculateSessionScores(comments: CommentSubmission[], votes: VoteRecord[], options?: ScoreCalculationOptions): Promise<GameResponse<LeaderboardEntry[]>>;
    calculateDetailedScore(comment: CommentSubmission, votes: VoteRecord[], options: ScoreCalculationOptions, weights: ScoreWeights): Promise<DetailedScore>;
    calculateWinnerWithTieBreaking(comments: CommentSubmission[], votes: VoteRecord[]): GameResponse<TieBreakingResult>;
    private applyTieBreakingRules;
    private calculateTimingScore;
    private calculatePowerBonus;
    private calculateRankingsWithTieBreaking;
    private sortTiedEntries;
    getScoreDistribution(entries: LeaderboardEntry[]): Record<string, number>;
    calculateAverageScore(entries: LeaderboardEntry[]): number;
    identifyOutliers(entries: LeaderboardEntry[]): {
        high: LeaderboardEntry[];
        low: LeaderboardEntry[];
    };
}
