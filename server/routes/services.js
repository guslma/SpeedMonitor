import express from 'express';
import * as services from '../controller/services.js';
import * as task from '../tasks/services.js';
import password from '../middlewares/password.js';

const app = express.Router();

app.get("/", password(true), async (req, res) => {
    res.json(await services.everything(task.isRunning()));
});

app.get("/catalog", password(true), async (req, res) => {
    res.json(await services.catalog());
});

// ?keys=o:discord,s:google (up to 200)
app.get("/icons", password(true), async (req, res) => {
    const keys = (req.query.keys?.toString() || "").split(",").filter(Boolean).slice(0, 200);
    res.json(await services.icons(keys));
});

app.get("/:id/history", password(true), async (req, res) => {
    const hours = Math.min(Math.max(parseInt(req.query.hours) || 24, 1), 168);
    res.json(await services.history(req.params.id, hours));
});

// Checks every service now (after the list changed, or to see if something came back)
app.post("/check", password(false), async (req, res) => {
    await Promise.all([task.checkAll(true), task.isRunning() && task.checkOfficial(true)]);
    res.json(await services.everything(task.isRunning()));
});

export default app;
