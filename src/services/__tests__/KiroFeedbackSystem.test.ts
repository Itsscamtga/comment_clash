import { KiroFeedbackSystem } from '../KiroFeedbackSystem';
import { KiroAIJudgeSystem } from '../KiroAIJudgeSystem';
import { DataStore } from '../../storage/DataStore';
import { GameError } from '../../errors/GameErrors';

// Mock dependencies
jest.mock('../KiroAIJudgeSystem');
jest.mock('../../storage/DataStore');

const MockKiroAIJudgeSystem = KiroAIJudgeSystem as jest.MockedClass<typeof KiroAIJudgeSystem>;
const MockDataStore = DataStore as jest.MockedClass<typeof DataStore>;

describe('KiroFeedbackSystem', () => {
  let feedbackSystem: KiroFeedbackSystem;
  let mockKiroJudge: jest.Mocked<KiroAIJudgeSystem>;
  let mockDataStore: jest.Mocked<DataStore>;

  beforeEach(() => {
    mockKiroJudge = new MockKiroAIJudgeSystem() as jest.Mocked<KiroAIJudgeSystem>;
    mockDataStore = new MockDataStore() as jest.Mocked<DataStore>;
    feedbackSystem = new KiroFeedbackSystem(mockKiroJudge, mockDataStore);
  });

  describe('deliverSessionFeedback', () => {
    const mockComments = [
      {
        id: 'comment1',
        text: 'Great comment',
        userId: 'user1',
        votes: 5,
        submittedAt: new Date()
      },
      {
        id: 'comment2',
        text: 'Good comment',
        userId: 'user2',
        votes: 3,
        submittedAt: new Date()
      }
    ];

    const mockSessionContext = {
      topic: 'Test topic',
      gameMode: 'regular',
      duration: 300,
      startedAt: new Date()
    };

    it('should deliver session feedback successfully', async () => {
      const mockFeedback = {
        sessionId: 'session123',
        topComments: [
          {
            commentId: 'comment1',
            verdict: 'Excellent!',
            highlights: ['creativity'],
            score: 85,
            wildCardTriggered: false
          }
        ],
        generalObservations: ['High quality session'],
        deliveredAt: new Date(),
        processingTime: 1500
      };

      mockKiroJudge.deliverFeedback.mockResolvedValue(mockFeedback);
      mockDataStore.set.mockResolvedValue();

      const summary = await feedbackSystem.deliverSessionFeedback(
        'session123',
        mockComments,
        mockSessionContext
      );

      expect(summary.sessionId).toBe('session123');
      expect(summary.participantCount).toBe(2);
      expect(summary.feedback).toEqual(mockFeedback);
      expect(mockDataStore.set).toHaveBeenCalled();
    });

    it('should handle empty comments', async () => {
      await expect(feedbackSystem.deliverSessionFeedback(
        'session123',
        [],
        mockSessionContext
      )).rejects.toThrow(GameError);
    });

    it('should process wild card events when enabled', async () => {
      const mockFeedback = {
        sessionId: 'session123',
        topComments: [
          {
            commentId: 'comment1',
            verdict: 'Excellent!',
            highlights: ['creativity'],
            score: 85,
            wildCardTriggered: true
          }
        ],
        generalObservations: [],
        deliveredAt: new Date(),
        processingTime: 1500
      };

      mockKiroJudge.deliverFeedback.mockResolvedValue(mockFeedback);
      mockKiroJudge.triggerWildCard.mockResolvedValue({
        triggered: true,
        effect: 'Double karma',
        description: 'Amazing creativity!'
      });
      mockDataStore.set.mockResolvedValue();

      const summary = await feedbackSystem.deliverSessionFeedback(
        'session123',
        mockComments,
        mockSessionContext,
        { includeDetailedAnalysis: true, maxProcessingTime: 60000, wildCardEnabled: true }
      );

      expect(summary.wildCardEvents).toBe(1);
      expect(mockKiroJudge.triggerWildCard).toHaveBeenCalled();
    });
  });

  describe('getStoredFeedback', () => {
    it('should retrieve stored feedback', async () => {
      const mockFeedback = {
        sessionId: 'session123',
        topComments: [],
        generalObservations: [],
        deliveredAt: new Date(),
        processingTime: 1000
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockFeedback));

      const feedback = await feedbackSystem.getStoredFeedback('session123');
      expect(feedback).toEqual(mockFeedback);
    });

    it('should return null for non-existent feedback', async () => {
      mockDataStore.get.mockResolvedValue(null);

      const feedback = await feedbackSystem.getStoredFeedback('session123');
      expect(feedback).toBeNull();
    });
  });

  describe('generatePersonalizedFeedback', () => {
    it('should generate personalized feedback for user', async () => {
      const mockSessionFeedback = {
        sessionId: 'session123',
        topComments: [
          {
            commentId: 'comment1',
            verdict: 'Great work!',
            highlights: ['creativity', 'humor'],
            score: 85,
            wildCardTriggered: false
          }
        ],
        generalObservations: [],
        deliveredAt: new Date(),
        processingTime: 1000
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockSessionFeedback));

      const personalizedFeedback = await feedbackSystem.generatePersonalizedFeedback(
        'user1',
        'session123',
        {
          id: 'comment1',
          text: 'Test comment',
          votes: 5
        }
      );

      expect(personalizedFeedback.personalVerdict).toBe('Great work!');
      expect(personalizedFeedback.strengthsIdentified).toContain('creativity');
      expect(personalizedFeedback.kiroScore).toBe(85);
    });

    it('should handle missing session feedback', async () => {
      mockDataStore.get.mockResolvedValue(null);

      await expect(feedbackSystem.generatePersonalizedFeedback(
        'user1',
        'session123',
        { id: 'comment1', text: 'Test', votes: 1 }
      )).rejects.toThrow(GameError);
    });
  });

  describe('generateWittyResponse', () => {
    it('should generate witty responses', async () => {
      const response = await feedbackSystem.generateWittyResponse('Great comment!', {
        topic: 'Test',
        gameMode: 'regular',
        playerCount: 5
      });

      expect(typeof response).toBe('string');
      expect(response.length).toBeGreaterThan(0);
    });

    it('should generate context-specific responses for chaos mode', async () => {
      const response = await feedbackSystem.generateWittyResponse('Chaotic comment!', {
        topic: 'Test',
        gameMode: 'chaosRound',
        playerCount: 5
      });

      expect(typeof response).toBe('string');
    });
  });

  describe('getPlayerFeedbackHistory', () => {
    it('should return player feedback history', async () => {
      const mockHistory = [
        {
          sessionId: 'session1',
          date: new Date(),
          kiroScore: 85,
          verdict: 'Great!',
          improvements: ['creativity']
        }
      ];

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockHistory));

      const history = await feedbackSystem.getPlayerFeedbackHistory('user1', 10);
      expect(history).toEqual(mockHistory);
    });

    it('should return empty array for new player', async () => {
      mockDataStore.get.mockResolvedValue(null);

      const history = await feedbackSystem.getPlayerFeedbackHistory('user1', 10);
      expect(history).toEqual([]);
    });
  });
});