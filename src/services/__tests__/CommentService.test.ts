import { CommentService, CommentSubmissionRequest } from '../CommentService.js';
import { DataStore } from '../../storage/DataStore.js';
import { SessionStateModel } from '../../models/SessionModels.js';
import { GamePhase, CommentPower } from '../../types/index.js';

// Mock DataStore (reusing from SessionManagerImpl.test.ts)
class MockDataStore extends DataStore {
  private sessions: Map<string, any> = new Map();
  private comments: Map<string, Map<string, any>> = new Map();
  private participants: Map<string, Set<string>> = new Map();
  private counters: Map<string, number> = new Map();
  private leaderboards: Map<string, Map<string, number>> = new Map();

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
    if (!this.leaderboards.has(key)) {
      this.leaderboards.set(key, new Map());
    }
    this.leaderboards.get(key)!.set(userId, score);
  }
}

describe('CommentService', () => {
  let commentService: CommentService;
  let dataStore: MockDataStore;
  let testSession: SessionStateModel;

  beforeEach(() => {
    dataStore = new MockDataStore();
    commentService = new CommentService(dataStore);
    
    testSession = new SessionStateModel({
      id: 'test_session_123',
      subredditId: 'test_subreddit',
      phase: GamePhase.COMMENTING
    });
    
    testSession.addParticipant('user_123');
    testSession.addParticipant('user_456');
  });

  describe('submitComment', () => {
    beforeEach(async () => {
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should submit valid comment successfully', async () => {
      const request: CommentSubmissionRequest = {
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'This is a valid test comment with enough characters'
      };

      const result = await commentService.submitComment(request);
      
      expect(result.success).toBe(true);
      expect(result.data?.content).toBe(request.content);
      expect(result.data?.userId).toBe('user_123');
      expect(result.data?.sessionId).toBe(testSession.id);
    });

    it('should assign random powers with 20% probability', async () => {
      // Mock Math.random to always return 0.1 (< 0.20)
      const originalRandom = Math.random;
      Math.random = jest.fn(() => 0.1);

      const request: CommentSubmissionRequest = {
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'This is a valid test comment with enough characters'
      };

      const result = await commentService.submitComment(request);
      
      expect(result.success).toBe(true);
      expect(result.data?.hasPower).toBe(true);
      expect(result.data?.powerType).toBeDefined();
      expect(Object.values(CommentPower)).toContain(result.data?.powerType);

      Math.random = originalRandom;
    });

    it('should not assign powers when probability is not met', async () => {
      // Mock Math.random to always return 0.5 (> 0.20)
      const originalRandom = Math.random;
      Math.random = jest.fn(() => 0.5);

      const request: CommentSubmissionRequest = {
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'This is a valid test comment with enough characters'
      };

      const result = await commentService.submitComment(request);
      
      expect(result.success).toBe(true);
      expect(result.data?.hasPower).toBe(false);
      expect(result.data?.powerType).toBeUndefined();

      Math.random = originalRandom;
    });

    it('should reject comment from non-participant', async () => {
      const request: CommentSubmissionRequest = {
        sessionId: testSession.id,
        userId: 'non_participant',
        content: 'This is a valid test comment with enough characters'
      };

      const result = await commentService.submitComment(request);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not a participant');
    });

    it('should reject duplicate comments', async () => {
      const request: CommentSubmissionRequest = {
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'This is a valid test comment with enough characters'
      };

      // First submission
      await commentService.submitComment(request);

      // Second submission attempt
      const secondRequest = { ...request, content: 'Different content but same user' };
      const result = await commentService.submitComment(secondRequest);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('DUPLICATE_COMMENT');
    });

    it('should reject comments when session is not in commenting phase', async () => {
      testSession.phase = GamePhase.VOTING;
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const request: CommentSubmissionRequest = {
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'This is a valid test comment with enough characters'
      };

      const result = await commentService.submitComment(request);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('COMMENTING_CLOSED');
    });

    it('should reject invalid content', async () => {
      const request: CommentSubmissionRequest = {
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'short' // Too short
      };

      const result = await commentService.submitComment(request);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('VALIDATION_ERROR');
    });

    it('should reject spam content', async () => {
      const request: CommentSubmissionRequest = {
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' // Repeated characters
      };

      const result = await commentService.submitComment(request);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('spam');
    });

    it('should reject inappropriate content', async () => {
      const request: CommentSubmissionRequest = {
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'This comment contains fuck and other bad words'
      };

      const result = await commentService.submitComment(request);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('inappropriate');
    });
  });

  describe('getComments', () => {
    beforeEach(async () => {
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should return empty array for session with no comments', async () => {
      const result = await commentService.getComments(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it('should return comments sorted by timestamp by default', async () => {
      // Add comments
      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'First comment with enough characters'
      });

      await new Promise(resolve => setTimeout(resolve, 10));

      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_456',
        content: 'Second comment with enough characters'
      });

      const result = await commentService.getComments(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      expect(result.data![0].userId).toBe('user_123');
      expect(result.data![1].userId).toBe('user_456');
    });

    it('should sort comments by length when requested', async () => {
      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'Short comment with minimum characters'
      });

      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_456',
        content: 'This is a much longer comment with significantly more characters than the first one'
      });

      const result = await commentService.getComments(testSession.id, { sortBy: 'length' });
      
      expect(result.success).toBe(true);
      expect(result.data![0].userId).toBe('user_456'); // Longer comment first
      expect(result.data![1].userId).toBe('user_123');
    });

    it('should filter comments by user when requested', async () => {
      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'Comment from user 123 with enough characters'
      });

      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_456',
        content: 'Comment from user 456 with enough characters'
      });

      const result = await commentService.getComments(testSession.id, { filterByUser: 'user_123' });
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.data![0].userId).toBe('user_123');
    });

    it('should randomize comment order when requested', async () => {
      // Mock Math.random for predictable shuffling
      const originalRandom = Math.random;
      let callCount = 0;
      Math.random = jest.fn(() => {
        callCount++;
        return callCount % 2 === 0 ? 0.8 : 0.2; // Alternating values for shuffling
      });

      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'First comment with enough characters'
      });

      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_456',
        content: 'Second comment with enough characters'
      });

      const result = await commentService.getComments(testSession.id, { sortBy: 'random' });
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      // Order should be different from timestamp order due to shuffling

      Math.random = originalRandom;
    });
  });

  describe('getUserComment', () => {
    beforeEach(async () => {
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should return user comment if exists', async () => {
      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'User comment with enough characters'
      });

      const result = await commentService.getUserComment(testSession.id, 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data?.userId).toBe('user_123');
      expect(result.data?.content).toBe('User comment with enough characters');
    });

    it('should return null if user has no comment', async () => {
      const result = await commentService.getUserComment(testSession.id, 'user_123');
      
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
    });
  });

  describe('getCommentStatistics', () => {
    beforeEach(async () => {
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should return statistics for session comments', async () => {
      // Mock Math.random to ensure one comment gets a power
      const originalRandom = Math.random;
      let callCount = 0;
      Math.random = jest.fn(() => {
        callCount++;
        return callCount === 1 ? 0.1 : 0.5; // First call returns power, second doesn't
      });

      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'Short comment with minimum characters'
      });

      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_456',
        content: 'This is a much longer comment with significantly more characters'
      });

      const result = await commentService.getCommentStatistics(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data.totalComments).toBe(2);
      expect(result.data.averageLength).toBeGreaterThan(0);
      expect(result.data.averageWordCount).toBeGreaterThan(0);
      expect(result.data.commentsWithPowers).toBe(1);
      expect(result.data.longestComment).toBeDefined();
      expect(result.data.shortestComment).toBeDefined();

      Math.random = originalRandom;
    });

    it('should handle empty session gracefully', async () => {
      const result = await commentService.getCommentStatistics(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data.totalComments).toBe(0);
      expect(result.data.averageLength).toBe(0);
      expect(result.data.commentsWithPowers).toBe(0);
    });
  });

  describe('enforceOneCommentPerUser', () => {
    beforeEach(async () => {
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should pass validation when each user has one comment', async () => {
      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'Comment from user 123 with enough characters'
      });

      await commentService.submitComment({
        sessionId: testSession.id,
        userId: 'user_456',
        content: 'Comment from user 456 with enough characters'
      });

      const result = await commentService.enforceOneCommentPerUser(testSession.id);
      
      expect(result.success).toBe(true);
    });

    it('should detect violations when user has multiple comments', async () => {
      // Manually add multiple comments for same user (bypassing normal validation)
      await dataStore.addComment(testSession.id, 'comment_1', {
        id: 'comment_1',
        userId: 'user_123',
        content: 'First comment',
        submittedAt: new Date().toISOString()
      });

      await dataStore.addComment(testSession.id, 'comment_2', {
        id: 'comment_2',
        userId: 'user_123',
        content: 'Second comment',
        submittedAt: new Date().toISOString()
      });

      const result = await commentService.enforceOneCommentPerUser(testSession.id);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('MULTIPLE_COMMENTS_VIOLATION');
      expect(result.error).toContain('user_123');
    });
  });
});