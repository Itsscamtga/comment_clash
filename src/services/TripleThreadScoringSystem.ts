import { 
  GameResponse, 
  LeaderboardEntry,
  ValidationError,
  SessionError
} from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
import { LeaderboardEntryModel, ScoringUtils } from '../models/PlayerModels.js';
import { TripleThreadModeSystem, TopicLeaderboard, CombinedResults, TopicParticipation } from './TripleThreadModeSystem.js';
import { ErrorHandler } from '../errors/GameErrors.js';

export interface CrossTopicWeights {
  participationWeight: number;    // Weight for participating in multiple topics
  consistencyWeight: number;      // Weight for consistent performance across topics
  diversityWeight: number;        // Weight for performing well in different topic types
  winnerBonusWeight: number;      // Bonus for winning individual topics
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
  competitiveness: number; // Standard deviation of scores
  difficulty: number; // Based on average eloquence scores
}

export class TripleThreadScoringSystem {
  private dataStore: DataStore;
  private tripleThreadSystem: TripleThreadModeSystem;
  private defaultWeights: CrossTopicWeights = {
    participationWeight: 0.3,
    consistencyWeight: 0.25,
    diversityWeight: 0.2,
    winnerBonusWeight: 0.25
  };

  constructor(dataStore: DataStore, tripleThreadSystem: TripleThreadModeSystem) {
    this.dataStore = dataStore;
    this.tripleThreadSystem = tripleThreadSystem;
  }

