import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  allChecksPass,
  defaultHint,
  hintFor,
  applyToken,
  getPath,
  isValidToken,
  newToken,
  parsePlanSummary,
  parseStateList,
  resourcesFromShowJson,
  runChecks,
  stripAnsi,
  type Check,
  type CheckResult,
} from './index';

const FIX = join(__dirname, '..', '..', 'fixtures');
const fx = (p: string) => readFileSync(join(FIX, p), 'utf8');

const E31 = { token: 'tfx-k7q2x' };
const E63 = { token: 'tfx-d4r1f' };
const E41 = { token: 'tfx-m3v8p' };

function one(paste: string, check: Check, format: 'json' | 'text', token = 'tfx-aaaaa'): CheckResult {
  const [r] = runChecks(paste, [check], { token, format });
  if (!r) throw new Error('no result');
  return r;
}

describe('stripAnsi', () => {
  it('removes colour codes from a real coloured plan', () => {
    const coloured = fx('E3.1/docker/plan.ansi.txt');
    expect(coloured).toContain('\u001b[');
    const clean = stripAnsi(coloured);
    expect(clean).not.toContain('\u001b');
    expect(clean).toContain('Plan: 2 to add, 0 to change, 0 to destroy.');
  });
});

describe('token', () => {
  it('makes tfx- plus 5 chars from a-z0-9', () => {
    for (let i = 0; i < 200; i++) expect(newToken()).toMatch(/^tfx-[a-z0-9]{5}$/);
  });
  it('validates tokens', () => {
    expect(isValidToken('tfx-k7q2x')).toBe(true);
    expect(isValidToken('tfx-K7q2x')).toBe(false);
    expect(isValidToken('tfx-k7q2')).toBe(false);
  });
  it('replaces every {{token}}', () => {
    expect(applyToken('web-{{token}} owner={{token}}', 'tfx-abcde')).toBe('web-tfx-abcde owner=tfx-abcde');
  });
});

describe('getPath', () => {
  const obj = { ports: [{ external: 8080 }], labels: [{ label: 'owner', value: 'x' }], a: { b: { c: 1 } } };
  it('reads dot and bracket paths', () => {
    expect(getPath(obj, 'ports[0].external')).toEqual({ found: true, value: 8080 });
    expect(getPath(obj, 'a.b.c')).toEqual({ found: true, value: 1 });
    expect(getPath(obj, 'labels[0].value')).toEqual({ found: true, value: 'x' });
  });
  it('reports missing paths', () => {
    expect(getPath(obj, 'ports[3].external').found).toBe(false);
    expect(getPath(obj, 'nope.x').found).toBe(false);
  });
});

describe('resourcesFromShowJson', () => {
  it('flattens root resources from real show -json', () => {
    const rs = resourcesFromShowJson(JSON.parse(fx('E3.1/docker/show.pass.json')));
    expect(rs.map((r) => r.address).sort()).toEqual(['docker_container.web', 'docker_image.nginx']);
  });
  it('collects resources from child modules by full address', () => {
    const rs = resourcesFromShowJson(JSON.parse(fx('engine/show-nested-modules.json')));
    expect(rs.map((r) => r.address).sort()).toEqual([
      'docker_image.nginx',
      'module.blue.docker_container.this',
      'module.green.docker_container.this',
    ]);
  });
  it('treats a missing values key as empty state', () => {
    expect(resourcesFromShowJson({ format_version: '1.0', terraform_version: '1.12.2' })).toEqual([]);
  });
});

describe('parseStateList', () => {
  it('reads one address per line', () => {
    expect(parseStateList(fx('engine/state-list-nested-modules.txt'))).toEqual([
      'docker_image.nginx',
      'module.blue.docker_container.this',
      'module.green.docker_container.this',
    ]);
  });
  it('ignores blank lines and stray text', () => {
    expect(parseStateList('\n$ terraform state list\ndocker_image.nginx\n\n')).toEqual(['docker_image.nginx']);
  });
});

