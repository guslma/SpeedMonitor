import config from '../models/Config.js';
import node from '../models/Node.js';
import test from '../models/Speedtests.js';
import recommendations from '../models/Recommendations.js';
import integration from '../models/IntegrationData.js';
import { triggerEvent } from './integrations.js';
import bcrypt from 'bcryptjs';
import * as timer from '../tasks/timer.js';
import cron from 'cron-validator';
import db from '../config/database.js';
import fs from 'node:fs';
import path from 'node:path';
import * as interfaces from '../util/loadInterfaces.js';
import { validateStatusPages } from '../util/statusCatalog.js';
import { validateCustomServices } from '../util/customServices.js';

const configDefaults = {
    ping: "25",
    download: "100",
    upload: "50",
    cron: "0 * * * *",
    scheduleOffset: "true",
    provider: "none",
    ooklaId: "none",
    libreId: "none",
    libreUrl: "none",
    password: "none",
    passwordLevel: "none",
    interface: "none",
    retentionDays: "365",
    planDownload: "none",
    planUpload: "none",
    router: "none",
    outageMonitor: "true",
    dashboardLayout: "default",
    // Own layouts for phones and for laptops and tablets; "none" uses dashboardLayout (the computer one)
    dashboardLayoutPhone: "none",
    dashboardLayoutLaptop: "none",
    // Whether the services are followed; which ones from the catalog of official status pages ("default" is a
    // starting list); and the sites and devices added by hand, checked from here
    serviceMonitor: "true",
    statusPages: "default",
    customServices: "[]",
    // The order the user put them in (ids of both kinds); the ones not in it go at the end
    serviceOrder: "[]",
    serverName: "none"
}

// The name shown in the header and in the server list, so instances monitored together can be told apart
export const MAX_SERVER_NAME = 40;

// The statistics page layout: the cards in order, each with a width in 24ths of the row (3 to 24),
// a height in quarters of a row (3 to 12) and whether it is shown. Layouts saved before 1.3 have whole rows instead.
const validateLayout = (value) => {
    if (value === "default") return value;
    try {
        const layout = JSON.parse(value);
        if (!Array.isArray(layout) || layout.length === 0 || layout.length > 30) return null;
        const cards = layout.map(({id, size, height, rows = 1, visible}) =>
            ({id, size, height: height === undefined && Number.isInteger(rows) ? rows * 4 : height, visible}));
        const valid = cards.every((card) => typeof card.id === "string" && /^[A-Za-z]{1,30}$/.test(card.id)
            && Number.isInteger(card.size) && card.size >= 3 && card.size <= 24
            && Number.isInteger(card.height) && card.height >= 3 && card.height <= 12
            && typeof card.visible === "boolean");
        return valid ? JSON.stringify(cards) : null;
    } catch {
        return null;
    }
}

const MAX_RETENTION_DAYS = 10000;

export const insertDefaults = async () => {
    let insert = [];
    for (let key in configDefaults) {
        if (key !== "interface" && !(await config.findOne({where: {key: key}})))
            insert.push({key: key, value: configDefaults[key]});

        if (key === "interface") {
            const ips = Object.keys(interfaces.interfaces);
            let ip = ips.length > 0 ? ips[0] : "none";

            if (!(await config.findOne({where: {key: key}})))
                insert.push({key: key, value: ip});
        }
    }

    await config.bulkCreate(insert, {validate: true});
}

export const listAll = async () => {
    return await config.findAll();
}

export const getValue = async (key) => {
    return (await config.findByPk(key))?.value;
}

export const updateValue = async (key, newValue) => {
    if ((await getValue(key)) === undefined) return undefined;

    triggerEvent("configUpdated", {key: key, value: key === "password" ? "protected" : newValue})
        .then(undefined);

    return await config.update({value: newValue}, {where: {key: key}});
}

export const getUsedStorage = async () => {
    let size = 0;

    if (process.env.DB_TYPE === "mysql") {
        const sizes = await db.query("SELECT table_name AS `Table`, ROUND((data_length + index_length), 2) AS `size` FROM information_schema.TABLES WHERE table_schema = ?;", {
            replacements: [process.env.DB_NAME],
            type: db.QueryTypes.SELECT
        });
        for (let i = 0; i < sizes.length; i++) {
            size += parseFloat(sizes[i].size);
        }
    } else {
        const STORAGE_PATH = path.join(process.cwd(), 'data', `storage${process.env.PREVIEW_MODE === "true" ? "_preview" : ""}.db`);

        size = fs.statSync(STORAGE_PATH).size;
    }

    return {size, testCount: await test.count()};
}

