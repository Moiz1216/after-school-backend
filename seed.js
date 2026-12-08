// ===============================================================
//  seed.js - fills MongoDB Atlas with starting data
//  Run ONCE with:  node seed.js
//  WARNING: it empties the lessons and teachers collections first.
// ===============================================================

require("dotenv").config({ path: "./config.env", quiet: true });
const { MongoClient } = require("mongodb");
const lessons = require("./lessons.json");

const uri = process.env.MONGODB_PREFIX +
    process.env.MONGODB_USERNAME + ":" +
    process.env.MONGODB_PASSWORD +
    process.env.MONGODB_URL;

const client = new MongoClient(uri);

async function seed() {
    try {
        await client.connect();
        const db = client.db(process.env.MONGODB_DBNAME || "afterschool");

        // 1. lessons
        await db.collection("lessons").deleteMany({});
        let result = await db.collection("lessons").insertMany(lessons);
        console.log(result.insertedCount + " lessons added");

        // insertedIds is { 0: ObjectId, 1: ObjectId, ... } in the same order as lessons.json
        let ids = result.insertedIds;

        // 2. teachers - each teacher keeps a list of the _ids of the lessons they teach
        let teachers = [
            { firstName: "Sarah",  lastName: "Khan",   lessons: [ids[0], ids[2], ids[5]] },  // Maths, Science, Coding
            { firstName: "James",  lastName: "Wilson", lessons: [ids[1], ids[9], ids[10]] }, // English, Drama, French
            { firstName: "Amina",  lastName: "Patel",  lessons: [ids[3], ids[4], ids[11]] }, // Music, Art, Photography
            { firstName: "Daniel", lastName: "Brown",  lessons: [ids[6], ids[7], ids[8]] }   // Football, Swimming, Chess
        ];
        await db.collection("teachers").deleteMany({});
        let tResult = await db.collection("teachers").insertMany(teachers);
        console.log(tResult.insertedCount + " teachers added");

        // 3. make sure the orders collection exists (orders are added by the app)
        let names = (await db.listCollections().toArray()).map(function (c) { return c.name; });
        if (names.indexOf("orders") === -1) {
            await db.createCollection("orders");
            console.log("orders collection created");
        }
    } catch (err) {
        console.log("Seeding failed:", err.message);
    } finally {
        await client.close();
    }
}

seed();