  async calculateCombinedResults(
    sessionId: string, 
    customWeights?: Partial<CrossTopicWeights>
  ): Promise<GameResponse<CombinedResults>> {
    try {
      const weights = { ...this.defaultWeights, ...customWeights };
      
      // Get all topic leaderboards
      const topicLeaderboards = await this.getAllTopicLeaderboards(sessionId);
      if (!topicLeaderboards.success) {
        return topicLeaderboards;
      }

      // Calculate participant performances
      const participantPerformances = await this.calculateParticipantPerformances(
        sessionId, 
        topicLeaderboards.data!, 
        weights
      );

      // Create combined leaderboard
      const combinedLeaderboard = participantPerformances
        .sort((a, b) => b.combinedScore - a.combinedScore)
        .map((performance, index) => new LeaderboardEntryModel({
          userId: performance.userId,
          username: performance.username,
          score: performance.combinedScore,
          rank: index + 1
        }));

      // Determine overall winner
      const overallWinner = combinedLeaderboard.length > 0 ? combinedLeaderboard[0] : null;

      // Calculate participation stats
      const participationStats = this.calculateParticipationStats(participantPerformances);

      const results: CombinedResults = {
        overallWinner,
        topicLeaderboards: topicLeaderboards.data!,
        combinedLeaderboard,
        participationStats
      };

      return {
        success: true,
        data: results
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

  async calculateParticipantPerformances(
    sessionId: string,
    topicLeaderboards: TopicLeaderboard[],
    weights: CrossTopicWeights
  ): Promise<ParticipantPerformance[]> {
    const participantMap = new Map<string, ParticipantPerformance>();

    // Initialize participant performances
    for (const leaderboard of topicLeaderboards) {
      for (const entry of leaderboard.entries) {
        if (!participantMap.has(entry.userId)) {
          participantMap.set(entry.userId, {
            userId: entry.userId,
            username: entry.username,
            topicScores: {},
            topicRanks: {},
            participationCount: 0,
            averageScore: 0,
            consistencyScore: 0,
            topicWins: 0,
            bestTopicScore: 0,
            worstTopicScore: Infinity,
            combinedScore: 0,
            overallRank: 0
          });
        }

        const performance = participantMap.get(entry.userId)!;
        performance.topicScores[leaderboard.topicId] = entry.score;
        performance.topicRanks[leaderboard.topicId] = entry.rank;
        performance.participationCount++;

        // Track wins
        if (entry.rank === 1) {
          performance.topicWins++;
        }

        // Track best/worst scores
        performance.bestTopicScore = Math.max(performance.bestTopicScore, entry.score);
        performance.worstTopicScore = Math.min(performance.worstTopicScore, entry.score);
      }
    }

    // Calculate derived metrics and combined scores
    const performances = Array.from(participantMap.values());
    
    for (const performance of performances) {
      // Calculate average score
      const scores = Object.values(performance.topicScores);
      performance.averageScore = scores.reduce((sum, score) => sum + score, 0) / scores.length;

      // Calculate consistency score (inverse of coefficient of variation)
      const mean = performance.averageScore;
      const variance = scores.reduce((sum, score) => sum + Math.pow(score - mean, 2), 0) / scores.length;
      const stdDev = Math.sqrt(variance);
      performance.consistencyScore = mean > 0 ? Math.max(0, 100 - (stdDev / mean) * 100) : 0;

      // Handle case where participant only has one score
      if (scores.length === 1) {
        performance.consistencyScore = 100; // Perfect consistency with one score
      }

      // Calculate combined score using weights
      performance.combinedScore = this.calculateWeightedCombinedScore(performance, weights, topicLeaderboards.length);
    }

    return performances;
  } 
 private calculateWeightedCombinedScore(
    performance: ParticipantPerformance,
    weights: CrossTopicWeights,
    totalTopics: number
  ): number {
    // Base score from average performance
    let combinedScore = performance.averageScore;

    // Participation bonus (participating in more topics is better)
    const participationBonus = (performance.participationCount / totalTopics) * 100 * weights.participationWeight;
    combinedScore += participationBonus;

    // Consistency bonus (consistent performance across topics)
    const consistencyBonus = performance.consistencyScore * weights.consistencyWeight;
    combinedScore += consistencyBonus;

    // Diversity bonus (performing well across different topics)
    const diversityBonus = this.calculateDiversityBonus(performance) * weights.diversityWeight;
    combinedScore += diversityBonus;

    // Winner bonus (extra points for winning topics)
    const winnerBonus = performance.topicWins * 50 * weights.winnerBonusWeight;
    combinedScore += winnerBonus;

    return Math.round(combinedScore);
  }

  private calculateDiversityBonus(performance: ParticipantPerformance): number {
    const scores = Object.values(performance.topicScores);
    if (scores.length <= 1) return 0;

    // Calculate how evenly distributed the performance is across topics
    // Higher bonus for participants who perform well across different topics
    const minScore = Math.min(...scores);
    const maxScore = Math.max(...scores);
    
    if (maxScore === 0) return 0;
    
    // Diversity bonus based on minimum performance relative to maximum
    const diversityRatio = minScore / maxScore;
    return diversityRatio * 100; // 0-100 bonus points
  }

  private calculateParticipationStats(performances: ParticipantPerformance[]): Record<string, any> {
    const stats: Record<string, any> = {};

    for (const performance of performances) {
      const topicTitles = Object.keys(performance.topicScores);
      const bestTopicId = Object.entries(performance.topicScores)
        .reduce((best, [topicId, score]) => score > best.score ? { topicId, score } : best, 
                { topicId: '', score: -1 }).topicId;

      stats[performance.userId] = {
        topicsParticipated: performance.participationCount,
        totalScore: performance.combinedScore,
        averageScore: performance.averageScore,
        bestTopicPerformance: bestTopicId
      };
    }

    return stats;
  }

  async getAllTopicLeaderboards(sessionId: string): Promise<GameResponse<TopicLeaderboard[]>> {
    try {
      const tripleThreadSession = await this.tripleThreadSystem['getTripleThreadSession'](sessionId);
      if (!tripleThreadSession) {
        throw new SessionError(`Session ${sessionId} is not in Triple Thread Mode`);
      }

      const leaderboards: TopicLeaderboard[] = [];

      for (const topic of tripleThreadSession.microTopics) {
        const leaderboardResult = await this.tripleThreadSystem.getTopicLeaderboard(sessionId, topic.id);
        if (leaderboardResult.success) {
          leaderboards.push(leaderboardResult.data!);
        }
      }

      return {
        success: true,
        data: leaderboards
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

  async getTopicAnalytics(sessionId: string): Promise<GameResponse<TopicAnalytics[]>> {
    try {
      const topicLeaderboardsResult = await this.getAllTopicLeaderboards(sessionId);
      if (!topicLeaderboardsResult.success) {
        return topicLeaderboardsResult;
      }

      const analytics: TopicAnalytics[] = [];

      for (const leaderboard of topicLeaderboardsResult.data!) {
        const scores = leaderboard.entries.map(entry => entry.score);
        const averageScore = scores.reduce((sum, score) => sum + score, 0) / scores.length || 0;
        
        // Calculate competitiveness (standard deviation)
        const variance = scores.reduce((sum, score) => sum + Math.pow(score - averageScore, 2), 0) / scores.length || 0;
        const competitiveness = Math.sqrt(variance);

        // Calculate participation rate (assuming we know total participants)
        const tripleThreadSession = await this.tripleThreadSystem['getTripleThreadSession'](sessionId);
        const totalParticipants = tripleThreadSession ? 
          Object.keys(tripleThreadSession.participantProgress).length : leaderboard.totalParticipants;
        const participationRate = (leaderboard.totalParticipants / totalParticipants) * 100;

        // Calculate difficulty based on eloquence scores
        const eloquenceScores = leaderboard.entries
          .map(entry => entry.eloquenceScore || 0)
          .filter(score => score > 0);
        const averageEloquence = eloquenceScores.reduce((sum, score) => sum + score, 0) / eloquenceScores.length || 0;
        const difficulty = 100 - averageEloquence; // Higher eloquence = lower difficulty

        analytics.push({
          topicId: leaderboard.topicId,
          topicTitle: leaderboard.topicTitle,
          averageScore,
          participationRate,
          competitiveness,
          difficulty: Math.max(0, difficulty)
        });
      }

      return {
        success: true,
        data: analytics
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

  async getParticipantCrossTopicAnalysis(
    sessionId: string, 
    userId: string
  ): Promise<GameResponse<ParticipantPerformance>> {
    try {
      const combinedResultsResult = await this.calculateCombinedResults(sessionId);
      if (!combinedResultsResult.success) {
        return combinedResultsResult;
      }

      const topicLeaderboards = combinedResultsResult.data!.topicLeaderboards;
      const participantPerformances = await this.calculateParticipantPerformances(
        sessionId, 
        topicLeaderboards, 
        this.defaultWeights
      );

      const userPerformance = participantPerformances.find(p => p.userId === userId);
      if (!userPerformance) {
        throw new ValidationError(`User ${userId} not found in session ${sessionId}`);
      }

      return {
        success: true,
        data: userPerformance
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

  async compareParticipants(
    sessionId: string, 
    userId1: string, 
    userId2: string
  ): Promise<GameResponse<{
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
  }>> {
    try {
      const [p1Result, p2Result] = await Promise.all([
        this.getParticipantCrossTopicAnalysis(sessionId, userId1),
        this.getParticipantCrossTopicAnalysis(sessionId, userId2)
      ]);

      if (!p1Result.success) return p1Result;
      if (!p2Result.success) return p2Result;

      const p1 = p1Result.data!;
      const p2 = p2Result.data!;

      // Calculate comparison metrics
      const scoreDifference = p1.combinedScore - p2.combinedScore;
      const rankDifference = p2.overallRank - p1.overallRank; // Lower rank is better

      // Identify strengths
      const strengthsP1: string[] = [];
      const strengthsP2: string[] = [];

      if (p1.participationCount > p2.participationCount) {
        strengthsP1.push('Higher participation rate');
      } else if (p2.participationCount > p1.participationCount) {
        strengthsP2.push('Higher participation rate');
      }

      if (p1.consistencyScore > p2.consistencyScore) {
        strengthsP1.push('More consistent performance');
      } else if (p2.consistencyScore > p1.consistencyScore) {
        strengthsP2.push('More consistent performance');
      }

      if (p1.topicWins > p2.topicWins) {
        strengthsP1.push('More topic victories');
      } else if (p2.topicWins > p1.topicWins) {
        strengthsP2.push('More topic victories');
      }

      if (p1.bestTopicScore > p2.bestTopicScore) {
        strengthsP1.push('Higher peak performance');
      } else if (p2.bestTopicScore > p1.bestTopicScore) {
        strengthsP2.push('Higher peak performance');
      }

      // Topic-by-topic comparison
      const topicComparisons: Record<string, any> = {};
      const allTopics = new Set([...Object.keys(p1.topicScores), ...Object.keys(p2.topicScores)]);

      for (const topicId of allTopics) {
        const p1Score = p1.topicScores[topicId] || 0;
        const p2Score = p2.topicScores[topicId] || 0;
        
        topicComparisons[topicId] = {
          p1Score,
          p2Score,
          winner: p1Score > p2Score ? userId1 : p2Score > p1Score ? userId2 : 'tie'
        };
      }

      return {
        success: true,
        data: {
          participant1: p1,
          participant2: p2,
          comparison: {
            scoreDifference,
            rankDifference,
            strengthsP1,
            strengthsP2,
            topicComparisons
          }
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

  // Utility methods for scoring customization

  async setCustomWeights(sessionId: string, weights: Partial<CrossTopicWeights>): Promise<GameResponse<boolean>> {
    try {
      await this.dataStore.setWithExpiry(
        `triple_thread_weights:${sessionId}`,
        JSON.stringify(weights),
        7200 // 2 hours
      );

      return {
        success: true,
        data: true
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

  async getCustomWeights(sessionId: string): Promise<CrossTopicWeights> {
    const weightsData = await this.dataStore.get(`triple_thread_weights:${sessionId}`);
    const customWeights = weightsData ? JSON.parse(weightsData) : {};
    return { ...this.defaultWeights, ...customWeights };
  }

  // Performance prediction and recommendations

  async predictFinalRanking(sessionId: string): Promise<GameResponse<LeaderboardEntry[]>> {
    try {
      // Get current results
      const currentResultsResult = await this.calculateCombinedResults(sessionId);
      if (!currentResultsResult.success) {
        return currentResultsResult;
      }

      // For now, return current ranking as prediction
      // In a more sophisticated implementation, this could use ML models
      // to predict based on partial participation
      return {
        success: true,
        data: currentResultsResult.data!.combinedLeaderboard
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

  async getRecommendationsForParticipant(
    sessionId: string, 
    userId: string
  ): Promise<GameResponse<string[]>> {
    try {
      const performanceResult = await this.getParticipantCrossTopicAnalysis(sessionId, userId);
      if (!performanceResult.success) {
        return performanceResult;
      }

      const performance = performanceResult.data!;
      const recommendations: string[] = [];

      // Participation recommendations
      const tripleThreadSession = await this.tripleThreadSystem['getTripleThreadSession'](sessionId);
      const totalTopics = tripleThreadSession?.microTopics.length || 3;
      
      if (performance.participationCount < totalTopics) {
        recommendations.push(`Participate in remaining ${totalTopics - performance.participationCount} topic(s) to maximize your score`);
      }

      // Consistency recommendations
      if (performance.consistencyScore < 70) {
        recommendations.push('Focus on maintaining consistent quality across all topics');
      }

      // Performance recommendations
      if (performance.averageScore < 50) {
        recommendations.push('Try to write more engaging and well-structured comments');
      }

      // Strategic recommendations
      if (performance.topicWins === 0 && performance.participationCount > 0) {
        recommendations.push('Aim to win at least one topic for the winner bonus');
      }

      if (recommendations.length === 0) {
        recommendations.push('Great performance! Keep up the excellent work across all topics');
      }

      return {
        success: true,
        data: recommendations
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
}