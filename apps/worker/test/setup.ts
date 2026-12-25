// Tests never use real DNS: every mail domain accepts mail unless a test says otherwise (ramp.ts domainAcceptsMail).
import { setMxLookupForTests } from '../src/handlers/ramp.js';
setMxLookupForTests(async (d) => !/\.invalid$/.test(d));
// Holiday calendar off by default (tests use fixed December dates); test/holiday-calendar.int.test.ts switches it on.
import { setHolidayCalendarForTests } from '@gacp/core';
setHolidayCalendarForTests(false);
// Real-interest-only rule (owner 25 Dec) off by default: older tests cover the general streams; test/interest-only.int.test.ts switches it on.
import { setInterestOnlyForTests } from '../src/handlers/interest-only.js';
setInterestOnlyForTests(false);
