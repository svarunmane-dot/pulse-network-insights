import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capacity, containsAddress, validateNetwork, subnetSchema } from './ipam-addresses';
test('CIDR requires a network address', () => { assert.equal(validateNetwork('10.0.0.0/24'), true); assert.equal(validateNetwork('10.0.0.1/24'), false); });
test('IPv4 addresses must be inside the subnet', () => { assert.equal(containsAddress('10.0.0.0/24', '10.0.0.20'), true); assert.equal(containsAddress('10.0.0.0/24', '10.0.1.20'), false); });
test('IPv6 addresses must be inside the subnet', () => { assert.equal(containsAddress('2001:db8::/64', '2001:db8::1'), true); assert.equal(containsAddress('2001:db8::/64', '2001:db9::1'), false); });
test('IPv4 /24 capacity excludes network and broadcast addresses', () => { assert.deepEqual(capacity('10.0.0.0/24', 2), {total:'256', usable:'254', available:'252', percent:0.78}); });
test('Point-to-point /31 and /32 keep all host capacity', () => { assert.equal(capacity('10.0.0.0/31', 1).available, '1'); assert.equal(capacity('10.0.0.1/32', 0).available, '1'); });
test('VLAN identifiers stay between 1 and 4094', () => { const s = { name:'LAN',network:'10.0.0.0/24',vlan:4094,site:'',notes:'' }; assert.equal(subnetSchema.safeParse(s).success,true); assert.equal(subnetSchema.safeParse({...s,vlan:4095}).success,false); assert.equal(subnetSchema.safeParse({...s,vlan:0}).success,false); });