describe('parsePlanSummary', () => {
  it('reads a plain plan summary', () => {
    expect(parsePlanSummary(fx('E3.1/docker/plan.pass.txt'))).toEqual({ import: 0, add: 2, change: 0, destroy: 0, forget: 0 });
  });
  it('treats No changes. as all zeros', () => {
    expect(parsePlanSummary(fx('E6.3/docker/plan-drift.fail-no-drift.txt'))).toEqual({ import: 0, add: 0, change: 0, destroy: 0, forget: 0 });
  });
  it('reads import from the summary and forget from markers (Terraform 1.12 wording)', () => {
    expect(parsePlanSummary(fx('engine/plan-import-forget.txt'))).toEqual({ import: 1, add: 1, change: 0, destroy: 1, forget: 1 });
  });
  it('reads forget from the summary when a newer Terraform prints it', () => {
    expect(parsePlanSummary('Plan: 0 to add, 0 to change, 0 to destroy, 2 to forget.')).toEqual({ import: 0, add: 0, change: 0, destroy: 0, forget: 2 });
  });
  it('reads apply and destroy summaries', () => {
    expect(parsePlanSummary('Apply complete! Resources: 1 added, 0 changed, 1 destroyed.')).toEqual({ import: 0, add: 1, change: 0, destroy: 1, forget: 0 });
    expect(parsePlanSummary(fx('E3.1/docker/destroy.pass.txt'))).toEqual({ import: 0, add: 0, change: 0, destroy: 2, forget: 0 });
  });
  it('reads the plan inside a cancelled destroy, which never says Destroy complete', () => {
    const cancelled = fx('E3.1/docker/destroy.fail-cancelled.txt');
    expect(parsePlanSummary(cancelled)).toEqual({ import: 0, add: 0, change: 0, destroy: 2, forget: 0 });
    expect(cancelled).not.toContain('Destroy complete!');
  });
  it('prefers the apply result line over the plan line', () => {
    expect(parsePlanSummary('Plan: 1 to add, 0 to change, 0 to destroy.\n...\nApply complete! Resources: 0 added, 0 changed, 0 destroyed.')).toEqual({ import: 0, add: 0, change: 0, destroy: 0, forget: 0 });
  });
  it('returns null when there is no summary', () => {
    expect(parsePlanSummary(fx('E3.1/docker/init.log'))).toBeNull();
  });
});

describe('check: jsonValid', () => {
  it('passes on real JSON and errors on malformed JSON', () => {
    expect(one(fx('E3.1/docker/show.pass.json'), { kind: 'jsonValid' }, 'json').status).toBe('pass');
    const bad = one('{"values": {', { kind: 'jsonValid' }, 'json');
    expect(bad.status).toBe('error');
  });
  it('errors every JSON check when the paste is not JSON, with one result per check', () => {
    const rs = runChecks(fx('E3.1/docker/plan.pass.txt'), [{ kind: 'jsonValid' }, { kind: 'resourceExists', address: 'docker_container.web' }], { token: E31.token, format: 'json' });
    expect(rs.map((r) => r.status)).toEqual(['error', 'error']);
    expect(rs[1]?.message).toMatch(/JSON/);
  });
  it('errors on an empty paste', () => {
    expect(one('   ', { kind: 'jsonValid' }, 'json').status).toBe('error');
  });
});

describe('check: resourceExists / resourceAbsent', () => {
  it('finds the address in show -json', () => {
    expect(one(fx('E3.1/docker/show.pass.json'), { kind: 'resourceExists', address: 'docker_container.web' }, 'json').status).toBe('pass');
  });
  it('fails with a hint listing what was found', () => {
    const r = one(fx('E3.1/docker/show.fail-wrong-label.json'), { kind: 'resourceExists', address: 'docker_container.web' }, 'json');
    expect(r.status).toBe('fail');
    expect(r.message).toContain('docker_container.web');
    expect(r.message).toContain('docker_container.app');
  });
  it('works on state list text', () => {
    const pass = fx('E6.3/docker/state-list-after.pass.txt');
    expect(one(pass, { kind: 'resourceAbsent', address: 'docker_container.web' }, 'text').status).toBe('pass');
    expect(one(pass, { kind: 'resourceExists', address: 'docker_image.nginx' }, 'text').status).toBe('pass');
    const fail = fx('E6.3/docker/state-list-after.fail-full-apply.txt');
    expect(one(fail, { kind: 'resourceAbsent', address: 'docker_container.web' }, 'text').status).toBe('fail');
  });
  it('finds nested module addresses', () => {
    expect(one(fx('engine/show-nested-modules.json'), { kind: 'resourceExists', address: 'module.green.docker_container.this' }, 'json').status).toBe('pass');
  });
  it('treats empty state as having no resources', () => {
    const r = one('{"format_version":"1.0","terraform_version":"1.12.2"}', { kind: 'resourceExists', address: 'docker_container.web' }, 'json');
    expect(r.status).toBe('fail');
    expect(r.message).toMatch(/empty/i);
  });
});

