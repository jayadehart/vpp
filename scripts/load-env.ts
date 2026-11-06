import { config } from "dotenv";

// Next.js loads .env.local for the app; scripts need it loaded explicitly.
config({ path: [".env.local", ".env"] });
