import { PlayerRole } from '../types/index.js';
import { PlayerError, PlayerNotFoundError } from '../errors/GameErrors.js';
import { PlayerModel } from '../models/PlayerModels.js';
import { ErrorHandler } from '../errors/GameErrors.js';
export class PlayerManagerImpl {
    dataStore;
    roleEvolutionCriteria;
    achievements;
    constructor(dataStore) {
        this.dataStore = dataStore;
        this.roleEvolutionCriteria = this.initializeRoleEvolutionCriteria();
        this.achievements = this.initializeAchievements();
    }
    async getOrCreatePlayer(userId, username) {
        try {
            // Try to get existing player
            let playerData = await this.dataStore.getPlayer(userId);
            if (playerData) {
                const player = PlayerModel.fromJSON(playerData);
                return {
                    success: true,
                    data: player
                };
            }
            // Create new player
            const newPlayer = new PlayerModel({
                userId,
                username,
                role: PlayerRole.NEWCOMER,
                stats: PlayerModel.getDefaultStats(),
                karmaBalance: 100, // Starting karma
                joinedAt: new Date()
            });
            await this.dataStore.setPlayer(userId, newPlayer.toJSON());
            return {
                success: true,
                data: newPlayer
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async updatePlayerStats(userId, stats) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            // Update stats
            Object.assign(player.stats, stats);
            // Check for role evolution after stats update
            await this.checkAndUpdateRole(player);
            // Check for new achievements
            await this.checkAndAwardAchievements(player);
            await this.dataStore.setPlayer(userId, player.toJSON());
            return {
                success: true,
                data: player
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getPlayer(userId) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            return {
                success: true,
                data: player
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async updatePlayerRole(userId) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            const oldRole = player.role;
            await this.checkAndUpdateRole(player);
            if (player.role !== oldRole) {
                // Award role evolution karma bonus
                const karmaBonus = this.getRoleEvolutionKarmaBonus(player.role);
                player.awardKarma(karmaBonus);
                // Add role evolution achievement
                const achievementId = `role_evolution_${player.role}`;
                if (!player.stats.achievements.includes(achievementId)) {
                    player.addAchievement(achievementId);
                }
            }
            await this.dataStore.setPlayer(userId, player.toJSON());
            return {
                success: true,
                data: player
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async addKarma(userId, amount) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            player.awardKarma(amount);
            await this.dataStore.setPlayer(userId, player.toJSON());
            return {
                success: true,
                data: player
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async spendKarma(userId, amount) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            const success = player.spendKarma(amount);
            if (!success) {
                throw new PlayerError(`Insufficient karma: required ${amount}, available ${player.karmaBalance}`);
            }
            await this.dataStore.setPlayer(userId, player.toJSON());
            return {
                success: true,
                data: player
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async hasKarma(userId, amount) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            return {
                success: true,
                data: player.karmaBalance >= amount
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getLeaderboard(limit = 10) {
        try {
            // Get top players from leaderboard
            const leaderboardData = await this.dataStore.getLeaderboard('global_leaderboard', limit);
            const players = [];
            for (const entry of leaderboardData) {
                const playerData = await this.dataStore.getPlayer(entry.member);
                if (playerData) {
                    players.push(PlayerModel.fromJSON(playerData));
                }
            }
            return {
                success: true,
                data: players
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async awardAchievement(userId, achievement) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            // Check if achievement already exists
            if (player.stats.achievements.includes(achievement)) {
                return {
                    success: true,
                    data: player
                };
            }
            player.addAchievement(achievement);
            // Award karma for achievement
            const achievementDef = this.achievements.find(a => a.id === achievement);
            if (achievementDef) {
                player.awardKarma(achievementDef.rewardKarma);
            }
            await this.dataStore.setPlayer(userId, player.toJSON());
            return {
                success: true,
                data: player
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async checkRoleEvolution(userId) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            const nextRole = player.canEvolveRole();
            return {
                success: true,
                data: nextRole
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    // Private helper methods
    async checkAndUpdateRole(player) {
        const currentCriteria = this.roleEvolutionCriteria.find(c => c.role === player.role);
        if (!currentCriteria || !currentCriteria.nextRole) {
            return; // Already at max role or no evolution path
        }
        const requirements = currentCriteria.requirements;
        let canEvolve = true;
        // Check all requirements
        if (player.stats.wins < requirements.minWins)
            canEvolve = false;
        if (player.stats.averageEloquenceScore < requirements.minEloquenceScore)
            canEvolve = false;
        if (player.stats.bestWinStreak < requirements.minWinStreak)
            canEvolve = false;
        if (requirements.minTotalGames && player.stats.totalGames < requirements.minTotalGames)
            canEvolve = false;
        // Check special achievements if required
        if (requirements.specialAchievements) {
            for (const achievement of requirements.specialAchievements) {
                if (!player.stats.achievements.includes(achievement)) {
                    canEvolve = false;
                    break;
                }
            }
        }
        if (canEvolve) {
            player.role = currentCriteria.nextRole;
        }
    }
    async checkAndAwardAchievements(player) {
        for (const achievement of this.achievements) {
            // Skip if already earned and is unique
            if (achievement.isUnique && player.stats.achievements.includes(achievement.id)) {
                continue;
            }
            // Check if criteria is met
            if (achievement.criteria(player)) {
                player.addAchievement(achievement.id);
                player.awardKarma(achievement.rewardKarma);
            }
        }
    }
    getRoleEvolutionKarmaBonus(role) {
        const bonuses = {
            [PlayerRole.NEWCOMER]: 0,
            [PlayerRole.WORDSMITH]: 100,
            [PlayerRole.DEBATE_MASTER]: 250,
            [PlayerRole.LEGEND]: 500
        };
        return bonuses[role] || 0;
    }
    initializeRoleEvolutionCriteria() {
        return [
            {
                role: PlayerRole.NEWCOMER,
                nextRole: PlayerRole.WORDSMITH,
                requirements: {
                    minWins: 1,
                    minEloquenceScore: 0,
                    minWinStreak: 0
                },
                description: 'Win your first game to become a Wordsmith'
            },
            {
                role: PlayerRole.WORDSMITH,
                nextRole: PlayerRole.DEBATE_MASTER,
                requirements: {
                    minWins: 5,
                    minEloquenceScore: 70,
                    minWinStreak: 0,
                    minTotalGames: 10
                },
                description: 'Win 5 games with 70+ average eloquence and play 10+ games'
            },
            {
                role: PlayerRole.DEBATE_MASTER,
                nextRole: PlayerRole.LEGEND,
                requirements: {
                    minWins: 15,
                    minEloquenceScore: 85,
                    minWinStreak: 3,
                    minTotalGames: 25,
                    specialAchievements: ['triple_crown', 'chaos_master']
                },
                description: 'Win 15 games with 85+ eloquence, 3+ win streak, and special achievements'
            },
            {
                role: PlayerRole.LEGEND,
                nextRole: null,
                requirements: {
                    minWins: 0,
                    minEloquenceScore: 0,
                    minWinStreak: 0
                },
                description: 'Maximum role achieved'
            }
        ];
    }
    initializeAchievements() {
        return [
            // Performance Achievements
            {
                id: 'first_win',
                name: 'First Victory',
                description: 'Win your first game',
                criteria: (player) => player.stats.wins >= 1,
                rewardKarma: 50,
                isUnique: true,
                category: 'performance'
            },
            {
                id: 'hat_trick',
                name: 'Hat Trick',
                description: 'Win 3 games in a row',
                criteria: (player) => player.stats.winStreak >= 3,
                rewardKarma: 100,
                isUnique: false,
                category: 'streak'
            },
            {
                id: 'perfect_streak',
                name: 'Perfect Streak',
                description: 'Win 5 games in a row',
                criteria: (player) => player.stats.winStreak >= 5,
                rewardKarma: 200,
                isUnique: false,
                category: 'streak'
            },
            {
                id: 'eloquent_speaker',
                name: 'Eloquent Speaker',
                description: 'Achieve 90+ average eloquence score',
                criteria: (player) => player.stats.averageEloquenceScore >= 90,
                rewardKarma: 150,
                isUnique: true,
                category: 'performance'
            },
            {
                id: 'veteran_player',
                name: 'Veteran Player',
                description: 'Play 50 games',
                criteria: (player) => player.stats.totalGames >= 50,
                rewardKarma: 100,
                isUnique: true,
                category: 'participation'
            },
            {
                id: 'champion',
                name: 'Champion',
                description: 'Win 25 games',
                criteria: (player) => player.stats.wins >= 25,
                rewardKarma: 300,
                isUnique: true,
                category: 'performance'
            },
            {
                id: 'triple_crown',
                name: 'Triple Crown',
                description: 'Win all 3 topics in a Triple Thread session',
                criteria: (player) => player.stats.achievements.includes('triple_thread_sweep'),
                rewardKarma: 250,
                isUnique: false,
                category: 'special'
            },
            {
                id: 'chaos_master',
                name: 'Chaos Master',
                description: 'Win 3 games during chaos events',
                criteria: (player) => player.stats.achievements.includes('chaos_winner_3'),
                rewardKarma: 200,
                isUnique: true,
                category: 'special'
            },
            {
                id: 'karma_collector',
                name: 'Karma Collector',
                description: 'Accumulate 1000 karma',
                criteria: (player) => player.karmaBalance >= 1000,
                rewardKarma: 100,
                isUnique: true,
                category: 'participation'
            },
            {
                id: 'social_butterfly',
                name: 'Social Butterfly',
                description: 'Participate in 100 games',
                criteria: (player) => player.stats.totalGames >= 100,
                rewardKarma: 200,
                isUnique: true,
                category: 'participation'
            },
            {
                id: 'comeback_king',
                name: 'Comeback King',
                description: 'Win after losing 5 games in a row',
                criteria: (player) => player.stats.achievements.includes('comeback_victory'),
                rewardKarma: 150,
                isUnique: false,
                category: 'special'
            },
            {
                id: 'power_user',
                name: 'Power User',
                description: 'Use 10 different comment powers',
                criteria: (player) => player.stats.achievements.includes('power_variety_10'),
                rewardKarma: 100,
                isUnique: true,
                category: 'special'
            }
        ];
    }
    // Public utility methods
    async getPlayerProgress(userId) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            const currentCriteria = this.roleEvolutionCriteria.find(c => c.role === player.role);
            if (!currentCriteria || !currentCriteria.nextRole) {
                return {
                    success: true,
                    data: {
                        currentRole: player.role,
                        nextRole: null,
                        progressToNext: {
                            winsNeeded: 0,
                            eloquenceNeeded: 0,
                            streakNeeded: 0,
                            gamesNeeded: 0,
                            achievementsNeeded: []
                        },
                        recentAchievements: player.stats.achievements.slice(-5)
                    }
                };
            }
            const req = currentCriteria.requirements;
            const progressToNext = {
                winsNeeded: Math.max(0, req.minWins - player.stats.wins),
                eloquenceNeeded: Math.max(0, req.minEloquenceScore - player.stats.averageEloquenceScore),
                streakNeeded: Math.max(0, req.minWinStreak - player.stats.bestWinStreak),
                gamesNeeded: Math.max(0, (req.minTotalGames || 0) - player.stats.totalGames),
                achievementsNeeded: (req.specialAchievements || []).filter(achievement => !player.stats.achievements.includes(achievement))
            };
            return {
                success: true,
                data: {
                    currentRole: player.role,
                    nextRole: currentCriteria.nextRole,
                    progressToNext,
                    recentAchievements: player.stats.achievements.slice(-5)
                }
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getAvailableAchievements() {
        return this.achievements;
    }
    async getRoleEvolutionPath() {
        return this.roleEvolutionCriteria;
    }
    async updateGlobalLeaderboard(userId, score) {
        try {
            await this.dataStore.addToLeaderboard('global_leaderboard', userId, score);
            return {
                success: true,
                data: true
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async processGameResult(userId, won, eloquenceScore, specialContext) {
        try {
            const playerData = await this.dataStore.getPlayer(userId);
            if (!playerData) {
                throw new PlayerNotFoundError(userId);
            }
            const player = PlayerModel.fromJSON(playerData);
            // Update basic stats
            if (won) {
                player.addWin(eloquenceScore);
            }
            else {
                player.addLoss();
            }
            // Award special achievements based on context
            if (specialContext) {
                await this.processSpecialAchievements(player, won, specialContext);
            }
            // Check for role evolution and achievements
            await this.checkAndUpdateRole(player);
            await this.checkAndAwardAchievements(player);
            // Update global leaderboard
            const totalScore = player.stats.wins * 100 + player.stats.averageEloquenceScore;
            await this.updateGlobalLeaderboard(userId, totalScore);
            await this.dataStore.setPlayer(userId, player.toJSON());
            return {
                success: true,
                data: player
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async processSpecialAchievements(player, won, context) {
        if (won && context.isChaosRound) {
            // Track chaos wins
            const chaosWins = player.stats.achievements.filter(a => a.startsWith('chaos_win_')).length + 1;
            player.addAchievement(`chaos_win_${chaosWins}`);
            if (chaosWins >= 3) {
                player.addAchievement('chaos_winner_3');
            }
        }
        if (context.isTripleThread && context.topicWins === 3) {
            player.addAchievement('triple_thread_sweep');
        }
        // Check for comeback victory (win after losing streak)
        if (won && player.stats.winStreak === 1) {
            // This would need additional tracking of recent losses
            // For now, we'll use a simplified check
            player.addAchievement('comeback_victory');
        }
    }
}
