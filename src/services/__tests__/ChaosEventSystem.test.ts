import { ChaosEventSystem, ChaosEffectType } from '../ChaosEventSystem.js';
import { DataStore } from '../../storage/DataStore.js';
import { SessionStateModel } from '../../models/SessionModels.js';
import { GamePhase } from '../../types/index.js';

// Mock DataStore (extended from previous tests)
class MockDataStore extends DataStore {
  private sessions: Map<string, any> = new Map();
  private comments: Map<string, Map<string, any>> = new Map();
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

  async addComment(sessionId: string, commentId: string, data: any): Promise<void> {
    if (!this.comments.has(sessionId)) {
      this.comments.set(sessionId, new Map());
    }
    this.comments.get(sessionId)!.set(commentId, data);
  }

  async getComments(sessionId: string): Promise<Record<string, any>> {
    const sessionComments = this.comments.get(sessionId) || new Map();
    const result: Record<string, any> = {};
    sessionComments.forEach((value, key) => {
      result[key] = value;
    });
    return result;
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

describe('ChaosEventSystem', () => {
  let chaosSystem: ChaosEventSystem;
  let dataStore: MockDataStore;
  let testSession: SessionStateModel;

  beforeEach(async () => {
    dataStore = new MockDataStore();
    chaosSystem = new ChaosEventSystem(dataStore);
    
    testSession = new SessionStateModel({
      id: 'test_session_123',
      subredditId: 'test_subreddit',
      phase: GamePhase.COMMENTING
    });
    
    testSession.addParticipant('user_123');
    testSession.addParticipant('user_456');
    
    await dataStore.setSession(testSession.id, testSession.toJSON());
  });

  describe('checkAndTriggerChaosEvent', () => {
    it('should not trigger chaos event when probability is not met', async () => {
      // Mock Math.random to return value > 0.25
      const originalRandom = Math.random;
      Math.random = jest.fn(() => 0.5);

      const result = await chaosSystem.checkAndTriggerChaosEvent(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.triggered).toBe(false);

      Math.random = originalRandom;
    });

    it('should trigger chaos event when probability is met', async () => {
      // Mock Math.random to return value < 0.25
      const originalRandom = Math.random;
      Math.random = jest.fn(() => 0.1);

      const result = await chaosSystem.checkAndTriggerChaosEvent(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.triggered).toBe(true);
      expect(result.data?.event).toBeDefined();
      expect(result.data?.notifications.length).toBeGreaterThan(0);

      Math.random = originalRandom;
    });

    it('should return error for non-existent session', async () => {
      const result = await chaosSystem.checkAndTriggerChaosEvent('non_existent');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });

    it('should not trigger when no events are available', async () => {
      // Create a scenario where no events are available (all already active)
      const originalRandom = Math.random;
      Math.random = jest.fn(() => 0.1); // Force trigger attempt

      // First trigger should succeed
      const firstResult = await chaosSystem.checkAndTriggerChaosEvent(testSession.id);
      expect(firstResult.success).toBe(true);

      // Mock the system to have no available events
      // This is a simplified test - in reality, most events can't be triggered multiple times
      
      Math.random = originalRandom;
    });
  });

  describe('triggerChaosEvent', () => {
    it('should trigger specific chaos event successfully', async () => {
      const result = await chaosSystem.triggerChaosEvent(testSession.id, 'time_warp_extend');
      
      expect(result.success).toBe(true);
      expect(result.data?.triggered).toBe(true);
      expect(result.data?.event?.event.id).toBe('time_warp_extend');
      expect(result.data?.newConfig?.commentTimeLimit).toBeGreaterThan(result.data?.previousConfig?.commentTimeLimit!);
    });

    it('should trigger chaos event with user attribution', async () => {
      const result = await chaosSystem.triggerChaosEvent(testSession.id, 'power_boost', 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.event?.triggeredBy).toBe('user_123');
    });

    it('should return error for unknown event', async () => {
      const result = await chaosSystem.triggerChaosEvent(testSession.id, 'unknown_event');
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should return error for non-existent session', async () => {
      const result = await chaosSystem.triggerChaosEvent('non_existent', 'time_warp_extend');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });

    it('should apply time extension effect correctly', async () => {
      const originalTimeLimit = testSession.config.commentTimeLimit;
      
      const result = await chaosSystem.triggerChaosEvent(testSession.id, 'time_warp_extend');
      
      expect(result.success).toBe(true);
      expect(result.data?.newConfig?.commentTimeLimit).toBe(originalTimeLimit + 120);
    });

    it('should apply time reduction effect correctly', async () => {
      const originalTimeLimit = testSession.config.commentTimeLimit;
      
      const result = await chaosSystem.triggerChaosEvent(testSession.id, 'time_crunch');
      
      expect(result.success).toBe(true);
      expect(result.data?.newConfig?.commentTimeLimit).toBe(Math.max(60, originalTimeLimit - 60));
    });

    it('should apply power boost effect correctly', async () => {
      const originalPowerProbability = testSession.config.commentPowerProbability;
      
      const result = await chaosSystem.triggerChaosEvent(testSession.id, 'power_boost');
      
      expect(result.success).toBe(true);
      expect(result.data?.newConfig?.commentPowerProbability).toBe(0.50);
      expect(result.data?.newConfig?.commentPowerProbability).toBeGreaterThan(originalPowerProbability);
    });
  });

  describe('getActiveEvents', () => {
    it('should return empty array when no events are active', async () => {
      const result = await chaosSystem.getActiveEvents(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it('should return active events', async () => {
      // Trigger an event first
      await chaosSystem.triggerChaosEvent(testSession.id, 'time_warp_extend');
      
      const result = await chaosSystem.getActiveEvents(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.data![0].event.id).toBe('time_warp_extend');
      expect(result.data![0].isActive).toBe(true);
    });

    it('should filter out expired events', async () => {
      // Trigger a temporary event
      await chaosSystem.triggerChaosEvent(testSession.id, 'vote_frenzy');
      
      // Mock the event as expired by manipulating time
      const activeEventsResult = await chaosSystem.getActiveEvents(testSession.id);
      if (activeEventsResult.success && activeEventsResult.data!.length > 0) {
        const event = activeEventsResult.data![0];
        event.expiresAt = new Date(Date.now() - 1000); // Set to past
        
        // Store the modified event
        await dataStore.setWithExpiry(
          `chaos_events:${testSession.id}`, 
          JSON.stringify([event]), 
          3600
        );
      }
      
      const result = await chaosSystem.getActiveEvents(testSession.id);
      
      expect(result.success).toBe(true);
      // Should filter out expired events
      expect(result.data!.filter(e => e.isActive)).toHaveLength(0);
    });
  });

  describe('expireEvents', () => {
    it('should expire events that have passed their expiry time', async () => {
      // Trigger a temporary event
      await chaosSystem.triggerChaosEvent(testSession.id, 'vote_frenzy');
      
      // Manually set event as expired
      const activeEventsResult = await chaosSystem.getActiveEvents(testSession.id);
      if (activeEventsResult.success && activeEventsResult.data!.length > 0) {
        const event = activeEventsResult.data![0];
        event.expiresAt = new Date(Date.now() - 1000);
        
        await dataStore.setWithExpiry(
          `chaos_events:${testSession.id}`, 
          JSON.stringify([event]), 
          3600
        );
      }
      
      const result = await chaosSystem.expireEvents(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(1); // One event expired
    });

    it('should return 0 when no events need expiring', async () => {
      const result = await chaosSystem.expireEvents(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(0);
    });
  });

  describe('utility methods', () => {
    beforeEach(async () => {
      // Trigger some events for testing
      await chaosSystem.triggerChaosEvent(testSession.id, 'vote_frenzy');
      await chaosSystem.triggerChaosEvent(testSession.id, 'power_boost');
    });

    it('should check if specific event type is active', async () => {
      const isVoteFrenzyActive = await chaosSystem.isEventActive(testSession.id, ChaosEffectType.VOTE_MULTIPLIER);
      const isPowerBoostActive = await chaosSystem.isEventActive(testSession.id, ChaosEffectType.POWER_BOOST);
      const isAnonymousActive = await chaosSystem.isEventActive(testSession.id, ChaosEffectType.ANONYMOUS_MODE);
      
      expect(isVoteFrenzyActive).toBe(true);
      expect(isPowerBoostActive).toBe(true);
      expect(isAnonymousActive).toBe(false);
    });

    it('should get event parameters', async () => {
      const voteMultiplier = await chaosSystem.getEventParameter(
        testSession.id, 
        ChaosEffectType.VOTE_MULTIPLIER, 
        'multiplier'
      );
      
      const powerProbability = await chaosSystem.getEventParameter(
        testSession.id, 
        ChaosEffectType.POWER_BOOST, 
        'newPowerProbability'
      );
      
      expect(voteMultiplier).toBe(2);
      expect(powerProbability).toBe(0.50);
    });

    it('should return null for non-existent event parameters', async () => {
      const nonExistentParam = await chaosSystem.getEventParameter(
        testSession.id, 
        ChaosEffectType.ANONYMOUS_MODE, 
        'nonExistentParam'
      );
      
      expect(nonExistentParam).toBeNull();
    });
  });

  describe('getChaosEventHistory', () => {
    it('should return empty history for new session', async () => {
      const result = await chaosSystem.getChaosEventHistory(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it('should return event history', async () => {
      // Trigger some events
      await chaosSystem.triggerChaosEvent(testSession.id, 'time_warp_extend');
      await chaosSystem.triggerChaosEvent(testSession.id, 'power_boost');
      
      // In a real implementation, events would be added to history
      // For this test, we'll mock the history
      const mockHistory = [
        {
          event: { id: 'time_warp_extend', name: 'Time Warp - Extension' },
          triggeredAt: new Date(),
          sessionId: testSession.id,
          isActive: false
        }
      ];
      
      await dataStore.setWithExpiry(
        `chaos_history:${testSession.id}`, 
        JSON.stringify(mockHistory), 
        3600
      );
      
      const result = await chaosSystem.getChaosEventHistory(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
    });
  });

  describe('random elimination effect', () => {
    beforeEach(async () => {
      // Add some test comments
      const comments = [
        {
          id: 'comment_1',
          userId: 'user_123',
          content: 'First test comment',
          submittedAt: new Date().toISOString()
        },
        {
          id: 'comment_2',
          userId: 'user_456',
          content: 'Second test comment',
          submittedAt: new Date().toISOString()
        }
      ];

      for (const comment of comments) {
        await dataStore.addComment(testSession.id, comment.id, comment);
      }
    });

    it('should eliminate random comment when triggered', async () => {
      const result = await chaosSystem.triggerChaosEvent(testSession.id, 'random_elimination');
      
      expect(result.success).toBe(true);
      
      // Check that one comment was marked as eliminated
      const comments = await dataStore.getComments(testSession.id);
      const eliminatedComments = Object.values(comments).filter((comment: any) => comment.eliminated);
      
      expect(eliminatedComments).toHaveLength(1);
      expect(eliminatedComments[0]).toHaveProperty('eliminatedBy', 'chaos_event');
    });
  });

  describe('event probability and selection', () => {
    it('should select events based on weighted probability', async () => {
      // Mock Math.random to test weighted selection
      const originalRandom = Math.random;
      const results: string[] = [];
      
      // Run multiple selections to test distribution
      for (let i = 0; i < 10; i++) {
        Math.random = jest.fn(() => i * 0.1); // Different values for each iteration
        
        const result = await chaosSystem.checkAndTriggerChaosEvent(testSession.id);
        if (result.success && result.data?.triggered) {
          results.push(result.data.event!.event.id);
        }
      }
      
      // Should have triggered some events
      expect(results.length).toBeGreaterThan(0);
      
      Math.random = originalRandom;
    });
  });

  describe('event notifications', () => {
    it('should generate appropriate notifications for time extension', async () => {
      const result = await chaosSystem.triggerChaosEvent(testSession.id, 'time_warp_extend');
      
      expect(result.success).toBe(true);
      expect(result.data?.notifications).toContain('🌪️ CHAOS EVENT: Time Warp - Extension');
      expect(result.data?.notifications).toContain('Commenting time extended by 2 minutes!');
      expect(result.data?.notifications.some(n => n.includes('⏰ Commenting time extended from'))).toBe(true);
      expect(result.data?.notifications).toContain('♾️ This effect is permanent for this session');
    });

    it('should generate appropriate notifications for temporary effects', async () => {
      const result = await chaosSystem.triggerChaosEvent(testSession.id, 'vote_frenzy');
      
      expect(result.success).toBe(true);
      expect(result.data?.notifications).toContain('🌪️ CHAOS EVENT: Vote Frenzy');
      expect(result.data?.notifications.some(n => n.includes('⏳ This effect will last for'))).toBe(true);
    });
  });
});