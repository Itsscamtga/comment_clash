import { KiroAIJudgeSystem, CommentAnalysis, KiroVerdict } from '../KiroAIJudgeSystem';
import { GameError } from '../../errors/GameErrors';

// Mock fetch for API calls
global.fetch = jest.fn();

describe('KiroAIJudgeSystem', () => {
  let kiroJudge: KiroAIJudgeSystem;

  beforeEach(() => {
    kiroJudge = new KiroAIJudgeSystem();
    jest.clearAllMocks();
  });

  describe('analyzeComment', () => {
    it('should analyze comment and return analysis', async () => {
      const mockResponse = {
        eloquence_score: 85,
        creativity: 90,
        humor: 75,
        relevance: 95,
        overall_quality: 88,
        linguistic_metrics: {
          vocabulary_richness: 80,
          sentence_complexity: 70,
          rhetorical_devices: ['metaphor', 'alliteration']
        }
      };

      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const analysis = await kiroJudge.analyzeComment('Test comment', {
        topic: 'Test topic',
        sessionId: 'session123',
        participantCount: 5
      });

      expect(analysis.eloquenceScore).toBe(85);
      expect(analysis.creativity).toBe(90);
      expect(analysis.linguisticMetrics.rhetoricalDevices).toEqual(['metaphor', 'alliteration']);
    });

    it('should use mock response when no API key', async () => {
      const analysis = await kiroJudge.analyzeComment('Test comment', {
        topic: 'Test topic',
        sessionId: 'session123',
        participantCount: 5
      });

      expect(analysis.eloquenceScore).toBeGreaterThanOrEqual(60);
      expect(analysis.eloquenceScore).toBeLessThanOrEqual(100);
      expect(analysis.overallQuality).toBeGreaterThanOrEqual(70);
    });

    it('should handle API errors', async () => {
      (fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error'
      });

      await expect(kiroJudge.analyzeComment('Test comment', {
        topic: 'Test topic',
        sessionId: 'session123',
        participantCount: 5
      })).rejects.toThrow(GameError);
    });
  });

  describe('generateVerdict', () => {
    it('should generate verdicts for top comments', async () => {
      const comments = [
        {
          id: 'comment1',
          text: 'Great comment',
          analysis: {
            eloquenceScore: 85,
            creativity: 90,
            humor: 75,
            relevance: 95,
            overallQuality: 88,
            linguisticMetrics: {
              vocabularyRichness: 80,
              sentenceComplexity: 70,
              rhetoricalDevices: ['metaphor']
            }
          },
          votes: 5
        },
        {
          id: 'comment2',
          text: 'Good comment',
          analysis: {
            eloquenceScore: 70,
            creativity: 75,
            humor: 80,
            relevance: 85,
            overallQuality: 77,
            linguisticMetrics: {
              vocabularyRichness: 70,
              sentenceComplexity: 60,
              rhetoricalDevices: []
            }
          },
          votes: 3
        }
      ];

      const verdicts = await kiroJudge.generateVerdict(comments, {
        topic: 'Test topic',
        sessionId: 'session123',
        gameMode: 'regular'
      });

      expect(verdicts).toHaveLength(2);
      expect(verdicts[0].commentId).toBe('comment1');
      expect(verdicts[0].verdict).toBeDefined();
      expect(verdicts[0].score).toBeGreaterThan(verdicts[1].score);
    });
  });

  describe('deliverFeedback', () => {
    it('should deliver comprehensive feedback', async () => {
      const comments = [
        {
          id: 'comment1',
          text: 'Test comment 1',
          userId: 'user1',
          votes: 5
        },
        {
          id: 'comment2',
          text: 'Test comment 2',
          userId: 'user2',
          votes: 3
        }
      ];

      const feedback = await kiroJudge.deliverFeedback('session123', comments, {
        topic: 'Test topic',
        gameMode: 'regular',
        duration: 300
      });

      expect(feedback.sessionId).toBe('session123');
      expect(feedback.topComments).toBeDefined();
      expect(feedback.generalObservations).toBeDefined();
      expect(feedback.deliveredAt).toBeInstanceOf(Date);
      expect(feedback.processingTime).toBeGreaterThan(0);
    });

    it('should handle empty comments', async () => {
      await expect(kiroJudge.deliverFeedback('session123', [], {
        topic: 'Test topic',
        gameMode: 'regular',
        duration: 300
      })).rejects.toThrow(GameError);
    });
  });

  describe('triggerWildCard', () => {
    it('should trigger wild card events', async () => {
      const result = await kiroJudge.triggerWildCard('session123', {
        type: 'exceptional_creativity',
        commentId: 'comment1',
        metrics: { creativity: 95 }
      });

      expect(result.triggered).toBe(true);
      expect(result.effect).toBeDefined();
      expect(result.description).toBeDefined();
    });

    it('should handle different wild card types', async () => {
      const types = ['exceptional_creativity', 'unanimous_favorite', 'controversial_split'] as const;
      
      for (const type of types) {
        const result = await kiroJudge.triggerWildCard('session123', {
          type,
          commentId: 'comment1',
          metrics: {}
        });

        expect(result.triggered).toBe(true);
        expect(result.effect).toBeDefined();
      }
    });
  });
});