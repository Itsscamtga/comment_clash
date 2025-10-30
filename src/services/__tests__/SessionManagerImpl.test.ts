import { SessionManagerImpl } from '../SessionManagerImpl.js';
import { CommentService } from '../CommentService.js';
import { DataStore } from '../../storage/DataStore.js';
import { SessionStateModel } from '../../models/SessionModels.js';
import { GamePhase } from '../../types/index.js';

// Mock DataStore
class MockDataStore extends DataStore {
  private sessions: Map<string, any> = new Map();
  private comments: Map<string, Map<string, any>> = new Map();
  private participants: Map<string, Set<string>> = new Map();
  private counters: Map<string, number> = new Map();

  constructor() {
    super(null as any); // Mock redis client
  }

  async setSession(sessionId: string, data: any): Promise<void> {
    this.sessions.set(sessionId, data);
  }

  async getSession(sessionId: string): Promise<any | null> {
    return this.sessions.get(sessionId) || null;
  }

  async deleteSession(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
    this.comments.delete(sessionId);
    this.participants.delete(sessionId);
  }

  async addParticipant(sessionId: string, userId: string): Promise<void> {
    if (!this.participants.has(sessionId)) {
      this.participants.set(sessionId, new Set());
    }
    this.participants.get(sessionId)!.add(userId);
  }

  async removeParticipant(sessionId: string, userId: string): Promise<void> {
    this.participants.get(sessionId)?.delete(userId);
  }

  async getParticipants(sessionId: string): Promise<string[]> {
    return Array.from(this.participants.get(sessionId) || []);
  }

