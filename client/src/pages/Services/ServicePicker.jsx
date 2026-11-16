import {useContext, useEffect, useMemo, useState} from "react";
import {t} from "i18next";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faCheck, faMagnifyingGlass, faXmark} from "@fortawesome/free-solid-svg-icons";
import {jsonRequest, patchRequest} from "@/common/utils/RequestUtil";
import {ToastNotificationContext} from "@/common/contexts/ToastNotification";
import ServiceLogo from "@/common/components/ServiceLogo";

const MAX = 60;

// Lower case and without accents, so "musica" finds "Música"
const plain = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Every service the app knows, to tap the ones to follow; they show in the modal and in the dashboard card
export const ServicePicker = ({onClose, onSaved}) => {
    const updateToast = useContext(ToastNotificationContext);
    const [catalog, setCatalog] = useState(null);
    const [chosen, setChosen] = useState([]);
    const [filter, setFilter] = useState("popular");
    const [search, setSearch] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        jsonRequest("/services/catalog").then((result) => {
            setCatalog(result);
            setChosen(result.chosen);
        }).catch(() => setCatalog({error: true}));
    }, []);

    const shown = useMemo(() => {
        if (!catalog?.companies) return [];
        const query = plain(search.trim());
        return catalog.companies.filter((company) => query ? plain(company.name).includes(query)
            : filter === "all" ? true : filter === "popular" ? company.popular
                : filter === "chosen" ? chosen.includes(company.id) : company.category === filter);
    }, [catalog, filter, search, chosen]);

    const toggle = (id) => setChosen(chosen.includes(id) ? chosen.filter((item) => item !== id)
        : chosen.length >= MAX ? chosen : [...chosen, id]);

    const save = async () => {
        setSaving(true);
        const res = await patchRequest("/config/statusPages", {value: JSON.stringify(chosen)}).catch(() => null);
        setSaving(false);
        if (!res?.ok) return updateToast(t("services.picker.error"), "red", faXmark);
        onSaved();
    };

    const filters = ["popular", "chosen", "all", ...catalog?.categories || []];

    return (
        <div className="official-picker">
            <p className="official-picker-hint">{t("services.picker.hint", {max: MAX})}</p>
            <label className="official-search">
                <FontAwesomeIcon icon={faMagnifyingGlass}/>
                <input value={search} onChange={(event) => setSearch(event.target.value)}
                       placeholder={t("services.picker.search")} aria-label={t("services.picker.search")}/>
            </label>
            {!search && <div className="official-filters" role="tablist">
                {filters.map((item) => (
                    <button key={item} role="tab" aria-selected={filter === item}
                            className={"official-filter" + (filter === item ? " official-filter-on" : "")} onClick={() => setFilter(item)}>
                        {t("services.categories." + item)}
                        {item === "chosen" && <span className="official-filter-count">{chosen.length}</span>}
                    </button>
                ))}
            </div>}

            {!catalog && <p className="services-note">{t("map.loading")}</p>}
            {catalog?.error && <p className="services-note">{t("services.picker.failed")}</p>}
            {catalog?.companies && shown.length === 0 && <p className="services-note">
                {filter === "chosen" && !search ? t("services.picker.empty") : t("services.picker.none_found")}</p>}

            <div className="official-grid">
                {shown.map((company) => {
                    const on = chosen.includes(company.id);
                    return (
                        <button key={company.id} className={"official-tile" + (on ? " official-tile-on" : "")}
                                aria-pressed={on} onClick={() => toggle(company.id)}
                                disabled={!on && chosen.length >= MAX}>
                            <ServiceLogo kind="o" id={company.id} name={company.name} size="2.4rem"/>
                            <span>{company.name}</span>
                            {on && <i className="official-tile-check"><FontAwesomeIcon icon={faCheck}/></i>}
                        </button>
                    );
                })}
            </div>

            <div className="services-edit-actions official-picker-actions">
                <span className="official-picker-count">{t("services.picker.count", {count: chosen.length})}</span>
                <button className="dialog-btn" onClick={onClose}>{t("dashboard.cancel")}</button>
                <button className="dialog-btn services-save" onClick={save} disabled={saving || !catalog?.companies}>{t("dashboard.save")}</button>
            </div>
        </div>
    );
};

export default ServicePicker;
