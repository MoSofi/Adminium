// SPDX-License-Identifier: MIT
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  EnvValidationError,
  formatEnvErrorTable,
  loadEnv,
  parseImageHostSource,
  parseServerOrigin,
  SELF_ORIGIN_SENTINEL,
} from '../src/config/env.js';

const SECRET = 'a-sufficiently-long-dev-secret';

/** A stderr stub capturing everything written to it. */
function makeStderr(): { write: (chunk: string) => boolean; output: () => string } {
  let buffer = '';
  return {
    write(chunk: string) {
      buffer += chunk;
      return true;
    },
    output: () => buffer,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('loadEnv — valid input', () => {
  it('applies documented defaults with only ADMINIUM_SECRET set', () => {
    const env = loadEnv({ ADMINIUM_SECRET: SECRET }, makeStderr());
    expect(env).toEqual({
      ADMINIUM_SECRET: SECRET,
      PORT: 4600,
      HOST: '0.0.0.0',
      ADMINIUM_META_URL: undefined,
      ADMINIUM_DATA_DIR: './data',
      ADMINIUM_LOG_LEVEL: 'info',
      // On: "Put this online…" shows unless the operator hides it.
      ADMINIUM_DEPLOY_LINK: true,
      // Off: the Designer on a server people reach is the operator's to allow.
      ADMINIUM_DESIGNER: 'off',
      // UNDEFINED, not `false`. This variable overrides the `telemetry.enabled`
      // consent answer, so "unset" has to stay distinguishable from "off" —
      // collapsing it to `false` would make the override veto every consenting
      // instance. Telemetry is still off by default; that default lives in the
      // settings registry, not here.
      ADMINIUM_TELEMETRY: undefined,
      // `true`, and NOT tri-state, unlike the two above: no stored setting sits
      // underneath for an unset value to defer to, so "unset" has exactly one
      // meaning. It reports `networkFeaturesAllowed`
      // operator POLICY for outbound features, never a claim that the network is
      // reachable. Default on because a self-host with an internet connection is
      // the common case; `off` is the air-gap switch.
      ADMINIUM_NETWORK_FEATURES: true,
      ADMINIUM_TRUST_PROXY: false,
      ADMINIUM_CORS_ORIGINS: undefined,
      // The desktop block. `self-host` is the default because
      // every deployment that is not the Electron shell is one, and because the
      // value gates whether `POST /auth/desktop-session` EXISTS — the safe
      // answer to "nobody said" is the one with no auto-login door.
      ADMINIUM_RUNTIME: 'self-host',
      ADMINIUM_BOOT_TOKEN: undefined,
      // Tri-state like ADMINIUM_TELEMETRY, and for the same reason: it mirrors an
      // answer stored elsewhere (config.json), so "unset" must stay
      // distinguishable from "off" or the mirror would overwrite what it mirrors.
      ADMINIUM_DESKTOP_SINGLE_USER: undefined,
      // Where maps and routes come from. Named, so a map works with no key; `off` is the operator's no.
      ADMINIUM_MAP_SERVER: 'https://tiles.openfreemap.org',
      ADMINIUM_ROUTING_SERVER: 'https://router.project-osrm.org',
      // The server's own network is called like any other address unless the operator says strict.
      ADMINIUM_NETWORK_POLICY: 'open',
      // Trial mode and the hosted profile are the operator's to switch on; the caps keep their
      // defaults so a trial reads them without a fallback of its own.
      ADMINIUM_TRIAL_MODE: false,
      ADMINIUM_TRIAL_HAND_OVER: false,
      // A public demo: off, so its other settings are the defaults it would start with.
      ADMINIUM_DEMO_MODE: false,
      ADMINIUM_DEMO_ACCOUNTS: [],
      ADMINIUM_DEMO_MAX_COPIES: 300,
      ADMINIUM_HOSTED_MODE: false,
      ADMINIUM_TRIAL_DATA_MAX_MB: 500,
      ADMINIUM_TRIAL_UPLOAD_MAX_MB: 10,
      ADMINIUM_TRIAL_STORAGE_MAX_MB: 1000,
      ADMINIUM_TRIAL_EMAIL_MAX_PER_DAY: 50,
      ADMINIUM_OPERATOR_EMAIL_MAX_PER_DAY: 500,
      ADMINIUM_AI_OPERATOR_ONLY: false,
      // Uploads are not held for an operator's check unless the operator says so; the daily cap counts only then.
      ADMINIUM_PACKAGE_REVIEW: 'off',
      ADMINIUM_PACKAGE_UPLOADS_PER_DAY: 10,
      // An operator project (a trial run as a project with its config from the environment) is the operator's to switch on.
      ADMINIUM_OPERATOR_PROJECT: false,
      // Due jobs run, and the dashboard reports nobody's presence, unless an operator says otherwise.
      ADMINIUM_SCHEDULER: true,
      ADMINIUM_PRESENCE: false,
      // Sites are on unless the operator turns them off; their doors answer unless the operator closes them.
      ADMINIUM_EXPERIMENTAL_SITES: true,
      ADMINIUM_SITES: true,
    });
  });

  it('reads ADMINIUM_SCHEDULER and ADMINIUM_PRESENCE as on/off switches', () => {
    const env = loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_SCHEDULER: 'off', ADMINIUM_PRESENCE: 'on' }, makeStderr());
    expect(env.ADMINIUM_SCHEDULER).toBe(false);
    expect(env.ADMINIUM_PRESENCE).toBe(true);
    const sites = loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_EXPERIMENTAL_SITES: 'on', ADMINIUM_SITES: 'off' }, makeStderr());
    expect([sites.ADMINIUM_EXPERIMENTAL_SITES, sites.ADMINIUM_SITES]).toEqual([true, false]);
    expect(() => loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_SCHEDULER: 'paused' }, makeStderr())).toThrow();
  });

  it('rejects a boot token that is not 32 bytes of hex', () => {
    // The shape is, and a truncating or re-encoding generator
    // upstream must fail the boot loudly rather than ship a weaker token.
    for (const token of ['abc', 'g'.repeat(64), 'a'.repeat(63), 'a'.repeat(65)]) {
      expect(() =>
        loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_BOOT_TOKEN: token }, makeStderr()),
      ).toThrow(EnvValidationError);
    }
    expect(
      loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_BOOT_TOKEN: 'a'.repeat(64) }, makeStderr())
        .ADMINIUM_BOOT_TOKEN,
    ).toBe('a'.repeat(64));
  });

  it('rejects an unknown runtime rather than defaulting it', () => {
    expect(() =>
      loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_RUNTIME: 'desktop-ish' }, makeStderr()),
    ).toThrow(EnvValidationError);
    expect(
      loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_RUNTIME: 'desktop' }, makeStderr())
        .ADMINIUM_RUNTIME,
    ).toBe('desktop');
  });

  it('leaves ADMINIUM_TELEMETRY undefined when unset, so consent can decide', () => {
    const env = loadEnv({ ADMINIUM_SECRET: SECRET }, makeStderr());
    expect(env.ADMINIUM_TELEMETRY).toBeUndefined();
    // An empty value is unset, not "off" — a compose file with
    // `ADMINIUM_TELEMETRY: ${ADMINIUM_TELEMETRY:-}` must not veto the setting.
    expect(
      loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_TELEMETRY: '' }, makeStderr())
        .ADMINIUM_TELEMETRY,
    ).toBeUndefined();
  });

  it('parses explicit values (PORT coerced to a number)', () => {
    const env = loadEnv(
      {
        ADMINIUM_SECRET: SECRET,
        PORT: '8080',
        HOST: '127.0.0.1',
        ADMINIUM_META_URL: 'sqlite:./data/meta.db',
        ADMINIUM_DATA_DIR: '/data',
        ADMINIUM_LOG_LEVEL: 'debug',
      },
      makeStderr(),
    );
    expect(env.PORT).toBe(8080);
    expect(env.HOST).toBe('127.0.0.1');
    expect(env.ADMINIUM_META_URL).toBe('sqlite:./data/meta.db');
    expect(env.ADMINIUM_LOG_LEVEL).toBe('debug');
  });

  it.each([
    ['on', true],
    ['true', true],
    ['1', true],
    ['off', false],
    ['false', false],
    ['0', false],
  ])('parses boolean-ish ADMINIUM_TELEMETRY=%s as %s', (raw, expected) => {
    const env = loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_TELEMETRY: raw }, makeStderr());
    expect(env.ADMINIUM_TELEMETRY).toBe(expected);
  });

  it('treats empty strings as unset (defaults apply)', () => {
    const env = loadEnv(
      { ADMINIUM_SECRET: SECRET, PORT: '', ADMINIUM_LOG_LEVEL: '', ADMINIUM_META_URL: '' },
      makeStderr(),
    );
    expect(env.PORT).toBe(4600);
    expect(env.ADMINIUM_LOG_LEVEL).toBe('info');
    expect(env.ADMINIUM_META_URL).toBeUndefined();
  });

  it('accepts ADMINIUM_STATIC_ROOT, empty meaning unset (auto-detect the build)', () => {
    // The desktop shell has set this name since 11-electron; validating it
    // here is what lets `adminium start` honor the same override instead of a
    // stale bundled dashboard/ silently shadowing a fresh build.
    expect(
      loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_STATIC_ROOT: '/srv/dash' }, makeStderr())
        .ADMINIUM_STATIC_ROOT,
    ).toBe('/srv/dash');
    expect(
      loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_STATIC_ROOT: '' }, makeStderr())
        .ADMINIUM_STATIC_ROOT,
    ).toBeUndefined();
  });

  it('does not accept DATABASE_URL — it was documented and read by nothing', () => {
    // THE BUG THIS PINS. `DATABASE_URL` was validated here, plumbed through
    // docker-compose.yml, and documented on two self-hosting pages as the
    // first-boot source-connection seed, while ZERO lines of product code read
    // it. Anyone who followed the Docker quickstart set it and got silence. It
    // is gone rather than implemented (see the note in `config/env.ts`), and
    // this asserts it does not creep back as a parsed-but-unused key.
    const env = loadEnv(
      { ADMINIUM_SECRET: SECRET, DATABASE_URL: 'postgres://user:pass@localhost:5432/app' },
      makeStderr(),
    );
    expect(env).not.toHaveProperty('DATABASE_URL');
  });

  it.each([
    ['on', true],
    ['off', false],
  ])('parses boolean-ish ADMINIUM_TRUST_PROXY=%s as %s', (raw, expected) => {
    const env = loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_TRUST_PROXY: raw }, makeStderr());
    expect(env.ADMINIUM_TRUST_PROXY).toBe(expected);
  });

  it('parses ADMINIUM_TRUSTED_PROXIES as a trimmed CSV, and leaves it unset by default', () => {
    // Unset stays undefined so app.ts can tell "the default" from a list the
    // operator wrote; the default itself lives in security/trust-proxy.ts.
    expect(
      loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_TRUST_PROXY: 'on' }, makeStderr())
        .ADMINIUM_TRUSTED_PROXIES,
    ).toBeUndefined();
    const env = loadEnv(
      {
        ADMINIUM_SECRET: SECRET,
        ADMINIUM_TRUST_PROXY: 'on',
        ADMINIUM_TRUSTED_PROXIES: ' loopback , 172.18.0.0/16,, 10.1.2.3 , fd00::/8 ',
      },
      makeStderr(),
    );
    expect(env.ADMINIUM_TRUSTED_PROXIES).toEqual([
      'loopback',
      '172.18.0.0/16',
      '10.1.2.3',
      'fd00::/8',
    ]);
    expect(
      loadEnv(
        { ADMINIUM_SECRET: SECRET, ADMINIUM_TRUST_PROXY: 'on', ADMINIUM_TRUSTED_PROXIES: ' , ' },
        makeStderr(),
      ).ADMINIUM_TRUSTED_PROXIES,
    ).toBeUndefined();
  });

  it('names every ADMINIUM_TRUSTED_PROXIES entry that is not an address or range', () => {
    const stderr = makeStderr();
    expect(() =>
      loadEnv(
        {
          ADMINIUM_SECRET: SECRET,
          ADMINIUM_TRUST_PROXY: 'on',
          ADMINIUM_TRUSTED_PROXIES: 'loopback,caddy,10.0.0.0/33,on',
        },
        stderr,
      ),
    ).toThrow(EnvValidationError);
    const out = stderr.output();
    expect(out).toContain('ADMINIUM_TRUSTED_PROXIES');
    expect(out).toContain('"caddy", "10.0.0.0/33", "on" are not an address');
    expect(out).not.toContain('"loopback"');
  });

  it.each(['0.0.0.0/0', '::/0', '*'])(
    'refuses ADMINIUM_TRUSTED_PROXIES=%s — "trust everyone" is not a proxy list',
    (value) => {
      expect(() =>
        loadEnv(
          { ADMINIUM_SECRET: SECRET, ADMINIUM_TRUST_PROXY: 'on', ADMINIUM_TRUSTED_PROXIES: value },
          makeStderr(),
        ),
      ).toThrow(EnvValidationError);
    },
  );

  it.each([
    ['unset', {}],
    ['off', { ADMINIUM_TRUST_PROXY: 'off' }],
  ])('refuses ADMINIUM_TRUSTED_PROXIES while ADMINIUM_TRUST_PROXY is %s', (_label, flag) => {
    // A list that does nothing is how this setting failed silently before.
    const stderr = makeStderr();
    expect(() =>
      loadEnv(
        { ADMINIUM_SECRET: SECRET, ADMINIUM_TRUSTED_PROXIES: '10.0.0.5', ...flag },
        stderr,
      ),
    ).toThrow(EnvValidationError);
    expect(stderr.output()).toContain('ADMINIUM_TRUST_PROXY is off');
  });

  it('parses ADMINIUM_CORS_ORIGINS as a trimmed CSV list', () => {
    const env = loadEnv(
      {
        ADMINIUM_SECRET: SECRET,
        ADMINIUM_CORS_ORIGINS: ' https://admin.acme.io , https://ops.acme.io ',
      },
      makeStderr(),
    );
    expect(env.ADMINIUM_CORS_ORIGINS).toEqual(['https://admin.acme.io', 'https://ops.acme.io']);
  });

  it('treats an empty ADMINIUM_CORS_ORIGINS as unset', () => {
    const env = loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_CORS_ORIGINS: ' , ' }, makeStderr());
    expect(env.ADMINIUM_CORS_ORIGINS).toBeUndefined();
  });

  it('rejects a wildcard CORS origin (credentialed responses)', () => {
    expect(() =>
      loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_CORS_ORIGINS: '*' }, makeStderr()),
    ).toThrow(EnvValidationError);
    expect(() =>
      loadEnv(
        { ADMINIUM_SECRET: SECRET, ADMINIUM_CORS_ORIGINS: 'https://a.io,*' },
        makeStderr(),
      ),
    ).toThrow(EnvValidationError);
  });

  it('ignores unrelated environment variables', () => {
    const env = loadEnv({ ADMINIUM_SECRET: SECRET, PATH: '/usr/bin' }, makeStderr());
    expect(env).not.toHaveProperty('PATH');
  });
});

