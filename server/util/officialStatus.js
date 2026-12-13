// Reads what a company says about its own services on its official status page, in one shape for all of them:
// state "up" (all working), "minor" (a problem in part of it), "major" (down or a big problem), "maintenance",
// or "unknown" (the page could not be read); the problem in the company's own words, and since when.

import { PIX_SOURCES } from './statusCatalog.js';

const TIMEOUT = 10000;
const HEADERS = {"user-agent": "Mozilla/5.0 (compatible; SpeedMonitor)", "accept": "application/json"};

const getJson = async (url, encoding) => {
    const res = await fetch(url, {headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT)});
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), {status: res.status});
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

const upNow = (entry) => ({state: "up", title: null, since: null, link: entry.url, problems: 0});

// Riot Games (League of Legends, Valorant): one server's incidents and maintenances, with titles in several languages.
// incident_severity is info, warning or critical; a maintenance counts while it is in progress.
const riot = async (entry) => {
    const data = await getJson(entry.feed);
    const title = (item) => {
        const titles = item.titles || [];
        return (titles.find((t) => t.locale === "pt_BR") || titles.find((t) => t.locale === "en_US") || titles[0])?.content || null;
    };
    const incidents = (data.incidents || []).filter(recent);
    const maintenances = (data.maintenances || []).filter((item) => item.maintenance_status === "in_progress" && recent(item));
    if (!incidents.length && !maintenances.length) return upNow(entry);
    const states = [...incidents.map((item) => item.incident_severity === "critical" ? "major" : "minor"),
        ...maintenances.map(() => "maintenance")];
    const shown = incidents.find((item) => item.incident_severity === "critical") || incidents[0] || maintenances[0];
    return {
        state: worst(states),
        title: title(shown),
        since: earliest([...incidents, ...maintenances].map((item) => item.created_at)),
        link: entry.url,
        problems: incidents.length + maintenances.length
    };
};

// Xbox: the same XML the Xbox status page reads, in Portuguese. Each scenario (sign in, multiplayer, store...) says
// "None" when all is well, or how it is affected.
const xbox = async (entry) => {
    const res = await fetch("https://xnotify.xboxlive.com/servicestatusv6/BR/pt-BR",
        {headers: {...HEADERS, accept: "application/xml"}, signal: AbortSignal.timeout(TIMEOUT)});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    if (!xml.includes("<ServiceStatus")) throw new Error("Not the Xbox status");
    const bad = [...xml.matchAll(/<Scenario>([\s\S]*?)<\/Scenario>/g)].map(([, block]) => ({
        status: block.match(/<Status><Name>([^<]*)<\/Name>/)?.[1] || "None",
        name: block.match(/<\/Status><Name>([^<]*)<\/Name>/)?.[1] || null
    })).filter((scenario) => scenario.status !== "None");
    if (!bad.length) return upNow(entry);
    return {
        state: worst(bad.map((scenario) => /major|outage/i.test(scenario.status) ? "major" : "minor")),
        title: [...new Set(bad.map((scenario) => scenario.name).filter(Boolean))].slice(0, 4).join(", ") || null,
        since: null,
        link: entry.url,
        problems: bad.length
    };
};

// Nintendo: the network status file its page reads. As that page does: a trouble with event_status "1" is happening
// now ("0" is over); a maintenance with "1" or "2" is going on ("0" is coming, "3" is done).
const nintendo = async (entry) => {
    const data = await getJson("https://www.nintendo.co.jp/netinfo/pt_BR/status.json");
    const troubles = (data.operational_statuses || []).filter((item) => item.event_status === "1");
    const maintenances = (data.temporary_maintenances || []).filter((item) => ["1", "2"].includes(item.event_status));
    if (!troubles.length && !maintenances.length) return upNow(entry);
    const what = (item) => [item.software_title, ...(item.services || [])].filter(Boolean)[0] || (item.platform || []).join(", ") || null;
    return {
        // A trouble that is not about one game or service is the whole network
        state: worst([...troubles.map((item) => item.software_title || item.services?.length ? "minor" : "major"),
            ...maintenances.map(() => "maintenance")]),
        title: what(troubles[0] || maintenances[0]),
        since: null,
        link: entry.url,
        problems: troubles.length + maintenances.length
    };
};

// Instatus pages (Bluesky): /summary.json says UP, HASISSUES or UNDERMAINTENANCE, with the open incidents and maintenances
const instatus = async (entry) => {
    const data = await getJson(entry.url.replace(/\/+$/, "") + "/summary.json");
    const incidents = data.activeIncidents || [];
    const maintenances = data.activeMaintenances || [];
    const status = data.page?.status || "UP";
    if (status === "UP" && !incidents.length && !maintenances.length) return upNow(entry);
    const state = incidents.length ? worst(incidents.map((item) => /major/i.test(item.impact) ? "major" : "minor"))
        : maintenances.length || status === "UNDERMAINTENANCE" ? "maintenance" : "minor";
    const shown = incidents[0] || maintenances[0];
    return {
        state,
        title: shown?.name || null,
        since: earliest([...incidents, ...maintenances].map((item) => item.started || item.start)),
        link: shown?.url || entry.url,
        problems: incidents.length + maintenances.length
    };
};

