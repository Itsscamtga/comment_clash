import { 
  GameResponse, 
  PlayerStats,
  ValidationError,
  PlayerError
} from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
import { PlayerModel } from '../models/PlayerModels.js';
import { ErrorHandler } from '../errors/GameErrors.js';

export interface DetailedPlayerStats extends PlayerStats {
  // Extended statistics
  participationRate: number; // Percentage of available games participated in
  averageVotesReceived: number;
  averageVotesGiven: number;
  commentQualityTrend: number[]; // Last 10 eloquence scores
  performanceByGameMode: {
    regular: { wins: number; games: number; winRate: number };
    tripleThread: { wins: number; games: number; winRate: number };
    chaosRounds: { wins: number; games: number; winRate: number };
  };
  timeBasedStats: {
    gamesThisWeek: number;
    gamesThisMonth: number;
    longestSession: number; // in minutes
    averageSessionTime: number;
  };
  socialStats: {
    uniqueOpponents: number;
    favoriteOpponents: string[]; // User IDs of frequently played against
    rivalries: Array<{ userId: string; wins: number; losses: number }>;
  };
}

export interface PerformanceMetrics {
  consistency: number; // 0-100, based on score variance
  improvement: number; // Trend over last 10 games
  clutchFactor: number; // Performance in close games
  adaptability: number; // Performance across different game modes
  longevity: number; // Sustained performance over time
}

export interface StatisticsSnapshot {
  timestamp: Date;
  stats: DetailedPlayerStats;
  metrics: PerformanceMetrics;
  rank: number;
  percentile: number;
}

export class PlayerStatisticsTracker {
  private dataStore: DataStore;

  constructor(dataStore: DataStore) {
    this.dataStore = dataStore;
  }

