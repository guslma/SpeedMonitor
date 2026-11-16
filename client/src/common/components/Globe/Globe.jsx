import {useEffect, useMemo, useRef, useState} from "react";
import {geoDistance, geoGraticule10, geoOrthographic, geoPath} from "d3-geo";
import {feature} from "topojson-client";
import world from "world-atlas/countries-110m.json";
import {t} from "i18next";
import {countryName, placeName} from "@/common/utils/ServiceUtil";
import "./styles.sass";

const LAND = feature(world, world.objects.countries);
const GRATICULE = geoGraticule10();
const SPIN = 3; // degrees per second while nobody is dragging
const IDLE = 4000; // after a drag, the globe waits this long before spinning again
const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

const cssColor = (element, value) => {
    const match = /^var\((--[\w-]+)\)$/.exec(value);
    return match ? getComputedStyle(element).getPropertyValue(match[1]).trim() || "#888" : value;
};

// Attacks around the world (optional layer): a red spot per city for the biggest attackers, and a softer one in the
// middle of each country for all the others, bigger with more attacks
const attackPoints = (attacks) => (attacks || []).map((spot) => ({
    kind: "attack", lat: spot.lat, lon: spot.lon, color: "var(--accent-danger)", attacks: spot.attacks,
    wide: spot.city === undefined,
    name: spot.city === undefined ? t("map.attacks.whole_country", {country: countryName(spot.cc, spot.cc)}) : placeName(spot),
    detail: t("map.attacks.spot", {count: spot.attacks, attacks: spot.attacks.toLocaleString(), addresses: spot.addresses})
}));

