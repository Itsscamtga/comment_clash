import { DataStore } from '../storage/DataStore';
export interface KarmaTransaction {
    id: string;
    userId: string;
    amount: number;
    type: 'earned' | 'spent' | 'bonus' | 'penalty';
    reason: string;
    sessionId?: string;
    timestamp: Date;
    balanceAfter: number;
}
export interface KarmaBalance {
    userId: string;
    currentBalance: number;
    totalEarned: number;
    totalSpent: number;
    lastUpdated: Date;
    transactions: KarmaTransaction[];
}
export interface KarmaEarningRules {
    participation: number;
    winBonus: number;
    eloquenceBonus: number;
    votesReceivedMultiplier: number;
    streakBonus: number;
    achievementBonus: number;
    dailyLoginBonus: number;
}
export declare class KarmaSystem {
    private dataStore;
    private earningRules;
    private readonly DEFAULT_EARNING_RULES;
    constructor(dataStore: DataStore, earningRules?: KarmaEarningRules);
    getKarmaBalance(userId: string): Promise<KarmaBalance>;
    earnKarma(userId: string, amount: number, reason: string, sessionId?: string): Promise<KarmaTransaction>;
    spendKarma(userId: string, amount: number, reason: string, sessionId?: string): Promise<{
        success: boolean;
        transaction?: KarmaTransaction;
        error?: string;
    }>;
    calculateGameKarma(gameResult: {
        userId: string;
        sessionId: string;
        won: boolean;
        eloquenceScore: number;
        votesReceived: number;
        currentStreak: number;
        achievements: string[];
    }): Promise<{
        totalKarma: number;
        breakdown: Record<string, number>;
    }>;
    awardGameKarma(gameResult: {
        userId: string;
        sessionId: string;
        won: boolean;
        eloquenceScore: number;
        votesReceived: number;
        currentStreak: number;
        achievements: string[];
    }): Promise<KarmaTransaction>;
    awardDailyLoginBonus(userId: string): Promise<KarmaTransaction | null>;
    getKarmaLeaderboard(limit?: number): Promise<Array<{
        userId: string;
        currentBalance: number;
        totalEarned: number;
        rank: number;
    }>>;
    getTransactionHistory(userId: string, limit?: number, type?: 'earned' | 'spent' | 'bonus' | 'penalty'): Promise<KarmaTransaction[]>;
    validateKarmaSpending(userId: string, amount: number): Promise<{
        valid: boolean;
        currentBalance: number;
        error?: string;
    }>;
    transferKarma(fromUserId: string, toUserId: string, amount: number, reason: string): Promise<{
        success: boolean;
        transactions?: KarmaTransaction[];
        error?: string;
    }>;
    private saveKarmaBalance;
    private getAllKarmaBalances;
    private generateTransactionId;
}
