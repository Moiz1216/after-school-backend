// ===============================================================
//  After-School Lessons - Express.js REST API (CST3144)
// ===============================================================

var express = require("express"); // Requires the Express module
var cors = require("cors");       // Lets the front end (GitHub Pages) call this server
var path = require("path");       // Helps build folder paths


// Loads the settings from config.env into process.env (only used on your laptop;
// on render.com the same values are set as Environment Variables)
require("dotenv").config({ path: "./config.env", quiet: true });

// ---------------------------------------------------------------
//  MongoDB connection (native Node.js driver, no Mongoose)
// ---------------------------------------------------------------
const { MongoClient, ObjectId } = require("mongodb");

const uri = process.env.MONGODB_PREFIX +
    process.env.MONGODB_USERNAME + ":" +
    process.env.MONGODB_PASSWORD +
    process.env.MONGODB_URL;

const client = new MongoClient(uri);
const db = client.db(process.env.MONGODB_DBNAME || "afterschool");

// Calls the express function to start a new Express application
var app = express();

app.use(cors());          // allow requests from other websites (our Vue app)
app.use(express.json());  // turns a JSON request body into request.body

// ---------------------------------------------------------------
//  Middleware 1: LOGGER - prints every request to the console
// ---------------------------------------------------------------
app.use(function (request, response, next) {
    // e.g. [2026-12-08T12:00:00.000Z] GET /lessons
    console.log("[" + new Date().toISOString() + "] " + request.method + " " + request.url);

    // for POST and PUT also show the data that was sent
    if (request.method === "POST" || request.method === "PUT") {
        console.log("   body: " + JSON.stringify(request.body));
    }

    next(); // move on to the next middleware / route
});

// ---------------------------------------------------------------
//  Middleware 2: STATIC FILES - lesson images
//  e.g. GET /images/maths.svg
// ---------------------------------------------------------------
var imagesPath = path.resolve(__dirname, "staticFiles", "images");
app.use("/images", express.static(imagesPath));

// If express.static did not find the file, this runs instead
app.use("/images", function (request, response) {
    response.status(404).send("Image not found: " + request.url);
});

// Small helper: true if the text is a valid MongoDB id (24 hex characters)
function isValidId(id) {
    return /^[0-9a-fA-F]{24}$/.test(id);
}

// ---------------------------------------------------------------
//  REST API routes
// ---------------------------------------------------------------

// Home route - quick check that the server is running
app.get("/", function (request, response) {
    response.send("After-School Lessons API is running. Try GET /lessons");
});

// GET /lessons - returns all lessons as JSON
app.get("/lessons", async function (request, response) {
    try {
        let collection = db.collection("lessons");
        let results = await collection.find({}).toArray();
        response.send(results);
    } catch (err) {
        console.log(err);
        response.status(500).send({ error: "Could not get lessons" });
    }
});

// GET /search?q=text - CHALLENGE: search done in the back end
// Returns lessons where topic, location, price OR space contains the text
// e.g. /search?q=hen  -> lessons in Hendon
app.get("/search", async function (request, response) {
    try {
        let text = (request.query.q || "").toLowerCase();

        // 1. get all lessons from MongoDB
        let lessons = await db.collection("lessons").find({}).toArray();

        // 2. keep only the lessons that contain the text in any field
        let results = lessons.filter(function (lesson) {
            return lesson.topic.toLowerCase().includes(text) ||
                   lesson.location.toLowerCase().includes(text) ||
                   String(lesson.price).includes(text) ||
                   String(lesson.space).includes(text);
        });

        response.send(results);
    } catch (err) {
        console.log(err);
        response.status(500).send({ error: "Search failed" });
    }
});

// PUT /lessons/:id - updates ANY attribute(s) of one lesson
// e.g. body { "space": 3 } sets space to exactly 3
app.put("/lessons/:id", async function (request, response) {
    try {
        let id = request.params.id;
        if (!isValidId(id)) {
            return response.status(400).send({ error: "Invalid lesson id" });
        }

        let updates = request.body;
        delete updates._id; // the _id itself must never be changed

        if (Object.keys(updates).length === 0) {
            return response.status(400).send({ error: "Nothing to update" });
        }

        let collection = db.collection("lessons");
        let result = await collection.updateOne(
            { _id: new ObjectId(id) },
            { $set: updates }
        );

        if (result.matchedCount === 0) {
            return response.status(404).send({ error: "Lesson not found" });
        }
        response.send(result);
    } catch (err) {
        console.log(err);
        response.status(500).send({ error: "Could not update lesson" });
    }
});