export const Globe = ({data, attacks = null, compact = false}) => {
    const wrapRef = useRef(null);
    const canvasRef = useRef(null);
    // The canvas fills the box; the globe is as big as the shorter side (zoomed in, it fills the whole box)
    const [box, setBox] = useState({width: 0, height: 0});
    const size = Math.min(box.width, box.height);
    const [hover, setHover] = useState(null);
    const state = useRef({rotation: null, zoom: 1, fitted: false, dragging: null, lastDrag: 0, projection: null});

    state.current.attacks = useMemo(() => {
        const spots = attackPoints(attacks);
        // Only the biggest spots glow and pulse; drawn last so they stay on top of the small ones
        const biggest = new Set([...spots].sort((a, b) => b.attacks - a.attacks).slice(0, 150));
        spots.forEach((spot) => spot.glows = biggest.has(spot));
        return [...spots.filter((spot) => !spot.glows), ...spots.filter((spot) => spot.glows)];
    }, [attacks]);

    // Starts with the whole world in view, turned towards this server
    const fit = () => {
        const current = state.current;
        current.zoom = 1;
        current.rotation = data?.home ? [-data.home.lon + 25, -12] : [current.rotation?.[0] ?? 0, -12];
        current.lastDrag = 0;
        current.fitted = true;
    };
    if (!state.current.fitted && data?.home) fit();

    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => {
            const {width, height} = entry.contentRect;
            setBox({width: Math.floor(width), height: Math.floor(height || width)});
        });
        observer.observe(wrapRef.current);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !size) return;
        const ratio = window.devicePixelRatio || 1;
        canvas.width = box.width * ratio;
        canvas.height = box.height * ratio;
        const context = canvas.getContext("2d");
        context.setTransform(ratio, 0, 0, ratio, 0, 0);

        let frame = null;
        let previous = performance.now();
        const draw = (now) => {
            const current = state.current;
            const elapsed = (now - previous) / 1000;
            previous = now;
            if (!current.rotation) current.rotation = [0, -10];
            // Only the whole globe spins: zoomed in, home stays in view
            if (!current.dragging && current.zoom <= 1.3 && now - current.lastDrag > IDLE && !document.hidden)
                current.rotation = [current.rotation[0] + SPIN * elapsed, current.rotation[1]];

            const projection = geoOrthographic().scale((size / 2 - 2) * current.zoom).translate([box.width / 2, box.height / 2])
                .rotate(current.rotation).clipAngle(90).precision(0.6);
            current.projection = projection;
            const path = geoPath(projection, context);
            const color = (value) => cssColor(canvas, value);
            const center = [-current.rotation[0], -current.rotation[1]];
            const visible = (point) => geoDistance([point.lon, point.lat], center) < Math.PI / 2 - 0.02;

            context.clearRect(0, 0, box.width, box.height);

            // Sea, a soft glow, the grid and the land
            const radius = (size / 2) * current.zoom;
            const glow = context.createRadialGradient(box.width / 2 - radius * 0.2, box.height / 2 - radius * 0.3, radius * 0.1,
                box.width / 2, box.height / 2, radius);
            glow.addColorStop(0, color("var(--dark-gray)"));
            glow.addColorStop(1, color("var(--darker-gray)"));
            context.beginPath();
            path({type: "Sphere"});
            context.fillStyle = glow;
            context.fill();
            context.lineWidth = 1;
            context.strokeStyle = color("var(--light-gray)");
            context.stroke();

            context.beginPath();
            path(GRATICULE);
            context.globalAlpha = 0.35;
            context.strokeStyle = color("var(--light-gray)");
            context.stroke();
            context.globalAlpha = 1;

            context.beginPath();
            path(LAND);
            context.fillStyle = color("var(--light-gray)");
            context.fill();
            context.lineWidth = 0.5;
            context.strokeStyle = color("var(--darker-gray)");
            context.stroke();

            // Attacks: a glow and a ring going out, each spot at its own pace
            const seconds = now / 1000;
            current.attacks.forEach((spot, index) => {
                if (!visible(spot)) return;
                const [x, y] = projection([spot.lon, spot.lat]);
                // Grows with the number of attacks, but slowly, so thousands do not cover a continent
                const radius = ((compact ? 1 : 1.6) + Math.log10(1 + spot.attacks) * (compact ? 0.9 : 1.5)) * (spot.wide ? 0.8 : 1);
                // Hundreds of small spots: just a dot, so the globe keeps turning smoothly (also on phones)
                if (!spot.glows) {
                    context.beginPath();
                    context.arc(x, y, Math.max(1.3, radius * 0.45), 0, Math.PI * 2);
                    context.fillStyle = "rgba(248, 113, 113, 0.75)";
                    context.fill();
                    return;
                }
                const glow = context.createRadialGradient(x, y, 0, x, y, radius * 2.2);
                glow.addColorStop(0, spot.wide ? "rgba(239, 68, 68, 0.3)" : "rgba(239, 68, 68, 0.55)");
                glow.addColorStop(1, "rgba(239, 68, 68, 0)");
                context.beginPath();
                context.arc(x, y, radius * 2.2, 0, Math.PI * 2);
                context.fillStyle = glow;
                context.fill();
                const phase = ((seconds + index * 0.23) % 2.4) / 2.4;
                context.beginPath();
                context.arc(x, y, radius * (1 + phase * 1.8), 0, Math.PI * 2);
                context.strokeStyle = `rgba(239, 68, 68, ${(spot.wide ? 0.45 : 0.8) * (1 - phase)})`;
                context.lineWidth = 1.2;
                context.stroke();
                context.beginPath();
                context.arc(x, y, Math.max(1.2, radius * 0.35), 0, Math.PI * 2);
                context.fillStyle = "rgb(248, 113, 113)";
                context.fill();
            });

            frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(frame);
    }, [box.width, box.height, compact]);

    // Dragging turns the globe; hovering shows what is under the pointer
    const pointerDown = (event) => {
        if (compact) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        state.current.dragging = {x: event.clientX, y: event.clientY, rotation: state.current.rotation};
    };
    const pointerMove = (event) => {
        const current = state.current;
        if (current.dragging) {
            const scale = 180 / Math.max(size, 1) / current.zoom;
            const {x, y, rotation} = current.dragging;
            current.rotation = [rotation[0] + (event.clientX - x) * scale, Math.max(-80, Math.min(80, rotation[1] - (event.clientY - y) * scale))];
            current.lastDrag = performance.now();
            return;
        }
        if (compact || !current.projection) return;
        const box = canvasRef.current.getBoundingClientRect();
        const mouse = [event.clientX - box.left, event.clientY - box.top];
        const center = [-current.rotation[0], -current.rotation[1]];
        const near = current.attacks.filter((point) => geoDistance([point.lon, point.lat], center) < Math.PI / 2)
            .map((point) => {
                const [x, y] = current.projection([point.lon, point.lat]);
                return {point, gap: Math.hypot(x - mouse[0], y - mouse[1]), x, y};
            }).filter((entry) => entry.gap < 12).sort((a, b) => a.gap - b.gap);
        if (near.length) current.lastDrag = performance.now();
        setHover(near.length ? {x: near[0].x, y: near[0].y, points: near.map((entry) => entry.point)} : null);
    };
    const pointerUp = () => {
        state.current.dragging = null;
        state.current.lastDrag = performance.now();
    };

    const zoomBy = (factor) => {
        const current = state.current;
        current.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.zoom * factor));
        current.lastDrag = performance.now();
    };

    // The wheel zooms (and does not scroll the page while over the globe)
    useEffect(() => {
        const canvas = canvasRef.current;
        if (compact || !canvas) return;
        const onWheel = (event) => {
            event.preventDefault();
            zoomBy(event.deltaY < 0 ? 1.15 : 1 / 1.15);
        };
        canvas.addEventListener("wheel", onWheel, {passive: false});
        return () => canvas.removeEventListener("wheel", onWheel);
    }, [compact]);

    return (
        <div className={"globe" + (compact ? " globe-compact" : "")} ref={wrapRef}>
            <canvas ref={canvasRef} style={{width: box.width, height: box.height}} aria-label={t("map.attacks.title")} role="img"
                    onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp}
                    onPointerCancel={pointerUp} onPointerLeave={() => setHover(null)} onDoubleClick={fit}/>
            {!compact && (
                <div className="globe-zoom">
                    <button onClick={() => zoomBy(1.4)} title={t("map.zoom_in")} aria-label={t("map.zoom_in")}>+</button>
                    <button onClick={() => zoomBy(1 / 1.4)} title={t("map.zoom_out")} aria-label={t("map.zoom_out")}>−</button>
                    <button onClick={fit} title={t("map.zoom_fit")} aria-label={t("map.zoom_fit")}>⌂</button>
                </div>
            )}
            {hover && (
                <div className="globe-tooltip" style={{left: hover.x, top: hover.y}}>
                    {hover.points.slice(0, 4).map((point, index) => (
                        <div key={index} className="globe-tooltip-row">
                            <span className="globe-dot" style={{background: point.color}}/>
                            <div>
                                <strong>{point.name}</strong>
                                <span>{point.detail}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default Globe;
