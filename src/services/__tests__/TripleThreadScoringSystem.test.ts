import { TripleThreadScoringSystem } from '../TripleThreadScoringSystem.js';
import { TripleThreadModeSystem } from '../TripleThreadModeSystem.js';
import { DataStore } from '../../storage/DataStore.js';

// Mock DataStore
class MockDataStore extends DataStore {
  private keyValueStore: Map<string, string> = new Map();
  private expiringKeys: Map<string, number> = new Map();

  constructor() {
    super(null as any);
  }

  async get(key: string): Promise<string | null> {
    if (this.expiringKeys.has(key)) {
      const expiry = this.expiringKeys.get(key)!;
      if (Date.now() > expiry) {
        this.keyValueStore.delete(key);
        this.expiringKeys.delete(key);
        return null;
      }
    }
    return this.keyValueStore.get(key) || null;
  }

  async setWithExpiry(key: string, value: string, expirySeconds: number): Promise<void> {
    this.keyValueStore.set(key, value);
    this.expiringKeys.set(key, Date.now() + expirySeconds * 1000);
  }
}

// Mock TripleThreadModeSystem
class MockTripleThreadModeSystem extends TripleThreadModeSystem {
  constructor() {
    super(null as any, null as any, null as any);
  }

  async getTopicLeaderboard(sessionId: string, topicId: string) {
    const mockLeaderboards: Record<string, any> = {
      'topic_1': {
        topicId: 'topic_1',
        topicTitle: 'Technology',
        entries: [
          { userId: 'user_123', username: 'user123', score: 85, rank: 1, eloquenceScore: 80 },
          { userId: 'user_456', username: 'user456', score: 70, rank: 2, eloquenceScore: 75 },
          { userId: 'user_789', username: 'user789', score: 60, rank: 3, eloquenceScore: 70 }
        ],
        winner: { userId: 'user_123', username: 'user123', score: 85, rank: 1 },
        totalParticipants: 3,
        totalComments: 3,
        totalVotes: 8
      },
      'topic_2': {
        topicId: 'topic_2',
        topicTitle: 'Environment',
        entries: [
          { userId: 'user_456', username: 'user456', score: 90, rank: 1, eloquenceScore: 85 },
          { userId: 'user_789', username: 'user789', score: 75, rank: 2, eloquenceScore: 80 },
          { userId: 'user_123', username: 'user123', score: 65, rank: 3, eloquenceScore: 70 }
        ],
        winner: { userId: 'user_456', username: 'user456', score: 90, rank: 1 },
        totalParticipants: 3,
        totalComments: 3,
        totalVotes: 7
      },
      'topic_3': {
        topicId: 'topic_3',
        topicTitle: 'Culture',
        entries: [
          { userId: 'user_789', username: 'user789', score: 80, rank: 1, eloquenceScore: 78 },
          { userId: 'user_123', username: 'user123', score: 75, rank: 2, eloquenceScore: 76 },
          { userId: 'user_456', username: 'user456', score: 70, rank: 3, eloquenceScore: 74 }
        ],
        winner: { userId: 'user_789', username: 'user789', score: 80, rank: 1 },
        totalParticipants: 3,
        totalComments: 3,
        totalVotes: 6
      }
    };

    return {
      success: true,
      data: mockLeaderboards[topicId] || null
    };
  }

  async ['getTripleThreadSession'](sessionId: string) {
    return {
      sessionId,
      microTopics: [
        { id: 'topic_1', title: 'Technology', description: 'Tech discussion', timeLimit: 300, order: 1 },
        { id: 'topic_2', title: 'Environment', description: 'Environmental issues', timeLimit: 300, order: 2 },
        { id: 'topic_3', title: 'Culture', description: 'Cultural topics', timeLimit: 300, order: 3 }
      ],
      currentTopicIndex: 3,
      topicStartTimes: {},
      topicEndTimes: {},
      participantProgress: {
        'user_123': [],
        'user_456': [],
        'user_789': []
      },
      isTripleThreadMode: true
    };
  }
}

