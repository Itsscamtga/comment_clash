import { VoteRecord, CommentSubmission, LeaderboardEntry, GameResponse } from '../types/index.js';
export interface VotingManager {
    /**
     * Cast vote for a comment
     */
    castVote(sessionId: string, voterId: string, commentId: string, isDoubleVote?: boolean): Promise<GameResponse<VoteRecord>>;
    /**
     * Get all votes for a session
     */
    getSessionVotes(sessionId: string): Promise<GameResponse<VoteRecord[]>>;
    /**
     * Get vote count for a specific comment
     */
    getCommentVoteCount(commentId: string): Promise<GameResponse<number>>;
    /**
     * Check if user has already voted in session
     */
    hasUserVoted(sessionId: string, userId: string): Promise<GameResponse<boolean>>;
    /**
     * Calculate final scores for session
     */
    calculateScores(sessionId: string): Promise<GameResponse<LeaderboardEntry[]>>;
    /**
     * Determine session winner
     */
    determineWinner(sessionId: string): Promise<GameResponse<LeaderboardEntry>>;
    /**
     * Get real-time vote counts
     */
    getRealTimeVoteCounts(sessionId: string): Promise<GameResponse<Record<string, number>>>;
    /**
     * Validate vote eligibility
     */
    canVote(sessionId: string, voterId: string, commentId: string): Promise<GameResponse<boolean>>;
    /**
     * Handle tie-breaking logic
     */
    handleTieBreaker(sessionId: string, tiedComments: CommentSubmission[]): Promise<GameResponse<CommentSubmission>>;
}
