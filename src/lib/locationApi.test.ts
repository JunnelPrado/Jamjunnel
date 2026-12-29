import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatNominatimItem, formatPhotonFeature } from './locationApi.ts';

describe('locationApi formatters', () => {
  it('formats Photon geocoding features cleanly without duplicate city names', () => {
    const cityResult = formatPhotonFeature({
      properties: {
        osm_type: 'R',
        osm_id: 16029725,
        name: 'El Nido',
        city: 'El Nido',
        state: 'Palawan',
        country: 'Philippines',
      },
      geometry: { coordinates: [119.3905, 11.18] },
    });
    assert.ok(cityResult);
    assert.equal(cityResult.name, 'El Nido');
    assert.equal(cityResult.subtitle, 'Palawan, Philippines');
    assert.equal(cityResult.label, 'El Nido, Palawan, Philippines');
    assert.equal(cityResult.lat, 11.18);
    assert.equal(cityResult.lon, 119.3905);
  });

  it('formats Nominatim fallback results and skips empty names', () => {
    const nom = formatNominatimItem({
      place_id: 42,
      lat: '20.4485',
      lon: '121.9708',
      name: 'Basco',
      display_name: 'Basco, Batanes, Cagayan Valley, Philippines',
      address: {
        town: 'Basco',
        state: 'Batanes',
        country: 'Philippines',
      },
    });
    assert.ok(nom);
    assert.equal(nom.label, 'Basco, Batanes, Philippines');
    assert.equal(formatNominatimItem({ place_id: 1, address: {} }), null);
  });
});
