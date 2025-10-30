# Use Node.js 18 Alpine for smaller image size
FROM node:18-alpine

# Set working directory
WORKDIR /app

# Install system dependencies
RUN apk add --no-cache \
    curl \
    dumb-init

# Copy package files first for better caching
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy source code
COPY src/ ./src/
COPY *.md ./
COPY *.js ./
COPY *.ts ./

# Build TypeScript (if needed for standalone deployment)
RUN npm run build || echo "No build script found"

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S comment-clash -u 1001

# Create logs directory
RUN mkdir -p /app/logs && chown -R comment-clash:nodejs /app

# Switch to non-root user
USER comment-clash

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["npm", "start"]