export const validateInput = async (key, value) => {
    if (!value?.toString()) return "You need to provide the new value";

    if ((key === "ping" || key === "download" || key === "upload") && /[^0-9.]/.test(value))
        return "You need to provide a number in order to change this";

    if ((key === "ooklaId" || key === "libreId") && (/[^0-9]/.test(value) && value !== "none"))
        return "You need to provide a number in order to change this";

    if (key === "libreUrl" && value !== "none") {
        try {
            new URL(value);
        } catch (e) {
            return "You need to provide a valid URL";
        }
    }

    if (key === "passwordLevel" && !["none", "read"].includes(value))
        return "You need to provide either none or read-access";

    if (["planDownload", "planUpload"].includes(key)) {
        if (value === "none" || value.toString() === "0") value = "none";
        else if (/[^0-9.]/.test(value.toString()) || isNaN(parseFloat(value)))
            return "You need to provide a number in order to change this";
    }

    if (key === "router" && value !== "none" && !/^[A-Za-z0-9.\-:]{1,253}$/.test(value.toString()))
        return "You need to provide an IP address or a host name";

    if (key === "outageMonitor" && !["true", "false"].includes(value))
        return "You need to provide either true or false";

    if (key === "serverName") {
        value = value.toString().trim() || "none";
        if (value.length > MAX_SERVER_NAME || /[\u0000-\u001f\u007f]/.test(value))
            return `The server name must have ${MAX_SERVER_NAME} characters or less`;
    }

    if (["dashboardLayoutPhone", "dashboardLayoutLaptop"].includes(key) && value.toString() === "none") value = "none";
    else if (["dashboardLayout", "dashboardLayoutPhone", "dashboardLayoutLaptop"].includes(key)) {
        value = validateLayout(value.toString());
        if (value === null) return "You need to provide a valid layout";
    }

    if (key === "serviceMonitor" && !["true", "false"].includes(value))
        return "You need to provide either true or false";

    if (key === "serviceOrder") {
        try {
            const list = JSON.parse(value.toString());
            if (!Array.isArray(list) || list.length > 200 || !list.every((id) => typeof id === "string" && /^[a-z0-9-]{1,45}$/.test(id)))
                return "You need to provide a valid order";
            value = JSON.stringify([...new Set(list)]);
        } catch {
            return "You need to provide a valid order";
        }
    }

    if (key === "customServices") {
        value = validateCustomServices(value.toString());
        if (value === null) return "You need to provide a valid list of sites";
    }

    if (key === "statusPages") {
        value = validateStatusPages(value.toString());
        if (value === null) return "You need to provide a valid list of status pages";
    }

    if (key === "provider" && !["ookla", "libre", "cloudflare"].includes(value))
        return "You need to provide a valid provider";

    if (key === "ping")
        value = value.toString().split(".")[0];

    if (key === "password" && value !== "none")
        value = await bcrypt.hash(value, 10);

    if (key === "cron" && !cron.isValidCron(value.toString()))
        return "Not a valid cron expression";

    if (key === "scheduleOffset" && !["true", "false"].includes(value))
        return "You need to provide either true or false";

    if (key === "interface" && !Object.keys(interfaces.interfaces).includes(value))
        return "The provided interface does not exist";

    if (key === "retentionDays") {
        if (/[^0-9-]/.test(value.toString()))
            return "You need to provide a number in order to change this";

        const num = parseInt(value);
        if (isNaN(num))
            return "You need to provide a valid number";

        if (num <= 0) {
            value = "0";
        } else if (num > MAX_RETENTION_DAYS) {
            return `Retention must be ${MAX_RETENTION_DAYS} days or less (use 0 for unlimited)`;
        } else {
            value = num.toString();
        }
    }

    if (configDefaults[key] === undefined)
        return "The provided key does not exist";

    if (process.env.PREVIEW_MODE === "true" && (key === "password" || key === "passwordLevel"))
        return "You can't change the password in preview mode";

    if (process.env.PREVIEW_MODE === "true" && key === "serverName")
        return "You can't change the server name in preview mode";

    return {value: value};
}

export const exportConfig = async () => {
    let obj = {};
    obj.config = {};

    let configValues = await config.findAll();
    for (let i = 0; i < configValues.length; i++) {
        if (configValues[i].key === "password" || configValues[i].key === "interface") continue;
        obj.config[configValues[i].key] = configValues[i].value;
    }

    obj.nodes = await node.findAll();
    obj.recommendations = await recommendations.findAll();

    obj.integrations = await integration.findAll();

    return obj;
}

export const importConfig = async (obj) => {
    let configValues = obj.config;
    for (let key in configValues) {
        if (configDefaults[key] === undefined) continue
        if (key === "password") continue;

        const validate = await validateInput(key, configValues[key]);
        if (Object.keys(validate).length !== 1) return false;

        if (key === "cron") {
            timer.stopTimer();
            timer.startTimer(configValues[key].toString());
        }

        await config.update({value: validate.value}, {where: {key: key}});
    }

    if (recommendations.length > 1) return false;

    await node.destroy({where: {}});
    await recommendations.destroy({where: {}});
    await integration.destroy({where: {}});

    try {
        await node.bulkCreate(obj.nodes);

        for (let i = 0; i < obj.integrations.length; i++) {
            obj.integrations[i].data = JSON.parse(obj.integrations[i].data);
        }

        await integration.bulkCreate(obj.integrations);

        await recommendations.bulkCreate(obj.recommendations);
    } catch (e) {
        return false;
    }

    return true;
}

export const factoryReset = async () => {
    let configValues = await config.findAll();
    for (let i = 0; i < configValues.length; i++) {
        await config.update({value: configDefaults[configValues[i].key]}, {where: {key: configValues[i].key}});
    }

    await node.destroy({where: {}});
    await recommendations.destroy({where: {}});
    await integration.destroy({where: {}});

    timer.stopTimer();
    timer.startTimer(configDefaults.cron);

    interfaces.requestInterfaces();

    return true;
}