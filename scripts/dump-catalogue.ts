// Built with `vite build --ssr` (so ?raw starter imports resolve), then run with node:
// prints the exercise catalogue as JSON for the end-to-end tests.
import { EXERCISES } from '../src/content';

process.stdout.write(JSON.stringify(EXERCISES));