describe('loadEnv — the `self` sentinel', () => {
  it('accepts `self` as the sole value, without URL-parsing it', () => {
    // A bare `self` does not parse as a URL. It has to be special-cased BEFORE
    // the parse or the whole opt-in is rejected at boot — which is the one way
    // this feature could fail with a clear message and still be shipped broken.
    const env = loadEnv(
      { ADMINIUM_SECRET: SECRET, ADMINIUM_PUBLIC_API_ORIGINS: 'self' },
      makeStderr(),
    );
    expect(env.ADMINIUM_PUBLIC_API_ORIGINS).toEqual([SELF_ORIGIN_SENTINEL]);
  });

  it('accepts the sentinel beside real origins, in either position', () => {
    const first = loadEnv(
      {
        ADMINIUM_SECRET: SECRET,
        ADMINIUM_PUBLIC_API_ORIGINS: ' self , https://shop.example.com ',
      },
      makeStderr(),
    );
    expect(first.ADMINIUM_PUBLIC_API_ORIGINS).toEqual(['self', 'https://shop.example.com']);
    const last = loadEnv(
      { ADMINIUM_SECRET: SECRET, ADMINIUM_PUBLIC_API_ORIGINS: 'https://shop.example.com,self' },
      makeStderr(),
    );
    expect(last.ADMINIUM_PUBLIC_API_ORIGINS).toEqual(['https://shop.example.com', 'self']);
  });

  it('still rejects everything it rejected before', () => {
    // The sentinel is ONE exact string. Nothing near it is waved through, and
    // the wildcard refusal is untouched.
    for (const value of ['self,*', 'selfish', 'https://a.io,self.example', 'SELF', 'not-a-url']) {
      expect(
        () => loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_PUBLIC_API_ORIGINS: value }, makeStderr()),
        value,
      ).toThrow(EnvValidationError);
    }
  });

  it('is not rejected as an overlap with ADMINIUM_CORS_ORIGINS', () => {
    // The disjointness rule exists because two allow-lists naming one origin
    // emit two `Access-Control-Allow-Origin` headers. The sentinel emits none,
    // so it cannot collide — and the admin list rejects non-URLs anyway, which
    // is why this is a regression guard rather than a live hazard.
    const env = loadEnv(
      {
        ADMINIUM_SECRET: SECRET,
        ADMINIUM_CORS_ORIGINS: 'https://admin.acme.io',
        ADMINIUM_PUBLIC_API_ORIGINS: 'self',
      },
      makeStderr(),
    );
    expect(env.ADMINIUM_PUBLIC_API_ORIGINS).toEqual(['self']);
  });

  it('still refuses a real origin that appears in both lists', () => {
    expect(() =>
      loadEnv(
        {
          ADMINIUM_SECRET: SECRET,
          ADMINIUM_CORS_ORIGINS: 'https://admin.acme.io',
          ADMINIUM_PUBLIC_API_ORIGINS: 'self,https://admin.acme.io',
        },
        makeStderr(),
      ),
    ).toThrow(EnvValidationError);
  });
});

