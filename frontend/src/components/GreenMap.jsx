import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatArea, getJSON } from '../mapApi.js';
import districtSeed from '../../../data/petaling-district.json';

const hoverDetailsCache = new Map();
const TREE_PIN_MARKUP = '<svg viewBox="0 0 40 48" aria-hidden="true"><path class="park-pin-shape" d="M20 1C9.5 1 1 9.5 1 20c0 13 19 27 19 27s19-14 19-27C39 9.5 30.5 1 20 1Z"/><path class="park-pin-tree" d="M20 10c-4.5 0-7 3.3-7 6.5 0 1.8.8 3.3 2.1 4.3-2.3.7-3.6 2.4-3.6 4.5 0 2.8 2.3 4.7 5.6 4.7h1.5v5h3v-5h1.5c3.3 0 5.6-1.9 5.6-4.7 0-2.1-1.3-3.8-3.6-4.5 1.3-1 2.1-2.5 2.1-4.3 0-3.2-2.5-6.5-7-6.5Zm0 3c2.6 0 4 1.8 4 3.5 0 1.8-1.4 3.2-3.3 3.5l-.7.1-.7-.1c-1.9-.3-3.3-1.7-3.3-3.5 0-1.7 1.4-3.5 4-3.5Z"/></svg>';

function popupContent(feature, select) {
  // Uploaded text is never interpreted as HTML by Leaflet.
  const card = document.createElement('div');
  card.className = 'park-popup';
  const category = document.createElement('span');
  category.className = 'category-pill';
  category.textContent = feature.properties.category_name;
  const name = document.createElement('strong');
  name.textContent = feature.properties.name;
  const area = document.createElement('p');
  area.textContent = formatArea(feature.properties.area_size);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'View green-space details →';
  button.addEventListener('click', () => select(feature));
  card.append(category, name, area, button);
  return card;
}

function hoverContent(feature, details = null) {
  const props = feature.properties;
  const card = document.createElement('div');
  card.className = 'park-hover-card';
  if (props.image_url) {
    const image = document.createElement('img');
    image.src = props.image_url;
    image.alt = props.name ? `Photo of ${props.name}` : 'Green-space photo';
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => image.remove(), { once: true });
    card.append(image);
  }
  const category = document.createElement('span');
  category.className = 'category-pill';
  category.textContent = props.category_name || 'Green space';
  const name = document.createElement('strong');
  name.textContent = props.name || 'Green space';
  const area = document.createElement('small');
  area.textContent = `${props.area_name || 'Petaling'} · ${formatArea(props.area_size)}`;
  card.append(category, name, area);
  if (props.image_attribution) {
    const credit = document.createElement('small');
    credit.className = 'park-hover-credit';
    credit.textContent = `Photo: ${props.image_attribution}`;
    card.append(credit);
  }
  if (details) {
    const facilities = document.createElement('small');
    facilities.textContent = `Facilities: ${details.facilities || 'Not provided'}`;
    card.append(facilities);
    if (details.description) {
      const description = document.createElement('small');
      description.className = 'park-hover-description';
      description.textContent = details.description;
      card.append(description);
    }
  }
  return card;
}

function ringArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area / 2);
}

function ringCentroid(ring) {
  let areaTwice = 0, xSum = 0, ySum = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
    const cross = x1 * y2 - x2 * y1;
    areaTwice += cross;
    xSum += (x1 + x2) * cross;
    ySum += (y1 + y2) * cross;
  }
  if (Math.abs(areaTwice) > 1e-12) return [xSum / (3 * areaTwice), ySum / (3 * areaTwice)];
  const points = ring.slice(0, -1);
  if (!points.length) return [0, 0];
  return points.reduce(([x, y], point) => [x + point[0] / points.length, y + point[1] / points.length], [0, 0]);
}

function pointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function toMapPin(feature) {
  const geometry = feature.geometry;
  if (!geometry || geometry.type === 'Point') return feature;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  if (!polygons.length) return feature;
  const polygon = polygons.reduce((largest, candidate) =>
    !largest || ringArea(candidate[0]) > ringArea(largest[0]) ? candidate : largest, null);
  const outer = polygon[0];
  let center = ringCentroid(outer);
  const insidePolygon = point => pointInRing(point, outer) && !polygon.slice(1).some(hole => pointInRing(point, hole));
  if (!insidePolygon(center)) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    outer.forEach(([x, y]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); });
    const target = [(minX + maxX) / 2, (minY + maxY) / 2];
    let nearest = null, nearestDistance = Infinity;
    for (let row = 1; row < 20; row += 1) for (let column = 1; column < 20; column += 1) {
      const candidate = [minX + ((maxX - minX) * column) / 20, minY + ((maxY - minY) * row) / 20];
      if (!insidePolygon(candidate)) continue;
      const distance = (candidate[0] - target[0]) ** 2 + (candidate[1] - target[1]) ** 2;
      if (distance < nearestDistance) { nearest = candidate; nearestDistance = distance; }
    }
    center = nearest || center;
  }
  return { ...feature, geometry: { type: 'Point', coordinates: center } };
}

