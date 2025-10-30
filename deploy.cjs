#!/usr/bin/env node

// Comment Clash Deployment Script
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Comment Clash Deployment Script\n');

// Get deployment target from command line
const target = process.argv[2] || 'help';

const deploymentTargets = {
  'devvit': 'Deploy to Reddit Devvit platform',
  'docker': 'Deploy using Docker containers',
  'web': 'Deploy as standalone web application',
  'heroku': 'Deploy to Heroku cloud platform',
  'local': 'Run locally for development',
  'help': 'Show this help message'
};

function showHelp() {
  console.log('📋 Available Deployment Targets:\n');
  Object.entries(deploymentTargets).forEach(([target, description]) => {
    console.log(`  node deploy.js ${target.padEnd(8)} - ${description}`);
  });
  console.log('\nExamples:');
  console.log('  node deploy.js devvit     # Deploy to Reddit');
  console.log('  node deploy.js docker     # Deploy with Docker');
  console.log('  node deploy.js local      # Run locally');
  console.log('');
}

function checkPrerequisites(requirements) {
  console.log('🔍 Checking prerequisites...');
  
  for (const req of requirements) {
    try {
      execSync(`${req.command} --version`, { stdio: 'ignore' });
      console.log(`  ✅ ${req.name}`);
    } catch (error) {
      console.log(`  ❌ ${req.name} - Not installed`);
      console.log(`     Install: ${req.install}`);
      return false;
    }
  }
  
  return true;
}

function runCommand(command, description) {
  console.log(`\n⚡ ${description}...`);
  try {
    execSync(command, { stdio: 'inherit' });
    console.log(`✅ ${description} completed`);
  } catch (error) {
    console.error(`❌ ${description} failed:`, error.message);
    process.exit(1);
  }
}

async function deployDevvit() {
  console.log('🎮 Deploying to Reddit Devvit Platform\n');
  
  const prerequisites = [
    { name: 'Node.js', command: 'node', install: 'https://nodejs.org/' },
    { name: 'npm', command: 'npm', install: 'Comes with Node.js' },
    { name: 'Devvit CLI', command: 'devvit', install: 'npm install -g devvit' }
  ];
  
  if (!checkPrerequisites(prerequisites)) {
    console.log('\n❌ Please install missing prerequisites and try again.');
    return;
  }
  
  // Check if devvit.yaml exists
  if (!fs.existsSync('devvit.yaml')) {
    console.log('❌ devvit.yaml not found. Please ensure you\'re in the project directory.');
    return;
  }
  
  // Check if logged in
  console.log('\n🔐 Checking Devvit authentication...');
  try {
    execSync('devvit whoami', { stdio: 'pipe' });
    console.log('✅ Logged in to Devvit');
  } catch (error) {
    console.log('❌ Not logged in. Please run: devvit login');
    return;
  }
  
  console.log('\n📤 Uploading to Reddit...');
  console.log('⚠️  Note: This may take a moment. Please wait...\n');
  
  try {
    execSync('devvit upload', { stdio: 'inherit' });
    console.log('\n✅ Upload completed');
  } catch (error) {
    console.log('\n⚠️  Upload command executed. Check output above for status.');
  }
  
  console.log('\n🎉 Deployment process completed!');
  console.log('📋 Next steps:');
  console.log('  1. Go to https://developers.reddit.com/apps');
  console.log('  2. Check if your app "comment-clash" appears in the list');
  console.log('  3. Install your app on a subreddit (you need mod permissions)');
  console.log('  4. Use the "Start Comment Clash" menu option to create games');
  console.log('\n💡 If upload failed, try:');
  console.log('  - Run: devvit init --force (to register the app)');
  console.log('  - Then: devvit upload (to upload the code)');
}

async function deployDocker() {
  console.log('🐳 Deploying with Docker\n');
  
  const prerequisites = [
    { name: 'Docker', command: 'docker', install: 'https://docker.com/get-started' },
    { name: 'Docker Compose', command: 'docker-compose', install: 'Comes with Docker Desktop' }
  ];
  
  if (!checkPrerequisites(prerequisites)) {
    console.log('\n❌ Please install missing prerequisites and try again.');
    return;
  }
  
  // Check if docker-compose.yml exists
  if (!fs.existsSync('docker-compose.yml')) {
    console.log('❌ docker-compose.yml not found. Please ensure you\'re in the project directory.');
    return;
  }
  
  runCommand('docker-compose down', 'Stopping existing containers');
  runCommand('docker-compose build', 'Building Docker images');
  runCommand('docker-compose up -d', 'Starting containers');
  
  console.log('\n🎉 Docker deployment completed!');
  console.log('🌐 Access your application at: http://localhost');
  console.log('📊 Redis Commander at: http://localhost:8081 (if enabled)');
  console.log('\n📋 Useful commands:');
  console.log('  docker-compose logs -f           # View logs');
  console.log('  docker-compose down              # Stop containers');
  console.log('  docker-compose restart           # Restart services');
}

