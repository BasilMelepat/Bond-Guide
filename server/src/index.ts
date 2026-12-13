import { app, connectDb } from './app.js';

const port = Number(process.env.PORT ?? 4000);

connectDb()
  .then(() => app.listen(port, () => console.log(`API listening on :${port}`)))
  .catch((error) => {
    console.error('Startup failed:', error);
    process.exit(1);
  });