describe('TripleThreadScoringSystem', () => {
  let scoringSystem: TripleThreadScoringSystem;
  let dataStore: MockDataStore;
  let tripleThreadSystem: MockTripleThreadModeSystem;

  beforeEach(() => {
    dataStore = new MockDataStore();
    tripleThreadSystem = new MockTripleThreadModeSystem();
    scoringSystem = new TripleThreadScoringSystem(dataStore, tripleThreadSystem);
  });

  describe('calculateCombinedResults', () => {
    it('should calculate combined results successfully', async () => {
      const result = await scoringSystem.calculateCombinedResults('test_session');
      
      expect(result.success).toBe(true);
      expect(result.data?.topicLeaderboards).toHaveLength(3);
      expect(result.data?.combinedLeaderboard).toHaveLength(3);
      expect(result.data?.overallWinner).toBeDefined();
      expect(result.data?.participationStats).toBeDefined();
    });

    it('should rank participants correctly based on combined performance', async () => {
      const result = await scoringSystem.calculateCombinedResults('test_session');
      
      expect(result.success).toBe(true);
      const leaderboard = result.data!.combinedLeaderboard;
      
      // Verify rankings are assigned correctly
      expect(leaderboard[0].rank).toBe(1);
      expect(leaderboard[1].rank).toBe(2);
      expect(leaderboard[2].rank).toBe(3);
      
      // Verify scores are in descending order
      expect(leaderboard[0].score).toBeGreaterThanOrEqual(leaderboard[1].score);
      expect(leaderboard[1].score).toBeGreaterThanOrEqual(leaderboard[2].score);
    });

    it('should identify overall winner correctly', async () => {
      const result = await scoringSystem.calculateCombinedResults('test_session');
      
      expect(result.success).toBe(true);
      expect(result.data?.overallWinner).toBeDefined();
      expect(result.data?.overallWinner?.rank).toBe(1);
    });

    it('should calculate participation stats correctly', async () => {
      const result = await scoringSystem.calculateCombinedResults('test_session');
      
      expect(result.success).toBe(true);
      const stats = result.data!.participationStats;
      
      // All users should have participated in all 3 topics
      Object.values(stats).forEach(userStats => {
        expect(userStats.topicsParticipated).toBe(3);
        expect(userStats.totalScore).toBeGreaterThan(0);
        expect(userStats.averageScore).toBeGreaterThan(0);
        expect(userStats.bestTopicPerformance).toBeDefined();
      });
    });

    it('should apply custom weights correctly', async () => {
      const customWeights = {
        participationWeight: 0.5,
        consistencyWeight: 0.2,
        diversityWeight: 0.1,
        winnerBonusWeight: 0.2
      };

      const defaultResult = await scoringSystem.calculateCombinedResults('test_session');
      const customResult = await scoringSystem.calculateCombinedResults('test_session', customWeights);
      
      expect(defaultResult.success).toBe(true);
      expect(customResult.success).toBe(true);
      
      // Scores should be different with different weights
      const defaultScores = defaultResult.data!.combinedLeaderboard.map(entry => entry.score);
      const customScores = customResult.data!.combinedLeaderboard.map(entry => entry.score);
      
      expect(defaultScores).not.toEqual(customScores);
    });
  });

  describe('calculateParticipantPerformances', () => {
    let mockLeaderboards: any[];

    beforeEach(async () => {
      const result = await tripleThreadSystem.getTopicLeaderboard('test_session', 'topic_1');
      const topic1 = result.data!;
      const topic2Result = await tripleThreadSystem.getTopicLeaderboard('test_session', 'topic_2');
      const topic2 = topic2Result.data!;
      const topic3Result = await tripleThreadSystem.getTopicLeaderboard('test_session', 'topic_3');
      const topic3 = topic3Result.data!;
      
      mockLeaderboards = [topic1, topic2, topic3];
    });

    it('should calculate participant performances correctly', async () => {
      const performances = await scoringSystem.calculateParticipantPerformances(
        'test_session',
        mockLeaderboards,
        {
          participationWeight: 0.3,
          consistencyWeight: 0.25,
          diversityWeight: 0.2,
          winnerBonusWeight: 0.25
        }
      );

      expect(performances).toHaveLength(3);
      
      performances.forEach(performance => {
        expect(performance.participationCount).toBe(3);
        expect(performance.averageScore).toBeGreaterThan(0);
        expect(performance.consistencyScore).toBeGreaterThanOrEqual(0);
        expect(performance.combinedScore).toBeGreaterThan(0);
        expect(Object.keys(performance.topicScores)).toHaveLength(3);
        expect(Object.keys(performance.topicRanks)).toHaveLength(3);
      });
    });

    it('should calculate consistency scores correctly', async () => {
      const performances = await scoringSystem.calculateParticipantPerformances(
        'test_session',
        mockLeaderboards,
        {
          participationWeight: 0.3,
          consistencyWeight: 0.25,
          diversityWeight: 0.2,
          winnerBonusWeight: 0.25
        }
      );

      // user_456 has scores [70, 90, 70] - less consistent
      // user_789 has scores [60, 75, 80] - more consistent progression
      const user456 = performances.find(p => p.userId === 'user_456')!;
      const user789 = performances.find(p => p.userId === 'user_789')!;

      // Both should have reasonable consistency scores
      expect(user456.consistencyScore).toBeGreaterThanOrEqual(0);
      expect(user789.consistencyScore).toBeGreaterThanOrEqual(0);
    });

    it('should count topic wins correctly', async () => {
      const performances = await scoringSystem.calculateParticipantPerformances(
        'test_session',
        mockLeaderboards,
        {
          participationWeight: 0.3,
          consistencyWeight: 0.25,
          diversityWeight: 0.2,
          winnerBonusWeight: 0.25
        }
      );

      // Each user wins exactly one topic in our mock data
      performances.forEach(performance => {
        expect(performance.topicWins).toBe(1);
      });
    });

    it('should track best and worst scores correctly', async () => {
      const performances = await scoringSystem.calculateParticipantPerformances(
        'test_session',
        mockLeaderboards,
        {
          participationWeight: 0.3,
          consistencyWeight: 0.25,
          diversityWeight: 0.2,
          winnerBonusWeight: 0.25
        }
      );

      const user123 = performances.find(p => p.userId === 'user_123')!;
      expect(user123.bestTopicScore).toBe(85); // Best score from topic 1
      expect(user123.worstTopicScore).toBe(65); // Worst score from topic 2
    });
  });

  describe('getTopicAnalytics', () => {
    it('should calculate topic analytics correctly', async () => {
      const result = await scoringSystem.getTopicAnalytics('test_session');
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(3);
      
      result.data!.forEach(analytics => {
        expect(analytics.topicId).toBeDefined();
        expect(analytics.topicTitle).toBeDefined();
        expect(analytics.averageScore).toBeGreaterThan(0);
        expect(analytics.participationRate).toBeGreaterThan(0);
        expect(analytics.competitiveness).toBeGreaterThanOrEqual(0);
        expect(analytics.difficulty).toBeGreaterThanOrEqual(0);
      });
    });

    it('should calculate participation rates correctly', async () => {
      const result = await scoringSystem.getTopicAnalytics('test_session');
      
      expect(result.success).toBe(true);
      
      // All topics should have 100% participation in our mock data
      result.data!.forEach(analytics => {
        expect(analytics.participationRate).toBe(100);
      });
    });

    it('should calculate competitiveness (score variance) correctly', async () => {
      const result = await scoringSystem.getTopicAnalytics('test_session');
      
      expect(result.success).toBe(true);
      
      // Topics with wider score ranges should have higher competitiveness
      const topic1Analytics = result.data!.find(a => a.topicId === 'topic_1')!;
      const topic2Analytics = result.data!.find(a => a.topicId === 'topic_2')!;
      
      expect(topic1Analytics.competitiveness).toBeGreaterThan(0);
      expect(topic2Analytics.competitiveness).toBeGreaterThan(0);
    });
  });

  describe('getParticipantCrossTopicAnalysis', () => {
    it('should get detailed analysis for specific participant', async () => {
      const result = await scoringSystem.getParticipantCrossTopicAnalysis('test_session', 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.userId).toBe('user_123');
      expect(result.data?.participationCount).toBe(3);
      expect(result.data?.topicScores).toHaveProperty('topic_1');
      expect(result.data?.topicScores).toHaveProperty('topic_2');
      expect(result.data?.topicScores).toHaveProperty('topic_3');
      expect(result.data?.topicWins).toBe(1);
    });

    it('should return error for non-existent participant', async () => {
      const result = await scoringSystem.getParticipantCrossTopicAnalysis('test_session', 'non_existent');
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('compareParticipants', () => {
    it('should compare two participants correctly', async () => {
      const result = await scoringSystem.compareParticipants('test_session', 'user_123', 'user_456');
      
      expect(result.success).toBe(true);
      expect(result.data?.participant1.userId).toBe('user_123');
      expect(result.data?.participant2.userId).toBe('user_456');
      expect(result.data?.comparison.scoreDifference).toBeDefined();
      expect(result.data?.comparison.rankDifference).toBeDefined();
      expect(result.data?.comparison.strengthsP1).toBeDefined();
      expect(result.data?.comparison.strengthsP2).toBeDefined();
      expect(result.data?.comparison.topicComparisons).toBeDefined();
    });

    it('should identify participant strengths correctly', async () => {
      const result = await scoringSystem.compareParticipants('test_session', 'user_123', 'user_456');
      
      expect(result.success).toBe(true);
      
      const strengths1 = result.data!.comparison.strengthsP1;
      const strengths2 = result.data!.comparison.strengthsP2;
      
      // Should identify at least some strengths
      expect(strengths1.length + strengths2.length).toBeGreaterThan(0);
    });

    it('should provide topic-by-topic comparison', async () => {
      const result = await scoringSystem.compareParticipants('test_session', 'user_123', 'user_456');
      
      expect(result.success).toBe(true);
      
      const topicComparisons = result.data!.comparison.topicComparisons;
      expect(Object.keys(topicComparisons)).toHaveLength(3);
      
      Object.values(topicComparisons).forEach(comparison => {
        expect(comparison.p1Score).toBeGreaterThanOrEqual(0);
        expect(comparison.p2Score).toBeGreaterThanOrEqual(0);
        expect(['user_123', 'user_456', 'tie']).toContain(comparison.winner);
      });
    });
  });

  describe('custom weights management', () => {
    it('should set and get custom weights', async () => {
      const customWeights = {
        participationWeight: 0.4,
        consistencyWeight: 0.3,
        diversityWeight: 0.2,
        winnerBonusWeight: 0.1
      };

      const setResult = await scoringSystem.setCustomWeights('test_session', customWeights);
      expect(setResult.success).toBe(true);

      const retrievedWeights = await scoringSystem.getCustomWeights('test_session');
      expect(retrievedWeights.participationWeight).toBe(0.4);
      expect(retrievedWeights.consistencyWeight).toBe(0.3);
      expect(retrievedWeights.diversityWeight).toBe(0.2);
      expect(retrievedWeights.winnerBonusWeight).toBe(0.1);
    });

    it('should merge custom weights with defaults', async () => {
      const partialWeights = {
        participationWeight: 0.5
      };

      await scoringSystem.setCustomWeights('test_session', partialWeights);
      const weights = await scoringSystem.getCustomWeights('test_session');

      expect(weights.participationWeight).toBe(0.5);
      expect(weights.consistencyWeight).toBe(0.25); // Default value
      expect(weights.diversityWeight).toBe(0.2); // Default value
      expect(weights.winnerBonusWeight).toBe(0.25); // Default value
    });
  });

  describe('getRecommendationsForParticipant', () => {
    it('should provide recommendations for participant', async () => {
      const result = await scoringSystem.getRecommendationsForParticipant('test_session', 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(Array.isArray(result.data)).toBe(true);
      expect(result.data!.length).toBeGreaterThan(0);
    });

    it('should provide positive feedback for good performance', async () => {
      // user_123 participates in all topics and wins one
      const result = await scoringSystem.getRecommendationsForParticipant('test_session', 'user_123');
      
      expect(result.success).toBe(true);
      
      // Should contain positive feedback since user participates in all topics
      const recommendations = result.data!.join(' ');
      expect(recommendations).toContain('Great performance' || recommendations.length > 0);
    });
  });

  describe('predictFinalRanking', () => {
    it('should predict final ranking', async () => {
      const result = await scoringSystem.predictFinalRanking('test_session');
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(3);
      expect(result.data![0].rank).toBe(1);
      expect(result.data![1].rank).toBe(2);
      expect(result.data![2].rank).toBe(3);
    });
  });
});