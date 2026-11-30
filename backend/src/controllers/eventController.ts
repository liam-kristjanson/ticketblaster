import { Request, Response } from "express"
import Event from "../models/Event";
import { ObjectId } from "mongodb";
import Ticket from "../models/Ticket";
import Venue from "../models/Venue";
import User from "../models/User";
import busboy from "busboy";
import { putObject } from "../storage";
import { createHash } from "node:crypto"

export async function createEvent(req: Request, res: Response) {

    if (!['admin', 'host'].includes(req.user?.role ?? '')) {
        res.status(401).json({error: "401: Unauthorized"});
    }

    if (!req.body) {
        res.status(400).json({error: "Missing request body"});
        return;
    }

    if (!req.body.title || !ObjectId.isValid(req.body.venue) || !req.body.startTime) {
        res.status(400).json({error: "Malformed request body"});
        return;
    }

    const matchedVenue = await Venue.findById(req.body.venue).populate<{owner: User}>('owner');

    if (!matchedVenue || matchedVenue.owner.id != req.user?.id) {
        res.status(400).json({error: "Invalid venue id"});
    }

    try {

        let title = req.body.title;
        let venue = req.body.venue
        let startTime = new Date(req.body.startTime);
        let owner = new ObjectId(req.user?.id);

        if (isNaN(startTime.getTime())) {
            res.status(400).json({error: "Invalid date format for startDate"});
            return;
        }

        const newEvent = new Event({title, venue, startTime, owner})
        if (matchedVenue?.image) {
            newEvent.image = matchedVenue.image;
        }
        await newEvent.save();
        res.status(201).json({message: "Event created successfuly"});
        return;
    } catch (err) {
        console.error("The following error occured while saving new event to database:", err);
        console.error("The error occured with the following request body: ", JSON.stringify(req.body));
        res.status(400).json({error: "An error occured while saving the event."});
        return;
    }
}

export async function getEvents(req: Request, res: Response) {
    const events = await Event.find().populate('venue');

    res.json(events);
}

export async function deleteEvent(req: Request, res: Response) {
    if (req.user?.role === "admin") {
        adminDeleteEvent(req, res);
    } else if (req.user?.role === "host") {
        hostDeleteEvent(req, res);
    } else {
        res.status(401).json({error: "400: Unauthorized"});
    }
}

async function adminDeleteEvent(req: Request, res: Response) {
    if (!req.query.eventId) {
        res.status(400).json({error: "eventId must be specified in querystring."});
        return;
    }

    const result = await Event.deleteOne({_id: req.query.eventId}).exec();

    if (result.deletedCount === 0) {
        res.status(404).json({error: "Event with given eventId not found"});
        return;
    }

    res.status(200).json({message: "Event deleted successfuly"});
}

async function hostDeleteEvent(req: Request, res: Response) {
    if (!("string" === typeof req.query?.eventId)) {
        res.status(400).json({error: "eventId must be specified in querystring."});
    }

    try {
        const matchedEvent = await Event.findById(req.query.eventId);

        if (!matchedEvent || req.user?.id != matchedEvent.owner.toString()) {
            res.status(404).json({error: "invalid eventId"});
            return;
        }

        console.log("Deleting tickets for event with id" + req.query.eventId);
        const ticketDeletionResult = await Ticket.deleteMany({event: matchedEvent._id});
        console.log("Deleted " + ticketDeletionResult.deletedCount + " ticket(s).");

        console.log("Deleting event document with id " + matchedEvent._id);
        const eventDeleteResult = await matchedEvent.deleteOne();
        console.log("Deleted " + eventDeleteResult.deletedCount + " event(s).");

        res.json({message: "Event deleted successfuly."})
    } catch (err) {
        console.error("The following error occured while deleting event with id " + req.query.eventId, err);
    }
}

export async function getMyEvents(req: Request, res: Response) {
    switch (req.user?.role) {
        case "host":
            res.json(await Event.find({owner: req.user.id}).populate('venue').exec());
            return;
        default:
            res.status(401).json({error: "401: Unauthorized"});
            return;
    }
}

export async function updateEventImage(req: Request, res: Response) {
    console.log("Recieved request to update event image.")
    //temp: just buffer the image to ensure it's recieved and return 200

    if (!req.query.id || typeof req.query.id != "string" || !ObjectId.isValid(req.query.id)) {
        res.status(400).json({error: "Invalid venue id."});
        return;
    }

    const matchedEvent = await Event.findById(req.query.id).populate<{owner: User}>('owner');

    if (!matchedEvent || matchedEvent.owner.id !== req.user?.id) {
        res.status(400).json({error: "Invalid venue id."});
        return;
    }

    const bb = busboy({
        headers: req.headers,
        limits: {fileSize: 10 * 1024 * 1024, files: 1}
    });

    const files: { filename: string | undefined; mimeType: string | undefined; buffer: Buffer<ArrayBuffer>; }[] = [];

    bb.on('file', (name, fileStream, info) => {
        const {filename, encoding, mimeType} = info;
        const chunks: Uint8Array<ArrayBufferLike>[] = []

        console.log("File stream recieved for updateEventImage.\nName: " + name + "\nFilename: " + filename + "\nEncoding: " + encoding + "\nmimeType: " + mimeType);

        if (!filename) {
            console.log("Submitted file does not have a filename. Rejecting stream.");
            fileStream.destroy();

        }

        fileStream.on('data', (chunk) => {
            chunks.push(chunk);
        });

        fileStream.on('limit', () => {
            //TODO: Destroy the stream and reject the request.
            console.log("File " + filename + "has reached size limit");
            fileStream.destroy();
            res.status(413).json({error: "File is too large. Please submit a file under 10MB."});
        })

        fileStream.on('end', () => {
            if (!fileStream.truncated) {
                files.push({
                    filename: filename,
                    mimeType: mimeType,
                    buffer: Buffer.concat(chunks)
                })
            }
        });
    });

    bb.on('close', async () => {
        //TODO: Add some image reprocessing to a consistent size and format (webp?)
        try {
            console.log("Processed files: ", files);
            console.log("Attempting upload to s3 storage...");

            const hash = createHash("sha256").update(files[0].buffer).digest("hex").slice(0,12);
            const key = "event-" + matchedEvent.id + "-" + hash + ".jpg";

            

            await putObject(key, files[0].buffer, files[0].mimeType ?? "image/jpeg");
            matchedEvent.image = key;
            await matchedEvent.save();

            res.status(200).json({message: "Upload recieved", event: matchedEvent});
            return;
        } catch (err) {
            console.error("Encountered error while saving event image to storage...");
            console.error(err);
            res.status(500).json({error: "500: Internal server error"});
        }
    });

    bb.on('error', (err) => {
        console.error(err);
        res.status(500).json({error: "500: Internal server error"})
    });

    req.pipe(bb);
}