describe('loadEnv — the map server and the routing server', () => {
  it('takes one origin, or off, and tidies its spelling', () => {
    const env = loadEnv(
      { ADMINIUM_SECRET: SECRET, ADMINIUM_MAP_SERVER: ' HTTPS://Tiles.Example.com:8443/ ', ADMINIUM_ROUTING_SERVER: 'http://osrm.internal:5000' },
      makeStderr(),
    );
    expect(env.ADMINIUM_MAP_SERVER).toBe('https://tiles.example.com:8443');
    // Called by the server, never by a browser: a plain-http host on the office network is fine.
    expect(env.ADMINIUM_ROUTING_SERVER).toBe('http://osrm.internal:5000');
    const off = loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_MAP_SERVER: 'OFF', ADMINIUM_ROUTING_SERVER: 'off' }, makeStderr());
    expect(off.ADMINIUM_MAP_SERVER).toBe('off');
    expect(off.ADMINIUM_ROUTING_SERVER).toBe('off');
    // A map server on this machine may be plain http: a browser treats loopback as safe.
    expect(loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_MAP_SERVER: 'http://localhost:8080' }, makeStderr()).ADMINIUM_MAP_SERVER).toBe('http://localhost:8080');
  });

  it('refuses what would widen the policy or is not an origin', () => {
    for (const value of [
      'https://*.example.com',
      'https://tiles.example.com/styles',
      'https://user:pass@tiles.example.com',
      'https://tiles.example.com?key=1',
      'http://tiles.example.com',
      'tiles.example.com',
      'https:',
      "https://a.example.com 'unsafe-inline'",
      'https://a.example.com; script-src *',
      'ftp://tiles.example.com',
    ]) {
      expect(parseServerOrigin(value), value).toBeNull();
      expect(() => loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_MAP_SERVER: value }, makeStderr()), value).toThrow(EnvValidationError);
    }
    for (const value of ['https://osrm.example.com/route', 'osrm.internal', 'https://u:p@osrm.example.com']) {
      expect(() => loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_ROUTING_SERVER: value }, makeStderr()), value).toThrow(EnvValidationError);
    }
  });

  it('takes a host of letters, digits, dots and hyphens only: nothing that ends a policy’s source or starts another', () => {
    // Each of these would be written into the content policy as part of a host.
    const marks = [';', ',', "'", '"', '\\', '%', '%3B', ' ', '\t', '\n', '\u00a0', '|', '<', '>', '(', '{', '$', '!', '=', '+', '~', '`', '^', '&', '_'];
    for (const mark of marks) {
      for (const value of [`https://a${mark}b.example.com`, `https://tiles.example.com${mark}`, `https://a.example.com${mark}script-src`, `https://tiles.example.com:8443${mark}`, `https://tiles.example.com:84${mark}43`]) {
        // Blanks around the whole address are not part of it (an env file's stray space).
        if (value.trim() !== value) continue;
        expect(parseServerOrigin(value), JSON.stringify(value)).toBeNull();
        expect(parseServerOrigin(value, { plainHttp: true }), JSON.stringify(value)).toBeNull();
        expect(() => loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_MAP_SERVER: value }, makeStderr()), JSON.stringify(value)).toThrow(EnvValidationError);
        expect(() => loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_ROUTING_SERVER: value }, makeStderr()), JSON.stringify(value)).toThrow(EnvValidationError);
      }
    }
    for (const value of ['https://a;b,c', 'https://a;b,c:443', "https://a'b", 'https://a"b', 'https://a\\b', 'https://a%b', 'https://tiles.example.com:', 'https://tiles.example.com:80a', 'https://tiles.example.com:99999', 'https://[::1', 'https://::1', 'https://[example.com]']) {
      expect(parseServerOrigin(value), value).toBeNull();
      expect(() => loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_ROUTING_SERVER: value }, makeStderr()), value).toThrow(EnvValidationError);
    }
    // What an operator does write is still taken: a name, an address, a port, IPv6 in its brackets.
    expect(parseServerOrigin('https://tiles-1.example.com:8443/')).toBe('https://tiles-1.example.com:8443');
    expect(parseServerOrigin('https://10.0.0.7')).toBe('https://10.0.0.7');
    expect(parseServerOrigin('https://[2001:db8::1]:8080')).toBe('https://[2001:db8::1]:8080');
    expect(parseServerOrigin('http://[::1]:8080')).toBe('http://[::1]:8080');
    expect(parseServerOrigin('http://osrm.internal:5000', { plainHttp: true })).toBe('http://osrm.internal:5000');
    expect(parseServerOrigin('https://xn--bcher-kva.example')).toBe('https://xn--bcher-kva.example');
  });
});