describe('check: resourceCount', () => {
  it('counts resources of a type across modules', () => {
    const nested = fx('engine/show-nested-modules.json');
    expect(one(nested, { kind: 'resourceCount', type: 'docker_container', count: 2 }, 'json').status).toBe('pass');
    const r = one(nested, { kind: 'resourceCount', type: 'docker_container', count: 3 }, 'json');
    expect(r.status).toBe('fail');
    expect(r.message).toContain('2');
  });
  it('counts from state list text', () => {
    expect(one(fx('engine/state-list-nested-modules.txt'), { kind: 'resourceCount', type: 'docker_container', count: 2 }, 'text').status).toBe('pass');
  });
});

describe('check: attrEquals / attrMatches', () => {
  it('compares attribute values, with {{token}} replaced', () => {
    const show = fx('E3.1/docker/show.pass.json');
    expect(one(show, { kind: 'attrEquals', address: 'docker_container.web', path: 'name', value: 'web-{{token}}' }, 'json', E31.token).status).toBe('pass');
    expect(one(show, { kind: 'attrEquals', address: 'docker_container.web', path: 'ports[0].external', value: 8080 }, 'json', E31.token).status).toBe('pass');
  });
  it('fails with the found value, not the solution', () => {
    const r = one(fx('E3.1/docker/show.fail-wrong-port.json'), { kind: 'attrEquals', address: 'docker_container.web', path: 'ports[0].external', value: 8080 }, 'json', E31.token);
    expect(r.status).toBe('fail');
    expect(r.message).toContain('8081');
  });
  it('fails when the token differs (old attempt)', () => {
    const r = one(fx('E6.3/docker/show.fail-old-token.json'), { kind: 'attrEquals', address: 'docker_container.web', path: 'name', value: 'web-{{token}}' }, 'json', E63.token);
    expect(r.status).toBe('fail');
    expect(r.message).toContain('web-tfx-0ld99');
  });
  it('matches by regex', () => {
    const show = fx('E3.1/docker/show.pass.json');
    expect(one(show, { kind: 'attrMatches', address: 'docker_container.web', path: 'image', regex: '^sha256:[0-9a-f]{64}$' }, 'json').status).toBe('pass');
    expect(one(show, { kind: 'attrMatches', address: 'docker_container.web', path: 'name', regex: '^app-' }, 'json').status).toBe('fail');
  });
  it('fails on a missing path', () => {
    const r = one(fx('E3.1/docker/show.pass.json'), { kind: 'attrEquals', address: 'docker_container.web', path: 'ports[2].external', value: 1 }, 'json');
    expect(r.status).toBe('fail');
    expect(r.message).toMatch(/no attribute/i);
  });
});

describe('check: outputEquals / outputSensitive', () => {
  it('reads output -json', () => {
    expect(one(fx('E4.1/docker/output-files.pass.json'), { kind: 'outputEquals', name: 'greeting', value: 'from-auto-tfvars' }, 'json').status).toBe('pass');
    const r = one(fx('E4.1/docker/output-files.fail-no-auto-tfvars.json'), { kind: 'outputEquals', name: 'greeting', value: 'from-auto-tfvars' }, 'json');
    expect(r.status).toBe('fail');
    expect(r.message).toContain('from-tfvars');
  });
  it('supports {{token}} in the expected value', () => {
    expect(one(fx('E4.1/docker/output-cli.pass.json'), { kind: 'outputEquals', name: 'owner', value: '{{token}}' }, 'json', E41.token).status).toBe('pass');
  });
  it('fails for a missing output and lists the names found', () => {
    const r = one(fx('E4.1/docker/output-cli.pass.json'), { kind: 'outputEquals', name: 'nope', value: 1 }, 'json');
    expect(r.status).toBe('fail');
    expect(r.message).toContain('greeting');
  });
  it('checks the sensitive flag', () => {
    const paste = JSON.stringify({ secret: { sensitive: true, type: 'string', value: 'x' }, plain: { sensitive: false, type: 'string', value: 'y' } });
    expect(one(paste, { kind: 'outputSensitive', name: 'secret' }, 'json').status).toBe('pass');
    expect(one(paste, { kind: 'outputSensitive', name: 'plain' }, 'json').status).toBe('fail');
  });
});

