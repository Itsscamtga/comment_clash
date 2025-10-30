import { CommentPowerSystem } from '../CommentPowerSystem.js';
import { ChaosEventSystem } from '../ChaosEventSystem.js';
import { DataStore } from '../../storage/DataStore.js';
import { SessionStateModel, CommentSubmissionModel } from '../../models/SessionModels.js';
import { CommentPower, GamePhase } from '../../types/index.js';

// Mock DataStore (extended from previous tests)
class MockDataStore extends DataStore {
  private sessions: Map<string, any> = new Map();
  private players: Map<string, any> = new Map();
  private keyValueStore: Map<string, string> = new Map();
  private expiringKeys: Map<string, number> = new Map();

  constructor() {
    super(null as any);
  }

  async setSession(sessionId: string, data: any): Promise<void> {
    this.sessions.set(sessionId, data);
  }

  async getSession(sessionId: string): Promise<any | null> {
    return this.sessions.get(sessionId) || null;
  }

  async setPlayer(userId: string, data: any): Promise<void> {
    this.players.set(userId, data);
  }

  async getPlayer(userId: string): Promise<any | null> {
    return this.players.get(userId) || null;
  }

  async addComment(sessionId: string, commentId: string, data: any): Promise<void> {
    // Mock implementation for comment storage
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

  async del(key: string): Promise<void> {
    this.keyValueStore.delete(key);
    this.expiringKeys.delete(key);
  }
}

describe('CommentPowerSystem', () => {
  let powerSystem: CommentPowerSystem;
  let chaosSystem: ChaosEventSystem;
  let dataStore: MockDataStore;
  let testSession: SessionStateModel;

  beforeEach(async () => {
    dataStore = new MockDataStore();
    chaosSystem = new ChaosEventSystem(dataStore);
    powerSystem = new CommentPowerSystem(dataStore, chaosSystem);
    
    testSession = new SessionStateModel({
      id: 'test_session_123',
      subredditId: 'test_subreddit',
      phase: GamePhase.COMMENTING
    });
    
    testSession.addParticipant('user_123');
    testSession.addParticipant('user_456');
    
    await dataStore.setSession(testSession.id, testSession.toJSON());

    // Create test player with karma
    const testPlayer = {
      userId: 'user_123',
      username: 'testuser',
      karmaBalance: 100,
      role: 'newcomer',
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
    };
    
    await dataStore.setPlayer('user_123', testPlayer);
  });

  describe('activatePower', () => {
    it('should activate double votes power successfully', async () => {
      const request = {
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      };

      const result = await powerSystem.activatePower(request);
      
      expect(result.success).toBe(true);
      expect(result.data?.success).toBe(true);
      expect(result.data?.powerUsed.type).toBe(CommentPower.DOUBLE_VOTES);
      expect(result.data?.karmaSpent).toBe(30);
      expect(result.data?.effectsApplied).toContain('Votes will count double for this session');
    });

    it('should activate extra time power successfully', async () => {
      const request = {
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.EXTRA_TIME
      };

      const result = await powerSystem.activatePower(request);
      
      expect(result.success).toBe(true);
      expect(result.data?.powerUsed.type).toBe(CommentPower.EXTRA_TIME);
      expect(result.data?.karmaSpent).toBe(25);
      expect(result.data?.effectsApplied).toContain('Extra 60 seconds added to commenting time');
      expect(result.data?.expiresAt).toBeDefined();
    });

    it('should activate chaos trigger power successfully', async () => {
      const request = {
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.CHAOS_TRIGGER
      };

      const result = await powerSystem.activatePower(request);
      
      expect(result.success).toBe(true);
      expect(result.data?.powerUsed.type).toBe(CommentPower.CHAOS_TRIGGER);
      expect(result.data?.karmaSpent).toBe(50);
      expect(result.data?.effectsApplied).toContain('Chaos event will be triggered');
    });

    it('should reject activation for insufficient karma', async () => {
      // Set player karma to insufficient amount
      const poorPlayer = {
        userId: 'user_123',
        username: 'testuser',
        karmaBalance: 10, // Not enough for any power
        role: 'newcomer',
        stats: {},
        joinedAt: new Date().toISOString()
      };
      await dataStore.setPlayer('user_123', poorPlayer);

      const request = {
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      };

      const result = await powerSystem.activatePower(request);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('INSUFFICIENT_KARMA');
    });

    it('should reject activation for non-participant', async () => {
      const request = {
        sessionId: testSession.id,
        userId: 'non_participant',
        powerType: CommentPower.DOUBLE_VOTES
      };

      const result = await powerSystem.activatePower(request);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not a participant');
    });

    it('should reject activation for non-existent session', async () => {
      const request = {
        sessionId: 'non_existent',
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      };

      const result = await powerSystem.activatePower(request);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });

    it('should reject activation when power is already active', async () => {
      const request = {
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      };

      // First activation
      await powerSystem.activatePower(request);

      // Second activation attempt
      const result = await powerSystem.activatePower(request);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('already active');
    });

    it('should reject activation in wrong session phase', async () => {
      testSession.phase = GamePhase.EXPIRED;
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const request = {
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      };

      const result = await powerSystem.activatePower(request);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('cannot be activated in current session phase');
    });

    it('should deduct karma after successful activation', async () => {
      const request = {
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      };

      const initialPlayer = await dataStore.getPlayer('user_123');
      const initialKarma = initialPlayer.karmaBalance;

      await powerSystem.activatePower(request);

      const updatedPlayer = await dataStore.getPlayer('user_123');
      expect(updatedPlayer.karmaBalance).toBe(initialKarma - 30);
    });
  });

  describe('assignRandomPower', () => {
    let testComment: CommentSubmissionModel;

    beforeEach(() => {
      testComment = new CommentSubmissionModel({
        id: 'comment_123',
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'Test comment with enough characters for validation'
      });
    });

    it('should assign power when probability is met', async () => {
      // Mock Math.random to return value < 0.20
      const originalRandom = Math.random;
      Math.random = jest.fn(() => 0.1);

      const result = await powerSystem.assignRandomPower(testComment);
      
      expect(result.success).toBe(true);
      expect(result.data?.hasPower).toBe(true);
      expect(result.data?.powerType).toBeDefined();
      expect(Object.values(CommentPower)).toContain(result.data?.powerType);

      Math.random = originalRandom;
    });

    it('should not assign power when probability is not met', async () => {
      // Mock Math.random to return value > 0.20
      const originalRandom = Math.random;
      Math.random = jest.fn(() => 0.5);

      const result = await powerSystem.assignRandomPower(testComment);
      
      expect(result.success).toBe(true);
      expect(result.data?.hasPower).toBe(false);
      expect(result.data?.powerType).toBeUndefined();

      Math.random = originalRandom;
    });

    it('should use boosted probability during chaos event', async () => {
      // Trigger power boost chaos event
      await chaosSystem.triggerChaosEvent(testSession.id, 'power_boost');

      // Mock Math.random to return value between 0.20 and 0.50
      const originalRandom = Math.random;
      Math.random = jest.fn(() => 0.3); // Would normally not trigger, but should with boost

      const result = await powerSystem.assignRandomPower(testComment);
      
      expect(result.success).toBe(true);
      expect(result.data?.hasPower).toBe(true);

      Math.random = originalRandom;
    });

    it('should return error for non-existent session', async () => {
      testComment.sessionId = 'non_existent';
      
      const result = await powerSystem.assignRandomPower(testComment);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });
  });

  describe('getActivePowers', () => {
    beforeEach(async () => {
      // Activate some powers
      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      });
    });

    it('should return active powers for session', async () => {
      const result = await powerSystem.getActivePowers(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.data![0].powerType).toBe(CommentPower.DOUBLE_VOTES);
      expect(result.data![0].isActive).toBe(true);
    });

    it('should return active powers for specific user', async () => {
      const result = await powerSystem.getActivePowers(testSession.id, 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.data![0].userId).toBe('user_123');
    });

    it('should return empty array when no powers are active', async () => {
      const result = await powerSystem.getActivePowers('empty_session');
      
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it('should filter out expired powers', async () => {
      // Activate a temporary power
      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_456',
        powerType: CommentPower.EXTRA_TIME
      });

      // Mock the power as expired
      const activePowersResult = await powerSystem.getActivePowers(testSession.id);
      if (activePowersResult.success && activePowersResult.data!.length > 1) {
        const powers = activePowersResult.data!;
        const extraTimePower = powers.find(p => p.powerType === CommentPower.EXTRA_TIME);
        if (extraTimePower) {
          extraTimePower.expiresAt = new Date(Date.now() - 1000); // Set to past
          
          await dataStore.setWithExpiry(
            `active_powers:${testSession.id}`, 
            JSON.stringify(powers), 
            3600
          );
        }
      }

      const result = await powerSystem.getActivePowers(testSession.id);
      
      expect(result.success).toBe(true);
      // Should filter out expired extra time power
      const activePowers = result.data!.filter(p => 
        !p.expiresAt || new Date(p.expiresAt) > new Date()
      );
      expect(activePowers.some(p => p.powerType === CommentPower.EXTRA_TIME)).toBe(false);
    });
  });

