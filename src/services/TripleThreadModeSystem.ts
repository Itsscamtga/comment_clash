import { 
  GameResponse, 
  SessionState,
  CommentSubmission,
  LeaderboardEntry,
  ValidationError,
  SessionError,
  SessionNotFoundError
} from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
import { SessionStateModel, CommentSubmissionModel } from '../models/SessionModels.js';
import { LeaderboardEntryModel, ScoringUtils } from '../models/PlayerModels.js';
import { VotingManagerImpl } from './VotingManagerImpl.js';
import { CommentService } from './CommentService.js';
import { ErrorHandler } from '../errors/GameErrors.js';

export interface MicroTopic {
  id: string;
  title: string;
  description: string;
  timeLimit: number; // in seconds
  order: number; // 1, 2, or 3
}

export interface TripleThreadSession {
  sessionId: string;
  microTopics: MicroTopic[];
  currentTopicIndex: number;
  topicStartTimes: Record<string, Date>;
  topicEndTimes: Record<string, Date>;
  participantProgress: Record<string, TopicParticipation[]>;
  isTripleThreadMode: boolean;
}

export interface TopicParticipation {
  topicId: string;
  hasCommented: boolean;
  hasVoted: boolean;
  commentId?: string;
  voteCount: number;
  score: number;
}

export interface TopicLeaderboard {
  topicId: string;
  topicTitle: string;
  entries: LeaderboardEntry[];
  winner: LeaderboardEntry | null;
  totalParticipants: number;
  totalComments: number;
  totalVotes: number;
}

export interface CombinedResults {
  overallWinner: LeaderboardEntry | null;
  topicLeaderboards: TopicLeaderboard[];
  combinedLeaderboard: LeaderboardEntry[];
  participationStats: Record<string, {
    topicsParticipated: number;
    totalScore: number;
    averageScore: number;
    bestTopicPerformance: string;
  }>;
}

export class TripleThreadModeSystem {
  private dataStore: DataStore;
  private votingManager: VotingManagerImpl;
  private commentService: CommentService;

  constructor(dataStore: DataStore, votingManager: VotingManagerImpl, commentService: CommentService) {
    this.dataStore = dataStore;
    this.votingManager = votingManager;
    this.commentService = commentService;
  }

