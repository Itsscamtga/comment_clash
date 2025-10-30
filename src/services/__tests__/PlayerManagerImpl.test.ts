import { PlayerManagerImpl } from '../PlayerManagerImpl.js';
import { DataStore } from '../../storage/DataStore.js';
import { PlayerRole } from '../../types/index.js';

// Mock DataStore
class MockDataStore extends DataStore {
  private players: Map<string, any> = new Map();
  private leaderboards: Map<string, Array<{ member: string; score: number }>> = new Map();

  constructor() {
    super(null as any);
  }

  async setPlayer(userId: string, data: any): Promise<void> {
    this.players.set(userId, data);
  }

  async getPlayer(userId: string): Promise<any | null> {
    return this.players.get(userId) || null;
  }

  async addToLeaderboard(key: string, userId: string, score: number): Promise<void> {
    if (!this.leaderboards.has(key)) {
      this.leaderboards.set(key, []);
    }
    
    const leaderboard = this.leaderboards.get(key)!;
    const existingIndex = leaderboard.findIndex(entry => entry.member === userId);
    
    if (existingIndex >= 0) {
      leaderboard[existingIndex].score = score;
    } else {
      leaderboard.push({ member: userId, score });
    }
    
    // Sort by score descending
    leaderboard.sort((a, b) => b.score - a.score);
  }

  async getLeaderboard(key: string, limit: number): Promise<Array<{ member: string; score: number }>> {
    const leaderboard = this.leaderboards.get(key) || [];
    return leaderboard.slice(0, limit);
  }
}