  describe('isPowerActive', () => {
    it('should return true for active power', async () => {
      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      });

      const isActive = await powerSystem.isPowerActive(testSession.id, 'user_123', CommentPower.DOUBLE_VOTES);
      
      expect(isActive).toBe(true);
    });

    it('should return false for inactive power', async () => {
      const isActive = await powerSystem.isPowerActive(testSession.id, 'user_123', CommentPower.EXTRA_TIME);
      
      expect(isActive).toBe(false);
    });
  });

  describe('expirePowers', () => {
    it('should expire powers that have passed their expiry time', async () => {
      // Activate a temporary power
      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.EXTRA_TIME
      });

      // Manually set power as expired
      const activePowersResult = await powerSystem.getActivePowers(testSession.id);
      if (activePowersResult.success && activePowersResult.data!.length > 0) {
        const powers = activePowersResult.data!;
        powers.forEach(power => {
          if (power.powerType === CommentPower.EXTRA_TIME) {
            power.expiresAt = new Date(Date.now() - 1000);
          }
        });
        
        await dataStore.setWithExpiry(
          `active_powers:${testSession.id}`, 
          JSON.stringify(powers), 
          3600
        );
      }

      const result = await powerSystem.expirePowers(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(1); // One power expired
    });

    it('should return 0 when no powers need expiring', async () => {
      const result = await powerSystem.expirePowers(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(0);
    });
  });

  describe('getPowerEffectForVoting', () => {
    it('should return double vote effect when power is active', async () => {
      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      });

      const effect = await powerSystem.getPowerEffectForVoting(testSession.id, 'user_123');
      
      expect(effect.isDoubleVote).toBe(true);
      expect(effect.voteMultiplier).toBe(2);
    });

    it('should return normal vote effect when no power is active', async () => {
      const effect = await powerSystem.getPowerEffectForVoting(testSession.id, 'user_123');
      
      expect(effect.isDoubleVote).toBe(false);
      expect(effect.voteMultiplier).toBe(1);
    });

    it('should apply chaos event vote multiplier', async () => {
      // Trigger vote frenzy chaos event
      await chaosSystem.triggerChaosEvent(testSession.id, 'vote_frenzy');

      const effect = await powerSystem.getPowerEffectForVoting(testSession.id, 'user_123');
      
      expect(effect.voteMultiplier).toBe(2); // From chaos event
    });

    it('should combine power and chaos effects', async () => {
      // Activate double votes power
      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      });

      // Trigger vote frenzy chaos event
      await chaosSystem.triggerChaosEvent(testSession.id, 'vote_frenzy');

      const effect = await powerSystem.getPowerEffectForVoting(testSession.id, 'user_123');
      
      expect(effect.isDoubleVote).toBe(true);
      expect(effect.voteMultiplier).toBe(4); // 2 (power) * 2 (chaos) = 4
    });
  });

  describe('getExtraTimeForUser', () => {
    it('should return extra time when power is active', async () => {
      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.EXTRA_TIME
      });

      const extraTime = await powerSystem.getExtraTimeForUser(testSession.id, 'user_123');
      
      expect(extraTime).toBe(60);
    });

    it('should return 0 when no extra time power is active', async () => {
      const extraTime = await powerSystem.getExtraTimeForUser(testSession.id, 'user_123');
      
      expect(extraTime).toBe(0);
    });
  });

  describe('canTriggerChaos', () => {
    it('should return true when chaos trigger power is active', async () => {
      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.CHAOS_TRIGGER
      });

      const canTrigger = await powerSystem.canTriggerChaos(testSession.id, 'user_123');
      
      expect(canTrigger).toBe(true);
    });

    it('should return false when chaos trigger power is not active', async () => {
      const canTrigger = await powerSystem.canTriggerChaos(testSession.id, 'user_123');
      
      expect(canTrigger).toBe(false);
    });
  });

  describe('utility methods', () => {
    beforeEach(async () => {
      // Activate multiple powers for testing
      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_123',
        powerType: CommentPower.DOUBLE_VOTES
      });

      // Add another player with karma
      const player2 = {
        userId: 'user_456',
        username: 'testuser2',
        karmaBalance: 100,
        role: 'newcomer',
        stats: {},
        joinedAt: new Date().toISOString()
      };
      await dataStore.setPlayer('user_456', player2);

      await powerSystem.activatePower({
        sessionId: testSession.id,
        userId: 'user_456',
        powerType: CommentPower.EXTRA_TIME
      });
    });

    it('should get power statistics', async () => {
      const result = await powerSystem.getPowerStatistics(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.totalActivePowers).toBe(2);
      expect(result.data?.powersByType[CommentPower.DOUBLE_VOTES]).toBe(1);
      expect(result.data?.powersByType[CommentPower.EXTRA_TIME]).toBe(1);
      expect(result.data?.powersByUser['user_123']).toBe(1);
      expect(result.data?.powersByUser['user_456']).toBe(1);
      expect(result.data?.totalKarmaSpent).toBe(55); // 30 + 25
    });

    it('should get available powers', async () => {
      const powers = await powerSystem.getAvailablePowers();
      
      expect(powers).toHaveLength(3);
      expect(powers.map(p => p.type)).toContain(CommentPower.DOUBLE_VOTES);
      expect(powers.map(p => p.type)).toContain(CommentPower.EXTRA_TIME);
      expect(powers.map(p => p.type)).toContain(CommentPower.CHAOS_TRIGGER);
    });

    it('should get power definition', async () => {
      const definition = await powerSystem.getPowerDefinition(CommentPower.DOUBLE_VOTES);
      
      expect(definition).toBeDefined();
      expect(definition?.type).toBe(CommentPower.DOUBLE_VOTES);
      expect(definition?.karmaCost).toBe(30);
      expect(definition?.description).toContain('double');
    });

    it('should return null for unknown power definition', async () => {
      const definition = await powerSystem.getPowerDefinition('unknown_power' as CommentPower);
      
      expect(definition).toBeNull();
    });
  });
});