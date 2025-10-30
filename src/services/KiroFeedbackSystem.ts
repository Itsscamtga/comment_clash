import { KiroAIJudgeSystem, KiroFeedback, KiroVerdict } from './KiroAIJudgeSystem';
import { DataStore } from '../storage/DataStore';
import { GameError, ErrorCode } from '../errors/GameErrors';

export interface FeedbackDeliveryOptions {
  includeDetailedAnalysis: boolean;
  maxProcessingTime: number;
  wildCardEnabled: boolean;
}

export interface SessionFeedbackSummary {
  sessionId: string;
  participantCount: number;
  averageEloquence: number;
  topPerformer: {
    userId: string;
    score: number;
    verdict: string;
  };
  wildCardEvents: number;
  deliveryTime: number;
  feedback: KiroFeedback;
}

export class KiroFeedbackSystem {
  constructor(
    private kiroJudge: KiroAIJudgeSystem,
    private dataStore: DataStore
  ) {}

  async deliverSessionFeedback(
    sessionId: string,
    comments: Array<{
      id: string;
      text: string;
      userId: string;
      votes: number;
      submittedAt: Date;
    }>,
    sessionContext: {
      topic: string;
      gameMode: string;
      duration: number;
      startedAt: Date;
    },
    options: FeedbackDeliveryOptions = {
      includeDetailedAnalysis: true,
      maxProcessingTime: 60000,
      wildCardEnabled: true
    }
  ): Promise<SessionFeedbackSummary> {
    try {
      const startTime = Date.now();

      // Validate session and comments
      if (comments.length === 0) {
        throw new GameError(ErrorCode.NO_COMMENTS_TO_ANALYZE, 'No comments available for feedback');
      }

      // Generate Kiro feedback
      const feedback = await this.kiroJudge.deliverFeedback(sessionId, comments, sessionContext);

      // Check if delivery was within time limit
      const deliveryTime = Date.now() - startTime;
      if (deliveryTime > options.maxProcessingTime) {
        console.warn(`Feedback delivery took ${deliveryTime}ms, exceeding ${options.maxProcessingTime}ms limit`);
      }

      // Calculate session statistics
      const sessionStats = this.calculateSessionStatistics(comments, feedback);

      // Handle wild card events if enabled
      let wildCardEvents = 0;
      if (options.wildCardEnabled) {
        wildCardEvents = await this.processWildCardEvents(sessionId, feedback);
      }

      // Store feedback for future reference
      await this.storeFeedback(sessionId, feedback, sessionStats);

      // Update player statistics with Kiro scores
      await this.updatePlayerKiroStats(comments, feedback);

      const summary: SessionFeedbackSummary = {
        sessionId,
        participantCount: comments.length,
        averageEloquence: sessionStats.averageEloquence,
        topPerformer: sessionStats.topPerformer,
        wildCardEvents,
        deliveryTime,
        feedback
      };

      return summary;
    } catch (error) {
      if (error instanceof GameError) throw error;
      throw new GameError(ErrorCode.FEEDBACK_SYSTEM_ERROR, `Feedback system error: ${error}`);
    }
  }

  async getStoredFeedback(sessionId: string): Promise<KiroFeedback | null> {
    try {
      const feedbackData = await this.dataStore.get(`feedback:${sessionId}`);
      return feedbackData ? JSON.parse(feedbackData) : null;
    } catch (error) {
      throw new GameError(ErrorCode.FEEDBACK_RETRIEVAL_FAILED, `Failed to retrieve feedback: ${error}`);
    }
  }

  async generatePersonalizedFeedback(
    userId: string,
    sessionId: string,
    userComment: {
      id: string;
      text: string;
      votes: number;
    }
  ): Promise<{
    personalVerdict: string;
    improvementSuggestions: string[];
    strengthsIdentified: string[];
    kiroScore: number;
  }> {
    try {
      // Get session feedback
      const sessionFeedback = await this.getStoredFeedback(sessionId);
      if (!sessionFeedback) {
        throw new GameError(ErrorCode.SESSION_FEEDBACK_NOT_FOUND, 'Session feedback not available');
      }

      // Find user's comment in the feedback
      const userVerdict = sessionFeedback.topComments.find(v => v.commentId === userComment.id);

      // Generate personalized insights
      const personalizedInsights = await this.generatePersonalInsights(
        userComment,
        sessionFeedback,
        userVerdict
      );

      return personalizedInsights;
    } catch (error) {
      if (error instanceof GameError) throw error;
      throw new GameError(ErrorCode.PERSONALIZED_FEEDBACK_FAILED, `Personalized feedback failed: ${error}`);
    }
  }

  async getPlayerFeedbackHistory(
    userId: string,
    limit: number = 10
  ): Promise<Array<{
    sessionId: string;
    date: Date;
    kiroScore: number;
    verdict: string | null;
    improvements: string[];
  }>> {
    try {
      const historyKey = `player_feedback_history:${userId}`;
      const historyData = await this.dataStore.get(historyKey);
      
      if (!historyData) return [];

      const history = JSON.parse(historyData);
      return history.slice(0, limit);
    } catch (error) {
      throw new GameError(ErrorCode.FEEDBACK_HISTORY_FAILED, `Failed to get feedback history: ${error}`);
    }
  }

