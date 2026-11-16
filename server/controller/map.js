import fs from 'node:fs';
import { locate, locateSelf, resolve } from '../util/geo.js';

const HOST_PORT = /:\d+$/;

// Home is where the nearest test server is (the list Ookla gives is sorted by distance to this connection),
// or else where this server's public address is
export const home = async () => {
    try {
        const list = Object.values(JSON.parse(fs.readFileSync("data/servers/ookla.json", "utf8")))
            .filter((server) => server.host).sort((a, b) => a.distance - b.distance);
        for (const server of list.slice(0, 3)) {
            const ip = await resolve(server.host.replace(HOST_PORT, ""));
            const place = ip && (await locate([ip]))[ip];
            if (place) return {lat: place.lat, lon: place.lon, city: server.name || place.city,
                country: server.country || place.country, cc: server.cc || place.cc};
        }
    } catch {}
    const self = await locateSelf();
    return self && {lat: self.lat, lon: self.lon, city: self.city, country: self.country, cc: self.cc};
};
