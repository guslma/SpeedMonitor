import {Dialog} from "@/common/contexts/Dialog";
import "./styles.sass";
import {useContext, useState} from "react";
import Greetings from "./steps/Greetings";
import ProviderChooser from "./steps/ProviderChooser";
import DataHelper from "./steps/DataHelper";
import OoklaLicense from "./steps/OoklaLicense";
import {patchRequest} from "@/common/utils/RequestUtil";
import {ConfigContext} from "@/common/contexts/Config";
import {t} from "i18next";

export const WelcomeDialog = ({open, onClose}) => {
    const [config, reloadConfig] = useContext(ConfigContext);
    const [step, setStep] = useState(1);
    const [provider, setProvider] = useState("ookla");
    const [ping, setPing] = useState(parseInt(config.ping) || 0);
    const [download, setDownload] = useState(parseInt(config.download) || 0);
    const [upload, setUpload] = useState(parseInt(config.upload) || 0);
    const [animating, setAnimating] = useState(false);

    const finish = async (close) => {
        await patchRequest("/config/provider", {value: provider});
        if (config.previewMode) {
            localStorage.setItem("welcomeShown", "true");
        } else {
            await patchRequest("/config/ping", {value: ping});
            await patchRequest("/config/download", {value: download});
            await patchRequest("/config/upload", {value: upload});
        }
        reloadConfig();
        close();
    };

    // The Ookla license comes before the optimal values, so the connection test there can use Ookla
    const last = provider === "ookla" ? 4 : 3;
    const dataStep = last;

    const continueStep = (close) => {
        if (step === last) {
            finish(close);
        } else {
            setAnimating(true);
            setStep(step + 1);
            setTimeout(() => setAnimating(false), 500);
        }
    };

    return (
        <Dialog open={open} onClose={onClose} className="welcome-dialog" disableClose>
            {({forceClose}) => (
                <div className="welcome-banner">
                    <div className={`welcome-inner ${animating ? 'slide-in' : ''}`}>
                        {step === 1 && <Greetings/>}
                        {step === 2 && <ProviderChooser provider={provider} setProvider={setProvider}/>}
                        {step === 3 && provider === "ookla" && <OoklaLicense/>}
                        {step === dataStep && <DataHelper ping={ping} setPing={setPing} download={download}
                                                          setDownload={setDownload} upload={upload} setUpload={setUpload}
                                                          provider={provider}/>}
                    </div>
                    <div className="welcome-actions">
                        <h3>{t("welcome.step")} {step}/{last}</h3>
                        <button className="dialog-btn" onClick={() => continueStep(forceClose)}>
                            {step === last ? t("dialog.done") : t("dialog.continue")}
                        </button>
                    </div>
                </div>
            )}
        </Dialog>
    );
}
