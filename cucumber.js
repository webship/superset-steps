// A feature file, a scenario (file:line), a folder or a rerun file named on
// the command line of cucumber-js runs alone: `npx cucumber-js
// tests/features/app.feature`. cucumber-js 12 adds the paths of the
// command line to the `paths` of this file instead of using them alone, so
// `paths` is left empty when the command line names any, as in webship-js.
const OPTIONS_WITH_A_VALUE = new Set([
  '-c', '--config', '-f', '--format', '--format-options', '--i18n-keywords',
  '-i', '--import', '-l', '--loader', '--language', '--name', '--order',
  '-p', '--profile', '--parallel', '--plugin', '--plugin-options',
  '-r', '--require', '--require-module', '--retry', '--retry-tag-filter',
  '--shard', '-t', '--tags', '--world-parameters',
]);

function commandLinePaths() {
  // Only when cucumber-js itself runs, not when another script reads this file.
  if (!/cucumber(-js|\.js)?$/.test(String(process.argv[1] || ''))) return [];
  const args = process.argv.slice(2);
  const paths = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('-')) {
      if (OPTIONS_WITH_A_VALUE.has(args[i])) i += 1;
    } else {
      paths.push(args[i]);
    }
  }
  return paths;
}

// The test site of this repository's own suite, built by .github/scripts/build-site.sh <line>: Superset from its
// official image with the PostgreSQL driver, its metadata and a small shop's data in PostgreSQL, and the shop's
// dashboard made through its REST API. LINE picks the line (6.1.0 by default, the latest; or 5.0.0, the last of 5):
//   6.1.0   http://127.0.0.1:8600
//   5.0.0   http://127.0.0.1:8601
// LAUNCH_URL points the suite at another site (the one the Webship Workspace's plugin builds).
const line = process.env.LINE === '5.0.0' ? '5.0.0' : '6.1.0';
const launchUrl = process.env.LAUNCH_URL || `http://127.0.0.1:${line === '5.0.0' ? 8601 : 8600}`;

// The default lane: no work in progress, no assertion that must fail (tests/check-must-fail.js runs them), and the
// scenarios of the line only (@line-6, @line-5: what one line does its own way).
const lane = ['not @wip', 'not @must-fail', line === '5.0.0' ? 'not @line-6' : 'not @line-5'].join(' and ');

// The errors a stock Superset's pages log themselves, by their exact text (and the address of the resource, for one
// that fails to load); any other error fails the scenario. Each is in the README's findings.
const version = line.replace(/\./g, '\\.');
const IGNORED = [
  // The telemetry pixel, which the test site's content security policy refuses before it is sent (SCARF_ANALYTICS=false
  // does not reach the official image's frontend): one line on every page.
  `^Loading the image 'https://apachesuperset\\.gateway\\.scarf\\.sh/pixel/[0-9a-f-]+/${version}//null' violates the following Content Security Policy directive: "img-src [^"]*"\\. The action has been blocked\\.$`,
  // The database form's own check, refusing the fields it has while the others are not filled yet: 422 and 400.
  '^Failed to load resource: the server responded with a status of (?:400|422) \\([^)]*\\) @ [^ ]+/api/v1/database/validate_parameters/$',
  ...(line === '6.1.0' ? [
    // The service worker 6.1 registers on every page, which its image does not ship: 404, in two lines.
    '^A bad HTTP response code \\(404\\) was received when fetching the script\\.$',
    "^Service Worker registration failed: TypeError: Failed to register a ServiceWorker for scope \\('[^']+/static/'\\) with script \\('[^']+/static/service-worker\\.js'\\): A bad HTTP response code \\(404\\) was received when fetching the script\\.$",
    // AG Grid 35.0.1 in the results (Explore's, SQL Lab's, a chart's "View as table"): two modules 6.1 does not
    // register (#200), and the row numbers' expression, which the content security policy refuses to evaluate (#16,
    // an unsafe-eval; the policy's nonce changes with each page).
    '^AG Grid: error #200 Visit https://www\\.ag-grid\\.com/react-data-grid/errors/200\\?_version_=35\\.0\\.1&gridId=\\d+&gridScoped=false&rowModelType=clientSide&isUmd=false&moduleName=(?:SharedRowSelection&reasonOrId=rowSelection|EventApi&reasonOrId=api\\.addEventListener)\\s*\\n\\s*Alternatively register the ValidationModule to see the full message in the console\\.\\s*$',
    '^AG Grid: error #16 Visit https://www\\.ag-grid\\.com/react-data-grid/errors/16\\?_version_=35\\.0\\.1&expression=node\\.rowIndex%2B1&params=%7B%7D&e=EvalError%3A\\+Evaluating\\+a\\+string\\+as\\+JavaScript\\+violates\\+the\\+following\\+Content\\+Security\\+Policy\\+directive\\+because\\+%27unsafe-eval%27\\+is\\+not\\+an\\+allowed\\+source\\+of\\+script%3A\\+script-src\\+%27self%27\\+%27strict-dynamic%27\\+%27nonce-[A-Za-z0-9_-]+%27%22\\.%0A\\s*\\n\\s*Alternatively register the ValidationModule to see the full message in the console\\.\\s*$',
  ] : [
    // 5.0's own content security policy has no font-src, so SQL Lab's font (a data: address) is refused.
    "^Loading the font 'data:font/woff2;charset=utf-8;base64,[A-Za-z0-9+/=.]+' violates the following Content Security Policy directive: \"default-src 'self'\"\\. Note that 'font-src' was not explicitly set, so 'default-src' is used as a fallback\\. The action has been blocked\\.$",
  ]),
];

