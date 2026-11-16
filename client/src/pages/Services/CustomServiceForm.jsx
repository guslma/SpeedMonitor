import {useContext, useRef, useState} from "react";
import {t} from "i18next";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faCheck, faImage, faTrash, faXmark} from "@fortawesome/free-solid-svg-icons";
import {patchRequest} from "@/common/utils/RequestUtil";
import {ConfigContext} from "@/common/contexts/Config";
import {ToastNotificationContext} from "@/common/contexts/ToastNotification";
import {CUSTOM_ICONS} from "@/common/utils/customIcons";
import ServiceLogo, {forgetLogo} from "@/common/components/ServiceLogo";

const MAX = 20;
const IMAGE_SIZE = 96;
const MAX_IMAGE = 80000;

// The sites and devices added by hand, as saved (with the images the user sent)
export const customList = (config) => {
    try {
        const list = JSON.parse(config.customServices || "[]");
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
};

// An address with http(s), or a name with a dot outside the local network, is a site; the rest is a device
const isSite = (address) => /^https?:\/\//i.test(address.trim())
    || (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(address.trim()) && !/^[\d.]+$/.test(address.trim())
        && !/\.(local|lan|home|internal|arpa|localdomain)$/i.test(address.trim()));

// The picture the user chose, made small (96 px, the whole picture fits) so it can be kept with the settings
const shrink = (file) => new Promise((done, fail) => {
    const image = new Image();
    image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = IMAGE_SIZE;
        const scale = Math.min(IMAGE_SIZE / image.width, IMAGE_SIZE / image.height);
        const width = image.width * scale, height = image.height * scale;
        canvas.getContext("2d").drawImage(image, (IMAGE_SIZE - width) / 2, (IMAGE_SIZE - height) / 2, width, height);
        URL.revokeObjectURL(image.src);
        const png = canvas.toDataURL("image/png");
        done(png.length <= MAX_IMAGE ? png : canvas.toDataURL("image/jpeg", 0.85));
    };
    image.onerror = fail;
    image.src = URL.createObjectURL(file);
});

// Adding a site or a device (or changing one): its name, its address and the icon it shows
export const CustomServiceForm = ({editing, onClose, onSaved}) => {
    const [config] = useContext(ConfigContext);
    const updateToast = useContext(ToastNotificationContext);
    const list = customList(config);
    const current = editing ? list.find((item) => item.id === editing) : null;
    const [name, setName] = useState(current?.name || "");
    const [address, setAddress] = useState(current ? current.address.replace(/^https:\/\/([^/]+)\/$/, "$1") : "");
    const [icon, setIcon] = useState(current?.icon || "auto");
    const [saving, setSaving] = useState(false);
    const file = useRef(null);
    const site = isSite(address);

    const save = async (next) => {
        setSaving(true);
        const res = await patchRequest("/config/customServices", {value: JSON.stringify(next)}).catch(() => null);
        setSaving(false);
        if (!res?.ok) return updateToast(t("services.custom.error"), "red", faXmark);
        if (current) forgetLogo("c:" + current.id);
        onSaved();
    };

    const submit = (event) => {
        event.preventDefault();
        if (!name.trim() || !address.trim()) return;
        const item = {...current && {id: current.id}, name: name.trim(), address: address.trim(), icon};
        save(current ? list.map((other) => other.id === current.id ? item : other) : [...list, item]);
    };

    const pickImage = async (event) => {
        const chosen = event.target.files?.[0];
        event.target.value = "";
        if (!chosen) return;
        try {
            const image = await shrink(chosen);
            if (image.length > MAX_IMAGE) return updateToast(t("services.custom.image_big"), "red", faXmark);
            setIcon(image);
        } catch {
            updateToast(t("services.custom.image_error"), "red", faXmark);
        }
    };

    const preview = icon === "image" ? undefined : icon;
    const options = ["auto", ...Object.keys(CUSTOM_ICONS).map((key) => "fa:" + key)];

    return (
        <form className="custom-form" onSubmit={submit}>
            <h2>{current ? t("services.custom.edit_title") : t("services.custom.add_title")}</h2>
            <p className="official-picker-hint">{t("services.custom.hint")}</p>

            <div className="custom-fields">
                <div className="custom-preview">
                    <ServiceLogo kind="c" id={current?.id || "new"} name={name || "?"} size="3.6rem"
                                 icon={icon === "auto" && !current ? "fa:globe" : preview}/>
                </div>
                <label>
                    <span>{t("services.custom.name")}</span>
                    <input className="dialog-input" value={name} maxLength={30} required autoFocus={!current}
                           placeholder={t("services.custom.name_placeholder")} onChange={(event) => setName(event.target.value)}/>
                </label>
                <label>
                    <span>{t("services.custom.address")}</span>
                    <input className="dialog-input" value={address} maxLength={300} required inputMode="url" autoCapitalize="off" spellCheck={false}
                           placeholder={t("services.custom.address_placeholder")} onChange={(event) => setAddress(event.target.value)}/>
                    {address.trim() && <small>{site ? t("services.custom.as_site") : t("services.custom.as_device")}</small>}
                </label>
            </div>

            <span className="custom-icons-label">{t("services.custom.icon")}</span>
            <div className="custom-icons" role="radiogroup" aria-label={t("services.custom.icon")}>
                {options.map((option) => (
                    <button type="button" key={option} role="radio" aria-checked={icon === option}
                            className={"custom-icon" + (icon === option ? " custom-icon-on" : "")}
                            title={option === "auto" ? t("services.custom.icon_auto") : option.slice(3)}
                            disabled={option === "auto" && !site} onClick={() => setIcon(option)}>
                        {option === "auto" ? <span className="custom-icon-auto">{t("services.custom.icon_auto")}</span>
                            : <FontAwesomeIcon icon={CUSTOM_ICONS[option.slice(3)]}/>}
                    </button>
                ))}
                <button type="button" className={"custom-icon custom-icon-upload" + (icon.startsWith("data:") || icon === "image" ? " custom-icon-on" : "")}
                        onClick={() => file.current?.click()} title={t("services.custom.icon_image")}>
                    <FontAwesomeIcon icon={faImage}/> <span>{t("services.custom.icon_image")}</span>
                </button>
                <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" hidden onChange={pickImage}/>
            </div>

            <div className="services-edit-actions official-picker-actions">
                {current ? <button type="button" className="dialog-btn custom-remove" disabled={saving}
                                   onClick={() => save(list.filter((item) => item.id !== current.id))}>
                    <FontAwesomeIcon icon={faTrash}/> {t("services.custom.remove")}
                </button> : <span className="official-picker-count">{t("services.custom.count", {count: list.length, max: MAX})}</span>}
                <span className="custom-spacer"/>
                <button type="button" className="dialog-btn" onClick={onClose}>{t("dashboard.cancel")}</button>
                <button type="submit" className="dialog-btn services-save" disabled={saving || !name.trim() || !address.trim()
                    || (!current && list.length >= MAX)}>
                    <FontAwesomeIcon icon={faCheck}/> {current ? t("dashboard.save") : t("services.custom.add")}
                </button>
            </div>
        </form>
    );
};

export default CustomServiceForm;
