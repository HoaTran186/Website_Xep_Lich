import { AppointmentScheduler } from '../domain/scheduler.js';
import { JsonFileStore } from '../storage/json-store.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const dataFile = process.env.DATA_FILE || '';

const store = dataFile ? new JsonFileStore(dataFile) : null;
const scheduler = new AppointmentScheduler({ store });
const server = createApp({ scheduler });

server.listen(port, host, () => {
  console.log(`Website Xep Lich running at http://${host}:${port}`);
});
