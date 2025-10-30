import { GameError, ErrorCode } from '../errors/GameErrors';

export interface CommentAnalysis {
  eloquenceScore: number;
  creativity: number;
  humor: number;
  relevance: number;
  overallQuality: number;
  linguisticMetrics: {
    vocabularyRichness: number;
    sentenceComplexity: number;
    rhetoricalDevices: string[];
  };
}

export interface KiroVerdict {
  commentId: string;
  verdict: string;
  highlights: string[];
  score: number;
  wildCardTriggered: boolean;
}

export interface KiroFeedback {
  sessionId: string;
  topComments: KiroVerdict[];
  generalObservations: string[];
  deliveredAt: Date;
  processingTime: number;
}

export class KiroAIJudgeSystem {
  private readonly API_ENDPOINT = 'https://api.kiro.ai/v1';
  private readonly API_KEY: string | undefined;
  private readonly FEEDBACK_TIMEOUT = 60000; // 60 seconds

  constructor(apiKey?: string) {
    this.API_KEY = apiKey;
  }

  async analyzeComment(commentText: string, context: {
    topic: string;
    sessionId: string;
    participantCount: number;
  }): Promise<CommentAnalysis> {
    try {
      const startTime = Date.now();
      
      const response = await this.makeAPICall('/analyze', {
        text: commentText,
        context: {
          topic: context.topic,
          sessionId: context.sessionId,
          participantCount: context.participantCount
        }
      });

      const processingTime = Date.now() - startTime;
      
      if (processingTime > this.FEEDBACK_TIMEOUT) {
        throw new GameError(ErrorCode.KIRO_TIMEOUT, 'Kiro analysis exceeded 60-second limit');
      }

      return this.parseAnalysisResponse(response);
    } catch (error) {
      if (error instanceof GameError) throw error;
      throw new GameError(ErrorCode.KIRO_ANALYSIS_FAILED, `Comment analysis failed: ${error}`);
    }
  }

  async generateVerdict(comments: Array<{
    id: string;
    text: string;
    analysis: CommentAnalysis;
    votes: number;
  }>, sessionContext: {
    topic: string;
    sessionId: string;
    gameMode: string;
  }): Promise<KiroVerdict[]> {
    try {
      const startTime = Date.now();

      // Sort comments by combined score (analysis + votes)
      const rankedComments = comments
        .map(comment => ({
          ...comment,
          combinedScore: (comment.analysis.overallQuality * 0.7) + (comment.votes * 0.3)
        }))
        .sort((a, b) => b.combinedScore - a.combinedScore)
        .slice(0, 3); // Top 3 comments

      const verdicts: KiroVerdict[] = [];

      for (const comment of rankedComments) {
        const verdict = await this.generateSingleVerdict(comment, sessionContext);
        verdicts.push(verdict);
      }

      const processingTime = Date.now() - startTime;
      
      if (processingTime > this.FEEDBACK_TIMEOUT) {
        throw new GameError(ErrorCode.KIRO_TIMEOUT, 'Verdict generation exceeded 60-second limit');
      }

      return verdicts;
    } catch (error) {
      if (error instanceof GameError) throw error;
      throw new GameError(ErrorCode.VERDICT_GENERATION_FAILED, `Verdict generation failed: ${error}`);
    }
  }

  async deliverFeedback(sessionId: string, comments: Array<{
    id: string;
    text: string;
    userId: string;
    votes: number;
  }>, sessionContext: {
    topic: string;
    gameMode: string;
    duration: number;
  }): Promise<KiroFeedback> {
    try {
      const startTime = Date.now();

      // Analyze all comments
      const analyzedComments = await Promise.all(
        comments.map(async (comment) => {
          const analysis = await this.analyzeComment(comment.text, {
            topic: sessionContext.topic,
            sessionId,
            participantCount: comments.length
          });
          return { ...comment, analysis };
        })
      );

      // Generate verdicts for top comments
      const verdicts = await this.generateVerdict(analyzedComments, {
        topic: sessionContext.topic,
        sessionId,
        gameMode: sessionContext.gameMode
      });

      // Generate general observations
      const observations = await this.generateObservations(analyzedComments, sessionContext);

      const processingTime = Date.now() - startTime;

      return {
        sessionId,
        topComments: verdicts,
        generalObservations: observations,
        deliveredAt: new Date(),
        processingTime
      };
    } catch (error) {
      if (error instanceof GameError) throw error;
      throw new GameError(ErrorCode.FEEDBACK_DELIVERY_FAILED, `Feedback delivery failed: ${error}`);
    }
  }

