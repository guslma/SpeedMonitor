import {useContext, useEffect, useRef, useState} from "react";
import {t} from "i18next";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faArrowsRotate, faArrowUpRightFromSquare, faBars, faListCheck, faPen, faPlus, faXmark} from "@fortawesome/free-solid-svg-icons";
import {jsonRequest, patchRequest, postRequest} from "@/common/utils/RequestUtil";
import {ConfigContext} from "@/common/contexts/Config";
import {ToastNotificationContext} from "@/common/contexts/ToastNotification";
import {describeEverything, mergeServices, officialColor, officialNotice, stateColor} from "@/common/utils/ServiceUtil";
import ServiceLogo from "@/common/components/ServiceLogo";
import ServicePicker from "./ServicePicker";
import CustomServiceForm from "./CustomServiceForm";
import ServiceState from "./ServiceState";
import "./styles.sass";

const REFRESH = 60 * 1000;

// The address as people write it: the site without https:// and www, or the device's name or IP
const shownAddress = (address) => {
    if (!/^https?:\/\//i.test(address)) return address;
    try {
        const url = new URL(address);
        return url.host.replace(/^www\./, "") + (url.pathname === "/" ? "" : url.pathname);
    } catch {
        return address;
    }
};

// The last 24 hours, one bar per hour, the oldest on the left (no internet that hour: gray)
const HourBars = ({hours, color}) => (
    <div className="service-hours" aria-hidden="true">
        {(hours || []).map((state, index) => <span key={index} style={{background: state === "offline" || state === "unknown" ? stateColor("offline") : color(state)}}
                                                   className={state ? "" : "service-hour-empty"}/>)}
    </div>
);

// One line of the list: the logo, the name, where the information comes from (added by hand and checked from here,
// or the company's own notice, with its official page beside the name), the state, and the last 24 hours
// grip: the handle to move it (only the ones without a problem: those stay on top until it is solved), or null
const ServiceRow = ({item, onEdit, grip, dragging}) => {
    const problem = item.rank < 3;
    const notice = item.kind === "official" ? officialNotice(item) : null;
    return (
        <div className={"service-row service-row-" + item.kind + (grip !== undefined ? " service-row-sortable" : "")
            + (dragging ? " service-row-dragging" : "")} data-service={item.id}>
            {grip !== undefined && (grip ? <button className="service-grip" title={t("services.reorder")} aria-label={t("services.reorder") + ": " + item.name}
                                                   onPointerDown={grip.onPointerDown} onKeyDown={grip.onKeyDown}>
                <FontAwesomeIcon icon={faBars}/>
            </button> : <span className="service-grip-space"/>)}
            <ServiceLogo kind={item.kind === "custom" ? "c" : "o"} id={item.id} name={item.name} size="2.2rem" icon={item.icon}/>
            <div className="service-text">
                <strong>
                    <span className={"service-dot" + (item.rank === 0 ? " service-dot-down" : "")} style={{background: item.color}}/>
                    {item.name}
                    {onEdit && <button className="service-edit" onClick={() => onEdit(item.id)}
                                       title={t("services.custom.edit_title")} aria-label={t("services.custom.edit_title") + ": " + item.name}>
                        <FontAwesomeIcon icon={faPen}/>
                    </button>}
                    {item.kind === "official" && <a className="service-edit" href={item.link || item.url} target="_blank" rel="noreferrer"
                                                    title={t("services.official.open_page")} aria-label={t("services.official.open_page") + ": " + item.name}>
                        <FontAwesomeIcon icon={faArrowUpRightFromSquare}/>
                    </a>}
                </strong>
                {item.kind === "custom"
                    ? <span><span className="service-source">{t("services.source.custom")} · </span>{shownAddress(item.address)}</span>
                    : <span className={notice && problem ? "official-notice" : ""} title={notice || undefined}>
                        {notice && problem ? `${t("services.official.notice")}: ${notice}` : notice || t("services.source.official")}</span>}
            </div>
            <div className="service-state">
                <ServiceState item={item}/>
            </div>
            <HourBars hours={item.hours} color={item.kind === "custom" ? stateColor : officialColor}/>
        </div>
    );
};

// Opened from the dashboard card, in a modal: every service chosen, the ones with a problem on top
export const Services = () => {
    const [config, reloadConfig] = useContext(ConfigContext);
    const updateToast = useContext(ToastNotificationContext);
    const [data, setData] = useState(null);
    const [checking, setChecking] = useState(false);
    const [picking, setPicking] = useState(false);
    // The site or device being added ("new") or changed (its id)
    const [adding, setAdding] = useState(null);
    const canEdit = !config.viewMode;

    const load = () => jsonRequest("/services").then(setData).catch(() => {});

    useEffect(() => {
        load();
        const timer = setInterval(load, REFRESH);
        return () => clearInterval(timer);
    }, []);

    const checkNow = async () => {
        setChecking(true);
        try {
            const res = await postRequest("/services/check");
            if (res.ok) setData(await res.json());
        } finally {
            setChecking(false);
        }
    };

    const toggleMonitor = async () => {
        const res = await patchRequest("/config/serviceMonitor", {value: data.monitor ? "false" : "true"}).catch(() => null);
        if (res?.ok) setTimeout(load, 500);
    };

    // The order the user arranged; while dragging it changes here first and is saved when the row is let go
    const [order, setOrder] = useState(null);
    const [dragging, setDragging] = useState(null);
    const orderRef = useRef(null);
    orderRef.current = order;
    useEffect(() => {
        if (!dragging && data?.order) setOrder(data.order);
    }, [data]);

    const saveOrder = async (next) => {
        const res = await patchRequest("/config/serviceOrder", {value: JSON.stringify(next)}).catch(() => null);
        if (!res?.ok) {
            updateToast(t("services.reorder_error"), "red", faXmark);
            setOrder(data?.order || null);
        } else setData((current) => current && {...current, order: next});
    };

    const items = mergeServices(data && {...data, order: order || data.order});
    const problems = items.filter((item) => item.rank < 3).sort((a, b) => a.rank - b.rank);
    const fine = items.filter((item) => item.rank === 3);

    // Puts one service in place of another, in the whole order (the ones with a problem keep their own place there)
    const moveTo = (list, id, target) => {
        const next = list.filter((other) => other !== id);
        const at = next.indexOf(target);
        next.splice(list.indexOf(id) < list.indexOf(target) ? at + 1 : at, 0, id);
        return next;
    };

    // The nearest part of the modal that scrolls, to follow the finger or the mouse near its top or bottom
    const scroller = (element) => {
        for (let node = element?.parentElement; node; node = node.parentElement) {
            const style = getComputedStyle(node).overflowY;
            if ((style === "auto" || style === "scroll") && node.scrollHeight > node.clientHeight) return node;
        }
        return null;
    };

    const gripFor = (item) => ({
        onPointerDown: (event) => {
            event.preventDefault();
            const handle = event.currentTarget;
            handle.setPointerCapture(event.pointerId);
            const box = scroller(handle);
            setDragging(item.id);
            const move = (moved) => {
                const row = document.elementFromPoint(moved.clientX, moved.clientY)?.closest(".service-row-sortable");
                const over = row?.dataset.service;
                if (over && over !== item.id && fine.some((other) => other.id === over))
                    setOrder((current) => moveTo(current, item.id, over));
                if (box) {
                    const area = box.getBoundingClientRect();
                    if (moved.clientY < area.top + 60) box.scrollBy(0, -12);
                    else if (moved.clientY > area.bottom - 60) box.scrollBy(0, 12);
                }
            };
            const up = () => {
                handle.removeEventListener("pointermove", move);
                handle.removeEventListener("pointerup", up);
                handle.removeEventListener("pointercancel", up);
                setDragging(null);
                if (JSON.stringify(orderRef.current) !== JSON.stringify(data?.order)) saveOrder(orderRef.current);
            };
            handle.addEventListener("pointermove", move);
            handle.addEventListener("pointerup", up);
            handle.addEventListener("pointercancel", up);
        },
        // The arrows move it one place up or down
        onKeyDown: (event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            const index = fine.findIndex((other) => other.id === item.id);
            const target = fine[index + (event.key === "ArrowUp" ? -1 : 1)];
            if (!target) return;
            const next = moveTo(order, item.id, target.id);
            setOrder(next);
            saveOrder(next);
            requestAnimationFrame(() => document.querySelector(`[data-service="${item.id}"] .service-grip`)?.focus());
        }
    });
    const overall = describeEverything(items);

    return (
        <div className="services-page">
            <div className="services-intro">
                <h1>{t("services.title")}</h1>
                <p>{t("services.description")}</p>
            </div>

            {canEdit && data && !picking && !adding && <div className="services-toolbar">
                <div className="services-actions">
                    <button className="dialog-btn" onClick={() => setPicking(true)}>
                        <FontAwesomeIcon icon={faListCheck}/> {t("services.choose")}
                    </button>
                    <button className="dialog-btn" onClick={() => setAdding("new")}>
                        <FontAwesomeIcon icon={faPlus}/> {t("services.custom.button")}
                    </button>
                    <button className="dialog-btn" onClick={checkNow} disabled={checking || !data.monitor}>
                        <FontAwesomeIcon icon={faArrowsRotate} spin={checking}/> {t("services.check_now")}
                    </button>
                </div>
            </div>}

            {adding ? <CustomServiceForm editing={adding === "new" ? null : adding} onClose={() => setAdding(null)} onSaved={() => {
                setAdding(null);
                reloadConfig();
                updateToast(t("dropdown.changes_applied"), "green", faPen);
                checkNow();
            }}/> : picking ? <ServicePicker onClose={() => setPicking(false)} onSaved={() => {
                setPicking(false);
                reloadConfig();
                updateToast(t("dropdown.changes_applied"), "green", faPen);
                checkNow();
            }}/> : <>
                {data && !data.monitor && (
                    <div className="services-banner services-banner-offline">
                        <span>{t("services.monitor_off")}</span>
                        {canEdit && <button className="dialog-btn" onClick={toggleMonitor}>{t("services.turn_on")}</button>}
                    </div>
                )}
                {data && data.monitor && <div className={"services-banner services-banner-" + overall.tone}>{overall.text}</div>}

                {data && <div className="services-list">
                    {items.length === 0 && <p className="services-note">{t("services.empty")}</p>}
                    {[...problems, ...fine].map((item) => <ServiceRow key={item.kind + item.id} item={item}
                                                                              onEdit={canEdit && item.kind === "custom" ? setAdding : null}
                                                                              grip={!canEdit || items.length < 2 ? undefined : item.rank < 3 ? null : gripFor(item)}
                                                                              dragging={dragging === item.id}/>)}
                    {items.length > 0 && <p className="services-note">{t("services.note")}</p>}
                </div>}
                {canEdit && data?.monitor && <button className="services-link" onClick={toggleMonitor}>{t("services.turn_off")}</button>}
            </>}
        </div>
    );
};

export default Services;