export default function GreenMap({ greens, boundaries, selectedId, focus, seedVisible, onBounds, onSelect, onDetails,
  onHoverEnd, origin, radius, onPick, searchView, coverage, openDetailsOnHover = false }) {
  const host = useRef(null), mapRef = useRef(null), greenLayer = useRef(null), radiusLayer = useRef(null);
  const handlers = useRef({ onBounds, onSelect, onDetails, onHoverEnd, onPick, searchView });
  handlers.current = { onBounds, onSelect, onDetails, onHoverEnd, onPick, searchView };
  useEffect(() => {
    const districtBounds = L.geoJSON(districtSeed).getBounds();
    const map = L.map(host.current, { zoomControl: false, minZoom: 10.25, maxZoom: 19, zoomSnap: 0.25,
      maxBounds: districtBounds.pad(0.16), maxBoundsViscosity: 1,
    });
    map.createPane('basemap'); map.getPane('basemap').style.zIndex = '200';
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      pane: 'basemap', maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    map.fitBounds(districtBounds, { padding: [12, 12] });
    mapRef.current = map;
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);
    map.createPane('districts'); map.getPane('districts').style.zIndex = '460';
    map.createPane('coverage'); map.getPane('coverage').style.zIndex = '360';
    map.createPane('district-mask'); map.getPane('district-mask').style.zIndex = '450';
    const districtRings = districtSeed.features.flatMap(feature => feature.geometry.type === 'Polygon'
      ? [feature.geometry.coordinates[0]] : feature.geometry.coordinates.map(polygon => polygon[0]))
      .map(ring => ring.map(([longitude, latitude]) => [latitude, longitude]));
    const maskBounds = L.latLngBounds([[-5, 90], [15, 115]]);
    const outsideRing = [[maskBounds.getSouth(), maskBounds.getWest()], [maskBounds.getSouth(), maskBounds.getEast()],
      [maskBounds.getNorth(), maskBounds.getEast()], [maskBounds.getNorth(), maskBounds.getWest()]];
    L.polygon([outsideRing, ...districtRings], { pane: 'district-mask', interactive: false, fillRule: 'evenodd',
      color: '#dcece0', weight: 0, fillColor: '#dcece0', fillOpacity: 1,
    }).addTo(map);
    // The basemap supplies streets and terrain only; park records still come from this project's API.
    const update = () => {
      const b = map.getBounds();
      handlers.current.onBounds?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(value => value.toFixed(6)).join(','));
    };
    map.on('moveend', update); update();
    const pick = latlng => handlers.current.onPick?.({ latitude: latlng.lat, longitude: latlng.lng,
      label: `${latlng.lat.toFixed(6)}, ${latlng.lng.toFixed(6)}` });
    map.on('click', event => pick(event.latlng));
    map.on('keydown', event => {
      if (event.originalEvent.key === 'Enter' && event.originalEvent.target === host.current && handlers.current.onPick) {
        L.DomEvent.stop(event.originalEvent); pick(map.getCenter());
      }
    });
    let sized = false;
    const resize = new ResizeObserver(() => {
      // A dialog's map initially measures zero; retain its centre when shown.
      map.invalidateSize({ pan: true, debounceMoveend: true });
      if (!sized && host.current.clientWidth && host.current.clientHeight) {
        sized = true;
        if (!handlers.current.searchView) map.fitBounds(districtBounds, { padding: [12, 12] });
      }
    });
    resize.observe(host.current);
    return () => { resize.disconnect(); map.remove(); mapRef.current = null; };
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    // Show every green space as a pin, while retaining its full source geometry in the API/database.
    const pinFeatures = greens.map(toMapPin);
    const layer = L.geoJSON(pinFeatures, {
      pointToLayer: (feature, latlng) => L.marker(latlng, {
        title: feature.properties.name, alt: feature.properties.name, keyboard: true,
        icon: L.divIcon({ className: 'park-pin', html: TREE_PIN_MARKUP, iconSize: [44, 52], iconAnchor: [22, 50] }),
      }),
      style: { color: '#08764c', weight: 2, fillColor: '#20c879', fillOpacity: 0.72, smoothFactor: 1.5 },
      onEachFeature: (feature, item) => {
        item.options.bubblingMouseEvents = false;
        if (openDetailsOnHover) {
          item.on('mouseover', () => handlers.current.onDetails?.(feature));
          let closeTimer;
          item.on('mouseout', () => {
            clearTimeout(closeTimer);
            closeTimer = setTimeout(() => {
              if (document.querySelector('.details-drawer:hover')) return;
              handlers.current.onHoverEnd?.(feature);
            }, 250);
          });
        } else {
          item.bindTooltip(() => hoverContent(feature), { sticky: true, direction: 'top', opacity: 1,
            className: 'park-hover-tooltip', offset: [0, -8], });
          item.on('tooltipopen', () => {
            const id = feature.id;
            if (!id || hoverDetailsCache.has(id)) {
              const cached = hoverDetailsCache.get(id);
              if (cached && !(cached instanceof Promise)) item.setTooltipContent(hoverContent(feature, cached));
              return;
            }
            const pending = getJSON(`/api/public/green-spaces/${id}/`)
              .then(result => result.properties)
              .catch(() => null);
            hoverDetailsCache.set(id, pending);
            pending.then(details => {
              if (!details) { hoverDetailsCache.delete(id); return; }
              hoverDetailsCache.set(id, details);
              item.setTooltipContent(hoverContent(feature, details));
            });
          });
        }
        item.bindPopup(popupContent(feature, value => handlers.current.onDetails(value)), { maxWidth: 260 });
        item.on('click', () => handlers.current.onSelect(feature));
        item.on('add', () => {
          const element = item.getElement?.();
          if (!element || feature.geometry.type === 'Point') return;
          element.ownerSVGElement?.removeAttribute('aria-hidden');
          element.setAttribute('tabindex', '0'); element.setAttribute('role', 'button');
          element.setAttribute('aria-label', feature.properties.name);
          L.DomEvent.on(element, 'keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') { L.DomEvent.stop(event); item.openPopup(); handlers.current.onSelect(feature); }
          });
        });
      },
    }).addTo(map);
    greenLayer.current = layer;
    return () => { layer.remove(); greenLayer.current = null; };
  }, [greens]);
  useEffect(() => {
    greenLayer.current?.eachLayer(layer => {
      const selected = layer.feature.id === selectedId;
      if (layer.setStyle) layer.setStyle({ color: selected ? '#034b32' : '#08764c', weight: selected ? 4 : 2 });
      layer.getElement?.()?.classList.toggle('is-selected', selected);
    });
  }, [selectedId, greens]);
  useEffect(() => {
    if (!mapRef.current) return undefined;
    const layer = L.geoJSON(boundaries, { pane: 'districts', interactive: false,
      style: { color: '#16845a', weight: 1.5, dashArray: '6 5', fillColor: '#9fd8b4', fillOpacity: 0.2 },
    }).addTo(mapRef.current);
    return () => layer.remove();
  }, [boundaries]);
  useEffect(() => {
    if (!focus || !mapRef.current) return;
    const bounds = L.geoJSON(focus.feature).getBounds();
    if (bounds.isValid()) mapRef.current.fitBounds(bounds, { maxZoom: 16, padding: [45, 45] });
  }, [focus]);
  useEffect(() => {
    const attribution = 'Petaling boundary: <a href="https://github.com/dosm-malaysia/data-open">DOSM</a> (local seed)';
    if (seedVisible) mapRef.current?.attributionControl.addAttribution(attribution);
    return () => mapRef.current?.attributionControl.removeAttribution(attribution);
  }, [seedVisible]);
  useEffect(() => {
    if (!origin || !mapRef.current) return undefined;
    const location = [origin.latitude, origin.longitude];
    const layers = L.layerGroup();
    if (radius) radiusLayer.current = L.circle(location, { radius, interactive: false, color: '#10b99a', weight: 1.5,
      dashArray: '5 5', fillOpacity: 0.08 }).addTo(layers);
    L.marker(location, { title: 'Starting location', keyboard: false,
      icon: L.divIcon({ className: 'origin-pin', html: TREE_PIN_MARKUP, iconSize: [44, 52], iconAnchor: [22, 50] }),
    }).addTo(layers);
    layers.addTo(mapRef.current);
    return () => { radiusLayer.current = null; layers.remove(); };
  }, [origin, radius]);
  useEffect(() => {
    if (!coverage?.length || !mapRef.current) return undefined;
    const features = [...coverage].sort((a, b) => b.properties.radius_m - a.properties.radius_m);
    const layer = L.geoJSON(features, { pane: 'coverage', interactive: false,
      style: feature => ({ color: feature.properties.selected ? '#08764c' : '#48a879',
        weight: feature.properties.selected ? 1.5 : 0.6,
        fillColor: '#37c884', fillOpacity: feature.properties.radius_m === 500 ? 0.28 : 0.17 }),
    }).addTo(mapRef.current);
    return () => layer.remove();
  }, [coverage]);
  useEffect(() => {
    if (!searchView || !mapRef.current) return;
    const location = [searchView.latitude, searchView.longitude];
    // Circle bounds depend on the map projection; use the mounted radius layer.
    if (searchView.coverage && coverage?.length) mapRef.current.fitBounds(L.geoJSON(coverage).getBounds(), { padding: [35, 55], maxZoom: 17 });
    else if (searchView.radius_m && radiusLayer.current) mapRef.current.fitBounds(radiusLayer.current.getBounds(), { padding: [40, 55], maxZoom: 17 });
    else mapRef.current.setView(location, 14);
  }, [searchView, coverage]);
  return <div ref={host} className={`leaflet-host ${onPick ? 'location-pick-map' : ''}`}
    aria-label={onPick ? 'Select a location on the map. Use arrow keys to pan, then Enter to select the centre.' : 'Interactive green-space map. Use arrow keys to pan and plus or minus to zoom.'} />;
}