  async triggerWildCard(sessionId: string, trigger: {
    type: 'exceptional_creativity' | 'unanimous_favorite' | 'controversial_split';
    commentId: string;
    metrics: Record<string, number>;
  }): Promise<{
    triggered: boolean;
    effect: string;
    description: string;
  }> {
    try {
      const wildCardEffects = {
        exceptional_creativity: {
          effect: 'Double karma reward for all participants',
          description: 'Kiro was amazed by the creative brilliance displayed!'
        },
        unanimous_favorite: {
          effect: 'Bonus round with same topic',
          description: 'Such unanimous appreciation deserves an encore!'
        },
        controversial_split: {
          effect: 'Chaos event triggered for next round',
          description: 'The controversy has awakened the chaos spirits!'
        }
      };

      const effect = wildCardEffects[trigger.type];
      
      // Log wild card event
      await this.logWildCardEvent(sessionId, trigger, effect);

      return {
        triggered: true,
        ...effect
      };
    } catch (error) {
      throw new GameError(ErrorCode.WILD_CARD_FAILED, `Wild card trigger failed: ${error}`);
    }
  }

  private async makeAPICall(endpoint: string, data: any): Promise<any> {
    if (!this.API_KEY) {
      // Mock response for development
      return this.generateMockResponse(endpoint, data);
    }

    const response = await fetch(`${this.API_ENDPOINT}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.API_KEY}`
      },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      throw new Error(`API call failed: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  private parseAnalysisResponse(response: any): CommentAnalysis {
    return {
      eloquenceScore: response.eloquence_score || 0,
      creativity: response.creativity || 0,
      humor: response.humor || 0,
      relevance: response.relevance || 0,
      overallQuality: response.overall_quality || 0,
      linguisticMetrics: {
        vocabularyRichness: response.linguistic_metrics?.vocabulary_richness || 0,
        sentenceComplexity: response.linguistic_metrics?.sentence_complexity || 0,
        rhetoricalDevices: response.linguistic_metrics?.rhetorical_devices || []
      }
    };
  }

  private async generateSingleVerdict(comment: any, context: any): Promise<KiroVerdict> {
    const verdictTemplates = [
      "A masterpiece of wit and wisdom!",
      "This comment sparkles with creativity!",
      "Eloquence meets humor in perfect harmony!",
      "A delightfully unexpected take!",
      "This made Kiro's circuits tingle with joy!",
      "Pure comedic gold with a touch of genius!",
      "A comment that transcends the ordinary!",
      "Wit so sharp it could cut through logic!"
    ];

    const highlights = this.generateHighlights(comment.analysis);
    const wildCardTriggered = this.shouldTriggerWildCard(comment);

    return {
      commentId: comment.id,
      verdict: verdictTemplates[Math.floor(Math.random() * verdictTemplates.length)],
      highlights,
      score: comment.combinedScore,
      wildCardTriggered
    };
  }

  private generateHighlights(analysis: CommentAnalysis): string[] {
    const highlights: string[] = [];

    if (analysis.creativity > 80) {
      highlights.push("Exceptional creativity");
    }
    if (analysis.humor > 75) {
      highlights.push("Outstanding humor");
    }
    if (analysis.eloquenceScore > 85) {
      highlights.push("Masterful eloquence");
    }
    if (analysis.linguisticMetrics.rhetoricalDevices.length > 2) {
      highlights.push("Rich rhetorical devices");
    }

    return highlights;
  }

  private shouldTriggerWildCard(comment: any): boolean {
    // 5% chance for wild card trigger on exceptional comments
    return comment.analysis.overallQuality > 90 && Math.random() < 0.05;
  }

  private async generateObservations(comments: any[], context: any): Promise<string[]> {
    const observations: string[] = [];

    const avgEloquence = comments.reduce((sum, c) => sum + c.analysis.eloquenceScore, 0) / comments.length;
    const avgCreativity = comments.reduce((sum, c) => sum + c.analysis.creativity, 0) / comments.length;

    if (avgEloquence > 70) {
      observations.push("The overall eloquence level was impressively high!");
    }
    if (avgCreativity > 75) {
      observations.push("Creativity flourished in this session!");
    }
    if (comments.some(c => c.analysis.humor > 80)) {
      observations.push("Some genuinely hilarious moments emerged!");
    }

    return observations;
  }

  private async logWildCardEvent(sessionId: string, trigger: any, effect: any): Promise<void> {
    // Log to analytics/monitoring system
    console.log(`Wild Card Event - Session: ${sessionId}, Trigger: ${trigger.type}, Effect: ${effect.effect}`);
  }

  private generateMockResponse(endpoint: string, data: any): any {
    if (endpoint === '/analyze') {
      return {
        eloquence_score: Math.floor(Math.random() * 40) + 60, // 60-100
        creativity: Math.floor(Math.random() * 30) + 70, // 70-100
        humor: Math.floor(Math.random() * 50) + 50, // 50-100
        relevance: Math.floor(Math.random() * 20) + 80, // 80-100
        overall_quality: Math.floor(Math.random() * 30) + 70, // 70-100
        linguistic_metrics: {
          vocabulary_richness: Math.floor(Math.random() * 30) + 70,
          sentence_complexity: Math.floor(Math.random() * 40) + 60,
          rhetorical_devices: ['metaphor', 'alliteration'].slice(0, Math.floor(Math.random() * 3))
        }
      };
    }
    return {};
  }
}