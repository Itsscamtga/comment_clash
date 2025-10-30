import { TripleThreadModeSystem } from '../TripleThreadModeSystem.js';
import { VotingManagerImpl } from '../VotingManagerImpl.js';
import { CommentService } from '../CommentService.js';
import { DataStore } from '../../storage/DataStore.js';
import { SessionStateModel } from '../../models/SessionModels.js';
import { GamePhase } from '../../types/index.js';

// Mock DataStore (extended from previous tests)
class MockDataStore extends DataStore {
  private sessions: Map<string, any> = new Map();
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
}// Mock 
VotingManager
class MockVotingManager extends VotingManagerImpl {
  constructor() {
    super(null as any);
  }

  async getSessionVotes(sessionId: string) {
    return {
      success: true,
      data: []
    };
  }

  async calculateScores(sessionId: string) {
    return {
      success: true,
      data: [
        { userId: 'user_123', username: 'user123', score: 85, rank: 1 },
        { userId: 'user_456', username: 'user456', score: 70, rank: 2 }
      ]
    };
  }
}

// Mock CommentService
class MockCommentService extends CommentService {
  private comments: Map<string, any[]> = new Map();

  constructor() {
    super(null as any);
  }

  async submitComment(request: any) {
    const comment = {
      id: `comment_${Date.now()}`,
      sessionId: request.sessionId,
      userId: request.userId,
      content: request.content,
      submittedAt: new Date()
    };

    if (!this.comments.has(request.sessionId)) {
      this.comments.set(request.sessionId, []);
    }
    this.comments.get(request.sessionId)!.push(comment);

    return {
      success: true,
      data: comment
    };
  }

  async getComments(sessionId: string) {
    return {
      success: true,
      data: this.comments.get(sessionId) || []
    };
  }
}

