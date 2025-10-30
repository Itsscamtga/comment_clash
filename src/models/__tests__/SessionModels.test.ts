import { 
  SessionStateModel, 
  CommentSubmissionModel, 
  VoteRecordModel, 
  SessionValidation 
} from '../SessionModels.js';
import { GamePhase, CommentPower, ValidationError } from '../../types/index.js';

describe('SessionStateModel', () => {
  describe('constructor and validation', () => {
    it('should create a valid session with default values', () => {
      const session = new SessionStateModel({
        subredditId: 'test_subreddit'
      });

      expect(session.subredditId).toBe('test_subreddit');
      expect(session.phase).toBe(GamePhase.WAITING);
      expect(session.participants).toEqual([]);
      expect(session.isActive).toBe(true);
      expect(session.config.maxParticipants).toBe(20);
    });

    it('should throw validation error for missing subreddit ID', () => {
      expect(() => {
        new SessionStateModel({});
      }).toThrow(ValidationError);
    });

    it('should throw validation error for invalid config', () => {
      expect(() => {
        new SessionStateModel({
          subredditId: 'test',
          config: {
            maxParticipants: 1, // Too low
            commentTimeLimit: 300,
            votingTimeLimit: 180,
            chaosRoundProbability: 0.25,
            commentPowerProbability: 0.20
          }
        });
      }).toThrow(ValidationError);
    });
  });

  describe('participant management', () => {
    let session: SessionStateModel;

    beforeEach(() => {
      session = new SessionStateModel({
        subredditId: 'test_subreddit'
      });
    });

    it('should add participants successfully', () => {
      session.addParticipant('user1');
      expect(session.participants).toContain('user1');
    });

    it('should prevent duplicate participants', () => {
      session.addParticipant('user1');
      expect(() => {
        session.addParticipant('user1');
      }).toThrow(ValidationError);
    });

    it('should remove participants', () => {
      session.addParticipant('user1');
      session.removeParticipant('user1');
      expect(session.participants).not.toContain('user1');
    });
  });

  describe('phase management', () => {
    let session: SessionStateModel;

    beforeEach(() => {
      session = new SessionStateModel({
        subredditId: 'test_subreddit'
      });
    });

    it('should allow participants in WAITING phase', () => {
      expect(session.canAcceptParticipants()).toBe(true);
    });

    it('should allow comments in COMMENTING phase', () => {
      session.phase = GamePhase.COMMENTING;
      expect(session.canAcceptComments()).toBe(true);
    });

    it('should allow votes in VOTING phase', () => {
      session.phase = GamePhase.VOTING;
      expect(session.canAcceptVotes()).toBe(true);
    });
  });

  describe('serialization', () => {
    it('should serialize and deserialize correctly', () => {
      const original = new SessionStateModel({
        subredditId: 'test_subreddit'
      });

      const json = original.toJSON();
      const restored = SessionStateModel.fromJSON(json);

      expect(restored.subredditId).toBe(original.subredditId);
      expect(restored.phase).toBe(original.phase);
      expect(restored.createdAt.getTime()).toBe(original.createdAt.getTime());
    });
  });
});

