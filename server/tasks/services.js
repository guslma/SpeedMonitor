import net from 'node:net';
import { Op } from 'sequelize';
import checks from '../models/ServiceChecks.js';
import * as config from '../controller/config.js';
import { isOnline } from './connectivity.js';
import { resolve } from '../util/geo.js';
import { parseStatusPages } from '../util/statusCatalog.js';
import { parseCustomServices, target } from '../util/customServices.js';
import { readStatus } from '../util/officialStatus.js';
import { home } from '../controller/map.js';

// Every two minutes, asks each service for its page: a page that answers is up (slow after 3 seconds), no answer
// or a server error is down. When the internet itself is down nothing is blamed on the services.
const INTERVAL = 2 * 60 * 1000;
const TIMEOUT = 10000;
const SLOW = 3000;
const KEEP_DAYS = 7;
const HEADERS = {"user-agent": "Mozilla/5.0 (compatible; SpeedMonitor)", "accept": "text/html,*/*"};

let timer = null;
let current = null;

// What the companies say on their official status pages, read every five minutes (they change slowly)
const OFFICIAL_INTERVAL = 5 * 60 * 1000;
const official = new Map();
let officialTimer = null;
let officialCurrent = null;
let country = null;

// Time to open a connection to the service, which is close to the round trip time
const connectTime = (ip, port) => new Promise((done) => {
    const started = performance.now();
    const socket = net.connect({host: ip, port});
    const finish = (value) => {
        socket.destroy();
        done(value);
    };
    socket.setTimeout(5000, () => finish(null));
    socket.once("connect", () => finish(Math.max(1, Math.round(performance.now() - started))));
    socket.once("error", () => finish(null));
});

// Follows the redirects keeping the cookies, as a browser does: some sites (Caixa) send back to the same page until
// the cookie they set comes with it. A site that keeps redirecting still answered, so the last answer counts.
const follow = async (start, signal) => {
    let url = start;
    let cookies = new Map();
    let res = null;
    for (let hop = 0; hop < 10; hop++) {
        const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
        res = await fetch(url, {headers: cookie ? {...HEADERS, cookie} : HEADERS, redirect: "manual", signal});
        const location = res.headers.get("location");
        if (res.status < 300 || res.status >= 400 || !location) return res;
        for (const line of res.headers.getSetCookie?.() || []) {
            const pair = line.split(";")[0];
            const at = pair.indexOf("=");
            if (at > 0) cookies.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
        }
        res.body?.cancel().catch(() => {});
        url = new URL(location, url).toString();
    }
    return res;
};

// A host or IP: answering on its port, or on any of the usual ones (sites, remote access, files, DNS...). A refused
// connection also means the device is there (no internet at all is told apart before); only no answer is down.
const HOST_PORTS = [443, 80, 22, 8080, 8443, 53, 445, 3389];
const SLOW_HOST = 1000;

const reach = (host, port) => new Promise((done) => {
    const started = performance.now();
    const socket = net.connect({host, port});
    const finish = (value) => {
        socket.destroy();
        done(value);
    };
    socket.setTimeout(5000, () => finish(null));
    socket.once("connect", () => finish(Math.max(1, Math.round(performance.now() - started))));
    socket.once("error", (error) => finish(error.code === "ECONNREFUSED" ? Math.max(1, Math.round(performance.now() - started)) : null));
});

const checkHost = async ({host, ports}) => {
    const ip = net.isIP(host) ? host : await resolve(host);
    if (!ip) return {state: "down", ms: null, rtt: null, status: null, ip: null};
    const times = await Promise.all((ports || HOST_PORTS).map((port) => reach(ip, port)));
    const ms = times.filter((time) => time !== null).sort((a, b) => a - b)[0] ?? null;
    if (ms === null) return {state: "down", ms: null, rtt: null, status: null, ip};
    return {state: ms > SLOW_HOST ? "slow" : "up", ms, rtt: ms, status: null, ip};
};