  async createTripleThreadSession(
    sessionId: string, 
    microTopics: Omit<MicroTopic, 'id' | 'order'>[]
  ): Promise<GameResponse<TripleThreadSession>> {
    try {
      if (microTopics.length !== 3) {
        throw new ValidationError('Triple Thread Mode requires exactly 3 micro-topics');
      }

      const sessionData = await this.dataStore.getSession(sessionId);
      if (!sessionData) {
        throw new SessionNotFoundError(sessionId);
      }

      // Generate micro-topics with IDs and order
      const processedTopics: MicroTopic[] = microTopics.map((topic, index) => ({
        id: `topic_${sessionId}_${index + 1}`,
        title: topic.title,
        description: topic.description,
        timeLimit: topic.timeLimit,
        order: index + 1
      }));

      const tripleThreadSession: TripleThreadSession = {
        sessionId,
        microTopics: processedTopics,
        currentTopicIndex: 0,
        topicStartTimes: {},
        topicEndTimes: {},
        participantProgress: {},
        isTripleThreadMode: true
      };

      // Store triple thread session data
      await this.storeTripleThreadSession(tripleThreadSession);

      // Mark main session as triple thread mode
      const session = SessionStateModel.fromJSON(sessionData);
      await this.dataStore.setSession(sessionId, {
        ...session.toJSON(),
        isTripleThreadMode: true
      });

      return {
        success: true,
        data: tripleThreadSession
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async startNextTopic(sessionId: string): Promise<GameResponse<MicroTopic>> {
    try {
      const tripleThreadSession = await this.getTripleThreadSession(sessionId);
      if (!tripleThreadSession) {
        throw new SessionError(`Session ${sessionId} is not in Triple Thread Mode`);
      }

      const currentIndex = tripleThreadSession.currentTopicIndex;
      if (currentIndex >= tripleThreadSession.microTopics.length) {
        throw new SessionError('All topics have been completed');
      }

      const currentTopic = tripleThreadSession.microTopics[currentIndex];
      
      // End previous topic if exists
      if (currentIndex > 0) {
        const previousTopic = tripleThreadSession.microTopics[currentIndex - 1];
        tripleThreadSession.topicEndTimes[previousTopic.id] = new Date();
      }

      // Start current topic
      tripleThreadSession.topicStartTimes[currentTopic.id] = new Date();
      tripleThreadSession.currentTopicIndex = currentIndex;

      // Initialize participant progress for this topic
      const sessionData = await this.dataStore.getSession(sessionId);
      const session = SessionStateModel.fromJSON(sessionData);
      
      for (const participantId of session.participants) {
        if (!tripleThreadSession.participantProgress[participantId]) {
          tripleThreadSession.participantProgress[participantId] = [];
        }
        
        tripleThreadSession.participantProgress[participantId].push({
          topicId: currentTopic.id,
          hasCommented: false,
          hasVoted: false,
          voteCount: 0,
          score: 0
        });
      }

      await this.storeTripleThreadSession(tripleThreadSession);

      return {
        success: true,
        data: currentTopic
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async advanceToNextTopic(sessionId: string): Promise<GameResponse<MicroTopic | null>> {
    try {
      const tripleThreadSession = await this.getTripleThreadSession(sessionId);
      if (!tripleThreadSession) {
        throw new SessionError(`Session ${sessionId} is not in Triple Thread Mode`);
      }

      // End current topic
      const currentTopic = tripleThreadSession.microTopics[tripleThreadSession.currentTopicIndex];
      tripleThreadSession.topicEndTimes[currentTopic.id] = new Date();

      // Calculate scores for current topic
      await this.calculateTopicScores(sessionId, currentTopic.id);

      // Move to next topic
      tripleThreadSession.currentTopicIndex++;

      if (tripleThreadSession.currentTopicIndex >= tripleThreadSession.microTopics.length) {
        // All topics completed
        await this.storeTripleThreadSession(tripleThreadSession);
        return {
          success: true,
          data: null
        };
      }

      // Start next topic
      const nextTopicResult = await this.startNextTopic(sessionId);
      return nextTopicResult;
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }  
async submitTopicComment(
    sessionId: string, 
    topicId: string, 
    userId: string, 
    content: string
  ): Promise<GameResponse<CommentSubmission>> {
    try {
      const tripleThreadSession = await this.getTripleThreadSession(sessionId);
      if (!tripleThreadSession) {
        throw new SessionError(`Session ${sessionId} is not in Triple Thread Mode`);
      }

      // Validate topic is current
      const currentTopic = tripleThreadSession.microTopics[tripleThreadSession.currentTopicIndex];
      if (currentTopic.id !== topicId) {
        throw new SessionError(`Topic ${topicId} is not currently active`);
      }

      // Check if user already commented on this topic
      const userProgress = tripleThreadSession.participantProgress[userId];
      const topicProgress = userProgress?.find(tp => tp.topicId === topicId);
      
      if (topicProgress?.hasCommented) {
        throw new ValidationError(`User ${userId} has already commented on topic ${topicId}`);
      }

      // Submit comment with topic tagging
      const commentResult = await this.commentService.submitComment({
        sessionId,
        userId,
        content: `[TOPIC:${topicId}] ${content}`
      });

      if (!commentResult.success) {
        return commentResult;
      }

      // Update participant progress
      if (topicProgress) {
        topicProgress.hasCommented = true;
        topicProgress.commentId = commentResult.data!.id;
      }

      await this.storeTripleThreadSession(tripleThreadSession);

      return commentResult;
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async getTopicComments(sessionId: string, topicId: string): Promise<GameResponse<CommentSubmission[]>> {
    try {
      const allCommentsResult = await this.commentService.getComments(sessionId);
      if (!allCommentsResult.success) {
        return allCommentsResult;
      }

      // Filter comments for specific topic
      const topicComments = allCommentsResult.data!.filter(comment => 
        comment.content.startsWith(`[TOPIC:${topicId}]`)
      );

      // Remove topic tags from content for display
      const cleanedComments = topicComments.map(comment => ({
        ...comment,
        content: comment.content.replace(`[TOPIC:${topicId}] `, '')
      }));

      return {
        success: true,
        data: cleanedComments
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async getCurrentTopic(sessionId: string): Promise<GameResponse<MicroTopic | null>> {
    try {
      const tripleThreadSession = await this.getTripleThreadSession(sessionId);
      if (!tripleThreadSession) {
        return {
          success: true,
          data: null
        };
      }

      if (tripleThreadSession.currentTopicIndex >= tripleThreadSession.microTopics.length) {
        return {
          success: true,
          data: null
        };
      }

      const currentTopic = tripleThreadSession.microTopics[tripleThreadSession.currentTopicIndex];
      return {
        success: true,
        data: currentTopic
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async getTopicLeaderboard(sessionId: string, topicId: string): Promise<GameResponse<TopicLeaderboard>> {
    try {
      const topicCommentsResult = await this.getTopicComments(sessionId, topicId);
      if (!topicCommentsResult.success) {
        return topicCommentsResult;
      }

      const topicComments = topicCommentsResult.data!;
      
      // Get votes for topic comments
      const allVotesResult = await this.votingManager.getSessionVotes(sessionId);
      if (!allVotesResult.success) {
        return allVotesResult;
      }

      const topicVotes = allVotesResult.data!.filter(vote => 
        topicComments.some(comment => comment.id === vote.commentId)
      );

      // Calculate scores for topic
      const scoresResult = await this.votingManager.calculateScores(sessionId);
      if (!scoresResult.success) {
        return scoresResult;
      }

      // Filter scores for topic participants
      const topicScores = scoresResult.data!.filter(entry => 
        topicComments.some(comment => comment.userId === entry.userId)
      );

      // Find topic winner
      const winner = ScoringUtils.determineWinner(topicScores);

      const tripleThreadSession = await this.getTripleThreadSession(sessionId);
      const topic = tripleThreadSession?.microTopics.find(t => t.id === topicId);

      const leaderboard: TopicLeaderboard = {
        topicId,
        topicTitle: topic?.title || 'Unknown Topic',
        entries: topicScores,
        winner,
        totalParticipants: topicComments.length,
        totalComments: topicComments.length,
        totalVotes: topicVotes.length
      };

      return {
        success: true,
        data: leaderboard
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async isTripleThreadMode(sessionId: string): Promise<boolean> {
    const tripleThreadSession = await this.getTripleThreadSession(sessionId);
    return tripleThreadSession !== null;
  }

  async getParticipantProgress(sessionId: string, userId: string): Promise<GameResponse<TopicParticipation[]>> {
    try {
      const tripleThreadSession = await this.getTripleThreadSession(sessionId);
      if (!tripleThreadSession) {
        throw new SessionError(`Session ${sessionId} is not in Triple Thread Mode`);
      }

      const progress = tripleThreadSession.participantProgress[userId] || [];
      return {
        success: true,
        data: progress
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async getAllTopicsProgress(sessionId: string): Promise<GameResponse<Record<string, TopicParticipation[]>>> {
    try {
      const tripleThreadSession = await this.getTripleThreadSession(sessionId);
      if (!tripleThreadSession) {
        throw new SessionError(`Session ${sessionId} is not in Triple Thread Mode`);
      }

      return {
        success: true,
        data: tripleThreadSession.participantProgress
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  } 
 // Private helper methods

  private async getTripleThreadSession(sessionId: string): Promise<TripleThreadSession | null> {
    const data = await this.dataStore.get(`triple_thread:${sessionId}`);
    return data ? JSON.parse(data) : null;
  }

  private async storeTripleThreadSession(session: TripleThreadSession): Promise<void> {
    await this.dataStore.setWithExpiry(
      `triple_thread:${session.sessionId}`, 
      JSON.stringify(session), 
      7200 // 2 hours
    );
  }

  private async calculateTopicScores(sessionId: string, topicId: string): Promise<void> {
    const tripleThreadSession = await this.getTripleThreadSession(sessionId);
    if (!tripleThreadSession) return;

    const topicCommentsResult = await this.getTopicComments(sessionId, topicId);
    if (!topicCommentsResult.success) return;

    const topicComments = topicCommentsResult.data!;
    
    // Get votes for topic comments
    const allVotesResult = await this.votingManager.getSessionVotes(sessionId);
    if (!allVotesResult.success) return;

    const topicVotes = allVotesResult.data!.filter(vote => 
      topicComments.some(comment => comment.id === vote.commentId)
    );

    // Update participant progress with scores
    for (const comment of topicComments) {
      const commentVotes = topicVotes.filter(vote => vote.commentId === comment.id);
      const voteCount = commentVotes.reduce((sum, vote) => sum + (vote.isDoubleVote ? 2 : 1), 0);
      const eloquenceScore = ScoringUtils.calculateEloquenceScore(comment.content);
      const finalScore = ScoringUtils.calculateFinalScore(voteCount, eloquenceScore);

      const userProgress = tripleThreadSession.participantProgress[comment.userId];
      const topicProgress = userProgress?.find(tp => tp.topicId === topicId);
      
      if (topicProgress) {
        topicProgress.voteCount = voteCount;
        topicProgress.score = finalScore;
      }
    }

    await this.storeTripleThreadSession(tripleThreadSession);
  }

  // Utility methods for topic management

  async getTopicTimeRemaining(sessionId: string, topicId: string): Promise<GameResponse<number>> {
    try {
      const tripleThreadSession = await this.getTripleThreadSession(sessionId);
      if (!tripleThreadSession) {
        throw new SessionError(`Session ${sessionId} is not in Triple Thread Mode`);
      }

      const topic = tripleThreadSession.microTopics.find(t => t.id === topicId);
      if (!topic) {
        throw new ValidationError(`Topic ${topicId} not found`);
      }

      const startTime = tripleThreadSession.topicStartTimes[topicId];
      if (!startTime) {
        return {
          success: true,
          data: topic.timeLimit
        };
      }

      const elapsed = (Date.now() - new Date(startTime).getTime()) / 1000;
      const remaining = Math.max(0, topic.timeLimit - elapsed);

      return {
        success: true,
        data: Math.round(remaining)
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }

  async isTopicExpired(sessionId: string, topicId: string): Promise<boolean> {
    const timeRemainingResult = await this.getTopicTimeRemaining(sessionId, topicId);
    return timeRemainingResult.success && timeRemainingResult.data! <= 0;
  }

  async getCompletedTopics(sessionId: string): Promise<GameResponse<MicroTopic[]>> {
    try {
      const tripleThreadSession = await this.getTripleThreadSession(sessionId);
      if (!tripleThreadSession) {
        return {
          success: true,
          data: []
        };
      }

      const completedTopics = tripleThreadSession.microTopics.filter(topic => 
        tripleThreadSession.topicEndTimes[topic.id] !== undefined
      );

      return {
        success: true,
        data: completedTopics
      };
    } catch (error) {
      const gameError = ErrorHandler.handle(error);
      return {
        success: false,
        error: gameError.message,
        code: gameError.code
      };
    }
  }
}