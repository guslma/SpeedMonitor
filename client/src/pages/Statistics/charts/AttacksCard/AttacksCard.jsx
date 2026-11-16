import {useEffect, useMemo, useState} from "react";
import {t} from "i18next";
import StatisticContainer from "@/pages/Statistics/components/StatisticContainer";
import {jsonRequest} from "@/common/utils/RequestUtil";
import {countryName} from "@/common/utils/ServiceUtil";
import Globe from "@/common/components/Globe";
import AttacksHistory, {compact} from "@/pages/Map/AttacksHistory";
import "./styles.sass";

// The globe of attacks around the world, turning; the modal has the details
export const AttacksCard = ({onClick}) => {
    const [attacks, setAttacks] = useState(null);

    useEffect(() => {
        const load = () => jsonRequest("/map/attacks").then(setAttacks).catch(() => {});
        load();
        const timer = setInterval(load, 60 * 60 * 1000);
        return () => clearInterval(timer);
    }, []);

    // While the server is still placing addresses on their cities, asks again to show them
    useEffect(() => {
        if (!(attacks?.pending >= 20)) return;
        const timer = setTimeout(() => jsonRequest("/map/attacks").then(setAttacks).catch(() => {}), 70 * 1000);
        return () => clearTimeout(timer);
    }, [attacks]);

    const spots = useMemo(() => [...attacks?.countrySpots || [], ...attacks?.sources || []], [attacks]);
    const top = attacks?.countries?.[0];
    const leaders = (attacks?.countries || []).slice(0, 5);

    return (
        <StatisticContainer title={t("dashboard.cards.attacks")} onClick={onClick}>
            <div className="attacks-card">
                <div className="attacks-card-body">
                <div className="attacks-card-globe"><Globe data={null} attacks={spots} compact/></div>
                <div className="attacks-card-side">
                {attacks?.total && <p>
                    <strong>{attacks.today
                        ? t("map.attacks.today", {addresses: attacks.today.addresses.toLocaleString(), attempts: compact(attacks.today.attempts)})
                        : t("map.attacks.total", {addresses: attacks.total.addresses.toLocaleString(), countries: attacks.total.countries})}</strong>
                    {top && <span className="attacks-card-top">{t("map.attacks.card_top", {country: countryName(top.cc, top.country)})}</span>}
                </p>}
                {attacks?.error && !attacks?.sources?.length && <p>{t("map.attacks.failed")}</p>}
                {/* Beside the globe, when the card is wide: where most come from, as long as the first one */}
                {leaders.length > 0 && <div className="attacks-card-countries">
                    <span className="attacks-card-label">{t("map.attacks.countries")}</span>
                    {leaders.map((country) => (
                        <div className="attacks-card-country" key={country.cc}>
                            <span>{countryName(country.cc, country.country)}</span>
                            <span>{compact(country.attacks)}</span>
                            <i style={{width: `${Math.max(3, country.attacks / leaders[0].attacks * 100)}%`}}/>
                        </div>
                    ))}
                </div>}
                {/* Only when the card has room for it (see the styles): tall, under the globe; wide, beside it */}
                {attacks?.daily?.length > 0 && <div className="attacks-card-history"><AttacksHistory daily={attacks.daily} compact/></div>}
                </div>
                </div>
            </div>
        </StatisticContainer>
    );
};

export default AttacksCard;
