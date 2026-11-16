import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {
    faCircleCheck, faCircleQuestion, faCircleXmark, faScrewdriverWrench, faTriangleExclamation, faWifi
} from "@fortawesome/free-solid-svg-icons";
import {describeItem, formatMs, formatSince, isAltered} from "@/common/utils/ServiceUtil";
import "./ServiceState.sass";

const ICONS = {ok: faCircleCheck, warn: faTriangleExclamation, down: faCircleXmark, maintenance: faScrewdriverWrench,
    offline: faWifi, waiting: faCircleQuestion};

const capital = (text) => text ? text.charAt(0).toUpperCase() + text.slice(1) : text;

// The state at a glance: a check when all is fine, a warning when part of it has a problem (or a site is slow), an X
// when it is down, with only since when ("Há 6 dias") or, for a site added by hand, how fast it answered. The whole
// sentence stays in the tooltip and for screen readers.
export const ServiceState = ({item}) => {
    const state = item.kind === "custom" && item.state === "up" && isAltered(item) ? "slow" : item.state;
    const level = {up: "ok", minor: "warn", slow: "warn", major: "down", down: "down", maintenance: "maintenance",
        offline: "offline"}[state] || "waiting";

    let text = null;
    if (item.kind === "custom" && (level === "ok" || level === "warn")) text = formatMs(item.ms);
    else if (["warn", "down", "maintenance"].includes(level)) text = capital(formatSince(item.since));
    else if (level === "offline" || level === "waiting") text = describeItem(item);

    return (
        <span className={"service-badge service-badge-" + level} title={describeItem(item)} aria-label={describeItem(item)}>
            <FontAwesomeIcon icon={ICONS[level]}/>
            {text && <span aria-hidden="true">{text}</span>}
        </span>
    );
};

export default ServiceState;
