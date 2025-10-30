import { PlayerStatisticsTracker } from '../PlayerStatisticsTracker.js';
import { DataStore } from '../../storage/DataStore.js';
import { PlayerRole } from '../../types/index.js';

// Mock DataStore
class MockDataStore extends DataStore {
  private players: Map<string, any> = new Map();
  private keyValueStore: Map<string, string> = new Map();
  private expiringKeys: Map<string, number> = new Map();

  constructor() {
    super(null as any);
  }

  async getPlayer(userId: string): Promise<any | null> {
    return this.players.get(userId) || null;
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

  // Helper method for tests
  setPlayer(userId: string, data: any): void {
    this.players.set(userId, data);
  }
}

describe('PlayerStatisticsTracker', () => {
  let statsTracker: PlayerStatisticsTracker;
  let dataStore: MockDataStore;

  beforeEach(() => {
    dataStore = new MockDataStore();
    statsTracker = new PlayerStatisticsTracker(dataStore);

    // Set up a test player
    dataStore.setPlayer('user_123', {
      userId: 'user_123',
      username: 'testuser',
      role: PlayerRole.NEWCOMER,
      karmaBalance: 100,
      stats: {
        totalGames: 0,
        wins: 0,
        totalVotes: 0,
        averageEloquenceScore: 0,
        winStreak: 0,
        bestWinStreak: 0,
        achievements: []
      },
      joinedAt: new Date().toISOString()
    });
  });

  describe('trackGameParticipation', () => {
    const sampleGameData = {
      sessionId: 'session_123',
      gameMode: 'regular' as const,
      duration: 15,
      won: true,
      eloquenceScore: 80,
      votesReceived: 5,
      votesGiven: 3,
      opponents: ['user_456', 'user_789']
    };

    it('should track game participation successfully', async () => {
      const result = await statsTracker.trackGameParticipation('user_123', sampleGameData);
      
      expect(result.success).toBe(true);
      expect(result.data?.totalGames).toBe(1);
      expect(result.data?.wins).toBe(1);
      expect(result.data?.averageEloquenceScore).toBe(80);
      expect(result.data?.averageVotesReceived).toBe(5);
      expect(result.data?.averageVotesGiven).toBe(3);
    });

    it('should update game mode specific stats', async () => {
      const result = await statsTracker.trackGameParticipation('user_123', sampleGameData);
      
      expect(result.success).toBe(true);
      expect(result.data?.performanceByGameMode.regular.games).toBe(1);
      expect(result.data?.performanceByGameMode.regular.wins).toBe(1);
      expect(result.data?.performanceByGameMode.regular.winRate).toBe(1);
    });

    it('should track different game modes separately', async () => {
      // Play regular game
      await statsTracker.trackGameParticipation('user_123', sampleGameData);
      
      // Play triple thread game
      const tripleThreadGame = { ...sampleGameData, gameMode: 'tripleThread' as const };
      const result = await statsTracker.trackGameParticipation('user_123', tripleThreadGame);
      
      expect(result.success).toBe(true);
      expect(result.data?.performanceByGameMode.regular.games).toBe(1);
      expect(result.data?.performanceByGameMode.tripleThread.games).toBe(1);
    });

    it('should update time-based statistics', async () => {
      const result = await statsTracker.trackGameParticipation('user_123', sampleGameData);
      
      expect(result.success).toBe(true);
      expect(result.data?.timeBasedStats.gamesThisWeek).toBe(1);
      expect(result.data?.timeBasedStats.gamesThisMonth).toBe(1);
      expect(result.data?.timeBasedStats.longestSession).toBe(15);
      expect(result.data?.timeBasedStats.averageSessionTime).toBe(15);
    });

    it('should update social statistics', async () => {
      const result = await statsTracker.trackGameParticipation('user_123', sampleGameData);
      
      expect(result.success).toBe(true);
      expect(result.data?.socialStats.uniqueOpponents).toBe(2);
      expect(result.data?.socialStats.rivalries).toHaveLength(2);
      
      const rivalry1 = result.data?.socialStats.rivalries.find(r => r.userId === 'user_456');
      expect(rivalry1?.wins).toBe(1);
      expect(rivalry1?.losses).toBe(0);
    });

    it('should track comment quality trend', async () => {
      // Play multiple games with different eloquence scores
      const games = [
        { ...sampleGameData, eloquenceScore: 70 },
        { ...sampleGameData, eloquenceScore: 80 },
        { ...sampleGameData, eloquenceScore: 90 }
      ];

      let result;
      for (const game of games) {
        result = await statsTracker.trackGameParticipation('user_123', game);
      }
      
      expect(result!.success).toBe(true);
      expect(result!.data?.commentQualityTrend).toEqual([70, 80, 90]);
    });

    it('should limit comment quality trend to 10 entries', async () => {
      // Play 12 games
      for (let i = 1; i <= 12; i++) {
        await statsTracker.trackGameParticipation('user_123', {
          ...sampleGameData,
          eloquenceScore: i * 5
        });
      }

      const result = await statsTracker.getDetailedPlayerStats('user_123');
      expect(result.success).toBe(true);
      expect(result.data?.commentQualityTrend).toHaveLength(10);
      expect(result.data?.commentQualityTrend[0]).toBe(15); // Should start from game 3 (3*5=15)
    });

    it('should handle losses correctly', async () => {
      const lossGame = { ...sampleGameData, won: false };
      const result = await statsTracker.trackGameParticipation('user_123', lossGame);
      
      expect(result.success).toBe(true);
      expect(result.data?.wins).toBe(0);
      expect(result.data?.winStreak).toBe(0);
      expect(result.data?.performanceByGameMode.regular.winRate).toBe(0);
    });
  });

  describe('getDetailedPlayerStats', () => {
    it('should return detailed stats for existing player', async () => {
      // First track a game to create detailed stats
      await statsTracker.trackGameParticipation('user_123', {
        sessionId: 'session_123',
        gameMode: 'regular',
        duration: 15,
        won: true,
        eloquenceScore: 80,
        votesReceived: 5,
        votesGiven: 3,
        opponents: ['user_456']
      });

      const result = await statsTracker.getDetailedPlayerStats('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.totalGames).toBe(1);
      expect(result.data?.performanceByGameMode).toBeDefined();
      expect(result.data?.timeBasedStats).toBeDefined();
      expect(result.data?.socialStats).toBeDefined();
    });

    it('should initialize detailed stats for player without them', async () => {
      const result = await statsTracker.getDetailedPlayerStats('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.totalGames).toBe(0);
      expect(result.data?.performanceByGameMode.regular.games).toBe(0);
    });

    it('should return error for non-existent player', async () => {
      const result = await statsTracker.getDetailedPlayerStats('non_existent');
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('calculatePerformanceMetrics', () => {
    beforeEach(async () => {
      // Set up player with some game history
      const games = [
        { eloquenceScore: 70, won: true, gameMode: 'regular' as const },
        { eloquenceScore: 80, won: true, gameMode: 'regular' as const },
        { eloquenceScore: 75, won: false, gameMode: 'tripleThread' as const },
        { eloquenceScore: 85, won: true, gameMode: 'chaosRound' as const }
      ];

      for (const game of games) {
        await statsTracker.trackGameParticipation('user_123', {
          sessionId: 'session_123',
          gameMode: game.gameMode,
          duration: 15,
          won: game.won,
          eloquenceScore: game.eloquenceScore,
          votesReceived: 5,
          votesGiven: 3,
          opponents: ['user_456']
        });
      }
    });

    it('should calculate performance metrics successfully', async () => {
      const result = await statsTracker.calculatePerformanceMetrics('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.consistency).toBeGreaterThanOrEqual(0);
      expect(result.data?.consistency).toBeLessThanOrEqual(100);
      expect(result.data?.improvement).toBeDefined();
      expect(result.data?.clutchFactor).toBeGreaterThanOrEqual(0);
      expect(result.data?.adaptability).toBeGreaterThanOrEqual(0);
      expect(result.data?.longevity).toBeGreaterThanOrEqual(0);
    });

    it('should calculate consistency based on score variance', async () => {
      const result = await statsTracker.calculatePerformanceMetrics('user_123');
      
      expect(result.success).toBe(true);
      // With scores [70, 80, 75, 85], there's some variance but not extreme
      expect(result.data?.consistency).toBeGreaterThan(50);
    });

    it('should calculate adaptability across game modes', async () => {
      const result = await statsTracker.calculatePerformanceMetrics('user_123');
      
      expect(result.success).toBe(true);
      // Player has played multiple game modes
      expect(result.data?.adaptability).toBeGreaterThan(0);
    });
  });

  describe('comparePlayerStats', () => {
    beforeEach(async () => {
      // Set up second player
      dataStore.setPlayer('user_456', {
        userId: 'user_456',
        username: 'testuser2',
        role: PlayerRole.WORDSMITH,
        karmaBalance: 150,
        stats: {
          totalGames: 0,
          wins: 0,
          totalVotes: 0,
          averageEloquenceScore: 0,
          winStreak: 0,
          bestWinStreak: 0,
          achievements: []
        },
        joinedAt: new Date().toISOString()
      });

      // Give both players some game history
      await statsTracker.trackGameParticipation('user_123', {
        sessionId: 'session_1',
        gameMode: 'regular',
        duration: 15,
        won: true,
        eloquenceScore: 80,
        votesReceived: 5,
        votesGiven: 3,
        opponents: ['user_456']
      });

      await statsTracker.trackGameParticipation('user_456', {
        sessionId: 'session_1',
        gameMode: 'regular',
        duration: 15,
        won: false,
        eloquenceScore: 90,
        votesReceived: 3,
        votesGiven: 5,
        opponents: ['user_123']
      });
    });

    it('should compare two players successfully', async () => {
      const result = await statsTracker.comparePlayerStats('user_123', 'user_456');
      
      expect(result.success).toBe(true);
      expect(result.data?.player1Stats.userId).toBe('user_123');
      expect(result.data?.player2Stats.userId).toBe('user_456');
      expect(result.data?.comparison).toBeDefined();
    });

    it('should calculate win rate difference correctly', async () => {
      const result = await statsTracker.comparePlayerStats('user_123', 'user_456');
      
      expect(result.success).toBe(true);
      // user_123 has 100% win rate, user_456 has 0% win rate
      expect(result.data?.comparison.winRateDifference).toBe(1);
    });

    it('should calculate eloquence difference correctly', async () => {
      const result = await statsTracker.comparePlayerStats('user_123', 'user_456');
      
      expect(result.success).toBe(true);
      // user_456 has higher eloquence (90 vs 80)
      expect(result.data?.comparison.eloquenceDifference).toBe(-10);
    });

    it('should identify player strengths', async () => {
      const result = await statsTracker.comparePlayerStats('user_123', 'user_456');
      
      expect(result.success).toBe(true);
      expect(result.data?.comparison.strengthsP1.length + result.data?.comparison.strengthsP2.length).toBeGreaterThan(0);
    });

    it('should determine overall advantage', async () => {
      const result = await statsTracker.comparePlayerStats('user_123', 'user_456');
      
      expect(result.success).toBe(true);
      expect(['user_123', 'user_456', 'tie']).toContain(result.data?.comparison.overallAdvantage);
    });
  });

  describe('getPerformanceHistory', () => {
    it('should return empty history for new player', async () => {
      const result = await statsTracker.getPerformanceHistory('user_123', 30);
      
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it('should return performance history after games', async () => {
      // Track a game to create history
      await statsTracker.trackGameParticipation('user_123', {
        sessionId: 'session_123',
        gameMode: 'regular',
        duration: 15,
        won: true,
        eloquenceScore: 80,
        votesReceived: 5,
        votesGiven: 3,
        opponents: ['user_456']
      });

      const result = await statsTracker.getPerformanceHistory('user_123', 30);
      
      expect(result.success).toBe(true);
      expect(result.data?.length).toBeGreaterThan(0);
      expect(result.data![0]).toHaveProperty('timestamp');
      expect(result.data![0]).toHaveProperty('stats');
      expect(result.data![0]).toHaveProperty('metrics');
    });
  });

  describe('generatePlayerReport', () => {
    beforeEach(async () => {
      // Set up player with varied performance
      const games = [
        { eloquenceScore: 60, won: false },
        { eloquenceScore: 70, won: true },
        { eloquenceScore: 80, won: true },
        { eloquenceScore: 85, won: true }
      ];

      for (const game of games) {
        await statsTracker.trackGameParticipation('user_123', {
          sessionId: 'session_123',
          gameMode: 'regular',
          duration: 15,
          won: game.won,
          eloquenceScore: game.eloquenceScore,
          votesReceived: 5,
          votesGiven: 3,
          opponents: ['user_456']
        });
      }
    });

    it('should generate comprehensive player report', async () => {
      const result = await statsTracker.generatePlayerReport('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.summary).toBeDefined();
      expect(result.data?.strengths).toBeDefined();
      expect(result.data?.areasForImprovement).toBeDefined();
      expect(result.data?.recommendations).toBeDefined();
      expect(result.data?.nextMilestones).toBeDefined();
    });

    it('should include relevant statistics in summary', async () => {
      const result = await statsTracker.generatePlayerReport('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.summary).toContain('4 games'); // Total games
      expect(result.data?.summary).toContain('75.0%'); // Win rate (3/4)
    });

    it('should identify strengths for good performance', async () => {
      const result = await statsTracker.generatePlayerReport('user_123');
      
      expect(result.success).toBe(true);
      // Should identify improvement trend (scores going from 60 to 85)
      expect(result.data?.strengths.some(s => s.includes('improvement'))).toBe(true);
    });

    it('should provide relevant recommendations', async () => {
      const result = await statsTracker.generatePlayerReport('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.recommendations.length).toBeGreaterThan(0);
    });

    it('should identify next milestones', async () => {
      const result = await statsTracker.generatePlayerReport('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.nextMilestones.length).toBeGreaterThan(0);
      // Should include milestone for reaching 10 wins
      expect(result.data?.nextMilestones.some(m => m.includes('10 total wins'))).toBe(true);
    });
  });
});