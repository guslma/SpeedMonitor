import {useState} from "react";
import i18n, {t} from "i18next";
import "./AttacksHistory.sass";

// Big numbers short: 19,9 mi / 19.9M
export const compact = (value) => {
    try {
        return new Intl.NumberFormat(i18n.language, {notation: "compact", maximumFractionDigits: 1}).format(value);
    } catch {
        return value.toLocaleString();
    }
};

const dayName = (date) => {
    try {
        return new Intl.DateTimeFormat(i18n.language, {day: "2-digit", month: "2-digit", timeZone: "UTC"})
            .format(new Date(date + "T12:00:00Z"));
    } catch {
        return date;
    }
};

// Each of the last 30 days, a bar as tall as the number of addresses that attacked that day (today still going on,
// lighter). Pointing at a bar, or tapping it, shows that day's addresses and attempts below the chart.
// compact: the small one of the dashboard card, only to look at (each bar still says its day when pointed at)
export const AttacksHistory = ({daily, compact: small = false}) => {
    const [active, setActive] = useState(null);
    if (!daily?.length) return null;
    const max = Math.max(...daily.map((row) => row.addresses), 1);
    const last = daily.length - 1;
    const describe = (row, index) => t(index === last ? "map.attacks.history_today" : "map.attacks.history_day", {
        date: dayName(row.date), addresses: row.addresses.toLocaleString(), attempts: compact(row.attempts),
        // (React already escapes the text; this keeps the "/" of the date as it is)
        interpolation: {escapeValue: false}
    });
    const shown = active ?? last;

    if (small) return (
        <figure className="attacks-history attacks-history-compact">
            <figcaption>{t("map.attacks.history", {count: daily.length})}</figcaption>
            <div className="attacks-history-plot">
                <span className="attacks-history-max" aria-hidden="true">{compact(max)}</span>
                <div className="attacks-history-bars">
                    {daily.map((row, index) => (
                        <span key={row.date} title={describe(row, index)}
                              className={"attacks-history-bar" + (index === last ? " attacks-history-today" : "")}>
                            <span style={{height: `${Math.max(2, row.addresses / max * 100)}%`}}/>
                        </span>
                    ))}
                </div>
            </div>
            <div className="attacks-history-axis" aria-hidden="true">
                <span>{dayName(daily[0].date)}</span>
                <span>{t("map.attacks.history_now")}</span>
            </div>
        </figure>
    );

    return (
        <figure className="attacks-history">
            <figcaption>{t("map.attacks.history", {count: daily.length})}</figcaption>
            <div className="attacks-history-plot">
                <span className="attacks-history-max" aria-hidden="true">{compact(max)}</span>
                <div className="attacks-history-bars" onMouseLeave={() => setActive(null)}>
                    {daily.map((row, index) => (
                        <button type="button" key={row.date} aria-label={describe(row, index)}
                                className={"attacks-history-bar" + (index === last ? " attacks-history-today" : "")
                                    + (index === shown ? " attacks-history-active" : "")}
                                onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)}
                                onClick={() => setActive(index)}>
                            <span style={{height: `${Math.max(2, row.addresses / max * 100)}%`}}/>
                        </button>
                    ))}
                </div>
            </div>
            <div className="attacks-history-axis" aria-hidden="true">
                <span>{dayName(daily[0].date)}</span>
                <span>{t("map.attacks.history_now")}</span>
            </div>
            <p className="attacks-history-tip" aria-live="polite">{describe(daily[shown], shown)}</p>
        </figure>
    );
};

export default AttacksHistory;
