#!/usr/bin/env node
'use strict';

// The content of a test site, made through Superset's REST API from this file's own definitions (never Superset's
// examples): the shop's database connection "Webship shop" (its read-only account), the dataset of its table orders,
// three charts (a bar chart of the orders by region, a Big Number of all orders, a Table of the orders by product) and
// the dashboard "Webship shop" (slug webship-shop) holding them, with a native filter "Region". Each is looked up by
// its name first, so a second run changes nothing.
//
// The admin signs in with a JWT (POST /api/v1/security/login); the writes carry a CSRF token, read with the session
// cookie it comes with. The passwords come from the environment and are never printed:
//   SUPERSET_ADMIN_USERNAME (admin), SUPERSET_ADMIN_PASSWORD, SHOP_READER_PASSWORD, and the shop's address as Superset
//   reaches it: SHOP_HOST (shop), SHOP_PORT (5432), SHOP_DATABASE (shop), SHOP_READER_USERNAME (superset_reader).
//
//   node site/first-run.js http://127.0.0.1:8600

const base = String(process.argv[2] || '').replace(/\/+$/, '');
const env = (name, fallback) => (process.env[name] === undefined || process.env[name] === '' ? fallback : process.env[name]);
const cookies = new Map();

async function call(method, path, { token, csrf, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (csrf) { headers['X-CSRFToken'] = csrf; headers.Referer = base; }
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookies.size) headers.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  for (const c of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
    const [pair] = c.split(';');
    const i = pair.indexOf('=');
    cookies.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
  if (res.status >= 400) {
    const said = typeof data === 'string' ? data.slice(0, 200) : JSON.stringify(data).slice(0, 300);
    throw new Error(`${method} ${path.split('?')[0]} answered ${res.status}: ${said}`);
  }
  return data;
}

const rison = (s) => encodeURIComponent(s);

(async () => {
  if (!base) throw new Error('Name the site: node site/first-run.js http://127.0.0.1:8600');
  for (const name of ['SUPERSET_ADMIN_PASSWORD', 'SHOP_READER_PASSWORD']) {
    if (!process.env[name]) throw new Error(`Set ${name} first.`);
  }
  const login = await call('POST', '/api/v1/security/login', {
    body: { username: env('SUPERSET_ADMIN_USERNAME', 'admin'), password: process.env.SUPERSET_ADMIN_PASSWORD, provider: 'db', refresh: false },
  });
  const token = login.access_token;
  const { result: csrf } = await call('GET', '/api/v1/security/csrf_token/', { token });
  const auth = { token, csrf };
  const find = async (resource, col, value) => {
    const q = rison(`(filters:!((col:${col},opr:eq,value:'${value}')))`);
    const found = await call('GET', `/api/v1/${resource}/?q=${q}`, auth);
    return (found.result || [])[0];
  };

  let db = await find('database', 'database_name', 'Webship shop');
  if (!db) {
    const uri = `postgresql+psycopg2://${encodeURIComponent(env('SHOP_READER_USERNAME', 'superset_reader'))}:${encodeURIComponent(process.env.SHOP_READER_PASSWORD)}`
      + `@${env('SHOP_HOST', 'shop')}:${env('SHOP_PORT', '5432')}/${env('SHOP_DATABASE', 'shop')}`;
    db = await call('POST', '/api/v1/database/', { ...auth, body: { database_name: 'Webship shop', sqlalchemy_uri: uri, expose_in_sqllab: true } });
  }
  console.log(`the database connection "Webship shop": ${db.id}`);

  let ds = await find('dataset', 'table_name', 'orders');
  if (!ds) ds = await call('POST', '/api/v1/dataset/', { ...auth, body: { database: db.id, schema: 'public', table_name: 'orders' } });
  console.log(`the dataset orders: ${ds.id}`);

  const datasource = `${ds.id}__table`;
  const charts = [
    { slice_name: 'Orders by region', viz_type: 'echarts_timeseries_bar', params: { x_axis: 'region', metrics: ['count'], groupby: [], adhoc_filters: [], row_limit: 1000, x_axis_sort_asc: true } },
    { slice_name: 'All orders', viz_type: 'big_number_total', params: { metric: 'count', adhoc_filters: [], header_font_size: 0.4, subheader_font_size: 0.15 } },
    { slice_name: 'Orders by product', viz_type: 'table', params: { query_mode: 'aggregate', groupby: ['product'], metrics: ['count'], adhoc_filters: [], row_limit: 100, order_desc: true } },
  ];
  const ids = [];
  for (const c of charts) {
    let chart = await find('chart', 'slice_name', c.slice_name);
    if (!chart) {
      const params = JSON.stringify({ ...c.params, datasource, viz_type: c.viz_type });
      chart = await call('POST', '/api/v1/chart/', { ...auth, body: { slice_name: c.slice_name, viz_type: c.viz_type, datasource_id: ds.id, datasource_type: 'table', params } });
    }
    ids.push(chart.id);
    console.log(`the chart "${c.slice_name}": ${chart.id}`);
  }

  let dash = await find('dashboard', 'slug', 'webship-shop');
  if (!dash) {
    const position = {
      DASHBOARD_VERSION_KEY: 'v2',
      ROOT_ID: { type: 'ROOT', id: 'ROOT_ID', children: ['GRID_ID'] },
      GRID_ID: { type: 'GRID', id: 'GRID_ID', children: ['ROW-1', 'ROW-2'], parents: ['ROOT_ID'] },
      HEADER_ID: { id: 'HEADER_ID', type: 'HEADER', meta: { text: 'Webship shop' } },
      'ROW-1': { type: 'ROW', id: 'ROW-1', children: [`CHART-${ids[1]}`, `CHART-${ids[0]}`], parents: ['ROOT_ID', 'GRID_ID'], meta: { background: 'BACKGROUND_TRANSPARENT' } },
      'ROW-2': { type: 'ROW', id: 'ROW-2', children: [`CHART-${ids[2]}`], parents: ['ROOT_ID', 'GRID_ID'], meta: { background: 'BACKGROUND_TRANSPARENT' } },
    };
    const chartNode = (id, row, width, name) => ({ type: 'CHART', id: `CHART-${id}`, children: [], parents: ['ROOT_ID', 'GRID_ID', row], meta: { chartId: id, width, height: 50, sliceName: name } });
    position[`CHART-${ids[1]}`] = chartNode(ids[1], 'ROW-1', 4, 'All orders');
    position[`CHART-${ids[0]}`] = chartNode(ids[0], 'ROW-1', 8, 'Orders by region');
    position[`CHART-${ids[2]}`] = chartNode(ids[2], 'ROW-2', 12, 'Orders by product');
    const metadata = {
      native_filter_configuration: [{
        id: 'NATIVE_FILTER-region',
        name: 'Region',
        filterType: 'filter_select',
        type: 'NATIVE_FILTER',
        targets: [{ datasetId: ds.id, column: { name: 'region' } }],
        controlValues: { multiSelect: true, enableEmptyFilter: false, searchAllOptions: false, inverseSelection: false },
        defaultDataMask: { filterState: {}, extraFormData: {} },
        cascadeParentIds: [],
        scope: { rootPath: ['ROOT_ID'], excluded: [] },
      }],
    };
    dash = await call('POST', '/api/v1/dashboard/', {
      ...auth,
      body: { dashboard_title: 'Webship shop', slug: 'webship-shop', published: true, position_json: JSON.stringify(position), json_metadata: JSON.stringify(metadata) },
    });
    for (const id of ids) await call('PUT', `/api/v1/chart/${id}`, { ...auth, body: { dashboards: [dash.id] } });
  }
  console.log(`the dashboard "Webship shop": ${dash.id} (/superset/dashboard/webship-shop/)`);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
