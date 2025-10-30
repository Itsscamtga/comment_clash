import { SessionState, GameConfig, GamePhase, CommentSubmission, VoteRecord } from '../types/index.js';
export declare class SessionStateModel implements SessionState {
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
    constructor(data: Partial<SessionState>);
    private generateSessionId;
    private calculateExpiry;
    static getDefaultConfig(): GameConfig;
    validate(): void;
    private validateConfig;
    canAcceptParticipants(): boolean;
    canAcceptComments(): boolean;
    canAcceptVotes(): boolean;
    isExpired(): boolean;
    addParticipant(userId: string): void;
    removeParticipant(userId: string): void;
    toJSON(): any;
    static fromJSON(data: any): SessionStateModel;
}
export declare class CommentSubmissionModel implements CommentSubmission {
    id: string;
    sessionId: string;
    userId: string;
    content: string;
    submittedAt: Date;
    hasPower?: boolean;
    powerType?: any;
    constructor(data: Partial<CommentSubmission>);
    private generateCommentId;
    validate(): void;
    getWordCount(): number;
    getCharacterCount(): number;
    toJSON(): any;
    static fromJSON(data: any): CommentSubmissionModel;
}
export declare class VoteRecordModel implements VoteRecord {
    id: string;
    sessionId: string;
    voterId: string;
    commentId: string;
    votedAt: Date;
    isDoubleVote?: boolean;
    constructor(data: Partial<VoteRecord>);
    private generateVoteId;
    validate(): void;
    getVoteWeight(): number;
    toJSON(): any;
    static fromJSON(data: any): VoteRecordModel;
}
export declare class SessionValidation {
    static validateSessionConfig(config: GameConfig): void;
    static validateCommentContent(content: string): void;
    static isValidSessionId(sessionId: string): boolean;
    static isValidCommentId(commentId: string): boolean;
    static isValidVoteId(voteId: string): boolean;
}