  async trackGameParticipation(
    userId: string, 
    gameData: {
      sessionId: string;
      gameMode: 'regular' | 'tripleThread' | 'chaosRound';
      duration: number; // in minutes
      won: boolean;
      eloquenceScore: number;
      votesReceived: number;
      votesGiven: number;
      opponents: string[];
    }
  ): Promise<GameResponse<DetailedPlayerStats>> {
    try {
      const playerData = await this.dataStore.getPlayer(userId);
      if (!playerData) {
        throw new PlayerError(`Player ${userId} not found`);
      }

      const player = PlayerModel.fromJSON(playerData);
      
      // Get or create detailed stats
      let detailedStats = await this.getDetailedStats(userId);
      if (!detailedStats) {
        detailedStats = this.initializeDetailedStats(player.stats);
      }

      // Update basic stats
      detailedStats.totalGames++;
      if (gameData.won) {
        detailedStats.wins++;
        detailedStats.winStreak++;
        detailedStats.bestWinStreak = Math.max(detailedStats.bestWinStreak, detailedStats.winStreak);
      } else {
        detailedStats.winStreak = 0;
      }

      // Update eloquence tracking
      this.updateEloquenceTracking(detailedStats, gameData.eloquenceScore);

      // Update voting stats
      this.updateVotingStats(detailedStats, gameData.votesReceived, gameData.votesGiven);

      // Update game mode specific stats
      this.updateGameModeStats(detailedStats, gameData.gameMode, gameData.won);

      // Update time-based stats
      this.updateTimeBasedStats(detailedStats, gameData.duration);

      // Update social stats
      await this.updateSocialStats(userId, detailedStats, gameData.opponents, gameData.won);

      // Store updated stats
      await this.storeDetailedStats(userId, detailedStats);

      // Create performance snapshot
      await this.createPerformanceSnapshot(userId, detailedStats);

      return {
        success: true,
        data: detailedStats
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async getDetailedPlayerStats(userId: string): Promise<GameResponse<DetailedPlayerStats>> {
    try {
      const detailedStats = await this.getDetailedStats(userId);
      if (!detailedStats) {
        const playerData = await this.dataStore.getPlayer(userId);
        if (!playerData) {
          throw new PlayerError(`Player ${userId} not found`);
        }
        
        const player = PlayerModel.fromJSON(playerData);
        const initializedStats = this.initializeDetailedStats(player.stats);
        await this.storeDetailedStats(userId, initializedStats);
        
        return {
          success: true,
          data: initializedStats
        };
      }

      return {
        success: true,
        data: detailedStats
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async calculatePerformanceMetrics(userId: string): Promise<GameResponse<PerformanceMetrics>> {
    try {
      const detailedStats = await this.getDetailedStats(userId);
      if (!detailedStats) {
        throw new PlayerError(`No detailed stats found for player ${userId}`);
      }

      const metrics: PerformanceMetrics = {
        consistency: this.calculateConsistency(detailedStats),
        improvement: this.calculateImprovement(detailedStats),
        clutchFactor: this.calculateClutchFactor(detailedStats),
        adaptability: this.calculateAdaptability(detailedStats),
        longevity: this.calculateLongevity(detailedStats)
      };

      return {
        success: true,
        data: metrics
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async getPerformanceHistory(userId: string, days: number = 30): Promise<GameResponse<StatisticsSnapshot[]>> {
    try {
      const historyData = await this.dataStore.get(`performance_history:${userId}`);
      if (!historyData) {
        return {
          success: true,
          data: []
        };
      }

      const history: StatisticsSnapshot[] = JSON.parse(historyData);
      const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      
      const recentHistory = history
        .filter(snapshot => new Date(snapshot.timestamp) >= cutoffDate)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      return {
        success: true,
        data: recentHistory
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async comparePlayerStats(userId1: string, userId2: string): Promise<GameResponse<{
    player1Stats: DetailedPlayerStats;
    player2Stats: DetailedPlayerStats;
    comparison: {
      winRateDifference: number;
      eloquenceDifference: number;
      experienceDifference: number;
      strengthsP1: string[];
      strengthsP2: string[];
      overallAdvantage: string; // userId of player with advantage
    };
  }>> {
    try {
      const [stats1Result, stats2Result] = await Promise.all([
        this.getDetailedPlayerStats(userId1),
        this.getDetailedPlayerStats(userId2)
      ]);

      if (!stats1Result.success) return stats1Result;
      if (!stats2Result.success) return stats2Result;

      const stats1 = stats1Result.data!;
      const stats2 = stats2Result.data!;

      const winRate1 = stats1.totalGames > 0 ? stats1.wins / stats1.totalGames : 0;
      const winRate2 = stats2.totalGames > 0 ? stats2.wins / stats2.totalGames : 0;

      const comparison = {
        winRateDifference: winRate1 - winRate2,
        eloquenceDifference: stats1.averageEloquenceScore - stats2.averageEloquenceScore,
        experienceDifference: stats1.totalGames - stats2.totalGames,
        strengthsP1: this.identifyPlayerStrengths(stats1, stats2),
        strengthsP2: this.identifyPlayerStrengths(stats2, stats1),
        overallAdvantage: this.determineOverallAdvantage(stats1, stats2, userId1, userId2)
      };

      return {
        success: true,
        data: {
          player1Stats: stats1,
          player2Stats: stats2,
          comparison
        }
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  // Private helper methods

  private async getDetailedStats(userId: string): Promise<DetailedPlayerStats | null> {
    const data = await this.dataStore.get(`detailed_stats:${userId}`);
    return data ? JSON.parse(data) : null;
  }

  private async storeDetailedStats(userId: string, stats: DetailedPlayerStats): Promise<void> {
    await this.dataStore.setWithExpiry(
      `detailed_stats:${userId}`,
      JSON.stringify(stats),
      30 * 24 * 60 * 60 // 30 days
    );
  }

  private initializeDetailedStats(basicStats: PlayerStats): DetailedPlayerStats {
    return {
      ...basicStats,
      participationRate: 0,
      averageVotesReceived: 0,
      averageVotesGiven: 0,
      commentQualityTrend: [],
      performanceByGameMode: {
        regular: { wins: 0, games: 0, winRate: 0 },
        tripleThread: { wins: 0, games: 0, winRate: 0 },
        chaosRounds: { wins: 0, games: 0, winRate: 0 }
      },
      timeBasedStats: {
        gamesThisWeek: 0,
        gamesThisMonth: 0,
        longestSession: 0,
        averageSessionTime: 0
      },
      socialStats: {
        uniqueOpponents: 0,
        favoriteOpponents: [],
        rivalries: []
      }
    };
  }

  private updateEloquenceTracking(stats: DetailedPlayerStats, eloquenceScore: number): void {
    // Update average
    const totalScore = stats.averageEloquenceScore * (stats.totalGames - 1) + eloquenceScore;
    stats.averageEloquenceScore = totalScore / stats.totalGames;

    // Update trend (keep last 10 scores)
    stats.commentQualityTrend.push(eloquenceScore);
    if (stats.commentQualityTrend.length > 10) {
      stats.commentQualityTrend.shift();
    }
  }

  private updateVotingStats(stats: DetailedPlayerStats, votesReceived: number, votesGiven: number): void {
    // Update averages
    const totalVotesReceived = stats.averageVotesReceived * (stats.totalGames - 1) + votesReceived;
    stats.averageVotesReceived = totalVotesReceived / stats.totalGames;

    const totalVotesGiven = stats.averageVotesGiven * (stats.totalGames - 1) + votesGiven;
    stats.averageVotesGiven = totalVotesGiven / stats.totalGames;

    stats.totalVotes += votesReceived;
  }

  private updateGameModeStats(
    stats: DetailedPlayerStats, 
    gameMode: 'regular' | 'tripleThread' | 'chaosRound', 
    won: boolean
  ): void {
    const modeStats = stats.performanceByGameMode[gameMode];
    modeStats.games++;
    if (won) {
      modeStats.wins++;
    }
    modeStats.winRate = modeStats.games > 0 ? modeStats.wins / modeStats.games : 0;
  }

  private updateTimeBasedStats(stats: DetailedPlayerStats, sessionDuration: number): void {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // This is simplified - in a real implementation, you'd track actual timestamps
    stats.timeBasedStats.gamesThisWeek++;
    stats.timeBasedStats.gamesThisMonth++;

    // Update session time stats
    stats.timeBasedStats.longestSession = Math.max(
      stats.timeBasedStats.longestSession, 
      sessionDuration
    );

    const totalSessionTime = stats.timeBasedStats.averageSessionTime * (stats.totalGames - 1) + sessionDuration;
    stats.timeBasedStats.averageSessionTime = totalSessionTime / stats.totalGames;
  }

  private async updateSocialStats(
    userId: string, 
    stats: DetailedPlayerStats, 
    opponents: string[], 
    won: boolean
  ): Promise<void> {
    // Update unique opponents
    const uniqueOpponents = new Set([...stats.socialStats.favoriteOpponents, ...opponents]);
    stats.socialStats.uniqueOpponents = uniqueOpponents.size;

    // Update rivalries
    for (const opponentId of opponents) {
      let rivalry = stats.socialStats.rivalries.find(r => r.userId === opponentId);
      if (!rivalry) {
        rivalry = { userId: opponentId, wins: 0, losses: 0 };
        stats.socialStats.rivalries.push(rivalry);
      }

      if (won) {
        rivalry.wins++;
      } else {
        rivalry.losses++;
      }
    }

    // Update favorite opponents (most frequently played against)
    const opponentCounts: Record<string, number> = {};
    stats.socialStats.rivalries.forEach(rivalry => {
      opponentCounts[rivalry.userId] = rivalry.wins + rivalry.losses;
    });

    stats.socialStats.favoriteOpponents = Object.entries(opponentCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([userId]) => userId);
  }

  private calculateConsistency(stats: DetailedPlayerStats): number {
    if (stats.commentQualityTrend.length < 3) return 50; // Default for insufficient data

    const scores = stats.commentQualityTrend;
    const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    const variance = scores.reduce((sum, score) => sum + Math.pow(score - mean, 2), 0) / scores.length;
    const stdDev = Math.sqrt(variance);

    // Convert to 0-100 scale (lower standard deviation = higher consistency)
    const consistency = Math.max(0, 100 - (stdDev * 2));
    return Math.round(consistency);
  }

  private calculateImprovement(stats: DetailedPlayerStats): number {
    if (stats.commentQualityTrend.length < 5) return 0; // Need at least 5 games

    const scores = stats.commentQualityTrend;
    const firstHalf = scores.slice(0, Math.floor(scores.length / 2));
    const secondHalf = scores.slice(Math.floor(scores.length / 2));

    const firstAvg = firstHalf.reduce((sum, score) => sum + score, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, score) => sum + score, 0) / secondHalf.length;

    // Return improvement as percentage
    return Math.round(((secondAvg - firstAvg) / firstAvg) * 100);
  }

  private calculateClutchFactor(stats: DetailedPlayerStats): number {
    // Simplified clutch factor based on win streak performance
    const maxStreak = stats.bestWinStreak;
    const currentStreak = stats.winStreak;
    
    // Players with higher streaks are considered more clutch
    const clutchFactor = Math.min(100, (maxStreak * 10) + (currentStreak * 5));
    return Math.round(clutchFactor);
  }

  private calculateAdaptability(stats: DetailedPlayerStats): number {
    const modes = stats.performanceByGameMode;
    const winRates = [modes.regular.winRate, modes.tripleThread.winRate, modes.chaosRounds.winRate];
    
    // Filter out modes with no games
    const validWinRates = winRates.filter((rate, index) => {
      const modeGames = [modes.regular.games, modes.tripleThread.games, modes.chaosRounds.games][index];
      return modeGames > 0;
    });

    if (validWinRates.length === 0) return 0;

    // Adaptability is based on consistency across game modes
    const avgWinRate = validWinRates.reduce((sum, rate) => sum + rate, 0) / validWinRates.length;
    const variance = validWinRates.reduce((sum, rate) => sum + Math.pow(rate - avgWinRate, 2), 0) / validWinRates.length;
    
    // Lower variance = higher adaptability
    const adaptability = Math.max(0, 100 - (variance * 200));
    return Math.round(adaptability);
  }

  private calculateLongevity(stats: DetailedPlayerStats): number {
    // Based on sustained performance over time and total games
    const gamesWeight = Math.min(100, stats.totalGames * 2); // Max 50 games for full weight
    const winRateWeight = (stats.totalGames > 0 ? stats.wins / stats.totalGames : 0) * 100;
    
    const longevity = (gamesWeight * 0.6) + (winRateWeight * 0.4);
    return Math.round(longevity);
  }

  private identifyPlayerStrengths(playerStats: DetailedPlayerStats, opponentStats: DetailedPlayerStats): string[] {
    const strengths: string[] = [];

    const playerWinRate = playerStats.totalGames > 0 ? playerStats.wins / playerStats.totalGames : 0;
    const opponentWinRate = opponentStats.totalGames > 0 ? opponentStats.wins / opponentStats.totalGames : 0;

    if (playerWinRate > opponentWinRate + 0.1) {
      strengths.push('Higher win rate');
    }

    if (playerStats.averageEloquenceScore > opponentStats.averageEloquenceScore + 5) {
      strengths.push('Superior eloquence');
    }

    if (playerStats.bestWinStreak > opponentStats.bestWinStreak) {
      strengths.push('Better streak performance');
    }

    if (playerStats.totalGames > opponentStats.totalGames * 1.5) {
      strengths.push('More experienced');
    }

    if (playerStats.averageVotesReceived > opponentStats.averageVotesReceived + 1) {
      strengths.push('More engaging comments');
    }

    return strengths;
  }

  private determineOverallAdvantage(
    stats1: DetailedPlayerStats, 
    stats2: DetailedPlayerStats, 
    userId1: string, 
    userId2: string
  ): string {
    let score1 = 0;
    let score2 = 0;

    // Win rate comparison
    const winRate1 = stats1.totalGames > 0 ? stats1.wins / stats1.totalGames : 0;
    const winRate2 = stats2.totalGames > 0 ? stats2.wins / stats2.totalGames : 0;
    if (winRate1 > winRate2) score1 += 3;
    else if (winRate2 > winRate1) score2 += 3;

    // Eloquence comparison
    if (stats1.averageEloquenceScore > stats2.averageEloquenceScore) score1 += 2;
    else if (stats2.averageEloquenceScore > stats1.averageEloquenceScore) score2 += 2;

    // Experience comparison
    if (stats1.totalGames > stats2.totalGames) score1 += 1;
    else if (stats2.totalGames > stats1.totalGames) score2 += 1;

    // Streak comparison
    if (stats1.bestWinStreak > stats2.bestWinStreak) score1 += 1;
    else if (stats2.bestWinStreak > stats1.bestWinStreak) score2 += 1;

    return score1 > score2 ? userId1 : score2 > score1 ? userId2 : 'tie';
  }

  private async createPerformanceSnapshot(userId: string, stats: DetailedPlayerStats): Promise<void> {
    const metricsResult = await this.calculatePerformanceMetrics(userId);
    if (!metricsResult.success) return;

    const snapshot: StatisticsSnapshot = {
      timestamp: new Date(),
      stats: { ...stats },
      metrics: metricsResult.data!,
      rank: 0, // Would be calculated from global leaderboard
      percentile: 0 // Would be calculated from player population
    };

    // Get existing history
    const historyData = await this.dataStore.get(`performance_history:${userId}`);
    const history: StatisticsSnapshot[] = historyData ? JSON.parse(historyData) : [];

    // Add new snapshot
    history.push(snapshot);

    // Keep only last 100 snapshots
    if (history.length > 100) {
      history.shift();
    }

    // Store updated history
    await this.dataStore.setWithExpiry(
      `performance_history:${userId}`,
      JSON.stringify(history),
      90 * 24 * 60 * 60 // 90 days
    );
  }

  // Public utility methods

  async getTopPerformers(metric: keyof PerformanceMetrics, limit: number = 10): Promise<GameResponse<Array<{
    userId: string;
    value: number;
    rank: number;
  }>>> {
    try {
      // This would require a more sophisticated implementation to query all players
      // For now, return empty array
      return {
        success: true,
        data: []
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async generatePlayerReport(userId: string): Promise<GameResponse<{
    summary: string;
    strengths: string[];
    areasForImprovement: string[];
    recommendations: string[];
    nextMilestones: string[];
  }>> {
    try {
      const statsResult = await this.getDetailedPlayerStats(userId);
      const metricsResult = await this.calculatePerformanceMetrics(userId);

      if (!statsResult.success) return statsResult;
      if (!metricsResult.success) return metricsResult;

      const stats = statsResult.data!;
      const metrics = metricsResult.data!;

      const winRate = stats.totalGames > 0 ? (stats.wins / stats.totalGames * 100).toFixed(1) : '0';
      
      const report = {
        summary: `Player has ${stats.totalGames} games with ${winRate}% win rate and ${stats.averageEloquenceScore.toFixed(1)} average eloquence.`,
        strengths: this.identifyStrengths(stats, metrics),
        areasForImprovement: this.identifyWeaknesses(stats, metrics),
        recommendations: this.generateRecommendations(stats, metrics),
        nextMilestones: this.identifyNextMilestones(stats)
      };

      return {
        success: true,
        data: report
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  private identifyStrengths(stats: DetailedPlayerStats, metrics: PerformanceMetrics): string[] {
    const strengths: string[] = [];

    if (metrics.consistency > 80) strengths.push('Highly consistent performance');
    if (metrics.improvement > 10) strengths.push('Strong improvement trend');
    if (metrics.adaptability > 70) strengths.push('Excellent adaptability across game modes');
    if (stats.averageEloquenceScore > 80) strengths.push('Superior writing quality');
    if (stats.bestWinStreak > 5) strengths.push('Impressive winning streaks');

    return strengths;
  }

  private identifyWeaknesses(stats: DetailedPlayerStats, metrics: PerformanceMetrics): string[] {
    const weaknesses: string[] = [];

    if (metrics.consistency < 50) weaknesses.push('Inconsistent performance');
    if (metrics.improvement < -10) weaknesses.push('Declining performance trend');
    if (stats.averageEloquenceScore < 60) weaknesses.push('Room for writing improvement');
    if (stats.totalGames > 10 && stats.wins / stats.totalGames < 0.3) weaknesses.push('Low win rate');

    return weaknesses;
  }

  private generateRecommendations(stats: DetailedPlayerStats, metrics: PerformanceMetrics): string[] {
    const recommendations: string[] = [];

    if (metrics.consistency < 60) {
      recommendations.push('Focus on maintaining consistent comment quality');
    }
    if (stats.averageEloquenceScore < 70) {
      recommendations.push('Work on improving writing structure and vocabulary');
    }
    if (metrics.adaptability < 50) {
      recommendations.push('Try different game modes to improve adaptability');
    }
    if (stats.socialStats.uniqueOpponents < 10) {
      recommendations.push('Play with more diverse opponents to gain experience');
    }

    return recommendations;
  }

  private identifyNextMilestones(stats: DetailedPlayerStats): string[] {
    const milestones: string[] = [];

    if (stats.wins < 10) milestones.push('Reach 10 total wins');
    if (stats.totalGames < 50) milestones.push('Play 50 total games');
    if (stats.averageEloquenceScore < 80) milestones.push('Achieve 80+ average eloquence');
    if (stats.bestWinStreak < 5) milestones.push('Achieve a 5-game win streak');

    return milestones;
  }
}