import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faGaugeHigh, faSpinner} from "@fortawesome/free-solid-svg-icons";
import {t} from "i18next";
import {useState} from "react";
import {jsonRequest, postRequest} from "@/common/utils/RequestUtil";
import "./styles.sass";

// Runs a speed test now and gives its ping, download and upload, to fill in the optimal values.
// beforeRun: what has to be saved first (in the welcome, the provider chosen a step before).
export const ConnectionTestButton = ({onResult, beforeRun, className = ""}) => {
    const [running, setRunning] = useState(false);
    const [error, setError] = useState(null);

    const run = async () => {
        setRunning(true);
        setError(null);
        try {
            if (beforeRun) await beforeRun();
            // The answer comes when the test is over
            const res = await postRequest("/speedtests/run");
            if (res.status === 409) throw new Error(t("connection_test.busy"));
            if (!res.ok) throw new Error(t("connection_test.failed"));
            const [test] = await jsonRequest("/speedtests?limit=1");
            if (!test || test.ping < 0 || test.download < 0) throw new Error(t("connection_test.failed"));
            onResult({ping: Math.ceil(test.ping), download: Math.floor(test.download), upload: Math.floor(test.upload)});
        } catch (e) {
            setError(e.message || t("connection_test.failed"));
        } finally {
            setRunning(false);
        }
    };

    return (
        <div className={`connection-test ${className}`}>
            <button type="button" className="dialog-btn" onClick={run} disabled={running}>
                <FontAwesomeIcon icon={running ? faSpinner : faGaugeHigh} spin={running}/>
                <span>{running ? t("connection_test.running") : t("connection_test.button")}</span>
            </button>
            <p className={`connection-test-hint ${error ? "error" : ""}`}>{error || t("connection_test.hint")}</p>
        </div>
    );
};
