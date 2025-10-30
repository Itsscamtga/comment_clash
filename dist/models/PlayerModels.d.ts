import { Player, PlayerStats, PlayerRole, CommentPower, PowerEffect, LeaderboardEntry, TimeCapsule } from '../types/index.js';
export declare class PlayerModel implements Player {
    userId: string;
    username: string;
    role: PlayerRole;
    stats: PlayerStats;
    karmaBalance: number;
    joinedAt: Date;
    constructor(data: Partial<Player>);
    static getDefaultStats(): PlayerStats;
    validate(): void;
    private validateStats;
    getWinRate(): number;
    canEvolveRole(): PlayerRole | null;
    addWin(eloquenceScore: number): void;
    addLoss(): void;
    updateEloquenceScore(newScore: number): void;
    awardKarma(amount: number): void;
    spendKarma(amount: number): boolean;
    addAchievement(achievement: string): void;
    toJSON(): any;
    static fromJSON(data: any): PlayerModel;
}
export declare class PowerEffectModel implements PowerEffect {
    type: CommentPower;
    description: string;
    karmaCost: number;
    isActive: boolean;
    constructor(data: Partial<PowerEffect>);
    validate(): void;
    static getAvailablePowers(): PowerEffectModel[];
    toJSON(): any;
    static fromJSON(data: any): PowerEffectModel;
}
export declare class LeaderboardEntryModel implements LeaderboardEntry {
    userId: string;
    username: string;
    score: number;
    rank: number;
    eloquenceScore?: number;
    constructor(data: Partial<LeaderboardEntry>);
    validate(): void;
    toJSON(): any;
    static fromJSON(data: any): LeaderboardEntryModel;
}
export declare class TimeCapsuleModel implements TimeCapsule {
    id: string;
    weekOf: Date;
    topComments: any[];
    topicTags: string[];
    createdAt: Date;
    constructor(data: Partial<TimeCapsule>);
    private generateTimeCapsuleId;
    private getWeekStart;
    private formatWeekKey;
    private getWeekNumber;
    validate(): void;
    addComment(comment: any): void;
    addTopicTag(tag: string): void;
    getWeekKey(): string;
    toJSON(): any;
    static fromJSON(data: any): TimeCapsuleModel;
}
export declare class ScoringUtils {
    static calculateFinalScore(voteCount: number, eloquenceScore?: number): number;
    static calculateEloquenceScore(content: string): number;
    static determineWinner(entries: LeaderboardEntryModel[]): LeaderboardEntryModel | null;
    static calculateRankings(entries: LeaderboardEntryModel[]): LeaderboardEntryModel[];
}
