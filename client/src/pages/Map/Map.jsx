import {useEffect, useMemo, useState} from "react";
import {t} from "i18next";
import {jsonRequest} from "@/common/utils/RequestUtil";
import {countryName} from "@/common/utils/ServiceUtil";
import Globe from "@/common/components/Globe";
import AttacksHistory, {compact} from "./AttacksHistory";
import "./styles.sass";

const ATTACKS_REFRESH = 60 * 60 * 1000;

// Opened from the attacks card, in a modal: the attacks around the world today, on the globe and in numbers
export const Map = () => {
    const [data, setData] = useState(null);
    const [attacks, setAttacks] = useState(null);

    useEffect(() => {
        const load = () => jsonRequest("/map/attacks").then(setAttacks).catch(() => setAttacks({error: true, sources: []}));
        load();
        const timer = setInterval(load, ATTACKS_REFRESH);
        return () => clearInterval(timer);
    }, []);

    // While the server is still placing addresses on their cities, asks again a little later to show them
    useEffect(() => {
        // (a handful that can never be located is not worth waiting for)
        if (!(attacks?.pending >= 20)) return;
        const timer = setTimeout(() => jsonRequest("/map/attacks").then(setAttacks).catch(() => {}), 70 * 1000);
        return () => clearTimeout(timer);
    }, [attacks]);

    // Only where this server is, to turn the globe to it
    useEffect(() => {
        jsonRequest("/map/home").then((home) => setData({home: home?.lat !== undefined ? home : null}))
            .catch(() => setData({home: null}));
    }, []);

    const attackSpots = useMemo(() => [...attacks?.countrySpots || [], ...attacks?.sources || []], [attacks]);

    return (
        <div className="map-page map-modal">
            <div className="map-intro">
                <h1>{t("map.attacks.title")}</h1>
                <p>{t("map.attacks.description")}</p>
            </div>

            {!data && <p className="map-empty">{t("map.loading")}</p>}

            {data && (
                <div className="map-layout">
                    <div className="map-globe">
                        <Globe data={data} attacks={attackSpots}/>
                        <div className="map-legend">
                            <span><i className="map-legend-attack"/>{t("map.legend.attack_city")}</span>
                            <span><i className="map-legend-attack map-legend-attack-country"/>{t("map.legend.attack_country")}</span>
                        </div>
                    </div>

                    <div className="map-lists">
                        <section className="map-attacks">
                            <h2>{t("map.attacks.summary")}</h2>
                            {attacks?.today ? <p className="map-attacks-total">
                                {t("map.attacks.today", {addresses: attacks.today.addresses.toLocaleString(), attempts: compact(attacks.today.attempts)})}
                            </p> : attacks?.total && <p className="map-attacks-total">
                                {t("map.attacks.total", {addresses: attacks.total.addresses.toLocaleString(), countries: attacks.total.countries})}
                            </p>}
                            <AttacksHistory daily={attacks?.daily}/>
                            {attacks?.pending >= 20 && <p className="map-note">{t("map.attacks.pending", {count: attacks.pending})}</p>}
                            {!attacks && <p className="map-none">{t("map.loading")}</p>}
                            {attacks?.error && !attacks.sources?.length && <p className="map-none">{t("map.attacks.failed")}</p>}
                            {attacks?.countries?.length > 0 && <>
                                <h3>{t("map.attacks.countries")}</h3>
                                {attacks.countries.slice(0, 8).map((country) => (
                                    <div className="map-row" key={country.cc}>
                                        <span className="map-dot map-dot-attack"/>
                                        <div className="map-row-text">
                                            <strong>{countryName(country.cc, country.country)}</strong>
                                            <span>{t("map.attacks.addresses", {count: country.addresses})}</span>
                                        </div>
                                        <span className="map-row-value">{country.attacks.toLocaleString()}</span>
                                    </div>
                                ))}
                            </>}
                            {attacks?.ports?.length > 0 && <>
                                <h3>{t("map.attacks.ports")}</h3>
                                <div className="map-ports">
                                    {attacks.ports.slice(0, 8).map((port) => (
                                        <span key={port.port} className="map-port">
                                            <strong>{port.port}</strong>{port.name && ` ${port.name}`}
                                            <small>{port.records.toLocaleString()}</small>
                                        </span>
                                    ))}
                                </div>
                            </>}
                            <p className="map-note">{t("map.attacks.source")}</p>
                        </section>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Map;
