import {useEffect, useState} from "react";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {jsonRequest} from "@/common/utils/RequestUtil";
import {CUSTOM_ICONS} from "@/common/utils/customIcons";
import "./styles.sass";

// The logos come from the server (which takes them from each company's site), asked together: every logo the
// screen needs in one request. Kept for the session, per server.
const cache = new Map();
const listeners = new Map();
let waiting = new Set();
let timer = null;

const node = () => localStorage.getItem("currentNode") || "0";
const cacheKey = (key) => node() + "|" + key;

const publish = (key, value) => {
    cache.set(cacheKey(key), value);
    (listeners.get(cacheKey(key)) || []).forEach((listener) => listener(value));
};

const ask = async (keys, attempt = 0) => {
    try {
        const {icons, pending} = await jsonRequest("/services/icons?keys=" + encodeURIComponent(keys.join(",")));
        Object.entries(icons || {}).forEach(([key, value]) => publish(key, value));
        // The server is still fetching some: asks for those again a little later
        if (pending?.length && attempt < 4) setTimeout(() => ask(pending, attempt + 1), 3000 + attempt * 3000);
        else pending?.forEach((key) => publish(key, null));
    } catch {
        keys.forEach((key) => publish(key, null));
    }
};

const request = (key) => {
    if (cache.has(cacheKey(key))) return;
    cache.set(cacheKey(key), undefined);
    waiting.add(key);
    clearTimeout(timer);
    timer = setTimeout(() => {
        const keys = [...waiting];
        waiting = new Set();
        for (let i = 0; i < keys.length; i += 200) ask(keys.slice(i, i + 200));
    }, 30);
};

// After a site's icon changed: asked again the next time it is shown
export const forgetLogo = (key) => cache.delete(cacheKey(key));

// A soft color from the name, for the letter shown while there is no logo
const hue = (name) => [...name].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7);

// kind "o": a company with an official status page; "c": a site or device added by hand, whose icon is "auto"
// (its site's logo), "image" (one the user sent, kept on the server), "fa:<name>" (one of the app's icons) or, while
// it is being chosen, the image itself
export const ServiceLogo = ({kind, id, name = "", size = "1.6rem", icon}) => {
    const key = kind + ":" + id;
    const own = kind === "c" && icon?.startsWith("fa:") ? CUSTOM_ICONS[icon.slice(3)] : null;
    const direct = icon?.startsWith("data:") ? icon : null;
    const [src, setSrc] = useState(() => cache.get(cacheKey(key)));

    useEffect(() => {
        if (own || direct) return;
        const full = cacheKey(key);
        const listener = (value) => setSrc(value);
        listeners.set(full, [...listeners.get(full) || [], listener]);
        setSrc(cache.get(full));
        request(key);
        return () => listeners.set(full, (listeners.get(full) || []).filter((item) => item !== listener));
    }, [key, icon]);

    if (own) return (
        <span className="service-logo service-logo-icon" style={{"--logo-size": size, "--logo-hue": hue(name)}} aria-hidden="true">
            <FontAwesomeIcon icon={own}/>
        </span>
    );

    return (
        <span className="service-logo" style={{"--logo-size": size, "--logo-hue": hue(name)}} aria-hidden="true">
            {direct || src ? <img src={direct || src} alt="" onError={() => setSrc(null)}/>
                : <span className={"service-logo-letter" + (src === undefined ? " service-logo-loading" : "")}>
                    {name.replace(/[^\p{L}\p{N}]/gu, "").charAt(0).toUpperCase()}</span>}
        </span>
    );
};

export default ServiceLogo;