module.exports = {
  default: {
    // The step timeout is webship-js's (45 s, set when it loads): WEBSHIP_STEP_TIMEOUT=<milliseconds> changes it; a `timeout` key here is ignored.
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',          // Webship-js core step definitions (auto HTML report on exit; disable: WEBSHIP_REPORT_DISABLE=1).
      'tests/step-definitions/**/*.js',                                  // The step definitions of this pack.
    ],
    // FEATURES=tests/features/a.feature,tests/features/b.feature runs a subset too.
    paths: process.env.FEATURES ? process.env.FEATURES.split(',') : (commandLinePaths().length ? [] : ['tests/features/**/*.feature']),
    // CUCUMBER_TAGS=@critical runs another lane.
    tags: process.env.CUCUMBER_TAGS || lane,
    format: [
      '@cucumber/pretty-formatter',
      // REPORT_NAME=must-fail keeps the report of another run (tests/check-must-fail.js) apart.
      `json:tests/reports/${process.env.REPORT_NAME || 'cucumber_report'}.json`,
    ],
    formatOptions: {
      // Colours follow the terminal (GitHub Actions counts as one); FORCE_COLOR=1
      // or FORCE_COLOR=0 sets them. cucumber-js 12 deprecated `colorsEnabled`.
      theme: {
        'feature keyword': ['bold', 'blue'],
        'feature name': ['blue', 'underline'],
        'feature description': ['blueBright'],
        'scenario keyword': ['bold', 'magenta'],
        'scenario name': ['magenta', 'underline'],
        'step keyword': ['bold', 'green'],
        'step text': ['greenBright', 'italic'],
      },
    },
    worldParameters: {
      launchUrl,
      // The account the scenarios name ("admin"), from the environment: the test site's admin, whose password
      // .github/scripts/build-site.sh gives the site from the same variable.
      users: {
        admin: { username: process.env.SUPERSET_ADMIN_USERNAME || 'admin', password: process.env.SUPERSET_ADMIN_PASSWORD },
      },
      // The settings of this pack (the README lists them): the REST API signs accounts in with the platform's own.
      superset: {
        provider: 'db',
      },
      // Video of the browser: 'off', 'on', 'on-failure' or 'tag' (scenarios tagged @video; @no-video opts out).
      video: { mode: process.env.WEBSHIP_VIDEO || 'off', dir: './videos', size: { width: 1280, height: 720 }, filenamePattern: '{datetime}.{feature_file}.{scenario}.{status}.{ext}' },
      // JavaScript errors the page raises: 'warn' reports them, 'fail' fails the scenario, 'off' ignores them;
      // @js-fail, @js-warn and @js-off per scenario. This pack's own suite fails on any browser error but those a
      // stock Superset's pages log themselves (IGNORED, above).
      javascript: {
        mode: process.env.WEBSHIP_JS_ERROR_MODE || 'fail',
        levels: ['error'],
        ignore: IGNORED.join('|'),
        beforeScenario: false,
        afterScenario: true,
      },
      // The waits webship-js adds around each page, scenario and step (milliseconds). The steps of this pack wait on
      // the platform itself (its answers, a list's rows, every chart drawn, a query's rows).
      minWaitTime: {
        page: 0,
        before_scenario: 0,
        after_scenario: 0,
        before_step: 0,
        after_step: 0,
      },
      selectors: {
        css: {},
        xpath: {},
        filesPath: './tests/selectors/',
        files: [],
        offset: 60,
        breakpoints: {
          xs:   { width: 375,  height: 667  },
          sm:   { width: 576,  height: 800  },
          md:   { width: 768,  height: 1024 },
          lg:   { width: 992,  height: 768  },
          xl:   { width: 1200, height: 900, default: true },
          xxl:  { width: 1400, height: 900  },
          xxxl: { width: 1920, height: 1080 },
        },
      },
      screenshot: {
        dir: './screenshots',
        purge: false,
        onFailed: true,
        onEveryStep: false,
        alwaysFullscreen: false,
        failedPrefix: 'failed_',
        filenamePattern: '{datetime}.{feature_file}.feature_{step_line}.{ext}',
        filenamePatternFailed: '{failed_prefix}{datetime}.{feature_file}.feature_{step_line}.{ext}',
        infoTypes: '',
      },
    },
  },
};