  async generateWittyResponse(
    commentText: string,
    context: {
      topic: string;
      gameMode: string;
      playerCount: number;
    }
  ): Promise<string> {
    try {
      const wittyResponses = [
        "Kiro's circuits are buzzing with appreciation!",
        "That comment just made my algorithms do a happy dance!",
        "I've analyzed millions of comments, and this one made me smile!",
        "My neural networks are impressed by your creativity!",
        "That's the kind of wit that makes AI jealous!",
        "Comment quality: *chef's kiss* from a digital chef!",
        "My humor detection algorithms are off the charts!",
        "That comment deserves a standing ovation from my servers!"
      ];

      // Add context-specific responses
      if (context.gameMode === 'chaosRound') {
        wittyResponses.push("Chaos never looked so eloquent!");
        wittyResponses.push("You've turned chaos into art!");
      }

      if (context.gameMode === 'tripleThread') {
        wittyResponses.push("Triple the topics, triple the brilliance!");
        wittyResponses.push("Multitasking mastery at its finest!");
      }

      // Select response based on comment characteristics
      const responseIndex = Math.floor(Math.random() * wittyResponses.length);
      return wittyResponses[responseIndex];
    } catch (error) {
      return "Kiro approves of this comment!"; // Fallback response
    }
  }

  private calculateSessionStatistics(
    comments: Array<{ id: string; text: string; userId: string; votes: number }>,
    feedback: KiroFeedback
  ): {
    averageEloquence: number;
    topPerformer: { userId: string; score: number; verdict: string };
    participationQuality: 'high' | 'medium' | 'low';
  } {
    // Calculate average eloquence from feedback
    const eloquenceScores = feedback.topComments.map(v => v.score);
    const averageEloquence = eloquenceScores.reduce((sum, score) => sum + score, 0) / eloquenceScores.length;

    // Find top performer
    const topComment = feedback.topComments[0]; // Already sorted by score
    const topCommentData = comments.find(c => c.id === topComment.commentId);
    
    const topPerformer = {
      userId: topCommentData?.userId || 'unknown',
      score: topComment.score,
      verdict: topComment.verdict
    };

    // Determine participation quality
    let participationQuality: 'high' | 'medium' | 'low' = 'medium';
    if (averageEloquence > 80) participationQuality = 'high';
    else if (averageEloquence < 50) participationQuality = 'low';

    return {
      averageEloquence,
      topPerformer,
      participationQuality
    };
  }

  private async processWildCardEvents(sessionId: string, feedback: KiroFeedback): Promise<number> {
    let wildCardCount = 0;

    for (const verdict of feedback.topComments) {
      if (verdict.wildCardTriggered) {
        // Trigger wild card event
        await this.kiroJudge.triggerWildCard(sessionId, {
          type: 'exceptional_creativity',
          commentId: verdict.commentId,
          metrics: { score: verdict.score }
        });
        wildCardCount++;
      }
    }

    return wildCardCount;
  }

  private async storeFeedback(
    sessionId: string,
    feedback: KiroFeedback,
    stats: any
  ): Promise<void> {
    try {
      const feedbackRecord = {
        ...feedback,
        statistics: stats,
        storedAt: new Date()
      };

      await this.dataStore.set(`feedback:${sessionId}`, JSON.stringify(feedbackRecord));
    } catch (error) {
      console.error(`Failed to store feedback for session ${sessionId}:`, error);
    }
  }

  private async updatePlayerKiroStats(
    comments: Array<{ id: string; userId: string; text: string; votes: number }>,
    feedback: KiroFeedback
  ): Promise<void> {
    try {
      for (const verdict of feedback.topComments) {
        const comment = comments.find(c => c.id === verdict.commentId);
        if (!comment) continue;

        // Update player's Kiro feedback history
        await this.updatePlayerFeedbackHistory(comment.userId, {
          sessionId: feedback.sessionId,
          date: feedback.deliveredAt,
          kiroScore: verdict.score,
          verdict: verdict.verdict,
          improvements: verdict.highlights
        });
      }
    } catch (error) {
      console.error('Failed to update player Kiro stats:', error);
    }
  }

  private async updatePlayerFeedbackHistory(
    userId: string,
    feedbackEntry: {
      sessionId: string;
      date: Date;
      kiroScore: number;
      verdict: string;
      improvements: string[];
    }
  ): Promise<void> {
    try {
      const historyKey = `player_feedback_history:${userId}`;
      const existingHistory = await this.dataStore.get(historyKey);
      
      let history = existingHistory ? JSON.parse(existingHistory) : [];
      history.unshift(feedbackEntry); // Add to beginning
      history = history.slice(0, 50); // Keep last 50 entries

      await this.dataStore.set(historyKey, JSON.stringify(history));
    } catch (error) {
      console.error(`Failed to update feedback history for user ${userId}:`, error);
    }
  }

  private async generatePersonalInsights(
    userComment: { id: string; text: string; votes: number },
    sessionFeedback: KiroFeedback,
    userVerdict?: KiroVerdict
  ): Promise<{
    personalVerdict: string;
    improvementSuggestions: string[];
    strengthsIdentified: string[];
    kiroScore: number;
  }> {
    const personalVerdict = userVerdict?.verdict || "A solid contribution to the conversation!";
    const kiroScore = userVerdict?.score || 50;

    const improvementSuggestions: string[] = [];
    const strengthsIdentified: string[] = [];

    // Generate suggestions based on performance
    if (kiroScore < 60) {
      improvementSuggestions.push("Try adding more creative elements to your comments");
      improvementSuggestions.push("Consider using humor or wordplay to enhance engagement");
    } else if (kiroScore < 80) {
      improvementSuggestions.push("Your comments are good! Try being more bold with your creativity");
      improvementSuggestions.push("Experiment with different writing styles");
    }

    // Identify strengths
    if (userVerdict?.highlights) {
      strengthsIdentified.push(...userVerdict.highlights);
    }

    if (userComment.votes > 3) {
      strengthsIdentified.push("Strong audience appeal");
    }

    return {
      personalVerdict,
      improvementSuggestions,
      strengthsIdentified,
      kiroScore
    };
  }
}