import { expireHoldsLoop } from "./expireHolds";
import * as db from "../db"

console.log("Worker process starting...");

db.connect(process.env.DB_CONNECTION_STRING + "ticketblaster").then(() => {
    expireHoldsLoop();
})