import { Player, PlayerStats, PlayerRole, GameResponse } from '../types/index.js';
export interface PlayerManager {
    /**
     * Create or get player profile
     */
    getOrCreatePlayer(userId: string, username: string): Promise<GameResponse<Player>>;
    /**
     * Update player statistics
     */
    updatePlayerStats(userId: string, stats: Partial<PlayerStats>): Promise<GameResponse<Player>>;
    /**
     * Get player by user ID
     */
    getPlayer(userId: string): Promise<GameResponse<Player>>;
    /**
     * Update player role based on achievements
     */
    updatePlayerRole(userId: string): Promise<GameResponse<Player>>;
    /**
     * Add karma to player balance
     */
    addKarma(userId: string, amount: number): Promise<GameResponse<Player>>;
    /**
     * Spend karma from player balance
     */
    spendKarma(userId: string, amount: number): Promise<GameResponse<Player>>;
    /**
     * Check if player has sufficient karma
     */
    hasKarma(userId: string, amount: number): Promise<GameResponse<boolean>>;
    /**
     * Get player leaderboard
     */
    getLeaderboard(limit?: number): Promise<GameResponse<Player[]>>;
    /**
     * Award achievement to player
     */
    awardAchievement(userId: string, achievement: string): Promise<GameResponse<Player>>;
    /**
     * Calculate role evolution eligibility
     */
    checkRoleEvolution(userId: string): Promise<GameResponse<PlayerRole | null>>;
}
