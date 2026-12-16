import { json, type MockResponse } from '@/src/mocks/response';

type Place = {
  display_name: string;
  lat: number;
  lon: number;
  type: string;
  address: Record<string, string>;
};

const place = (
  road: string | null,
  suburb: string,
  city: string,
  state: string,
  postcode: string,
  lat: number,
  lon: number
): Place => ({
  display_name: [road, suburb, city, postcode, state, 'Malaysia'].filter(Boolean).join(', '),
  lat,
  lon,
  type: road ? 'road' : 'suburb',
  address: {
    ...(road ? { road } : {}),
    suburb,
    city,
    state,
    postcode,
    country: 'Malaysia',
    country_code: 'my',
  },
});

/** Enough Malaysian places for address search, autocomplete, and geocoding offline. */
const PLACES: Place[] = [
  place(
    'Jalan Maarof',
    'Bangsar',
    'Kuala Lumpur',
    'Wilayah Persekutuan Kuala Lumpur',
    '59100',
    3.1291,
    101.6797
  ),
  place(
    'Jalan Telawi 3',
    'Bangsar Baru',
    'Kuala Lumpur',
    'Wilayah Persekutuan Kuala Lumpur',
    '59100',
    3.1312,
    101.6713
  ),
  place(
    'Jalan Ampang',
    'Kuala Lumpur City Centre',
    'Kuala Lumpur',
    'Wilayah Persekutuan Kuala Lumpur',
    '50450',
    3.1579,
    101.7116
  ),
  place(
    'Jalan Kiara 3',
    'Mont Kiara',
    'Kuala Lumpur',
    'Wilayah Persekutuan Kuala Lumpur',
    '50480',
    3.1727,
    101.6509
  ),
  place(
    'Jalan Damansara',
    'Damansara Heights',
    'Kuala Lumpur',
    'Wilayah Persekutuan Kuala Lumpur',
    '50490',
    3.1522,
    101.6594
  ),
  place(
    'Jalan Cheras',
    'Taman Connaught',
    'Kuala Lumpur',
    'Wilayah Persekutuan Kuala Lumpur',
    '56000',
    3.0875,
    101.7399
  ),
  place('Jalan SS2/24', 'SS2', 'Petaling Jaya', 'Selangor', '47300', 3.1073, 101.6067),
  place('Jalan Plumbum 7/101', 'Seksyen 7', 'Shah Alam', 'Selangor', '40000', 3.0738, 101.5183),
  place('Jalan Ampang Utama 1', 'Ampang', 'Ampang Jaya', 'Selangor', '68000', 3.15, 101.7633),
  place('Jalan SS15/4', 'SS15', 'Subang Jaya', 'Selangor', '47500', 3.0767, 101.5884),
  place(
    'Jalan Puchong Jaya',
    'Bandar Puchong Jaya',
    'Puchong',
    'Selangor',
    '47100',
    3.0329,
    101.6168
  ),
  place(
    'Persiaran Perdana',
    'Presint 1',
    'Putrajaya',
    'Wilayah Persekutuan Putrajaya',
    '62000',
    2.9264,
    101.6964
  ),
  place('Jalan Tiga', 'Sandakan Town', 'Sandakan', 'Sabah', '90000', 5.8394, 118.1178),
  place('Jalan Utara', 'Bandar Indah', 'Sandakan', 'Sabah', '90000', 5.8572, 118.0571),
  place('Jalan Sepilok', 'Sepilok', 'Sandakan', 'Sabah', '90000', 5.8764, 117.9465),
];

const searchText = (item: Place): string =>
  `${item.display_name} ${Object.values(item.address).join(' ')}`.toLowerCase();

const number = (value: string | null, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/** Answers a Nominatim search URL with sample places; never touches the network. */
export const handleMockGeocode = async (input: string): Promise<MockResponse> => {
  const url = new URL(input);
  const query = (url.searchParams.get('q') ?? '').toLowerCase();
  const limit = Math.max(1, number(url.searchParams.get('limit'), 5));
  const viewbox = url.searchParams.get('viewbox');
  const bounded = url.searchParams.get('bounded') === '1';

  let candidates = PLACES;
  if (bounded && viewbox) {
    const [west, north, east, south] = viewbox.split(',').map(Number);
    candidates = candidates.filter(
      item => item.lat <= north && item.lat >= south && item.lon >= west && item.lon <= east
    );
  }

  const tokens = query.split(/[\s,]+/).filter(token => token.length >= 3);
  const scored = candidates.map(item => ({
    item,
    score: tokens.filter(token => searchText(item).includes(token)).length,
  }));
  const matched = scored.filter(entry => entry.score > 0).sort((a, b) => b.score - a.score);
  const chosen = (matched.length ? matched : scored).slice(0, limit).map(entry => entry.item);

  return json(
    chosen.map((item, index) => ({
      place_id: 100000 + index,
      licence: 'Chefin sample data',
      osm_type: 'node',
      osm_id: 100000 + index,
      lat: String(item.lat),
      lon: String(item.lon),
      class: 'place',
      type: item.type,
      importance: 0.5,
      display_name: item.display_name,
      address: item.address,
      boundingbox: [
        String(item.lat - 0.01),
        String(item.lat + 0.01),
        String(item.lon - 0.01),
        String(item.lon + 0.01),
      ],
    }))
  );
};
