import i18n, {t} from "i18next";

// Colors and words for the state of a site added by hand (up, slow, down, offline)
export const STATE_COLORS = {
    up: "var(--accent-primary)",
    slow: "var(--accent-warning)",
    down: "var(--accent-danger)",
    offline: "var(--subtext)"
};

export const stateColor = (state) => STATE_COLORS[state] || "var(--light-gray)";

export const formatMs = (ms) => ms === null || ms === undefined ? "–"
    : ms >= 1000 ? `${(ms / 1000).toLocaleString(undefined, {maximumFractionDigits: 1})} s` : `${ms} ms`;

// "há 5 min", "há 2 h": how long a service has been in its state
export const formatSince = (iso) => {
    if (!iso) return "";
    const minutes = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (minutes < 60) return t("services.since_minutes", {count: minutes});
    const hours = Math.round(minutes / 60);
    if (hours < 48) return t("services.since_hours", {count: hours});
    return t("services.since_days", {count: Math.round(hours / 24)});
};

// The country's name in the language of the app (the locations come in English), from its two letter code
export const countryName = (cc, fallback) => {
    try {
        return (cc && new Intl.DisplayNames([i18n.language], {type: "region"}).of(cc)) || fallback || "";
    } catch {
        return fallback || "";
    }
};

export const placeName = (item) => [item?.city, countryName(item?.cc, item?.country)].filter(Boolean).join(", ");

// Answering, but much slower than its own average of the last 24 hours (60% and 150 ms above it)
export const isAltered = (service) => service.state === "up" && service.averageMs > 0 && service.ms !== null
    && service.ms > Math.max(service.averageMs * 1.6, service.averageMs + 150);

// What needs attention first: down, then slow, then slower than usual
export const problemRank = (service) => service.state === "down" ? 0 : service.state === "slow" ? 1 : isAltered(service) ? 2 : 3;

// What a company says on its official status page: working, a problem in part of it, down, maintenance, or the
// page could not be read
export const OFFICIAL_COLORS = {
    up: "var(--accent-primary)",
    minor: "var(--accent-warning)",
    major: "var(--accent-danger)",
    maintenance: "var(--blue)",
    unknown: "var(--subtext)"
};

export const officialColor = (state) => OFFICIAL_COLORS[state] || "var(--light-gray)";

// Down first, then a partial problem, then maintenance, then the rest
export const officialRank = (company) => ({major: 0, minor: 1, maintenance: 2}[company.state] ?? 3);

export const describeOfficial = (company) => {
    // Internet providers have no page of their own: what failed is IODA, and a refusal is told apart
    if (company.source === "ioda" && company.state === "unknown")
        return t(company.reason === "refused" ? "services.ioda.refused" : "services.ioda.unknown");
    const state = company.state ? t("services.official.state." + company.state) : t("services.official.state.waiting");
    return company.since && ["major", "minor", "maintenance"].includes(company.state) ? `${state} ${formatSince(company.since)}` : state;
};

// The names without what is in parentheses, for sentences and chips
export const shortName = (name) => name.replace(/\s*\(.*\)$/, "");

// Pix comes from the payment companies: which ones see a problem, or how many were read; internet providers from IODA
export const officialNotice = (company) => {
    if (company.id === "pix") return company.title ? t("services.pix.notice", {names: company.title})
        : company.sources ? t("services.pix.sources", {count: company.sources}) : null;
    if (company.source === "ioda") return company.title ? t("services.ioda.notice", {details: company.title}) : t("services.ioda.source");
    return company.title;
};

// Both kinds in one list, in the order they were chosen, each with what is needed to show it:
// kind "custom" (added by hand, checked from here) or "official" (what the company says), its color, and how urgent it is
// (0 down, 1 unstable or slow, 2 slower than usual or in maintenance, 3 fine)
export const mergeServices = (data) => {
    const checked = (data?.services || []).map((service) => ({...service, kind: "custom", rank: problemRank(service),
        color: stateColor(service.state === "up" && isAltered(service) ? "slow" : service.state)}));
    const official = (data?.official || []).map((company) => ({...company, kind: "official", rank: officialRank(company),
        color: officialColor(company.state)}));
    const order = data?.order || [];
    const position = (item) => {
        const index = order.indexOf(item.id);
        return index === -1 ? order.length : index;
    };
    return [...checked, ...official].sort((a, b) => position(a) - position(b));
};

// The state in a few words: "Normal · 150 ms", "Fora do ar há 5 min", "Problema em parte do serviço"...
export const describeItem = (item) => {
    if (item.kind === "official") return describeOfficial(item);
    if (!item.state) return t("services.state.waiting");
    if (item.state === "offline") return t("services.state.offline");
    if (item.state === "down") return t("services.state.down", {since: formatSince(item.since)});
    if (item.state === "slow") return t("services.state.slow", {ms: formatMs(item.ms)});
    if (isAltered(item)) return t("services.card.altered", {ms: formatMs(item.ms), normal: formatMs(item.averageMs)});
    return t("services.state.up", {ms: formatMs(item.ms)});
};

// One line for the whole list: no internet, which ones are down, which ones are unstable, maintenance, or all fine
export const describeEverything = (items) => {
    const names = (list) => list.map((item) => shortName(item.name)).join(", ");
    if (!items.length) return {tone: "waiting", text: t("services.empty")};
    if (items.every((item) => !item.state)) return {tone: "waiting", text: t("services.summary.waiting")};
    if (items.some((item) => item.kind === "custom" && item.state === "offline")) return {tone: "offline", text: t("services.summary.offline")};
    const down = items.filter((item) => item.rank === 0);
    if (down.length) return {tone: "down", text: t("services.summary.down", {count: down.length, names: names(down)})};
    const unstable = items.filter((item) => item.rank === 1);
    if (unstable.length) return {tone: "slow", text: t("services.summary.unstable", {count: unstable.length, names: names(unstable)})};
    const slower = items.filter((item) => item.rank === 2 && item.kind === "custom");
    if (slower.length) return {tone: "slow", text: t("services.card.altered_summary", {count: slower.length})};
    const maintenance = items.filter((item) => item.state === "maintenance");
    if (maintenance.length) return {tone: "up", text: t("services.summary.maintenance", {count: maintenance.length, names: names(maintenance)})};
    return {tone: "up", text: t("services.summary.up")};
};
