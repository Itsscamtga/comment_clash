import { ValidationError } from '../types/index.js';
import { VoteRecordModel } from '../models/SessionModels.js';
import { LeaderboardEntryModel, ScoringUtils } from '../models/PlayerModels.js';
import { ErrorHandler } from '../errors/GameErrors.js';
export class ScoreCalculationEngine {
    customWeights;
    defaultWeights = {
        voteWeight: 10,
        eloquenceWeight: 0.5,
        timingWeight: 0.2,
        powerWeight: 5
    };
    constructor(customWeights) {
        this.customWeights = customWeights;
        if (customWeights) {
            this.defaultWeights = { ...this.defaultWeights, ...customWeights };
        }
    }
    async calculateSessionScores(comments, votes, options = {}) {
        try {
            if (comments.length === 0) {
                return {
                    success: true,
                    data: []
                };
            }
            const weights = options.customWeights || this.defaultWeights;
            const entries = [];
            // Calculate scores for each comment
            for (const comment of comments) {
                const detailedScore = await this.calculateDetailedScore(comment, votes, options, weights);
                const entry = new LeaderboardEntryModel({
                    userId: comment.userId,
                    username: comment.userId, // Would be resolved from user service
                    score: detailedScore.finalScore,
                    rank: 1, // Will be calculated later
                    eloquenceScore: detailedScore.eloquenceBonus / weights.eloquenceWeight
                });
                entries.push(entry);
            }
            // Calculate rankings with tie-breaking
            const rankedEntries = this.calculateRankingsWithTieBreaking(entries, comments);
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
    async calculateDetailedScore(comment, votes, options, weights) {
        const commentVotes = votes.filter(vote => vote.commentId === comment.id);
        // Base score from votes
        const totalVotes = commentVotes.reduce((sum, vote) => {
            const voteModel = new VoteRecordModel(vote);
            return sum + voteModel.getVoteWeight();
        }, 0);
        const doubleVotes = commentVotes.filter(vote => vote.isDoubleVote).length;
        const baseScore = totalVotes * weights.voteWeight;
        // Eloquence bonus
        let eloquenceBonus = 0;
        let eloquenceScore = 0;
        if (options.includeEloquenceBonus !== false) {
            eloquenceScore = ScoringUtils.calculateEloquenceScore(comment.content);
            eloquenceBonus = eloquenceScore * weights.eloquenceWeight;
        }
        // Timing bonus (early submissions get slight bonus)
        let timingBonus = 0;
        let timingScore = 0;
        if (options.includeTimingBonus) {
            timingScore = this.calculateTimingScore(comment);
            timingBonus = timingScore * weights.timingWeight;
        }
        // Power effects bonus
        let powerBonus = 0;
        const powerEffects = [];
        if (options.includePowerEffects !== false && comment.hasPower && comment.powerType) {
            powerBonus = this.calculatePowerBonus(comment, weights.powerWeight);
            powerEffects.push(comment.powerType);
        }
        const finalScore = Math.round(baseScore + eloquenceBonus + timingBonus + powerBonus);
        return {
            baseScore,
            eloquenceBonus,
            timingBonus,
            powerBonus,
            finalScore,
            breakdown: {
                totalVotes,
                doubleVotes,
                eloquenceScore,
                timingScore,
                powerEffects,
                penalties: [] // Could be extended for future penalty system
            }
        };
    }
    calculateWinnerWithTieBreaking(comments, votes) {
        try {
            if (comments.length === 0) {
                throw new ValidationError('No comments provided for winner calculation');
            }
            // Calculate scores for all comments
            const commentScores = comments.map(comment => {
                const commentVotes = votes.filter(vote => vote.commentId === comment.id);
                const totalVotes = commentVotes.reduce((sum, vote) => {
                    const voteModel = new VoteRecordModel(vote);
                    return sum + voteModel.getVoteWeight();
                }, 0);
                const eloquenceScore = ScoringUtils.calculateEloquenceScore(comment.content);
                const finalScore = ScoringUtils.calculateFinalScore(totalVotes, eloquenceScore);
                return {
                    comment,
                    score: finalScore,
                    voteCount: totalVotes,
                    eloquenceScore
                };
            });
            // Sort by score descending
            commentScores.sort((a, b) => b.score - a.score);
            // Find all comments with the highest score (potential ties)
            const highestScore = commentScores[0].score;
            const tiedComments = commentScores.filter(cs => cs.score === highestScore);
            if (tiedComments.length === 1) {
                return {
                    success: true,
                    data: {
                        winner: tiedComments[0].comment,
                        tieBreakingCriteria: ['highest_score'],
                        eliminatedComments: commentScores.slice(1).map(cs => cs.comment)
                    }
                };
            }
            // Apply tie-breaking rules
            const tieBreakingResult = this.applyTieBreakingRules(tiedComments);
            return {
                success: true,
                data: {
                    winner: tieBreakingResult.winner,
                    tieBreakingCriteria: tieBreakingResult.criteria,
                    eliminatedComments: [
                        ...tieBreakingResult.eliminated,
                        ...commentScores.slice(tiedComments.length).map(cs => cs.comment)
                    ]
                }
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
    applyTieBreakingRules(tiedComments) {
        const criteria = ['highest_score'];
        let candidates = [...tiedComments];
        // Rule 1: Highest eloquence score
        if (candidates.length > 1) {
            const maxEloquence = Math.max(...candidates.map(c => c.eloquenceScore));
            const eloquenceWinners = candidates.filter(c => c.eloquenceScore === maxEloquence);
            if (eloquenceWinners.length < candidates.length) {
                criteria.push('highest_eloquence');
                candidates = eloquenceWinners;
            }
        }
        // Rule 2: Earliest submission time
        if (candidates.length > 1) {
            const earliestTime = Math.min(...candidates.map(c => c.comment.submittedAt.getTime()));
            const timeWinners = candidates.filter(c => c.comment.submittedAt.getTime() === earliestTime);
            if (timeWinners.length < candidates.length) {
                criteria.push('earliest_submission');
                candidates = timeWinners;
            }
        }
        // Rule 3: Longest comment (more effort)
        if (candidates.length > 1) {
            const maxLength = Math.max(...candidates.map(c => c.comment.content.length));
            const lengthWinners = candidates.filter(c => c.comment.content.length === maxLength);
            if (lengthWinners.length < candidates.length) {
                criteria.push('longest_comment');
                candidates = lengthWinners;
            }
        }
        // Rule 4: Random selection (final tie-breaker)
        if (candidates.length > 1) {
            criteria.push('random_selection');
            const randomIndex = Math.floor(Math.random() * candidates.length);
            candidates = [candidates[randomIndex]];
        }
        const winner = candidates[0];
        const eliminated = tiedComments.filter(c => c.comment.id !== winner.comment.id).map(c => c.comment);
        return {
            winner: winner.comment,
            criteria,
            eliminated
        };
    }
    calculateTimingScore(comment) {
        // Earlier submissions get higher timing scores (0-100)
        // This is a simple implementation - could be enhanced based on session start time
        const submissionTime = comment.submittedAt.getTime();
        const now = Date.now();
        const timeDiff = now - submissionTime;
        // Convert to hours and apply decay function
        const hoursAgo = timeDiff / (1000 * 60 * 60);
        const timingScore = Math.max(0, 100 - (hoursAgo * 10));
        return Math.round(timingScore);
    }
    calculatePowerBonus(comment, powerWeight) {
        if (!comment.hasPower || !comment.powerType) {
            return 0;
        }
        // Different power types provide different bonuses
        const powerBonuses = {
            'double_votes': 15,
            'extra_time': 10,
            'chaos_trigger': 20
        };
        const basePowerBonus = powerBonuses[comment.powerType] || 10;
        return basePowerBonus * powerWeight;
    }
    calculateRankingsWithTieBreaking(entries, comments) {
        // Group entries by score to handle ties
        const scoreGroups = {};
        entries.forEach(entry => {
            if (!scoreGroups[entry.score]) {
                scoreGroups[entry.score] = [];
            }
            scoreGroups[entry.score].push(entry);
        });
        // Sort scores in descending order
        const sortedScores = Object.keys(scoreGroups)
            .map(score => parseInt(score))
            .sort((a, b) => b - a);
        const rankedEntries = [];
        let currentRank = 1;
        sortedScores.forEach(score => {
            const groupEntries = scoreGroups[score];
            if (groupEntries.length === 1) {
                // No tie, assign rank directly
                groupEntries[0].rank = currentRank;
                rankedEntries.push(groupEntries[0]);
            }
            else {
                // Handle ties by applying tie-breaking rules
                const tiedComments = comments.filter(comment => groupEntries.some(entry => entry.userId === comment.userId));
                // Sort tied entries by tie-breaking criteria
                const sortedTiedEntries = this.sortTiedEntries(groupEntries, tiedComments);
                sortedTiedEntries.forEach((entry, index) => {
                    entry.rank = currentRank + index;
                    rankedEntries.push(entry);
                });
            }
            currentRank += groupEntries.length;
        });
        return rankedEntries;
    }
    sortTiedEntries(entries, comments) {
        return entries.sort((a, b) => {
            const commentA = comments.find(c => c.userId === a.userId);
            const commentB = comments.find(c => c.userId === b.userId);
            if (!commentA || !commentB)
                return 0;
            // Tie-breaking criteria in order:
            // 1. Eloquence score
            if (a.eloquenceScore !== b.eloquenceScore) {
                return (b.eloquenceScore || 0) - (a.eloquenceScore || 0);
            }
            // 2. Submission time (earlier is better)
            if (commentA.submittedAt.getTime() !== commentB.submittedAt.getTime()) {
                return commentA.submittedAt.getTime() - commentB.submittedAt.getTime();
            }
            // 3. Comment length (longer is better)
            if (commentA.content.length !== commentB.content.length) {
                return commentB.content.length - commentA.content.length;
            }
            // 4. Random (consistent within session)
            return commentA.id.localeCompare(commentB.id);
        });
    }
    // Utility methods for score analysis
    getScoreDistribution(entries) {
        const distribution = {
            'high': 0, // 80-100
            'medium': 0, // 50-79
            'low': 0 // 0-49
        };
        entries.forEach(entry => {
            if (entry.score >= 80) {
                distribution.high++;
            }
            else if (entry.score >= 50) {
                distribution.medium++;
            }
            else {
                distribution.low++;
            }
        });
        return distribution;
    }
    calculateAverageScore(entries) {
        if (entries.length === 0)
            return 0;
        const totalScore = entries.reduce((sum, entry) => sum + entry.score, 0);
        return Math.round(totalScore / entries.length);
    }
    identifyOutliers(entries) {
        if (entries.length < 3) {
            return { high: [], low: [] };
        }
        const scores = entries.map(e => e.score).sort((a, b) => a - b);
        const q1 = scores[Math.floor(scores.length * 0.25)];
        const q3 = scores[Math.floor(scores.length * 0.75)];
        const iqr = q3 - q1;
        const lowerBound = q1 - 1.5 * iqr;
        const upperBound = q3 + 1.5 * iqr;
        return {
            high: entries.filter(e => e.score > upperBound),
            low: entries.filter(e => e.score < lowerBound)
        };
    }
}