describe('TripleThreadModeSystem', () => {
  let tripleThreadSystem: TripleThreadModeSystem;
  let dataStore: MockDataStore;
  let votingManager: MockVotingManager;
  let commentService: MockCommentService;
  let testSession: SessionStateModel;

  beforeEach(async () => {
    dataStore = new MockDataStore();
    votingManager = new MockVotingManager();
    commentService = new MockCommentService();
    tripleThreadSystem = new TripleThreadModeSystem(dataStore, votingManager, commentService);
    
    testSession = new SessionStateModel({
      id: 'test_session_123',
      subredditId: 'test_subreddit',
      phase: GamePhase.COMMENTING
    });
    
    testSession.addParticipant('user_123');
    testSession.addParticipant('user_456');
    testSession.addParticipant('user_789');
    
    await dataStore.setSession(testSession.id, testSession.toJSON());
  });

  describe('createTripleThreadSession', () => {
    const sampleTopics = [
      { title: 'Technology', description: 'Discuss latest tech trends', timeLimit: 300 },
      { title: 'Environment', description: 'Climate change solutions', timeLimit: 300 },
      { title: 'Culture', description: 'Modern cultural phenomena', timeLimit: 300 }
    ];

    it('should create triple thread session successfully', async () => {
      const result = await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
      
      expect(result.success).toBe(true);
      expect(result.data?.sessionId).toBe(testSession.id);
      expect(result.data?.microTopics).toHaveLength(3);
      expect(result.data?.isTripleThreadMode).toBe(true);
      expect(result.data?.currentTopicIndex).toBe(0);
      
      // Check topic IDs and order
      result.data?.microTopics.forEach((topic, index) => {
        expect(topic.order).toBe(index + 1);
        expect(topic.id).toMatch(/^topic_test_session_123_\d+$/);
      });
    });

    it('should reject creation with wrong number of topics', async () => {
      const wrongTopics = [
        { title: 'Topic 1', description: 'Description 1', timeLimit: 300 },
        { title: 'Topic 2', description: 'Description 2', timeLimit: 300 }
      ];

      const result = await tripleThreadSystem.createTripleThreadSession(testSession.id, wrongTopics);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('exactly 3 micro-topics');
    });

    it('should reject creation for non-existent session', async () => {
      const result = await tripleThreadSystem.createTripleThreadSession('non_existent', sampleTopics);
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });

    it('should initialize participant progress correctly', async () => {
      const result = await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
      
      expect(result.success).toBe(true);
      expect(result.data?.participantProgress).toBeDefined();
      
      // Should have empty progress for all participants initially
      const participantIds = Object.keys(result.data?.participantProgress || {});
      expect(participantIds).toHaveLength(0); // Progress is initialized when topics start
    });
  });

  describe('startNextTopic', () => {
    beforeEach(async () => {
      const sampleTopics = [
        { title: 'Technology', description: 'Discuss latest tech trends', timeLimit: 300 },
        { title: 'Environment', description: 'Climate change solutions', timeLimit: 300 },
        { title: 'Culture', description: 'Modern cultural phenomena', timeLimit: 300 }
      ];
      await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
    });

    it('should start first topic successfully', async () => {
      const result = await tripleThreadSystem.startNextTopic(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Technology');
      expect(result.data?.order).toBe(1);
    });

    it('should initialize participant progress when starting topic', async () => {
      await tripleThreadSystem.startNextTopic(testSession.id);
      
      const progressResult = await tripleThreadSystem.getAllTopicsProgress(testSession.id);
      expect(progressResult.success).toBe(true);
      
      const progress = progressResult.data!;
      expect(Object.keys(progress)).toHaveLength(3); // All participants
      
      // Each participant should have progress for the started topic
      Object.values(progress).forEach(userProgress => {
        expect(userProgress).toHaveLength(1);
        expect(userProgress[0].hasCommented).toBe(false);
        expect(userProgress[0].hasVoted).toBe(false);
      });
    });

    it('should reject starting topic for non-triple-thread session', async () => {
      const result = await tripleThreadSystem.startNextTopic('regular_session');
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not in Triple Thread Mode');
    });
  });

  describe('advanceToNextTopic', () => {
    beforeEach(async () => {
      const sampleTopics = [
        { title: 'Technology', description: 'Discuss latest tech trends', timeLimit: 300 },
        { title: 'Environment', description: 'Climate change solutions', timeLimit: 300 },
        { title: 'Culture', description: 'Modern cultural phenomena', timeLimit: 300 }
      ];
      await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
      await tripleThreadSystem.startNextTopic(testSession.id);
    });

    it('should advance to next topic successfully', async () => {
      const result = await tripleThreadSystem.advanceToNextTopic(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Environment');
      expect(result.data?.order).toBe(2);
    });

    it('should return null when all topics are completed', async () => {
      // Advance through all topics
      await tripleThreadSystem.advanceToNextTopic(testSession.id); // Topic 2
      await tripleThreadSystem.advanceToNextTopic(testSession.id); // Topic 3
      const result = await tripleThreadSystem.advanceToNextTopic(testSession.id); // No more topics
      
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
    });

    it('should set end time for previous topic', async () => {
      await tripleThreadSystem.advanceToNextTopic(testSession.id);
      
      // Check that first topic has end time
      const tripleThreadSession = await tripleThreadSystem['getTripleThreadSession'](testSession.id);
      const firstTopicId = tripleThreadSession?.microTopics[0].id;
      
      expect(tripleThreadSession?.topicEndTimes[firstTopicId!]).toBeDefined();
    });
  });

  describe('submitTopicComment', () => {
    let currentTopicId: string;

    beforeEach(async () => {
      const sampleTopics = [
        { title: 'Technology', description: 'Discuss latest tech trends', timeLimit: 300 },
        { title: 'Environment', description: 'Climate change solutions', timeLimit: 300 },
        { title: 'Culture', description: 'Modern cultural phenomena', timeLimit: 300 }
      ];
      await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
      const topicResult = await tripleThreadSystem.startNextTopic(testSession.id);
      currentTopicId = topicResult.data!.id;
    });

    it('should submit topic comment successfully', async () => {
      const result = await tripleThreadSystem.submitTopicComment(
        testSession.id,
        currentTopicId,
        'user_123',
        'This is my comment about technology trends'
      );
      
      expect(result.success).toBe(true);
      expect(result.data?.userId).toBe('user_123');
      expect(result.data?.content).toContain('[TOPIC:');
      expect(result.data?.content).toContain('technology trends');
    });

    it('should prevent duplicate comments on same topic', async () => {
      // First comment
      await tripleThreadSystem.submitTopicComment(
        testSession.id,
        currentTopicId,
        'user_123',
        'First comment'
      );

      // Second comment attempt
      const result = await tripleThreadSystem.submitTopicComment(
        testSession.id,
        currentTopicId,
        'user_123',
        'Second comment'
      );
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('already commented');
    });

    it('should reject comment for inactive topic', async () => {
      const inactiveTopicId = 'topic_inactive';
      
      const result = await tripleThreadSystem.submitTopicComment(
        testSession.id,
        inactiveTopicId,
        'user_123',
        'Comment for inactive topic'
      );
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not currently active');
    });

    it('should update participant progress after comment', async () => {
      await tripleThreadSystem.submitTopicComment(
        testSession.id,
        currentTopicId,
        'user_123',
        'Test comment'
      );

      const progressResult = await tripleThreadSystem.getParticipantProgress(testSession.id, 'user_123');
      expect(progressResult.success).toBe(true);
      
      const topicProgress = progressResult.data!.find(tp => tp.topicId === currentTopicId);
      expect(topicProgress?.hasCommented).toBe(true);
      expect(topicProgress?.commentId).toBeDefined();
    });
  });

  describe('getTopicComments', () => {
    let currentTopicId: string;

    beforeEach(async () => {
      const sampleTopics = [
        { title: 'Technology', description: 'Discuss latest tech trends', timeLimit: 300 }
      ];
      await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
      const topicResult = await tripleThreadSystem.startNextTopic(testSession.id);
      currentTopicId = topicResult.data!.id;
    });

    it('should return topic-specific comments', async () => {
      // Submit comments for the topic
      await tripleThreadSystem.submitTopicComment(testSession.id, currentTopicId, 'user_123', 'Tech comment 1');
      await tripleThreadSystem.submitTopicComment(testSession.id, currentTopicId, 'user_456', 'Tech comment 2');

      const result = await tripleThreadSystem.getTopicComments(testSession.id, currentTopicId);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      
      // Comments should have topic tags removed
      result.data!.forEach(comment => {
        expect(comment.content).not.toContain('[TOPIC:');
        expect(comment.content).toContain('Tech comment');
      });
    });

    it('should return empty array for topic with no comments', async () => {
      const result = await tripleThreadSystem.getTopicComments(testSession.id, currentTopicId);
      
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });
  });

  describe('getCurrentTopic', () => {
    it('should return null for non-triple-thread session', async () => {
      const result = await tripleThreadSystem.getCurrentTopic('regular_session');
      
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
    });

    it('should return current topic when active', async () => {
      const sampleTopics = [
        { title: 'Technology', description: 'Discuss latest tech trends', timeLimit: 300 }
      ];
      await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
      await tripleThreadSystem.startNextTopic(testSession.id);

      const result = await tripleThreadSystem.getCurrentTopic(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Technology');
    });

    it('should return null when all topics completed', async () => {
      const sampleTopics = [
        { title: 'Technology', description: 'Discuss latest tech trends', timeLimit: 300 }
      ];
      await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
      await tripleThreadSystem.startNextTopic(testSession.id);
      await tripleThreadSystem.advanceToNextTopic(testSession.id);

      const result = await tripleThreadSystem.getCurrentTopic(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
    });
  });

  describe('utility methods', () => {
    beforeEach(async () => {
      const sampleTopics = [
        { title: 'Technology', description: 'Discuss latest tech trends', timeLimit: 300 },
        { title: 'Environment', description: 'Climate change solutions', timeLimit: 300 }
      ];
      await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
    });

    it('should check if session is in triple thread mode', async () => {
      const isTripleThread = await tripleThreadSystem.isTripleThreadMode(testSession.id);
      expect(isTripleThread).toBe(true);

      const isNotTripleThread = await tripleThreadSystem.isTripleThreadMode('regular_session');
      expect(isNotTripleThread).toBe(false);
    });

    it('should get topic time remaining', async () => {
      const topicResult = await tripleThreadSystem.startNextTopic(testSession.id);
      const topicId = topicResult.data!.id;

      const timeResult = await tripleThreadSystem.getTopicTimeRemaining(testSession.id, topicId);
      
      expect(timeResult.success).toBe(true);
      expect(timeResult.data).toBeLessThanOrEqual(300);
      expect(timeResult.data).toBeGreaterThan(290); // Should be close to full time
    });

    it('should check if topic is expired', async () => {
      const topicResult = await tripleThreadSystem.startNextTopic(testSession.id);
      const topicId = topicResult.data!.id;

      const isExpired = await tripleThreadSystem.isTopicExpired(testSession.id, topicId);
      expect(isExpired).toBe(false);
    });

    it('should get completed topics', async () => {
      await tripleThreadSystem.startNextTopic(testSession.id);
      await tripleThreadSystem.advanceToNextTopic(testSession.id);

      const completedResult = await tripleThreadSystem.getCompletedTopics(testSession.id);
      
      expect(completedResult.success).toBe(true);
      expect(completedResult.data).toHaveLength(1);
      expect(completedResult.data![0].title).toBe('Technology');
    });
  });

  describe('getTopicLeaderboard', () => {
    let currentTopicId: string;

    beforeEach(async () => {
      const sampleTopics = [
        { title: 'Technology', description: 'Discuss latest tech trends', timeLimit: 300 }
      ];
      await tripleThreadSystem.createTripleThreadSession(testSession.id, sampleTopics);
      const topicResult = await tripleThreadSystem.startNextTopic(testSession.id);
      currentTopicId = topicResult.data!.id;

      // Submit some comments
      await tripleThreadSystem.submitTopicComment(testSession.id, currentTopicId, 'user_123', 'Great tech comment');
      await tripleThreadSystem.submitTopicComment(testSession.id, currentTopicId, 'user_456', 'Another tech comment');
    });

    it('should generate topic leaderboard', async () => {
      const result = await tripleThreadSystem.getTopicLeaderboard(testSession.id, currentTopicId);
      
      expect(result.success).toBe(true);
      expect(result.data?.topicId).toBe(currentTopicId);
      expect(result.data?.topicTitle).toBe('Technology');
      expect(result.data?.entries).toHaveLength(2);
      expect(result.data?.totalComments).toBe(2);
      expect(result.data?.winner).toBeDefined();
    });

    it('should handle topic with no comments', async () => {
      const sampleTopics = [
        { title: 'Empty Topic', description: 'No comments here', timeLimit: 300 }
      ];
      await tripleThreadSystem.createTripleThreadSession('empty_session', sampleTopics);
      await dataStore.setSession('empty_session', { participants: [] });
      
      const emptyTopicResult = await tripleThreadSystem.startNextTopic('empty_session');
      const emptyTopicId = emptyTopicResult.data!.id;

      const result = await tripleThreadSystem.getTopicLeaderboard('empty_session', emptyTopicId);
      
      expect(result.success).toBe(true);
      expect(result.data?.entries).toHaveLength(0);
      expect(result.data?.winner).toBeNull();
    });
  });
});