describe('loadEnv — ADMINIUM_CSP_IMG_HOSTS', () => {
  it('parses a trimmed CSV into normalized, de-duplicated host sources', () => {
    const env = loadEnv(
      {
        ADMINIUM_SECRET: SECRET,
        ADMINIUM_CSP_IMG_HOSTS:
          ' https://images.unsplash.com , HTTPS://Images.Unsplash.com/ ,https://*.cdn.example.com,http://192.168.1.20:9000',
      },
      makeStderr(),
    );
    // One origin written two ways is one source, and case never survives into
    // the header — CSP host matching ignores it anyway.
    expect(env.ADMINIUM_CSP_IMG_HOSTS).toEqual([
      'https://images.unsplash.com',
      'https://*.cdn.example.com',
      'http://192.168.1.20:9000',
    ]);
  });

  it('treats unset and empty as the built-in policy', () => {
    expect(loadEnv({ ADMINIUM_SECRET: SECRET }, makeStderr()).ADMINIUM_CSP_IMG_HOSTS).toBeUndefined();
    expect(
      loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_CSP_IMG_HOSTS: ' , ' }, makeStderr())
        .ADMINIUM_CSP_IMG_HOSTS,
    ).toBeUndefined();
  });

  it('refuses every value that would admit images from anywhere, or corrupt the header', () => {
    for (const value of [
      '*', // any host
      'https:', // any host over a scheme
      'https://*', // any host, spelled as a wildcard
      'https://*.com', // a whole top-level domain
      'images.unsplash.com', // no scheme: CSP would read it relative to the page's
      'ftp://images.example.com',
      'https://images.example.com/photos', // a path CSP matches as a prefix
      "'self'",
      'data:',
      'https://images.example.com;script-src *', // a smuggled directive
      'https://images..example.com',
      'https://-images.example.com',
      'https://images.example.com:70000',
    ]) {
      expect(parseImageHostSource(value), value).toBeNull();
      expect(
        () => loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_CSP_IMG_HOSTS: value }, makeStderr()),
        value,
      ).toThrow(EnvValidationError);
    }
  });

  it('names every refused entry in one boot, not one per restart', () => {
    const stderr = makeStderr();
    expect(() =>
      loadEnv(
        {
          ADMINIUM_SECRET: SECRET,
          ADMINIUM_CSP_IMG_HOSTS: 'https://ok.example.com,*,https://bad.example.com/path',
        },
        stderr,
      ),
    ).toThrow(EnvValidationError);
    const out = stderr.output();
    expect(out).toContain('ADMINIUM_CSP_IMG_HOSTS');
    expect(out).toContain('"*", "https://bad.example.com/path" are not an image origin');
    // The hint says what a good value looks like, not just that this one is bad.
    expect(out).toContain('e.g. https://images.example.com');
  });
});

