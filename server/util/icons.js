import fs from 'node:fs/promises';
import path from 'node:path';

// The logos of the services, taken from their own sites (the icon a browser shows for the site) and kept in
// data/icons, so each one is asked once a month. They go to the app as data addresses inside the JSON answer,
// which also works through another server and with a password.
const DIR = path.join("data", "icons");
const INDEX = path.join(DIR, "index.json");
const KEEP = 30 * 86400000;
// A failed lookup is tried again within the hour: some sites fail now and then when several logos load at once
const RETRY = 3600000;
const MAX_BYTES = 150 * 1024;
const PARALLEL = 6;
const HEADERS = {"user-agent": "Mozilla/5.0 (compatible; SpeedMonitor)", "accept": "text/html,image/*,*/*"};

let index = null;
let saving = null;
const loading = new Map();
const queue = [];
let active = 0;

const readIndex = async () => {
    if (index) return index;
    try {
        index = JSON.parse(await fs.readFile(INDEX, "utf8"));
    } catch {
        index = {};
    }
    return index;
};

const saveIndex = () => {
    if (saving) return;
    saving = setTimeout(async () => {
        saving = null;
        await fs.mkdir(DIR, {recursive: true}).catch(() => {});
        await fs.writeFile(INDEX, JSON.stringify(index)).catch(() => {});
    }, 1000);
};

// What kind of image the bytes are, from their first bytes (the type the site sends is not always right)
const sniff = (bytes) => {
    const head = bytes.subarray(0, 12);
    if (head[0] === 0x89 && head[1] === 0x50) return "image/png";
    if (head[0] === 0xff && head[1] === 0xd8) return "image/jpeg";
    if (head[0] === 0x47 && head[1] === 0x49) return "image/gif";
    if (head[0] === 0x00 && head[1] === 0x00 && head[2] === 0x01 && head[3] === 0x00) return "image/x-icon";
    if (head.toString("ascii", 0, 4) === "RIFF" && head.toString("ascii", 8, 12) === "WEBP") return "image/webp";
    const text = bytes.subarray(0, 1000).toString("utf8");
    if (/<svg[\s>]/i.test(text)) return "image/svg+xml";
    return null;
};

