import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

maplibregl.setWorkerUrl(maplibreWorkerUrl);
import { LocateFixed, Navigation, RefreshCw } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { RADAR_REFRESH_COOLDOWN_MS } from '../data/constants';
import { getPokemonById, getSpriteUrl } from '../data/pokemonData';
import { useGame } from '../store/gameStore';
import type { StreetPokestop, WildSpawn } from '../types/pokemon';
import {
  INTERACT_RADIUS_METERS,
  haversineDistanceMeters,
  offsetLngLat,
  wgs84ToGcj02,
} from '../utils/geo';
import { PokeballIcon } from './PokeballIcon';

interface ExploreViewProps {
  playerPos: [number, number];
  onPlayerMove: (nextPos: [number, number]) => void;
  spawns: WildSpawn[];
  pokestops: StreetPokestop[];
  onRefreshSpawns: () => void;
  lastRefreshAt: number;
  onEncounter: (spawn: WildSpawn) => void;
  onOpenPokestop: (stop: StreetPokestop) => void;
}

function buildCircleGeoJson(center: [number, number], radiusMeters: number) {
  const coords: Array<[number, number]> = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    coords.push(
      offsetLngLat(center, Math.cos(angle) * radiusMeters, Math.sin(angle) * radiusMeters)
    );
  }
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        geometry: {
          type: 'Polygon' as const,
          coordinates: [coords],
        },
        properties: {},
      },
    ],
  };
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  playerPos,
  onPlayerMove,
  spawns,
  pokestops,
  onRefreshSpawns,
  lastRefreshAt,
  onEncounter,
  onOpenPokestop,
}) => {
  const { state, buddyPokemon } = useGame();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const trainerMarkerRef = useRef<maplibregl.Marker | null>(null);
  const spawnMarkersRef = useRef<maplibregl.Marker[]>([]);
  const stopMarkersRef = useRef<maplibregl.Marker[]>([]);

  const [now, setNow] = useState(() => Date.now());
  const [gpsMode, setGpsMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [headingDeg, setHeadingDeg] = useState(0);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  const playerPosRef = useRef<[number, number]>(playerPos);
  playerPosRef.current = playerPos;
  const onPlayerMoveRef = useRef(onPlayerMove);
  onPlayerMoveRef.current = onPlayerMove;

  const joyVecRef = useRef({ vx: 0, vy: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const walkTargetRef = useRef<[number, number] | null>(null);
  const gpsWatchRef = useRef<number | null>(null);
  const gpsModeRef = useRef(gpsMode);
  gpsModeRef.current = gpsMode;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Initialize MapLibre 3D-tilted street map
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const map = new maplibregl.Map({
      container,
      style: {
        version: 8,
        sources: {
          gaode: {
            type: 'raster',
            tiles: [
              'https://webrd01.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
              'https://webrd02.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
              'https://webrd03.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
              'https://webrd04.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
            ],
            tileSize: 256,
            maxzoom: 18,
          },
        },
        layers: [
          {
            id: 'gaode-streets',
            type: 'raster',
            source: 'gaode',
          },
        ],
      },
      center: playerPosRef.current,
      zoom: 17.2,
      minZoom: 15.5,
      maxZoom: 19,
      pitch: 60,
      bearing: 0,
      dragPan: false,
      attributionControl: false,
    });

    map.on('load', () => {
      map.addSource('interact-ring', {
        type: 'geojson',
        data: buildCircleGeoJson(playerPosRef.current, INTERACT_RADIUS_METERS),
      });
      map.addLayer({
        id: 'interact-ring-fill',
        type: 'fill',
        source: 'interact-ring',
        paint: {
          'fill-color': '#38BDF8',
          'fill-opacity': 0.14,
        },
      });
      map.addLayer({
        id: 'interact-ring-border',
        type: 'line',
        source: 'interact-ring',
        paint: {
          'line-color': '#0284C7',
          'line-width': 2.2,
          'line-opacity': 0.65,
        },
      });
    });

    // Click on street map to walk there in Joystick/Walk mode
    map.on('click', (e) => {
      if (gpsModeRef.current) return;
      const target = e.originalEvent.target as HTMLElement | null;
      if (target && target.closest('.maplibregl-marker')) return;
      walkTargetRef.current = [e.lngLat.lng, e.lngLat.lat];
    });

    // Trainer + Buddy Marker
    const trainerEl = document.createElement('div');
    trainerEl.className = 'flex flex-col items-center pointer-events-none';
    const buddyHtml = buddyPokemon
      ? `<div style="width:28px;height:28px;margin-left:-8px;border-radius:9999px;background:#fff;border:2px solid #34d399;box-shadow:0 3px 8px rgba(0,0,0,.22);display:flex;align-items:center;justify-content:center;overflow:hidden;">
           <img src="${getSpriteUrl(buddyPokemon.speciesId, buddyPokemon.isShiny)}" style="width:24px;height:24px;object-fit:contain;" />
         </div>`
      : '';
    trainerEl.innerHTML = `
      <div style="display:flex;align-items:center;position:relative;">
        <div id="trainer-cone" style="position:absolute;left:50%;top:-14px;transform:translateX(-50%);width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-bottom:14px solid rgba(14,165,233,0.75);"></div>
        <div style="width:36px;height:36px;border-radius:9999px;background:linear-gradient(135deg,#fb7185,#f59e0b);border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:13px;">
          ${state.trainerName.slice(0, 1).toUpperCase()}
        </div>
        ${buddyHtml}
      </div>
      <span style="margin-top:2px;padding:1px 7px;border-radius:9999px;background:rgba(15,23,42,.72);color:#fff;font-size:10px;font-weight:700;">
        ${state.trainerName}
      </span>
    `;

    const trainerMarker = new maplibregl.Marker({ element: trainerEl, anchor: 'center' })
      .setLngLat(playerPosRef.current)
      .addTo(map);

    mapRef.current = map;
    trainerMarkerRef.current = trainerMarker;

    return () => {
      spawnMarkersRef.current.forEach((m) => m.remove());
      stopMarkersRef.current.forEach((m) => m.remove());
      trainerMarker.remove();
      map.remove();
      mapRef.current = null;
      trainerMarkerRef.current = null;
    };
  }, [buddyPokemon?.speciesId, buddyPokemon?.isShiny, state.trainerName]);

  // Sync playerPos onto map center, trainer marker, and 65m ring
  useEffect(() => {
    const map = mapRef.current;
    const marker = trainerMarkerRef.current;
    if (marker) {
      marker.setLngLat(playerPos);
      const cone = marker.getElement().querySelector('#trainer-cone') as HTMLElement | null;
      if (cone) {
        cone.style.transform = `translateX(-50%) rotate(${headingDeg}deg)`;
      }
    }
    if (map) {
      const src = map.getSource('interact-ring') as maplibregl.GeoJSONSource | undefined;
      if (src) {
        src.setData(buildCircleGeoJson(playerPos, INTERACT_RADIUS_METERS));
      }
      map.jumpTo({ center: playerPos });
    }
  }, [playerPos, headingDeg]);

  // Render PokéStop markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = [];

    for (const stop of pokestops) {
      const readyAt = state.pokestopCooldowns[stop.habitatId] ?? 0;
      const isReady = readyAt <= now;

      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'cursor-pointer flex flex-col items-center border-0 bg-transparent p-0';
      el.innerHTML = `
        <div style="width:42px;height:42px;border-radius:14px;background:${
          isReady
            ? 'linear-gradient(135deg,#38bdf8,#2563eb)'
            : 'linear-gradient(135deg,#a855f7,#6366f1)'
        };border:2.5px solid #fff;box-shadow:0 6px 14px rgba(37,99,235,.35);display:flex;align-items:center;justify-content:center;">
          <div style="width:20px;height:20px;border-radius:9999px;border:3px solid #fff;display:flex;align-items:center;justify-content:center;">
            <div style="width:7px;height:7px;border-radius:9999px;background:#fff;"></div>
          </div>
        </div>
        <span style="margin-top:2px;padding:1px 6px;border-radius:9999px;background:rgba(255,255,255,.92);color:#1e293b;font-size:10px;font-weight:800;box-shadow:0 2px 6px rgba(0,0,0,.15);white-space:nowrap;">
          ${isReady ? '补给站' : '充能中'}
        </span>
      `;

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        soundEngine.unlock();
        soundEngine.playTap();
        const dist = haversineDistanceMeters(playerPosRef.current, [stop.lng, stop.lat]);
        if (dist > INTERACT_RADIUS_METERS) {
          showToast(`距离补给站 ${Math.round(dist)}m，走近到蓝圈内就能转啦！`);
          return;
        }
        onOpenPokestop(stop);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map);
      stopMarkersRef.current.push(marker);
    }
  }, [pokestops, state.pokestopCooldowns, now, onOpenPokestop]);

  // Render Wild Pokémon markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    spawnMarkersRef.current.forEach((m) => m.remove());
    spawnMarkersRef.current = [];

    for (const spawn of spawns) {
      const sp = getPokemonById(spawn.speciesId);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'cursor-pointer flex flex-col items-center border-0 bg-transparent p-0';
      el.innerHTML = `
        <div style="position:relative;transition:transform 0.15s ease;">
          ${
            spawn.isShiny
              ? '<span style="position:absolute;top:-4px;right:-2px;font-size:13px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4));">✨</span>'
              : ''
          }
          <img src="${getSpriteUrl(spawn.speciesId, spawn.isShiny)}" alt="${sp.nameZh}"
            style="width:54px;height:54px;object-fit:contain;filter:drop-shadow(0 5px 7px rgba(0,0,0,.32));" />
        </div>
        <span style="margin-top:-2px;padding:1px 7px;border-radius:9999px;background:rgba(255,255,255,.94);color:#1e293b;font-size:10px;font-weight:800;box-shadow:0 2px 6px rgba(0,0,0,.16);white-space:nowrap;">
          ${spawn.isShiny ? '★ ' : ''}${sp.nameZh}
        </span>
      `;

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        soundEngine.unlock();
        soundEngine.playTap();
        const dist = haversineDistanceMeters(playerPosRef.current, [spawn.lng, spawn.lat]);
        if (dist > INTERACT_RADIUS_METERS) {
          showToast(`距离 ${sp.nameZh} 还有 ${Math.round(dist)}m，用摇杆走近到蓝圈内才能抓哦！`);
          return;
        }
        onEncounter(spawn);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([spawn.lng, spawn.lat])
        .addTo(map);
      spawnMarkersRef.current.push(marker);
    }
  }, [spawns, onEncounter]);

  // 60fps Movement loop for Joystick & Click-to-walk
  useEffect(() => {
    let rafId = 0;
    let last = performance.now();

    const step = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;

      if (!gpsModeRef.current) {
        const { vx, vy } = joyVecRef.current;
        if (Math.hypot(vx, vy) > 0.08) {
          walkTargetRef.current = null;
          const speedMps = 7.5;
          const east = vx * speedMps * dt;
          const north = -vy * speedMps * dt;
          const next = offsetLngLat(playerPosRef.current, east, north);
          onPlayerMoveRef.current(next);
          setHeadingDeg((Math.atan2(east, north) * 180) / Math.PI);
        } else if (walkTargetRef.current) {
          const dist = haversineDistanceMeters(playerPosRef.current, walkTargetRef.current);
          if (dist < 2.5) {
            walkTargetRef.current = null;
          } else {
            const speedMps = 8.0;
            const dLng = walkTargetRef.current[0] - playerPosRef.current[0];
            const dLat = walkTargetRef.current[1] - playerPosRef.current[1];
            const eastApprox = dLng * 111320 * Math.cos((playerPosRef.current[1] * Math.PI) / 180);
            const northApprox = dLat * 111320;
            const norm = Math.max(0.001, Math.hypot(eastApprox, northApprox));
            const moveStep = Math.min(dist, speedMps * dt);
            const east = (eastApprox / norm) * moveStep;
            const north = (northApprox / norm) * moveStep;
            onPlayerMoveRef.current(offsetLngLat(playerPosRef.current, east, north));
            setHeadingDeg((Math.atan2(east, north) * 180) / Math.PI);
          }
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Real GPS watchPosition toggle
  useEffect(() => {
    if (!gpsMode) {
      if (gpsWatchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchRef.current);
        gpsWatchRef.current = null;
      }
      return;
    }

    if (!navigator.geolocation) {
      setGpsMode(false);
      showToast('当前设备不支持 GPS 定位，已切回摇杆漫步');
      return;
    }

    gpsWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const gcj = wgs84ToGcj02(pos.coords.longitude, pos.coords.latitude);
        onPlayerMoveRef.current(gcj);
        if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)) {
          setHeadingDeg(pos.coords.heading);
        }
      },
      () => {
        setGpsMode(false);
        showToast('未获取到定位权限（需手机 HTTPS 授权），已切回摇杆漫步');
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );

    return () => {
      if (gpsWatchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchRef.current);
        gpsWatchRef.current = null;
      }
    };
  }, [gpsMode]);

  const refreshCooldownSec = Math.max(
    0,
    Math.ceil((lastRefreshAt + RADAR_REFRESH_COOLDOWN_MS - now) / 1000)
  );
  const canRefresh = refreshCooldownSec === 0;

  const totalBalls =
    state.inventory.balls.pokeball +
    state.inventory.balls.greatball +
    state.inventory.balls.ultraball +
    state.inventory.balls.masterball;

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    soundEngine.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (clientX: number, clientY: number) => {
    if (!joyOriginRef.current) return;
    const maxR = 34;
    const dx = clientX - joyOriginRef.current.x;
    const dy = clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    setJoyKnob({ x: kx, y: ky });
    joyVecRef.current = { vx: kx / maxR, vy: ky / maxR };
  };

  const handleJoyUp = () => {
    joyOriginRef.current = null;
    joyVecRef.current = { vx: 0, vy: 0 };
    setJoyKnob({ x: 0, y: 0 });
  };

  return (
    <div className="flex flex-col h-full w-full relative overflow-hidden">
      <div className="flex-1 mx-2.5 my-1.5 rounded-[28px] relative overflow-hidden shadow-inner border-2 border-white/90 bg-sky-100">
        {/* MapLibre 3D Street Canvas */}
        <div
          ref={mapContainerRef}
          className="w-full h-full [&_.maplibregl-canvas]:[filter:saturate(1.22)_brightness(1.03)]"
        />

        {/* Top Map Overlay HUD */}
        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playTap();
              setGpsMode((v) => !v);
            }}
            className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shadow-md border cursor-pointer active:scale-95 transition-colors ${
              gpsMode
                ? 'bg-emerald-500 text-white border-emerald-300'
                : 'bg-white/90 backdrop-blur-md text-slate-700 border-white'
            }`}
          >
            {gpsMode ? <LocateFixed className="w-3.5 h-3.5" /> : <Navigation className="w-3.5 h-3.5 text-sky-500" />}
            <span>{gpsMode ? '真实 GPS' : '摇杆漫步'}</span>
          </button>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 backdrop-blur-md shadow-md border border-white">
            <PokeballIcon size={18} />
            <span className={`text-xs font-extrabold ${totalBalls === 0 ? 'text-rose-500' : 'text-slate-700'}`}>
              {totalBalls}
            </span>
          </div>
        </div>

        {/* Toast */}
        {toast && (
          <div className="absolute top-14 left-4 right-4 z-30 flex justify-center pointer-events-none">
            <div className="px-3.5 py-2 rounded-2xl bg-slate-900/85 text-white text-xs font-semibold text-center shadow-lg backdrop-blur-md">
              {toast}
            </div>
          </div>
        )}

        {/* Hint pill in walk mode */}
        {!gpsMode && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-2.5 py-0.5 rounded-full bg-white/80 text-[10px] font-bold text-slate-600 shadow-sm whitespace-nowrap">
            拖动左下角摇杆或点击街道走近宝可梦（65m 蓝圈内可抓）
          </div>
        )}

        {/* Virtual Joystick (when in Walk mode) */}
        {!gpsMode && (
          <div
            onPointerDown={handleJoyDown}
            onPointerMove={(e) => {
              if (joyOriginRef.current) updateJoy(e.clientX, e.clientY);
            }}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            className="absolute left-4 bottom-4 z-20 w-24 h-24 rounded-full bg-slate-900/20 backdrop-blur-sm border-2 border-white/80 shadow-lg flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
          >
            <div
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              className="w-10 h-10 rounded-full bg-white/95 shadow-md border border-sky-200 flex items-center justify-center text-sky-500 font-black text-xs pointer-events-none"
            >
              ✥
            </div>
          </div>
        )}

        {/* Bottom-Right Incense Refresh */}
        <button
          type="button"
          disabled={!canRefresh}
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playTap();
            onRefreshSpawns();
          }}
          className={`absolute right-4 bottom-4 z-20 flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold shadow-lg border-2 border-white transition-all ${
            canRefresh
              ? 'bg-emerald-500 text-white active:scale-95 cursor-pointer hover:bg-emerald-600'
              : 'bg-white/85 text-slate-400 cursor-not-allowed'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${!canRefresh ? 'opacity-60' : ''}`} />
          <span>{canRefresh ? '熏香刷怪' : `${refreshCooldownSec}s`}</span>
        </button>

        {/* Empty balls reminder */}
        {totalBalls === 0 && (
          <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-rose-500 text-white text-xs font-bold shadow-lg whitespace-nowrap animate-bounce">
            精灵球用完啦！走到蓝色补给站附近点击领球 👉
          </div>
        )}
      </div>
    </div>
  );
};
