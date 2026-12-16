import { createApp } from './app.js';
import { initSchema } from './db/schema.js';
import { seedIfEmpty } from './db/seed.js';

const PORT = Number(process.env.PORT) || 4000;

initSchema();
seedIfEmpty();

const app = createApp();

app.listen(PORT, () => {
  console.log(`CarePulse API running on http://localhost:${PORT}`);
});
