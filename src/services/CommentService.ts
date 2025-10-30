import { 
  CommentSubmission, 
  GameResponse, 
  CommentPower,
  ValidationError,
  SessionError,
  SessionNotFoundError,
  CommentingClosedError,
  DuplicateCommentError
} from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
import { CommentSubmissionModel, SessionStateModel } from '../models/SessionModels.js';
import { ErrorHandler } from '../errors/GameErrors.js';

export interface CommentSubmissionRequest {
  sessionId: string;
  userId: string;
  content: string;
  powerType?: CommentPower;
}

export interface CommentRetrievalOptions {
  sortBy?: 'timestamp' | 'length' | 'random';
  includeMetadata?: boolean;
  filterByUser?: string;
}

export class CommentService {
  private dataStore: DataStore;

  constructor(dataStore: DataStore) {
    this.dataStore = dataStore;
  }

  async submitComment(request: CommentSubmissionRequest): Promise<GameResponse<CommentSubmission>> {
    try {
      // Validate session exists and is in correct phase
      const sessionValidation = await this.validateSessionForComment(request.sessionId, request.userId);
      if (!sessionValidation.success) {
        return sessionValidation;
      }

      // Check for duplicate comments
      const duplicateCheck = await this.checkDuplicateComment(request.sessionId, request.userId);
      if (!duplicateCheck.success) {
        return duplicateCheck;
      }

      // Validate comment content
      const contentValidation = this.validateCommentContent(request.content);
      if (!contentValidation.success) {
        return contentValidation;
      }

      // Determine if comment gets a power (20% chance)
      const hasPower = Math.random() < 0.20;
      const powerType = hasPower ? this.assignRandomPower() : undefined;

      // Create comment with timestamp and validation
      const comment = new CommentSubmissionModel({
        sessionId: request.sessionId,
        userId: request.userId,
        content: request.content.trim(),
        hasPower,
        powerType
      });

      // Store comment with atomic operation
      await this.storeComment(comment);

      // Update session comment count
      await this.updateSessionCommentCount(request.sessionId);

      return {
        success: true,
        data: comment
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

  async getComments(sessionId: string, options: CommentRetrievalOptions = {}): Promise<GameResponse<CommentSubmission[]>> {
    try {
      const sessionData = await this.dataStore.getSession(sessionId);
      if (!sessionData) {
        throw new SessionNotFoundError(sessionId);
      }

      const commentsData = await this.dataStore.getComments(sessionId);
      let comments = Object.values(commentsData).map(
        (commentData: any) => CommentSubmissionModel.fromJSON(commentData)
      );

      // Apply filtering
      if (options.filterByUser) {
        comments = comments.filter(comment => comment.userId === options.filterByUser);
      }

      // Apply sorting
      switch (options.sortBy) {
        case 'timestamp':
          comments.sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
          break;
        case 'length':
          comments.sort((a, b) => b.content.length - a.content.length);
          break;
        case 'random':
          comments = this.shuffleArray(comments);
          break;
        default:
          comments.sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
      }

      return {
        success: true,
        data: comments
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

  async getCommentById(sessionId: string, commentId: string): Promise<GameResponse<CommentSubmission>> {
    try {
      const commentData = await this.dataStore.getComment(sessionId, commentId);
      if (!commentData) {
        throw new SessionError(`Comment ${commentId} not found in session ${sessionId}`);
      }

      const comment = CommentSubmissionModel.fromJSON(commentData);
      return {
        success: true,
        data: comment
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

  async getUserComment(sessionId: string, userId: string): Promise<GameResponse<CommentSubmission | null>> {
    try {
      const commentsData = await this.dataStore.getComments(sessionId);
      const userComment = Object.values(commentsData).find(
        (comment: any) => comment.userId === userId
      );

      if (!userComment) {
        return {
          success: true,
          data: null
        };
      }

      const comment = CommentSubmissionModel.fromJSON(userComment);
      return {
        success: true,
        data: comment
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

  async getCommentStatistics(sessionId: string): Promise<GameResponse<any>> {
    try {
      const commentsData = await this.dataStore.getComments(sessionId);
      const comments = Object.values(commentsData).map(
        (commentData: any) => CommentSubmissionModel.fromJSON(commentData)
      );

      const stats = {
        totalComments: comments.length,
        averageLength: comments.reduce((sum, c) => sum + c.content.length, 0) / comments.length || 0,
        averageWordCount: comments.reduce((sum, c) => sum + c.getWordCount(), 0) / comments.length || 0,
        commentsWithPowers: comments.filter(c => c.hasPower).length,
        powerDistribution: this.calculatePowerDistribution(comments),
        submissionTimes: comments.map(c => c.submittedAt),
        longestComment: comments.reduce((longest, current) => 
          current.content.length > longest.content.length ? current : longest, 
          comments[0] || null
        ),
        shortestComment: comments.reduce((shortest, current) => 
          current.content.length < shortest.content.length ? current : shortest, 
          comments[0] || null
        )
      };

      return {
        success: true,
        data: stats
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

  private async validateSessionForComment(sessionId: string, userId: string): Promise<GameResponse<boolean>> {
    const sessionData = await this.dataStore.getSession(sessionId);
    if (!sessionData) {
      throw new SessionNotFoundError(sessionId);
    }

    const session = SessionStateModel.fromJSON(sessionData);
    
    if (!session.canAcceptComments()) {
      throw new CommentingClosedError(sessionId);
    }

    if (!session.participants.includes(userId)) {
      throw new SessionError(`User ${userId} is not a participant in session ${sessionId}`);
    }

    return {
      success: true,
      data: true
    };
  }

  private async checkDuplicateComment(sessionId: string, userId: string): Promise<GameResponse<boolean>> {
    const existingComment = await this.getUserComment(sessionId, userId);
    if (existingComment.success && existingComment.data) {
      throw new DuplicateCommentError(userId, sessionId);
    }

    return {
      success: true,
      data: true
    };
  }

  private validateCommentContent(content: string): GameResponse<boolean> {
    try {
      if (!content || content.trim().length === 0) {
        throw new ValidationError('Comment content cannot be empty');
      }

      const trimmedContent = content.trim();

      if (trimmedContent.length < 10) {
        throw new ValidationError('Comment must be at least 10 characters long');
      }

      if (trimmedContent.length > 500) {
        throw new ValidationError('Comment cannot exceed 500 characters');
      }

      // Enhanced content validation
      const wordCount = trimmedContent.split(/\s+/).length;
      if (wordCount < 3) {
        throw new ValidationError('Comment must contain at least 3 words');
      }

      if (wordCount > 100) {
        throw new ValidationError('Comment cannot exceed 100 words');
      }

      // Check for spam patterns
      if (this.isSpamContent(trimmedContent)) {
        throw new ValidationError('Comment appears to be spam');
      }

      // Check for inappropriate content
      if (this.hasInappropriateContent(trimmedContent)) {
        throw new ValidationError('Comment contains inappropriate content');
      }

      return {
        success: true,
        data: true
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

  private isSpamContent(content: string): boolean {
    const spamPatterns = [
      /(.)\1{4,}/i, // Repeated characters
      /^[A-Z\s!]{20,}$/, // All caps
      /\b(spam|bot|fake)\b/i,
      /(.{1,10})\1{3,}/i, // Repeated phrases
      /^[^a-zA-Z]*$/ // No letters (only symbols/numbers)
    ];

    return spamPatterns.some(pattern => pattern.test(content));
  }

  private hasInappropriateContent(content: string): boolean {
    const inappropriatePatterns = [
      /\b(fuck|shit|damn|asshole|bitch)\b/i,
      /\b(hate|kill|die|stupid|idiot)\s+(you|them|him|her)\b/i,
      /\b(racist|sexist|homophobic)\b/i
    ];

    return inappropriatePatterns.some(pattern => pattern.test(content));
  }

  private assignRandomPower(): CommentPower {
    const powers = Object.values(CommentPower);
    const randomIndex = Math.floor(Math.random() * powers.length);
    return powers[randomIndex];
  }

  private async storeComment(comment: CommentSubmissionModel): Promise<void> {
    // Store comment atomically
    await this.dataStore.addComment(comment.sessionId, comment.id, comment.toJSON());
    
    // Update comment timestamp index for quick retrieval
    const timestamp = comment.submittedAt.getTime();
    await this.dataStore.addToLeaderboard(
      `comments_by_time:${comment.sessionId}`, 
      comment.id, 
      timestamp
    );
  }

  private async updateSessionCommentCount(sessionId: string): Promise<void> {
    const key = `comment_count:${sessionId}`;
    await this.dataStore.increment(key);
  }

  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  private calculatePowerDistribution(comments: CommentSubmissionModel[]): Record<string, number> {
    const distribution: Record<string, number> = {};
    
    comments.forEach(comment => {
      if (comment.hasPower && comment.powerType) {
        distribution[comment.powerType] = (distribution[comment.powerType] || 0) + 1;
      }
    });

    return distribution;
  }

  // Utility method for enforcing one comment per user
  async enforceOneCommentPerUser(sessionId: string): Promise<GameResponse<boolean>> {
    try {
      const commentsData = await this.dataStore.getComments(sessionId);
      const userComments: Record<string, number> = {};
      
      // Count comments per user
      Object.values(commentsData).forEach((comment: any) => {
        userComments[comment.userId] = (userComments[comment.userId] || 0) + 1;
      });

      // Check for violations
      const violations = Object.entries(userComments).filter(([_, count]) => count > 1);
      
      if (violations.length > 0) {
        // Log violations for monitoring
        console.warn(`Multiple comments detected in session ${sessionId}:`, violations);
        
        // Could implement cleanup logic here if needed
        return {
          success: false,
          error: `Multiple comments detected for users: ${violations.map(([userId]) => userId).join(', ')}`,
          code: 'MULTIPLE_COMMENTS_VIOLATION'
        };
      }

      return {
        success: true,
        data: true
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