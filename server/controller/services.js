import { Op } from 'sequelize';
import checks from '../models/ServiceChecks.js';
import * as config from './config.js';
import { catalogEntry, parseStatusPages, STATUS_CATALOG, STATUS_CATEGORIES } from '../util/statusCatalog.js';
import { CUSTOM_ICONS, parseCustomServices, target } from '../util/customServices.js';
import { officialResults } from '../tasks/services.js';
import { getIcons } from '../util/icons.js';

const HOUR = 3600000;
// When a service has several states in the same hour, the worst one is shown (sites, and what the companies say)
const WEIGHT = {down: 3, slow: 2, up: 1, offline: 0};
const OFFICIAL_WEIGHT = {major: 4, minor: 3, maintenance: 2, up: 1, unknown: 0, offline: 0};

// The last 24 hours, one entry per hour (the oldest first): the worst state of that hour, or null
const hourly = (list, weight, now) => Array.from({length: 24}, (_, i) => {
    const from = now - (24 - i) * HOUR;
    return list.filter((check) => {
        const time = new Date(check.time).getTime();
        return time >= from && time < from + HOUR;
    }).reduce((worst, check) => worst === null || weight[check.state] > weight[worst] ? check.state : worst, null);
});

const median = (values) => {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
};

const isAnswer = (check) => check.state === "up" || check.state === "slow";

// Each service with its last state, since when it is in that state, and the last 24 hours (one entry per hour)
export const summary = async () => {
    // (the image a user sent for an icon goes with the logos, not with every refresh)
    const services = parseCustomServices(await config.getValue("customServices"))
        .map((service) => ({...service, icon: service.icon.startsWith("data:") ? "image" : service.icon}));
    const now = Date.now();
    const since = new Date(now - 24 * HOUR).toISOString();
    const rows = await checks.findAll({where: {time: {[Op.gte]: since}}, order: [["time", "ASC"]], raw: true});

    return services.map((service) => {
        const list = rows.filter((row) => row.service === service.id);
        const last = list[list.length - 1] || null;
        let streak = list.length - 1;
        while (streak > 0 && last && list[streak - 1].state === last.state) streak--;

        const answered = list.filter(isAnswer);
        const hours = hourly(list, WEIGHT, now);

        return {
            ...service,
            state: last?.state || null,
            since: last ? list[Math.max(0, streak)].time : null,
            lastCheck: last?.time || null,
            ms: last?.ms ?? null,
            rtt: last?.rtt ?? null,
            // The usual connection time (median of the last checks), steadier than a single one for the map
            typicalRtt: median(list.filter((check) => check.rtt).slice(-15).map((check) => check.rtt)),
            status: last?.status ?? null,
            ip: last?.ip ?? null,
            averageMs: answered.length ? Math.round(answered.reduce((sum, check) => sum + check.ms, 0) / answered.length) : null,
            hours
        };
    });
};

export const history = async (serviceId, hours = 24) => checks.findAll({
    where: {service: serviceId, time: {[Op.gte]: new Date(Date.now() - hours * HOUR).toISOString()}},
    order: [["time", "ASC"]], attributes: ["time", "state", "ms", "rtt", "status"], raw: true
});

// The companies chosen to be shown, each with what its official status page says (state null: not read yet) and the
// last 24 hours (one entry per hour)
export const official = async () => {
    const results = officialResults();
    const now = Date.now();
    const rows = await checks.findAll({
        where: {service: {[Op.like]: "o:%"}, time: {[Op.gte]: new Date(now - 24 * HOUR).toISOString()}},
        order: [["time", "ASC"]], attributes: ["service", "time", "state"], raw: true
    });
    return parseStatusPages(await config.getValue("statusPages")).map(({id, name, category, url, type}) => {
        const list = rows.filter((row) => row.service === "o:" + id);
        return {
            id, name, category, url, state: null, title: null, since: null, link: url, problems: 0, checked: null,
            // Internet providers come from IODA (research), not from a page of the provider
            source: type === "ioda" ? "ioda" : "official",
            ...results.get(id),
            hours: hourly(list, OFFICIAL_WEIGHT, now)
        };
    });
};

// Every company the app can show, to choose from
export const catalog = async () => ({
    categories: STATUS_CATEGORIES,
    chosen: parseStatusPages(await config.getValue("statusPages")).map((entry) => entry.id),
    companies: STATUS_CATALOG.map(({id, name, category, popular}) => ({id, name, category, popular: !!popular})),
    icons: CUSTOM_ICONS
});

// The logos: "o:<id>" for each service of the catalog, "c:<id>" for a site added by hand that uses its own logo.
// Only those, so this never fetches an address someone made up.
export const icons = async (keys) => {
    const custom = parseCustomServices(await config.getValue("customServices"));
    const items = [];
    for (const key of new Set(keys)) {
        const entry = key.startsWith("o:") && catalogEntry(key.slice(2));
        if (entry) items.push({key, sources: [entry.icon, entry.site, entry.statusLogo === false ? null : entry.url].filter(Boolean)});
        const own = key.startsWith("c:") && custom.find((service) => service.id === key.slice(2));
        if (own) {
            const goal = target(own.address);
            // An image the user sent is answered as it is
            items.push({key, image: own.icon.startsWith("data:") ? own.icon : null, sources: goal.kind === "web" ? [goal.url] : []});
        }
    }
    const sent = Object.fromEntries(items.filter((item) => item.image).map((item) => [item.key, item.image]));
    const fetched = await getIcons(items.filter((item) => !item.image));
    return {icons: {...fetched.icons, ...sent}, pending: fetched.pending};
};

// The order to show them in: the one the user arranged, and the ones added since at the end
const order = async () => {
    const all = [...parseStatusPages(await config.getValue("statusPages")).map((entry) => entry.id),
        ...parseCustomServices(await config.getValue("customServices")).map((service) => service.id)];
    let saved = [];
    try {
        saved = JSON.parse(await config.getValue("serviceOrder") || "[]").filter((id) => all.includes(id));
    } catch {
        // no order saved yet
    }
    return [...saved, ...all.filter((id) => !saved.includes(id))];
};

// What the app shows: the sites added by hand, the official ones, and the order to show them in
export const everything = async (monitor) => ({
    monitor,
    order: await order(),
    services: await summary(),
    official: await official()
});
