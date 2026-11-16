import net from 'node:net';

// The sites and devices the user adds by hand (the catalog only has services with an official status page): a
// name, an address (a site, or a host name or IP, optionally with a port) and an icon: "auto" (the site's own
// logo), "fa:<name>" (one of the app's icons) or a small image the user sent (a data address).
export const MAX_CUSTOM = 20;
const MAX_IMAGE = 80000;

export const CUSTOM_ICONS = ["globe", "server", "house", "network-wired", "wifi", "video", "camera", "print",
    "gamepad", "tv", "music", "film", "cloud", "database", "shield-halved", "lock", "envelope", "phone",
    "cart-shopping", "building-columns", "briefcase", "graduation-cap", "heart-pulse", "star"];

const slug = (name) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "").slice(0, 30) || "servico";

// A site (http or https) is kept as its address; anything else must be a host name or IP, with an optional port
export const normalizeAddress = (value) => {
    const text = value.trim();
    if (/^https?:\/\//i.test(text)) {
        const url = new URL(text);
        return ["http:", "https:"].includes(url.protocol) ? url.toString() : null;
    }
    if (net.isIPv6(text.replace(/^\[|\]$/g, ""))) return text.replace(/^\[|\]$/g, "");
    const match = text.match(/^([a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*)(:(\d{1,5}))?$/i);
    if (!match || (match[6] && (+match[6] < 1 || +match[6] > 65535))) return null;
    // A bare name with a dot and no port is most likely a site, checked as one (not the names of the local network)
    if (!match[6] && !net.isIPv4(match[1]) && match[1].includes(".") && !/\.(local|lan|home|internal|arpa|localdomain)$/i.test(match[1]))
        return "https://" + match[1].toLowerCase() + "/";
    return text.toLowerCase();
};

// What to check: a site is asked for its page; a host or IP is reached on its port (or on the usual ones)
export const target = (address) => {
    if (/^https?:\/\//i.test(address)) return {kind: "web", url: address};
    if (net.isIPv6(address)) return {kind: "host", host: address, ports: null};
    const [host, port] = address.split(":");
    return {kind: "host", host, ports: port ? [+port] : null};
};

const validIcon = (icon) => icon === "auto" || (typeof icon === "string"
    && ((icon.startsWith("fa:") && CUSTOM_ICONS.includes(icon.slice(3)))
        || (/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(icon) && icon.length <= MAX_IMAGE)));

// The list as the app sends it ([{id?, name, address, icon}]); ids already given are kept, so the history stays
export const validateCustomServices = (value) => {
    try {
        const list = JSON.parse(value);
        if (!Array.isArray(list) || list.length > MAX_CUSTOM) return null;
        const ids = new Set();
        const services = [];
        for (const item of list) {
            const name = typeof item?.name === "string" ? item.name.trim() : "";
            if (!name || name.length > 30 || /[\u0000-\u001f\u007f]/.test(name)) return null;
            const address = typeof item.address === "string" && item.address.length <= 300 ? normalizeAddress(item.address) : null;
            if (!address) return null;
            const icon = item.icon || "auto";
            if (!validIcon(icon)) return null;
            let id = typeof item.id === "string" && /^c-[a-z0-9-]{1,40}$/.test(item.id) && !ids.has(item.id) ? item.id : null;
            if (!id) {
                id = "c-" + slug(name);
                for (let n = 2; ids.has(id) || list.some((other) => other !== item && other?.id === id); n++) id = "c-" + slug(name) + "-" + n;
            }
            ids.add(id);
            services.push({id, name, address, icon});
        }
        return JSON.stringify(services);
    } catch {
        return null;
    }
};

export const parseCustomServices = (value) => {
    try {
        const list = JSON.parse(value || "[]");
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
};
