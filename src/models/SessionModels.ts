import { 
  SessionState, 
  GameConfig, 
  GamePhase, 
  CommentSubmission, 
  VoteRecord,
  ValidationError 
} from '../types/index.js';

export class SessionStateModel implements SessionState {
  id: string;
  subredditId: string;
  phase: GamePhase;
  participants: string[];
  comments: CommentSubmission[];
  votes: VoteRecord[];
  config: GameConfig;
  createdAt: Date;
  expiresAt: Date;
  isActive: boolean;

  constructor(data: Partial<SessionState>) {
    this.id = data.id || this.generateSessionId();
    this.subredditId = data.subredditId || '';
    this.phase = data.phase || GamePhase.WAITING;
    this.participants = data.participants || [];
    this.comments = data.comments || [];
    this.votes = data.votes || [];
    this.config = data.config || SessionStateModel.getDefaultConfig();
    this.createdAt = data.createdAt || new Date();
    this.expiresAt = data.expiresAt || this.calculateExpiry();
    this.isActive = data.isActive ?? true;

    this.validate();
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private calculateExpiry(): Date {
    const totalTime = this.config.commentTimeLimit + this.config.votingTimeLimit + 300; // 5 min buffer
    return new Date(Date.now() + totalTime * 1000);
  }

  static getDefaultConfig(): GameConfig {
    return {
      maxParticipants: 20,
      commentTimeLimit: 300, // 5 minutes
      votingTimeLimit: 180,  // 3 minutes
      chaosRoundProbability: 0.25,
      commentPowerProbability: 0.20
    };
  }

  validate(): void {
    if (!this.id) {
      throw new ValidationError('Session ID is required');
    }

    if (!this.subredditId) {
      throw new ValidationError('Subreddit ID is required');
    }

    if (!Object.values(GamePhase).includes(this.phase)) {
      throw new ValidationError('Invalid game phase');
    }

    this.validateConfig();
  }

  private validateConfig(): void {
    if (this.config.maxParticipants < 2) {
      throw new ValidationError('Maximum participants must be at least 2');
    }

    if (this.config.maxParticipants > 100) {
      throw new ValidationError('Maximum participants cannot exceed 100');
    }

    if (this.config.commentTimeLimit < 60) {
      throw new ValidationError('Comment time limit must be at least 60 seconds');
    }

    if (this.config.commentTimeLimit > 1800) {
      throw new ValidationError('Comment time limit cannot exceed 30 minutes');
    }

    if (this.config.votingTimeLimit < 30) {
      throw new ValidationError('Voting time limit must be at least 30 seconds');
    }

    if (this.config.votingTimeLimit > 900) {
      throw new ValidationError('Voting time limit cannot exceed 15 minutes');
    }

    if (this.config.chaosRoundProbability < 0 || this.config.chaosRoundProbability > 1) {
      throw new ValidationError('Chaos round probability must be between 0 and 1');
    }

    if (this.config.commentPowerProbability < 0 || this.config.commentPowerProbability > 1) {
      throw new ValidationError('Comment power probability must be between 0 and 1');
    }
  }

  canAcceptParticipants(): boolean {
    return this.phase === GamePhase.WAITING && 
           this.participants.length < this.config.maxParticipants &&
           this.isActive;
  }

  canAcceptComments(): boolean {
    return this.phase === GamePhase.COMMENTING && this.isActive;
  }

  canAcceptVotes(): boolean {
    return this.phase === GamePhase.VOTING && this.isActive;
  }

  isExpired(): boolean {
    return Date.now() > this.expiresAt.getTime();
  }

  addParticipant(userId: string): void {
    if (!this.canAcceptParticipants()) {
      throw new ValidationError('Session cannot accept new participants');
    }

    if (this.participants.includes(userId)) {
      throw new ValidationError('User is already a participant');
    }

    this.participants.push(userId);
  }

  removeParticipant(userId: string): void {
    const index = this.participants.indexOf(userId);
    if (index > -1) {
      this.participants.splice(index, 1);
    }
  }

  toJSON(): any {
    return {
      id: this.id,
      subredditId: this.subredditId,
      phase: this.phase,
      participants: this.participants,
      comments: this.comments,
      votes: this.votes,
      config: this.config,
      createdAt: this.createdAt.toISOString(),
      expiresAt: this.expiresAt.toISOString(),
      isActive: this.isActive
    };
  }

  static fromJSON(data: any): SessionStateModel {
    return new SessionStateModel({
      ...data,
      createdAt: new Date(data.createdAt),
      expiresAt: new Date(data.expiresAt)
    });
  }
}

export class CommentSubmissionModel implements CommentSubmission {
  id: string;
  sessionId: string;
  userId: string;
  content: string;
  submittedAt: Date;
  hasPower?: boolean;
  powerType?: any;