describe('check: planSummary', () => {
  it('passes on the matching real plan', () => {
    expect(one(fx('E6.3/docker/plan-drift.pass.txt'), { kind: 'planSummary', add: 1, change: 0, destroy: 0 }, 'text').status).toBe('pass');
  });
  it('fails on the wrong numbers and says what it found', () => {
    const r = one(fx('E6.3/docker/plan-drift.fail-no-drift.txt'), { kind: 'planSummary', add: 1, change: 0, destroy: 0 }, 'text');
    expect(r.status).toBe('fail');
    expect(r.message).toMatch(/0 to add/);
  });
  it('errors when no summary line is present', () => {
    expect(one(fx('E3.1/docker/init.log'), { kind: 'planSummary', add: 0, change: 0, destroy: 2 }, 'text').status).toBe('error');
  });
  it('checks import and forget when given', () => {
    const p = fx('engine/plan-import-forget.txt');
    expect(one(p, { kind: 'planSummary', add: 1, change: 0, destroy: 1, import: 1, forget: 1 }, 'text').status).toBe('pass');
    expect(one(p, { kind: 'planSummary', add: 1, change: 0, destroy: 1, import: 0 }, 'text').status).toBe('fail');
  });
  it('accepts ANSI-coloured plans', () => {
    expect(one(fx('E3.1/docker/plan.ansi.txt'), { kind: 'planSummary', add: 2, change: 0, destroy: 0 }, 'text').status).toBe('pass');
  });
});

describe('check: textMatches', () => {
  it('matches with flags and token', () => {
    const p = fx('E3.1/docker/plan.pass.txt');
    expect(one(p, { kind: 'textMatches', regex: '# docker_container\\.web will be created', describe: 'web created' }, 'text').status).toBe('pass');
    expect(one(p, { kind: 'textMatches', regex: 'NAME *= *"WEB-{{token}}"', flags: 'i', describe: 'name' }, 'text', E31.token).status).toBe('pass');
    expect(one(fx('E3.1/docker/plan.fail-wrong-label.txt'), { kind: 'textMatches', regex: '# docker_container\\.web will be created', describe: 'web created' }, 'text').status).toBe('fail');
  });
  it('errors on an invalid regex instead of throwing', () => {
    expect(one('x', { kind: 'textMatches', regex: '(', describe: 'bad' }, 'text').status).toBe('error');
  });
});

describe('check: tokenPresent', () => {
  it('finds the token anywhere', () => {
    expect(one(fx('E6.3/docker/show.pass.json'), { kind: 'tokenPresent' }, 'json', E63.token).status).toBe('pass');
    expect(one(fx('E6.3/docker/show.fail-old-token.json'), { kind: 'tokenPresent' }, 'json', E63.token).status).toBe('fail');
  });
});

describe('check: terraformVersion', () => {
  it('reads terraform_version from JSON', () => {
    expect(one(fx('E3.1/docker/show.pass.json'), { kind: 'terraformVersion', min: '1.12.0' }, 'json').status).toBe('pass');
  });
  it('reads terraform version text', () => {
    expect(one(fx('E3.1/docker/version.txt'), { kind: 'terraformVersion', min: '1.12.0' }, 'text').status).toBe('pass');
  });
  it('only warns when the version is older', () => {
    const r = one('Terraform v1.5.7\non linux_amd64', { kind: 'terraformVersion', min: '1.12.0' }, 'text');
    expect(r.status).toBe('warn');
    expect(r.message).toContain('1.5.7');
  });
  it('compares numerically, not as strings', () => {
    expect(one('Terraform v1.9.0', { kind: 'terraformVersion', min: '1.12.0' }, 'text').status).toBe('warn');
    expect(one('Terraform v1.16.4', { kind: 'terraformVersion', min: '1.12.0' }, 'text').status).toBe('pass');
  });
});

describe('allChecksPass', () => {
  it('counts warn as passing and fail or error as not', () => {
    const base = { check: { kind: 'tokenPresent' } as Check, message: '' };
    expect(allChecksPass([{ ...base, status: 'pass' }, { ...base, status: 'warn' }])).toBe(true);
    expect(allChecksPass([{ ...base, status: 'pass' }, { ...base, status: 'fail' }])).toBe(false);
    expect(allChecksPass([{ ...base, status: 'error' }])).toBe(false);
    expect(allChecksPass([])).toBe(false);
  });
});

