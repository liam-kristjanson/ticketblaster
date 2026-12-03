import Ticket from "../models/Ticket";

const EXPIRE_HOLDS_WAIT_TIME = 1 * 60 * 1000 //1 minute

export async function expireHoldsLoop() {
    try {
        expireHolds();
    } catch (err) {
        console.error("An error occured while expiring holds...")
        console.error(err);
    } finally {
        setTimeout(expireHoldsLoop, EXPIRE_HOLDS_WAIT_TIME);
    }
}

async function expireHolds() {
    console.log("Expiring holds...");
    const holdsExpireResult = await Ticket.updateMany({status: "hold", holdExpires: {$lte: new Date(Date.now())}}, {$set: {status: "available"}});
    console.log("Expired holds on " + holdsExpireResult.modifiedCount + " tickets.");
}