  constructor(data: Partial<CommentSubmission>) {
    this.id = data.id || this.generateCommentId();
    this.sessionId = data.sessionId || '';
    this.userId = data.userId || '';
    this.content = data.content || '';
    this.submittedAt = data.submittedAt || new Date();
    this.hasPower = data.hasPower;
    this.powerType = data.powerType;

    this.validate();
  }

  private generateCommentId(): string {
    return `comment_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  validate(): void {
    if (!this.sessionId) {
      throw new ValidationError('Session ID is required');
    }

    if (!this.userId) {
      throw new ValidationError('User ID is required');
    }

    if (!this.content || this.content.trim().length === 0) {
      throw new ValidationError('Comment content cannot be empty');
    }

    if (this.content.length > 500) {
      throw new ValidationError('Comment cannot exceed 500 characters');
    }

    if (this.content.length < 10) {
      throw new ValidationError('Comment must be at least 10 characters');
    }

    // Check for inappropriate content patterns
    const inappropriatePatterns = [
      /spam/i,
      /\b(fuck|shit|damn)\b/i // Basic profanity filter
    ];

    for (const pattern of inappropriatePatterns) {
      if (pattern.test(this.content)) {
        throw new ValidationError('Comment contains inappropriate content');
      }
    }
  }

  getWordCount(): number {
    return this.content.trim().split(/\s+/).length;
  }

  getCharacterCount(): number {
    return this.content.length;
  }

  toJSON(): any {
    return {
      id: this.id,
      sessionId: this.sessionId,
      userId: this.userId,
      content: this.content,
      submittedAt: this.submittedAt.toISOString(),
      hasPower: this.hasPower,
      powerType: this.powerType
    };
  }

  static fromJSON(data: any): CommentSubmissionModel {
    return new CommentSubmissionModel({
      ...data,
      submittedAt: new Date(data.submittedAt)
    });
  }
}

export class VoteRecordModel implements VoteRecord {
  id: string;
  sessionId: string;
  voterId: string;
  commentId: string;
  votedAt: Date;
  isDoubleVote?: boolean;

  constructor(data: Partial<VoteRecord>) {
    this.id = data.id || this.generateVoteId();
    this.sessionId = data.sessionId || '';
    this.voterId = data.voterId || '';
    this.commentId = data.commentId || '';
    this.votedAt = data.votedAt || new Date();
    this.isDoubleVote = data.isDoubleVote || false;

    this.validate();
  }

  private generateVoteId(): string {
    return `vote_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  validate(): void {
    if (!this.sessionId) {
      throw new ValidationError('Session ID is required');
    }

    if (!this.voterId) {
      throw new ValidationError('Voter ID is required');
    }

    if (!this.commentId) {
      throw new ValidationError('Comment ID is required');
    }

    if (this.voterId === this.commentId) {
      throw new ValidationError('Users cannot vote for their own comments');
    }
  }

  getVoteWeight(): number {
    return this.isDoubleVote ? 2 : 1;
  }

  toJSON(): any {
    return {
      id: this.id,
      sessionId: this.sessionId,
      voterId: this.voterId,
      commentId: this.commentId,
      votedAt: this.votedAt.toISOString(),
      isDoubleVote: this.isDoubleVote
    };
  }

  static fromJSON(data: any): VoteRecordModel {
    return new VoteRecordModel({
      ...data,
      votedAt: new Date(data.votedAt)
    });
  }
}

// Validation utility functions
export class SessionValidation {
  static validateSessionConfig(config: GameConfig): void {
    const model = new SessionStateModel({ config });
    // Validation happens in constructor
  }

  static validateCommentContent(content: string): void {
    const model = new CommentSubmissionModel({ 
      content,
      sessionId: 'temp',
      userId: 'temp'
    });
    // Validation happens in constructor
  }

  static isValidSessionId(sessionId: string): boolean {
    return /^session_\d+_[a-z0-9]{9}$/.test(sessionId);
  }

  static isValidCommentId(commentId: string): boolean {
    return /^comment_\d+_[a-z0-9]{9}$/.test(commentId);
  }

  static isValidVoteId(voteId: string): boolean {
    return /^vote_\d+_[a-z0-9]{9}$/.test(voteId);
  }
}