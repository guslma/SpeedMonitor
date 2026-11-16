import {useEffect, useState} from "react";
import {t} from "i18next";
import StatisticContainer from "@/pages/Statistics/components/StatisticContainer";
import {jsonRequest} from "@/common/utils/RequestUtil";
import {describeEverything, describeItem, formatMs, mergeServices, officialNotice, shortName} from "@/common/utils/ServiceUtil";
import ServiceLogo from "@/common/components/ServiceLogo";
import ServiceState from "@/pages/Services/ServiceState";
import "./styles.sass";

// Is WhatsApp, YouTube, Pix... working? The ones with a problem first, one per line (down, unstable, slower than
// usual, maintenance), then a chip for each of the others: checked from here with how fast it answered, or what the
// company says on its official page.
export const ServicesCard = ({onClick}) => {
    const [data, setData] = useState(null);

    useEffect(() => {
        const load = () => jsonRequest("/services").then(setData).catch(() => {});
        load();
        const timer = setInterval(load, 60 * 1000);
        return () => clearInterval(timer);
    }, []);

    const items = mergeServices(data);
    const problems = items.filter((item) => item.rank < 3).sort((a, b) => a.rank - b.rank);
    const others = items.filter((item) => item.rank === 3);
    const overall = !data ? {tone: "waiting", text: t("services.summary.waiting")}
        : !data.monitor ? {tone: "offline", text: t("services.monitor_off")} : describeEverything(items);

    return (
        <StatisticContainer title={t("dashboard.cards.services")} onClick={onClick}>
            <div className="services-card">
                <p className={"services-card-summary services-card-" + overall.tone}>{overall.text}</p>
                {data?.monitor && problems.length > 0 && (
                    <div className="services-card-problems">
                        {problems.map((item) => (
                            <div className="services-card-problem" key={item.kind + item.id} style={{borderColor: item.color}}
                                 title={item.kind === "official" ? officialNotice(item) || undefined : undefined}>
                                <ServiceLogo kind={item.kind === "custom" ? "c" : "o"} id={item.id} name={item.name} icon={item.icon}/>
                                <span className={"services-card-dot" + (item.rank === 0 ? " service-dot-down" : "")}
                                      style={{background: item.color}}/>
                                <strong>{shortName(item.name)}</strong>
                                <ServiceState item={item}/>
                            </div>
                        ))}
                    </div>
                )}
                <div className="services-card-grid">
                    {others.map((item) => (
                        <div className="services-card-item" key={item.kind + item.id} title={item.name + " · " + describeItem(item)}>
                            <ServiceLogo kind={item.kind === "custom" ? "c" : "o"} id={item.id} name={item.name} icon={item.icon}/>
                            <span className="services-card-dot" style={{background: item.color}}/>
                            <span className="services-card-name">{shortName(item.name)}</span>
                            {item.kind === "custom" && <span className="services-card-ms">{formatMs(item.ms)}</span>}
                        </div>
                    ))}
                </div>
            </div>
        </StatisticContainer>
    );
};

export default ServicesCard;