// The icons a page lists, the best first: big enough to look sharp (64 to 256 px), the apple touch icon is usually
// the plain logo in color; the pinned tab icon is one color only and is left out
const iconLinks = (html, base) => {
    const found = [];
    for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
        const rel = tag.match(/\brel\s*=\s*["']?([^"'>]+)/i)?.[1]?.toLowerCase() || "";
        if (!/\bicon\b|apple-touch-icon/.test(rel) || /mask-icon/.test(rel)) continue;
        const href = tag.match(/\bhref\s*=\s*["']?([^"'\s>]+)/i)?.[1];
        if (!href || href.startsWith("data:")) continue;
        const sizes = tag.match(/\bsizes\s*=\s*["']?([^"'>]+)/i)?.[1] || "";
        let size = parseInt(sizes) || (rel.includes("apple-touch-icon") ? 180 : /\.svg(\?|$)/i.test(href) ? 128 : 32);
        try {
            found.push({url: new URL(href.replace(/&amp;/g, "&"), base).toString(), size});
        } catch {
            // not an address
        }
    }
    const score = (size) => size >= 64 && size <= 256 ? 0 : size > 256 ? 1 : 2;
    return found.sort((a, b) => score(a.size) - score(b.size) || b.size - a.size);
};

// An .ico file holds the same icon in several sizes, often 200 KB or more: only the one that fits best is kept
// (about 128 px, the most colors), as a PNG when it is one, or as an .ico with just that size
const shrinkIco = (bytes) => {
    const count = bytes.readUInt16LE(4);
    const entries = [];
    for (let i = 0; i < count && 6 + i * 16 + 16 <= bytes.length; i++) {
        const at = 6 + i * 16;
        const size = bytes.readUInt32LE(at + 8), offset = bytes.readUInt32LE(at + 12);
        if (offset + size > bytes.length) continue;
        entries.push({width: bytes[at] || 256, bpp: bytes.readUInt16LE(at + 6), at, size, offset});
    }
    // (a big size kept as a bitmap does not fit, a smaller one is taken then)
    const fit = (entry) => entry.width <= 128 ? entry.width : 128 - (entry.width - 128) / 2;
    const best = entries.filter((entry) => entry.size + 22 <= MAX_BYTES).sort((a, b) => fit(b) - fit(a) || b.bpp - a.bpp)[0];
    if (!best) return null;
    const data = bytes.subarray(best.offset, best.offset + best.size);
    if (data[0] === 0x89 && data[1] === 0x50) return {type: "image/png", bytes: Buffer.from(data)};
    const header = Buffer.alloc(22);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(1, 4);
    bytes.copy(header, 6, best.at, best.at + 12);
    header.writeUInt32LE(22, 18);
    return {type: "image/x-icon", bytes: Buffer.concat([header, data])};
};

// The logos are shown on a light tile: an SVG that turns white in dark mode would disappear, so its dark mode rules go
const lightSvg = (bytes) => {
    const text = bytes.toString("utf8");
    let out = "", at = 0;
    for (const match of text.matchAll(/@media[^{]*prefers-color-scheme\s*:\s*dark[^{]*\{/gi)) {
        if (match.index < at) continue;
        let depth = 1, i = match.index + match[0].length;
        while (i < text.length && depth > 0) depth += text[i] === "{" ? 1 : text[i] === "}" ? -1 : 0, i++;
        out += text.slice(at, match.index);
        at = i;
    }
    return at ? Buffer.from(out + text.slice(at)) : bytes;
};

const getImage = async (url) => {
    const res = await fetch(url, {headers: HEADERS, redirect: "follow", signal: AbortSignal.timeout(8000)});
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!bytes.length || bytes.length > 2 * 1024 * 1024) return null;
    let image = sniff(bytes) && {type: sniff(bytes), bytes};
    if (image?.type === "image/x-icon") image = shrinkIco(bytes);
    if (image?.type === "image/svg+xml") image = {type: image.type, bytes: lightSvg(bytes)};
    return image && image.bytes.length <= MAX_BYTES ? image : null;
};

// Looks at each page in turn (the company's site, then its status page) and takes the first icon that loads
const findIcon = async (sources) => {
    for (const source of sources) {
        try {
            // The address of the logo itself (catalog "icon"): taken as it is
            if (/\.(ico|png|svg|webp|jpe?g)(\?|$)/i.test(source)) {
                const image = await getImage(source).catch(() => null);
                if (image) return image;
                continue;
            }
            const res = await fetch(source, {headers: HEADERS, redirect: "follow", signal: AbortSignal.timeout(8000)});
            const html = res.ok && (res.headers.get("content-type") || "").includes("html") ? (await res.text()).slice(0, 500000) : "";
            const candidates = [...iconLinks(html, res.url || source).map((link) => link.url), new URL("/favicon.ico", res.url || source).toString()];
            for (const candidate of [...new Set(candidates)].slice(0, 5)) {
                const image = await getImage(candidate).catch(() => null);
                if (image) return image;
            }
        } catch {
            // the next page
        }
    }
    return null;
};

const fileName = (key) => key.replace(/[^a-z0-9-]/gi, "_");

const fetchIcon = async (key, sources) => {
    const image = await findIcon(sources);
    const entry = {time: Date.now(), sources: sources.join(" ")};
    if (image) {
        await fs.mkdir(DIR, {recursive: true});
        await fs.writeFile(path.join(DIR, fileName(key)), image.bytes);
        entry.type = image.type;
    } else if (index[key]?.type && index[key].sources === entry.sources) entry.type = index[key].type;
    else entry.failed = true;
    index[key] = entry;
    saveIndex();
};

// Up to a few at a time, so opening the list of every company does not ask a hundred sites at once
const schedule = (key, sources) => {
    if (loading.has(key)) return loading.get(key);
    const promise = new Promise((done) => queue.push({key, sources, done})).finally(() => loading.delete(key));
    loading.set(key, promise);
    pump();
    return promise;
};

const pump = () => {
    while (active < PARALLEL && queue.length) {
        const {key, sources, done} = queue.shift();
        active++;
        fetchIcon(key, sources).catch(() => {}).finally(() => {
            active--;
            done();
            pump();
        });
    }
};

const isFresh = (entry, sources) => entry && entry.sources === sources.join(" ")
    && Date.now() - entry.time < (entry.failed ? RETRY : KEEP);

// items: [{key, sources}]. Answers the icons it already has (null when a site has none) and starts looking for
// the others; it waits a few seconds for those, and the ones still missing come back as pending.
export const getIcons = async (items, wait = 3000) => {
    await readIndex();
    const missing = items.filter(({key, sources}) => sources.length && !isFresh(index[key], sources));
    if (missing.length) {
        const all = Promise.all(missing.map(({key, sources}) => schedule(key, sources)));
        await Promise.race([all, new Promise((done) => setTimeout(done, wait))]);
    }
    const icons = {};
    const pending = [];
    for (const {key, sources} of items) {
        const entry = index[key];
        if (!sources.length) icons[key] = null;
        else if (!entry?.type) {
            // none yet: still looking, or the site has no icon
            if (entry?.failed && !loading.has(key)) icons[key] = null;
            else pending.push(key);
        } else {
            // (an old one is shown while a newer one is fetched)
            try {
                const bytes = await fs.readFile(path.join(DIR, fileName(key)));
                icons[key] = `data:${entry.type};base64,${bytes.toString("base64")}`;
            } catch {
                delete index[key];
                pending.push(key);
                schedule(key, sources);
            }
        }
    }
    return {icons, pending};
};
