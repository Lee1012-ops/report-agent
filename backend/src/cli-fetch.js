import 'dotenv/config';
import { runPipeline } from './pipeline.js';

runPipeline()
  .then((r) => {
    console.log('done:', r);
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
