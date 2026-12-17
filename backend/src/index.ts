import { createApp } from "./application.js";
import { db } from "./db.js";

const app = createApp(db);

export default app;