export const checkService = async (service) => {
    const goal = target(service.address || service.url);
    if (goal.kind === "host") return checkHost(goal);
    const url = new URL(goal.url);
    const ip = await resolve(url.hostname);
    if (!ip) return {state: "down", ms: null, rtt: null, status: null, ip: null};

    const rtt = await connectTime(ip, url.port || (url.protocol === "https:" ? 443 : 80));
    const started = performance.now();
    try {
        const res = await follow(goal.url, AbortSignal.timeout(TIMEOUT));
        const ms = Math.round(performance.now() - started);
        res.body?.cancel().catch(() => {});
        const state = res.status >= 500 ? "down" : ms > SLOW ? "slow" : "up";
        return {state, ms, rtt, status: res.status, ip};
    } catch {
        return {state: "down", ms: null, rtt, status: null, ip};
    }
};

const run = async () => {
    const services = parseCustomServices(await config.getValue("customServices"));
    const online = await isOnline();
    const time = new Date().toISOString();
    const results = online
        ? await Promise.all(services.map(async (service) => ({service: service.id, time, ...await checkService(service)})))
        : services.map((service) => ({service: service.id, time, state: "offline"}));
    await checks.bulkCreate(results);
};

// Only one check runs at a time. A fresh one (the list just changed, or "check now") waits for the running one
// and then runs with the current list; otherwise the running one is enough.
export const checkAll = (fresh = false) => {
    if (current && fresh) return current.catch(() => {}).then(() => checkAll());
    if (!current) current = run().finally(() => {
        current = null;
    });
    return current;
};

// What each company said is also kept, as "o:<id>" next to the sites' checks, for the bars of the last 24 hours
const keepOfficial = (entries, time, state) => checks.bulkCreate(entries.map((entry) =>
    ({service: "o:" + entry.id, time, state: state || official.get(entry.id)?.state || "unknown"}))).catch(() => {});

const runOfficial = async () => {
    const entries = parseStatusPages(await config.getValue("statusPages"));
    if (!entries.length) return;
    const time = new Date().toISOString();
    if (!await isOnline()) return keepOfficial(entries, time, "offline");
    if (country === null && entries.some((entry) => entry.type === "playstation"))
        country = (await home().catch(() => null))?.cc || "";
    for (let i = 0; i < entries.length; i += 8) {
        await Promise.all(entries.slice(i, i + 8).map(async (entry) => {
            const previous = official.get(entry.id);
            const result = await readStatus(entry, {country});
            // A page that failed once keeps what it said last, for a while
            if (result.state === "unknown" && previous && previous.state !== "unknown"
                && Date.now() - new Date(previous.checked).getTime() < 20 * 60 * 1000) return;
            // When the page does not say since when, it is since the first time it was seen like this
            if (!result.since && !["up", "unknown"].includes(result.state))
                result.since = previous?.state === result.state && previous.since ? previous.since : result.checked;
            official.set(entry.id, result);
        }));
    }
    await keepOfficial(entries, time);
};

export const checkOfficial = (fresh = false) => {
    if (officialCurrent && fresh) return officialCurrent.catch(() => {}).then(() => checkOfficial());
    if (!officialCurrent) officialCurrent = runOfficial().finally(() => {
        officialCurrent = null;
    });
    return officialCurrent;
};

export const officialResults = () => official;

export const removeOld = () =>
    checks.destroy({where: {time: {[Op.lt]: new Date(Date.now() - KEEP_DAYS * 86400000).toISOString()}}});

export const start = async () => {
    stop();
    if (await config.getValue("serviceMonitor") === "false") return;
    checkAll(true).catch(() => {});
    timer = setInterval(() => checkAll().catch(() => {}), INTERVAL);
    checkOfficial(true).catch(() => {});
    officialTimer = setInterval(() => checkOfficial().catch(() => {}), OFFICIAL_INTERVAL);
};

export const stop = () => {
    clearInterval(timer);
    clearInterval(officialTimer);
    timer = null;
    officialTimer = null;
};

export const isRunning = () => timer !== null;