describe('every result is reported, not just the first failure', () => {
  it('returns one result per check in order', () => {
    const checks: Check[] = [
      { kind: 'resourceExists', address: 'docker_container.web' },
      { kind: 'attrEquals', address: 'docker_container.web', path: 'name', value: 'web-{{token}}' },
      { kind: 'tokenPresent' },
    ];
    const rs = runChecks(fx('E3.1/docker/show.fail-wrong-label.json'), checks, { token: E31.token, format: 'json' });
    expect(rs.map((r) => r.status)).toEqual(['fail', 'fail', 'pass']);
  });
});

describe('failure hints say what was looked for', () => {
  it('textMatches names the missing text', () => {
    const r = one(fx('E3.1/docker/plan.fail-wrong-label.txt'), { kind: 'textMatches', regex: '# docker_container\\.web will be created', describe: 'A line saying `docker_container.web` will be created' }, 'text');
    expect(r.message).toBe('Not found in the paste: a line saying `docker_container.web` will be created.');
  });
});

describe('hints', () => {
  it('has a built-in hint for generic checks and none for exercise-specific ones', () => {
    expect(defaultHint({ kind: 'jsonValid' })).toMatch(/\{/);
    expect(defaultHint({ kind: 'tokenPresent' })).toMatch(/token/);
    expect(defaultHint({ kind: 'terraformVersion', min: '1.12.0' })).toMatch(/1\.12/);
    expect(defaultHint({ kind: 'resourceExists', address: 'docker_container.web' })).toBeUndefined();
  });
  it('prefers the check’s own hint and fills in the token', () => {
    expect(hintFor({ kind: 'tokenPresent', hint: 'Look for {{token}}.' }, 'tfx-abcde')).toBe('Look for tfx-abcde.');
    expect(hintFor({ kind: 'resourceExists', address: 'a.b' }, 'tfx-abcde')).toBeUndefined();
  });
});

describe('pasted JSON with text around it', () => {
  const show = JSON.stringify({ format_version: '1.0', terraform_version: '1.12.2', values: { root_module: { resources: [{ address: 'a.b', type: 'a', name: 'b', values: { name: 'x' } }] } } });
  it('finds the JSON between a shell prompt line and a trailing prompt', () => {
    const r = runChecks(`user@host:~/tf$ terraform show -json\n${show}\nuser@host:~/tf$ `, [{ kind: 'jsonValid' }, { kind: 'resourceExists', address: 'a.b' }], { token: 'tfx-aaaaa', format: 'json' });
    expect(r.map((x) => x.status)).toEqual(['pass', 'pass']);
  });
  it('still reports cut-off JSON as unreadable', () => {
    const r = runChecks(`$ terraform show -json\n${show.slice(0, 40)}`, [{ kind: 'jsonValid' }], { token: 'tfx-aaaaa', format: 'json' });
    expect(r[0]?.status).toBe('error');
  });
  it('does not accept plan text that merely contains braces', () => {
    const r = runChecks('resource "x" "y" {\n  name = "z"\n}\nPlan: 1 to add', [{ kind: 'jsonValid' }], { token: 'tfx-aaaaa', format: 'json' });
    expect(r[0]?.status).toBe('error');
  });
});

describe('outputEquals fills in the token inside lists and maps', () => {
  const out = JSON.stringify({ urls: { sensitive: false, type: ['tuple', ['string']], value: ['https://x/blue-tfx-aaaaa/a', 'https://x/green-tfx-aaaaa/a'] }, tags: { sensitive: false, type: 'x', value: { owner: 'tfx-aaaaa' } } });
  it('matches a list of strings with {{token}}', () => {
    const r = runChecks(out, [{ kind: 'outputEquals', name: 'urls', value: ['https://x/blue-{{token}}/a', 'https://x/green-{{token}}/a'] }], { token: 'tfx-aaaaa', format: 'json' });
    expect(r[0]?.status).toBe('pass');
  });
  it('matches a map with {{token}}', () => {
    const r = runChecks(out, [{ kind: 'outputEquals', name: 'tags', value: { owner: '{{token}}' } }], { token: 'tfx-aaaaa', format: 'json' });
    expect(r[0]?.status).toBe('pass');
  });
});