  async getParticipantCount(sessionId: string): Promise<number> {
    return this.participants.get(sessionId)?.size || 0;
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

  async getComment(sessionId: string, commentId: string): Promise<any | null> {
    return this.comments.get(sessionId)?.get(commentId) || null;
  }

  async increment(key: string): Promise<number> {
    const current = this.counters.get(key) || 0;
    const newValue = current + 1;
    this.counters.set(key, newValue);
    return newValue;
  }

  async addToLeaderboard(key: string, userId: string, score: number): Promise<void> {
    // Mock implementation
  }
}

describe('SessionManagerImpl', () => {
  let sessionManager: SessionManagerImpl;
  let dataStore: MockDataStore;
  let testSession: SessionStateModel;

  beforeEach(() => {
    dataStore = new MockDataStore();
    sessionManager = new SessionManagerImpl(dataStore);
    
    testSession = new SessionStateModel({
      id: 'test_session_123',
      subredditId: 'test_subreddit',
      phase: GamePhase.WAITING
    });
  });

  describe('joinSession', () => {
    beforeEach(async () => {
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should allow user to join session successfully', async () => {
      const result = await sessionManager.joinSession(testSession.id, 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.participants).toContain('user_123');
    });

    it('should return error for non-existent session', async () => {
      const result = await sessionManager.joinSession('non_existent', 'user_123');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });

    it('should prevent joining when session is full', async () => {
      // Fill session to capacity
      const maxParticipants = testSession.config.maxParticipants;
      for (let i = 0; i < maxParticipants; i++) {
        testSession.addParticipant(`user_${i}`);
      }
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await sessionManager.joinSession(testSession.id, 'user_overflow');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_FULL');
    });

    it('should handle user already in session gracefully', async () => {
      // First join
      await sessionManager.joinSession(testSession.id, 'user_123');
      
      // Second join attempt
      const result = await sessionManager.joinSession(testSession.id, 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.participants.filter(p => p === 'user_123')).toHaveLength(1);
    });

    it('should prevent joining expired session', async () => {
      // Set session as expired
      testSession.expiresAt = new Date(Date.now() - 1000);
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await sessionManager.joinSession(testSession.id, 'user_123');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_EXPIRED');
    });
  });

  describe('leaveSession', () => {
    beforeEach(async () => {
      testSession.addParticipant('user_123');
      testSession.addParticipant('user_456');
      await dataStore.setSession(testSession.id, testSession.toJSON());
      await dataStore.addParticipant(testSession.id, 'user_123');
      await dataStore.addParticipant(testSession.id, 'user_456');
    });

    it('should allow user to leave session successfully', async () => {
      const result = await sessionManager.leaveSession(testSession.id, 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.participants).not.toContain('user_123');
      expect(result.data?.participants).toContain('user_456');
    });

    it('should handle leaving non-existent session', async () => {
      const result = await sessionManager.leaveSession('non_existent', 'user_123');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });

    it('should handle user not in session gracefully', async () => {
      const result = await sessionManager.leaveSession(testSession.id, 'user_not_in_session');
      
      expect(result.success).toBe(true);
      expect(result.data?.participants).toEqual(['user_123', 'user_456']);
    });
  });

  describe('submitComment', () => {
    beforeEach(async () => {
      testSession.phase = GamePhase.COMMENTING;
      testSession.addParticipant('user_123');
      await dataStore.setSession(testSession.id, testSession.toJSON());
      await dataStore.addParticipant(testSession.id, 'user_123');
    });

    it('should allow valid comment submission', async () => {
      const content = 'This is a valid test comment with enough characters';
      const result = await sessionManager.submitComment(testSession.id, 'user_123', content);
      
      expect(result.success).toBe(true);
      expect(result.data?.content).toBe(content);
      expect(result.data?.userId).toBe('user_123');
    });

    it('should reject comment from non-participant', async () => {
      const content = 'This is a valid test comment with enough characters';
      const result = await sessionManager.submitComment(testSession.id, 'non_participant', content);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not a participant');
    });

    it('should reject duplicate comments from same user', async () => {
      const content = 'This is a valid test comment with enough characters';
      
      // First comment
      await sessionManager.submitComment(testSession.id, 'user_123', content);
      
      // Second comment attempt
      const result = await sessionManager.submitComment(testSession.id, 'user_123', 'Another comment');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('DUPLICATE_COMMENT');
    });

    it('should reject comments when not in commenting phase', async () => {
      testSession.phase = GamePhase.VOTING;
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const content = 'This is a valid test comment with enough characters';
      const result = await sessionManager.submitComment(testSession.id, 'user_123', content);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('COMMENTING_CLOSED');
    });

    it('should reject invalid comment content', async () => {
      const shortContent = 'short';
      const result = await sessionManager.submitComment(testSession.id, 'user_123', shortContent);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('getSessionComments', () => {
    beforeEach(async () => {
      testSession.phase = GamePhase.COMMENTING;
      testSession.addParticipant('user_123');
      testSession.addParticipant('user_456');
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should return empty array for session with no comments', async () => {
      const result = await sessionManager.getSessionComments(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it('should return comments sorted by submission time', async () => {
      // Add comments with slight delay to ensure different timestamps
      await sessionManager.submitComment(testSession.id, 'user_123', 'First comment with enough characters');
      await new Promise(resolve => setTimeout(resolve, 10));
      await sessionManager.submitComment(testSession.id, 'user_456', 'Second comment with enough characters');

      const result = await sessionManager.getSessionComments(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      expect(result.data![0].userId).toBe('user_123');
      expect(result.data![1].userId).toBe('user_456');
    });

    it('should return error for non-existent session', async () => {
      const result = await sessionManager.getSessionComments('non_existent');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });
  });

  describe('canParticipate', () => {
    beforeEach(async () => {
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should return true for valid participation', async () => {
      const result = await sessionManager.canParticipate(testSession.id, 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(true);
    });

    it('should return false for non-existent session', async () => {
      const result = await sessionManager.canParticipate('non_existent', 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });

    it('should return false for expired session', async () => {
      testSession.expiresAt = new Date(Date.now() - 1000);
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await sessionManager.canParticipate(testSession.id, 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });

    it('should return false for user already in session', async () => {
      testSession.addParticipant('user_123');
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await sessionManager.canParticipate(testSession.id, 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });
  });

  describe('phase transitions', () => {
    beforeEach(async () => {
      testSession.addParticipant('user_123');
      testSession.addParticipant('user_456');
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should transition from WAITING to COMMENTING', async () => {
      const result = await sessionManager.transitionToCommenting(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.phase).toBe(GamePhase.COMMENTING);
    });

    it('should require minimum participants for commenting', async () => {
      // Create session with only one participant
      const singleUserSession = new SessionStateModel({
        id: 'single_user_session',
        subredditId: 'test_subreddit',
        phase: GamePhase.WAITING
      });
      singleUserSession.addParticipant('user_123');
      await dataStore.setSession(singleUserSession.id, singleUserSession.toJSON());

      const result = await sessionManager.transitionToCommenting(singleUserSession.id);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('at least 2 participants');
    });

    it('should transition from COMMENTING to VOTING', async () => {
      testSession.phase = GamePhase.COMMENTING;
      await dataStore.setSession(testSession.id, testSession.toJSON());
      
      // Add comments
      await sessionManager.submitComment(testSession.id, 'user_123', 'First comment with enough characters');
      await sessionManager.submitComment(testSession.id, 'user_456', 'Second comment with enough characters');

      const result = await sessionManager.transitionToVoting(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.phase).toBe(GamePhase.VOTING);
    });

    it('should require minimum comments for voting', async () => {
      testSession.phase = GamePhase.COMMENTING;
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await sessionManager.transitionToVoting(testSession.id);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('at least 2 comments');
    });

    it('should transition from VOTING to RESULTS', async () => {
      testSession.phase = GamePhase.VOTING;
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await sessionManager.transitionToResults(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.phase).toBe(GamePhase.RESULTS);
    });
  });

  describe('validateComment', () => {
    it('should accept valid comments', () => {
      const validComment = 'This is a valid comment with appropriate length and content';
      const result = sessionManager.validateComment(validComment);
      
      expect(result.success).toBe(true);
    });

    it('should reject empty comments', () => {
      const result = sessionManager.validateComment('');
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('empty');
    });

    it('should reject comments that are too short', () => {
      const result = sessionManager.validateComment('short');
      
      expect(result.success).toBe(false);
    });

    it('should reject comments that are too long', () => {
      const longComment = 'a'.repeat(501);
      const result = sessionManager.validateComment(longComment);
      
      expect(result.success).toBe(false);
    });

    it('should reject comments with insufficient words', () => {
      const result = sessionManager.validateComment('one two');
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('at least 3 words');
    });
  });

  describe('handleSessionExpiration', () => {
    it('should mark expired session as inactive', async () => {
      testSession.expiresAt = new Date(Date.now() - 1000);
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await sessionManager.handleSessionExpiration(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(true);

      // Verify session is marked as expired
      const updatedSession = await dataStore.getSession(testSession.id);
      expect(updatedSession.phase).toBe(GamePhase.EXPIRED);
      expect(updatedSession.isActive).toBe(false);
    });

    it('should return false for non-expired session', async () => {
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await sessionManager.handleSessionExpiration(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });

    it('should return false for non-existent session', async () => {
      const result = await sessionManager.handleSessionExpiration('non_existent');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });
  });
});