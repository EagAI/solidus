// Checks who gets added to the Solidus server, with a fake bot: node scripts/join-check.mjs
import assert from 'node:assert';
import { joinSolidusServer, loginRedirect } from '../src/modules/auth.js';

const SOLIDUS = '1503424767200460820';
const calls = [];
let fail = false;
const guild = { members: { add: async (id, opts) => { if (fail) throw new Error('403'); calls.push([id, opts.accessToken]); } } };
const bot = { guilds: { cache: new Map([[SOLIDUS, guild]]) } };
const session = (guilds) => ({ user: { id: '1' }, accessToken: 't', guilds });

// None of these may throw: bot offline, bot not in the server, Discord refuses.
await joinSolidusServer(null, session([]));
await joinSolidusServer({ guilds: { cache: new Map() } }, session([]));
fail = true;
await joinSolidusServer(bot, session([]));
fail = false;
await joinSolidusServer(bot, session([{ id: SOLIDUS }])); // already a member
assert.equal(calls.length, 0);
await joinSolidusServer(bot, session([{ id: '2' }]));
await joinSolidusServer(bot, session([{ id: '2' }])); // left again: added again
assert.deepEqual(calls, [['1', 't'], ['1', 't']]);
assert.equal(new URL(loginRedirect('5')).searchParams.get('scope'), 'identify guilds guilds.join');
console.log('OK');