describe('CommentSubmissionModel', () => {
  describe('constructor and validation', () => {
    it('should create a valid comment', () => {
      const comment = new CommentSubmissionModel({
        sessionId: 'session_123',
        userId: 'user_456',
        content: 'This is a test comment with enough characters'
      });

      expect(comment.sessionId).toBe('session_123');
      expect(comment.userId).toBe('user_456');
      expect(comment.content).toBe('This is a test comment with enough characters');
    });

    it('should throw validation error for empty content', () => {
      expect(() => {
        new CommentSubmissionModel({
          sessionId: 'session_123',
          userId: 'user_456',
          content: ''
        });
      }).toThrow(ValidationError);
    });

    it('should throw validation error for content too short', () => {
      expect(() => {
        new CommentSubmissionModel({
          sessionId: 'session_123',
          userId: 'user_456',
          content: 'short'
        });
      }).toThrow(ValidationError);
    });

    it('should throw validation error for content too long', () => {
      const longContent = 'a'.repeat(501);
      expect(() => {
        new CommentSubmissionModel({
          sessionId: 'session_123',
          userId: 'user_456',
          content: longContent
        });
      }).toThrow(ValidationError);
    });
  });

  describe('content analysis', () => {
    let comment: CommentSubmissionModel;

    beforeEach(() => {
      comment = new CommentSubmissionModel({
        sessionId: 'session_123',
        userId: 'user_456',
        content: 'This is a test comment with multiple words for testing'
      });
    });

    it('should count words correctly', () => {
      expect(comment.getWordCount()).toBe(10);
    });

    it('should count characters correctly', () => {
      expect(comment.getCharacterCount()).toBe(comment.content.length);
    });
  });

  describe('serialization', () => {
    it('should serialize and deserialize correctly', () => {
      const original = new CommentSubmissionModel({
        sessionId: 'session_123',
        userId: 'user_456',
        content: 'This is a test comment with enough characters',
        hasPower: true,
        powerType: CommentPower.DOUBLE_VOTES
      });

      const json = original.toJSON();
      const restored = CommentSubmissionModel.fromJSON(json);

      expect(restored.sessionId).toBe(original.sessionId);
      expect(restored.userId).toBe(original.userId);
      expect(restored.content).toBe(original.content);
      expect(restored.hasPower).toBe(original.hasPower);
      expect(restored.powerType).toBe(original.powerType);
    });
  });
});

describe('VoteRecordModel', () => {
  describe('constructor and validation', () => {
    it('should create a valid vote', () => {
      const vote = new VoteRecordModel({
        sessionId: 'session_123',
        voterId: 'voter_456',
        commentId: 'comment_789'
      });

      expect(vote.sessionId).toBe('session_123');
      expect(vote.voterId).toBe('voter_456');
      expect(vote.commentId).toBe('comment_789');
      expect(vote.isDoubleVote).toBe(false);
    });

    it('should throw validation error for missing required fields', () => {
      expect(() => {
        new VoteRecordModel({
          sessionId: '',
          voterId: 'voter_456',
          commentId: 'comment_789'
        });
      }).toThrow(ValidationError);
    });

    it('should prevent self-voting', () => {
      expect(() => {
        new VoteRecordModel({
          sessionId: 'session_123',
          voterId: 'user_456',
          commentId: 'user_456' // Same as voter
        });
      }).toThrow(ValidationError);
    });
  });

  describe('vote weight calculation', () => {
    it('should return weight 1 for normal vote', () => {
      const vote = new VoteRecordModel({
        sessionId: 'session_123',
        voterId: 'voter_456',
        commentId: 'comment_789',
        isDoubleVote: false
      });

      expect(vote.getVoteWeight()).toBe(1);
    });

    it('should return weight 2 for double vote', () => {
      const vote = new VoteRecordModel({
        sessionId: 'session_123',
        voterId: 'voter_456',
        commentId: 'comment_789',
        isDoubleVote: true
      });

      expect(vote.getVoteWeight()).toBe(2);
    });
  });
});

describe('SessionValidation', () => {
  describe('ID validation', () => {
    it('should validate session ID format', () => {
      expect(SessionValidation.isValidSessionId('session_1234567890_abcdefghi')).toBe(true);
      expect(SessionValidation.isValidSessionId('invalid_id')).toBe(false);
    });

    it('should validate comment ID format', () => {
      expect(SessionValidation.isValidCommentId('comment_1234567890_abcdefghi')).toBe(true);
      expect(SessionValidation.isValidCommentId('invalid_id')).toBe(false);
    });

    it('should validate vote ID format', () => {
      expect(SessionValidation.isValidVoteId('vote_1234567890_abcdefghi')).toBe(true);
      expect(SessionValidation.isValidVoteId('invalid_id')).toBe(false);
    });
  });
});