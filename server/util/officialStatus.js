// Reads what a company says about its own services on its official status page, in one shape for all of them:
// state "up" (all working), "minor" (a problem in part of it), "major" (down or a big problem), "maintenance",
// or "unknown" (the page could not be read); the problem in the company's own words, and since when.

import { PIX_SOURCES } from './statusCatalog.js';

const TIMEOUT = 10000;
const HEADERS = {"user-agent": "Mozilla/5.0 (compatible; SpeedMonitor)", "accept": "application/json"};

const getJson = async (url, encoding) => {
    const res = await fetch(url, {headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT)});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!encoding) return res.json();
    // UTF-16 in either byte order, told by the mark at the start
    const bytes = new Uint8Array(await res.arrayBuffer());
    const order = bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-16le";
    return JSON.parse(new TextDecoder(order).decode(bytes));
};

const RANK = {up: 0, maintenance: 1, minor: 2, major: 3};
const worst = (states) => states.reduce((a, b) => RANK[b] > RANK[a] ? b : a, "up");
const earliest = (dates) => dates.filter(Boolean).map((date) => new Date(date)).filter((date) => !isNaN(date))
    .sort((a, b) => a - b)[0]?.toISOString() || null;
const firstLine = (text) => text?.replace(/\*\*[^*]*\*\*\s*/g, "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) || null;

// Some pages leave a notice open for months: one nobody touched in two weeks does not count as a problem now
const STALE = 14 * 86400000;
const recent = (item) => Date.now() - new Date(item.updated_at || item.created_at).getTime() < STALE;

// The common format: status.indicator is none, minor, major, critical or maintenance
const statuspage = async (entry) => {
    const data = await getJson(entry.url.replace(/\/+$/, "") + "/api/v2/summary.json");
    let indicator = data.status?.indicator;
    const open = (data.incidents || []).filter((incident) => !["resolved", "postmortem"].includes(incident.status));
    const incidents = open.filter(recent);
    const maintenances = (data.scheduled_maintenances || []).filter((item) => ["in_progress", "verifying"].includes(item.status) && recent(item));
    if (["minor", "maintenance"].includes(indicator) && !incidents.length && !maintenances.length && (open.length || data.scheduled_maintenances?.length))
        indicator = "none";
    let state = indicator === "critical" || indicator === "major" ? "major" : indicator === "minor" ? "minor"
        : indicator === "maintenance" ? "maintenance" : "up";
    // A page that still says "all good" while it has an open incident: the incident counts
    if (state === "up" && incidents.length) state = incidents.some((incident) => ["major", "critical"].includes(incident.impact)) ? "major" : "minor";
    if (state === "up" && maintenances.length) state = "maintenance";
    const shown = incidents[0] || (state === "maintenance" ? maintenances[0] : null);
    return {
        state,
        title: shown?.name || (state !== "up" ? data.status?.description : null) || null,
        since: earliest((incidents.length ? incidents : maintenances).map((item) => item.started_at || item.created_at)),
        link: shown?.shortlink || data.page?.url || entry.url,
        problems: incidents.length + (state === "maintenance" ? maintenances.length : 0)
    };
};

// Google Workspace and Google Cloud: the recent incidents, the open ones have no end
const google = async (entry) => {
    const list = (await getJson(entry.feed)).filter((incident) => !incident.end);
    if (!list.length) return {state: "up", title: null, since: null, link: entry.url, problems: 0};
    const states = list.map((incident) => incident.severity === "high" || incident.status_impact === "SERVICE_OUTAGE" ? "major" : "minor");
    const top = list[0];
    const products = (top.affected_products || []).map((product) => product.title).join(", ");
    return {
        state: worst(states),
        title: [products, firstLine(top.most_recent_update?.text || top.external_desc)].filter(Boolean).join(": ") || null,
        since: earliest(list.map((incident) => incident.begin)),
        link: top.uri ? new URL(top.uri, entry.url).toString() : entry.url,
        problems: list.length
    };
};

// Apple: each service with its events; the ones not resolved yet count
const apple = async (entry) => {
    const data = await getJson("https://www.apple.com/support/systemstatus/data/system_status_en_US.js");
    const open = [];
    for (const service of data.services || []) {
        for (const event of service.events || []) {
            if (["resolved", "completed"].includes(event.eventStatus)) continue;
            if (event.eventStatus === "upcoming") continue;
            if (event.epochStartDate && event.epochStartDate > Date.now()) continue;
            open.push({service: service.serviceName, event});
        }
    }
    if (!open.length) return {state: "up", title: null, since: null, link: entry.url, problems: 0};
    const states = open.map(({event}) => /maintenance/i.test(event.statusType) ? "maintenance" : /outage/i.test(event.statusType) ? "major" : "minor");
    return {
        state: worst(states),
        title: open.map(({service}) => service).slice(0, 4).join(", ") + (open[0].event.message ? ": " + open[0].event.message : ""),
        since: earliest(open.map(({event}) => event.epochStartDate && new Date(event.epochStartDate))),
        link: entry.url,
        problems: open.length
    };
};

// Microsoft's consumer services (Outlook.com, OneDrive, Teams...): each one says "Operational" or what is wrong
const microsoft = async (entry) => {
    const list = (await getJson("https://status.cloud.microsoft/api/posts/m365Consumer"))
        .filter((service) => service.Status && service.Status !== "Operational");
    if (!list.length) return {state: "up", title: null, since: null, link: entry.url, problems: 0};
    const states = list.map((service) => /interruption|outage/i.test(service.Status) ? "major" : "minor");
    return {
        state: worst(states),
        title: list.map((service) => service.ServiceDisplayName).join(", ") + (list[0].Title ? ": " + list[0].Title : ""),
        since: earliest(list.map((service) => service.AuthoredDateTime?.startsWith("0001") ? null : service.AuthoredDateTime)),
        link: entry.url,
        problems: list.length
    };
};

// Slack: "ok", or the active incidents (outage, incident or maintenance)
const slack = async (entry) => {
    const data = await getJson("https://slack-status.com/api/v2.0.0/current");
    const list = data.active_incidents || [];
    if (data.status === "ok" && !list.length) return {state: "up", title: null, since: null, link: entry.url, problems: 0};
    const states = list.map((incident) => incident.type === "outage" ? "major" : incident.type === "maintenance" ? "maintenance" : "minor");
    return {
        state: list.length ? worst(states) : "minor",
        title: list[0]?.title || null,
        since: earliest(list.map((incident) => incident.date_created)),
        link: list[0]?.url || entry.url,
        problems: list.length
    };
};

// AWS: the current events, in UTF-16; status 0 is resolved, 1 informational, 2 degraded, 3 disrupted
const aws = async (entry) => {
    const list = (await getJson("https://health.aws.amazon.com/public/currentevents", "utf-16"))
        .filter((event) => String(event.status) !== "0");
    if (!list.length) return {state: "up", title: null, since: null, link: entry.url, problems: 0};
    const states = list.map((event) => String(event.status) === "3" ? "major" : "minor");
    return {
        state: worst(states),
        title: [list[0].service_name, list[0].region_name].filter(Boolean).join(" · ") + (list[0].summary ? ": " + list[0].summary : ""),
        since: earliest(list.map((event) => event.date && new Date(Number(event.date) * 1000))),
        link: entry.url,
        problems: list.length
    };
};

// PlayStation Network: the Americas region, the country of this server (Brazil when it is not known)
const playstation = async (entry, {country} = {}) => {
    const data = await getJson("https://status.playstation.com/data/statuses/region/SCEA.json");
    const place = data.countries?.find((item) => item.countryCode === (country || "BR")) || data.countries?.find((item) => item.countryCode === "BR");
    const items = [...data.status || [], ...place?.status || [],
        ...(place?.services || []).flatMap((service) => (service.status || []).map((status) => ({...status, serviceName: service.serviceName})))];
    if (!items.length) return {state: "up", title: null, since: null, link: entry.url, problems: 0};
    const text = (item) => JSON.stringify(item);
    const states = items.map((item) => /maint/i.test(text(item)) ? "maintenance" : /outage|offline|down/i.test(text(item)) ? "major" : "minor");
    const names = [...new Set(items.map((item) => item.serviceName).filter(Boolean))];
    return {
        state: worst(states),
        title: names.join(", ") || null,
        since: earliest(items.map((item) => item.startDate || item.created)),
        link: entry.url,
        problems: items.length
    };
};

// Pix: the payment companies' status pages, each with its own Pix in it. One company with a problem is that company;
// several at the same time is Pix itself (the Central Bank's system), so it counts from two up.
const pix = async (entry) => {
    const answers = await Promise.all(PIX_SOURCES.map(async (source) => {
        try {
            const data = await getJson(source.url + "/api/v2/components.json");
            const parts = (data.components || []).filter((component) => /\bpix\b/i.test(component.name));
            if (!parts.length) return null;
            const bad = parts.filter((component) => !["operational", "under_maintenance"].includes(component.status));
            return {name: source.name, link: data.page?.url || source.url, state: !bad.length ? "up"
                    : bad.some((component) => component.status === "major_outage") ? "major" : "minor"};
        } catch {
            return null;
        }
    }));
    const read = answers.filter(Boolean);
    if (!read.length) throw new Error("No payment company answered");
    const affected = read.filter((answer) => answer.state !== "up");
    const state = affected.length < 2 ? "up" : affected.filter((answer) => answer.state === "major").length >= 2 ? "major" : "minor";
    return {
        state,
        // The names of the companies with a problem; the app writes the sentence in its language
        title: affected.length ? affected.map((answer) => answer.name).join(", ") : null,
        since: null,
        link: affected[0]?.link || entry.url,
        problems: affected.length,
        sources: read.length
    };
};

// Meta (metastatus.com): its business products, all in one file, each with its parts saying "No known issues" or
// how big the disruption is; a separate file says when everything of Meta is down at once. Read once a minute at most,
// for all the Meta products chosen.
let metaRead = null;
const metaData = () => {
    if (!metaRead || Date.now() - metaRead.time > 60000) {
        const outage = getJson("https://metastatus.com/data/global_outage.json").catch(() => null);
        metaRead = {time: Date.now(), promise: Promise.all([getJson("https://metastatus.com/data/orgs.json"), outage])};
        metaRead.promise.catch(() => metaRead = null);
    }
    return metaRead.promise;
};

const META_STATE = (status) => /major|high/i.test(status) ? "major" : /some|low|medium|recovering/i.test(status) ? "minor" : "up";

const meta = async (entry) => {
    const [orgs, outage] = await metaData();
    if (outage && typeof outage === "object" && Object.keys(outage).length)
        return {state: "major", title: outage.title || outage.message || outage.description || null,
            since: outage.start_time || outage.time || null, link: "https://metastatus.com", problems: 1};
    const org = orgs.find((item) => item.id === entry.org);
    if (!org) throw new Error("Unknown Meta product");
    const bad = (org.services || []).filter((service) => META_STATE(service.status) !== "up");
    if (!bad.length) return {state: "up", title: null, since: null, link: entry.url, problems: 0};
    return {
        state: worst(bad.map((service) => META_STATE(service.status))),
        title: bad.map((service) => `${service.name}: ${service.status}`).join(", "),
        since: earliest(bad.map((service) => service.time && (typeof service.time === "number" ? new Date(service.time * 1000) : service.time))),
        link: entry.url,
        problems: bad.length
    };
};

const READERS = {statuspage, google, apple, microsoft, slack, aws, playstation, pix, meta};

export const readStatus = async (entry, options) => {
    try {
        return {...await READERS[entry.type](entry, options), checked: new Date().toISOString()};
    } catch {
        return {state: "unknown", title: null, since: null, link: entry.url, problems: 0, checked: new Date().toISOString()};
    }
};
