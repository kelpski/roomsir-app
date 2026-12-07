// Standalone worker (use when the API runs with RUN_WORKER=false, e.g. serverless).
import { registerWorkflows } from './services/workflows';
import { startWorker } from './lib/jobs';
registerWorkflows();
startWorker();
console.log('Roomsir worker started');
