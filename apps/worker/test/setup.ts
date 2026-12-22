// Tests never use real DNS: every mail domain accepts mail unless a test says otherwise (ramp.ts domainAcceptsMail).
import { setMxLookupForTests } from '../src/handlers/ramp.js';
setMxLookupForTests(async (d) => !/\.invalid$/.test(d));