// Netflix: its help page "Is Netflix down?" lists the notifications its own site serves; the ones marked as a down
// notification are a streaming outage (none: Netflix is working)
const netflix = async (entry) => {
    const list = (await getJson("https://help.netflix.com/api/notifications")).filter((item) => item.downNotification);
    if (!list.length) return upNow(entry);
    const text = (html) => html?.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, "").trim() || firstLine(html?.replace(/<[^>]+>/g, "\n"));
    return {
        state: worst(list.map((item) => /warn|info/i.test(item.level) ? "minor" : "major")),
        title: text(list[0].cannedMessage),
        since: null,
        link: entry.url,
        problems: list.length
    };
};

// Internet provider outages (IODA, Georgia Tech): its alerts for the provider's networks (ASNs). An alert
// opens with "critical" and closes with "normal", one series per data source (BGP routes, active probing, network
// telescope, Google traffic). Small dips are left out: they come and go and some last days without anyone noticing.
const IODA = "https://api.ioda.inetintel.cc.gatech.edu/v2";
const IODA_SOURCES = {bgp: "BGP", "ping-slash24": "Ping", "merit-nt": "Telescópio", gtr: "Google"};
const IODA_MIN_DROP = 0.1;
const IODA_MAJOR_DROP = 0.4;
const IODA_MAX_AGE = 2 * 86400000;
// IODA is a free research service: each provider is read at most every half hour (its alerts are not minute by
// minute anyway), and after a failure nothing is asked for a while; refused (403/429) means we asked too much
const IODA_EVERY = 30 * 60 * 1000;
const IODA_PAUSE = 15 * 60 * 1000;
const IODA_PAUSE_REFUSED = 3 * 3600 * 1000;
const iodaCache = new Map();
let iodaPause = {until: 0, reason: null};

const iodaFailure = (reason) => Object.assign(new Error("IODA " + reason), {reason});

// One request at a time, a little apart: following several states or providers must not flood IODA
let iodaQueue = Promise.resolve();
const iodaGet = (url) => {
    const answer = iodaQueue.then(async () => {
        if (Date.now() < iodaPause.until) throw iodaFailure(iodaPause.reason);
        try {
            return await getJson(url);
        } catch (error) {
            const refused = error.status === 403 || error.status === 429;
            iodaPause = {until: Date.now() + (refused ? IODA_PAUSE_REFUSED : IODA_PAUSE), reason: refused ? "refused" : "failed"};
            throw iodaFailure(iodaPause.reason);
        }
    });
    iodaQueue = answer.catch(() => {}).then(() => new Promise((done) => setTimeout(done, 400)));
    return answer;
};

const ioda = async (entry) => {
    const cached = iodaCache.get(entry.id);
    if (cached && Date.now() - cached.at < IODA_EVERY) return cached.result;
    const result = await readIoda(entry);
    iodaCache.set(entry.id, {at: Date.now(), result});
    return result;
};

const readIoda = async (entry) => {
    const until = Math.floor(Date.now() / 1000);
    // Only alerts of the last two days count, so a little more than that is enough to know each one's last state
    const from = until - 3 * 86400;
    const open = [];
    for (const entity of entry.entities) {
        const [type, code] = entity.split("/");
        const alerts = (await iodaGet(`${IODA}/outages/alerts?entityType=${type}&entityCode=${code}&from=${from}&until=${until}&limit=2000`)).data || [];
        const last = new Map();
        for (const alert of [...alerts].sort((a, b) => a.time - b.time)) last.set(alert.datasource, alert);
        for (const alert of last.values()) {
            if (alert.level === "normal" || Date.now() - alert.time * 1000 > IODA_MAX_AGE) continue;
            const drop = alert.historyValue > 0 ? 1 - alert.value / alert.historyValue : 0;
            if (drop >= IODA_MIN_DROP) open.push({...alert, drop});
        }
    }
    if (!open.length) return upNow(entry);
    const sources = [...new Set(open.map((alert) => alert.datasource))];
    const biggest = Math.max(...open.map((alert) => alert.drop));
    return {
        state: biggest >= IODA_MAJOR_DROP || sources.length >= 2 ? "major" : "minor",
        title: sources.map((source) => IODA_SOURCES[source] || source).join(", ") + ` · −${Math.round(biggest * 100)}%`,
        since: earliest(open.map((alert) => new Date(alert.time * 1000))),
        link: entry.url,
        problems: open.length
    };
};

const READERS = {statuspage, google, apple, microsoft, slack, aws, playstation, pix, meta, riot, xbox, nintendo, instatus, netflix, ioda};

export const readStatus = async (entry, options) => {
    try {
        return {...await READERS[entry.type](entry, options), checked: new Date().toISOString()};
    } catch (error) {
        return {state: "unknown", title: null, since: null, link: entry.url, problems: 0, checked: new Date().toISOString(),
            reason: error.reason || null};
    }
};