async function deployWeb() {
  console.log('🌐 Deploying as Standalone Web Application\n');
  
  const prerequisites = [
    { name: 'Node.js', command: 'node', install: 'https://nodejs.org/' },
    { name: 'npm', command: 'npm', install: 'Comes with Node.js' }
  ];
  
  if (!checkPrerequisites(prerequisites)) {
    console.log('\n❌ Please install missing prerequisites and try again.');
    return;
  }
  
  runCommand('npm install', 'Installing dependencies');
  
  // Check if TypeScript needs to be compiled
  if (fs.existsSync('tsconfig.json')) {
    runCommand('npm run build', 'Building TypeScript');
  }
  
  console.log('\n🚀 Starting web server...');
  console.log('🌐 Access your application at: http://localhost:3000');
  console.log('⚠️  Make sure Redis is running on localhost:6379');
  console.log('\n📋 To start Redis:');
  console.log('  # Using Docker: docker run -d -p 6379:6379 redis:alpine');
  console.log('  # Or install Redis locally');
  
  // Start the server
  runCommand('npm start', 'Starting Comment Clash server');
}

async function deployHeroku() {
  console.log('☁️ Deploying to Heroku\n');
  
  const prerequisites = [
    { name: 'Git', command: 'git', install: 'https://git-scm.com/' },
    { name: 'Heroku CLI', command: 'heroku', install: 'https://devcenter.heroku.com/articles/heroku-cli' }
  ];
  
  if (!checkPrerequisites(prerequisites)) {
    console.log('\n❌ Please install missing prerequisites and try again.');
    return;
  }
  
  console.log('🔐 Logging into Heroku...');
  runCommand('heroku login', 'Heroku authentication');
  
  console.log('📱 Creating Heroku app...');
  const appName = `comment-clash-${Date.now()}`;
  runCommand(`heroku create ${appName}`, 'Creating Heroku app');
  
  console.log('🔧 Adding Redis addon...');
  runCommand('heroku addons:create heroku-redis:mini', 'Adding Redis');
  
  console.log('⚙️ Setting environment variables...');
  runCommand('heroku config:set NODE_ENV=production', 'Setting NODE_ENV');
  
  console.log('📤 Deploying to Heroku...');
  runCommand('git add .', 'Staging files');
  runCommand('git commit -m "Deploy Comment Clash to Heroku"', 'Committing changes');
  runCommand('git push heroku main', 'Pushing to Heroku');
  
  console.log('\n🎉 Heroku deployment completed!');
  console.log(`🌐 Your app is available at: https://${appName}.herokuapp.com`);
  runCommand('heroku open', 'Opening app in browser');
}

async function runLocal() {
  console.log('💻 Running Comment Clash Locally\n');
  
  const prerequisites = [
    { name: 'Node.js', command: 'node', install: 'https://nodejs.org/' },
    { name: 'npm', command: 'npm', install: 'Comes with Node.js' }
  ];
  
  if (!checkPrerequisites(prerequisites)) {
    console.log('\n❌ Please install missing prerequisites and try again.');
    return;
  }
  
  // Check if Redis is running
  console.log('🔍 Checking Redis connection...');
  try {
    const Redis = require('ioredis');
    const redis = new Redis('redis://localhost:6379');
    await redis.ping();
    redis.disconnect();
    console.log('  ✅ Redis is running');
  } catch (error) {
    console.log('  ⚠️  Redis not running. Starting with Docker...');
    try {
      runCommand('docker run -d -p 6379:6379 --name comment-clash-redis redis:alpine', 'Starting Redis');
    } catch (dockerError) {
      console.log('  ❌ Could not start Redis. Please install and start Redis manually.');
      console.log('     Docker: docker run -d -p 6379:6379 redis:alpine');
      console.log('     Or install Redis locally: https://redis.io/download');
      return;
    }
  }
  
  runCommand('npm install', 'Installing dependencies');
  
  console.log('\n🎮 Starting Comment Clash in development mode...');
  console.log('🌐 Access at: http://localhost:3000');
  console.log('🔧 Development features enabled');
  console.log('📊 Redis at: localhost:6379');
  
  // Start in development mode
  process.env.NODE_ENV = 'development';
  runCommand('npm run dev || node server.js', 'Starting development server');
}

// Main execution
async function main() {
  switch (target) {
    case 'devvit':
      await deployDevvit();
      break;
    case 'docker':
      await deployDocker();
      break;
    case 'web':
      await deployWeb();
      break;
    case 'heroku':
      await deployHeroku();
      break;
    case 'local':
      await runLocal();
      break;
    case 'help':
    default:
      showHelp();
      break;
  }
}

// Run the deployment
main().catch(error => {
  console.error('❌ Deployment failed:', error.message);
  process.exit(1);
});