describe('PlayerManagerImpl', () => {
  let playerManager: PlayerManagerImpl;
  let dataStore: MockDataStore;

  beforeEach(() => {
    dataStore = new MockDataStore();
    playerManager = new PlayerManagerImpl(dataStore);
  });

  describe('getOrCreatePlayer', () => {
    it('should create new player with default values', async () => {
      const result = await playerManager.getOrCreatePlayer('user_123', 'testuser');
      
      expect(result.success).toBe(true);
      expect(result.data?.userId).toBe('user_123');
      expect(result.data?.username).toBe('testuser');
      expect(result.data?.role).toBe(PlayerRole.NEWCOMER);
      expect(result.data?.karmaBalance).toBe(100);
      expect(result.data?.stats.totalGames).toBe(0);
      expect(result.data?.stats.wins).toBe(0);
    });

    it('should return existing player if already exists', async () => {
      // Create player first
      await playerManager.getOrCreatePlayer('user_123', 'testuser');
      
      // Try to create again
      const result = await playerManager.getOrCreatePlayer('user_123', 'testuser');
      
      expect(result.success).toBe(true);
      expect(result.data?.userId).toBe('user_123');
    });

    it('should initialize player with default stats', async () => {
      const result = await playerManager.getOrCreatePlayer('user_123', 'testuser');
      
      expect(result.success).toBe(true);
      expect(result.data?.stats).toEqual({
        totalGames: 0,
        wins: 0,
        totalVotes: 0,
        averageEloquenceScore: 0,
        winStreak: 0,
        bestWinStreak: 0,
        achievements: []
      });
    });
  });

  describe('updatePlayerStats', () => {
    beforeEach(async () => {
      await playerManager.getOrCreatePlayer('user_123', 'testuser');
    });

    it('should update player stats successfully', async () => {
      const result = await playerManager.updatePlayerStats('user_123', {
        totalGames: 5,
        wins: 2,
        averageEloquenceScore: 75
      });
      
      expect(result.success).toBe(true);
      expect(result.data?.stats.totalGames).toBe(5);
      expect(result.data?.stats.wins).toBe(2);
      expect(result.data?.stats.averageEloquenceScore).toBe(75);
    });

    it('should check for role evolution after stats update', async () => {
      // Update stats to trigger role evolution
      const result = await playerManager.updatePlayerStats('user_123', {
        wins: 1,
        totalGames: 1
      });
      
      expect(result.success).toBe(true);
      expect(result.data?.role).toBe(PlayerRole.WORDSMITH); // Should evolve from NEWCOMER
    });

    it('should return error for non-existent player', async () => {
      const result = await playerManager.updatePlayerStats('non_existent', {
        totalGames: 1
      });
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('PLAYER_NOT_FOUND');
    });
  });

  describe('role evolution', () => {
    beforeEach(async () => {
      await playerManager.getOrCreatePlayer('user_123', 'testuser');
    });

    it('should evolve from NEWCOMER to WORDSMITH after first win', async () => {
      const result = await playerManager.updatePlayerRole('user_123');
      expect(result.data?.role).toBe(PlayerRole.NEWCOMER);

      // Add a win
      await playerManager.updatePlayerStats('user_123', { wins: 1, totalGames: 1 });
      
      const evolvedResult = await playerManager.updatePlayerRole('user_123');
      expect(evolvedResult.success).toBe(true);
      expect(evolvedResult.data?.role).toBe(PlayerRole.WORDSMITH);
    });

    it('should evolve from WORDSMITH to DEBATE_MASTER with requirements', async () => {
      // Set up player as WORDSMITH with required stats
      await playerManager.updatePlayerStats('user_123', {
        wins: 5,
        totalGames: 10,
        averageEloquenceScore: 75
      });

      // Manually set role to WORDSMITH for testing
      const playerData = await dataStore.getPlayer('user_123');
      playerData.role = PlayerRole.WORDSMITH;
      await dataStore.setPlayer('user_123', playerData);

      const result = await playerManager.updatePlayerRole('user_123');
      expect(result.success).toBe(true);
      expect(result.data?.role).toBe(PlayerRole.DEBATE_MASTER);
    });

    it('should not evolve without meeting requirements', async () => {
      // Set insufficient stats
      await playerManager.updatePlayerStats('user_123', {
        wins: 2, // Not enough for DEBATE_MASTER
        totalGames: 5,
        averageEloquenceScore: 60
      });

      const playerData = await dataStore.getPlayer('user_123');
      playerData.role = PlayerRole.WORDSMITH;
      await dataStore.setPlayer('user_123', playerData);

      const result = await playerManager.updatePlayerRole('user_123');
      expect(result.success).toBe(true);
      expect(result.data?.role).toBe(PlayerRole.WORDSMITH); // Should remain unchanged
    });

    it('should award karma bonus for role evolution', async () => {
      const initialResult = await playerManager.getPlayer('user_123');
      const initialKarma = initialResult.data!.karmaBalance;

      // Trigger evolution to WORDSMITH
      await playerManager.updatePlayerStats('user_123', { wins: 1, totalGames: 1 });
      
      const evolvedResult = await playerManager.updatePlayerRole('user_123');
      expect(evolvedResult.success).toBe(true);
      expect(evolvedResult.data?.karmaBalance).toBeGreaterThan(initialKarma);
    });
  });

  describe('karma management', () => {
    beforeEach(async () => {
      await playerManager.getOrCreatePlayer('user_123', 'testuser');
    });

    it('should add karma successfully', async () => {
      const result = await playerManager.addKarma('user_123', 50);
      
      expect(result.success).toBe(true);
      expect(result.data?.karmaBalance).toBe(150); // 100 initial + 50
    });

    it('should spend karma successfully', async () => {
      const result = await playerManager.spendKarma('user_123', 30);
      
      expect(result.success).toBe(true);
      expect(result.data?.karmaBalance).toBe(70); // 100 initial - 30
    });

    it('should reject spending more karma than available', async () => {
      const result = await playerManager.spendKarma('user_123', 150);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('Insufficient karma');
    });

    it('should check karma availability correctly', async () => {
      const hasEnough = await playerManager.hasKarma('user_123', 50);
      const hasNotEnough = await playerManager.hasKarma('user_123', 150);
      
      expect(hasEnough.success).toBe(true);
      expect(hasEnough.data).toBe(true);
      expect(hasNotEnough.success).toBe(true);
      expect(hasNotEnough.data).toBe(false);
    });
  });

  describe('achievements', () => {
    beforeEach(async () => {
      await playerManager.getOrCreatePlayer('user_123', 'testuser');
    });

    it('should award achievement successfully', async () => {
      const result = await playerManager.awardAchievement('user_123', 'first_win');
      
      expect(result.success).toBe(true);
      expect(result.data?.stats.achievements).toContain('first_win');
    });

    it('should not duplicate achievements', async () => {
      await playerManager.awardAchievement('user_123', 'first_win');
      const result = await playerManager.awardAchievement('user_123', 'first_win');
      
      expect(result.success).toBe(true);
      const achievements = result.data?.stats.achievements.filter(a => a === 'first_win');
      expect(achievements).toHaveLength(1);
    });

    it('should award karma for achievements', async () => {
      const initialResult = await playerManager.getPlayer('user_123');
      const initialKarma = initialResult.data!.karmaBalance;

      await playerManager.awardAchievement('user_123', 'first_win');
      
      const updatedResult = await playerManager.getPlayer('user_123');
      expect(updatedResult.data?.karmaBalance).toBeGreaterThan(initialKarma);
    });
  });

  describe('checkRoleEvolution', () => {
    beforeEach(async () => {
      await playerManager.getOrCreatePlayer('user_123', 'testuser');
    });

    it('should return next role when evolution is possible', async () => {
      // Set up for evolution to WORDSMITH
      await playerManager.updatePlayerStats('user_123', { wins: 1, totalGames: 1 });
      
      const result = await playerManager.checkRoleEvolution('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(PlayerRole.WORDSMITH);
    });

    it('should return null when no evolution is possible', async () => {
      const result = await playerManager.checkRoleEvolution('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
    });
  });

  describe('getPlayerProgress', () => {
    beforeEach(async () => {
      await playerManager.getOrCreatePlayer('user_123', 'testuser');
    });

    it('should return progress information for NEWCOMER', async () => {
      const result = await playerManager.getPlayerProgress('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.currentRole).toBe(PlayerRole.NEWCOMER);
      expect(result.data?.nextRole).toBe(PlayerRole.WORDSMITH);
      expect(result.data?.progressToNext.winsNeeded).toBe(1);
    });

    it('should return progress for WORDSMITH role', async () => {
      // Set up as WORDSMITH
      await playerManager.updatePlayerStats('user_123', { wins: 2, totalGames: 5, averageEloquenceScore: 60 });
      const playerData = await dataStore.getPlayer('user_123');
      playerData.role = PlayerRole.WORDSMITH;
      await dataStore.setPlayer('user_123', playerData);

      const result = await playerManager.getPlayerProgress('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.currentRole).toBe(PlayerRole.WORDSMITH);
      expect(result.data?.nextRole).toBe(PlayerRole.DEBATE_MASTER);
      expect(result.data?.progressToNext.winsNeeded).toBe(3); // Need 5 total, have 2
      expect(result.data?.progressToNext.eloquenceNeeded).toBe(10); // Need 70, have 60
    });

    it('should return null next role for LEGEND', async () => {
      // Set up as LEGEND
      const playerData = await dataStore.getPlayer('user_123');
      playerData.role = PlayerRole.LEGEND;
      await dataStore.setPlayer('user_123', playerData);

      const result = await playerManager.getPlayerProgress('user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.currentRole).toBe(PlayerRole.LEGEND);
      expect(result.data?.nextRole).toBeNull();
    });
  });

  describe('processGameResult', () => {
    beforeEach(async () => {
      await playerManager.getOrCreatePlayer('user_123', 'testuser');
    });

    it('should process win correctly', async () => {
      const result = await playerManager.processGameResult('user_123', true, 80);
      
      expect(result.success).toBe(true);
      expect(result.data?.stats.wins).toBe(1);
      expect(result.data?.stats.totalGames).toBe(1);
      expect(result.data?.stats.winStreak).toBe(1);
      expect(result.data?.karmaBalance).toBeGreaterThan(100); // Should get win bonus
    });

    it('should process loss correctly', async () => {
      const result = await playerManager.processGameResult('user_123', false, 70);
      
      expect(result.success).toBe(true);
      expect(result.data?.stats.wins).toBe(0);
      expect(result.data?.stats.totalGames).toBe(1);
      expect(result.data?.stats.winStreak).toBe(0);
      expect(result.data?.karmaBalance).toBeGreaterThan(100); // Should get participation bonus
    });

    it('should process special context achievements', async () => {
      const result = await playerManager.processGameResult('user_123', true, 85, {
        isChaosRound: true
      });
      
      expect(result.success).toBe(true);
      expect(result.data?.stats.achievements.some(a => a.startsWith('chaos_win_'))).toBe(true);
    });

    it('should update global leaderboard', async () => {
      await playerManager.processGameResult('user_123', true, 85);
      
      const leaderboard = await dataStore.getLeaderboard('global_leaderboard', 10);
      expect(leaderboard.some(entry => entry.member === 'user_123')).toBe(true);
    });
  });

  describe('getLeaderboard', () => {
    beforeEach(async () => {
      // Create multiple players and add them to leaderboard
      await playerManager.getOrCreatePlayer('user_1', 'user1');
      await playerManager.getOrCreatePlayer('user_2', 'user2');
      await playerManager.getOrCreatePlayer('user_3', 'user3');
      
      await playerManager.processGameResult('user_1', true, 90);
      await playerManager.processGameResult('user_2', true, 80);
      await playerManager.processGameResult('user_3', true, 70);
    });

    it('should return leaderboard with correct order', async () => {
      const result = await playerManager.getLeaderboard(3);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(3);
      
      // Should be ordered by score (wins * 100 + eloquence)
      const scores = result.data!.map(player => {
        return player.stats.wins * 100 + player.stats.averageEloquenceScore;
      });
      
      // Verify descending order
      for (let i = 1; i < scores.length; i++) {
        expect(scores[i-1]).toBeGreaterThanOrEqual(scores[i]);
      }
    });

    it('should respect limit parameter', async () => {
      const result = await playerManager.getLeaderboard(2);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
    });
  });

  describe('getAvailableAchievements', () => {
    it('should return list of available achievements', async () => {
      const achievements = await playerManager.getAvailableAchievements();
      
      expect(achievements.length).toBeGreaterThan(0);
      expect(achievements[0]).toHaveProperty('id');
      expect(achievements[0]).toHaveProperty('name');
      expect(achievements[0]).toHaveProperty('description');
      expect(achievements[0]).toHaveProperty('rewardKarma');
    });
  });

  describe('getRoleEvolutionPath', () => {
    it('should return role evolution criteria', async () => {
      const criteria = await playerManager.getRoleEvolutionPath();
      
      expect(criteria.length).toBe(4); // NEWCOMER, WORDSMITH, DEBATE_MASTER, LEGEND
      expect(criteria[0].role).toBe(PlayerRole.NEWCOMER);
      expect(criteria[0].nextRole).toBe(PlayerRole.WORDSMITH);
      expect(criteria[3].role).toBe(PlayerRole.LEGEND);
      expect(criteria[3].nextRole).toBeNull();
    });
  });
});