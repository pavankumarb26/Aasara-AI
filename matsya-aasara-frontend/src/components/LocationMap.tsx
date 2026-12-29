import L from 'leaflet';
import { useEffect, useRef } from 'react';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  color?: 'teal' | 'red' | 'amber' | 'navy';
  accuracyM?: number | null;
  onClick?: () => void;
}

interface LocationMapProps {
  markers: MapMarkerItem[];
  trackPath?: [number, number][];
  heightClassName?: string;
  defaultCenter?: [number, number];
  defaultZoom?: number;
  onMapClick?: (lat: number, lng: number) => void;
}

const PIN_COLORS: Record<NonNullable<MapMarkerItem['color']>, string> = {
  teal: '#0e7c7b',
  red: '#dc2626',
  amber: '#d97706',
  navy: '#0b2545',
};

function createPinIcon(color: NonNullable<MapMarkerItem['color']> = 'teal') {
  const hex = PIN_COLORS[color];
  return L.divIcon({
    className: 'matsya-map-pin',
    html: `<div style="
      width: 24px; height: 24px;
      border-radius: 9999px 9999px 9999px 0;
      transform: rotate(-45deg);
      background: ${hex};
      border: 3px solid #ffffff;
      box-shadow: 0 3px 10px rgba(7,25,47,0.35);
      display: flex; align-items: center; justify-content: center;
    "><div style="width:7px;height:7px;border-radius:9999px;background:#fff;"></div></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 24],
    popupAnchor: [0, -24],
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function LocationMap({
  markers,
  trackPath = [],
  heightClassName = 'h-[320px]',
  defaultCenter = [17.6868, 83.2185], // Visakhapatnam coastal reference center
  defaultZoom = 8,
  onMapClick,
}: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: defaultCenter,
      zoom: defaultZoom,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onMapClickRef.current) {
        onMapClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (trackPath.length >= 2) {
      L.polyline(trackPath, {
        color: '#0e7c7b',
        weight: 3,
        opacity: 0.75,
        dashArray: '6, 6',
      }).addTo(group);
    }

    const bounds: [number, number][] = [];

    markers.forEach((item) => {
      if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return;

      bounds.push([item.lat, item.lng]);

      if (typeof item.accuracyM === 'number' && item.accuracyM > 0) {
        L.circle([item.lat, item.lng], {
          radius: Math.min(item.accuracyM, 20000),
          color: PIN_COLORS[item.color || 'teal'],
          weight: 1,
          fillOpacity: 0.12,
        }).addTo(group);
      }

      const marker = L.marker([item.lat, item.lng], {
        icon: createPinIcon(item.color || 'teal'),
      });

      const html = `<div style="font-family:inherit;line-height:1.35;">
        <strong style="color:#0b2545;">${escapeHtml(item.title)}</strong>
        ${item.subtitle ? `<div style="margin-top:3px;font-size:12px;color:#334155;">${escapeHtml(item.subtitle)}</div>` : ''}
        <div style="margin-top:4px;font-size:11px;color:#64748b;font-family:monospace;">${item.lat.toFixed(5)}, ${item.lng.toFixed(5)}</div>
      </div>`;
      marker.bindPopup(html);

      if (item.onClick) {
        marker.on('click', item.onClick);
      }

      marker.addTo(group);
    });

    if (trackPath.length > 0) {
      trackPath.forEach(([lat, lng]) => {
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          bounds.push([lat, lng]);
        }
      });
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], Math.max(defaultZoom, 12));
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
    }
  }, [markers, trackPath, defaultZoom]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden rounded-xl border border-sand-200 bg-sand-100 ${heightClassName}`}
      style={{ zIndex: 0 }}
    />
  );
}
