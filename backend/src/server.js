import { buildApp } from './app.js';
import { config } from './config.js';
import { failStaleRuns } from './engines/index.js';
import { loadSettings } from './lib/settings.js';
import { startScheduler, failStaleTaskRuns } from './lib/tasks.js';
import { startMonitor } from './lib/harvest.js';
import { failStaleSearches } from './lib/searchRunner.js';

const app = await buildApp();
await failStaleSearches();
await loadSettings();
await failStaleRuns();
await failStaleTaskRuns();
await app.listen({ port: config.PORT, host: config.HOST });
startScheduler(app.log);
startMonitor(app.log);
