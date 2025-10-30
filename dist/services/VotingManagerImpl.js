import { GamePhase, SessionError, SessionNotFoundError, VotingError, DuplicateVoteError, VotingClosedError } from '../types/index.js';
import { VoteRecordModel, SessionStateModel, CommentSubmissionModel } from '../models/SessionModels.js';
import { LeaderboardEntryModel, ScoringUtils } from '../models/PlayerModels.js';
import { ErrorHandler } from '../errors/GameErrors.js';
export class VotingManagerImpl {
    dataStore;
    constructor(dataStore) {
        this.dataStore = dataStore;
    }
    async castVote(sessionId, voterId, commentId, isDoubleVote = false) {
        try {
            // Validate session and voting eligibility
            const validationResult = await this.validateVoteEligibility(sessionId, voterId, commentId);
            if (!validationResult.success) {
                return validationResult;
            }
            // Check for duplicate votes
            const duplicateCheck = await this.hasUserVoted(sessionId, voterId);
            if (duplicateCheck.success && duplicateCheck.data) {
                throw new DuplicateVoteError(voterId, sessionId);
            }
            // Create vote record
            const vote = new VoteRecordModel({
                sessionId,
                voterId,
                commentId,
                isDoubleVote
            });
            // Store vote atomically
            await this.storeVote(vote);
            // Update real-time vote counts
            await this.updateVoteCount(sessionId, commentId, vote.getVoteWeight());
            return {
                success: true,
                data: vote
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getSessionVotes(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const votesData = await this.dataStore.getVotes(sessionId);
            const votes = Object.values(votesData).map((voteData) => VoteRecordModel.fromJSON(voteData));
            // Sort by vote time
            votes.sort((a, b) => a.votedAt.getTime() - b.votedAt.getTime());
            return {
                success: true,
                data: votes
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getCommentVoteCount(commentId) {
        try {
            // Get vote count from cache/counter
            const count = await this.dataStore.get(`vote_count:${commentId}`);
            const voteCount = count ? parseInt(count) : 0;
            return {
                success: true,
                data: voteCount
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async hasUserVoted(sessionId, userId) {
        try {
            const votesData = await this.dataStore.getVotes(sessionId);
            const userVote = Object.values(votesData).find((vote) => vote.voterId === userId);
            return {
                success: true,
                data: !!userVote
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async calculateScores(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            // Get all comments and votes
            const commentsData = await this.dataStore.getComments(sessionId);
            const votesData = await this.dataStore.getVotes(sessionId);
            const comments = Object.values(commentsData).map((commentData) => CommentSubmissionModel.fromJSON(commentData));
            const votes = Object.values(votesData).map((voteData) => VoteRecordModel.fromJSON(voteData));
            // Calculate vote counts per comment
            const voteCountsByComment = {};
            votes.forEach(vote => {
                const weight = vote.getVoteWeight();
                voteCountsByComment[vote.commentId] = (voteCountsByComment[vote.commentId] || 0) + weight;
            });
            // Create leaderboard entries
            const entries = [];
            for (const comment of comments) {
                const voteCount = voteCountsByComment[comment.id] || 0;
                const eloquenceScore = ScoringUtils.calculateEloquenceScore(comment.content);
                const finalScore = ScoringUtils.calculateFinalScore(voteCount, eloquenceScore);
                const entry = new LeaderboardEntryModel({
                    userId: comment.userId,
                    username: comment.userId, // Would be resolved from user service in real implementation
                    score: finalScore,
                    rank: 1, // Will be calculated later
                    eloquenceScore
                });
                entries.push(entry);
            }
            // Calculate rankings
            const rankedEntries = ScoringUtils.calculateRankings(entries);
            return {
                success: true,
                data: rankedEntries
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async determineWinner(sessionId) {
        try {
            const scoresResult = await this.calculateScores(sessionId);
            if (!scoresResult.success || !scoresResult.data) {
                return {
                    success: false,
                    error: scoresResult.error || 'Failed to calculate scores',
                    code: scoresResult.code
                };
            }
            const winner = ScoringUtils.determineWinner(scoresResult.data);
            if (!winner) {
                throw new VotingError('No winner could be determined');
            }
            return {
                success: true,
                data: winner
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getRealTimeVoteCounts(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            // Get all comments for the session
            const commentsData = await this.dataStore.getComments(sessionId);
            const commentIds = Object.keys(commentsData);
            const voteCounts = {};
            // Get vote count for each comment
            for (const commentId of commentIds) {
                const countResult = await this.getCommentVoteCount(commentId);
                if (countResult.success) {
                    voteCounts[commentId] = countResult.data || 0;
                }
            }
            return {
                success: true,
                data: voteCounts
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async canVote(sessionId, voterId, commentId) {
        try {
            // Check if session exists and is in voting phase
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                return {
                    success: true,
                    data: false
                };
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (!session.canAcceptVotes()) {
                return {
                    success: true,
                    data: false
                };
            }
            // Check if voter is a participant
            if (!session.participants.includes(voterId)) {
                return {
                    success: true,
                    data: false
                };
            }
            // Check if comment exists
            const commentData = await this.dataStore.getComment(sessionId, commentId);
            if (!commentData) {
                return {
                    success: true,
                    data: false
                };
            }
            const comment = CommentSubmissionModel.fromJSON(commentData);
            // Prevent self-voting
            if (comment.userId === voterId) {
                return {
                    success: true,
                    data: false
                };
            }
            // Check if user has already voted
            const hasVotedResult = await this.hasUserVoted(sessionId, voterId);
            if (hasVotedResult.success && hasVotedResult.data) {
                return {
                    success: true,
                    data: false
                };
            }
            return {
                success: true,
                data: true
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async handleTieBreaker(sessionId, tiedComments) {
        try {
            if (tiedComments.length === 0) {
                throw new VotingError('No comments provided for tie-breaking');
            }
            if (tiedComments.length === 1) {
                return {
                    success: true,
                    data: tiedComments[0]
                };
            }
            // Tie-breaking criteria in order of priority:
            // 1. Highest eloquence score
            // 2. Earliest submission time
            // 3. Random selection
            let winner = tiedComments[0];
            let highestEloquence = ScoringUtils.calculateEloquenceScore(winner.content);
            for (let i = 1; i < tiedComments.length; i++) {
                const comment = tiedComments[i];
                const eloquence = ScoringUtils.calculateEloquenceScore(comment.content);
                if (eloquence > highestEloquence) {
                    winner = comment;
                    highestEloquence = eloquence;
                }
                else if (eloquence === highestEloquence) {
                    // If eloquence scores are tied, choose earlier submission
                    if (comment.submittedAt < winner.submittedAt) {
                        winner = comment;
                    }
                    else if (comment.submittedAt.getTime() === winner.submittedAt.getTime()) {
                        // If submission times are identical, random selection
                        if (Math.random() < 0.5) {
                            winner = comment;
                        }
                    }
                }
            }
            return {
                success: true,
                data: winner
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    // Private helper methods
    async validateVoteEligibility(sessionId, voterId, commentId) {
        const sessionData = await this.dataStore.getSession(sessionId);
        if (!sessionData) {
            throw new SessionNotFoundError(sessionId);
        }
        const session = SessionStateModel.fromJSON(sessionData);
        if (!session.canAcceptVotes()) {
            throw new VotingClosedError(sessionId);
        }
        // Check if voter is a participant
        if (!session.participants.includes(voterId)) {
            throw new VotingError(`User ${voterId} is not a participant in session ${sessionId}`);
        }
        // Check if comment exists
        const commentData = await this.dataStore.getComment(sessionId, commentId);
        if (!commentData) {
            throw new VotingError(`Comment ${commentId} not found in session ${sessionId}`);
        }
        const comment = CommentSubmissionModel.fromJSON(commentData);
        // Prevent self-voting
        if (comment.userId === voterId) {
            throw new VotingError('Users cannot vote for their own comments');
        }
        return {
            success: true,
            data: true
        };
    }
    async storeVote(vote) {
        // Store vote record
        await this.dataStore.addVote(vote.sessionId, vote.id, vote.toJSON());
        // Update voter tracking to prevent duplicates
        await this.dataStore.setWithExpiry(`voted:${vote.sessionId}:${vote.voterId}`, 'true', 3600 // 1 hour expiry
        );
    }
    async updateVoteCount(sessionId, commentId, weight) {
        // Update comment-specific vote count
        const countKey = `vote_count:${commentId}`;
        for (let i = 0; i < weight; i++) {
            await this.dataStore.increment(countKey);
        }
        // Update session-wide vote tracking
        await this.dataStore.increment(`total_votes:${sessionId}`);
    }
    // Utility methods for voting period management
    async startVotingPeriod(sessionId, durationSeconds) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (session.phase !== GamePhase.COMMENTING) {
                throw new SessionError(`Cannot start voting from phase ${session.phase}`);
            }
            // Transition to voting phase
            session.phase = GamePhase.VOTING;
            await this.dataStore.setSession(sessionId, session.toJSON());
            // Set voting period expiry
            const expiryKey = `voting_expires:${sessionId}`;
            await this.dataStore.setWithExpiry(expiryKey, 'true', durationSeconds);
            return {
                success: true,
                data: true
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async closeVotingPeriod(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (session.phase !== GamePhase.VOTING) {
                throw new SessionError(`Cannot close voting from phase ${session.phase}`);
            }
            // Transition to results phase
            session.phase = GamePhase.RESULTS;
            await this.dataStore.setSession(sessionId, session.toJSON());
            return {
                success: true,
                data: true
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async isVotingPeriodActive(sessionId) {
        try {
            const expiryKey = `voting_expires:${sessionId}`;
            const isActive = await this.dataStore.exists(expiryKey);
            return {
                success: true,
                data: isActive
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
}
