import {useEffect, useState} from "react";
import {t} from "i18next";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {
    faCircleCheck, faCircleQuestion, faCircleXmark, faScrewdriverWrench, faTriangleExclamation, faWifi
} from "@fortawesome/free-solid-svg-icons";
import StatisticContainer from "@/pages/Statistics/components/StatisticContainer";
import {jsonRequest} from "@/common/utils/RequestUtil";
import {describeEverything, describeItem, formatMs, isAltered, mergeServices, officialNotice, shortName} from "@/common/utils/ServiceUtil";
import ServiceLogo from "@/common/components/ServiceLogo";
import "./styles.sass";

const ICONS = {ok: faCircleCheck, warn: faTriangleExclamation, down: faCircleXmark, maintenance: faScrewdriverWrench,
    offline: faWifi, waiting: faCircleQuestion};

const level = (item) => {
    const state = item.kind === "custom" && item.state === "up" && isAltered(item) ? "slow" : item.state;
    return {up: "ok", minor: "warn", slow: "warn", major: "down", down: "down", maintenance: "maintenance",
        offline: "offline"}[state] || "waiting";
};

// Is WhatsApp, YouTube, Pix... working? One chip per service, all the same size, in the order the user arranged; the
// ones with a problem framed in their color; a check when it works, a warning when part of it has a problem (or a site is slow), an X when down.
// The full sentence (and since when) is in the tooltip.
export const ServicesCard = ({onClick}) => {
    const [data, setData] = useState(null);

    useEffect(() => {
        const load = () => jsonRequest("/services").then(setData).catch(() => {});
        load();
        const timer = setInterval(load, 60 * 1000);
        return () => clearInterval(timer);
    }, []);

    const items = mergeServices(data);
    // Only while there is nothing to show: waiting for the first check, or the monitor is off
    const notice = !data ? {tone: "waiting", text: t("services.summary.waiting")}
        : !data.monitor ? {tone: "offline", text: t("services.monitor_off")}
        : !items.length ? describeEverything(items) : null;

    const chip = (item, alert) => {
        const tip = item.name + " · " + describeItem(item) + (alert && item.kind === "official" && officialNotice(item) ? " · " + officialNotice(item) : "");
        return (
            <div className={"services-card-item" + (alert ? " services-card-alert" : "")} key={item.kind + item.id}
                 style={alert ? {borderColor: item.color} : undefined} title={tip}>
                <ServiceLogo kind={item.kind === "custom" ? "c" : "o"} id={item.id} name={item.name} icon={item.icon}/>
                <FontAwesomeIcon icon={ICONS[level(item)]} className={"services-card-state" + (item.rank === 0 ? " service-dot-down" : "")}
                                 style={{color: item.color}} aria-label={describeItem(item)}/>
                <span className="services-card-name">{shortName(item.name)}</span>
                {item.kind === "custom" && <span className="services-card-ms">{formatMs(item.ms)}</span>}
            </div>
        );
    };

    return (
        <StatisticContainer title={t("dashboard.cards.services")} onClick={onClick}>
            <div className="services-card">
                {notice && <p className={"services-card-summary services-card-" + notice.tone}>{notice.text}</p>}
                <div className="services-card-grid">
                    {items.map((item) => chip(item, Boolean(data?.monitor) && item.rank < 3))}
                </div>
            </div>
        </StatisticContainer>
    );
};

export default ServicesCard;