// POST /orders - saves a new order in the "orders" collection
// body example:
// { name: "Moiz", phone: "07123456789",
//   lessonIDs: ["id1", "id2"], spaces: 3,
//   lessons: [ { lessonId: "id1", spaces: 2 }, { lessonId: "id2", spaces: 1 } ] }
app.post("/orders", async function (request, response) {
    try {
        let order = request.body;

        // simple server-side check (the front end also checks this)
        if (!/^[A-Za-z ]+$/.test(order.name || "") || !/^[0-9]+$/.test(order.phone || "")) {
            return response.status(400).send({ error: "Invalid name or phone" });
        }
        if (!Array.isArray(order.lessonIDs) || order.lessonIDs.length === 0) {
            return response.status(400).send({ error: "Order has no lessons" });
        }

        order.date = new Date(); // remember when the order was made

        let result = await db.collection("orders").insertOne(order);
        response.status(201).send(result);
    } catch (err) {
        console.log(err);
        response.status(500).send({ error: "Could not save order" });
    }
});

// GET /orders - lists all orders (handy for checking in Postman)
app.get("/orders", async function (request, response) {
    try {
        let results = await db.collection("orders").find({}).toArray();
        response.send(results);
    } catch (err) {
        console.log(err);
        response.status(500).send({ error: "Could not get orders" });
    }
});

// GET /teachers - CHALLENGE: returns all teachers
app.get("/teachers", async function (request, response) {
    try {
        let results = await db.collection("teachers").find({}).toArray();
        response.send(results);
    } catch (err) {
        console.log(err);
        response.status(500).send({ error: "Could not get teachers" });
    }
});

// GET /teachers/:id/lessons - CHALLENGE: all lessons taught by one teacher
app.get("/teachers/:id/lessons", async function (request, response) {
    try {
        let id = request.params.id;
        if (!isValidId(id)) {
            return response.status(400).send({ error: "Invalid teacher id" });
        }

        // 1. find the teacher
        let teacher = await db.collection("teachers").findOne({ _id: new ObjectId(id) });
        if (!teacher) {
            return response.status(404).send({ error: "Teacher not found" });
        }

        // 2. find every lesson whose _id is in the teacher's "lessons" list
        let results = await db.collection("lessons")
            .find({ _id: { $in: teacher.lessons } })
            .toArray();
        response.send(results);
    } catch (err) {
        console.log(err);
        response.status(500).send({ error: "Could not get teacher lessons" });
    }
});

// GET /enrolment/:lessonid - CHALLENGE: how many spaces of a lesson were bought
app.get("/enrolment/:lessonid", async function (request, response) {
    try {
        let lessonId = request.params.lessonid;
        if (!isValidId(lessonId)) {
            return response.status(400).send({ error: "Invalid lesson id" });
        }

        // all orders that contain this lesson
        let orders = await db.collection("orders")
            .find({ "lessons.lessonId": lessonId })
            .toArray();

        // add up the spaces bought for this lesson in every order
        let enrolment = 0;
        for (let i = 0; i < orders.length; i++) {
            let items = orders[i].lessons;
            for (let j = 0; j < items.length; j++) {
                if (items[j].lessonId === lessonId) {
                    enrolment = enrolment + items[j].spaces;
                }
            }
        }

        response.send({ lessonId: lessonId, enrolment: enrolment });
    } catch (err) {
        console.log(err);
        response.status(500).send({ error: "Could not get enrolment" });
    }
});

// ---------------------------------------------------------------
//  404 for any other request
// ---------------------------------------------------------------
app.use(function (request, response) {
    response.status(404).send("Page not found!");
});

// ---------------------------------------------------------------
//  Start: connect to MongoDB first, then start listening
//  (render.com gives us the port in process.env.PORT)
// ---------------------------------------------------------------
var port = process.env.PORT || 3000;

async function start() {
    try {
        await client.connect();
        console.log("Connected to MongoDB Atlas");
        app.listen(port, function () {
            console.log("App started on port " + port);
        });
    } catch (err) {
        console.log("Could not connect to MongoDB:", err.message);
        process.exit(1);
    }
}

start();