describe('loadEnv — pool sizes', () => {
  it('reads ADMINIUM_META_POOL_MAX and ADMINIUM_SOURCE_POOL_MAX as whole numbers, unset when empty', () => {
    const env = loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_META_POOL_MAX: '4', ADMINIUM_SOURCE_POOL_MAX: '3' }, makeStderr());
    expect([env.ADMINIUM_META_POOL_MAX, env.ADMINIUM_SOURCE_POOL_MAX]).toEqual([4, 3]);
    const unset = loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_META_POOL_MAX: '', ADMINIUM_SOURCE_POOL_MAX: '' }, makeStderr());
    expect([unset.ADMINIUM_META_POOL_MAX, unset.ADMINIUM_SOURCE_POOL_MAX]).toEqual([undefined, undefined]);
  });

  it('refuses a size that is not a whole number from 1 to 100', () => {
    for (const bad of ['0', '-2', '2.5', 'many', '101']) {
      expect(() => loadEnv({ ADMINIUM_SECRET: SECRET, ADMINIUM_SOURCE_POOL_MAX: bad }, makeStderr())).toThrow(EnvValidationError);
    }
  });
});

describe('loadEnv — fail-fast behavior', () => {
  it('throws EnvValidationError (never process.exit) on a missing secret', () => {
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation((() => undefined) as unknown as typeof process.exit);
    const stderr = makeStderr();
    expect(() => loadEnv({}, stderr)).toThrow(EnvValidationError);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('prints a variable | problem | hint table to stderr', () => {
    const stderr = makeStderr();
    expect(() => loadEnv({ ADMINIUM_SECRET: 'too-short', PORT: 'abc' }, stderr)).toThrow(
      EnvValidationError,
    );
    const out = stderr.output();
    // header
    expect(out).toContain('variable');
    expect(out).toContain('problem');
    expect(out).toContain('hint');
    // rows: variable, problem text, and hint text
    expect(out).toContain('ADMINIUM_SECRET');
    expect(out).toContain('must be at least 16 characters');
    expect(out).toContain('openssl rand -hex 32');
    expect(out).toContain('PORT');
    expect(out).toContain('integer between 1 and 65535 (default 4600)');
  });

  it('rejects a short secret and out-of-range or invalid values', () => {
    for (const env of [
      { ADMINIUM_SECRET: 'short' },
      { ADMINIUM_SECRET: SECRET, PORT: '0' },
      { ADMINIUM_SECRET: SECRET, PORT: '70000' },
      { ADMINIUM_SECRET: SECRET, PORT: '80.5' },
      { ADMINIUM_SECRET: SECRET, ADMINIUM_LOG_LEVEL: 'verbose' },
      { ADMINIUM_SECRET: SECRET, ADMINIUM_TELEMETRY: 'yes' },
    ]) {
      expect(() => loadEnv(env, makeStderr()), JSON.stringify(env)).toThrow(EnvValidationError);
    }
  });

  it('exposes the rendered table and issues on the error', () => {
    const stderr = makeStderr();
    let caught: EnvValidationError | undefined;
    try {
      loadEnv({}, stderr);
    } catch (error) {
      caught = error as EnvValidationError;
    }
    expect(caught).toBeInstanceOf(EnvValidationError);
    expect(caught?.table).toContain('ADMINIUM_SECRET');
    expect(caught?.issues.length).toBeGreaterThan(0);
    expect(caught?.table).toBe(formatEnvErrorTable(caught?.issues ?? []));
  });

  it('writes to process.stderr by default', () => {
    const writeSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    expect(() => loadEnv({})).toThrow(EnvValidationError);
    expect(writeSpy).toHaveBeenCalledOnce();
    expect(String(writeSpy.mock.calls[0]?.[0])).toContain('ADMINIUM_SECRET');
  });
});
