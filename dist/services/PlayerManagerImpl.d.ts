import { PlayerManager } from '../interfaces/PlayerManager.js';
import { Player, PlayerStats, PlayerRole, GameResponse } from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
import { PlayerModel } from '../models/PlayerModels.js';
export interface RoleEvolutionCriteria {
    role: PlayerRole;
    nextRole: PlayerRole | null;
    requirements: {
        minWins: number;
        minEloquenceScore: number;
        minWinStreak: number;
        minTotalGames?: number;
        specialAchievements?: string[];
    };
    description: string;
}
export interface Achievement {
    id: string;
    name: string;
    description: string;
    criteria: (player: PlayerModel) => boolean;
    rewardKarma: number;
    isUnique: boolean;
    category: 'performance' | 'participation' | 'special' | 'streak';
}
export declare class PlayerManagerImpl implements PlayerManager {
    private dataStore;
    private roleEvolutionCriteria;
    private achievements;
    constructor(dataStore: DataStore);
    getOrCreatePlayer(userId: string, username: string): Promise<GameResponse<Player>>;
    updatePlayerStats(userId: string, stats: Partial<PlayerStats>): Promise<GameResponse<Player>>;
    getPlayer(userId: string): Promise<GameResponse<Player>>;
    updatePlayerRole(userId: string): Promise<GameResponse<Player>>;
    addKarma(userId: string, amount: number): Promise<GameResponse<Player>>;
    spendKarma(userId: string, amount: number): Promise<GameResponse<Player>>;
    hasKarma(userId: string, amount: number): Promise<GameResponse<boolean>>;
    getLeaderboard(limit?: number): Promise<GameResponse<Player[]>>;
    awardAchievement(userId: string, achievement: string): Promise<GameResponse<Player>>;
    checkRoleEvolution(userId: string): Promise<GameResponse<PlayerRole | null>>;
    private checkAndUpdateRole;
    private checkAndAwardAchievements;
    private getRoleEvolutionKarmaBonus;
    private initializeRoleEvolutionCriteria;
    private initializeAchievements;
    getPlayerProgress(userId: string): Promise<GameResponse<{
        currentRole: PlayerRole;
        nextRole: PlayerRole | null;
        progressToNext: {
            winsNeeded: number;
            eloquenceNeeded: number;
            streakNeeded: number;
            gamesNeeded: number;
            achievementsNeeded: string[];
        };
        recentAchievements: string[];
    }>>;
    getAvailableAchievements(): Promise<Achievement[]>;
    getRoleEvolutionPath(): Promise<RoleEvolutionCriteria[]>;
    updateGlobalLeaderboard(userId: string, score: number): Promise<GameResponse<boolean>>;
    processGameResult(userId: string, won: boolean, eloquenceScore: number, specialContext?: {
        isChaosRound?: boolean;
        isTripleThread?: boolean;
        topicWins?: number;
    }): Promise<GameResponse<Player>>;
    private processSpecialAchievements;
}
